
// ① 問題データを取得する

// 問題データの読み込み先
// いまはリポジトリ内の data/questions.csv を読み込む。
// スプレッドシートに新しい列を追加して公開したら、そのCSVのURLに差し替える。
// （旧シート："https://docs.google.com/spreadsheets/d/e/2PACX-1vRzC-H82sDMLR6cKpIeuuu0nGhrW8DXwReqZDPeMcQPaGviE0BWmXfnvIV88P80fOaelFltdQl4dcK8/pub?output=csv"）
const csvUrl = "data/questions.csv";

// 文法タグ（解説画面の「ポイント」に表示する）
const TAGS = {
    pos:      { label: "品詞（形容詞・副詞・名詞）", rule: "動詞を修飾するのは副詞、名詞を修飾するのは形容詞、冠詞・所有格・前置詞の後は名詞" },
    tense:    { label: "時制", rule: "yesterday・last〜→過去形、next〜・tomorrow→未来形、every〜（習慣）→現在形" },
    perfect:  { label: "時制（完了形）", rule: "since＋過去の時点、for＋期間 → 現在完了。過去のある時点より前 → 過去完了" },
    passive:  { label: "受動態", rule: "主語が「される」側なら be＋過去分詞（助動詞の後は be＋過去分詞）" },
    verbform: { label: "動詞の形（原形・不定詞・動名詞）", rule: "助動詞の後は原形、expect O to do、suggest -ing" },
    agree:    { label: "主語と動詞の一致", rule: "Neither A nor B／Either A or B は B に動詞の数を合わせる" },
    prep:     { label: "前置詞", rule: "by＝〜までに（期限）、until＝〜までずっと（継続）。focus on・apply to など動詞とセットで覚える" },
    conj:     { label: "接続詞と前置詞", rule: "後ろが名詞なら前置詞、文（主語＋動詞）なら接続詞" },
    rel:      { label: "関係代名詞", rule: "主語が欠けている→who/which、名詞が続く→whose、カンマや前置詞の後は that 不可" },
    case:     { label: "代名詞の格", rule: "名詞の前→所有格、動詞・前置詞の後→目的格" },
    pron:     { label: "代名詞（the one / those）", rule: "前に出た名詞の繰り返しを避ける：単数→the one / that、複数→those" },
    comp:     { label: "比較", rule: "than→比較級、the〜in/of→最上級、The 比較級〜, the 比較級…" },
    vocab:    { label: "語彙・熟語", rule: "文の意味が通るかで選ぶ。前後の語との組み合わせ（コロケーション）に注目" }
};

// 選択肢のラベル
const LETTERS = ["A", "B", "C", "D"];

// 問題文の空欄（_____ または -------）
const BLANK = /_{3,}|-{3,}/;

// 読み込んだ本問すべて
let allQuestions = [];

// この回に出題する問題（allQuestions から選んだ数だけ取り出す）
let questions = [];

// ブラウザに保存する（localStorage が使えない環境でも止まらないよう try/catch で囲む）
const storage = {
    get: function(key, fallback) {
        try {
            const value = localStorage.getItem(key);
            return value === null ? fallback : value;
        } catch (e) {
            return fallback;
        }
    },
    set: function(key, value) {
        try {
            localStorage.setItem(key, String(value));
        } catch (e) {
            // 保存できなくても動作は続ける
        }
    }
};

// モード（"practice"＝じっくり練習 / "exam"＝本番チャレンジ）
const MODES = ["practice", "exam"];
let mode = storage.get("toeic.mode", "practice");
if (MODES.indexOf(mode) === -1) {
    mode = "practice";
}

// 出題数（"10" / "20" / "50" / "all"）
const COUNTS = ["10", "20", "50", "all"];
let count = storage.get("toeic.count", "10");
if (COUNTS.indexOf(count) === -1) {
    count = "10";
}

// 残り何秒からタイマーバーを赤くするか
const DANGER_SECONDS = 5;

// 文字列の前後の空白を取る（空欄なら ""）
function clean(value) {
    return typeof value === "string" ? value.trim() : "";
}

// CSVの1行を、アプリ内で使う問題オブジェクトに変換する
function toQuestion(row) {
    return {
        id: clean(row.id) || clean(row.ID),
        set: clean(row.set) || "main",
        tag: clean(row.tag),
        timeLimit: Number(row.timeLimit),
        answer: Number(row.answer),
        sentence: clean(row.question),
        translation: clean(row.translation),
        explanation: clean(row.explanation),
        choices: LETTERS.map(function(L) {
            return {
                t: clean(row["choice" + L]),
                pos: clean(row["choice" + L + "_pos"]),
                ja: clean(row["choice" + L + "_ja"]),
                why: clean(row["choice" + L + "_why"])
            };
        })
    };
}

// 出題に必要な項目がそろっているか確認する
function isValidQuestion(q) {
    return q.sentence !== "" &&
        q.choices.every(function(c) {
            return c.t !== "";
        }) &&
        Number.isInteger(q.answer) &&
        q.answer >= 0 &&
        q.answer <= 3 &&
        Number.isFinite(q.timeLimit) &&
        q.timeLimit > 0;
}

// CSVを読み込む関数
function loadQuestions() {


    Papa.parse(csvUrl, {
        download: true,
        header: true,
        skipEmptyLines: "greedy",

        complete: function(results) {

            // 正しい行だけを残し、本問（set が main）だけを出題する
            allQuestions = results.data
                .map(toQuestion)
                .filter(isValidQuestion)
                .filter(function(q) {
                    return q.set === "main";
                });

            console.log("読み込んだ問題数：" + allQuestions.length);

            if (results.errors.length > 0) {
                console.warn("CSV読み込み時の警告", results.errors);
            }

            if (allQuestions.length > 0) {
                $("#count-all-num").text(allQuestions.length);
                $("#load-status").text("全" + allQuestions.length + "問を読み込みました");
                $("#start").prop("disabled", false);
            } else {
                $("#load-status").text("問題データがありません。");
            }
        },

        error: function(error) {
            console.error("CSV読み込みエラー", error);
            $("#load-status").text("問題の読み込みに失敗しました。");
        }
    });
}

// ② ゲームの状態を管理する
let questionIndex = 0;
let seconds = 0;
let timerId = null;
let answered = false;
let correctCount = 0; // この回の正解数

// この回の回答記録
// { q: 問題, chosen: 0〜3（時間切れは -1）, correct: 正解か, timeout: 時間切れか, conf: "sure" | "guess" | null }
let records = [];

// ===== 読み上げ（Web Speech API） =====
const canSpeak = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;

// 読み上げの速さ（0.7＝ゆっくり / 1＝普通）
let rate = storage.get("toeic.rate", "1");
if (rate !== "0.7" && rate !== "1") {
    rate = "1";
}

// 空欄に正解を入れた完成文（読み上げ用）
function completedSentence(q) {
    return q.sentence.replace(BLANK, q.choices[q.answer].t);
}

// 英語（en-US）の声を選ぶ（見つからなければブラウザに任せる）
function englishVoice() {
    const voices = window.speechSynthesis.getVoices();
    return voices.find(function(v) { return v.lang === "en-US"; }) ||
        voices.find(function(v) { return /^en[-_]/i.test(v.lang); }) ||
        null;
}

// 英文を読み上げる
function speak(text) {
    if (!canSpeak) {
        return;
    }
    window.speechSynthesis.cancel(); // 読み上げ中なら止めてから読み直す

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.rate = Number(rate);

    const voice = englishVoice();
    if (voice) {
        utterance.voice = voice;
    }

    window.speechSynthesis.speak(utterance);
}

// 読み上げを止める
function stopSpeaking() {
    if (canSpeak) {
        window.speechSynthesis.cancel();
    }
}

// 連続正解数（回をまたいで続くよう localStorage に保存する）
let streak = parseInt(storage.get("toeic.streak", "0"), 10);
if (!Number.isInteger(streak) || streak < 0) {
    streak = 0;
}

// ご褒美が出る連続正解数（10 → 20 → 50 の順に挑戦）
const MILESTONES = [10, 20, 50];

// 次の目標（すべて達成していたら null）
function nextGoal(s) {
    for (let i = 0; i < MILESTONES.length; i++) {
        if (s < MILESTONES[i]) {
            return MILESTONES[i];
        }
    }
    return null;
}

// 連続正解数を保存して、バーを更新する
function setStreak(value) {
    streak = value;
    storage.set("toeic.streak", streak);
    updateStreakBars();
}

// ご褒美までの連続正解バー（スタート画面と問題画面の両方）を更新する
function updateStreakBars() {
    const goal = nextGoal(streak);

    $(".js-streak-count").text(streak);

    if (goal === null) {
        $(".js-streak-goal").text("🏆 50問達成！");
        $(".js-streak-fill").css("width", "100%");
        $(".streak-meter").addClass("is-complete");
    } else {
        $(".js-streak-goal").text("🎁 " + goal + "問まで あと" + (goal - streak) + "問");
        $(".js-streak-fill").css("width", (streak / goal * 100) + "%");
        $(".streak-meter").removeClass("is-complete");
    }
}

// 選択肢ボタンを取得する（0〜3）
function answerButton(i) {
    return $("#answer" + (i + 1));
}

// スタート画面と問題画面を切り替える
function showScreen(name) {
    $("#screen-start").prop("hidden", name !== "start");
    $("#screen-quiz").prop("hidden", name !== "quiz");
    window.scrollTo(0, 0);
}

// 進捗バーを更新する（done＝回答済みの問題数）
function updateProgress(done) {
    const total = questions.length;
    const current = Math.min(questionIndex + 1, total);

    $("#progress-text").text(current + " / " + total);
    $("#progress-fill").css("width", (done / total * 100) + "%");
    $("#progress-bar").attr({ "aria-valuemax": total, "aria-valuenow": done });
}

// タイマーバーを更新する
function updateTimer(limit) {
    $("#timer").text(seconds);
    $("#timer-fill").css("width", (seconds / limit * 100) + "%");
    $("#timer-box").toggleClass("is-danger", seconds <= DANGER_SECONDS);
}

// タイマーバーを満タンに戻す（戻すときはアニメーションさせない）
function resetTimerBar(limit) {
    const $fill = $("#timer-fill").addClass("no-anim");
    updateTimer(limit);
    $fill[0].offsetHeight; // 再描画させてからアニメーションを戻す
    $fill.removeClass("no-anim");
}

// ③ 問題を画面に表示する
function showQuestion() {
    answered = false;
    const current = questions[questionIndex];

    $("#question-number").text("Question " + (questionIndex + 1));
    updateProgress(questionIndex);

    $("#question").text(current.sentence);

    // 選択肢ボタンを通常の表示に戻す
    current.choices.forEach(function(c, i) {
        answerButton(i)
            .removeClass("is-card is-correct is-wrong")
            .text(LETTERS[i] + ". " + c.t);
    });

    $("#result").text("");
    $("#review").prop("hidden", true);
    $("#explanation").text("");
    $("#celebration").text("");
    $("#confidence").prop("hidden", true);
    stopSpeaking();

    $(".answers button").prop("disabled", false);
    $("#next").prop("hidden", true);


    // 本番チャレンジのときだけタイマーを動かす
    if (mode === "exam") {
        seconds = current.timeLimit;
        resetTimerBar(current.timeLimit);
        startTimer(current.timeLimit);
    }
}


// 完成文（空欄に正解を入れ、正解部分をハイライト）を表示する
function showFullSentence(current) {
    const parts = current.sentence.split(BLANK);
    const $p = $("#full-sentence").empty();

    $p.append(document.createTextNode(parts[0]));
    $p.append($("<mark>").text(current.choices[current.answer].t));
    $p.append(document.createTextNode(parts.slice(1).join("")));
}

// 4つの選択肢ボタンを解説カードに変える
function showChoiceCards(current, selected) {
    current.choices.forEach(function(c, i) {
        const $btn = answerButton(i).empty().addClass("is-card");

        if (i === current.answer) {
            $btn.addClass("is-correct");
        } else if (i === selected) {
            $btn.addClass("is-wrong");
        }

        // 見出し：A. 単語　品詞
        const $head = $("<span>").addClass("card-head")
            .text(LETTERS[i] + ". " + c.t);
        if (c.pos) {
            $head.append($("<span>").addClass("card-pos").text(c.pos));
        }
        $btn.append($head);

        if (c.ja) {
            $btn.append($("<span>").addClass("card-ja").text(c.ja));
        }
        if (c.why) {
            $btn.append($("<span>").addClass("card-why").text(c.why));
        }
    });
}

// 回答後の解説を表示する
function showReview(current, selected) {
    showFullSentence(current);
    $("#translation").text(current.translation);

    const tag = TAGS[current.tag];
    if (tag) {
        $("#point").empty()
            .append($("<strong>").text("💡 " + tag.label + "："))
            .append(document.createTextNode(tag.rule));
    } else {
        $("#point").empty();
    }

    $("#review").prop("hidden", false);

    showChoiceCards(current, selected);

    // 選択肢ごとの解説がない問題では、これまでの解説文を表示する
    const hasChoiceNotes = current.choices.some(function(c) {
        return c.why !== "";
    });
    $("#explanation").text(hasChoiceNotes ? "" : current.explanation);
}


 // ④ 正解・不正解を判定する
function checkAnswer(selected) {

    // すでに回答済みなら何もしない
    if (answered === true) {
        return;
    }

    // 回答済みにする
    answered = true;

    // タイマーを止める
    clearInterval(timerId);

    const current = questions[questionIndex];

    // 正解した場合
    if (selected === current.answer) {

        setStreak(streak + 1);
        correctCount++;
        $("#result").text("⭕ 正解！");

        // 連続正解数に応じたご褒美
        if (streak === 10) {
            $("#celebration").text("👏 10問連続正解！すごい！");
            showClapEffect();

        } else if (streak === 20) {
            $("#celebration").text("🎆 20問連続正解！おめでとう！");
            showFireworkEffect();

        } else if (streak === 50) {
            $("#celebration").text("👑 TOEICの神！！！");
            showGodEffect();
        }

    // 時間切れの場合
    } else if (selected === -1) {

        setStreak(0);
        $("#result").text("⌛ 時間切れ！不正解です");

    // 不正解の場合
    } else {

        setStreak(0);
        $("#result").text("❌ おしい！不正解");
    }

    // 回答を記録する（自信度は「次の問題へ」を押したときに確定する）
    const correct = selected === current.answer;
    records.push({
        q: current,
        chosen: selected,
        correct: correct,
        timeout: selected === -1,
        conf: correct ? "sure" : null
    });

    // 正解したときだけ自信度チェックを出す（初期値は「自信あり」）
    $("input[name='conf'][value='sure']").prop("checked", true);
    $("#confidence").prop("hidden", !correct);

    // 進捗バーを1問分進める
    updateProgress(questionIndex + 1);

    // 完成文・和訳・ポイント・選択肢ごとの解説を表示
    showReview(current, selected);

    // ボタンを無効にして二重回答を防止
    $(".answers button").prop("disabled", true);

    // 次の問題へボタンを表示
    $("#next").prop("hidden", false);
}


// ⑤ 4つの選択肢をクリックしたとき
$("#answer1").on("click", function() {
    checkAnswer(0);
});

$("#answer2").on("click", function() {
    checkAnswer(1);
});

$("#answer3").on("click", function() {
    checkAnswer(2);
});

$("#answer4").on("click", function() {
    checkAnswer(3);
});

// タイマーを動かす関数
function startTimer(limit) {

    // 前のタイマーが残っていたら止める
    clearInterval(timerId);

    // 1秒ごとに繰り返す
    timerId = setInterval(function() {

        seconds = seconds - 1;

        updateTimer(limit);

        if (seconds <= 0) {
            checkAnswer(-1);
        }

    }, 1000);
}

// ⑥ 次の問題へ進む
$("#next").on("click", function() {

    // 正解した問題の自信度を確定する
    const last = records[records.length - 1];
    if (last && last.correct) {
        last.conf = $("input[name='conf']:checked").val();
    }

    questionIndex++;

    if (questionIndex < questions.length) {
        showQuestion();
    } else {
        showFinish();
    }
});

// 全問終了の表示
function showFinish() {
    $("#question-number").text("FINISH!");
    $("#question").text("全問終了！お疲れさまでした 🎉");
    // 勘で正解した数
    const guessCount = records.filter(function(r) {
        return r.correct && r.conf === "guess";
    }).length;

    let score = questions.length + "問中 " + correctCount + "問正解";
    if (guessCount > 0) {
        score += "（うち🎲勘 " + guessCount + "問）";
    }
    $("#score").text(score);

    stopSpeaking();
    $(".answers").hide();
    $("#result").text("");
    $("#review").prop("hidden", true);
    $("#explanation").text("");
    $("#celebration").text("");
    $("#confidence").prop("hidden", true);
    $("#next").prop("hidden", true);
    $("#back-to-start").prop("hidden", false);
}

// ⑦ スタートボタン：選んだモードで1回分を始める
$("#start").on("click", function() {

    mode = $("input[name='mode']:checked").val();
    storage.set("toeic.mode", mode);

    // じっくり練習ではタイマーを表示しない
    $("#timer-box").prop("hidden", mode !== "exam");

    count = $("input[name='count']:checked").val();
    storage.set("toeic.count", count);

    // 全問をランダムに並べ替えて、選んだ数だけ取り出す
    const n = count === "all" ? allQuestions.length : Number(count);
    questions = shuffle(allQuestions.slice()).slice(0, n);

    questionIndex = 0;
    correctCount = 0;
    records = [];

    $(".answers").show();
    $("#score").text("");
    $("#back-to-start").prop("hidden", true);

    showScreen("quiz");
    showQuestion();
});

// スタートに戻る
$("#back-to-start").on("click", function() {
    clearInterval(timerId);
    stopSpeaking();
    showScreen("start");
});

// 🔊 英文を聞く
$("#speak").on("click", function() {
    speak(completedSentence(questions[questionIndex]));
});

// 読み上げの速さを切り替える（選んだ速さは保存する）
$("input[name='rate']").on("change", function() {
    rate = $(this).val();
    storage.set("toeic.rate", rate);
});

// 前回選んだモード・出題数・読み上げの速さを選択状態にしておく
$("input[name='mode'][value='" + mode + "']").prop("checked", true);
$("input[name='count'][value='" + count + "']").prop("checked", true);
$("input[name='rate'][value='" + rate + "']").prop("checked", true);

// 読み上げに対応していないブラウザでは案内を出す
if (!canSpeak) {
    $("#speak").prop("disabled", true);
    $("#speak-unsupported").prop("hidden", false);
} else {
    // Chrome は最初の呼び出しで声の一覧が空のことがあるので、先に読み込ませておく
    window.speechSynthesis.getVoices();
}

// 保存されている連続正解数でバーを表示しておく
updateStreakBars();


 // 配列の順番をランダムに並べ替える関数（並べ替えた配列を返す）
function shuffle(list) {

    for (let i = list.length - 1; i > 0; i--) {

        // 0〜iの中からランダムに番号を選ぶ
        const j = Math.floor(Math.random() * (i + 1));

        // 2つの要素の場所を交換する
        [list[i], list[j]] = [list[j], list[i]];
    }

    return list;
}




// 拍手GIFを表示する関数
function showClapEffect() {

    // GIFのアニメーションを最初から再実行
    $("#clap-effect img").css("animation", "none");

    // 拡大アニメーションを再設定
    $("#clap-effect img")[0].offsetHeight;
    $("#clap-effect img").css("animation", "");

    // 拍手を表示する
    $("#clap-effect").css("display", "flex");

    // 3秒後に非表示にする
    setTimeout(function() {
        $("#clap-effect").hide();
    }, 3000);
}


// 花火GIFを表示する関数
function showFireworkEffect() {

    // 花火の拡大アニメーションをリセット
    $("#firework-effect img").css("animation", "none");

    // アニメーションを再設定
    $("#firework-effect img")[0].offsetHeight;
    $("#firework-effect img").css("animation", "");

    // 花火を画面全体に表示
    $("#firework-effect").css("display", "flex");

    // 4秒後に非表示にする
    setTimeout(function() {
        $("#firework-effect").hide();
    }, 4000);
}



// TOEICの神GIFを表示する関数
function showGodEffect() {

    // GIFの拡大アニメーションをリセット
    $("#god-effect img").css("animation", "none");

    // 拡大アニメーションを再設定
    $("#god-effect img")[0].offsetHeight;
    $("#god-effect img").css("animation", "");

    // TOEICの神を表示
    $("#god-effect").css("display", "flex");

    // 4秒後に非表示にする
    setTimeout(function() {
        $("#god-effect").hide();
    }, 4000);
}




// スプレッドシートから問題を読み込む
loadQuestions();