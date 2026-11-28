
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

// 問題を保存する配列（本問だけ）
let questions = [];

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

    $("#question").text("問題を読み込み中...");

    Papa.parse(csvUrl, {
        download: true,
        header: true,
        skipEmptyLines: "greedy",

        complete: function(results) {

            // 正しい行だけを残し、本問（set が main）だけを出題する
            questions = results.data
                .map(toQuestion)
                .filter(isValidQuestion)
                .filter(function(q) {
                    return q.set === "main";
                });

            console.log("読み込んだ問題数：" + questions.length);

            if (results.errors.length > 0) {
                console.warn("CSV読み込み時の警告", results.errors);
            }

            if (questions.length > 0) {
                shuffleQuestions(); // 問題をランダムに並べ替える
                showQuestion();
            } else {
                $("#question").text("問題データがありません。");
            }
        },

        error: function(error) {
            console.error("CSV読み込みエラー", error);
            $("#question").text("問題の読み込みに失敗しました。");
        }
    });
}

// ② ゲームの状態を管理する
let questionIndex = 0;
let seconds = 0;
let timerId = null;
let streak = 0; // 連続正解数
let answered = false;

// 選択肢ボタンを取得する（0〜3）
function answerButton(i) {
    return $("#answer" + (i + 1));
}

// ③ 問題を画面に表示する
function showQuestion() {
    answered = false;
    const current = questions[questionIndex];

    $("#question-number").text("Question " + (questionIndex + 1));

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

    $(".answers button").prop("disabled", false);
    $("#next").prop("hidden", true);


    seconds = current.timeLimit;
    $("#timer").text(seconds);
    startTimer();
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

        streak++;
        $("#result").text("⭕ 正解！");

        // 連続正解数に応じたご褒美
        if (streak === 15) {
            $("#celebration").text("👏 15問連続正解！すごい！");
            showClapEffect();

        } else if (streak === 30) {
            $("#celebration").text("🎆 30問連続正解！おめでとう！");
            showFireworkEffect();

        } else if (streak === 50) {
            $("#celebration").text("👑 TOEICの神！！！");
            showGodEffect();
        }

    // 時間切れの場合
    } else if (selected === -1) {

        streak = 0;
        $("#result").text("⌛ 時間切れ！不正解です");

    // 不正解の場合
    } else {

        streak = 0;
        $("#result").text("❌ おしい！不正解");
    }

    // 連続正解数を画面に表示
    $("#streak").text(streak);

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
function startTimer() {

    // 前のタイマーが残っていたら止める
    clearInterval(timerId);

    // 1秒ごとに繰り返す
    timerId = setInterval(function() {

        seconds = seconds - 1;

        $("#timer").text(seconds);

        if (seconds <= 0) {
            checkAnswer(-1);
        }

    }, 1000);
}

// ⑥ 次の問題へ進む
$("#next").on("click", function() {

    questionIndex++;

    if (questionIndex < questions.length) {
        showQuestion();
    } else {
        $("#question-number").text("FINISH!");
        $("#question").text("全問終了！お疲れさまでした 🎉");

        $(".answers button").hide();
        $("#next").prop("hidden", true);
    }
});


 // 問題の順番をランダムに並べ替える関数
function shuffleQuestions() {

    for (let i = questions.length - 1; i > 0; i--) {

        // 0〜iの中からランダムに番号を選ぶ
        const j = Math.floor(Math.random() * (i + 1));

        // 2つの問題の場所を交換する
        [questions[i], questions[j]] = [questions[j], questions[i]];
    }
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