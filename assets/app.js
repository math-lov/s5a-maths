/* ==========================================================================
   5A 數學溫習站 · 前端
   純靜態、無框架、無 build step。兩種頁面共用這一支檔案：
     body[data-page="index"]  首頁（測驗／課題按鈕牆）
     body[data-page="quiz"]   測驗檢討頁（每題一頁：題目 + 題解）

   數學渲染沿用「自學追上站」（DSEPass）已驗證的兩路機制：
     data-tex        → katex.render（整串 LaTeX）
     data-tex-inline → renderMathInElement（文字中的 $...$）
   語言：body[data-lang] = zh | en | both，由 CSS 決定顯示哪一份文字。
   進度：localStorage（s5a-progress:v1），只存在學生自己的瀏覽器。
   ========================================================================== */
(function () {
  "use strict";

  var LANG_KEY = "s5a-lang";
  var PROG_KEY = "s5a-progress:v1";
  var SOL_KEY = "s5a-sol:v2";
  var INDEX = window.S5A_INDEX || { site: { parts: [] }, parts: [] };
  var FIGS = window.S5A_FIGURES || {};
  var PART = null;
  var PAGE = document.body.getAttribute("data-page") || "index";
  var LANGS = ["zh", "en", "both"];

  /* 介面文字（跟 body[data-lang] 一起切換） */
  var UI = {
    solHide: { zh: "收起題解", en: "Hide solutions" },
    solShow: { zh: "顯示題解", en: "Show solutions" },
    /* 箭頭屬語言中立的裝飾，唔會寫入 UI 文字：否則「中英」並列會出兩個箭頭
       （見 setPairArrow） */
    backHome: { zh: "主目錄", en: "Home" },
    overview: { zh: "總覽", en: "Overview" },
    prev: { zh: "上一題", en: "Previous" },
    next: { zh: "下一題", en: "Next" },
    backOverview: { zh: "回總覽", en: "Overview" },
    mark: { zh: "標記為已掌握", en: "Mark as mastered" },
    /* 狀態符號（✓）唔寫入字串：否則「中英」並列會出兩次（見 setPairArrow） */
    marked: { zh: "已掌握", en: "Mastered" },
    /* 判斷題（Section Check）逐小題作答 */
    tfTrue: { zh: "正確", en: "Correct" },
    tfFalse: { zh: "錯誤", en: "Incorrect" },
    tfRetry: { zh: "再試一次", en: "Try again" },
    tfAll: { zh: "這一題全部小題都答對了", en: "All parts of this question are correct" },
    /* solution.alt：另一個做法（參考），預設收起，不作為第一解法 */
    altMore: { zh: "另一個做法（參考）", en: "Another approach (reference)" },
    /* question.parse 拆句層：英文原句 → 中文意思 → 這句要做的數學動作（預設收起） */
    parseMore: { zh: "拆句：一句一句讀", en: "Sentence by sentence" },
    parseStem: { zh: "題幹", en: "Question stem" },
    parseMeaning: { zh: "意思", en: "Meaning" },
    parseMove: { zh: "要做", en: "Do this" },
    /* 教學卡（part.cards，顯示在該節的總覽頁） */
    cards: { zh: "教學卡", en: "Concept cards" },
    cardWarn: { zh: "常犯錯誤", en: "Common pitfall" },
    secA: { zh: "甲部", en: "Sec A" },
    secB: { zh: "乙部", en: "Sec B" },
    secQ: { zh: "快測", en: "Quick check" },
    classwork: { zh: "課本練習", en: "Classwork" },
    comingSoon: { zh: "即將推出", en: "Coming soon" },
    qList: { zh: "題目一覽", en: "Question list" },
    answer: { zh: "答案", en: "Answer" },
    solution: { zh: "題解", en: "Solution" },
    whyWrong: { zh: "為甚麼會選錯？（看看偏差出在哪一步）", en: "Why the other options are wrong — see where the slip is" },
    commonErr: { zh: "常見錯誤（做完之後，檢查自己有沒有踩中）", en: "Common mistakes — check these after finishing" },
    tip: { zh: "帶得走的技巧：", en: "Take-away tip: " },
    bonus: { zh: "加分題", en: "Bonus" },
    hint: {
      zh: "先自己在紙上做一次；需要方向才按提示，不要一開始就看答案。",
      en: "Try it on paper first. Use a hint only when you need a nudge — don't jump straight to the answer."
    },
    usage: {
      zh: "每題一頁，答案與題解預設收起 —— 先自己動手做一次：選擇題揀好選項再按「提交答案」；長題把每小題的答案填在輸入格再提交。做完才按右上角「顯示題解」核對步驟。",
      en: "One question per page, with answers and solutions hidden by default — do it yourself first: for MC pick an option then press 'Submit answer'; for long questions type each part's answer and submit. Only then press 'Show solutions' at the top right."
    },
    usageLabel: { zh: "用法：", en: "How to use: " },
    resetAsk: {
      zh: "要清除這部裝置上的「已掌握」記錄嗎？",
      en: "Clear the 'mastered' records on this device?"
    },
    okToast: { zh: "答對了", en: "Correct" },
    missToast: { zh: "差一點 —— 看看下面「為甚麼會選錯」", en: "Close — see why the other options are wrong below" },
    /* 鷹架：乘／除以負數要轉向的高亮標籤 */
    flipNote: {
      zh: "【注意】兩邊乘以／除以負數，不等號必須轉向",
      en: "Note: reverse the inequality sign when multiplying or dividing by a negative number"
    },
    /* 評分代號圖例（DSE marking scheme codes） */
    markLegend: {
      zh: "步驟分圖例：(1M)＝方法分（Method mark）；(1A)＝答案分（Accuracy mark）",
      en: "Marking codes: (1M) = method mark; (1A) = accuracy (answer) mark"
    },
    /* 「一鍵複製 LLM 提問 Prompt」介面文字 */
    copyPrompt: { zh: "複製提問 Prompt（整題）", en: "Copy prompt (whole question)" },
    askStep: { zh: "問 AI", en: "Ask AI" },
    pmTitle: {
      zh: "複製提問 Prompt —— 可貼到任何 AI 再追問",
      en: "Copy a prompt — paste it into any AI and keep asking"
    },
    pmDoubt: { zh: "我唔明白的地方（可留空，越具體越好）", en: "What I don't understand (optional — be specific)" },
    pmCopy: { zh: "複製", en: "Copy" },
    pmClose: { zh: "關閉", en: "Close" },
    pmCopied: { zh: "已複製 —— 可以貼去 AI 再問", en: "Copied — paste it into your AI" },
    pmCopyFail: { zh: "複製失敗，請手動選取下面的文字複製", en: "Copy failed — please select the text below and copy manually" },
    /* MC：揀好選項之後按這個才對答案（唔會一點即對） */
    check: { zh: "提交答案", en: "Submit answer" },
    stickySubmit: { zh: "提交", en: "Submit" },
    /* 快測（ch17-qc）：即時回饋／提交後回饋、輸入框與多選格 */
    quickSubmit: { zh: "提交答案", en: "Submit answer" },
    /* 長題：在題目最後輸入每小題的數字答案，提交後逐格顯示對錯 */
    ansTitle: { zh: "輸入答案核對", en: "Check your answers" },
    ansHint: {
      zh: "做完先在這裡填每小題的答案（填數字；分數寫 a/b，或者寫同一個數值、準確至 3 位有效數字的小數），按「提交答案」才知對唔對。",
      en: "After working it out, type each part's answer here (a number; write fractions as a/b, or the same value as a decimal correct to 3 significant figures), then press submit to check."
    },
    ansNeedFill: { zh: "先填答案，再按提交。", en: "Fill in your answers first, then submit." },
    ansAllOk: {
      zh: "全部答對 —— 可以按右上角「顯示題解」核對步驟。",
      en: "All correct — press 'Show solutions' at the top right to check the steps."
    },
    ansSomeBad: {
      zh: "有幾格唔啱，改一改再提交（未對的格可以再試）。",
      en: "Some answers are off — fix them and submit again (the ones not yet correct stay open)."
    },
    paperHowTo: { zh: "點做這份卷", en: "How to work through this paper" },
    startTitle: { zh: "接下來", en: "Next up" },
    startStart: { zh: "開始第一題", en: "Start the first question" },
    startContinue: { zh: "繼續這一題", en: "Continue this question" },
    startBrowse: { zh: "看全部課題", en: "Browse all topics" },
    startDone: { zh: "全部題目都已掌握", en: "Every question is mastered" },
    startDoneNote: { zh: "可以隨時重溫任何一份卷。", en: "You can revisit any paper at any time." },
    startDoneAction: { zh: "重溫測驗檢討", en: "Review a quiz" },
    chapterMore: { zh: "這一章怎樣溫習", en: "How this chapter works" },
    /* 全班表現（part.classPerf ＋ 每題 q.classPerf）：總覽頁統計表與每題的 chips */
    classPerf: { zh: "全班表現", en: "Class performance" },
    perfCohort: { zh: "全班人數", en: "Students" },
    perfMean: { zh: "平均分", en: "Mean" },
    perfMedian: { zh: "中位數", en: "Median" },
    perfPass: { zh: "及格率", en: "Pass rate" },
    perfTable: { zh: "逐題平均分與答對率（由易到難）", en: "Average and facility rate by question (easiest first)" },
    perfQ: { zh: "題號", en: "Question" },
    perfAvg: { zh: "平均 / 滿分", en: "Average / full" },
    perfRate: { zh: "答對率", en: "Facility" },
    perfJump: { zh: "點一列可以跳去那一題", en: "Click a row to jump to that question" },
    quickMultiHint: { zh: "可多選：把所有符合條件的組合都剔上。", en: "Multiple answers: tick every combination that satisfies the condition." },
    quickNeedPick: { zh: "先揀答案（數字可以自己填），再按提交。", en: "Choose an answer (you may type a number), then submit." },
    quickMethodOnly: { zh: "方法揀啱，數字再諗多次。", en: "Right method — have another go at the number." },
    quickNumberOnly: { zh: "數量啱，但用錯咗方法。", en: "Right number, but the wrong method." },
    quickMissBoth: { zh: "兩樣都未啱，睇清楚提示再試。", en: "Both are off — read the hint and try again." },
    quickTick: { zh: "剔", en: "Tick" },
    fbCorrect: { zh: "正確！", en: "Correct!" },
    fbCorrectSub: {
      zh: "做得好 —— 向下睇題解，確認自己每一步都真係明。",
      en: "Nice work — read the steps below and check that you really understand each one."
    },
    fbWrong: { zh: "唔係這一個", en: "Not quite" },
    fbRetrySub: {
      zh: "再試一次 —— 先睇清楚題目問甚麼，再選過。",
      en: "Try again — re-read what the question asks, then choose another option."
    },
    fbRevealSub: {
      zh: "正確答案已標成綠色，請向下睇題解，找出偏差喺邊一步。",
      en: "The correct answer is highlighted in green — read the steps below to see where you went wrong."
    },
    /* P1：逐步提示（hint）模式 */
    showAllSol: { zh: "顯示全部題解", en: "Show all steps" },
    hintsDone: { zh: "提示已全部顯示 —— 再按一次可睇埋陷阱與技巧。", en: "All hints shown — press again to see the traps and tips too." },
    showAnswer: { zh: "顯示答案", en: "Show answer" },
    hideAnswer: { zh: "收起答案", en: "Hide answer" },
    pmHint: {
      zh: "先寫下你卡住的地方，勾選想要的選項，再按「複製」。下面的內容可以直接修改。",
      en: "Write where you are stuck, tick the options you want, then press Copy. You can edit the text below directly."
    }
  };

  /* ── 儲存 ───────────────────────────────────────────────────────────── */
  function loadStore() {
    try {
      var s = JSON.parse(localStorage.getItem(PROG_KEY)) || {};
      s.done = s.done || {};      // { qid: true }
      s.picked = s.picked || {};  // { qid: "A" | "B" | ... }
      s.hints = s.hints || {};    // { qid: 已顯示的提示步數 }
      s.tf = s.tf || {};          // 判斷題逐小題：{ "qid/(a)": true }
      s.ans = s.ans || {};        // 長題輸入答案：{ "qid/(a)": "1440" }
      s.review = s.review || {};
      return s;
    } catch (e) {
      return { done: {}, picked: {}, hints: {}, tf: {}, ans: {}, review: {} };
    }
  }
  var store = loadStore();
  function saveStore() {
    try { localStorage.setItem(PROG_KEY, JSON.stringify(store)); } catch (e) {}
  }
  /* 本次瀏覽才有效的「睇答案」狀態（收起題解時按「顯示答案」才會揭曉；
     刻意不寫入 localStorage —— 換頁／重新載入後回復收起） */
  var PEEKED = {};

  /* ── 語言 ───────────────────────────────────────────────────────────── */
  function getLang() {
    var v = null;
    try { v = localStorage.getItem(LANG_KEY); } catch (e) {}
    return LANGS.indexOf(v) >= 0 ? v : "both";
  }
  function setLang(l) {
    if (LANGS.indexOf(l) < 0) return;
    try { localStorage.setItem(LANG_KEY, l); } catch (e) {}
    applyLang();
  }
  function applyLang() {
    var l = getLang();
    document.body.setAttribute("data-lang", l);
    qsa(".langbar button").forEach(function (b) {
      b.classList.toggle("on", b.getAttribute("data-lang") === l);
      b.setAttribute("aria-pressed", b.getAttribute("data-lang") === l ? "true" : "false");
    });
  }
  function langBar() {
    var bar = el("div", "langbar");
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", "語言 / Language");
    [["zh", "中文"], ["en", "EN"], ["both", "中英"]].forEach(function (p) {
      var b = el("button", null, p[1]);
      b.setAttribute("data-lang", p[0]);
      b.onclick = function () { setLang(p[0]); };
      bar.appendChild(b);
    });
    return bar;
  }

  /* ── 題解顯示／隱藏 ─────────────────────────────────────────────────── */
  function solHidden() {
    var v = null;
    try { v = localStorage.getItem(SOL_KEY); } catch (e) {}
    return v !== "show";
  }
  function setSolHidden(h) {
    try { localStorage.setItem(SOL_KEY, h ? "hide" : "show"); } catch (e) {}
    document.body.setAttribute("data-sol", h ? "hide" : "show");
    qsa("[data-sol-toggle]").forEach(function (b) {
      setPair(b, h ? UI.solShow : UI.solHide);
    });
    if (refreshCurrent) refreshCurrent();   // 重畫，讓「逐步提示」與全部步驟同步
  }
  /* 把一個 {zh, en} 物件寫進節點（兩份都寫入，由 CSS 決定顯示哪份） */
  function setPair(node, obj) {
    node.innerHTML = "";
    node.appendChild(pairSpan(obj));
    return node;
  }
  /* 同上，但箭頭放在雙語之外：並列模式只出一次（「← 主目錄 ← Home」→「← 主目錄 Home」），
     且箭頭是裝飾，唔應該被螢幕閱讀器讀出來 */
  function setPairArrow(node, obj, arrow, side) {
    if (!arrow) return setPair(node, obj);   /* 冇符號時就等於 setPair */
    node.innerHTML = "";
    var arw = el("span", "arw", arrow);
    arw.setAttribute("aria-hidden", "true");
    if (side === "start") node.appendChild(arw);
    node.appendChild(pairSpan(obj));
    if (side !== "start") node.appendChild(arw);
    return node;
  }
  /* 內文式配對：中英各佔一行（句子、圖例用），避免中英黏成一行 */
  function setPairLines(node, obj) {
    node.innerHTML = "";
    node.appendChild(pair(obj, "div", "bi"));
    return node;
  }

  /* ── DOM 小工具 ─────────────────────────────────────────────────────── */
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function go(url) {
    window.__S5A_LAST_NAV = url;
    try { location.href = url; } catch (e) {}
  }
  /* msg：字串或 {zh, en}；symbol（例如 ✓）放雙語之外，並列模式只出一次 */
  function toast(msg, symbol) {
    var t = qs("#toast");
    if (!t) { t = el("div", "toast"); t.id = "toast"; document.body.appendChild(t); }
    if (msg && typeof msg === "object") setPairArrow(t, msg, symbol, "end");
    else t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t.__timer);
    t.__timer = setTimeout(function () { t.classList.remove("show"); }, 1800);
  }
  function scrollToTopOf(node) {
    if (!node || typeof window.scrollTo !== "function") return;
    var bar = qs(".topbar");
    var off = (bar ? bar.getBoundingClientRect().height : 0) + 12;
    var y = node.getBoundingClientRect().top + (window.pageYOffset || 0) - off;
    try { window.scrollTo(0, Math.max(0, y)); } catch (e) {}
  }

  /* ── 數學渲染（兩路機制）────────────────────────────────────────── */
  function tex(node, src, display) {
    if (!src) { node.textContent = "—"; return; }
    node.setAttribute("data-tex", src);
    node.setAttribute("data-display", display ? "1" : "0");
    if (window.katex) {
      try {
        katex.render(src, node, { displayMode: !!display, throwOnError: false, strict: false });
        return;
      } catch (e) { /* 退回純文字 */ }
    }
    node.textContent = src;
  }
  /* 長公式放唔落：math 字串內用 \n 斷行 → 每行一個 .formula-line */
  function formulaBlock(host, src, display) {
    var lines = String(src == null ? "" : src).split(/\r?\n/)
      .map(function (s) { return s.trim(); })
      .filter(function (s) { return s.length; });
    if (lines.length <= 1) { tex(host, src, display); return; }
    host.classList.add("formula-multi");
    lines.forEach(function (ln) {
      var row = el("div", "formula-line");
      tex(row, ln, display);
      host.appendChild(row);
    });
  }
  function autoRender(node) {
    if (!window.renderMathInElement || !node) return;
    try {
      renderMathInElement(node, {
        delimiters: [{ left: "$", right: "$", display: false }],
        ignoredClasses: ["cur"],
        throwOnError: false, strict: false
      });
    } catch (e) {}
  }
  function rerenderAll() {
    if (!window.katex) return false;
    qsa("[data-tex]").forEach(function (n) {
      try {
        katex.render(n.getAttribute("data-tex"), n, {
          displayMode: n.getAttribute("data-display") === "1",
          throwOnError: false, strict: false
        });
      } catch (e) {}
    });
    qsa("[data-tex-inline]").forEach(autoRender);
    return true;
  }
  var CURRENCY_RE = /\\\$/g;
  function htmlWithCurrency(escapedHtml) {
    return escapedHtml.replace(CURRENCY_RE, '<span class="cur">$</span>');
  }
  function richInto(node, s) {
    node.setAttribute("data-tex-inline", "1");
    node.innerHTML = htmlWithCurrency(esc(s)).replace(/\n/g, "<br>");
    return node;
  }
  function rich(s) {
    var d = el("div");
    richInto(d, s || "");
    autoRender(d);
    return d;
  }
  function isProse(s) {
    if (s.indexOf("$") >= 0 || s.indexOf("\\") >= 0) return false;
    return /(^|[^A-Za-z])[A-Za-z]{2,}\s+[A-Za-z]{2,}(?![A-Za-z])/.test(s);
  }
  function mathInto(node, s) {
    if (!s) { node.textContent = "—"; return; }
    if (s.indexOf("$") >= 0 || isProse(s)) { richInto(node, s); autoRender(node); }
    else tex(node, s, false);
  }
  /* 中英雙語文字：兩份都寫入 DOM，由 body[data-lang] 決定顯示哪一份 */
  function pair(obj, tag, cls) {
    var box = el(tag || "div", cls || "bi");
    var zh = el("div", "l-zh");
    var en = el("div", "l-en");
    box.appendChild(richInto(zh, (obj && obj.zh) || ""));
    box.appendChild(richInto(en, (obj && obj.en) || ""));
    autoRender(box);
    return box;
  }
  function pairSpan(obj) {
    var box = el("span", "bi");
    var zh = el("span", "l-zh");
    var en = el("span", "l-en");
    box.appendChild(richInto(zh, (obj && obj.zh) || ""));
    box.appendChild(richInto(en, (obj && obj.en) || ""));
    autoRender(box);
    return box;
  }

  /* ── 圖 ─────────────────────────────────────────────────────────────── */
  function figureNode(fid) {
    var f = FIGS[fid];
    if (!f || !f.svg) return null;
    var box = el("div", "fig" + (f.wide ? " fig-wide" : ""));
    box.innerHTML = f.svg;
    var wrap = el("div");
    wrap.appendChild(box);
    if (f.caption && (f.caption.zh || f.caption.en)) {
      wrap.appendChild(pair(f.caption, "div", "fig-cap bi"));
    }
    return wrap;
  }

  /* ── 首頁 ───────────────────────────────────────────────────────────── */
  function partProgress(part) {
    var total = (part.stats && part.stats.questions) || 0;
    if (!total) return 0;
    var done = 0;
    (part.qids || []).forEach(function (qid) { if (store.done[qid]) done++; });
    return Math.min(100, Math.round(done / total * 100));
  }

  function masteredTotals() {
    var done = 0, total = 0;
    (INDEX.parts || []).forEach(function (p) {
      (p.qids || []).forEach(function (qid) {
        total++;
        if (store.done[qid]) done++;
      });
    });
    return { done: done, total: total };
  }

  /* 首頁「接下來」：按現有 localStorage 進度找第一個未掌握的題目。
     不新增儲存欄位，也不用「上次到訪」之類無法追溯的狀態。 */
  function nextLesson() {
    var parts = INDEX.parts || [];
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i], qids = p.qids || [];
      for (var j = 0; j < qids.length; j++) {
        if (!store.done[qids[j]]) {
          return { part: p, qid: qids[j], page: j + 1 };
        }
      }
    }
    return null;
  }

  function renderStartPanel() {
    var host = qs("#start-panel");
    if (!host) return;
    var parts = INDEX.parts || [];
    if (!parts.length) { host.style.display = "none"; return; }
    host.innerHTML = "";
    var next = nextLesson();
    var totals = masteredTotals();
    var copy = el("div", "start-copy");
    var heading = el("h2", "start-heading");
    heading.appendChild(pairSpan(next ? UI.startTitle : UI.startDone));
    copy.appendChild(heading);

    var actions = el("div", "start-actions");
    if (next) {
      var partLine = el("div", "start-part");
      partLine.appendChild(pairSpan(next.part.title || next.part.unit || { zh: next.part.id, en: next.part.id }));
      copy.appendChild(partLine);
      var partQids = next.part.qids || [];
      if (partQids.length) {
        var partDone = 0;
        partQids.forEach(function (qid) { if (store.done[qid]) partDone++; });
        var code = next.qid.slice(next.qid.lastIndexOf("-") + 1);
        var meta = el("div", "start-meta");
        meta.appendChild(pairSpan({
          zh: code + " · 已掌握 " + partDone + " / " + partQids.length + " 題",
          en: code + " · " + partDone + " / " + partQids.length + " mastered"
        }));
        copy.appendChild(meta);
      }
      var start = el("button", "btn btn-primary");
      setPair(start, totals.done ? UI.startContinue : UI.startStart);
      start.onclick = function () {
        go("quiz.html?c=" + encodeURIComponent(next.part.id) + "&p=" + next.page);
      };
      actions.appendChild(start);
    } else {
      var doneNote = el("div", "start-part");
      doneNote.appendChild(pairSpan(UI.startDoneNote));
      copy.appendChild(doneNote);
      var review = el("button", "btn btn-primary");
      setPair(review, UI.startDoneAction);
      review.onclick = function () {
        var firstQuiz = parts.filter(function (x) { return x.group !== "classwork"; })[0] || parts[0];
        go("quiz.html?c=" + encodeURIComponent(firstQuiz.id) + "&p=0");
      };
      actions.appendChild(review);
    }

    var browse = el("button", "btn btn-ghost");
    setPair(browse, UI.startBrowse);
    browse.onclick = function () {
      var target = qs("#parts");
      if (target && target.scrollIntoView) target.scrollIntoView({ block: "start" });
    };
    actions.appendChild(browse);

    host.appendChild(copy);
    host.appendChild(actions);
  }
  /* ── 課本練習（章 → 節；節數可加減，資料放在 site.json）────────────────── */
  function chapters() {
    var cw = (INDEX.site || {}).classwork || {};
    return cw.chapters || [];
  }
  function chapterOf(id) {
    var out = null;
    chapters().forEach(function (c) { if (c.id === id) out = c; });
    return out;
  }
  function chapterPartIds(ch) {
    return ((ch && ch.sections) || []).map(function (s) { return s.part; }).filter(Boolean);
  }
  function chapterStats(ch) {
    var q = 0, m = 0, done = 0, total = 0, live = 0;
    chapterPartIds(ch).forEach(function (id) {
      var p = metaOf(id);
      if (!p) return;
      live++;
      q += (p.stats && p.stats.questions) || 0;
      m += (p.stats && p.stats.marks) || 0;
      (p.qids || []).forEach(function (qid) { total++; if (store.done[qid]) done++; });
    });
    return {
      live: live, sections: ((ch && ch.sections) || []).length, questions: q, marks: m,
      done: done, total: total,
      pct: total ? Math.min(100, Math.round(done / total * 100)) : 0
    };
  }
  /* 分頁列／分部按鈕的短標題：有 short 用 short，否則用 title（不寫死甲部／乙部） */
  function secLabel(sec) {
    if (sec && sec.short && (sec.short.zh || sec.short.en)) return sec.short;
    if (sec && sec.title && (sec.title.zh || sec.title.en)) return sec.title;
    return { zh: (sec && sec.id) || "", en: (sec && sec.id) || "" };
  }
  /* 分頁列只放短標籤；完整標題留給總覽按鈕。 */
  function secNavLabel(sec) {
    if (!sec) return { zh: "", en: "" };
    if (sec.short && (sec.short.zh || sec.short.en)) return sec.short;
    if (sec.id === "A") return UI.secA;
    if (sec.id === "B") return UI.secB;
    if (sec.id === "Q") return UI.secQ;
    return secLabel(sec);
  }

  /* 章節頁只顯示第一句摘要；完整說明收在 details，唔會一次過霸滿首屏。
     英文用小數（17.1）唔會斷句：只有標點後面接空白或字尾才算句號。 */
  function firstSentence(s) {
    var text = String(s || "").trim();
    if (!text) return "";
    var zh = text.match(/^[\s\S]*?[。！？]/);
    if (zh) return zh[0].trim();
    var en = text.match(/^[\s\S]*?[.!?](?=\s|$)/);
    return (en ? en[0] : text).trim();
  }

  /* 狀態 class：100% = done、0% < x < 100% = doing、未開始就唔加
     （CSS 會用 .doing／.done 決定左側狀態色條與進度環的顏色） */
  function stateClass(pct) {
    if (pct >= 100) return " done";
    return pct > 0 ? " doing" : "";
  }

  /* 課題卡上的資料 chip：「11 題」「38 分」「已掌握 18%」
     把數字由長句抽出來，英文就唔會換成 3 行，數字亦一眼睇到 */
  function mchip(zh, en) {
    var s = el("span", "mchip");
    s.appendChild(pairSpan({ zh: zh, en: en }));
    return s;
  }
  function mchips(items) {
    var box = el("div", "mchips");
    items.forEach(function (it) { box.appendChild(mchip(it.zh, it.en)); });
    return box;
  }
  function cardCta(pct) {
    var c = el("span", "card-cta");
    c.appendChild(pairSpan(pct >= 100
      ? { zh: "重溫", en: "Review" }
      : pct > 0
        ? { zh: "繼續", en: "Continue" }
        : { zh: "開始", en: "Start" }));
    return c;
  }

  function renderIndex() {
    var host = qs("#parts");
    if (!host) return;
    var bar = qs("#lang-slot");
    if (bar) bar.appendChild(langBar());
    renderStartPanel();

    var quizParts = (INDEX.parts || []).filter(function (p) { return p.group !== "classwork"; });
    quizParts.forEach(function (part) {
      var pct = partProgress(part);
      var btn = el("button", "part-btn" + stateClass(pct));
      var ring = el("div", "ring" + (pct >= 100 ? " full" : ""));
      ring.style.setProperty("--p", pct);
      ring.setAttribute("data-label", pct + "%");
      btn.appendChild(ring);

      var body = el("div", "t-body");
      var nm = el("div", "t-name", (part.title && part.title.zh) || part.id);
      body.appendChild(nm);
      var en = el("span", "t-en", (part.title && part.title.en) || "");
      nm.appendChild(en);
      var meta = el("div", "t-meta");
      var s = part.stats || {};
      var paper = (part.meta && part.meta.paper) || "";
      if (paper) meta.appendChild(el("div", "t-paper", paper));   /* 語言中立，不重複顯示 */
      meta.appendChild(mchips([
        {
          zh: (s.questions || 0) + " 題 · " + (s.marks || 0) + " 分" +
            (s.bonus ? "（+" + s.bonus + " 加分）" : ""),
          en: (s.questions || 0) + " questions · " + (s.marks || 0) + " marks" +
            (s.bonus ? " (+" + s.bonus + ")" : "")
        },
        { zh: "已掌握 " + pct + "%", en: pct + "% mastered" }
      ]));
      body.appendChild(meta);
      btn.appendChild(body);
      btn.appendChild(cardCta(pct));
      btn.onclick = function () { go("quiz.html?c=" + encodeURIComponent(part.id)); };
      host.appendChild(btn);
    });

    /* 課本練習：首頁只放「章」，點進去（chapter.html）再選節 */
    var cwHost = qs("#classwork");
    var cwWrap = qs("#classwork-wrap");
    if (cwHost) {
      var cwMeta = (INDEX.site || {}).classwork || {};
      var lead = qs("#classwork-lead");
      if (lead && cwMeta.lead) lead.appendChild(pair(cwMeta.lead, "div", "bi"));
      var chs = cwMeta.chapters || [];
      if (!chs.length && cwWrap) cwWrap.style.display = "none";
      chs.forEach(function (ch) {
        var st = chapterStats(ch);
        var full = st.total > 0 && st.pct >= 100;
        var btn = el("button", "part-btn" + stateClass(st.pct));
        var ring = el("div", "ring" + (full ? " full" : ""));
        ring.style.setProperty("--p", st.pct);
        ring.setAttribute("data-label", st.pct + "%");
        btn.appendChild(ring);
        var body = el("div", "t-body");
        var nm = el("div", "t-name", (ch.title && ch.title.zh) || ch.id);
        body.appendChild(nm);
        nm.appendChild(el("span", "t-en", (ch.title && ch.title.en) || ""));
        var meta = el("div", "t-meta");
        meta.appendChild(mchips([
          {
            zh: st.sections + " 節 · " + st.questions + " 題 · " + st.marks + " 分" +
              (st.live < st.sections ? "（已上線 " + st.live + " 節）" : ""),
            en: st.sections + " sections · " + st.questions + " questions · " + st.marks + " marks" +
              (st.live < st.sections ? " (" + st.live + " online)" : "")
          },
          { zh: "已掌握 " + st.pct + "%", en: st.pct + "% mastered" }
        ]));
        body.appendChild(meta);
        btn.appendChild(body);
        btn.appendChild(cardCta(st.pct));
        btn.onclick = function () { go("chapter.html?ch=" + encodeURIComponent(ch.id)); };
        cwHost.appendChild(btn);
      });
    }

    /* 版本戳：方便確認瀏覽器有沒有取到最新版本（由 tools/build.py 寫入） */
    var bs = qs("#build-stamp");
    if (bs) bs.textContent = (window.__V || "dev");

    var site = INDEX.site || {};
    var n = qs("#site-stats");
    if (n) {
      var tq = 0, tm = 0;
      (INDEX.parts || []).forEach(function (p) {
        tq += (p.stats && p.stats.questions) || 0;
        tm += (p.stats && p.stats.marks) || 0;
      });
      setPair(n, {
        zh: "共 " + (INDEX.parts || []).length + " 份測驗 · " + tq + " 題 · " + tm + " 分",
        en: (INDEX.parts || []).length + " quiz review(s) · " + tq + " questions · " + tm + " marks"
      });
    }
    var note = qs("#coming-soon");
    if (note && site.comingSoon) richInto(note, site.comingSoon.zh), autoRender(note);
    var cn = qs("#coming-soon-en");
    if (cn && site.comingSoon) richInto(cn, site.comingSoon.en), autoRender(cn);

    var rb = qs("#reset");
    if (rb) rb.onclick = function () {
      var ask = getLang() === "en" ? UI.resetAsk.en : UI.resetAsk.zh;
      if (!confirm(ask)) return;
      store = { done: {}, picked: {}, hints: {}, tf: {}, ans: {}, review: {} };
      saveStore();
      location.reload();
    };
  }

  /* ── 章節頁（課本練習：先選章，再選節）────────────────────────────────── */
  function chapterFromUrl() {
    var p = new URLSearchParams(location.search);
    return (p.get("ch") || ((chapters()[0] || {}).id) || "").toLowerCase();
  }
  /* 章節心得在目錄頁就是其中一張節卡（同 .part-btn 一樣大小），
     按入去 notes.html 才看全文（不要把五點、五幅圖、分類器塞進目錄頁）。 */
  function notesTile(ch) {
    var t = ch.notesSummary || {};
    var a = el("a", "part-btn tile-link");
    a.href = "notes.html?ch=" + encodeURIComponent(ch.id);
    /* 同其他節卡一樣有左邊的圓環位（心得冇進度，所以留空） */
    var ring = el("div", "ring");
    ring.style.setProperty("--p", 0);
    ring.setAttribute("data-label", "");
    ring.setAttribute("aria-hidden", "true");
    a.appendChild(ring);
    var body = el("div", "t-body");
    var nm = el("div", "t-name", (t.title && t.title.zh) || "章節心得");
    nm.appendChild(el("span", "t-en", (t.title && t.title.en) || "Chapter notes"));
    body.appendChild(nm);
    /* notesSummary 只帶數字（points／shapes），全文才有陣列；兩種都食 */
    var nPoints = typeof t.points === "number" ? t.points : (t.points || []).length;
    var nShapes = typeof t.shapes === "number" ? t.shapes : (t.shapes || []).length;
    var mt = el("div", "t-meta");
    mt.appendChild(mchips([
      { zh: nPoints + " 個思考方向", en: nPoints + " moves" },
      { zh: nShapes + " 個常見圖形", en: nShapes + " shapes" },
      { zh: "兩問分類器", en: "two-question check" }
    ]));
    body.appendChild(mt);
    a.appendChild(body);
    return a;
  }

  /* 章節心得（site.json 的 chapter.thinking）：五點 ＋ 型態圖 ＋ 分類器。
     內容全部來自 JSON；前端只負責排位，改字唔需要碰這裡。 */
  function thinkingCard(t, parent) {
    var card = el("div", "card think");
    /* 先插入文件再畫圖：circle.js 量線長要用已渲染的 SVG */
    if (parent) parent.appendChild(card);
    var head0 = el("div", "q-head");
    var code = el("span", "q-code");
    code.appendChild(pairSpan({ zh: "章節心得", en: "Chapter notes" }));
    head0.appendChild(code);
    card.appendChild(head0);

    var head = el("div", "think-head");
    var h = el("h2");
    h.appendChild(pairSpan(t.title || {}));
    head.appendChild(h);
    if (t.lead) head.appendChild(pair(t.lead, "div", "bi think-lead"));
    card.appendChild(head);

    var ul = el("ul", "think-points");
    (t.points || []).forEach(function (p) {
      var li = el("li", "think-point");
      li.appendChild(el("div", "think-no", p.no || ""));
      var main = el("div", "think-main");
      /* 標題是英文名句的變體，所以只出英文（連中文版都唔譯），
         用語言中立的元素，唔交畀 pairSpan 處理。 */
      var h3 = el("h3", "think-h", (p.title && (p.title.en || p.title.zh)) || "");
      main.appendChild(h3);
      if (p.subtitle) main.appendChild(pair(p.subtitle, "div", "bi think-sub"));
      if (p.body) main.appendChild(pair(p.body, "div", "bi think-body"));
      if ((p.figures || []).length && window.S5A_CIRCLE) {
        var figures = el("div", "think-figures");
        p.figures.forEach(function (f) {
          var figure = el("figure", "think-illustration");
          var caption = el("figcaption");
          caption.appendChild(pair(f.title, "div", "bi think-figure-title"));
          caption.appendChild(pair(f.caption, "div", "bi think-figure-caption"));
          var stage = el("div");
          window.S5A_CIRCLE.mount(stage, f.anim, { static: true });
          figure.appendChild(stage);
          figure.appendChild(caption);
          figures.appendChild(figure);
        });
        main.appendChild(figures);
      }
      if (t.shapesSection === p.no) renderShapes(main);
      /* 每一點都可以配一幅圖／小示範（demo.type 要在白名單；classify 會沿用大分類器的設定） */
      if (p.demo && window.S5A_DEMO && S5A_DEMO.types && S5A_DEMO.types[p.demo.type]) {
        var fh = el("div", "think-fig");
        var opts = p.demo.opts || p.demo;
        if (p.demo.type === "classify") {
          opts = {};
          var base = t.classify || {};
          Object.keys(base).forEach(function (k) { opts[k] = base[k]; });
          Object.keys(p.demo).forEach(function (k) { opts[k] = p.demo[k]; });
        }
        try { S5A_DEMO.types[p.demo.type](fh, opts); } catch (e) {}
        main.appendChild(fh);
      }
      if ((p.examples || []).length) {
        var ex = el("div", "think-ex");
        p.examples.forEach(function (x) {
          var a = el("a", null, x.label || "");
          a.href = "quiz.html?c=" + encodeURIComponent(x.part) + "&p=" + (x.p || 0);
          ex.appendChild(a);
        });
        main.appendChild(ex);
      }
      li.appendChild(main);
      ul.appendChild(li);
    });
    card.appendChild(ul);

    function renderShapes(target) {
      if (!(t.shapes || []).length) return;
      var grid = el("div", "think-shapes");
      t.shapes.forEach(function (s) {
        var box = el("div", "think-shape");
        var host = el("div");
        box.appendChild(host);
        if (window.S5A_CIRCLE) {
          try { window.S5A_CIRCLE.mount(host, s.anim || {}, { static: true }); } catch (e) {}
        }
        /* 點圖會再閃一次「同一條弧」，提醒學生睇邊條弧 */
        if (host.querySelector(".cg-circle-arc")) {
          box.classList.add("think-shape-tap");
          var replay = el("button", "btn btn-sm think-shape-replay");
          replay.type = "button";
          replay.appendChild(pairSpan({ zh: "顯示相關的弧", en: "Highlight the arc(s)" }));
          var pulseTimer;
          function pulseArc() {
            clearTimeout(pulseTimer);
            box.classList.remove("pulse");
            void box.offsetWidth;
            box.classList.add("pulse");
            pulseTimer = setTimeout(function () { box.classList.remove("pulse"); }, 1500);
          }
          host.addEventListener("click", pulseArc);
          replay.addEventListener("click", pulseArc);
          box.appendChild(replay);
        }
        var nm = el("div", "think-shape-name");
        nm.appendChild(pairSpan(s.name || {}));
        box.appendChild(nm);
        if (s.note) box.appendChild(pair(s.note, "p", "bi think-shape-note"));
        grid.appendChild(box);
      });
      target.appendChild(grid);
    }

    if (!t.shapesSection) renderShapes(card);

    if (t.match) {
      var mhost = el("div");
      card.appendChild(mhost);
      if (window.S5A_DEMO && S5A_DEMO.types && S5A_DEMO.types["arc-match"]) {
        try { S5A_DEMO.types["arc-match"](mhost, t.match); } catch (e) {}
      }
    }

    if (t.classify) {
      var chost = el("div");
      card.appendChild(chost);
      if (window.S5A_DEMO && S5A_DEMO.types && S5A_DEMO.types.classify) {
        try { S5A_DEMO.types.classify(chost, t.classify); } catch (e) {}
      }
    }
    return card;
  }

  function renderChapter() {
    var bar = qs("#lang-slot");
    if (bar) bar.appendChild(langBar());
    var body = qs("#chapter-body");
    var id = chapterFromUrl();
    var ch = chapterOf(id);
    if (!ch) {
      if (body) body.appendChild(el("div", "empty", "找不到這一章（" + id + "）"));
      return;
    }
    setPair(qs("#chapter-name"), ch.title || { zh: ch.id, en: ch.id });
    /* #chapter-name 已經中英並列（CSS 分兩行），唔可以再喺 #chapter-en 重複英文 */
    var enEl = qs("#chapter-en");
    if (enEl) enEl.textContent = "";
    document.title = ((ch.title && ch.title.zh) || ch.id) + " · 5A 數學溫習站";
    var st = chapterStats(ch);
    var pg = qs("#chapter-progress");
    if (pg) setPair(pg, {
      zh: "已掌握 " + st.done + " / " + st.total + " 題",
      en: st.done + " / " + st.total + " mastered"
    });
    var bs = qs("#build-stamp");
    if (bs) bs.textContent = (window.__V || "dev");
    if (!body) return;

    var card = el("div", "card");
    var head = el("div", "q-head");
    var oc = el("span", "q-code");
    oc.appendChild(pairSpan(UI.classwork));
    head.appendChild(oc);
    card.appendChild(head);
    if (ch.intro) {
      card.appendChild(pair({
        zh: firstSentence(ch.intro.zh),
        en: firstSentence(ch.intro.en)
      }, "div", "bi chapter-summary"));
    }
    var meta = el("div", "small muted");
    meta.style.marginTop = "10px";
    setPairLines(meta, {
      zh: st.sections + " 節 · 已上線 " + st.live + " 節 · 共 " + st.questions + " 題 · " + st.marks + " 分",
      en: st.sections + " sections · " + st.live + " online · " + st.questions + " questions · " +
        st.marks + " marks"
    });
    card.appendChild(meta);
    if (ch.intro) {
      var more = document.createElement("details");
      more.className = "chapter-more";
      var moreSum = document.createElement("summary");
      moreSum.appendChild(pairSpan(UI.chapterMore));
      more.appendChild(moreSum);
      more.appendChild(pair(ch.intro, "div", "bi"));
      card.appendChild(more);
    }
    body.appendChild(card);



    var list = el("div", "part-grid");
    list.style.marginTop = "14px";
    ((ch.sections) || []).forEach(function (sec) {
      var part = sec.part ? metaOf(sec.part) : null;
      if (!part) {
        var sd = el("button", "part-btn");
        sd.disabled = true;
        var sb = el("div", "t-body");
        var sn = el("div", "t-name", (sec.title && sec.title.zh) || sec.code);
        sb.appendChild(sn);
        sn.appendChild(el("span", "t-en", (sec.title && sec.title.en) || ""));
        var sm = el("div", "t-meta");
        setPair(sm, UI.comingSoon);
        sb.appendChild(sm);
        sd.appendChild(sb);
        list.appendChild(sd);
        return;
      }
      var pct = partProgress(part);
      var btn = el("button", "part-btn" + stateClass(pct));
      var ring = el("div", "ring" + (pct >= 100 ? " full" : ""));
      ring.style.setProperty("--p", pct);
      ring.setAttribute("data-label", pct + "%");
      btn.appendChild(ring);
      var tb = el("div", "t-body");
      var nm = el("div", "t-name", (part.title && part.title.zh) || part.id);
      tb.appendChild(nm);
      nm.appendChild(el("span", "t-en", (part.title && part.title.en) || ""));
      var mt = el("div", "t-meta");
      var ss = part.stats || {};
      mt.appendChild(mchips([
        {
          zh: (ss.questions || 0) + " 題 · " + (ss.marks || 0) + " 分",
          en: (ss.questions || 0) + " questions · " + (ss.marks || 0) + " marks"
        },
        { zh: "已掌握 " + pct + "%", en: pct + "% mastered" }
      ]));
      tb.appendChild(mt);
      btn.appendChild(tb);
      btn.appendChild(cardCta(pct));
      btn.onclick = function () { go("quiz.html?c=" + encodeURIComponent(part.id)); };
      list.appendChild(btn);
    });
    /* 章節心得：同其他節卡一樣大小，排在最後（11.4／11R 之後） */
    if (ch.notes) list.appendChild(notesTile(ch));
    body.appendChild(list);
  }

  /* ── 章節心得：全文放 data/notes-<id>.js，只有心得頁才載入 ─────────────── */
  function notesGlobal(id) {
    var key = "S5A_NOTES_" + String(id || "").toUpperCase().replace(/[^A-Z0-9]/g, "_");
    return window[key] || null;
  }
  function loadNotes(id, cb) {
    var got = notesGlobal(id);
    if (got) { cb(got); return; }
    var s = document.createElement("script");
    s.src = "data/notes-" + id + ".js?v=" + (window.__V || "");
    s.async = true;
    s.onload = function () { cb(notesGlobal(id)); };
    s.onerror = function () { cb(null); };
    document.head.appendChild(s);
  }

  /* ── 章節心得頁（notes.html?ch=ch11）：入口卡之後的全文 ───────────────── */
  function renderNotes() {
    var bar = qs("#lang-slot");
    if (bar) bar.appendChild(langBar());
    var body = qs("#notes-body");
    var id = chapterFromUrl();
    var ch = chapterOf(id);
    var back = qs("#notes-back");
    if (back) back.href = "chapter.html?ch=" + encodeURIComponent(id || "");
    if (!body) return;
    body.innerHTML = "";
    if (!ch || !ch.notes) {
      var p = el("p", "small muted");
      p.appendChild(pairSpan({
        zh: "這一章未有章節心得。",
        en: "No chapter notes for this chapter yet."
      }));
      body.appendChild(p);
      return;
    }
    var t = ch.notesSummary || {};
    setPair(qs("#notes-name"), ch.title || { zh: ch.id, en: ch.id });
    var enEl = qs("#notes-en");
    if (enEl) enEl.textContent = "";
    var chEl = qs("#notes-ch");
    if (chEl) setPairLines(chEl, { zh: "章節心得", en: "Chapter notes" });
    document.title = ((t.title && t.title.zh) || "章節心得") + " · 5A 數學溫習站";
    var bs = qs("#build-stamp");
    if (bs) bs.textContent = (window.__V || "dev");
    loadNotes(ch.notes, function (full) {
      body.innerHTML = "";
      if (!full) {
        var q = el("p", "small muted");
        q.appendChild(pairSpan({
          zh: "心得載入失敗，請重新整理這一頁。",
          en: "The notes could not be loaded. Please reload this page."
        }));
        body.appendChild(q);
        return;
      }
      thinkingCard(full, body);
    });
  }

  /* ── 測驗頁 ─────────────────────────────────────────────────────────── */
  function partFromUrl() {
    var p = new URLSearchParams(location.search);
    var id = (p.get("c") || ((INDEX.parts || [])[0] || {}).id || "").toLowerCase();
    return id;
  }
  function pageFromUrl() {
    var p = new URLSearchParams(location.search);
    var n = parseInt(p.get("p") || "0", 10);
    return isNaN(n) || n < 0 ? 0 : n;
  }
  function metaOf(id) {
    var out = null;
    (INDEX.parts || []).forEach(function (p) { if (p.id === id) out = p; });
    return out;
  }
  function loadPartScript(meta, cb) {
    var g = meta && meta.globalName;
    if (g && window[g]) { cb(window[g]); return; }
    var s = document.createElement("script");
    s.src = (meta && meta.dataFile) || ("data/" + partFromUrl() + ".js");
    s.onload = function () { cb(g ? window[g] : null); };
    s.onerror = function () { cb(null); };
    document.head.appendChild(s);
  }

  function buildPages(part) {
    var pages = [{ kind: "overview" }];
    (part.sections || []).forEach(function (sec) {
      (sec.questions || []).forEach(function (q) {
        pages.push({ kind: "q", q: q, sec: sec });
      });
    });
    return pages;
  }

  function renderQuiz() {
    var id = partFromUrl();
    var meta = metaOf(id);
    if (!meta) {
      qs("#quiz-body").appendChild(el("div", "empty", "找不到這份測驗（" + id + "）"));
      return;
    }
    loadPartScript(meta, function (part) {
      if (!part) {
        qs("#quiz-body").appendChild(el("div", "empty", "載入資料時出錯：" + id));
        return;
      }
      PART = part;
      META = meta;
      (part.sections || []).forEach(function (section) {
        (section.questions || []).forEach(function (question) {
          if (question.review) reviewState(question);
        });
      });
      var pages = buildPages(part);
      var cur = Math.min(pageFromUrl(), pages.length - 1);

      var nameEl = qs("#quiz-name");
      if (nameEl && part.title) setPair(nameEl, part.title);
      var enEl = qs("#quiz-en");
      if (enEl) enEl.textContent = part.group === "classwork"
        ? (((part.unit || {}).en) || "") : "";
      document.title = ((part.title && part.title.zh) || part.id) + " · 5A 數學溫習站";
      /* 課本練習：頂欄多一個「返回這一章」的麵包屑 */
      var crumb = qs("#crumb-slot");
      if (crumb) {
        crumb.innerHTML = "";
        var chMeta = meta.chapter ? chapterOf(meta.chapter) : null;
        if (chMeta) {
          var clab = chMeta.short || chMeta.title || { zh: chMeta.id, en: chMeta.id };
          var ca = el("a", "btn btn-sm btn-ghost");
          ca.href = "chapter.html?ch=" + encodeURIComponent(chMeta.id);
          /* 箭頭放雙語之外（並列模式只出一次） */
          setPairArrow(ca, {
            zh: (clab.zh || chMeta.id),
            en: (clab.en || chMeta.id)
          }, "←", "start");
          ca.onclick = function (e) { e.preventDefault(); go(ca.getAttribute("href")); };
          crumb.appendChild(ca);
        }
      }

      var bar = qs("#lang-slot");
      if (bar) bar.appendChild(langBar());
      var tgl = qs("#sol-toggle");
      if (tgl) {
        tgl.setAttribute("data-sol-toggle", "1");
        tgl.onclick = function () { setSolHidden(!solHidden()); };
      }
      setSolHidden(solHidden());

      // 分頁列：總覽固定在左，其餘題號在可捲動的 track 內
      var nav = qs("#pagenav");
      nav.innerHTML = "";
      var track = el("div", "pagenav-track");
      pages.forEach(function (p, i) {
        if (p.kind === "q" && (i === 1 || pages[i - 1].sec !== p.sec)) {
          var secSpan = el("span", "pg-sec");
          secSpan.appendChild(pairSpan(secNavLabel(p.sec)));
          track.appendChild(secSpan);
        }
        var b = el("button", "pg" + (i === cur ? " current" : "") +
          (p.kind === "q" && store.done[p.q.id] ? " done" : ""));
        if (i === cur) b.setAttribute("aria-current", "page");
        if (p.kind === "overview") b.appendChild(pairSpan(UI.overview));
        else b.textContent = p.q.code;
        b.title = p.kind === "overview" ? "測驗資料與用法"
          : ((p.q.stem && p.q.stem.en) || "").replace(/\$[^$]*\$/g, "").slice(0, 40);
        b.dataset.page = String(i);
        b.onclick = function () { gotoPage(id, i); };
        if (p.kind === "overview") nav.appendChild(b);
        else track.appendChild(b);
      });
      nav.appendChild(track);

      function updateNavEdges() {
        var max = track.scrollWidth - track.clientWidth;
        nav.classList.toggle("nav-can-left", track.scrollLeft > 2);
        nav.classList.toggle("nav-can-right", track.scrollLeft < max - 2);
      }
      track.addEventListener("scroll", updateNavEdges);

      /* 手機：長卷的橫向題號列改為原生 select，唔會再把左右兩邊切半。 */
      var jump = el("label", "pagenav-jump");
      var jumpLabel = el("span", "pagenav-jump-label");
      jumpLabel.appendChild(pairSpan({ zh: "跳至", en: "Jump to" }));
      jump.appendChild(jumpLabel);
      var jumpSelect = document.createElement("select");
      jumpSelect.className = "pagenav-select";
      jumpSelect.setAttribute("aria-label", "跳至題號 / Jump to question");
      pages.forEach(function (p, i) {
        var opt = document.createElement("option");
        opt.value = String(i);
        opt.textContent = p.kind === "overview" ? "總覽 / Overview" : p.q.code;
        if (i === cur) opt.selected = true;
        jumpSelect.appendChild(opt);
      });
      jumpSelect.onchange = function () { gotoPage(id, Number(jumpSelect.value)); };
      jump.appendChild(jumpSelect);
      if (nav.parentNode) nav.parentNode.appendChild(jump);

      renderPage(pages, cur, id, part);
      setProgress(qs("#quiz-progress"), part);
      var curBtn = qsa("#pagenav .pg")[cur];
      if (curBtn && typeof curBtn.scrollIntoView === "function") {
        /* Keep the earliest nav item visible; only scroll far enough to reveal
           the current question. Centring it would cut the overview / section
           label off at the left edge. */
        try { curBtn.scrollIntoView({ block: "nearest", inline: "nearest" }); } catch (e) {}
      }
      updateNavEdges();
      setTimeout(updateNavEdges, 0);
      applyLang();
    });
  }

  function gotoPage(id, n) { go("quiz.html?c=" + encodeURIComponent(id) + "&p=" + n); }

  function progressText(part) {
    var total = 0, done = 0, reviewed = 0;
    (part.sections || []).forEach(function (sec) {
      (sec.questions || []).forEach(function (q) {
        total++;
        if (store.done[q.id]) done++;
        if (q.review && reviewState(q).reviewed) reviewed++;
      });
    });
    if (part.id === "ch18-quiz") return {
      zh: "檢討 " + reviewed + "/" + total + " · 獨立 " + done + "/" + total,
      en: "Reviewed " + reviewed + "/" + total + " · Independent " + done + "/" + total
    };
    return {
      zh: "已掌握 " + done + " / " + total + " 題",
      en: done + " / " + total + " mastered"
    };
  }
  function setProgress(node, part) {
    if (!node || !part) return;
    setPair(node, progressText(part));
  }

  function renderPage(pages, cur, id, part) {
    var body = qs("#quiz-body");
    body.innerHTML = "";
    clearStickyAction();
    STEP_REVEAL = null;
    /* 每次重畫重新登記 ← →（總覽頁都可以用；Enter 只限題目頁，見下） */
    KEYNAV = { pages: pages, cur: cur, id: id, reveal: null };
    var p = pages[cur];
    if (!p) { body.appendChild(el("div", "empty", "這一頁沒有內容")); return; }

    if (p.kind === "overview") renderOverview(body, part, pages, id);
    else renderQuestion(body, p, pages, cur, id, part);

    fitFormulas(body);

    var stat = qs("#quiz-progress");
    if (stat) setProgress(stat, part);
  }

  /* ── 算式自動收細 ─────────────────────────────────────────────────────
     長分式一行過唔夠位，預設會出現橫向捲軸、題解睇唔齊。
     這裡照實際寬度量一次，收細字級令整條式一次過睇完；
     收到 FIT_MIN 都仍然超闊（極端情況）才維持可捲動。 */
  var FIT_MIN = 0.62;
  /* 算式的「真實寬度」：.katex 係 inline-block，會被容器夾住量唔到，
     一定要用 scrollWidth（overflow 的內容照計）。多行就逐行量最大那個。
     scrollWidth 含 padding-left，所以要扣走才跟「可用內容寬度」同一個基準。 */
  function fitFormulas(root) {
    qsa(".formula", root || document).forEach(function (host) {
      var prev = host.style.overflowX;
      host.style.overflowX = "hidden";          /* 量度時唔想被捲軸影響 clientWidth */
      host.style.fontSize = "";
      var avail = host.clientWidth;
      if (!avail || avail < 40) {                /* 未顯示／未排版：留待下次 */
        host.style.overflowX = prev;
        return;
      }
      /* scrollWidth 同 clientWidth 同一個基準：scrollWidth > clientWidth 就係真溢出。
         注意「剛好放得落」時兩者相等，所以唔可以留 1px 餘量，否則會無限縮。 */
      var target = avail;
      if (host.scrollWidth > target) {
        var ratio = Math.max(FIT_MIN, target / host.scrollWidth);
        for (var i = 0; i < 6; i++) {
          host.style.fontSize = (ratio * 100).toFixed(1) + "%";
          if (host.scrollWidth <= target) break;
          ratio = Math.max(FIT_MIN, ratio * (target / host.scrollWidth) * 0.995);
        }
      }
      host.style.overflowX = prev;
    });
  }
  var fitTimer = null;
  window.addEventListener("resize", function () {
    if (fitTimer) clearTimeout(fitTimer);
    fitTimer = setTimeout(function () { fitFormulas(document); }, 180);
  });

  /* ── 教學卡（part.cards[]）：顯示在該節的總覽頁（p=0）────────────────── */
  /* 內文用 {{math:N}} 佔位符（跟四個站的 learn 內容同一套寫法），
     渲染時換成 math[N] 的顯示數式 */
  function mathBits(host, text, maths) {
    var parts = String(text == null ? "" : text).split(/\{\{math:(\d+)\}\}/g);
    parts.forEach(function (seg, i) {
      if (i % 2 === 1) {
        var v = (maths || [])[Number(seg)];
        var f = el("div", "formula");
        if (v != null) formulaBlock(f, v, true);
        else f.textContent = "—";
        host.appendChild(f);
      } else if (seg) {
        var sp = el("span", "cc-txt");
        richInto(sp, seg);
        host.appendChild(sp);
      }
    });
  }
  /* 內文逐行處理：行首 "- " 變成清單項目，其餘為段落
     （令「第一步／第二步」各自一行，唔會擠成一大段） */
  function cardText(host, text, maths) {
    var ul = null;
    String(text == null ? "" : text).split("\n").forEach(function (ln) {
      var item = /^\s*-\s+/.test(ln);
      var line = item ? ln.replace(/^\s*-\s+/, "") : ln;
      if (!line.trim()) { ul = null; return; }
      if (item) {
        if (!ul) { ul = el("ul", "cc-ul"); host.appendChild(ul); }
        var li = el("li");
        mathBits(li, line, maths);
        ul.appendChild(li);
      } else {
        ul = null;
        var p = el("div", "cc-p");
        mathBits(p, line, maths);
        host.appendChild(p);
      }
    });
  }
  function pairWithMath(obj, maths) {
    var box = el("div", "bi");
    [["zh", "l-zh"], ["en", "l-en"]].forEach(function (L) {
      var host = el("div", L[1]);
      cardText(host, (obj || {})[L[0]], maths);
      box.appendChild(host);
    });
    autoRender(box);
    return box;
  }
  function renderCards(part, host) {
    var cards = part.cards || [];
    if (!cards.length) return;
    var card = el("div", "card");
    var st = el("div", "section-title");
    st.appendChild(pairSpan(UI.cards));
    card.appendChild(st);
    cards.forEach(function (c) {
      var box = el("div", "cc");
      var h = el("h3", "cc-title");
      h.appendChild(pairSpan(c.title || {}));
      box.appendChild(h);
      box.appendChild(pairWithMath(c.body || {}, c.math || []));
      /* 教學卡也可以放圖（data/src/figures.json 的圖）："figures": ["ch18-3-tree-equal"] */
      (c.figures || []).forEach(function (fid) {
        var fg = figureNode(fid);
        if (fg) box.appendChild(fg);
      });
      /* 互動示範（assets/demos.js）：卡片寫 "demo": { "type": "tie-up" } */
      var dm = c.demo || {};
      if (dm.type && window.S5A_DEMO && S5A_DEMO.types[dm.type]) {
        var dh = el("div", "demo-host");
        if (dm.caption && (dm.caption.zh || dm.caption.en)) {
          var dc = el("div", "small muted");
          dc.appendChild(pairSpan(dm.caption));
          dh.appendChild(dc);
        }
        S5A_DEMO.types[dm.type](dh, dm.opts || {});
        box.appendChild(dh);
      }
      if (c.warn && (c.warn.zh || c.warn.en)) {
        var w = el("div", "cc-warn");
        var wh = el("div", "cc-warn-h");
        wh.appendChild(pairSpan(UI.cardWarn));
        w.appendChild(wh);
        w.appendChild(pairWithMath(c.warn, c.math || []));
        box.appendChild(w);
      }
      if ((c.vocab || []).length) {
        var vv = el("div", "cc-vocab");
        (c.vocab || []).forEach(function (t) {
          var chip = el("span", "cc-chip");
          chip.appendChild(pairSpan(t));
          vv.appendChild(chip);
        });
        box.appendChild(vv);
      }
      card.appendChild(box);
    });
    host.appendChild(card);
  }

  /* 全班表現卡（總覽頁）：全班統計 ＋ 逐題平均分與答對率，由易到難排。
     資料：data/src/<part>.json 的 classPerf（全班）與每題的 classPerf。
     點一列可以直接跳去該題。 */
  function classPerfCard(part, pages, id) {
    var cp = part.classPerf || {};
    var card = el("div", "card perf-card");
    var title = el("div", "section-title");
    title.appendChild(pairSpan(UI.classPerf));
    card.appendChild(title);

    var stats = el("div", "perf-stats");
    [
      [UI.perfCohort, cp.cohort, ""],
      [UI.perfMean, cp.mean, cp.paperTotal ? " / " + cp.paperTotal : ""],
      [UI.perfMedian, cp.median, ""],
      [UI.perfPass, cp.passRate, ""]
    ].forEach(function (it) {
      if (it[1] === undefined || it[1] === null || it[1] === "") return;
      var box = el("div", "perf-stat");
      var lab = el("span", "perf-lab");
      lab.appendChild(pairSpan(it[0]));
      box.appendChild(lab);
      box.appendChild(el("b", "", String(it[1]) + (it[2] || "")));
      stats.appendChild(box);
    });
    card.appendChild(stats);

    if (cp.note) card.appendChild(pair(cp.note, "div", "perf-note bi"));

    var rows = [];
    (part.sections || []).forEach(function (sec) {
      (sec.questions || []).forEach(function (q) {
        if (q.classPerf) rows.push(q);
      });
    });
    if (!rows.length) return card;
    rows.sort(function (a, b) { return (a.classPerf.rank || 0) - (b.classPerf.rank || 0); });

    var sub = el("div", "perf-sub small muted");
    sub.appendChild(pairSpan(UI.perfTable));
    card.appendChild(sub);

    var head = el("div", "perf-row perf-head");
    [UI.perfQ, UI.perfAvg, UI.perfRate].forEach(function (t, i) {
      var c = el("span", "perf-c" + (i + 1));
      c.appendChild(pairSpan(t));
      head.appendChild(c);
    });
    card.appendChild(head);

    rows.forEach(function (q) {
      var qp = q.classPerf;
      var fac = Number(qp.facility) || 0;
      var row = el("button", "perf-row perf-line");
      row.type = "button";
      row.setAttribute("data-perf-qid", q.id);
      var c1 = el("span", "perf-c1");
      c1.appendChild(el("b", "", q.code));
      if (qp.rank) c1.appendChild(el("span", "perf-rank", "#" + qp.rank));
      row.appendChild(c1);
      var c2 = el("span", "perf-c2");
      c2.textContent = qp.avg + " / " + (q.marks || 0);
      row.appendChild(c2);
      var c3 = el("span", "perf-c3");
      var bar = el("span", "perf-bar" + (fac < 40 ? " low" : fac < 65 ? " mid" : ""));
      var fill = el("i");
      fill.style.width = Math.max(2, Math.min(100, fac)) + "%";
      bar.appendChild(fill);
      c3.appendChild(bar);
      c3.appendChild(el("span", "perf-pct", fac + "%"));
      row.appendChild(c3);
      row.onclick = function () {
        var idx = 0;
        pages.forEach(function (pg, i) { if (pg.kind === "q" && pg.q === q) idx = i; });
        gotoPage(id, idx);
      };
      card.appendChild(row);
    });

    var hint = el("div", "perf-sub small muted");
    hint.appendChild(pairSpan(UI.perfJump));
    card.appendChild(hint);
    return card;
  }

  function renderOverview(body, part, pages, id) {
    var card = el("div", "card");
    var head = el("div", "q-head");
    var oc = el("span", "q-code");
    oc.appendChild(pairSpan(UI.overview));
    head.appendChild(oc);
    card.appendChild(head);
    if (part.intro) card.appendChild(pair(part.intro, "div", "bi"));
    if (part.id === "ch18-quiz") {
      var reviewed = 0, independent = 0;
      pages.forEach(function (page) {
        if (page.q && page.q.review) {
          if (reviewState(page.q).reviewed) reviewed++;
          if (store.done[page.q.id]) independent++;
        }
      });
      card.appendChild(pair({ zh: "已檢討 " + reviewed + "/11 · 能獨立完成（自我確認）" + independent + "/11", en: "Reviewed " + reviewed + "/11 · Independent (self-confirmed) " + independent + "/11" }, "p", "bi review-status"));
    }
    var meta = part.meta || {};
    var ul = el("div", "small muted");
    ul.style.marginTop = "10px";
    setPairLines(ul, {
      zh: [meta.paper, meta.date, meta.marks ? "全卷 " + meta.marks + " 分" : ""].filter(Boolean).join(" · "),
      en: [meta.paper, meta.date, meta.marks ? "Total " + meta.marks + " marks" : ""].filter(Boolean).join(" · ")
    });
    card.appendChild(ul);
    var legend = el("div", "mark-legend");
    setPairLines(legend, UI.markLegend);
    card.appendChild(legend);

    var row = el("div", "row start-row");
    row.style.marginTop = "12px";
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", "開始這份卷 / Start this paper");
    (part.sections || []).forEach(function (sec, i) {
      var b = el("button", "btn btn-sm " + (i === 0 ? "btn-primary" : "btn-ghost"));
      var lab = secNavLabel(sec);
      b.appendChild(pairSpan({
        zh: (lab.zh || sec.id) + " · " + (sec.questions || []).length +
          " 題（" + sec.marks + " 分）",
        en: (lab.en || sec.id) + " · " + (sec.questions || []).length +
          " questions (" + sec.marks + " marks)"
      }));
      b.onclick = function () {
        var idx = 0;
        pages.forEach(function (pg, i) { if (pg.kind === "q" && pg.sec === sec && !idx) idx = i; });
        gotoPage(id, idx);
      };
      row.appendChild(b);
    });
    card.appendChild(row);

    /* 用法收在開始按鈕之後：學生先見到「由哪裏開始」，需要時才展開做法。 */
    if ((part.introSteps || []).length) {
      var how = el("details", "how-paper");
      var hlab = el("summary", "how-label");
      hlab.appendChild(pairSpan(UI.paperHowTo));
      how.appendChild(hlab);
      var howBody = el("div", "how");
      part.introSteps.forEach(function (st, i) {
        var howRow = el("div", "how-row");
        howRow.appendChild(el("div", "how-n", String(i + 1)));
        var tx = el("div", "how-t");
        tx.appendChild(pairSpan(st));
        howRow.appendChild(tx);
        howBody.appendChild(howRow);
      });
      how.appendChild(howBody);
      card.appendChild(how);
    }
    body.appendChild(card);

    if (part.classPerf) body.appendChild(classPerfCard(part, pages, id));

    renderCards(part, body);

    var tip = el("div", "card safety-note");
    var tb = el("b");
    tb.appendChild(pairSpan(UI.usageLabel));
    tip.appendChild(tb);
    tip.appendChild(pair(UI.usage, "div", "bi"));
    body.appendChild(tip);

    var list = el("div", "card");
    var st = el("div", "section-title");
    st.appendChild(pairSpan(UI.qList));
    list.appendChild(st);
    (part.sections || []).forEach(function (sec) {
      var h = el("div", "small muted");
      h.style.marginTop = "8px";
      setPairLines(h, sec.title || { zh: sec.id, en: sec.id });
      list.appendChild(h);
      var grid = el("div", "row");
      grid.style.marginTop = "6px";
      (sec.questions || []).forEach(function (q, i) {
        var idx = 0;
        pages.forEach(function (pg, j) { if (pg.kind === "q" && pg.q === q) idx = j; });
        var b = el("button", "btn btn-sm" + (store.done[q.id] ? "" : " btn-ghost"),
          q.code + (store.done[q.id] ? " ✓" : ""));
        b.onclick = function () { gotoPage(id, idx); };
        grid.appendChild(b);
      });
      list.appendChild(grid);
    });
    body.appendChild(list);
  }

  /* 有全班數據的題數（給「由易到難排第 N／M」用） */
  function perfRankTotal() {
    var n = 0;
    ((PART || {}).sections || []).forEach(function (s) {
      (s.questions || []).forEach(function (q) { if (q.classPerf) n++; });
    });
    return n;
  }

  // Review data is opt-in: other papers keep their existing learning flow.
  function reviewState(q) {
    if (!store.review[q.id]) {
      store.review[q.id] = { reviewed: !!store.done[q.id], checked: false };
      delete store.done[q.id]; // Previous completion becomes reviewed, not independent.
      saveStore();
    }
    return store.review[q.id];
  }

  function reviewEnglish(text) {
    var wrap = el("div", "review-reading");
    var original = el("div", "review-original l-en");
    original.lang = "en";
    richInto(original, text.en || "");
    autoRender(original);
    wrap.appendChild(original);
    var translation = el("details", "review-translation l-zh");
    translation.open = !!store.reviewBilingual;
    translation.appendChild(el("summary", null, "中文意思"));
    var zh = el("div");
    zh.lang = "zh-Hant";
    richInto(zh, text.zh || "");
    autoRender(zh);
    translation.appendChild(zh);
    wrap.appendChild(translation);
    return wrap;
  }

  function refreshReviewPractice(q) {
    var current = qs(".review-practice");
    if (current && refreshCurrent) {
      current.replaceWith(reviewPractice(q, refreshCurrent));
      rerenderAll();
    }
  }

  function reviewThinking(q) {
    var card = el("div", "card review-thinking");
    card.appendChild(pair({ zh: "先想一想，再看計算", en: "Think first, then calculate" }, "h2", "bi"));
    (q.review.prompts || []).forEach(function (prompt, i) {
      var d = el("details", "review-prompt");
      var label = { zh: "思考提示 " + (i + 1), en: "Thinking prompt " + (i + 1) };
      var summary = el("summary"); summary.appendChild(pairSpan(label)); d.appendChild(summary);
      d.appendChild(pair(prompt, "div", "bi"));
      card.appendChild(d);
    });
    return card;
  }

  function reviewSpan(text) {
    if (text.en === text.zh) {
      var single = el("span"); richInto(single, text.en); autoRender(single); return single;
    }
    return pairSpan(text);
  }

  function reviewVisual(q) {
    var v = q.review.visual;
    if (!v) return null;
    var d = el("details", "review-visual");
    var summary = el("summary");
    summary.appendChild(reviewSpan({ zh: "圖解：看清楚情況", en: "Diagram: see the cases" }));
    d.appendChild(summary);
    d.appendChild(pair(v.caption, "p", "bi"));
    if (v.type === "venn") {
      // Values are text nodes; colours are supplemented by labels and outlines.
      var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 360 170");
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", v.alt);
      [[135, 80], [225, 80]].forEach(function (xy) {
        var c = document.createElementNS(svg.namespaceURI, "circle");
        c.setAttribute("cx", xy[0]); c.setAttribute("cy", xy[1]); c.setAttribute("r", "64");
        c.setAttribute("class", "review-venn-circle"); svg.appendChild(c);
      });
      [[106, 86, "25"], [180, 86, "5"], [254, 86, "20"], [106, 162, "5 only"], [254, 162, "6 only"]].forEach(function (a) {
        var t = document.createElementNS(svg.namespaceURI, "text");
        t.setAttribute("x", a[0]); t.setAttribute("y", a[1]); t.setAttribute("text-anchor", "middle");
        t.textContent = a[2]; svg.appendChild(t);
      });
      d.appendChild(svg);
    }
    if (v.type === "block") {
      var block = el("div", "review-block");
      block.appendChild(el("strong", null, "[ Cathy → Dora ]"));
      block.appendChild(el("span", null, "+ 6 other students = 7 objects"));
      d.appendChild(block);
    }
    if (v.type === "tree") {
      var tree = el("ul", "review-tree");
      [0, 2].forEach(function (start) {
        var branch = el("li"); branch.appendChild(reviewSpan(v.rows[start][0]));
        var leaves = el("ul");
        v.rows.slice(start, start + 2).forEach(function (row) {
          var leaf = el("li"); leaf.appendChild(reviewSpan(row[1]));
          leaf.appendChild(el("span", null, " → ")); leaf.appendChild(reviewSpan(row[2]));
          leaves.appendChild(leaf);
        });
        branch.appendChild(leaves); tree.appendChild(branch);
      });
      d.appendChild(tree);
    }
    if (v.headers && v.type !== "tree") {
      var table = el("table", "review-table");
      var caption = document.createElement("caption");
      caption.appendChild(reviewSpan(v.caption)); table.appendChild(caption);
      var tr = el("tr");
      v.headers.forEach(function (h) { var th = el("th"); th.scope = "col"; th.appendChild(reviewSpan(h)); tr.appendChild(th); });
      var thead = el("thead"); thead.appendChild(tr); table.appendChild(thead);
      var tbody = el("tbody");
      v.rows.forEach(function (r) {
        var row = el("tr");
        r.forEach(function (cell) { var td = el("td"); td.appendChild(reviewSpan(cell)); row.appendChild(td); });
        tbody.appendChild(row);
      });
      table.appendChild(tbody); d.appendChild(table);
    }
    return d;
  }

  function reviewPractice(q, redraw) {
    var r = reviewState(q), check = q.review.check;
    var card = el("div", "card review-practice");
    card.appendChild(pair({ zh: "檢討後，再試一小題", en: "After reviewing, try one more" }, "h2", "bi"));
    var status = el("div", "review-status");
    function statusText() {
      setPair(status, {
        zh: "已核對原題：" + (r.checked ? "是" : "未完成") + " · 已檢討：" + (r.reviewed ? "是" : "未完成") + " · 能獨立完成：" + (store.done[q.id] ? "已自我確認" : "未確認"),
        en: "Original answer checked: " + (r.checked ? "yes" : "not yet") + " · Reviewed: " + (r.reviewed ? "yes" : "not yet") + " · Independent: " + (store.done[q.id] ? "self-confirmed" : "not yet")
      });
    }
    statusText(); card.appendChild(status);
    var reflection = el("details", "review-reflection");
    var reflectionSummary = el("summary");
    reflectionSummary.appendChild(reviewSpan({ zh: "失分或卡住的原因", en: "What caused difficulty?" }));
    reflection.appendChild(reflectionSummary);
    reflection.appendChild(pair({ zh: "可選多項，只儲存在這個瀏覽器。", en: "Choose any that apply. Saved in this browser." }, "p", "bi small muted"));
    var reasons = [["english", "英文意思", "English wording"], ["concept", "概念", "Concept"], ["method", "選擇方法", "Choosing a method"], ["calculation", "計算", "Calculation"], ["working", "步驟不完整", "Incomplete working"]];
    var group = el("div", "review-reasons");
    reasons.forEach(function (reason) {
      var lab = el("label"), cb = el("input"); cb.type = "checkbox";
      cb.checked = !!(r.reasons || {})[reason[0]];
      cb.onchange = function () { r.reasons = r.reasons || {}; r.reasons[reason[0]] = cb.checked; saveStore(); };
      lab.appendChild(cb); lab.appendChild(reviewSpan({ zh: reason[1], en: reason[2] })); group.appendChild(lab);
    });
    reflection.appendChild(group); card.appendChild(reflection);
    card.appendChild(pair(check.prompt, "p", "bi"));
    var choices = el("div", "review-choices"), picked = null;
    check.choices.forEach(function (choice, i) {
      var lab = el("label", "review-choice"), radio = el("input");
      radio.type = "radio"; radio.name = "transfer-" + q.id; radio.value = String(i);
      radio.onchange = function () { picked = i; submit.disabled = false; };
      lab.appendChild(radio); lab.appendChild(reviewSpan(choice)); choices.appendChild(lab);
    });
    card.appendChild(choices);
    var submit = el("button", "btn btn-sm"); submit.type = "button"; submit.disabled = true;
    submit.setAttribute("data-review-check", "1"); setPair(submit, UI.check);
    var feedback = el("div", "review-check-feedback"); feedback.setAttribute("role", "status");
    if (r.checkPassed) feedback.appendChild(pair(check.explanation, "div", "bi"));
    var attestation = el("label", "review-attestation"), confirm = el("input"); confirm.type = "checkbox";
    attestation.appendChild(confirm);
    attestation.appendChild(reviewSpan({ zh: "我能不看題解，解釋原題和這小題的做法。", en: "I can explain the original question and this check without looking at the solution." }));
    var independent = el("button", "btn btn-sm btn-primary"); independent.type = "button";
    independent.setAttribute("data-review-independent", "1");
    setPair(independent, { zh: "確認能獨立完成", en: "Confirm independent understanding" });
    function arm() { independent.disabled = !(reviewState(q).checked && r.checkPassed && confirm.checked); }
    confirm.onchange = arm;
    submit.onclick = function () {
      var correct = picked === check.answer;
      r.checkPassed = correct;
      if (!correct) {
        delete store.done[q.id]; statusText();
        var currentPage = qs("#pagenav .pg.current");
        if (currentPage) currentPage.classList.remove("done");
        setProgress(qs("#quiz-progress"), PART);
      }
      saveStore();
      setPair(feedback, correct ? check.explanation : { zh: "再想一想：" + check.hint.zh, en: "Try again: " + check.hint.en });
      feedback.className = "review-check-feedback " + (correct ? "ok" : "bad");
      arm();
    };
    independent.onclick = function () {
      if (independent.disabled) return;
      r.reviewed = true; store.done[q.id] = true; saveStore(); redraw();
    };
    card.appendChild(submit); card.appendChild(feedback); card.appendChild(attestation); card.appendChild(independent);
    card.appendChild(pair({ zh: "先提交並核對原題，再完成這小題和自我確認。這是自己的學習記錄，不是測驗分數。", en: "First submit and check the original answer. Then complete this check and the self-confirmation. This records your learning, not a test mark." }, "p", "bi small muted"));
    var retry = el("button", "btn btn-sm btn-ghost"); retry.type = "button";
    retry.setAttribute("data-review-retry", "1");
    setPair(retry, { zh: "收起答案，重新做原題", en: "Hide answers and retry the original" });
    retry.onclick = function () {
      r.checked = false; r.checkPassed = false;
      delete store.done[q.id]; delete store.picked[q.id]; delete store.hints[q.id]; delete PEEKED[q.id];
      Object.keys(store.ans).forEach(function (key) { if (key.indexOf(q.id + "/") === 0) delete store.ans[key]; });
      saveStore(); setSolHidden(true);
    };
    card.appendChild(retry); arm();
    return card;
  }

  function questionCard(q) {
    var card = el("div", "card q-card");
    if (q.review) card.classList.add("review-question");
    card.setAttribute("data-qid", q.id);
    if (Array.isArray(q.inequalityChecks)) card.classList.add("inequality-question");
    var head = el("div", "q-head");
    head.appendChild(el("span", "q-code", q.code));
    if (q.marks) {
      var mk = el("span", "q-marks");
      mk.appendChild(pairSpan({ zh: q.marks + " 分", en: q.marks + " marks" }));
      head.appendChild(mk);
    }
    /* 難度只畫三格：資料若寫錯（例如 4），夾住避免 repeat(-1) 拋錯令整頁空白 */
    var diff = Math.max(1, Math.min(3, Number(q.difficulty) || 1));
    head.appendChild(el("span", "q-diff", "★".repeat(diff) + "☆".repeat(3 - diff)));
    if (q.bonus) {
      var bn = el("span", "q-bonus");
      bn.appendChild(pairSpan(UI.bonus));
      head.appendChild(bn);
    }
    card.appendChild(head);

    if (q.review) {
      var bilingual = el("label", "review-bilingual l-zh");
      var full = el("input"); full.type = "checkbox"; full.checked = !!store.reviewBilingual;
      full.onchange = function () {
        store.reviewBilingual = full.checked; saveStore();
        qsa(".review-translation", card).forEach(function (d) { d.open = full.checked; });
      };
      bilingual.appendChild(full); bilingual.appendChild(el("span", null, "顯示完整中英題目"));
      card.appendChild(bilingual);
    }

    /* 全班表現 chips（q.classPerf）：平均分、答對率、由易到難排名
       —— 學生一開這一題就知道全班考成點，知道自己不是唯一卡住的人。 */
    if (q.classPerf) {
      var perf = el("div", "q-perf");
      var c1 = el("span", "perf-chip");
      c1.appendChild(pairSpan({
        zh: "全班平均 " + q.classPerf.avg + " / " + (q.marks || 0),
        en: "Class average " + q.classPerf.avg + " / " + (q.marks || 0)
      }));
      perf.appendChild(c1);
      if (q.classPerf.facility !== undefined) {
        var c2 = el("span", "perf-chip");
        c2.appendChild(pairSpan({
          zh: "答對率 " + q.classPerf.facility + "%",
          en: "Facility " + q.classPerf.facility + "%"
        }));
        perf.appendChild(c2);
      }
      if (q.classPerf.rank) {
        var c3 = el("span", "perf-chip perf-chip-rank");
        c3.appendChild(pairSpan({
          zh: "由易到難排第 " + q.classPerf.rank,
          en: "Rank " + q.classPerf.rank + " of " + perfRankTotal() + " (easiest first)"
        }));
        perf.appendChild(c3);
      }
      card.appendChild(perf);
    }

    // 題目字眼（讀題提示）
    if ((q.keywords || []).length) {
      var kw = el("div", "kw");
      (q.keywords || []).forEach(function (k) {
        var c = el("span", "k");
        var b = el("b");
        richInto(b, k.en || "");
        c.appendChild(b);
        var z = el("span", "l-zh");
        richInto(z, "　" + (k.zh || ""));
        c.appendChild(z);
        kw.appendChild(c);
        autoRender(c);
      });
      if (!q.review) card.appendChild(kw);
    }

    var stem = el("div", "q-stem");
    if (q.review) {
      stem.appendChild(reviewEnglish(q.stem));
    } else if (q.stem && q.stem.zh) {
      stem.appendChild(pair(q.stem, "div", "bi"));
    } else {
      richInto(stem, (q.stem && q.stem.en) || "");
      autoRender(stem);
    }
    card.appendChild(stem);
    if (q.review && kw) {
      var vocab = el("details", "review-vocab");
      var summary = el("summary");
      summary.appendChild(pairSpan({ zh: "字詞與拆句支援", en: "Words and sentence support" }));
      vocab.appendChild(summary);
      vocab.appendChild(kw);
      var reading = parseCard(q);
      if (reading) {
        qs("details", reading).open = true;
        vocab.appendChild(reading);
      }
      card.appendChild(vocab);
    }

    // 題目圖
    (q.figures || []).forEach(function (fid) {
      var f = figureNode(fid);
      if (f) card.appendChild(f);
    });

    // I / II / III
    if ((q.statements || []).length) {
      var box = el("div", "statements");
      q.statements.forEach(function (st) {
        var row = el("div", "st-row");
        row.appendChild(el("span", "st-lab", st.label + "."));
        var v = el("span", "st-val");
        tex(v, st.math, false);
        row.appendChild(v);
        box.appendChild(row);
      });
      card.appendChild(box);
    }

    // 長題分項
    if ((q.parts || []).length && q.type === "long") {
      var ul = el("ul", "q-parts");
      q.parts.forEach(function (pt) {
        var li = el("li");
        if (pt.label) li.appendChild(el("span", "lab", pt.label));
        var v;
        if (q.review) {
          v = reviewEnglish(pt);
        } else if (pt.zh) {
          v = pair(pt, "div", "bi");
        } else {
          v = el("div");
          richInto(v, pt.en || "");
          autoRender(v);
        }
        li.appendChild(v);
        if (pt.marks) {
          var m = el("span", "mk");
          m.appendChild(pairSpan({ zh: "(" + pt.marks + " 分)", en: "(" + pt.marks + " marks)" }));
          li.appendChild(m);
        }
        ul.appendChild(li);
      });
      card.appendChild(ul);
    }

    /* 判斷題（Section Check）：每小題都像 MC 一樣，可以點「正確／錯誤」即時對答案 */
    if (q.type === "tf" && (q.parts || []).length) {
      var tfParts = q.parts;
      var tfAns = {};
      (q.answers || []).forEach(function (a) { if (a.part != null) tfAns[a.part] = a; });
      var tfKey = function (label) { return q.id + "/" + (label || ""); };
      function tfDoneCount() {
        var n = 0;
        tfParts.forEach(function (p) { if (store.tf[tfKey(p.label)]) n++; });
        return n;
      }
      function tfAllDone() {
        if (tfDoneCount() === tfParts.length) {
          if (!store.done[q.id]) {
            store.done[q.id] = true;
            saveStore();
            var tb = qs("#pagenav .pg.current");
            if (tb) tb.classList.add("done");
            setProgress(qs("#quiz-progress"), PART);
          }
          toast(UI.tfAll, "✓");
        }
      }
      var tfBox = el("div", "tf-parts");
      tfParts.forEach(function (pt) {
        var a = tfAns[pt.label] || {};
        var st = { tries: 0, locked: false };
        var btns = {};
        var item = el("div", "tf-item");
        var head = el("div", "tf-head");
        if (pt.label) head.appendChild(el("span", "lab", pt.label));
        var txt = el("div", "tf-text");
        if (pt.zh) txt.appendChild(pair(pt, "div", "bi"));
        else { richInto(txt, pt.en || ""); autoRender(txt); }
        head.appendChild(txt);
        if (pt.marks) {
          var mk = el("span", "mk");
          mk.appendChild(pairSpan({ zh: "(" + pt.marks + " 分)", en: "(" + pt.marks + " marks)" }));
          head.appendChild(mk);
        }
        item.appendChild(head);

        var row = el("div", "tf-row");
        [["T", "✓", UI.tfTrue], ["F", "✗", UI.tfFalse]].forEach(function (o) {
          var b = el("button", "tf-opt");
          b.dataset.tf = o[0];
          b.appendChild(el("span", "tf-mark", o[1]));
          b.appendChild(pairSpan(o[2]));
          b.onclick = function () { pick(o[0]); };
          btns[o[0]] = b;
          row.appendChild(b);
        });
        item.appendChild(row);
        tfBox.appendChild(item);

        function revealAnswer() {
          st.locked = true;
          Object.keys(btns).forEach(function (k) {
            btns[k].disabled = true;
            if ((k === "T") === (a.tf === true)) btns[k].classList.add("correct");
          });
        }
        function pick(choice) {
          if (st.locked) return;
          st.tries++;
          if ((choice === "T") === (a.tf === true)) {
            store.tf[tfKey(pt.label)] = true;
            saveStore();
            revealAnswer();
            tfAllDone();
          } else if (st.tries >= 2) {
            revealAnswer();
          } else {
            btns[choice].classList.add("wrong");
            toast(UI.tfRetry);
          }
        }
        if (store.tf[tfKey(pt.label)]) revealAnswer();
      });
      card.appendChild(tfBox);
    }

    /* MC 選項：先選一個 → 按「提交答案」→ 綠／紅回饋橫幅（KA 式）
       題解仍然同頁顯示（學生亦可以先睇題解，兩者不衝突） */
    /* 快測題（`quick`）：單選即時回饋；輸入／多選要按「提交」先出對錯 */
    if (q.quick) {
      var qMulti = !!q.quick.multi;
      var qAns = qMulti ? [].concat(q.answer || []) : [q.answer];
      var qstate = { picked: [], locked: false, tries: 0 };
      var qopts = el("div", "opts" + (qMulti ? " multi" : ""));
      var qfb = el("div");
      var qinput = null;
      var qsubmit = null;

      function markQuick() {
        qsa(".opt", card).forEach(function (b) {
          b.classList.toggle("picked", qstate.picked.indexOf(b.dataset.opt) >= 0);
        });
      }
      function armSubmit() {
        if (!qsubmit) return;
        qsubmit.disabled = !(qstate.picked.length || (qinput && qinput.value.trim()));
      }
      function lockQuick() {
        qstate.locked = true;
        qsa(".opt", card).forEach(function (b) {
          b.disabled = true;
          b.classList.remove("picked");
          if (qAns.indexOf(b.dataset.opt) >= 0) b.classList.add("correct");
          else if (qstate.picked.indexOf(b.dataset.opt) >= 0) b.classList.add("wrong");
        });
        if (qinput) qinput.disabled = true;
        if (qsubmit) qsubmit.disabled = true;
      }
      function quickFb(ok, revealed, optOk, inOk) {
        qfb.innerHTML = "";
        var box = el("div", "feedback " + (ok ? "ok" : "bad"));
        box.setAttribute("data-feedback", ok ? "ok" : "bad");
        box.appendChild(el("span", "fb-icon", ok ? "✅" : "✖"));
        var txt = el("div");
        var main = el("div");
        main.appendChild(pairSpan(ok ? UI.fbCorrect : UI.fbWrong));
        txt.appendChild(main);
        var subEl = el("span", "fb-sub");
        var sub;
        if (ok) sub = UI.fbCorrectSub;
        else if (revealed) sub = UI.fbRevealSub;
        else if (!qinput) sub = UI.fbRetrySub;          /* 純選擇題：淨係「再試一次」 */
        else sub = optOk ? UI.quickMethodOnly
          : inOk ? UI.quickNumberOnly
            : UI.quickMissBoth;
        subEl.appendChild(pairSpan(sub));
        txt.appendChild(subEl);
        box.appendChild(txt);
        qfb.appendChild(box);
      }
      function gradeQuick() {
        var optOk = qstate.picked.slice().sort().join("") === qAns.slice().sort().join("");
        var txt = qinput ? qinput.value.replace(/[\s,]/g, "") : "";
        var inOk = !qinput || txt === String((q.quick.input || {}).answer).replace(/[\s,]/g, "");
        var ok = optOk && inOk;
        qstate.tries++;
        if (ok) {
          store.done[q.id] = true;
          store.picked[q.id] = qstate.picked.join("");
          saveStore();
          lockQuick();
          quickFb(true, false, true, true);
          var curBtn = qs("#pagenav .pg.current");
          if (curBtn) curBtn.classList.add("done");
          setProgress(qs("#quiz-progress"), PART);
        } else {
          delete store.done[q.id];
          saveStore();
          if (qstate.tries >= 2) {
            lockQuick();
            quickFb(false, true, optOk, inOk);
          } else {
            qstate.picked = [];
            if (qinput) qinput.value = "";
            markQuick();
            armSubmit();
            quickFb(false, false, optOk, inOk);
          }
        }
      }
      function onPick(L) {
        if (qstate.locked) return;
        if (qMulti) {
          var i = qstate.picked.indexOf(L);
          if (i >= 0) qstate.picked.splice(i, 1); else qstate.picked.push(L);
          markQuick();
        } else {
          qstate.picked = [L];
          markQuick();
          if ((q.quick.mode || "submit") === "instant") { gradeQuick(); return; }
        }
        armSubmit();
      }

      if (q.quick.rows) {
        /* 表格式多選（例如「紅、藍」的各種組合） */
        var grid = el("table", "quick-grid");
        var hr = el("tr");
        ((q.quick.head) || []).forEach(function (h) {
          var th = el("th");
          th.appendChild(pairSpan(h));
          hr.appendChild(th);
        });
        /* head 冇「剔」欄就自己補，方便老師只列紅／藍欄 */
        var cellCols = ((q.quick.rows || [])[0] || {}).cells || [];
        if (hr.childNodes.length === cellCols.length) {
          var tht = el("th");
          tht.appendChild(pairSpan(UI.quickTick));
          hr.appendChild(tht);
        }
        grid.appendChild(hr);
        (q.quick.rows || []).forEach(function (row) {
          var tr = el("tr");
          ((row.cells) || []).forEach(function (c) {
            var td = el("td");
            td.appendChild(pairSpan(c));
            tr.appendChild(td);
          });
          var td = el("td", "tick");
          var b = el("button", "opt cell");
          b.dataset.opt = row.opt;
          b.setAttribute("aria-label", row.opt);
          b.onclick = function () { onPick(row.opt); };
          td.appendChild(b);
          tr.appendChild(td);
          grid.appendChild(tr);
        });
        card.appendChild(grid);
        card.appendChild(el("p", "small muted quick-hint")).appendChild(pairSpan(UI.quickMultiHint));
      } else {
        ["A", "B", "C", "D"].forEach(function (L) {
          var val = (q.options || {})[L];
          if (val === undefined) return;
          var b = el("button", "opt");
          b.dataset.opt = L;
          b.appendChild(el("span", "letter", L));
          var v = el("span", "val");
          if (val && typeof val === "object") {
            var vz = el("div", "l-zh");
            mathInto(vz, val.zh || val.en || "");
            var ve = el("div", "l-en");
            mathInto(ve, val.en || "");
            v.appendChild(vz);
            v.appendChild(ve);
          } else {
            mathInto(v, val);
          }
          b.appendChild(v);
          b.onclick = function () { onPick(L); };
          qopts.appendChild(b);
        });
        card.appendChild(qopts);
      }

      if (q.quick.input) {
        var irow = el("div", "quick-in");
        var lab = el("label", "quick-lab");
        lab.appendChild(pairSpan(q.quick.input.label || UI.quickSubmit));
        qinput = el("input", "quick-field");
        qinput.setAttribute("type", "text");
        qinput.setAttribute("inputmode", "numeric");
        qinput.setAttribute("data-quick-input", "1");
        qinput.id = "quick-in-" + q.id;
        lab.setAttribute("for", qinput.id);
        qinput.oninput = armSubmit;
        lab.appendChild(qinput);
        irow.appendChild(lab);
        card.appendChild(irow);
      }
      var crow = el("div", "check-row");
      if ((q.quick.mode || "submit") !== "instant") {
        qsubmit = el("button", "btn btn-primary");
        qsubmit.setAttribute("data-quick-submit", "1");
        setPair(qsubmit, UI.quickSubmit);
        qsubmit.disabled = true;
        qsubmit.onclick = function () {
          if (qstate.locked) return;
          if (!qstate.picked.length) { toast(UI.quickNeedPick, "!"); return; }
          gradeQuick();
        };
        crow.appendChild(qsubmit);
      }
      crow.appendChild(qfb);
      card.appendChild(crow);
      if (store.done[q.id]) lockQuick();
    } else if (q.type === "mc") {
      var opts = el("div", "opts");
      var state = { picked: null, locked: false, tries: 0 };
      ["A", "B", "C", "D"].forEach(function (L) {
        var b = el("button", "opt");
        b.dataset.opt = L;
        b.appendChild(el("span", "letter", L));
        var v = el("span", "val");
        var val = (q.options || {})[L];
        if (val && typeof val === "object") {
          var vz = el("div", "l-zh");
          mathInto(vz, val.zh || val.en || "");
          var ve = el("div", "l-en");
          mathInto(ve, val.en || "");
          v.appendChild(vz);
          v.appendChild(ve);
        } else {
          mathInto(v, val);
        }
        b.appendChild(v);
        b.onclick = function () {
          if (state.locked) return;
          state.picked = L;
          markPicked();
          btnCheck.disabled = false;
        };
        opts.appendChild(b);
      });
      card.appendChild(opts);

      var checkRow = el("div", "check-row");
      var btnCheck = el("button", "btn btn-primary");
      btnCheck.setAttribute("data-check", "1");
      setPair(btnCheck, UI.check);
      btnCheck.disabled = true;
      var fbHost = el("div");
      checkRow.appendChild(btnCheck);
      checkRow.appendChild(fbHost);
      card.appendChild(checkRow);

      function markPicked() {
        qsa(".opt", opts).forEach(function (b) {
          b.classList.toggle("picked", b.dataset.opt === state.picked);
        });
      }
      function lockAll(ans) {
        state.locked = true;
        qsa(".opt", opts).forEach(function (b) {
          b.disabled = true;
          b.classList.remove("picked");
          if (b.dataset.opt === ans) b.classList.add("correct");
        });
        btnCheck.disabled = true;
      }
      function showFeedback(ok, revealed) {
        fbHost.innerHTML = "";
        var box = el("div", "feedback " + (ok ? "ok" : "bad"));
        box.setAttribute("data-feedback", ok ? "ok" : "bad");
        box.appendChild(el("span", "fb-icon", ok ? "✅" : "✖"));
        var txt = el("div");
        var main = el("div");
        main.appendChild(pairSpan(ok ? UI.fbCorrect : UI.fbWrong));
        var sub = el("span", "fb-sub");
        sub.appendChild(pairSpan(ok ? UI.fbCorrectSub : (revealed ? UI.fbRevealSub : UI.fbRetrySub)));
        txt.appendChild(main);
        txt.appendChild(sub);
        box.appendChild(txt);
        if (!ok && q.review && q.review.feedback && q.review.feedback[state.picked]) {
          box.appendChild(pair(q.review.feedback[state.picked], "div", "bi review-target"));
        }
        fbHost.appendChild(box);
      }
      btnCheck.onclick = function () {
        if (!state.picked || state.locked) return;
        var correct = state.picked === q.answer;
        state.tries++;
        store.picked[q.id] = state.picked;
        if (correct) {
          if (q.review) reviewState(q).checked = true;
          else store.done[q.id] = true;
          saveStore();
          lockAll(q.answer);
          showFeedback(true);
          var curBtn = qs("#pagenav .pg.current");
          if (curBtn && !q.review) curBtn.classList.add("done");
          setProgress(qs("#quiz-progress"), PART);
          if (q.review) refreshReviewPractice(q);
        } else {
          delete store.done[q.id];
          saveStore();
          qsa(".opt", opts).forEach(function (b) {
            if (b.dataset.opt === state.picked) b.classList.add("wrong");
          });
          if (state.tries >= 2) {
            lockAll(q.answer);
            showFeedback(false, true);
          } else {
            showFeedback(false, false);
            state.picked = null;
            markPicked();
            btnCheck.disabled = true;
          }
        }
      };
      /* 之前答對過 → 回到這一題時直接顯示正確答案 */
      if (q.review ? reviewState(q).checked : store.done[q.id]) {
        lockAll(q.answer);
        btnCheck.disabled = true;
      }
    }
    return card;
  }

  /* 拆句層（question.parse）：一句英文原句 → 中文意思 → 這句要做的數學動作，
     必要時標埋佢餵給題解哪一步。同一段（題幹或某個 part）的 en 串起來要一字不差
     等於原文（tools/build.py S17 把關），所以題目一改，拆句唔改就過唔到 build。
     預設用 <details> 收起：先自己讀題，讀唔明才逐句拆開。 */
  function parseCard(q) {
    var rows = (q && q.parse) || [];
    if (!rows.length) return null;
    var card = el("div", "card parse-card");
    var box = el("details", "parse-box");
    var sm = el("summary");
    sm.appendChild(pairSpan(UI.parseMore));
    box.appendChild(sm);
    /* 按 from 分組（""＝題幹，其餘＝該小題的 label），跟資料出現次序排 */
    var groups = {}, order = [];
    rows.forEach(function (r) {
      r = r || {};
      var key = r.from || "";
      if (!groups[key]) { groups[key] = []; order.push(key); }
      groups[key].push(r);
    });
    order.forEach(function (key) {
      var head = el("div", "parse-head");
      head.appendChild(pairSpan(key ? { zh: "小題 " + key, en: "Part " + key } : UI.parseStem));
      box.appendChild(head);
      groups[key].forEach(function (r, i) {
        var row = el("div", "parse-row");
        row.appendChild(el("div", "parse-n", String(i + 1)));
        var t = el("div", "parse-t");
        var src = el("div", "parse-src");
        richInto(src, r.en || "");
        autoRender(src);
        t.appendChild(src);
        var mz = el("div", "parse-zh");
        mz.appendChild(parseLab(UI.parseMeaning));
        var mv = el("span", "parse-zh-v");
        richInto(mv, r.zh || "");
        mz.appendChild(mv);
        autoRender(mz);
        t.appendChild(mz);
        if (r.move && (r.move.zh || r.move.en)) {
          var mm = el("div", "parse-move");
          mm.appendChild(parseLab(UI.parseMove));
          mm.appendChild(pair(r.move, "span", "parse-move-v"));
          if (r.step) {
            var sp = el("span", "parse-step");
            sp.appendChild(pairSpan({
              zh: "→ 題解第 " + r.step + " 步",
              en: "→ solution step " + r.step
            }));
            mm.appendChild(sp);
          }
          t.appendChild(mm);
        }
        row.appendChild(t);
        box.appendChild(row);
      });
    });
    card.appendChild(box);
    return card;
  }
  function parseLab(obj) {
    var b = el("b", "parse-lab");
    b.appendChild(pairSpan(obj));
    return b;
  }

  function answerBox(q) {
    /* .sol-answer：收起題解時一律隱藏（連曾答對過的題目都不可洩露答案）；
       學生要按「顯示答案」才加上 .on 揭曉（只記在本次瀏覽，不寫入 localStorage）*/
    var box = el("div", "answer-box sol-answer");
    if (PEEKED[q.id]) box.classList.add("on");
    var ah = el("span", "ah");
    ah.appendChild(pairSpan(UI.answer));
    box.appendChild(ah);
    (q.answers || []).forEach(function (a) {
      var row = el("div", "a-row");
      if (a.part) row.appendChild(el("span", "a-part", a.part));
      if (q.type === "mc") {
        var t = el("span");
        t.style.fontWeight = "700";
        t.textContent = (Array.isArray(q.answer) ? q.answer.join(", ") : q.answer) + ".";
        row.appendChild(t);
      }
      var m = el("span");
      tex(m, a.math, false);
      row.appendChild(m);
      if (a.note && (a.note.zh || a.note.en)) row.appendChild(pairSpan(a.note));
      box.appendChild(row);
    });
    return box;
  }

  /* 長題：輸入答案核對（2026-10 老師指示）—— 每小題一個輸入格，按「提交答案」才
     逐格顯示對錯；答案來自 answers[].input（build.py S19 由 answers[].math 自動抽出，
     或作者明寫）。放在題目卡之後、題解卡之前：學生一定要先自己計出數字。 */
  function answerInputCard(q) {
    if (!q || q.type !== "long") return null;
    var rows = (q.answers || []).filter(function (a) {
      return a && typeof a.input === "string" && a.input;
    });
    if (!rows.length) return null;
    var card = el("div", "card ans-card");
    var head = el("div", "ans-head");
    var h = el("b");
    h.appendChild(pairSpan(UI.ansTitle));
    head.appendChild(h);
    var hint = el("span", "ans-hint");
    hint.appendChild(pairSpan(UI.ansHint));
    head.appendChild(hint);
    card.appendChild(head);

    var items = [];
    var rowsHost = el("div", "ans-rows");
    rows.forEach(function (a, i) {
      var row = el("div", "ans-row");
      if (a.part) row.appendChild(el("span", "ans-part", a.part));
      var inp = el("input", "ans-input");
      inp.setAttribute("type", "text");
      inp.setAttribute("inputmode", "text");
      inp.setAttribute("autocomplete", "off");
      inp.setAttribute("data-ans", a.part || String(i));
      inp.setAttribute("aria-label", q.code + " " + (a.part || String(i + 1)) + " answer / 答案");
      inp.value = store.ans[q.id + "/" + (a.part || i)] || "";
      row.appendChild(inp);
      var mk = el("span", "ans-mark", "");
      row.appendChild(mk);
      rowsHost.appendChild(row);
      items.push({ a: a, key: q.id + "/" + (a.part || i), row: row, inp: inp, mark: mk, ok: false });
    });
    card.appendChild(rowsHost);

    var bar = el("div", "check-row");
    var btn = el("button", "btn btn-primary");
    btn.setAttribute("data-ans-submit", "1");
    btn.appendChild(pairSpan(UI.quickSubmit));
    btn.disabled = true;
    var fbHost = el("div");
    bar.appendChild(btn);
    bar.appendChild(fbHost);
    card.appendChild(bar);

    /* Only remove spacing and thousands separators. Never discard signs or units:
       -0.14 and 0.14% are not the probability 0.14. */
    function norm(s) {
      return String(s || "")
        .replace(/[\uff10-\uff19]/g, function (c) {
          return String.fromCharCode(c.charCodeAt(0) - 0xfee0);
        })
        .replace(/[\s,]/g, "")
        .replace(/\.$/, "");
    }
    /* 值比對（2026-10-16 老師指示）：除咗同一個字串，亦接受
       ① 精確等值 —— 0.25 = 1/4、4/52 = 1/13（有冇約簡都算對）；
       ② 準確至 3 位有效數字 —— 1/3 收 0.333、93/182 收 0.511（0.33 唔收）。
       整數答案（例如 14400、120）唔可以用 ②：數數目的答案一定要準確。 */
    function value(s) {              // "1/4"｜"0.25"｜"14400" → 分數 {n, d}；唔合法回 null
      var m = /^([+-]?\d+(?:\.\d+)?)(?:\/([+-]?\d+(?:\.\d+)?))?$/.exec(s);
      if (!m) return null;
      function part(t) {
        var p = t.split(".");
        return [Number(p[0] + (p[1] || "")), p[1] ? Math.pow(10, p[1].length) : 1];
      }
      var a = part(m[1]);
      var b = m[2] ? part(m[2]) : [1, 1];
      return b[0] ? { n: a[0] * b[1], d: a[1] * b[0] } : null;
    }
    function sameValue(p, q) {
      return !!p && !!q && p.n * q.d === q.n * p.d;
    }
    function same3sf(p, q) {
      if (!p || !q || p.n % p.d === 0 || q.n % q.d === 0) return false;
      function rnd(v) {
        var x = v.n / v.d;
        var f = Math.pow(10, Math.floor(Math.log10(Math.abs(x))) - 2);
        return Math.round(x / f) * f;
      }
      return rnd(p) === rnd(q);
    }
    function isOk(a, typed) {
      var got = norm(typed);
      if (!got) return false;
      var want = [a.input].concat(a.inputAlt || []).map(norm);
      if (want.indexOf(got) >= 0) return true;
      var g = value(got);
      return want.some(function (w) {
        var v = value(w);
        return sameValue(g, v) || same3sf(g, v);
      });
    }
    /* 幾時可以按提交：只有「完全未動手」（一格都未對、而且一格都未填）才停用。
       提交過之後按鈕唔會變灰 —— 學生補填／改完可以再按，重新核對一次
       （2026-10-16 老師指示：唔好提交完就撳唔到）。 */
    function arm() {
      btn.disabled = items.every(function (it) {
        return !it.ok && !it.inp.value.trim();
      });
    }
    function feedback(ok, subText) {
      fbHost.innerHTML = "";
      var box = el("div", "feedback " + (ok ? "ok" : "bad"));
      box.setAttribute("data-feedback", ok ? "ok" : "bad");
      box.appendChild(el("span", "fb-icon", ok ? "✅" : "✖"));
      var txt = el("div");
      var main = el("div");
      main.appendChild(pairSpan(ok ? UI.fbCorrect : UI.fbWrong));
      var sub = el("span", "fb-sub");
      sub.appendChild(pairSpan(ok ? UI.ansAllOk : (subText || UI.ansSomeBad)));
      txt.appendChild(main);
      txt.appendChild(sub);
      box.appendChild(txt);
      fbHost.appendChild(box);
    }
    function lockRow(it) {
      it.ok = true;
      it.inp.disabled = true;
      it.row.classList.remove("bad");
      it.row.classList.add("ok");
      it.mark.textContent = "✓";
    }
    btn.onclick = function () {
      if (btn.disabled) return;
      var anyTyped = false;
      items.forEach(function (it) {
        if (it.ok) return;
        var typed = it.inp.value.trim();
        if (typed) anyTyped = true;
        store.ans[it.key] = typed;
        it.row.classList.remove("bad");
        it.mark.textContent = "";
        var previousHint = qs(".review-answer-hint", it.row);
        if (previousHint) previousHint.remove();
        if (!typed) return;
        if (isOk(it.a, typed)) lockRow(it);
        else {
          it.row.classList.add("bad");
          it.mark.textContent = "✗";
          var previous = qs(".review-answer-hint", it.row);
          if (previous) previous.remove();
          if (q.review) {
            var byPart = (q.review.answerFeedback || {})[it.a.part] || {};
            var targeted = byPart[norm(typed)];
            if (targeted) it.row.appendChild(pair(targeted, "div", "bi review-answer-hint"));
          }
        }
      });
      var allOk = items.every(function (it) { return it.ok; });
      if (q.review) reviewState(q).checked = allOk;
      if (allOk) {
        if (!q.review) store.done[q.id] = true;
      } else delete store.done[q.id];
      saveStore();
      if (allOk) {
        feedback(true);
        var curBtn = qs("#pagenav .pg.current");
        if (curBtn && !q.review) curBtn.classList.add("done");
        setProgress(qs("#quiz-progress"), PART);
      } else {
        /* 冇填過新答案（例如第一次只填了其中一格）就唔好講「有幾格唔啱」，
           改為提示先填答案（UI.ansNeedFill）。 */
        feedback(false, anyTyped ? null : UI.ansNeedFill);
      }
      arm();
      if (q.review) refreshReviewPractice(q);
    };
    items.forEach(function (it) { it.inp.oninput = arm; });
    /* 之前全部答對過 → 回到這一題時直接顯示已核對 */
    if (q.review ? reviewState(q).checked : store.done[q.id]) {
      items.forEach(function (it) {
        if (isOk(it.a, store.ans[it.key] || "")) lockRow(it);
      });
      if (items.every(function (it) { return it.ok; })) feedback(true);
    }
    arm();
    return card;
  }

  function solutionCard(q, sec, refresh) {
    var card = el("div", "card sol-card");
    var head = el("div", "sol-head");
    var h2 = el("h2");
    h2.appendChild(pairSpan(UI.solution));
    head.appendChild(h2);
    var sp = el("span", "small muted");
    sp.appendChild(pairSpan({
      zh: q.code + " · " + (q.marks || 0) + " 分",
      en: q.code + " · " + (q.marks || 0) + " marks"
    }));
    head.appendChild(sp);
    card.appendChild(head);
    card.appendChild(answerBox(q));

    var sol = q.solution || {};
    if (q.review) {
      var diagram = reviewVisual(q);
      if (diagram) card.appendChild(diagram);
    }
    /* 收起題解時：逐步要提示（KA hint 模式），只顯示已揭曉的步驟 */
    var all = sol.steps || [];
    var total = all.length;
    var shown = solHidden() ? Math.min(store.hints[q.id] || 0, total) : total;
    /* 顯示下一步：佔位卡、提示按鈕與 Enter 鍵共用同一個動作（重畫一次） */
    function revealNext() {
      if (!solHidden() || shown >= total) return;
      store.hints[q.id] = shown + 1;
      saveStore();
      if (refresh) refresh();
    }
    var stepsHost = el("div", "steps sol-body");
    var lastPart = null;
    all.slice(0, shown).forEach(function (st, i) {
      var box = el("div", "step");
      var h = el("h4");
      if (st.part && st.part !== lastPart) {
        h.appendChild(el("span", "part-chip", st.part));
        lastPart = st.part;
      }
      var titleBox = el("span");
      titleBox.appendChild(pairSpan(st.title || {}));
      h.appendChild(titleBox);
      /* 每個步驟旁的小按鈕：只聚焦這一步（prompt 即時生成，不額外維護） */
      if (llmOn()) {
        var sb = el("button", "pm-step");
        sb.setAttribute("data-pm-step", String(i));
        sb.appendChild(pairSpan(UI.askStep));
        sb.onclick = function () { openPrompt({ q: q, sec: sec, step: st, index: i }); };
        h.appendChild(sb);
      }
      box.appendChild(h);
      if (st.math) {
        var f = el("div", "formula");
        formulaBlock(f, st.math, true);
        if (st.marking) {
          /* 評分代號貼在算式右手邊的「批改欄」，跟算式同一行（像老師在卷邊打分） */
          var frow = el("div", "formula-row");
          frow.appendChild(f);
          frow.appendChild(el("span", "marking", st.marking));
          box.appendChild(frow);
        } else {
          box.appendChild(f);
        }
      }
      box.appendChild(pair({ zh: st.zh, en: st.en }, "div", "why bi"));
      /* 冇算式（純文字步驟）才把評分代號留在下面 */
      if (st.marking && !st.math) box.appendChild(el("span", "marking", st.marking));
      /* 變號步驟：加一個雙語高亮標籤（最容易失分的地方） */
      if (st.flip) {
        var fn = el("div", "flip-note");
        fn.appendChild(pairSpan(UI.flipNote));
        box.appendChild(fn);
      }
      (st.highlight || []).forEach(function (hv) {
        var hl = el("div", "hl");
        tex(hl, hv, false);
        box.appendChild(hl);
      });
      if (st.figure) {
        var fg = figureNode(st.figure);
        if (fg) box.appendChild(fg);
      }
      stepsHost.appendChild(box);
    });
    card.appendChild(stepsHost);

    /* 圖／陷阱／技巧：收起題解時一併收起（提示揭曉完才出現） */
    var extra = el("div", "sol-extra");
    card.appendChild(extra);

    (sol.figures || []).forEach(function (fid) {
      var f = figureNode(fid);
      if (f) extra.appendChild(f);
    });

    if ((sol.traps || []).length) {
      var isMc = q.type === "mc";
      var th = el("div", "trap-head");
      th.appendChild(pairSpan(isMc ? UI.whyWrong : UI.commonErr));
      extra.appendChild(th);
      var traps = el("div", "traps");
      (sol.traps || []).forEach(function (tr) {
        var t = el("div", "trap");
        if (isMc && tr.opt) {
          var bt = el("b");
          bt.appendChild(pairSpan({ zh: "選 " + tr.opt + " 的話：", en: "If you chose " + tr.opt + ": " }));
          t.appendChild(bt);
        } else if (tr.label) {
          var bl = el("b");
          bl.appendChild(pairSpan({ zh: tr.label + "：", en: (tr.labelEn || tr.label) + ": " }));
          t.appendChild(bl);
        }
        t.appendChild(pair({ zh: tr.zh, en: tr.en || tr.zh }, "div", "bi"));
        traps.appendChild(t);
      });
      extra.appendChild(traps);
    }

    if (sol.tip && (sol.tip.zh || sol.tip.en)) {
      var tip = el("div", "tip");
      var tb = el("b");
      tb.appendChild(pairSpan(UI.tip));
      tip.appendChild(tb);
      tip.appendChild(pair(sol.tip, "div", "bi"));
      extra.appendChild(tip);
    }

    /* 另一個做法（參考）：用 <details> 收起，不搶第一解法的位置 */
    if ((sol.alt || []).length) {
      var ad = el("details", "alt-box");
      var sm = el("summary");
      sm.appendChild(pairSpan(UI.altMore));
      ad.appendChild(sm);
      (sol.alt || []).forEach(function (a) {
        a = a || {};
        var it = el("div", "alt-item");
        var nm = el("div", "alt-name");
        if (a.name && typeof a.name === "object") nm.appendChild(pairSpan(a.name));
        else nm.textContent = a.name || "";
        it.appendChild(nm);
        it.appendChild(pair({ zh: a.zh, en: a.en }, "div", "bi"));
        ad.appendChild(it);
      });
      extra.appendChild(ad);
    }

    /* 收起題解時：提示、答案、全部步驟收在同一個 sol-gate。
       唔再另放虛線「下一步」卡：同一個動作只留一個入口。 */
    if (solHidden()) {
      var gate = el("div", "sol-gate");
      gate.setAttribute("role", "group");
      gate.setAttribute("aria-label", "題解提示 / Solution hints");
      gate.appendChild(pair(UI.hint, "div", "sol-hint bi"));

      var gateHead = el("div", "sol-gate-head");
      var gt = el("b");
      gt.appendChild(pairSpan({ zh: "要幫忙嗎？", en: "Need a hand?" }));
      gateHead.appendChild(gt);
      var gs = el("span", "sol-gate-status");
      gs.appendChild(pairSpan({
        zh: "已顯示 " + shown + " / " + total + " 步",
        en: shown + " / " + total + " steps shown"
      }));
      gateHead.appendChild(gs);
      gate.appendChild(gateHead);

      var hr = el("div", "hint-row");
      if (shown < total) {
        var hb = el("button", "btn btn-sm btn-primary");
        hb.setAttribute("data-hint", String(shown + 1));
        hb.appendChild(pairSpan({
          zh: (q.review ? "顯示計算步驟（第 " : "顯示提示（第 ") + (shown + 1) + " / " + total + " 步）",
          en: (q.review ? "Show worked step (" : "Show hint (step ") + (shown + 1) + " / " + total + ")"
        }));
        hb.onclick = revealNext;
        hr.appendChild(hb);
      } else {
        var hc = el("div", "hint-count");
        hc.appendChild(pairSpan(UI.hintsDone));
        hr.appendChild(hc);
      }
      /* 做完想對答案：按一下只揭曉答案欄（不揭步驟） */
      var pkb = el("button", "btn btn-sm btn-ghost");
      pkb.setAttribute("data-peek", "1");
      function labelPeek() { setPair(pkb, PEEKED[q.id] ? UI.hideAnswer : UI.showAnswer); }
      labelPeek();
      pkb.onclick = function () {
        PEEKED[q.id] = !PEEKED[q.id];
        var box = qs(".sol-answer");
        if (box) box.classList.toggle("on", !!PEEKED[q.id]);
        labelPeek();
      };
      hr.appendChild(pkb);

      var ab = el("button", "btn btn-sm btn-ghost");
      ab.setAttribute("data-all-steps", "1");
      ab.appendChild(pairSpan(UI.showAllSol));
      ab.onclick = function () {
        setSolHidden(false);
        if (refresh) refresh();
      };
      hr.appendChild(ab);
      gate.appendChild(hr);
      card.appendChild(gate);
    }
    /* 鍵盤 Enter 用：還有未顯示的步驟時才生效 */
    STEP_REVEAL = (solHidden() && shown < total) ? revealNext : null;
    return card;
  }

  function clearStickyAction() {
    var old = qs(".sticky-action");
    if (old && old.parentNode) old.parentNode.removeChild(old);
    if (STICKY_MO) {
      try { STICKY_MO.disconnect(); } catch (e) {}
      STICKY_MO = null;
    }
    STICKY_SUBMIT = null;
    STICKY_BTN = null;
    document.body.classList.remove("has-sticky");
  }

  function syncSticky() {
    if (!STICKY_SUBMIT || !STICKY_BTN) return;
    STICKY_BTN.disabled = !!STICKY_SUBMIT.disabled;
    STICKY_BTN.setAttribute("aria-disabled", STICKY_BTN.disabled ? "true" : "false");
  }

  /* 手機固定列：鏡像題目本身的提交按鈕，不另寫一套答案邏輯。
     只在題目頁建立；總覽頁和列印都會隱藏。 */
  function mountStickyAction(body, q, pages, cur, id) {
    clearStickyAction();
    var submit = qs("[data-check], [data-quick-submit], [data-ans-submit], [data-review-check]", body);
    if (!submit) return;
    var bar = el("div", "sticky-action");
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", "作答操作 / Answer actions");
    var meta = el("span", "sticky-meta", q.code + " · " + cur + " / " + (pages.length - 1));
    bar.appendChild(meta);
    var sbtn = el("button", "btn btn-sm btn-primary");
    sbtn.setAttribute("data-sticky-submit", "1");
    setPair(sbtn, UI.stickySubmit);
    sbtn.onclick = function () { if (!submit.disabled) submit.click(); };
    bar.appendChild(sbtn);
    var nbtn = el("button", "btn btn-sm btn-ghost");
    setPairArrow(nbtn, { zh: "下一題", en: "Next" }, "→", "end");
    nbtn.disabled = cur >= pages.length - 1;
    nbtn.onclick = function () { gotoPage(id, cur + 1); };
    bar.appendChild(nbtn);
    document.body.appendChild(bar);
    document.body.classList.add("has-sticky");
    STICKY_SUBMIT = submit;
    STICKY_BTN = sbtn;
    syncSticky();
    if (window.MutationObserver) {
      STICKY_MO = new MutationObserver(syncSticky);
      STICKY_MO.observe(submit, { attributes: true, attributeFilter: ["disabled"] });
    }
  }

  function renderQuestion(body, p, pages, cur, id, part) {
    var q = p.q;
    var qc = questionCard(q);
    /* 每題的主按鈕：涵蓋整題的 prompt */
    if (llmOn()) {
      var pb = el("button", "btn btn-sm btn-prompt");
      pb.setAttribute("data-pm-main", "1");
      pb.appendChild(pairSpan(UI.copyPrompt));
      pb.onclick = function () { openPrompt({ q: q, sec: p.sec }); };
      qc.appendChild(pb);
    }
    function redraw() { renderPage(pages, cur, id, part); }
    refreshCurrent = redraw;
    body.appendChild(qc);
    if (q.review) body.appendChild(reviewThinking(q));
    /* 圓形幾何：題目有 anim 就加一張逐步圖解卡（assets/circle.js） */
    if (q.anim && window.S5A_CIRCLE) {
      var animCard = el("div", "card anim-card");
      var ah = el("div", "section-title");
      ah.appendChild(pairSpan({ zh: "逐步圖解", en: "Figure, step by step" }));
      animCard.appendChild(ah);
      var holder = el("div", "anim-host");
      animCard.appendChild(holder);
      body.appendChild(animCard);
      window.S5A_CIRCLE.mount(holder, q.anim);
    }
    if (q.inequalityAnim && window.S5A_INEQUALITIES) {
      var iqCard = el("div", "card anim-card");
      var iqHead = el("div", "section-title");
      iqHead.appendChild(pairSpan({ zh: "逐步圖解", en: "Figure, step by step" }));
      iqCard.appendChild(iqHead);
      var iqHolder = el("div", "anim-host");
      iqCard.appendChild(iqHolder);
      body.appendChild(iqCard);
      var stepParts = ((q.solution && q.solution.steps) || []).map(function (st) {
        return (st && st.part) || "";
      });
      window.S5A_INEQUALITIES.mount(iqHolder, q.inequalityAnim, { stepParts: stepParts });
    }
    var ac = answerInputCard(q);
    if (ac) body.appendChild(ac);
    var pc = parseCard(q);
    if (pc && !q.review) body.appendChild(pc);
    body.appendChild(solutionCard(q, p.sec, redraw));
    if (q.review) body.appendChild(reviewPractice(q, redraw));

    var foot = el("div", "card foot-nav");
    var row = el("div", "row");
    var prev = el("button", "btn btn-sm");
    setPairArrow(prev, UI.prev, "←", "start");
    prev.disabled = cur <= 0;
    prev.onclick = function () { gotoPage(id, cur - 1); };
    var marked = el("button", "btn btn-sm" + (store.done[q.id] ? " btn-primary" : " btn-ghost"));
    /* ✓ 同箭頭一樣放雙語之外：並列模式只出一次（「已掌握 Mastered ✓」） */
    function labelMarked() {
      if (q.review) {
        if (reviewState(q).reviewed) setPairArrow(marked, { zh: "已檢討", en: "Reviewed" }, "✓", "end");
        else setPair(marked, { zh: "標記為已檢討", en: "Mark as reviewed" });
        return;
      }
      if (store.done[q.id]) setPairArrow(marked, UI.marked, "✓", "end");
      else setPair(marked, UI.mark);
    }
    labelMarked();
    marked.onclick = function () {
      if (q.review) {
        reviewState(q).reviewed = !reviewState(q).reviewed;
        if (!reviewState(q).reviewed) delete store.done[q.id];
        saveStore(); redraw(); return;
      }
      if (store.done[q.id]) delete store.done[q.id];
      else store.done[q.id] = true;
      saveStore();
      marked.className = "btn btn-sm" + (store.done[q.id] ? " btn-primary" : " btn-ghost");
      labelMarked();
      var nb = qsa("#pagenav .pg")[cur];
      if (nb) nb.classList.toggle("done", !!store.done[q.id]);
      setProgress(qs("#quiz-progress"), part);
    };
    var next = el("button", "btn btn-sm btn-primary");
    setPairArrow(next, UI.next, "→", "end");
    next.disabled = cur >= pages.length - 1;
    next.onclick = function () { gotoPage(id, cur + 1); };
    row.appendChild(prev);
    row.appendChild(marked);
    row.appendChild(next);
    foot.appendChild(row);
    var row2 = el("div", "row");
    row2.style.marginTop = "8px";
    var home = el("button", "btn btn-sm btn-ghost");
    setPair(home, UI.backOverview);
    home.onclick = function () { gotoPage(id, 0); };
    var idx = el("button", "btn btn-sm btn-ghost");
    setPairArrow(idx, UI.backHome, "←", "start");
    idx.onclick = function () { go("index.html"); };
    row2.appendChild(home);
    row2.appendChild(idx);
    foot.appendChild(row2);
    body.appendChild(foot);
    mountStickyAction(body, q, pages, cur, id);

    if (solHidden()) scrollToTopOf(body);

    /* Enter 顯示下一步（route 由 renderPage 登記，這裡只補上這一頁的動作） */
    KEYNAV.reveal = STEP_REVEAL;
  }

  /* ── 鍵盤操作 ─────────────────────────────────────────────────────────
     ← / → ＝ 上一題／下一題（跟底欄那兩個箭嘴按鈕同一個意思）
     Enter ＝ 顯示下一步提示（跟「顯示提示」按鈕同一個動作，不搶按鈕的預設行為）
     在輸入框打字、開住提問視窗時一律不攔截。 */
  function keyNavOn(e) {
    if (!KEYNAV || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return false;
    if (qs(".prompt-modal")) return false;
    var t = e.target || {};
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || "")) return false;
    if (t.isContentEditable) return false;
    return true;
  }
  /* 選項／輸入格一變，手機固定列的提交狀態同步更新。
     一定要用 bubble 階段：capture 會在原本的 onchange 之前跑，見到舊狀態。 */
  document.addEventListener("change", syncSticky, false);
  document.addEventListener("input", syncSticky, false);
  document.addEventListener("click", syncSticky, false);

  document.addEventListener("keydown", function (e) {
    if (!keyNavOn(e)) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      var n = KEYNAV.cur + (e.key === "ArrowRight" ? 1 : -1);
      if (n < 0 || n >= KEYNAV.pages.length) return;
      e.preventDefault();
      gotoPage(KEYNAV.id, n);
      return;
    }
    if (e.key === "Enter") {
      /* 聚焦在按鈕／連結／summary 時交回瀏覽器處理 */
      var tag = (e.target && e.target.tagName) || "";
      if (/^(BUTTON|A|SUMMARY|LABEL)$/.test(tag)) return;
      if (!KEYNAV.reveal) return;
      e.preventDefault();
      KEYNAV.reveal();
    }
  });

  /* ── 一鍵複製 LLM 提問 Prompt ─────────────────────────────────────────
     設計：所有 prompt 都由「一份模板 + 題目資料」即時生成
     （模板在 data/src/prompt-templates.json，中英各一份，跟隨語言切換）。
     所以步驟增減、文字改動都不需要另外維護 prompt。
       每題 1 個主按鈕（整題）＋ 每個步驟 1 個小按鈕（聚焦該步）
  ──────────────────────────────────────────────────────────────────────── */
  var META = null;                                   // 目前這份測驗的 meta
  var refreshCurrent = null;                         // 重畫目前這一題（提示／顯示題解用）
  var STICKY_SUBMIT = null;                          // 手機固定列要同步的原始提交按鈕
  var STICKY_BTN = null;                             // 手機固定列的提交按鈕
  var STICKY_MO = null;                              // 同步 disabled 狀態的 observer
  var KEYNAV = null;                                 // 目前這一頁的鍵盤操作（← → 換題、Enter 顯示下一步）
  var STEP_REVEAL = null;                            // 由 solutionCard 登記的「顯示下一步」
  var TPLS = (INDEX && INDEX.promptTemplates) || null;
  var PM_OPTS = ["simpler", "examples", "examTips", "visual", "practice"];

  function llmOn() {
    return !!(TPLS && (INDEX.site || {}).llmPrompt !== false);
  }
  function tpl() {
    return TPLS ? TPLS[getLang() === "en" ? "en" : "zh"] : null;
  }
  /* 取值：字串直接用；{zh,en} 物件按語言取 */
  function biText(v, en) {
    if (!v) return "";
    if (typeof v === "object") {
      var s = en ? (v.en || v.zh) : (v.zh || v.en);
      return s || "";
    }
    return v;
  }

  /* 步驟標題本身已含「第 N 步／Step N」，不要再補一次編號 */
  function stepLabel(st, no, en) {
    var ttl = biText(st && st.title, en) || "";
    var hasNo = en ? /^Step\s*\d/i.test(ttl) : /^第\s*\d/.test(ttl);
    if (hasNo) return ttl;
    return (en ? "Step " : "第 ") + no + (en ? "：" : " 步：") + ttl;
  }

  function buildPrompt(o) {
    var t = tpl();
    if (!t) return "";
    var en = getLang() === "en";
    var h = t.headings || {};
    var L = [];
    L.push(t.role);
    L.push("");
    L.push(t.student);
    L.push("");
    // 出處與題號
    var src = [];
    if (META && META.title) src.push(biText(META.title, en));
    if (PART && PART.meta) src.push([PART.meta.paper, PART.meta.date].filter(Boolean).join(en ? ", " : "，"));
    L.push("## " + h.source);
    if (src.length) L.push("- " + src.join(en ? " · " : " · "));
    L.push("- " + h.question + (en ? ": " : "：") + o.q.code +
      (en ? " (" : "（") + biText(o.sec && o.sec.title, en) +
      (en ? ", " : "，") + o.q.marks + (en ? " marks)" : " 分）"));
    L.push("");
    // 題目
    L.push("## " + h.stemEn);
    L.push(biText(o.q.stem && o.q.stem.en, en));
    L.push("");
    L.push("## " + h.stemZh);
    L.push(biText(o.q.stem && o.q.stem.zh, en));
    L.push("");
    // 選項／小題
    var items = [];
    if (o.q.type === "mc") {
      ["A", "B", "C", "D"].forEach(function (k) {
        var v = (o.q.options || {})[k];
        if (v) items.push(k + ". " + biText(v, en));
      });
      items.push((en ? "Given answer: " : "標準答案：") + o.q.answer);
    } else {
      (o.q.parts || []).forEach(function (p) {
        var line = (p.label ? p.label + " " : "") + biText({ zh: p.zh, en: p.en }, en);
        if (p.marks) line += " (" + p.marks + (en ? " marks" : " 分") + ")";
        items.push(line);
      });
    }
    if (items.length) {
      L.push("## " + h.items);
      items.forEach(function (s) { L.push("- " + s); });
      L.push("");
    }
    // 聚焦範圍
    L.push("## " + h.focus);
    if (o.step) {
      L.push(t.focusStep.replace("{n}", String(o.index + 1))
        .replace("{title}", stepLabel(o.step, o.index + 1, en)));
    } else {
      L.push(t.focusAll);
    }
    L.push("");
    // 學生目前的理解（整題＝全部步驟；步驟模式＝只有該步）
    L.push("## " + h.existing);
    var steps = o.step ? [o.step] : ((o.q.solution && o.q.solution.steps) || []);
    steps.forEach(function (st, i) {
      var no = o.step ? (o.index + 1) : (i + 1);
      L.push(stepLabel(st, no, en));
      if (st.math) L.push("$$" + st.math + "$$");
      var body = biText({ zh: st.zh, en: st.en }, en) || biText(st.title, en);
      if (body) L.push(body);
      L.push("");
    });
    // 疑惑點
    L.push("## " + h.doubt);
    var dt = (o.doubt || "").trim();
    L.push(dt || (en
      ? "(Not filled in — please guess the two mistakes I am most likely to make here and explain them.)"
      : "（未填寫 —— 請你估計我喺呢一步最常犯嘅兩個錯誤，並解釋清楚。）"));
    L.push("");
    // 要求（含勾選項）
    L.push("## " + h.requirements);
    (t.requirements || []).forEach(function (s) { L.push("- " + s); });
    (o.opts || []).forEach(function (k) { if (t.options && t.options[k]) L.push("- " + t.options[k]); });
    L.push("");
    // 輸出格式
    L.push("## " + h.format);
    (t.format || []).forEach(function (s) { L.push(s); });
    return L.join("\n");
  }

  function copyText(s) {
    function ok() { toast(UI.pmCopied); }
    function legacy() {
      try {
        var ta = el("textarea");
        ta.value = s;
        ta.style.position = "fixed";
        ta.style.top = "-1000px";
        document.body.appendChild(ta);
        ta.select();
        var done = document.execCommand ? document.execCommand("copy") : false;
        document.body.removeChild(ta);
        if (done) ok(); else toast(UI.pmCopyFail);
      } catch (e) {
        toast(UI.pmCopyFail);
      }
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(s).then(ok, legacy);
        return;
      }
    } catch (e) { /* 退回手動複製 */ }
    legacy();
  }

  function openPrompt(o) {
    var t = tpl();
    var wrap = el("div", "prompt-modal");
    var box = el("div", "pm-box");
    var chosen = {};
    var doubt, ta;

    var head = el("div", "pm-head");
    var ht = el("h3");
    ht.appendChild(pairSpan(UI.pmTitle));
    head.appendChild(ht);
    var x = el("button", "pm-x", "×");
    x.setAttribute("aria-label", "close");
    x.onclick = close;
    head.appendChild(x);
    box.appendChild(head);

    var hint = el("div", "pm-hint");
    hint.appendChild(pairSpan(UI.pmHint));
    box.appendChild(hint);

    var optsBox = el("div", "pm-opts");
    PM_OPTS.forEach(function (k) {
      var lab = el("label", "pm-opt");
      var cb = document.createElement("input");
      cb.type = "checkbox";
      cb.setAttribute("data-opt", k);
      cb.onchange = function () { chosen[k] = cb.checked; refresh(); };
      var sp = el("span");
      sp.appendChild(pairSpan({ zh: (t.optionLabels || {})[k] || k, en: (t.optionLabels || {})[k] || k }));
      lab.appendChild(cb);
      lab.appendChild(sp);
      optsBox.appendChild(lab);
    });
    box.appendChild(optsBox);

    doubt = el("textarea", "pm-doubt");
    doubt.rows = 2;
    doubt.placeholder = t.doubtPlaceholder || "";
    doubt.oninput = refresh;
    box.appendChild(doubt);

    ta = el("textarea", "pm-preview");
    ta.rows = 12;
    ta.setAttribute("data-pm-preview", "1");
    box.appendChild(ta);

    var acts = el("div", "pm-actions");
    var bc = el("button", "btn btn-primary");
    bc.setAttribute("data-pm-copy", "1");
    bc.appendChild(pairSpan(UI.pmCopy));
    bc.onclick = function () { copyText(ta.value); };
    var bx = el("button", "btn btn-ghost");
    bx.appendChild(pairSpan(UI.pmClose));
    bx.onclick = close;
    acts.appendChild(bc);
    acts.appendChild(bx);
    box.appendChild(acts);

    wrap.appendChild(box);
    document.body.appendChild(wrap);
    wrap.onclick = function (e) { if (e.target === wrap) close(); };

    function refresh() {
      o.opts = Object.keys(chosen).filter(function (k) { return chosen[k]; });
      o.doubt = doubt.value;
      ta.value = buildPrompt(o);
    }
    function close() {
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
    }
    refresh();
    return wrap;
  }

  /* ── 啟動 ───────────────────────────────────────────────────────────── */
  var started = false;
  function start() {
    if (started) return;
    started = true;
    applyLang();
    if (PAGE === "index") renderIndex();
    else if (PAGE === "quiz") renderQuiz();
    else if (PAGE === "chapter") renderChapter();
    else if (PAGE === "notes") renderNotes();

    if (!window.katex) {
      var tries = 0;
      var timer = setInterval(function () {
        tries++;
        if (rerenderAll() || tries > 80) clearInterval(timer);
      }, 125);
    } else {
      rerenderAll();
    }

    /* 字體載入／替换後行寬會變，重新收一次算式 */
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { fitFormulas(document); });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();

  window.__S5A_START = start;
})();
