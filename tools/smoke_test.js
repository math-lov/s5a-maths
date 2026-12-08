/* 5A 數學溫習站 · 學生流程 smoke test（jsdom + 真 KaTeX）
 *
 * 用法：
 *   npm test
 * 若 jsdom／katex 不在本機 node_modules，先設 NODE_PATH 指向已有安裝的地方：
 *   $env:NODE_PATH="C:\Code Buddy\DSEPass\node_modules"; npm test
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

function need(name) {
  try {
    return require(name);
  } catch (e) {
    const extra = (process.env.NODE_PATH || "").split(path.delimiter).filter(Boolean);
    for (const dir of extra) {
      const p = path.join(dir, name);
      if (fs.existsSync(p)) return require(p);
    }
    throw e;
  }
}
const { JSDOM } = need("jsdom");

const root = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

const katexJs = read("vendor/katex/katex.min.js");
const autoRenderJs = read("vendor/katex/auto-render.min.js");
const appJs = read("assets/app.js");
const demosJs = read("assets/demos.js");
const circleJs = read("assets/circle.js");
const inequalitiesJs = read("assets/inequalities.js");
const partsJs = read("assets/parts.js");
const indexJs = read("data/index.js");
const figuresJs = read("data/figures.js");
const dataFiles = fs.readdirSync(path.join(root, "data"))
  .filter((f) => /^[a-z0-9-]+\.js$/.test(f) && f !== "index.js" && f !== "figures.js");

const PROG_KEY = "s5a-progress:v1";
const SOL_KEY = "s5a-sol:v2";
const LEGACY_SOL_KEY = "s5a-sol";
let fails = 0;
const ok = (cond, label) => {
  console.log((cond ? "  PASS  " : "  FAIL  ") + label);
  if (!cond) fails++;
};

function boot(page, search, storage, solPreference, legacySolPreference) {
  const html = read(page);
  const dom = new JSDOM(html, {
    url: "https://example.test/" + page + (search || ""),
    pretendToBeVisual: true,
    runScripts: "outside-only",
  });
  const ctx = dom.getInternalVMContext();
  ctx.window.confirm = () => true;
  // 假的剪貼簿（jsdom 沒有 clipboard API）
  try {
    Object.defineProperty(ctx.window.navigator, "clipboard", {
      configurable: true,
      value: { writeText: (t) => { ctx.__clip = t; return Promise.resolve(); } },
    });
  } catch (e) { /* ignore */ }
  const scrolls = [];
  ctx.window.scrollTo = (x, y) => { scrolls.push(y); };
  if (storage) ctx.window.localStorage.setItem(PROG_KEY, storage);
  if (solPreference != null) ctx.window.localStorage.setItem(SOL_KEY, solPreference);
  if (legacySolPreference != null) ctx.window.localStorage.setItem(LEGACY_SOL_KEY, legacySolPreference);
  vm.runInContext(katexJs, ctx, { filename: "katex.min.js" });
  vm.runInContext(autoRenderJs, ctx, { filename: "auto-render.min.js" });
  vm.runInContext(indexJs, ctx, { filename: "index.js" });
  vm.runInContext(figuresJs, ctx, { filename: "figures.js" });
  /* 只載入這一頁真正用到的那一份題庫（每頁只開一個課題）：
     全部載入會令每個 jsdom context 都揹住十幾萬字，幾百個 context 就爆記憶體。 */
  const needId = /[?&]c=([a-z0-9-]+)/.exec(search || "");
  // Home/chapter pages use metadata only, matching the production page loaders.
  const defaultId = page === "quiz.html" ? ctx.window.S5A_INDEX.parts[0].id : null;
  const wantFile = needId ? needId[1] + ".js" : (defaultId ? defaultId + ".js" : null);
  /* 心得頁：production 由 app.js 動態載入 data/notes-<id>.js；測試要先放入 context */
  const notesId = page === "notes.html" ? (/[?&]ch=([a-z0-9-]+)/.exec(search || "") || [])[1] : null;
  const notesFile = notesId ? "notes-" + notesId + ".js" : null;
  dataFiles
    .filter((f) => f === wantFile || f === notesFile)
    .forEach((f) => vm.runInContext(read("data/" + f), ctx, { filename: f }));
  vm.runInContext(circleJs, ctx, { filename: "circle.js" });
  vm.runInContext(partsJs, ctx, { filename: "parts.js" });    // 圓的各部分（八個名詞）
  vm.runInContext(demosJs, ctx, { filename: "demos.js" });   // 互動示範（教學卡用）
  vm.runInContext(inequalitiesJs, ctx, { filename: "inequalities.js" });
  vm.runInContext(appJs, ctx, { filename: "app.js" });
  if (typeof ctx.window.__S5A_START === "function") ctx.window.__S5A_START();
  const doc = dom.window.document;
  return {
    dom, ctx, doc, scrolls,
    $: (s) => doc.querySelector(s),
    $$: (s) => Array.prototype.slice.call(doc.querySelectorAll(s)),
    store: () => JSON.parse(ctx.window.localStorage.getItem(PROG_KEY) || "{}"),
    lang: () => doc.body.getAttribute("data-lang"),
  };
}

const INDEX = JSON.parse(
  indexJs.slice(indexJs.indexOf("{"), indexJs.lastIndexOf("}") + 1)
);

/* ── 1. 首頁 ───────────────────────────────────────────────────────────── */
console.log("\n== 首頁 ==");
const home = boot("index.html", "");
const CW_META = (INDEX.site && INDEX.site.classwork) || {};
const CW_CHAPTERS = CW_META.chapters || [];
const QUIZ_PARTS = INDEX.parts.filter((p) => p.group !== "classwork");
ok(home.$$("#parts .part-btn").length === QUIZ_PARTS.length,
  "首頁「測驗檢討」只列 " + QUIZ_PARTS.length + " 份測驗（實際 " + home.$$("#parts .part-btn").length + "）");
ok(home.$$("#classwork .part-btn").length === CW_CHAPTERS.length,
  "首頁「課本練習」只列 " + CW_CHAPTERS.length + " 個章（實際 " + home.$$("#classwork .part-btn").length + "）");
ok(/第 \d+ 章/.test((home.$("#classwork .part-btn .t-name") || {}).textContent || ""),
  "課本練習的按鈕顯示章名（第 N 章）");
ok(home.$("#site-stats") === null, "首頁不再顯示全站統計（共 N 份測驗… 已刪除）");
ok(!!home.$(".hero h1 .l-zh") && /5A 數學溫習站/.test(home.$(".hero h1 .l-zh").textContent) &&
  /5A Maths Revision/.test(home.$(".hero h1 .l-en").textContent), "主標題：中文「5A 數學溫習站」／英文「5A Maths Revision」");
ok(/先試後明白/.test(home.$(".safety-note").textContent), "安全卡載明「先試後明白」讀法");
ok(!!home.$(".part-btn .ring"), "每份測驗都有進度環");
const qMeta = (home.$(".part-btn .t-meta") || {}).textContent || "";
ok(/11 題/.test(qMeta) && /38 分/.test(qMeta), "顯示題數與分數");
ok(home.$$(".part-btn .mchips .mchip").length >= 2 &&
  /11 題/.test(home.$(".part-btn .mchips .mchip").textContent || ""),
  "題數／分數合併成細 chip，掌握度獨立顯示（實際 " + home.$$(".part-btn .mchip").length + " 粒）");
ok(!!home.$(".part-btn .card-cta") && /開始/.test(home.$(".part-btn .card-cta").textContent || ""),
  "每張課題卡有開始 CTA");
ok(!!home.$(".safety-note") && /沒有分數/.test(home.$(".safety-note").textContent), "有心理安全卡");
const homeSafetyMore = home.$(".safety-note details");
ok(!!homeSafetyMore && homeSafetyMore.open === false &&
  /為甚麼要自己先做一次/.test((homeSafetyMore.querySelector("summary") || {}).textContent || ""),
  "安全卡的完整說明收在預設收起的 details");
const homeStart = boot("index.html", "");
const startPanel = homeStart.$("#start-panel");
ok(!!startPanel && /第 10 章/.test(startPanel.textContent) && /A1/.test(startPanel.textContent) &&
  !!startPanel.querySelector(".btn-primary"),
  "首頁有「接下來」入口，指出第一份卷與第一題");
startPanel.querySelector(".btn-primary").click();
ok(homeStart.ctx.window.__S5A_LAST_NAV === "quiz.html?c=ch10-test&p=1",
  "首頁開始按鈕直接跳到第一題");
const homeContinue = boot("index.html", "", JSON.stringify({ done: { "ch10-A1": true } }));
const continuePanel = homeContinue.$("#start-panel");
ok(/A2/.test(continuePanel.textContent) && /繼續這一題/.test(continuePanel.textContent),
  "有進度時「接下來」跳到下一個未掌握題，並顯示繼續");
ok(home.$$(".langbar button").length === 3, "語言切換有 3 個選項（中／EN／中英）");
ok(home.lang() === "both", "預設語言是「中英」（雙語並列）");
home.$$(".langbar button")[1].click();
ok(home.lang() === "en", "按 EN 後 body[data-lang] 變成 en");
ok(home.ctx.window.localStorage.getItem("s5a-lang") === "en", "語言選擇寫入 localStorage");
ok(!!home.$("#reset"), "有清除進度按鈕");
ok(!!home.$("#coming-soon").textContent.trim(), "有「之後會加」說明");

/* ── 2. 測驗頁：總覽 ─────────────────────────────────────────────────── */
console.log("\n== 測驗頁（總覽）==");
const total = INDEX.parts[0].stats.questions;   // 11 題
const ov = boot("quiz.html", "?c=ch10-test&p=0");
ok(ov.doc.body.getAttribute("data-sol") === "hide", "首次進入測驗時題解預設收起");
ok(/顯示題解/.test(ov.$("#sol-toggle").textContent), "預設收起時按鈕提示可顯示題解");
ok(/第 10 章/.test((ov.$("#quiz-name") || {}).textContent || ""), "顯示測驗名稱");
ok(ov.$$("#pagenav .pg").length === total + 1,
  "分頁列 = 總覽 + " + total + " 題（實際 " + ov.$$("#pagenav .pg").length + "）");
ok(ov.$$("#pagenav .pg-sec").length === 2, "分頁列有甲部／乙部兩個分隔");
ok(/甲部/.test(ov.$("#pagenav .pg-sec").textContent), "第一個分隔寫「甲部」");
const ovCurrent = ov.$("#pagenav .pg.current");
ok(!!ovCurrent && ovCurrent.getAttribute("aria-current") === "page",
  "分頁列當前頁有 aria-current=page");
const ovJump = ov.$(".pagenav-jump select");
ok(!!ovJump && ovJump.options.length === total + 1 && ovJump.value === "0",
  "手機題號 select 有總覽＋全部題目，預設選中總覽");
const ovJumpNav = boot("quiz.html", "?c=ch10-test&p=0");
const ovJumpSel = ovJumpNav.$(".pagenav-jump select");
ovJumpSel.value = "1";
ovJumpSel.dispatchEvent(new ovJumpNav.ctx.window.Event("change", { bubbles: true }));
ok(ovJumpNav.ctx.window.__S5A_LAST_NAV === "quiz.html?c=ch10-test&p=1",
  "手機題號 select 可以直接跳到指定題目");
ok(!ov.$(".sticky-action"), "總覽頁沒有固定作答列");
ok(ov.$$("#quiz-body .btn").length >= total, "總覽有跳去各題的按鈕");
ok(!!ov.$("#sol-toggle"), "有收起題解的按鈕");
ok(!!ov.$(".mark-legend") && /method mark/.test(ov.$(".mark-legend").textContent),
  "總覽有評分代號圖例（(1M)/(1A)）");

/* ── 3. 測驗頁：MC 第 1 題 ───────────────────────────────────────────── */
console.log("\n== 測驗頁（A1 多項選擇題）==");
const q1 = boot("quiz.html", "?c=ch10-test&p=1");
ok(q1.doc.body.getAttribute("data-sol") === "hide", "新瀏覽器首次進入 A1 時題解收起");
q1.$("#sol-toggle").click();
ok(q1.doc.body.getAttribute("data-sol") === "show", "按「顯示題解」後題解出現");
ok(q1.ctx.window.localStorage.getItem(SOL_KEY) === "show", "顯示題解的選擇寫入 localStorage");
const q1Reload = boot("quiz.html", "?c=ch10-test&p=1", null,
  q1.ctx.window.localStorage.getItem(SOL_KEY));
ok(q1Reload.doc.body.getAttribute("data-sol") === "show", "重新載入後保留明確選擇的顯示狀態");
const card1 = q1.$('.q-card[data-qid="ch10-A1"]');
ok(!!card1, "渲染出 A1 題目卡");
ok(/A1/.test((q1.$(".q-code") || {}).textContent || ""), "題號顯示 A1");
ok(/2 marks/.test((q1.$(".q-marks") || {}).textContent || ""), "顯示分數 2 marks");
ok(q1.$$(".opt").length === 4, "有 4 個選項");
ok(q1.$$(".opt .katex").length >= 4, "選項經 KaTeX 渲染");
ok(!!q1.$(".fig svg"), "題目圖（數線）已插入");
ok(!!q1.$(".kw .k"), "有「題目字眼」提示");
const stem1 = q1.$(".q-stem");
ok(!!stem1 && !/\$/.test(stem1.textContent) && stem1.textContent.length > 10,
  "題幹文字已渲染（沒有殘留 $）");
ok(!!q1.$(".q-stem .l-zh") && !!q1.$(".q-stem .l-en") &&
   /下圖表示/.test(q1.$(".q-stem .l-zh").textContent) &&
   /graphical representation/.test(q1.$(".q-stem .l-en").textContent),
  "題幹有中英兩份（可一鍵切換）");
ok(!!q1.$(".q-marks .l-zh") && /2 分/.test(q1.$(".q-marks .l-zh").textContent),
  "分數 chip 有中文版");
ok(!!q1.$(".sol-card"), "題解卡與題目同時出現（一併展示）");
ok(/答案/.test((q1.$(".answer-box .ah") || {}).textContent || ""), "有答案欄");
ok(/^B\.$/.test((q1.$(".answer-box .a-row span") || {}).textContent || ""),
  "答案欄顯示 B");
ok(q1.$$(".sol-card .steps .step").length === 3, "A1 有 3 個解題步驟");
ok(q1.$$(".sol-card .trap").length === 3, "A1 列出 3 個陷阱解說");
ok(!!q1.$(".sol-card .tip"), "A1 有「帶得走的技巧」");
ok(q1.$$(".step .why .l-zh").length === 3 && q1.$$(".step .why .l-en").length === 3,
  "每個步驟都有中、英兩份解釋（可切換）");
ok(!!q1.$(".step .marking") === false, "選擇題不顯示步驟分（只長題才有）");

/* 作答：KA 式「選取 → 提交答案 → 回饋」 */
const q1b = boot("quiz.html", "?c=ch10-test&p=1");
ok(q1b.$("[data-check]").disabled === true, "未選取時「提交答案」不可按");
q1b.$$(".opt").find((b) => b.dataset.opt === "C").click();
ok(q1b.$$(".opt.picked").length === 1, "選取後該選項標成 picked");
ok(q1b.$("[data-check]").disabled === false, "選取後「提交答案」可按");
q1b.$("[data-check]").click();
ok(q1b.$$(".opt.wrong").length === 1, "第一次答錯：該選項標成 wrong");
ok(!q1b.$("[data-feedback=ok]"), "第一次答錯不立即揭示答案（先叫學生再試）");
ok(!!q1b.$("[data-feedback=bad]"), "第一次答錯有回饋橫幅");
ok(q1b.store().picked["ch10-A1"] === "C", "作答記錄寫入 localStorage");
ok(!q1b.store().done["ch10-A1"], "答錯不會標記為已掌握");
// 第二次答錯 → 揭示正確答案
q1b.$$(".opt").find((b) => b.dataset.opt === "A").click();
q1b.$("[data-check]").click();
ok(q1b.$$(".opt.correct").length === 1, "第二次答錯後揭示正確答案");

const q1c = boot("quiz.html", "?c=ch10-test&p=1");
q1c.$$(".opt").find((b) => b.dataset.opt === "B").click();
q1c.$("[data-check]").click();
ok(q1c.store().done["ch10-A1"] === true, "答對會標記為已掌握");
ok(!!q1c.$("[data-feedback=ok]"), "答對有綠色正確橫幅");
ok(q1c.$$("#pagenav .pg")[1].classList.contains("done"), "分頁列的 A1 打勾");
ok(!q1c.$(".answer-box").classList.contains("on"),
  "答對後答案欄不會自動揭曉（要自己按「顯示答案」）");
ok(/已掌握 1 \/ 11 題/.test((q1c.$("#quiz-progress") || {}).textContent || ""),
  "進度文字正常（不再是 [object Object]）");

/* 手機固定作答列：直接鏡像題目本身的提交按鈕 */
const sticky = boot("quiz.html", "?c=ch10-test&p=1");
const stickySubmit = sticky.$(".sticky-action [data-sticky-submit]");
ok(!!stickySubmit && stickySubmit.disabled === true,
  "手機固定列有提交按鈕，未選答案時停用");
sticky.$$(".opt").find((b) => b.dataset.opt === "B").click();
ok(stickySubmit.disabled === false, "選答案後固定列提交按鈕同步可按");
stickySubmit.click();
ok(!!sticky.$("[data-feedback=ok]"), "按固定列提交會走原本的答案核對流程");
const stickyNav = boot("quiz.html", "?c=ch10-test&p=1");
stickyNav.$(".sticky-action .btn-ghost").click();
ok(stickyNav.ctx.window.__S5A_LAST_NAV === "quiz.html?c=ch10-test&p=2",
  "手機固定列可以直接去下一題");
ok(!!stickyNav.$("body.has-sticky"), "手機固定列會為頁尾預留空間");

/* 中英並列：語言中立的符號（箭頭／✓）唔可以寫入 {zh, en} 字串，否則會出兩次 */
const countOf = (s, ch) => (s.match(new RegExp(ch, "g")) || []).length;
const footFresh = (boot("quiz.html", "?c=ch10-test&p=1").$(".foot-nav") || {}).textContent || "";
ok(countOf(footFresh, "←") === 2,
  "底欄「←」只出現 2 次（上一題、主目錄），並列模式不會重複（實際 " + countOf(footFresh, "←") + "）");
ok(countOf(footFresh, "→") === 1, "底欄「→」只出現 1 次（下一題）");
ok(countOf(footFresh, "✓") === 0, "未標記時底欄不會出現 ✓");
const donePage = boot("quiz.html", "?c=ch10-test&p=1",
  JSON.stringify({ done: { "ch10-A1": true }, picked: { "ch10-A1": "B" }, hints: {} }));
const doneFoot = (donePage.$(".foot-nav") || {}).textContent || "";
ok(countOf(doneFoot, "✓") === 1,
  "已掌握的題目：底欄「✓」只出現 1 次，不會中英各出一次（實際 " + countOf(doneFoot, "✓") + "）");
ok(!!donePage.$('.foot-nav .btn .arw[aria-hidden="true"]'),
  "符號寫成 .arw 且標為 aria-hidden（裝飾，唔會被螢幕閱讀器讀出）");
ok(!/\{ zh: "[^"]*[←→✓✗]/.test(appJs),
  "UI 字串不含箭頭／✓／✗（一律用 setPairArrow 放在雙語之外）");


/* 逐步提示（KA hint 模式） */
const qh = boot("quiz.html", "?c=ch10-test&p=1");
ok(qh.doc.body.getAttribute("data-sol") === "hide", "新瀏覽器進入題目時已自動收起題解");
ok(qh.$$(".sol-card .steps .step").length === 0, "收起題解後先不顯示步驟");
ok(!!qh.$("[data-hint]"), "有「顯示提示」按鈕");
ok(!!qh.$(".sol-gate .sol-hint"), "提示說明與提示按鈕在同一個 sol-gate 內");
qh.$("[data-hint]").click();
ok(qh.$$(".sol-card .steps .step").length === 1, "按一次提示 → 顯示第 1 步");
qh.$("[data-hint]").click();
ok(qh.$$(".sol-card .steps .step").length === 2, "再按一次 → 顯示第 2 步");
ok(!!qh.$(".sol-card .sol-extra"),
  "陷阱與技巧放在 .sol-extra（收起題解時由 CSS 隱藏，揭曉完才出現）");
ok(!!qh.$(".answer-box.sol-answer") && !qh.$(".answer-box").classList.contains("on"),
  "收起題解且未作答時，答案欄未揭曉（收起題解不再顯示答案）");

/* 評分代號貼在算式右手邊（跟算式同一行）＋提示集中在單一面板 */
const kn = boot("quiz.html", "?c=ch17-2&p=1");
ok(!!kn.$(".sol-gate [data-hint]") && kn.$$(".step-next").length === 0,
  "提示收在單一 sol-gate，沒有重複的虛線佔位卡");
ok(/已顯示 0 \/ \d+ 步/.test((kn.$(".sol-gate-status") || {}).textContent || ""),
  "面板顯示目前已揭曉步數");
kn.$("[data-hint]").click();
ok(kn.$$(".sol-card .steps .step").length === 1, "按提示 → 顯示第 1 步");
ok(/已顯示 1 \/ \d+ 步/.test((kn.$(".sol-gate-status") || {}).textContent || ""),
  "面板步數同步更新");
const knEv = new (kn.ctx.window.KeyboardEvent)("keydown", { key: "Enter", bubbles: true, cancelable: true });
kn.doc.body.dispatchEvent(knEv);
ok(kn.$$(".sol-card .steps .step").length === 2, "按 Enter → 顯示下一步");
ok(knEv.defaultPrevented, "Enter 有 preventDefault（唔會順便捲頁）");
const knInput = boot("quiz.html", "?c=ch17-2&p=5", null, "show");
const knEv2 = new (knInput.ctx.window.KeyboardEvent)("keydown", { key: "Enter", bubbles: true, cancelable: true });
knInput.doc.body.dispatchEvent(knEv2);
ok(!knEv2.defaultPrevented, "題解已全部顯示時，Enter 唔會攔截（交回瀏覽器）");

const fr = boot("quiz.html", "?c=ch17-2&p=1", null, "show");
ok(fr.$$(".formula-row").length === 4, "CE1 四個步驟的算式都排成 .formula-row（實際 " +
  fr.$$(".formula-row").length + "）");
ok(fr.$$(".formula-row .marking").length === fr.$$(".sol-card .step .marking").length,
  "每個評分代號都貼在算式右手邊（沒有一個留在文字下面）");
ok(fr.$$(".sol-card .step").every((s) => !s.querySelector(".formula") || !!s.querySelector(".formula-row")),
  "有算式的步驟都用 .formula-row 包住，代號與算式同一行");
ok(fr.$$(".step-next").length === 0 && !fr.$(".sol-gate"),
  "題解全部顯示時沒有提示面板或佔位卡");

/* 鍵盤 ← → 換頁：總覽頁一樣有效，第一頁按 ← 唔攔截，輸入格內唔搶按鍵 */
const kaFirst = boot("quiz.html", "?c=ch17-2&p=0");
const kLeft = new (kaFirst.ctx.window.KeyboardEvent)("keydown", { key: "ArrowLeft", bubbles: true, cancelable: true });
kaFirst.doc.body.dispatchEvent(kLeft);
ok(!kLeft.defaultPrevented, "第一頁（總覽）按 ← 唔會攔截");
const ka = boot("quiz.html", "?c=ch17-2&p=0");
const kRight = new (ka.ctx.window.KeyboardEvent)("keydown", { key: "ArrowRight", bubbles: true, cancelable: true });
ka.doc.body.dispatchEvent(kRight);
ok(kRight.defaultPrevented, "總覽頁按 → 會去下一頁（有 preventDefault）");
const kaIn = boot("quiz.html", "?c=ch17-2&p=1");
const inEl = kaIn.$("input[type=text], input:not([type])");
const kType = new (kaIn.ctx.window.KeyboardEvent)("keydown", { key: "ArrowRight", bubbles: true, cancelable: true });
if (inEl) inEl.dispatchEvent(kType);
ok(!!inEl && !kType.defaultPrevented, "在輸入格按 → 唔會攔截（要留給移游標）");
const cssText = read("assets/style.css");
ok(!/\.sol-card \.sol-body\s*\{\s*display:\s*none/.test(cssText),
  "style.css 不再收起 .sol-body（否則按「顯示提示」無反應）");
ok(/\[data-sol="hide"\] \.sol-card \.sol-answer\b/.test(cssText),
  "style.css 有「收起題解時一併收起答案欄」的規則");

/* ── 收起題解：把真的 style.css 注入 jsdom，驗證 computed style ──────────
   （上一版只做 DOM class 檢查，CSS 出錯照樣「測試通過」→ 要用真 CSS 驗） */
console.log("\n== 收起題解（真 CSS 驗證）==");
function bootCss(page, search, storage) {
  const d = boot(page, search, storage);
  const st = d.doc.createElement("style");
  st.textContent = cssText;
  d.doc.head.appendChild(st);
  return d;
}
const cssDisp = (d, sel) => {
  const n = d.$(sel);
  return n ? d.ctx.window.getComputedStyle(n).display : "MISSING";
};

const sc = bootCss("quiz.html", "?c=ch10-test&p=1");
ok(cssDisp(sc, ".answer-box.sol-answer") === "none", "首次進入時答案欄預設隱藏");
sc.$("#sol-toggle").click();
ok(cssDisp(sc, ".answer-box.sol-answer") !== "none", "按「顯示題解」後答案欄可見");
sc.$("#sol-toggle").click();
ok(cssDisp(sc, ".answer-box.sol-answer") === "none", "收起題解 → 答案欄隱藏（不再露答案）");
ok(cssDisp(sc, ".sol-card .sol-body") !== "none", "收起題解 → .sol-body 仍可見（提示出得來）");
ok(cssDisp(sc, ".sol-card .sol-extra") === "none", "收起題解 → 陷阱／技巧隱藏");
ok(!!sc.$("[data-peek]"), "收起題解時有「顯示答案」按鈕");
sc.$("[data-peek]").click();
ok(cssDisp(sc, ".answer-box.sol-answer") !== "none", "按「顯示答案」→ 答案欄出現");
ok(sc.$$(".sol-card .steps .step").length === 0, "「顯示答案」只揭答案，不揭步驟");
sc.$("[data-hint]").click();
ok(cssDisp(sc, ".answer-box.sol-answer") !== "none", "按下提示後（重畫）答案欄仍保持揭曉");
sc.$("[data-peek]").click();
ok(cssDisp(sc, ".answer-box.sol-answer") === "none", "再按一次 → 答案欄收起");

const sc2 = bootCss("quiz.html", "?c=ch10-test&p=1",
  JSON.stringify({ done: { "ch10-A1": true }, picked: { "ch10-A1": "B" }, hints: {} }));
ok(cssDisp(sc2, ".answer-box.sol-answer") === "none",
  "曾答對過的題目：收起題解後答案欄仍然隱藏（上一版在此漏了答案）");

/* 版本戳：由 build.py 依內容寫入，內容一變就要變 */
ok(/window\.__V = "[0-9a-f]{8}"/.test(read("index.html")), "index.html 有 build 版本戳");
ok(/window\.__V = "[0-9a-f]{8}"/.test(read("quiz.html")), "quiz.html 有 build 版本戳");
ok(/window\.__V = "[0-9a-f]{8}"/.test(read("chapter.html")), "chapter.html 有 build 版本戳");
ok(/window\.__V = "[0-9a-f]{8}"/.test(read("notes.html")), "notes.html 有 build 版本戳");

/* ── 一鍵複製 LLM 提問 Prompt ────────────────────────────────────────── */
console.log("\n== LLM 提問 Prompt ==");
const idx = JSON.parse(indexJs.slice(indexJs.indexOf("{"), indexJs.lastIndexOf("}") + 1));
ok(!!(idx.promptTemplates && idx.promptTemplates.zh && idx.promptTemplates.en),
  "模板檔已內嵌（中英各一份）");
ok(idx.site.llmPrompt === true, "site.json 有 LLM prompt 開關");

const pm = boot("quiz.html", "?c=ch10-test&p=1", null, "show");
ok(!!pm.$("[data-pm-main]"), "每題有 1 個主按鈕（整題 prompt）");
ok(pm.$$("[data-pm-step]").length === 3, "每個步驟都有小按鈕（A1 有 3 步 → 3 個）");

const btnMain = pm.$("[data-pm-main]");
btnMain.click();
const modal = pm.$(".prompt-modal");
ok(!!modal, "按主按鈕會開面板");
ok(pm.$$(".pm-opt input").length === 5, "面板有 5 個可勾選項");
const preview1 = pm.$("[data-pm-preview]").value;
ok(/A1/.test(preview1), "prompt 帶有題號 A1");
ok(/繁體中文/.test(preview1), "prompt 指定繁體中文及香港用語");
ok(/由淺入深/.test(preview1), "prompt 有解釋風格要求（由淺入深）");
ok(/未填寫/.test(preview1), "疑惑位未填時有提示（請 AI 估計最常犯的錯）");
ok(/不要用我下面提供的解法照抄|換另一個角度/.test(preview1),
  "prompt 要求換角度講，避免重複現有解釋");
ok(/自我檢查題/.test(preview1), "prompt 指定輸出格式（含自我檢查題）");

// 勾選「更簡單說法」
const cb0 = pm.$('.pm-opt input[data-opt="simpler"]');
cb0.checked = true;
cb0.dispatchEvent(new pm.dom.window.Event("change"));
ok(/最簡單/.test(pm.$("[data-pm-preview]").value), "勾選後 prompt 加入「更簡單說法」要求");
// 填寫疑惑
const db = pm.$(".pm-doubt");
db.value = "點解兩邊除以負數要轉向？";
db.dispatchEvent(new pm.dom.window.Event("input"));
ok(/除以負數要轉向/.test(pm.$("[data-pm-preview]").value), "填寫的疑惑會放進 prompt");

// 複製
pm.$("[data-pm-copy]").click();
ok(pm.ctx.__clip && pm.ctx.__clip === pm.$("[data-pm-preview]").value,
  "按複製會把 prompt 寫入剪貼簿");

// 步驟按鈕：只聚焦該步驟
pm.$(".pm-x").click();
ok(!pm.$(".prompt-modal"), "關閉後面板移除");
const pm2 = boot("quiz.html", "?c=ch10-test&p=1", null, "show");
pm2.$$("[data-pm-step]")[1].click();
ok(/第 2 步/.test(pm2.$("[data-pm-preview]").value), "步驟按鈕的 prompt 聚焦該一步");

// 英文模式 → 英文 prompt
const pm3 = boot("quiz.html", "?c=ch10-test&p=1");
pm3.$$(".langbar button")[1].click();
pm3.$("[data-pm-main]").click();
const enPrompt = pm3.$("[data-pm-preview]").value;
ok(/HKDSE/.test(enPrompt) && /step by step|Step /.test(enPrompt), "EN 模式產生英文 prompt");
ok(!/由淺入深/.test(enPrompt), "英文 prompt 內不含中文要求");

// 語言與題解開關
q1c.$$(".langbar button")[0].click();
ok(q1c.lang() === "zh", "切回中文");
ok(q1c.doc.body.getAttribute("data-sol") === "hide", "首次載入的題目預設收起題解");
q1c.$("#sol-toggle").click();
ok(q1c.doc.body.getAttribute("data-sol") === "show", "按一次顯示題解：body[data-sol=show]");
ok(/收起題解/.test(q1c.$("#sol-toggle").textContent), "顯示時按鈕可收起題解");
q1c.$("#sol-toggle").click();
ok(q1c.doc.body.getAttribute("data-sol") === "hide", "再按一次收起題解：body[data-sol=hide]");
ok(!!q1c.$(".sol-hint"), "收起時題目卡有提示（做完才對答案）");
ok(!!q1c.$(".sol-card"), "題解卡仍在 DOM（由 CSS 收起，切回即見）");

/* ── 4. 測驗頁：長題目（B3）──────────────────────────────────────────── */
console.log("\n== 測驗頁（B3 長題目）==");
const b3 = boot("quiz.html", "?c=ch10-test&p=8", null, "show");
ok(!!b3.$('.q-card[data-qid="ch10-B3"]'), "渲染出 B3 題目卡");
ok(b3.$$(".q-parts li").length === 3, "B3 有 (a)(b)(c) 三小題");
ok(b3.$$(".q-parts .mk").length === 3, "每小題都顯示分數");
ok(b3.$$(".answer-box .a-row").length === 3, "答案欄有三個答案");
ok(b3.$$(".sol-card .steps .step").length === 12, "B3 有 12 個解題步驟（含方法二）");
ok(b3.$$(".step .part-chip").length >= 3, "步驟標明屬於哪一小題");
ok(b3.$$(".step .marking").length === 9, "步驟分標記齊全（9 個）");
ok(b3.$$(".sol-card .trap").length === 4, "B3 列出 4 個常見錯誤");
ok(b3.$$(".sol-card .trap .l-zh").length === 8 && b3.$$(".sol-card .trap .l-en").length === 8,
  "每個錯誤提示都有中英兩版（標籤＋內文）");
ok(/flip|negative|Forgetting/.test(b3.$$(".sol-card .trap .l-en")[0].textContent),
  "錯誤提示的英文標籤已渲染");
ok(!!b3.$(".sol-card .fig svg"), "答案圖（數線）已插入題解");
ok(b3.$$(".step .hl").length >= 2, "重點答案有高亮 chip");
ok(b3.$$(".step .flip-note").length >= 1 && /轉向/.test(b3.$(".flip-note").textContent),
  "變號步驟有雙語高亮標籤（注意：不等號必須轉向）");
ok(/EQN/.test(b3.$(".sol-card .tip").textContent), "B3 貼士含計數機 EQN 驗證技巧");

/* ── B4：頂點式 + 方法二（對稱軸公式）───────────────────────────────── */
console.log("\n== 測驗頁（B4 長題目）==");
const b4p = boot("quiz.html", "?c=ch10-test&p=9", null, "show");
ok(!!b4p.$('.q-card[data-qid="ch10-B4"]'), "渲染出 B4 題目卡");
ok(b4p.$$(".sol-card .steps .step").length === 9, "B4 有 9 個步驟（含方法二）");
ok(/a\s*=\s*1/.test(b4p.$$(".sol-card .steps .step")[0].textContent),
  "B4(a) 第 1 步講明 $x^2$ 係數 a = 1");
ok(b4p.$$(".sol-card .steps .step").some((s) => /對稱軸公式/.test(s.textContent)),
  "B4(a) 有「方法二 · 對稱軸公式反推」");

/* ── 5. 加分題：逐步出圖 ─────────────────────────────────────────────── */
console.log("\n== 測驗頁（加分題）==");
const bo = boot("quiz.html", "?c=ch10-test&p=11", null, "show");
ok(!!bo.$('.q-card[data-qid="ch10-bonus"]'), "渲染出加分題");
ok(/加分題/.test((bo.$(".q-bonus") || {}).textContent || ""), "有加分題標籤");
ok(bo.$$(".sol-card .fig svg").length === 3, "三個情況各有一幅圖（實際 " +
  bo.$$(".sol-card .fig svg").length + "）");
ok(bo.$$(".sol-card .steps .step").length === 8, "加分題有 8 個解題步驟");

/* ── 6. 全部題目都要有題解、圖、答案 ─────────────────────────────────── */
console.log("\n== 全卷體檢 ==");
const all = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((p) => boot("quiz.html", "?c=ch10-test&p=" + p, null, "show"));
ok(all.every((t) => t.$$(".sol-card").length === 1), "每題都有題解卡");
ok(all.every((t) => t.$$(".sol-card .steps .step").length >= 3), "每題至少 3 個步驟");
ok(all.every((t) => !/\$/.test(t.$(".q-stem").textContent)), "所有題幹都已渲染（無殘留 $）");
ok(all.every((t) => !!t.$(".q-stem .l-zh") && !!t.$(".q-stem .l-en")), "所有題幹都有中英兩版");
ok(all.every((t) => !!t.$(".sol-card .tip")), "每題都有「帶得走的技巧」");
ok(all.every((t) => t.$$(".sol-card .trap").length >= 3), "每題至少 3 個錯誤提示");
ok(all.every((t) => t.body === undefined || t.doc.body.getAttribute("data-lang")),
  "每頁都有語言設定");

const figs = JSON.parse(figuresJs.slice(figuresJs.indexOf("{"), figuresJs.lastIndexOf("}") + 1));
ok(Object.keys(figs).filter(id => !id.startsWith("ch10-")).length === 44 && Object.keys(figs).length === 50, "原有 44 幅圖保持完整，另加第 10 章六幅應用題圖（共 50 幅）");
ok(Object.keys(figs).filter((k) => k.indexOf("ch18-1-") === 0).length === 13,
  "其中 13 幅屬於第 18.1 節（文氏圖；實際 " +
  Object.keys(figs).filter((k) => k.indexOf("ch18-1-") === 0).length + "）");
ok(/<rect[^>]*stroke/.test(figs["ch18-1-l1-1"].svg) &&
  Object.keys(figs).filter((k) => /<circle/.test(figs[k].svg)).length >= 13,
  "文氏圖有長方形外框與圓（自動生成的 SVG）");
ok(Object.keys(figs).every((k) => /<svg [^>]*viewBox/.test(figs[k].svg)),
  "每幅圖都是合法的 SVG（有 viewBox）");
ok(Object.keys(figs).every((k) => (figs[k].caption || {}).zh && (figs[k].caption || {}).en),
  "每幅圖都有中英說明");

/* ── 6b. 課本練習：章 → 節，以及第 17.2 節 ───────────────────────────── */
console.log("\n== 課本練習（章 → 節）==");
const CH17 = CW_CHAPTERS.filter((c) => c.id === "ch17")[0] || {};
const chPage = boot("chapter.html", "?ch=ch17");
ok(!!chPage.$("#chapter-body"), "章節頁有內容區");
ok(/第 17 章/.test((chPage.$("#chapter-name") || {}).textContent || ""), "章節頁顯示章名（第 17 章）");
const chapterSummary = chPage.$("#chapter-body .chapter-summary");
const chapterMore = chPage.$("#chapter-body .chapter-more");
ok(!!chapterSummary && /第 17 章分三節/.test(chapterSummary.textContent) &&
  !!chapterMore && chapterMore.tagName === "DETAILS" && chapterMore.open === false &&
  /這一章怎樣溫習/.test((chapterMore.querySelector("summary") || {}).textContent || ""),
  "章節頁只顯示首句摘要，完整簡介收在預設收起的 details");
ok(chPage.$$("#chapter-body .part-btn").length === (CH17.sections || []).length,
  "章節頁列出 " + (CH17.sections || []).length + " 節（實際 " +
  chPage.$$("#chapter-body .part-btn").length + "）");
ok(!!chPage.$("#chapter-body .part-btn .card-cta"), "章節卡有開始／繼續 CTA");
const soonBtns = chPage.$$("#chapter-body .part-btn[disabled]");
const liveBtns = chPage.$$("#chapter-body .part-btn").filter((b) => !b.disabled);
ok(soonBtns.length === 0 && liveBtns.length === 4,
  "三節課本練習 ＋「17 測前溫習」全部上線（沒有「即將推出」；實際上線 " + liveBtns.length + " 項）");
ok(/17 測前溫習/.test(chPage.$("#chapter-body").textContent) &&
  /快測/.test(chPage.$("#chapter-body").textContent) &&
  /快測/.test((CH17.intro || {}).zh || "") &&
  /測前溫習/.test((CH17.intro || {}).zh || "") &&
  /quick check/.test((CH17.intro || {}).en || "") &&
  /Pre-test Revision/.test((CH17.intro || {}).en || ""),
  "第 17 章章節頁有「17 測前溫習」入口（卷頭含 5 題快測），章首簡介亦提到它");
const revBtn = liveBtns.filter((b) => /17 測前溫習/.test(b.textContent))[0];
revBtn.click();
ok(/c=ch17-test/.test(chPage.ctx.window.__S5A_LAST_NAV || ""),
  "按章節頁的「17 測前溫習」會去 quiz.html?c=ch17-test");
const secBtn = (n) => liveBtns.filter((b) => new RegExp("17\\." + n).test(b.textContent))[0];
secBtn(1).click();
ok(/c=ch17-1/.test(chPage.ctx.window.__S5A_LAST_NAV || ""),
  "按「17.1」會去 quiz.html?c=ch17-1");
secBtn(2).click();
ok(/c=ch17-2/.test(chPage.ctx.window.__S5A_LAST_NAV || ""),
  "按「17.2」會去 quiz.html?c=ch17-2");
secBtn(3).click();
ok(/c=ch17-3/.test(chPage.ctx.window.__S5A_LAST_NAV || ""),
  "按「17.3」會去 quiz.html?c=ch17-3");

/* ── 第 17.1 節（課本練習頁）：官方答案核對 ＋ 頁面渲染 ───────────────── */
console.log("\n== 第 17.1 節（課本練習頁）==");
const P171 = INDEX.parts.filter((p) => p.id === "ch17-1")[0] || {};
ok(P171.stats && P171.stats.questions === 37 && P171.stats.marks === 133,
  "第 17.1 節 37 題 · 133 分（實際 " +
  (P171.stats ? P171.stats.questions + " 題 · " + P171.stats.marks + " 分" : "缺 stats") + "）");
ok((P171.sections || []).length === 6 && (P171.qids || []).length === 37,
  "第 17.1 節分 6 段且 qids 數目正確");
const P171_JS = read("data/ch17-1.js");
const P171_DATA = JSON.parse(P171_JS.slice(P171_JS.indexOf("{"), P171_JS.lastIndexOf("}") + 1));
const q171 = (id) => P171_DATA.sections
  .reduce((a, s) => a.concat(s.questions || []), []).filter((q) => q.id === id)[0] || {};
ok(P171_DATA.sections.map((s) => s.id).join(",") === "CE,SC,L1,L2,SM,CT",
  "17.1 分段順序＝課堂例題／判斷／L1／L2／挑戰／跨課題");
ok((P171_DATA.cards || []).length === 4, "17.1 有 4 張教學卡");

/* 官方答案（source/SMS_sol_5B17_e.docx 逐題核對，見 data/raw/ch17-1-source.md） */
ok(q171("ch17-1-ce1").answers[1].math === "[36 + 54] - 15 = 90 - 15 = 75",
  "CE1(b) 官方答案 75（中括號寫明「先加後減」，附中間值）");
ok(q171("ch17-1-ce2").answers[1].math === "5 \\times 3 \\times 8 = 120",
  "CE2(b) 官方答案 120（每類各一支＝分步）");
ok(q171("ch17-1-ce3").answers[0].math === "10^4 = 10000" &&
  q171("ch17-1-ce3").answers[1].math === "10 \\times 9 \\times 8 \\times 7 = 5040",
  "CE3 官方答案 10000／5040");
ok(q171("ch17-1-ce4").answers[0].math === "(5 + 7) \\times 9 = 108",
  "CE4 官方答案 108（先分類再乘）");
const sc171 = q171("ch17-1-sc");
ok(sc171.answers.filter((a) => a.tf === false).map((a) => a.part).join(",") === "(b),(d)",
  "判斷題：只有 (b)、(d) 是錯（實際錯 " +
  sc171.answers.filter((a) => a.tf === false).length + " 項）");
ok(q171("ch17-1-l1-7").answers[0].math === "[20 + 25] - 15 = 45 - 15 = 30",
  "L1-7 官方答案 30（兩樣都會，同樣用中括號寫明次序）");
ok(q171("ch17-1-l1-13").answers[0].math === "4^5 = 1024", "L1-13 官方答案 4^5 = 1024（5 題 4 選項）");
ok(q171("ch17-1-l2-16").answers[0].math === "[40 + 30] - 60 = 70 - 60 = 10" &&
  /\\implies/.test(q171("ch17-1-l2-16").solution.steps[0].math),
  "L2-16(a) 反求重疊 = 10（用 \\implies 由方程推到答案）");
ok(q171("ch17-1-l2-24").answers[3].math === "13 \\times 13 \\times 2 = 338",
  "L2-24(d) 兩個次序都要計（338）");
ok(q171("ch17-1-l2-27").answers[1].math === "20000 - [150 \\times 50] = 20000 - 7500 = 12500",
  "L2-27(b) 反面計數 12500（要減的那一項用中括號括住）");
ok(q171("ch17-1-sm-31").answers[2].math.indexOf("108") >= 0 &&
  q171("ch17-1-sm-31").answers[1].math === "300 - [4 \\times 4 \\times 3 \\times 1] = 300 - 48 = 252",
  "SM-31(b)(c) 官方答案 252／108（先處理首位；352 的奇數項用中括號寫明）");
ok((q171("ch17-1-sm-31").solution.alt || []).length === 1,
  "SM-31 有官方 Alternative Solution（偶數分兩類）");
/* 複檢後新增的「另一個做法（參考）」：互斥區域核對 ＋ 對數求指數 */
const ALT_IDS = ["ch17-1-ce1", "ch17-1-l2-16", "ch17-1-l2-17",
  "ch17-1-ce3", "ch17-1-l1-13", "ch17-1-l2-22", "ch17-1-ct-32"];
ok(ALT_IDS.every((id) => {
  const a = (q171(id).solution.alt || [])[0];
  return a && a.name && a.name.zh && a.name.en && a.zh && a.en;
}), "七題新增另一個做法（參考）：" + ALT_IDS.join("、"));
ok(ALT_IDS.every((id) => {
  const a = q171(id).solution.alt[0];
  return !/保底/.test(a.name.zh + a.name.en + a.zh + a.en);
}), "另一個做法的名稱與內容冇「保底」字眼（改寫為「另一個做法：…」）");
ok(/次方鍵/.test(q171("ch17-1-ce3").solution.alt[0].zh) &&
  /10 \\times 9 \\times 8 \\times 7/.test(q171("ch17-1-ce3").solution.alt[0].zh),
  "CE3 另一個做法：計算機核對（次方鍵／逐個乘）");
ok(/\(1M\)/.test(q171("ch17-1-l1-13").solution.alt[0].zh) &&
  /4\^5/.test(q171("ch17-1-l1-13").solution.alt[0].zh),
  "L1-13 另一個做法：計算機核對 ＋ 提醒 (1M) 在寫出 4^5 那一步");
ok(/25 \\times 10\^4 = 250000/.test(q171("ch17-1-l2-22").solution.alt[0].zh),
  "L2-22 另一個做法：計算機核對 25 × 10^4 = 250000");
ok(/21 \+ 15 \+ 39 = 75/.test(q171("ch17-1-ce1").solution.alt[0].zh),
  "CE1 另一個做法：三個互斥區域 21 + 15 + 39 = 75（與 [36 + 54] − 15 對照）");
ok(/11 \+ 45 \+ 15 = 71/.test(q171("ch17-1-l2-17").solution.alt[0].zh),
  "L2-17 另一個做法：三區 11 + 45 + 15 = 71 → 150 − 71 = 79");
ok(/\\frac\{\\log 1024\}\{\\log 2\}/.test(q171("ch17-1-ct-32").solution.alt[0].zh),
  "CT-32 另一個做法：換底公式求指數 n");
const l217Alt = boot("quiz.html", "?c=ch17-1&p=22", null, "show");
ok(l217Alt.$$(".sol-card details").length >= 1 &&
  /互斥區域/.test(l217Alt.$(".sol-card details").textContent) &&
  l217Alt.$$(".katex-error").length === 0,
  "L2-17 的「另一個做法（參考）」在題解卡內渲染（預設摺疊、真 KaTeX 無錯）");
/* 計算機按鍵唔會取代方法性 tip（tip 講方法，計數機核對屬 alt） */
ok(/k\^n/.test(q171("ch17-1-l1-13").solution.tip.zh) &&
  !/計算機|\[\^\]/.test(q171("ch17-1-l1-13").solution.tip.zh),
  "L1-13 的 tip 仍然講「k 為底、n 為指數」的方法（不是按鍵）");
ok(/0 是偶數/.test(q171("ch17-1-l2-22").solution.tip.zh),
  "L2-22 的 tip 補上「0 是偶數」（奇偶各有 5 個）");
/* 規則 3：內容不可標籤學生 */
const LABEL_WORDS = ["保底", "補底", "落後", "後進", "基礎較弱", "差生"];
ok(!LABEL_WORDS.some((w) => read("data/src/ch17-1.json").includes(w)),
  "17.1 全部內容沒有標籤學生的字眼（" + LABEL_WORDS.join("／") + "）");
ok(q171("ch17-1-ct-32").answers[0].math === "n = 10", "CT-32 官方答案 n = 10");
ok(P171_DATA.sections.every((s) => s.questions.every((q) =>
  q.solution.steps.every((st) => (st.highlight || []).length === 1))),
  "17.1 每個步驟都有 highlight 重點框（資料層）");
ok(P171_DATA.sections.every((s) => s.questions.every((q) => (q.parts || []).length >= 1 &&
  q.parts.reduce((t, p) => t + p.marks, 0) === q.marks)),
  "17.1 每題都有 parts，而且分數加總＝題目分數（單一答案用 label \"\"）");
ok(P171_DATA.sections.every((s) => s.questions.every((q) => (q.solution.traps || []).length >= 1)),
  "17.1 每題都有常犯錯誤（traps）");
/* 三張教學卡各有互動示範（2026-09-30 老師拍板：全部都加） */
ok(P171_DATA.cards.map((c) => (c.demo || {}).type).join(",") === "menu,venn,code,venncalc",
  "17.1 三張卡各有示範：menu、venn、code（實際 " +
  P171_DATA.cards.map((c) => (c.demo || {}).type).join(",") + "）");
const C171d = bootCss("quiz.html", "?c=ch17-1&p=0");
ok(C171d.$$(".cc .demo").length === 4, "17.1 總覽渲染出 4 個示範");
const vis171 = (rootNode, sel) => {
  const n = rootNode.querySelector(sel);
  return n ? C171d.ctx.window.getComputedStyle(n).display : "MISSING";
};

/* ── menu 示範：分類用加、分步用乘 ─────────────────────────────────────── */
const demoM = C171d.$('.demo[data-demo="menu"]');
const mBtns = demoM.querySelectorAll(".demo-ctrl .btn");
const mOpts = () => demoM.querySelectorAll(".menu-opt");
ok(mOpts().length === 9, "午餐示範有 2 + 4 + 3 = 9 個選項（實際 " + mOpts().length + "）");
ok(Array.from(mOpts()).every((b) => b.disabled), "第 1 步未可以揀（先睇餐牌）");
ok(vis171(demoM, '.menu-prod [data-lvl="2"]') === "none" &&
  vis171(demoM, '.menu-prod [data-lvl="3"]') === "none", "第 1 步只顯示 2，未顯示 × 4／× 3");
mBtns[1].click();
ok(demoM.getAttribute("data-step") === "1" && !mOpts()[0].disabled, "第 2 步開始可以揀");
ok(vis171(demoM, '.menu-prod [data-lvl="2"]') !== "none" &&
  vis171(demoM, '.menu-prod [data-lvl="3"]') === "none" &&
  /2× 4 =8/.test(demoM.querySelector(".menu-prod").textContent.replace(/\s+/g, " ")),
  "第 2 步：亮起 2 × 4 = 8");
mOpts()[0].click();
mOpts()[2].click();
mOpts()[7].click();
ok(demoM.querySelectorAll(".menu-opt-on").length === 3, "一前菜、一主菜、一飲品各自亮起");
ok(/沙律/.test(demoM.querySelector(".demo-count").textContent), "計數行寫出已砌出的套餐（沙律…）");
mBtns[1].click();
ok(demoM.getAttribute("data-step") === "2" && vis171(demoM, '.menu-prod [data-lvl="3"]') !== "none",
  "第 3 步：亮起 × 3 = 24（一路乘落去）");
ok(/2 × 4 × 3 = 24/.test(demoM.querySelector(".demo-eq").textContent) &&
  vis171(demoM, ".eqrow-total") === "none", "算式區已有 2 × 4 × 3 = 24（對照未出現）");
mBtns[1].click();
ok(demoM.getAttribute("data-step") === "3" && vis171(demoM, ".eqrow-total") !== "none" &&
  /2 \+ 4 \+ 3 = 9/.test(demoM.querySelector(".demo-eq").textContent),
  "第 4 步：對照「只買一樣」2 + 4 + 3 = 9");

/* ── venn 示範：加完要減重複 ───────────────────────────────────────────── */
const demoV = C171d.$('.demo[data-demo="venn"]');
const vBtns = demoV.querySelectorAll(".demo-ctrl .btn");
const vNum = (cls) => demoV.querySelector("." + cls).textContent;
const vX = () => demoV.querySelector(".venn-x").textContent;
const vTotal = () => demoV.querySelector(".venn-total").textContent;
ok(demoV.getAttribute("data-step") === "0" && vX() === "0" && vTotal() === "45" &&
  vis171(demoV, ".demo-count") === "none", "第 1 步：未重疊 20 + 25 = 45（未顯示重疊控制）");
ok(vNum("venn-onlyA") === "20" && vNum("venn-onlyB") === "25",
  "表內「只排球」20、「只籃球」25");
vBtns[1].click();
ok(demoV.getAttribute("data-step") === "1" && vX() === "15" && vTotal() === "30" &&
  vNum("venn-both") === "15" && vNum("venn-onlyA") === "5" && vNum("venn-onlyB") === "10",
  "第 2 步：15 人兩樣都會 → 20 + 25 − 15 = 30（圈內 5／15／10）");
const vPlus = demoV.querySelector('[data-venn="1"]');
const vMinus = demoV.querySelector('[data-venn="-1"]');
vPlus.click();
ok(vX() === "16" && vTotal() === "29", "按＋：重疊多 1 人，總數少 1（29）");
vMinus.click();
vMinus.click();
ok(vX() === "14" && vTotal() === "31", "按−：重疊少，總數回升（31）");
for (let i = 0; i < 10; i++) vPlus.click();
ok(vX() === "20" && vPlus.disabled && vTotal() === "25",
  "重疊最多 20（排球 20 人全部都識籃球）→ 總數 25");
vBtns[1].click();
ok(demoV.getAttribute("data-step") === "2" && /−／＋/.test(demoV.querySelector(".demo-guide").textContent),
  "第 3 步：提醒可以自己改重疊人數");
/* 用 2×2 表（唔用相交圓）：三格相加一定等於總數，唔會出現「唔相交但有共同元素」 */
ok(!demoV.querySelector(".venn-svg") && !!demoV.querySelector(".venn-tbl"),
  "重疊示範用 2×2 表，唔再用兩個圓");
const vCell = (cls) => Number(demoV.querySelector("." + cls).textContent);
ok(vCell("venn-both") + vCell("venn-onlyA") + vCell("venn-onlyB") === vCell("venn-total"),
  "2×2 表三格相加 = 總數（5 + 15 + 10 = 30）");
ok(demoV.querySelector(".venn-neither").textContent === "？",
  "「兩樣都唔會」那格係 ？：未知道全隊人數就計唔到（反面計數的起點）");
vMinus.click();
ok(vCell("venn-both") + vCell("venn-onlyA") + vCell("venn-onlyB") === vCell("venn-total"),
  "改變 x 之後，三格相加仍然等於總數（x = 13）");
vBtns[1].click();
ok(demoV.getAttribute("data-step") === "3" &&
  /40 \+ 30/.test(demoV.querySelector(".demo-eq").textContent) &&
  /= 60 → x =/.test(demoV.querySelector(".demo-eq").textContent) &&
  demoV.querySelector(".eqrow-total .eq-total").textContent === "10" &&
  vis171(demoV, ".eqrow-total") !== "none",
  "第 4 步：反求 40 + 30 − x = 60 → x = 10");
ok(vCell("venn-sumA") === 40 && vCell("venn-sumB") === 30 && vCell("venn-both") === 10 &&
  demoV.querySelector(".venn-neither").textContent === "0" &&
  demoV.querySelector(".venn-neither").classList.contains("venn-zero"),
  "第 4 步：2×2 表換成另一題（40／30），「兩樣都唔會」那格減到 0");
ok(vis171(demoV, ".venn-case") !== "none", "第 4 步顯示另一題的說明");
ok(vCell("venn-both") + vCell("venn-onlyA") + vCell("venn-onlyB") === vCell("venn-total"),
  "第 4 步：三格相加 = 總數（10 + 30 + 20 = 60）");

/* ── code 示範：可重複／不可重複／首位限制 ─────────────────────────────── */
const demoK = C171d.$('.demo[data-demo="code"]');
const kBtns = demoK.querySelectorAll(".demo-ctrl .btn");
const kSlots = () => demoK.querySelectorAll(".code-slot");
const kCounts = () => Array.from(demoK.querySelectorAll(".code-c")).map((n) => n.textContent).join("·");
const kKey = (d) => demoK.querySelector('[data-key="' + d + '"]');
ok(kSlots().length === 4 && kCounts() === "10·10·10·10" && demoK.getAttribute("data-prod") === "10000",
  "第 1 步：可重複 → 每位 10 個選擇，10^4 = 10000");
kKey(7).click();
kKey(7).click();
ok(kSlots()[0].textContent === "7" && kSlots()[1].textContent === "7" && kCounts() === "10·10·10·10",
  "可重複：同一數字可以再用，選擇數目不變");
kBtns[1].click();
ok(demoK.getAttribute("data-step") === "1" && kSlots()[0].textContent === "–" &&
  /10 × 9 × 8 × 7 = 5040/.test(demoK.querySelector(".demo-eq").textContent) && kCounts() === "10·9·8·7",
  "第 2 步：不可重複 → 10 · 9 · 8 · 7 = 5040");
kKey(7).click();
ok(kCounts() === "10·9·8·7" && demoK.getAttribute("data-prod") === "5040" &&
  kKey(7).disabled && kKey(7).classList.contains("code-key-off") && kSlots()[0].textContent === "7",
  "填了 7：7 變灰唔可以再按，密碼第一位是 7");
kBtns[1].click();
ok(demoK.getAttribute("data-step") === "2" && kCounts() === "9·10·10·10" &&
  /9 × 10 × 10 × 10 = 9000/.test(demoK.querySelector(".demo-eq").textContent),
  "第 3 步：四位數首位不可為 0 → 9 · 10 · 10 · 10 = 9000");
ok(kKey(0).disabled && !kKey(9).disabled, "首位限制：第一步 0 唔可以按（其餘 9 個都可以）");
kBtns[1].click();
kKey(2).click();
ok(demoK.getAttribute("data-step") === "3" && kCounts() === "5·5·4·3" &&
  demoK.getAttribute("data-prod") === "300" &&
  /5 × 5 × 4 × 3 = 300/.test(demoK.querySelector(".demo-eq").textContent),
  "第 4 步：用 2、4、5、6、8、0 → 5 · 5 · 4 · 3 = 300（跟 SM-31(a) 一致）");
ok(kKey(1).disabled && kKey(3).disabled && kKey(0).disabled === false,
  "這一題的數字池只有 0、2、4、5、6、8（1、3 唔可以按）");

/* 示範文字唔經 KaTeX：漏出 $ 或 \times 會原樣顯示（2026-09-30 修正過的顯示問題） */
ok(!/[\\$]/.test(demoM.textContent + demoV.textContent + demoK.textContent),
  "三個示範的文字冇 $ 或反斜線（唔會顯示 $20 + 25$、\\times 之類）");
ok(C171d.$$(".cc .demo").every((n) => !/[\\$]/.test(n.textContent)),
  "站內四張卡的所有示範文字同樣冇 $ 或反斜線");

/* ── venncalc 示範：文氏圖計算器（六個數量，輸入幾個其餘自動算出）──────── */
const demoVC = C171d.$('.demo[data-demo="venncalc"]');
const vcIn = (id) => demoVC.querySelector('[data-vc="' + id + '"]');
const vcType = (id, val) => {
  vcIn(id).value = String(val);
  vcIn(id).dispatchEvent(new (C171d.ctx.window.Event)("input", { bubbles: true }));
};
const vcReset = () => demoVC.querySelector("[data-vc-reset]").click();
const vcAuto = (id) => vcIn(id).readOnly && vcIn(id).classList.contains("vc-input-auto");
const vcNum = (cls) => demoVC.querySelector("." + cls).textContent;
ok(demoVC.querySelectorAll(".vc-input").length === 6 &&
  demoVC.querySelectorAll("input[readonly]").length === 0,
  "計算器有 6 個輸入格（A／B／A and B／A or B／Total／not A nor B），起初全部可輸入");
ok(!!demoVC.querySelector(".vc-box") && demoVC.querySelectorAll(".vc-cir").length === 2 &&
  demoVC.querySelector(".vc-cirA") && demoVC.querySelector(".vc-cirB"),
  "圖形：一個長方形（Total）內有兩個相交圓（固定不動）");
ok(vcNum("vc-onlyA") === "?" && vcNum("vc-both") === "?" && vcNum("vc-onlyB") === "?" &&
  vcNum("vc-neither") === "?" && demoVC.getAttribute("data-solved") === "0/6",
  "未輸入時圖內四個區域都顯示 ？");
vcType("a", 20);
vcType("b", 15);
ok(demoVC.getAttribute("data-solved") === "2/6" && vcIn("or").value === "" && !vcAuto("or"),
  "只知 A、B 時未算得出 A or B（唔會亂填）");
vcType("ab", 5);
ok(vcIn("or").value === "30" && vcAuto("or"),
  "輸入 A = 20、B = 15、A and B = 5 → A or B 自動顯示 30 並鎖住");
ok(vcNum("vc-onlyA") === "15" && vcNum("vc-both") === "5" && vcNum("vc-onlyB") === "10",
  "圖內顯示 15／5／10（只 A、交集、只 B）");
ok(vcIn("total").readOnly === false && vcIn("neither").readOnly === false,
  "Total 與 not A nor B 仍然可以輸入");
vcIn("or").value = "99";
vcIn("or").dispatchEvent(new (C171d.ctx.window.Event)("input", { bubbles: true }));
ok(vcIn("or").value === "30", "自動格拒絕改動（寫 99 無效，仍然 30）");
vcType("total", 50);
ok(vcIn("neither").value === "20" && vcAuto("neither") && vcNum("vc-neither") === "20" &&
  demoVC.getAttribute("data-solved") === "6/6",
  "再輸入 Total = 50 → not A nor B 自動顯示 20 並鎖住（六格齊全）");
vcReset();
ok(demoVC.querySelectorAll("input[readonly]").length === 0 && vcIn("a").value === "" &&
  demoVC.getAttribute("data-solved") === "0/6" && vcNum("vc-both") === "?",
  "按「重新輸入」清空全部，可以從頭再輸入");
vcType("a", 20);
vcType("b", 25);
vcType("ab", 0);
ok(vcIn("or").value === "45" && vcNum("vc-both") === "0",
  "無交集（A and B = 0）→ 交集區顯示 0，A or B = 45");
vcReset();
vcType("a", 20);
vcType("b", 15);
vcType("ab", 5);
vcType("total", 10);
const vcw = demoVC.querySelector(".vc-warn");
ok(vcw.classList.contains("vc-warn-on") && /矛盾/.test(vcw.textContent),
  "數據矛盾（Total 少過 A or B，算出負數）→ 出警告，唔會靜靜當正確");

const C171 = boot("quiz.html", "?c=ch17-1&p=0");
ok(C171.$$("#pagenav .pg").length === 38,
  "17.1 分頁列 = 總覽 + 37 題（實際 " + C171.$$("#pagenav .pg").length + "）");
ok(C171.$$("#pagenav .pg-sec").length === 6, "17.1 分頁列有 6 個分段標題");
ok(C171.$$(".cc").length === 4, "17.1 總覽渲染出 4 張教學卡（加咗文氏圖計算器）");
ok(/分類/.test((C171.$(".cc .cc-title") || {}).textContent || ""), "第一張教學卡講分類／分步");
const ce1Page = boot("quiz.html", "?c=ch17-1&p=1");
ok(/36 students are learning Chinese chess/.test((ce1Page.$(".q-stem") || {}).textContent || ""),
  "17.1 第 1 題（CE1）渲染出題幹");
ok(ce1Page.$$(".q-parts li").length === 2, "CE1 有 (a)(b) 兩小題");
ok(ce1Page.$$(".sol-card .steps .step").length === 0, "CE1 題解預設收起（跟全站一致）");
ce1Page.$("#sol-toggle").click();
ok(ce1Page.$$(".sol-card .steps .step").length === 2, "CE1 展開題解後有 2 個步驟（逐步 marking）");
ok(/\[36 \+ 54\] - 15 = 90 - 15 = 75/.test((ce1Page.$(".answer-box") || {}).textContent || ""),
  "CE1 答案欄顯示 (b) 的 75（連中間值 90 − 15）");
/* 中括號與 \implies 都要真 KaTeX 過得（渲染失敗會出現 .katex-error） */
ok(ce1Page.$$(".katex-error").length === 0, "CE1 全部數式 KaTeX 渲染成功（含 [36 + 54]）");
const l216Page = boot("quiz.html", "?c=ch17-1&p=21", null, "show");
ok(!!l216Page.$('.q-card[data-qid="ch17-1-l2-16"]') &&
  l216Page.$$(".katex-error").length === 0 &&
  /\[40 \+ 30\] - 60 = 70 - 60 = 10/.test(l216Page.$(".answer-box").textContent),
  "L2-16 反求題渲染正常（\\implies 與中括號都有效）");
const l217Page = boot("quiz.html", "?c=ch17-1&p=22", null, "show");
ok(!!l217Page.$('.q-card[data-qid="ch17-1-l2-17"]') &&
  l217Page.$$(".katex-error").length === 0 &&
  /\[\(60 \+ 56\) - 45\]/.test(l217Page.$(".answer-box").textContent),
  "L2-17 雙層中括號 [(60 + 56) − 45] 渲染正常");
/* 中括號約定（2026-09-30 複檢後拍板）：先加後減／先乘再加／反面減一項，一律用 [ ] 寫明次序 */
/* 判斷題的「答案」是 Correct／Incorrect，算式在 note 與 step 內 */
ok(/\[5 \+ 2\] - 1 = 7 - 1 = 6/.test(q171("ch17-1-sc").solution.steps[1].math +
  q171("ch17-1-sc").answers[1].note.zh),
  "判斷題 (b) 的算式同樣用中括號（答案欄與題解一致）");
const BRACKETED = [
  ["ch17-1-ce1", "answers", 1],
  ["ch17-1-l1-4", "answers", 0],
  ["ch17-1-l1-6", "answers", 0],
  ["ch17-1-l1-7", "answers", 0],
  ["ch17-1-l2-15", "answers", 1],
  ["ch17-1-l2-16", "answers", 0],
  ["ch17-1-l2-17", "answers", 1],
  ["ch17-1-l2-18", "answers", 2],
  ["ch17-1-l2-20", "answers", 2],
  ["ch17-1-l2-26", "answers", 0],
  ["ch17-1-l2-27", "answers", 1],
  ["ch17-1-sm-31", "answers", 1]
];
ok(BRACKETED.every(([id, kind, i]) => /\[/.test(q171(id)[kind][i].math)),
  "先加後減／先乘再加／反面減一項的答案全部用中括號（" + BRACKETED.length + " 題）");

console.log("\n== 第 17.2 節（課本練習頁）==");
const P172 = INDEX.parts.filter((p) => p.id === "ch17-2")[0] || {};
ok(P172.stats && P172.stats.questions === 36, "第 17.2 節共 36 題");
ok((P172.sections || []).length === 6, "第 17.2 節分 6 段（例題／判斷／L1／L2／挑戰／跨課題）");
ok((P172.qids || []).length === 36, "qids 與題數一致");
ok(P172.stats && P172.stats.marks === 185, "全節 185 分");

const c0 = boot("quiz.html", "?c=ch17-2&p=0");
ok(c0.$$("#pagenav .pg").length === 37, "分頁列 = 總覽 + 36 題（實際 " + c0.$$("#pagenav .pg").length + "）");
ok(c0.$$("#pagenav .pg-sec").length === 6, "分頁列有 6 個分段標題");
ok(/課堂例題/.test(c0.$("#pagenav .pg-sec").textContent), "第一個分段寫「課堂例題」");
ok(c0.$$("#quiz-body .btn").length >= 36, "總覽有跳去各題的按鈕");
ok(c0.$$(".cc").length === 3, "17.2 總覽有 3 張教學卡（實際 " + c0.$$(".cc").length + "）");
ok(/綑綁法/.test(c0.$(".cc .cc-title").textContent), "第一張教學卡是綑綁法");
ok(/插空法/.test(c0.$$(".cc .cc-title")[1].textContent), "第二張教學卡是插空法");
ok(/重要提醒/.test(c0.$$(".cc .cc-title")[2].textContent), "第三張是「重要提醒」（階乘與 P 的特別值）");
/* 重要提醒卡（2026-10-05 老師指示）：快速複習用的特別值，附推導與應用 */
const rem172Js = read("data/ch17-2.js");
const rem172 = (JSON.parse(rem172Js.slice(rem172Js.indexOf("{"), rem172Js.lastIndexOf("}") + 1)).cards || [])
  .filter((c) => c.id === "ch17-c04")[0] || {};
const rem172math = (rem172.math || []).join(" | ");
ok(/0! = 1 , 1! = 1/.test(rem172math) &&
  /\\frac\{n!\}\{\(n-2\)!\} = n\(n-1\)/.test(rem172math) &&
  /\\frac\{\(n\+3\)!\}\{\(n\+1\)!\} = \(n\+3\)\(n\+2\)/.test(rem172math) &&
  /P\^n_0 = 1 , P\^n_1 = n , P\^n_n = n!/.test(rem172math),
  "17.2 提醒卡：0! = 1、n!/(n−2)! = n(n−1)、(n+3)!/(n+1)! = (n+3)(n+2)、P^n_0／P^n_1／P^n_n");
ok(/二次方程/.test(rem172.body.zh) && /n = 6/.test(rem172.body.zh) && /正整數/.test(rem172.body.zh),
  "提醒卡示範與二次方程結合（n(n−1) = 30 → n² − n − 30 = 0 → n = 6，−5 不合）");
ok(/甚麼都不排/.test(rem172.body.zh) && /多乘了兩個因數/.test(rem172.body.zh),
  "每個提醒都有推導邏輯（0! 的直觀意義、約簡只剩最大兩個因數）");
ok(!!rem172.warn && /唔可以把 \$0!\$ 當成 0/.test(rem172.warn.zh) &&
  /除以 0（無定義）/.test(rem172.warn.zh) && /唔係等於 0/.test(rem172.warn.zh) &&
  /P\^n_0\$ 本身是/.test(rem172.warn.zh) && /不涉及 \$0!\$/.test(rem172.warn.zh),
  "提醒卡附常見錯誤，並講準：0! = 0 會令 C 的公式除以 0（無定義），而 nP0 本身不涉及 0!");
ok(!/P\^n_0\$ 與 \$C\^n_n\$ 會全部變成 0/.test(rem172.warn.zh + rem172.warn.en),
  "已移除錯誤陳述「nP0 與 nCn 會全部變成 0」");
ok(/分母都會出現/.test(rem172.body.zh) && /\(n-n\)! = 0!/.test(rem172.body.zh) &&
  /because \$0! = 1\$/.test(rem172.body.en),
  "內文講明 C^n_n 與 P^n_n 的分母都會出現 0!（兩條公式靠 0! = 1 才計得通）");
ok(!rem172.demo, "重要提醒卡係純文字（老師要求的快速複習卡），暫無互動示範");
const rem172Card = c0.$$(".cc")[2];
ok(rem172Card.querySelectorAll(".formula .katex").length === 8 && c0.$$(".katex-error").length === 0,
  "17.2 提醒卡的 4 條數式（中英各一）全部經 KaTeX 渲染成功（無 error node）");
ok(rem172Card.querySelectorAll(".cc-ul li").length >= 10 &&
  rem172Card.querySelector(".cc-title .l-en"),
  "17.2 提醒卡用清單分行、中英兩版齊全");
ok(!!c0.$(".cc .formula .katex"), "教學卡的 {{math:0}} 已代入並經 KaTeX 渲染");
ok(!/\{\{math:/.test(c0.$("#quiz-body").textContent), "總覽沒有殘留 {{math:}} 佔位符");
ok(c0.$$(".cc-warn").length === 3, "三張卡都有「常犯錯誤」");
ok(!!c0.$(".cc-vocab .cc-chip"), "教學卡有詞彙 chips");
ok(!!c0.$(".cc .l-zh") && !!c0.$(".cc .l-en"), "教學卡有中英兩版");
ok(c0.$$(".cc-ul").length >= 8, "步驟已分行：中英合共至少 8 個清單（實際 " + c0.$$(".cc-ul").length + "）");
ok(/第一步/.test(c0.$(".cc-ul li").textContent), "第一個清單項目是「第一步 …」");
ok(c0.$$(".cc .formula").length === 12,
  "數式區已代入（兩張概念卡各 1 × 中英，提醒卡 4 × 中英；實際 " + c0.$$(".cc .formula").length + "）");
ok(c0.$$(".cc-warn .cc-ul li").length >= 4, "常犯錯誤用清單逐項列出");

/* 綑綁法互動示範（assets/demos.js）：資料 → DOM → 互動 */
const demo = c0.$('.cc .demo[data-demo="tie-up"]');
ok(!!demo && !!c0.$(".cc .demo-host"), "綑綁法卡有互動示範（app.js 掛在 .demo-host 內）");
ok(demo.getAttribute("data-step") === "0", "示範預設停在第 1 步");
ok(demo.querySelectorAll(".pnode").length === 5, "舞台有 5 個學生節點");
ok(demo.querySelectorAll(".pnode-fixed").length === 2, "A 與 B 標示為「必須相鄰」的指定人物");
ok(!!demo.querySelector(".bi .l-zh") && !!demo.querySelector(".bi .l-en"), "示範文字有中英兩版");
ok(countOf(demo.textContent, "←") === 1 && countOf(demo.textContent, "→") === 1,
  "示範的箭頭各只出現一次（語言中立符號放雙語之外）");
const demoBtns = demo.querySelectorAll(".demo-ctrl .btn");
ok(demoBtns[0].disabled === true, "第 1 步「上一步」不可按");
demoBtns[1].click();
ok(demo.getAttribute("data-step") === "1", "第 2 步：把 A、B 綑綁成一個主體");
ok(/4! = 24/.test(demo.querySelector(".demo-units").textContent),
  "第 2 步同步顯示「4 個主體 · 4! = 24」");
ok(demo.querySelectorAll(".unit").length === 4 && !!demo.querySelector(".unit-block"),
  "綑綁後舞台變成 4 個單位（A＋B 合成一個大單位）");
demoBtns[1].click();
ok(demo.getAttribute("data-step") === "2", "第 3 步：大單位可與 C、D、E 換位");
const unitAt = () => Array.prototype.slice.call(demo.querySelectorAll(".unit"));
ok(unitAt().map((u) => u.getAttribute("data-unit")).join(",") === "AB,C,D,E",
  "起初大單位在最左（實際 " + unitAt().map((u) => u.getAttribute("data-unit")).join(",") + "）");
unitAt()[0].click();
ok(!!demo.querySelector(".unit-picked"), "點一下單位會標示為已揀選");
unitAt()[1].click();                                   /* 把大單位同 C 對調 */
const orderAfter = unitAt().map((u) => u.getAttribute("data-unit")).join(",");
ok(orderAfter === "C,AB,D,E", "再點另一個單位 → 兩者交換位置（實際 " + orderAfter + "）");
ok(demo.querySelector(".order-txt").textContent === "C · A+B · D · E",
  "「目前排列」同步更新（實際 " + demo.querySelector(".order-txt").textContent + "）");
unitAt()[1].click();
unitAt()[0].click();                                   /* 換返原位，方便之後斷言 */
ok(unitAt().map((u) => u.getAttribute("data-unit")).join(",") === "AB,C,D,E",
  "可以再換返轉頭（學生可以自由試位）");
/* 「示範 4 種位置」自動播放（jsdom 唔等 timer → 按一下之後手動 tick） */
const autoBtn = demo.querySelector(".demo-tip .btn");
ok(!!autoBtn, "第 3 步有「示範 4 種位置」按鈕");
autoBtn.click();
ok(demo.getAttribute("data-auto") === "1" && autoBtn.disabled === true,
  "播放中：標記 data-auto 並鎖定按鈕（避免同學亂按）");
ok(demo.__demoAuto.playing() === true, "自動播放進行中");
demo.__demoAuto.stop();
ok(!demo.getAttribute("data-auto") && autoBtn.disabled === false, "可以停得返");
demo.__demoAuto.tick();
ok(unitAt().map((u) => u.getAttribute("data-unit")).join(",") === "C,AB,D,E",
  "每格 tick = 大單位向右移一格");
demo.__demoAuto.tick();
demo.__demoAuto.tick();
ok(unitAt().map((u) => u.getAttribute("data-unit")).join(",") === "C,D,E,AB",
  "行到最右（大單位在第 4 位）");
ok(/4 \/ 24/.test(demo.querySelector(".demo-count").textContent),
  "「已試排列」會累加，指向 24 而唔係 4（實際 " + demo.querySelector(".demo-count").textContent + "）");
/* C、D、E 自己都可以換位（唔止大單位可以動） */
unitAt()[0].click();
unitAt()[1].click();
ok(unitAt().map((u) => u.getAttribute("data-unit")).join(",") === "D,C,E,AB",
  "C、D、E 之間一樣可以互換位置");
ok(/5 \/ 24/.test(demo.querySelector(".demo-count").textContent),
  "換出新組合會計入「已試排列」（實際 " + demo.querySelector(".demo-count").textContent + "）");
demo.__demoAuto.stop();
demoBtns[1].click();
ok(demo.getAttribute("data-step") === "3", "第 4 步：框內部對調");
const swapBtn = demo.querySelector('[data-swap="ab"]');
const blockSeq = () => Array.prototype.slice.call(
  demo.querySelectorAll('[data-unit="AB"] .pnode')).map((n) => n.textContent).join(",");
const stageSeq = () => Array.prototype.slice.call(
  demo.querySelectorAll(".demo-stage .pnode")).map((n) => n.textContent).join(",");
ok(blockSeq() === "A,B", "大單位內起初係 A 然後 B");
swapBtn.click();
ok(swapBtn.getAttribute("aria-pressed") === "true" && blockSeq() === "B,A",
  "對調後：舞台大單位內真的變成 B 然後 A（唔係另外畫一組）");
ok(!demo.querySelector(".ichip"), "唔會另畫一組 A、B（框內直接用舞台嗰兩個圓圈）");
ok(/B\+A/.test(demo.querySelector(".order-txt").textContent),
  "「目前排列」同步顯示 B+A（實際 " + demo.querySelector(".order-txt").textContent + "）");
ok(/2! = 2/.test(demo.querySelector(".demo-innerline").textContent), "框內標註內部排列 2! = 2");
demoBtns[1].click();
ok(demo.getAttribute("data-step") === "4", "第 5 步：組裝公式");
ok(/4! = 24/.test(demo.querySelector(".demo-eq").textContent) &&
  /2! = 2/.test(demo.querySelector(".demo-eq").textContent) &&
  demo.querySelector(".eq-total .eq").textContent === "48",
  "最終公式 4! × 2! = 24 × 2 = 48");
ok(/4! × 2! = 24 × 2 =/.test(demo.querySelector(".demo-eq").textContent),
  "第 5 步才組裝出完整算式（之前只亮起零件）");
ok(demoBtns[1].disabled === true, "最後一步「下一步」不可按");
demoBtns[2].click();
ok(demo.getAttribute("data-step") === "0" && stageSeq() === "A,B,C,D,E",
  "「重播」回到第 1 步並還原對調（大單位拆返 A、B）");
ok(demo.querySelector(".demo-eq").getAttribute("aria-live") === "polite",
  "算式列用 aria-live 播報目前步驟（螢幕閱讀器讀得到）");
const cssDemo = read("assets/style.css");
ok(/@media print\s*\{\s*\.demo \{ display: none/.test(cssDemo), "列印時收起示範");
ok(/prefers-reduced-motion[\s\S]{0,220}\.demo \.unit-block/.test(cssDemo),
  "系統「減少動態效果」時示範停用過場");

/* 插空法示範 */
const demoS = c0.$('.demo[data-demo="slot-in"]');
ok(!!demoS, "插空法卡有互動示範");
const sGuide = () => (demoS.querySelector(".demo-guide") || {}).textContent || "";
ok(/下一步/.test(sGuide()), "第 1 步有清晰指示：叫學生按「下一步」");
ok(!!demoS.querySelector(".demo-guide [data-shuffle]"), "指示列有「打亂男生」按鈕");
ok(demoS.querySelectorAll(".pnode-boy").length === 4, "舞台上有 4 位男生");
ok(demoS.querySelectorAll(".slot").length === 5, "4 位男生形成 5 個空隙（頭、中間 3 個、尾）");
const sBtns = demoS.querySelectorAll(".demo-ctrl .btn");
sBtns[1].click();
ok(demoS.getAttribute("data-step") === "1", "第 2 步：先排好 4 位男生");
ok(/4! = 24/.test(demoS.querySelector(".demo-eq").textContent), "顯示 4! = 24");
const boyAt = () => Array.prototype.slice.call(demoS.querySelectorAll(".unit"));
const firstBoy = boyAt()[0].getAttribute("data-boy");
boyAt()[0].click();
boyAt()[1].click();
ok(boyAt()[1].getAttribute("data-boy") === firstBoy, "男生一樣可以點兩下互換位置");
/* 號碼要跟「身份」：唔係嘅話換位後畫面完全一樣，學生以為冇反應 */
const boyLabels = () => boyAt().map((u) => u.querySelector(".pnode").textContent).join(",");
ok(boyLabels() === "2,1,3,4",
  "男生的號碼跟住身份郁（實際 " + boyLabels() + "，唔會永遠 1,2,3,4）");
ok(/打亂男生/.test(sGuide()), "第 2 步指示講明可以點男生換位或打亂");
/* 打亂男生（自動動畫；jsdom 唔等 timer → 手動 tick） */
const bSeq = () => boyAt().map((u) => u.getAttribute("data-boy")).join(",");
const cntBoys = () => parseInt(
  (demoS.querySelector(".demo-count .order-txt") || {}).textContent || "0", 10);
const beforeShuffle = bSeq();
const shBtn = demoS.querySelector(".demo-guide [data-shuffle]");
shBtn.click();
ok(demoS.getAttribute("data-shuffle") === "1" && shBtn.disabled === true,
  "按「打亂男生」會開始自動打亂（播放中鎖定按鈕）");
ok(demoS.__demoShuffle.playing() === true, "打亂動畫進行中");
demoS.__demoShuffle.stop();
ok(!demoS.getAttribute("data-shuffle") && shBtn.disabled === false, "打亂可以停得返");
demoS.__demoShuffle.tick();
ok(bSeq() !== beforeShuffle, "每 tick 會真的換位（" + beforeShuffle + " → " + bSeq() + "）");
demoS.__demoShuffle.tick();
ok(cntBoys() >= 2, "打亂後「男生已試排列」會累加（實際 " + cntBoys() + " / 24）");
demoS.__demoShuffle.stop();
sBtns[1].click();
ok(demoS.getAttribute("data-step") === "2", "第 3 步：5 個空隙亮起");
ok(demoS.querySelectorAll(".slot-on").length === 5, "5 個空隙同步亮起（頭、中間 3 個、尾）");
sBtns[1].click();
ok(demoS.getAttribute("data-step") === "3", "第 4 步：女生逐一放入空隙");
ok(/點一個虛線空隙/.test(sGuide()), "第 4 步明確指示：點空隙放入女生（唔會唔知做咩）");
ok(demoS.querySelectorAll(".hold-row .gchip").length === 3, "等候區有 3 位女生");
ok(demoS.querySelectorAll(".slot-live").length === 5, "5 個空隙都可以揀（第一位女生有 5 個選擇）");
const slotsAt = () => Array.prototype.slice.call(demoS.querySelectorAll(".slot"));
const choice = demoS.querySelector(".demo-choice");
slotsAt()[0].click();
ok(demoS.querySelectorAll(".slot-filled").length === 1 &&
  demoS.querySelector(".slot-filled .gchip").textContent === "1",
  "點空隙就放入一位女生");
ok(choice.getAttribute("data-placed") === "1", "放置數＝1（選擇數開始遞減）");
slotsAt()[1].click();
slotsAt()[2].click();
ok(demoS.querySelectorAll(".slot-filled").length === 3, "3 位女生放好，而且互不相鄰");
ok(choice.getAttribute("data-placed") === "3", "5 × 4 × 3 = 60 全部亮起");
slotsAt()[2].click();
ok(demoS.querySelectorAll(".slot-filled").length === 2, "再點最後一位可以拎返（只限最後放入）");
slotsAt()[2].click();
sBtns[1].click();
ok(demoS.getAttribute("data-step") === "4", "第 5 步：組裝公式");
ok(/P\(5,3\) = 60/.test(demoS.querySelector(".demo-eq").textContent) &&
  demoS.querySelector(".eq-total .eq").textContent === "1440",
  "最終公式 4! × P(5,3) = 24 × 60 = 1440");
sBtns[2].click();
ok(demoS.getAttribute("data-step") === "0" && demoS.querySelectorAll(".slot-filled").length === 0,
  "「重播」回到第 1 步並清空已放的女生");
ok(/4!/.test(read("data/src/ch17-2.json")) &&
  /1440/.test(read("data/src/ch17-2.json")),
  "插空法卡片正文已同步為 4 男 3 女（1440）");
ok(/24/.test(c0.$$(".cc-warn")[0].textContent), "綑綁法的常犯錯誤有計算例子（24 對 48）");
ok(/12/.test(c0.$$(".cc-warn")[1].textContent) && /84/.test(c0.$$(".cc-warn")[1].textContent),
  "插空法的常犯錯誤有計算例子（正確 12 對錯誤 84）");
ok(!/\{\{math:/.test(c0.$$(".cc-warn")[0].textContent), "常犯錯誤內沒有殘留佔位符");

const c17Default = boot("quiz.html", "?c=ch17-2&p=1");
ok(c17Default.doc.body.getAttribute("data-sol") === "hide", "第 17.2 節首次進入時題解預設收起");
const c17Legacy = boot("quiz.html", "?c=ch17-2&p=1", null, null, "show");
ok(c17Legacy.doc.body.getAttribute("data-sol") === "hide", "第 17.2 節忽略舊版自動儲存的顯示偏好");
const c1 = boot("quiz.html", "?c=ch17-2&p=1", null, "show");
ok(!!c1.$('.q-card[data-qid="ch17-2-ce1"]'), "第 1 頁渲染出 CE1");
ok(c1.$$(".opt").length === 0, "課本練習不是選擇題（沒有 A–D 選項）");
ok(c1.$$(".answer-box .a-row").length >= 1, "有答案欄");

/* 拆步：每個步驟只帶一個 (1M)／(1A) */
const oneToken = (s) => {
  const m = s.querySelector(".marking");
  return !!m && (m.textContent.match(/\(\d*[MA]\)/g) || []).length === 1;
};
ok(c1.$$(".sol-card .steps .step").length === 4, "CE1 拆成 4 個步驟（(a) 1M+1A、(b) 1M+1A）");
const cCe3 = boot("quiz.html", "?c=ch17-2&p=3", null, "show");
ok(cCe3.$$(".sol-card .steps .step").length === 6, "CE3 拆成 6 個步驟（(a)3 分、(b)3 分）");
const cCe4 = boot("quiz.html", "?c=ch17-2&p=4", null, "show");
ok(cCe4.$$(".sol-card .steps .step").length === 5, "CE4 拆成 5 個步驟（a2＋b2＋c3＝7 分）");
ok(c1.$$(".sol-card .steps .step").every(oneToken), "CE1 每個步驟只有一個評分標記");
ok(cCe3.$$(".sol-card .steps .step").every(oneToken), "CE3 每個步驟只有一個評分標記");
ok(cCe4.$$(".sol-card .steps .step").slice(2).every(oneToken),
  "CE4 (c) 的三個步驟各只有一個評分標記");
ok(c1.$$(".sol-card .marking").length === 4 && cCe3.$$(".sol-card .marking").length === 6 &&
  cCe4.$$(".sol-card .marking").length === 5, "三題的評分標記數目與步驟數一致");

/* solution.alt：另一個做法（參考），預設收起 */
ok(!!c1.$(".sol-card .alt-box"), "CE1 有「另一個做法（參考）」摺疊區");
ok((c1.$(".sol-card .alt-box") || {}).tagName === "DETAILS", "摺疊區用 <details>（可開合）");
ok(c1.$(".sol-card .alt-box").open === false, "摺疊區預設收起，不搶第一解法");
ok(/計算機/.test(c1.$(".sol-card .alt-box").textContent), "摺疊區載有計算機核對做法");
ok(!!c1.$(".sol-card .alt-box .l-zh") && !!c1.$(".sol-card .alt-box .l-en"),
  "摺疊區內容有中英兩版");
ok(c1.$$(".cc").length === 0, "教學卡只出現在總覽頁，不會重複在每一題");
const crumb = c1.$("#crumb-slot a");
ok(!!crumb && /chapter\.html\?ch=ch17/.test(crumb.getAttribute("href") || ""),
  "頂欄有返回第 17 章的連結");

const cSc = boot("quiz.html", "?c=ch17-2&p=5");
ok(!!cSc.$('.q-card[data-qid="ch17-2-sc"]'), "第 5 頁是 Section Check 判斷題");
ok(cSc.$$(".answer-box .a-row").length === 7, "判斷題有 7 個答案 (a)–(g)");
ok(cSc.$$(".tf-item").length === 7, "判斷題有 7 個可作答小題");
ok(cSc.$$(".tf-opt").length === 14, "每小題有「正確／錯誤」兩個按鈕");
ok(cSc.$$(".tf-opt[disabled]").length === 0, "未作答前按鈕可以按");

/* 判斷題互動：答對、答錯兩次、全對、重開頁面 */
const P172_JS = read("data/ch17-2.js");
const P172_DATA = JSON.parse(P172_JS.slice(P172_JS.indexOf("{"), P172_JS.lastIndexOf("}") + 1));
const scQ = P172_DATA.sections
  .reduce((acc, s) => acc.concat(s.questions || []), [])
  .filter((q) => q.id === "ch17-2-sc")[0] || { parts: [], answers: [] };
const scAns = {};
(scQ.answers || []).forEach((a) => { scAns[a.part] = a.tf; });
const card3 = (P172_DATA.cards || []).filter((c) => c.id === "ch17-c03")[0] || {};
ok(card3.warn && !/C\^/.test((card3.warn.zh || "") + (card3.warn.en || "")),
  "ch17-c03 的常犯錯誤只用排列記法（不引入組合 C^n_r）");
/* 教學卡正文與示範用同一組數字（避免學生看到兩套例子） */
const card2 = (P172_DATA.cards || []).filter((c) => c.id === "ch17-c02")[0] || {};
ok(card2.demo && card2.demo.type === "tie-up", "綑綁法卡資料有 demo.type = tie-up");
ok(/5 名學生/.test((card2.body || {}).zh || "") &&
  /5 students/.test((card2.body || {}).en || "") &&
  !/3 名男生/.test((card2.body || {}).zh || "") &&
  !/3 boys/.test((card2.body || {}).en || ""),
  "綑綁法卡正文已同步為「5 名學生」（與示範一致）");
ok(/A 與 B/.test((card2.body || {}).zh || "") && /A and B/.test((card2.body || {}).en || ""),
  "綑綁法卡正文改用 A、B（不再用男生／女生）");
ok(Object.keys(scAns).length === 7 && scQ.parts.length === 7,
  "判斷題資料齊全（7 小題、每個都有 tf 答案）");

const scT = boot("quiz.html", "?c=ch17-2&p=5");
const scItem0 = scT.$$(".tf-item")[0];
const scBtn0 = Array.prototype.slice.call(scItem0.querySelectorAll(".tf-opt"))
  .filter((b) => b.dataset.tf === (scAns[scQ.parts[0].label] ? "T" : "F"))[0];
scBtn0.click();
ok(scT.store().tf && scT.store().tf["ch17-2-sc/(a)"] === true, "答對小題會記錄在 localStorage");
ok(scItem0.querySelectorAll(".tf-opt[disabled]").length === 2, "答對後該小題的按鈕鎖定");
ok(!!scItem0.querySelector(".tf-opt.correct"), "答對的按鈕標綠");
ok(!scT.store().done["ch17-2-sc"], "只答對 1 小題，未算整題已掌握");

const scW = boot("quiz.html", "?c=ch17-2&p=5");
const scWItem = scW.$$(".tf-item")[1];
const scWrong = Array.prototype.slice.call(scWItem.querySelectorAll(".tf-opt"))
  .filter((b) => b.dataset.tf === (scAns[scQ.parts[1].label] ? "F" : "T"))[0];
scWrong.click();
ok(scWrong.classList.contains("wrong"), "第一次答錯標紅");
ok(!scWItem.querySelector(".tf-opt.correct"), "第一次答錯不揭示正確答案");
scWrong.click();
ok(!!scWItem.querySelector(".tf-opt.correct"), "第二次答錯揭示正確答案");

const scAll = boot("quiz.html", "?c=ch17-2&p=5");
scAll.$$(".tf-item").forEach((it, i) => {
  const want = scAns[scQ.parts[i].label] ? "T" : "F";
  Array.prototype.slice.call(it.querySelectorAll(".tf-opt"))
    .filter((b) => b.dataset.tf === want)[0].click();
});
ok(scAll.store().done["ch17-2-sc"] === true, "7 小題全對 → 整題標記為已掌握");
ok(scAll.$$("#pagenav .pg")[5].classList.contains("done"), "分頁列的 SC 打勾");
/* toast 的符號同樣放雙語之外（中英並列只出一次） */
const scToast = (scAll.$("#toast") || {}).textContent || "";
ok(/都答對了/.test(scToast) && countOf(scToast, "✓") === 1,
  "判斷題全對的 toast 只有一個 ✓（實際 " + countOf(scToast, "✓") + "）");

const scBack = boot("quiz.html", "?c=ch17-2&p=5", JSON.stringify({
  done: { "ch17-2-sc": true }, picked: {}, hints: {},
  tf: { "ch17-2-sc/(a)": true }
}));
ok(scBack.$$(".tf-item")[0].querySelectorAll(".tf-opt[disabled]").length === 2,
  "重開頁面：已答對的小題保持鎖定");

const cLast = boot("quiz.html", "?c=ch17-2&p=36");
ok(!!cLast.$('.q-card[data-qid="ch17-2-ct-31"]'), "最後一頁是第 31 題（跨課題）");

const allC = [];
for (let i = 1; i <= 36; i++) allC.push(boot("quiz.html", "?c=ch17-2&p=" + i, null, "show"));
ok(allC.every((t) => t.$$(".sol-card").length === 1), "第 17.2 節每題都有題解卡");
ok(allC.every((t) => t.$$(".sol-card .steps .step").length >= 1), "每題至少 1 個步驟");
ok(allC.every((t) => !!t.$(".sol-card .tip")), "每題都有「帶得走的技巧」");
ok(allC.every((t) => t.$$(".sol-card .trap").length >= 1), "每題至少 1 個常見錯誤");
ok(allC.every((t) => !/\$/.test(t.$(".q-stem").textContent)), "所有題幹已渲染（無殘留 $）");
ok(allC.every((t) => !!t.$(".q-stem .l-zh") && !!t.$(".q-stem .l-en")), "所有題幹都有中英兩版");

console.log("\n== 第 17.3 節（課本練習頁）==");
const P173 = INDEX.parts.filter((p) => p.id === "ch17-3")[0] || {};
ok(P173.stats && P173.stats.questions === 35 && P173.stats.marks === 102,
  "第 17.3 節共 35 題、102 分");
ok((P173.sections || []).length === 6 && (P173.qids || []).length === 35,
  "第 17.3 節有 6 段且 qids 數目正確");
const P173_JS = read("data/ch17-3.js");
const P173_DATA = JSON.parse(P173_JS.slice(P173_JS.indexOf("{"), P173_JS.lastIndexOf("}") + 1));
const p173Questions = P173_DATA.sections.reduce((all, section) => all.concat(section.questions || []), []);
const p173Trap = (qid) => {
  const question = p173Questions.find((q) => q.id === qid) || {};
  return (question.solution && question.solution.traps || [])
    .map((trap) => (trap.zh || "") + " " + (trap.en || "")).join(" ");
};
ok(/C\^5_1C\^4_1C\^7_1=140/.test(p173Trap("ch17-3-l2-17")) &&
  /twice/.test(p173Trap("ch17-3-l2-17")), "17(b) explains why the anchor-first product double-counts");
ok(/C\^\{14\}_1C\^\{12\}_1C\^\{24\}_4/.test(p173Trap("ch17-3-ce3")) &&
  /repeatedly/.test(p173Trap("ch17-3-ce3")), "CE3(c) explains duplicate mixed-team counts");
ok(/C\^8_1C\^7_1C\^\{17\}_1/.test(p173Trap("ch17-3-l2-21")) &&
  /missing valid/.test(p173Trap("ch17-3-l2-21")), "L2-21(b) explains omitted and duplicated colour selections");
ok(/C\^6_1C\^7_1C\^\{11\}_3=6930/.test(p173Trap("ch17-3-sc")) &&
  /b\(5-b\)/.test(p173Trap("ch17-3-sc")), "Section Check (f) explains anchor-pair overcounting");
ok(p173Questions.every((q) => q.solution.steps.every((st) => (st.highlight || []).length === 1)),
  "17.3 每個步驟都有 highlight 重點框（資料層）");
ok(p173Questions.filter((q) => (q.solution.alt || []).length > 0).map((q) => q.id).join(",") ===
  "ch17-3-sm-28,ch17-3-sm-29", "SMART Q28／Q29 有另一個做法（alt）");
ok((P173_DATA.cards || []).length === 5, "17.3 有 5 張教學卡（資料層，含重要提醒）");
const scEAns = ((p173Questions.find((q) => q.id === "ch17-3-sc") || {}).answers || [])[4] || {};
ok(/35/.test(((scEAns.note || {}).zh) || "") && /unlabelled/.test(((scEAns.note || {}).en) || ""),
  "Section Check (e) 補充「兩隊不編號要除以 2!」");
const p173Overview = boot("quiz.html", "?c=ch17-3&p=0");
ok(p173Overview.$$("#pagenav .pg").length === 36,
  "17.3 分頁列 = 總覽 + 35 題（實際 " + p173Overview.$$("#pagenav .pg").length + "）");
const p173Cards = p173Overview.$$(".cc");
ok(p173Cards.length === 5, "17.3 總覽有 5 張教學卡（實際 " + p173Cards.length + "）");
ok(/組合/.test(p173Cards[0].textContent) && /至少/.test(p173Cards[1].textContent) &&
  /分組/.test(p173Cards[2].textContent) && /路徑/.test(p173Cards[3].textContent),
  "17.3 教學卡依次為組合、至少／至多、分組、路徑");
ok(/重要提醒/.test(p173Cards[4].textContent) && /對稱/.test(p173Cards[4].textContent),
  "第五張是「重要提醒」（C 的特別值與對稱）");
/* 重要提醒卡（2026-10-05）：組合的特別值、對稱意義與化簡技巧 */
const rem173Js = read("data/ch17-3.js");
const rem173 = (JSON.parse(rem173Js.slice(rem173Js.indexOf("{"), rem173Js.lastIndexOf("}") + 1)).cards || [])
  .filter((c) => c.id === "ch17-3-c05")[0] || {};
const rem173math = (rem173.math || []).join(" | ");
ok(/C\^n_0 = 1 , C\^n_1 = n , C\^n_n = 1/.test(rem173math) &&
  /C\^n_r = C\^n_\{n-r\}/.test(rem173math) &&
  /C\^\{10\}_8 = C\^\{10\}_2 = 45/.test(rem173math),
  "17.3 提醒卡：C^n_0／C^n_1／C^n_n、對稱 C^n_r = C^n_(n−r)、C(10,8) = C(10,2) = 45");
ok(/揀走 \$r\$ 件/.test(rem173.body.zh) && /邊界情況/.test(rem173.body.zh) &&
  /0! = 1/.test(rem173.body.zh),
  "對稱的文字意義、邊界情況處理、與 0! = 1 的接駁都寫明");
ok(!!rem173.warn && /C\^n_r = C\^n_\{n-r\}/.test(rem173.warn.zh) && /n\$ 不變/.test(rem173.warn.zh),
  "提醒卡附常見錯誤（對稱只在同一個 n 之下成立、化簡時 n 不變）");
ok(p173Cards[4].querySelectorAll(".formula .katex").length === 6 &&
  p173Overview.$$(".katex-error").length === 0,
  "17.3 提醒卡的 3 條數式（中英各一）全部經 KaTeX 渲染成功（無 error node）");
ok(p173Cards[4].querySelectorAll(".cc-ul li").length >= 10,
  "17.3 提醒卡用清單分行（中英各 5 項以上）");
/* 數式區後面唔可以再掛標點，否則會出現「只剩下一個。」的孤行（2026-10-05 修過） */
const lonePunct = (rootNode) => Array.from(rootNode.querySelectorAll("p"))
  .some((n) => !n.closest(".formula") && /^[。．.、,，]$/.test(n.textContent.trim()));
ok(!lonePunct(rem172Card) && !lonePunct(p173Cards[4]),
  "兩張提醒卡都沒有「只剩標點」的孤行（{{math:N}} 一定是每點最後）");

/* 分組示範：有組名 vs 無組名；10 人分 4、4、2 只除 2! 而唔係 3! */
const demoG = p173Overview.$('.demo[data-demo="grouping"]');
ok(!!demoG, "分組卡有互動示範");
const gSegs = () => Array.prototype.slice.call(demoG.querySelectorAll(".demo-seg .btn"));
const gPanel = (i) => demoG.querySelectorAll(".demo-panel")[i];
ok(gSegs().length === 7, "示範有 7 個切換按鈕（情境 2 ＋ 情境一 2 ＋ 情境二 3）");
ok(!!demoG.querySelector(".ncr"), "組合記法用 C^n_r（sup/sub）顯示");
ok(/20/.test(gPanel(0).querySelector(".demo-eq").textContent),
  "情境一（有組名）：C(6,3) × C(3,3) = 20");
gSegs()[3].click();                                   /* 切到「籃球（無組名）」 */
ok(!!gPanel(0).querySelector(".demo-dup .dup-note"), "無組名時顯示「兩個寫法係同一場球賽」");
ok(/10/.test(gPanel(0).querySelector(".demo-eq").textContent) &&
  /2!/.test(gPanel(0).querySelector(".demo-eq").textContent),
  "無組名：÷ 2! 得 10");
const firstMember = () => gPanel(0).querySelectorAll(".gbox .gmember")[0].textContent;
const beforeSwap = firstMember();
gPanel(0).querySelector(".demo-dup .btn").click();
ok(firstMember() !== beforeSwap, "「示範對調」真的把兩組對調（" + beforeSwap + " → " + firstMember() + "）");
gSegs()[1].click();                                   /* 切到情境二 */
ok(gPanel(1).querySelectorAll(".gbox").length === 3, "情境二：10 人分成 3 個組別（4、4、2）");
ok(/3150/.test(gPanel(1).querySelector(".demo-eq").textContent),
  "指定營地（有標籤）：C(10,4) × C(6,4) × C(2,2) = 3150");
gSegs()[6].click();                                   /* 切到「純粹分堆」 */
ok(/1575/.test(gPanel(1).querySelector(".demo-eq").textContent), "純粹分堆：÷ 2! = 1575");
ok(demoG.querySelectorAll(".gbox-twin").length === 2 &&
  demoG.querySelectorAll(".gbox-single").length === 1,
  "兩個 4 人組標為會互相重複（twin），2 人組標為獨特（single）");
const dupTwo = gPanel(1).querySelector(".dup-note").textContent;
ok(/2!/.test(dupTwo) && /3!/.test(dupTwo), "說明只除 2!，唔使除 3!（2 人組人數獨特）");
const sizesTwo = () => Array.prototype.slice.call(gPanel(1).querySelectorAll(".gbox"))
  .map((b) => b.querySelectorAll(".gmember").length).join(",");
demoG.querySelector('[data-rand="2"]').click();
ok(sizesTwo() === "4,4,2", "「隨機再分一次」後仍然是 4、4、2（實際 " + sizesTwo() + "）");
ok(gPanel(1).querySelectorAll(".gmember").length === 10, "10 個人都分到組，無漏無重");
ok(/4, 4, 2|4、4、2/.test(read("data/src/ch17-3.json")), "分組卡正文已同步為 4、4、2 的例子");

/* ── 組合示範：揀 3 人會移落隊伍列；換次序會自動還原（5C3）───────────── */
const demoC = p173Overview.$('.demo[data-demo="combination"]');
ok(!!demoC, "組合卡有互動示範");
ok(demoC.querySelectorAll(".pick-row .unit-dot").length === 5, "候選列有 5 位學生");
ok(demoC.querySelectorAll(".team-row .unit-dot").length === 0, "第 1 步隊伍列空空（等學生自己揀）");
ok(!demoC.querySelector('[data-order="1"]'), "第 1 步未見 6 格，唔會出現「打亂次序」按鈕");
ok(/選 3 人/.test(demoC.querySelector(".demo-q").textContent), "題目寫明 5 人選 3 人");
ok(/3! = 6/.test(demoC.querySelector(".demo-guide").textContent + read("assets/demos.js")), "示範以 3! = 6 種寫法講解");
const cBtns = demoC.querySelectorAll(".demo-ctrl .btn");
const poolNums = () => Array.prototype.slice.call(demoC.querySelectorAll(".pick-row .pnode"))
  .map((n) => n.textContent).join(",");
const teamNums = () => Array.prototype.slice.call(demoC.querySelectorAll(".team-row .pnode"))
  .map((n) => n.textContent).join(",");
demoC.querySelector('[data-person="2"]').click();
ok(teamNums() === "2" && poolNums() === "1,3,4,5", "點學生 → 移落隊伍列（候選列同時少一個）");
demoC.querySelector('[data-person="4"]').click();
demoC.querySelector('[data-person="5"]').click();
ok(teamNums() === "2,4,5" && poolNums() === "1,3", "揀夠 3 人：隊伍 2,4,5、候選只剩 1,3");
ok(/1 \/ 10/.test(demoC.querySelector(".demo-count").textContent), "「已找到隊伍」+1");
demoC.querySelector('[data-team="4"]').click();
ok(teamNums() === "2,5" && /4/.test(poolNums()), "點隊伍成員 → 放返候選列");
cBtns[1].click();
ok(demoC.getAttribute("data-step") === "1" && teamNums() === "2,5,1",
  "第 2 步：保留已揀嘅人再補齊 3 個（2,5 → 2,5,1）");
const orderCards = () => Array.prototype.slice.call(demoC.querySelectorAll(".ord-row .ord-card"));
ok(orderCards().length === 6, "列出 3! = 6 種寫法");
ok(orderCards().filter((c) => c.classList.contains("ord-on")).length === 1 &&
  orderCards().filter((c) => c.classList.contains("ord-on"))[0].getAttribute("data-perm") === "2-5-1",
  "6 種寫法之中，目前次序（2-5-1）會亮起");
ok(!demoC.querySelector(".order-note"), "已移除「自動排返 1,2,3」那句話（語意不明）");
const beforeOrder = teamNums();
const orderBtn = demoC.querySelector('[data-order="1"]');
ok(!!orderBtn, "去到出現 6 格時，才出現「打亂次序」按鈕");
const litNow = () => {
  const on = orderCards().filter((c) => c.classList.contains("ord-on"));
  return on.length === 1 ? on[0].getAttribute("data-perm") : "（" + on.length + " 格亮起）";
};
orderBtn.click();
const afterOrder = teamNums();
ok(afterOrder !== beforeOrder, "按下會隨機換一個次序（" + beforeOrder + " → " + afterOrder + "）");
ok(afterOrder.split(",").slice().sort().join(",") === beforeOrder.split(",").slice().sort().join(","),
  "換嘅只係次序，3 個人一樣（仍然係同一隊）");
ok(litNow() === afterOrder.replace(/,/g, "-"),
  "下面對應嘅一格會亮起（亮起 " + litNow() + "，目前 " + afterOrder + "）");
orderBtn.click();
ok(litNow() === teamNums().replace(/,/g, "-"), "再按一次：亮起嘅格跟住新次序走");
cBtns[1].click();
ok(demoC.getAttribute("data-step") === "2" &&
  /5 × 4 × 3 = 60/.test(demoC.querySelector(".demo-eq").textContent), "第 3 步：有次序 5 × 4 × 3 = 60");
ok(!!demoC.querySelector('[data-order="1"]'), "第 3 步 6 格仍然亮起，按鈕仍然可用");
cBtns[1].click();
ok(demoC.getAttribute("data-step") === "3" &&
  demoC.querySelectorAll(".ord-row .ord-card.ord-dim").length === 6 &&
  !!demoC.querySelector(".ord-merged"), "第 4 步：6 種寫法一齊變灰並合併成一隊");
ok(!demoC.querySelector('[data-order="1"]'), "第 4 步（6 格變灰合併）就收起「打亂次序」按鈕");
ok(teamNums() === "1,2,5", "最後隊伍回歸單一次序（由細至大：" + teamNums() + "）");
ok(/60 ÷ 3! =/.test(demoC.querySelector(".demo-eq").textContent) &&
  demoC.querySelector(".eq-total .eq").textContent === "10", "算式 60 ÷ 3! = 10");
cBtns[2].click();
ok(demoC.getAttribute("data-step") === "0" && teamNums() === "" &&
  (demoC.querySelector(".demo-count .order-txt") || {}).textContent === "",
  "「重播」回到第 1 步：隊伍清空、計數清空");

/* ── 路徑示範：路徑＝揀邊幾步向東 ───────────────────────────────────────── */
const demoP = p173Overview.$('.demo[data-demo="path"]');
ok(!!demoP, "路徑卡有互動示範");
const pChips = () => demoP.querySelectorAll(".pstep");
ok(pChips().length === 7, "7 個步驟格");
ok(Array.from(pChips()).map((c) => c.textContent).join("") === "ENENENE",
  "預設 4 個 E、3 個 N（一格一格已排好）");
const pPoly = () => demoP.querySelector(".grid-path");
ok(pPoly().getAttribute("data-seq") === "ENENENE", "預設示範路徑＝E N E N E N E");
ok(!pPoly().getAttribute("points"), "第 1 步未畫路徑");
ok(Array.from(pChips()).every((c) => c.disabled), "第 1 步未可以拖（路線未出現）");
const pBtns = demoP.querySelectorAll(".demo-ctrl .btn");
pBtns[1].click();
ok(demoP.getAttribute("data-step") === "1" && !!pPoly().getAttribute("points"), "第 2 步：畫出示範路徑");
ok(!pChips()[0].disabled && pChips()[0].classList.contains("pstep-move"), "第 2 步開始可以拖動調位");
ok(/1 \/ 35/.test(demoP.querySelector(".demo-count").textContent), "已找到路線 1 / 35");
/* 語言中立：格仔文字中英模式都係 E／N，唔會出「東／北」 */
ok(!/東|北/.test(Array.from(pChips()).map((c) => c.textContent).join("")),
  "步驟格只用 E／N（英文模式唔會顯示中文）");
ok(!/\? "東" : "北"/.test(read("assets/demos.js")), "格仔內容唔再寫死「東／北」（一律 E／N）");
/* 鍵盤調位＝真實使用者路徑（jsdom 冇 pointer 事件，用 ←→ 驗同一個 moveChip） */
const pKey = (node, key) => node.dispatchEvent(new node.ownerDocument.defaultView.KeyboardEvent("keydown",
  { key, bubbles: true, cancelable: true }));
pKey(pChips()[0], "ArrowRight");
ok(pPoly().getAttribute("data-seq") === "NEENENE", "按 → 把第 1 格移到第 2 位（N E E N E N E）");
ok(/2 \/ 35/.test(demoP.querySelector(".demo-count").textContent), "新次序＝新路線，計數加到 2 / 35");
ok(pChips()[0].textContent === "N" && pChips()[1].textContent === "E", "格仔文字跟住次序更新");
pKey(pChips()[1], "ArrowLeft");
ok(pPoly().getAttribute("data-seq") === "ENENENE" && /2 \/ 35/.test(demoP.querySelector(".demo-count").textContent),
  "移返原位：路線變回 ENENENE，但同一條路線唔會重複計（仍然 2 / 35）");
ok(Array.from(pChips()).filter((c) => c.textContent === "E").length === 4 &&
  Array.from(pChips()).filter((c) => c.textContent === "N").length === 3,
  "無論點調位，永遠保持 4 個 E、3 個 N（一定合法）");
/* 真正嘅拖曳（pointer）：jsdom 冇佈局，這裡假造每格位置，驗同一段拖動邏輯
   （真實瀏覽器另有 headless Chrome 驗證，見 docs/UI-DESIGN-HANDOFF.md） */
const pRow = demoP.querySelector(".path-steps");
const pSlot = (i) => ({ left: i * 34 + 2, top: 0, right: i * 34 + 32, bottom: 30, width: 30, height: 30 });
pRow.getBoundingClientRect = () => ({ left: 0, top: 0, right: 238, bottom: 30, width: 238, height: 30 });
Array.from(pChips()).forEach((c, i) => { c.getBoundingClientRect = () => pSlot(i); });
const pMv = (target, type, i, y) => {
  const r = pSlot(i);
  target.dispatchEvent(new (target.ownerDocument.defaultView.MouseEvent)(type,
    { clientX: r.left + 15, clientY: y == null ? 15 : y, bubbles: true, cancelable: true }));
};
pMv(pChips()[0], "pointerdown", 0);
ok(pRow.classList.contains("dragging") && pPoly().classList.contains("no-draw"),
  "開始拖：加了 dragging，並停用畫線動畫（跟住手指即時更新）");
pMv(pRow, "pointermove", 3);
ok(pPoly().getAttribute("data-seq") === "NENEENE",
  "拖第 1 格到第 4 位（E N E N E N E → N E N E E N E）");
ok(/3 \/ 35/.test(demoP.querySelector(".demo-count").textContent), "拖出新路線 → 3 / 35");
const pSeqBeforeFar = pPoly().getAttribute("data-seq");
pMv(pRow, "pointermove", 3, 400);
ok(pPoly().getAttribute("data-seq") === pSeqBeforeFar, "拖到遠離整行（y=400）唔會亂跳");
pMv(pRow, "pointerup", 3);
ok(!pRow.classList.contains("dragging") && !pPoly().classList.contains("no-draw"), "放手後還原狀態");
pBtns[1].click();
ok(demoP.getAttribute("data-step") === "2", "第 3 步：可以自己拖路線");
ok(/3 \/ 35/.test(demoP.querySelector(".demo-count").textContent), "已找到路線繼續累計（3 / 35）");
pKey(pChips()[0], "ArrowRight");
ok(pPoly().getAttribute("data-seq") === "ENNEENE" && /4 \/ 35/.test(demoP.querySelector(".demo-count").textContent),
  "第 3 步仍然可以調位，再多一條路線（4 / 35）");
pBtns[1].click();
ok(demoP.getAttribute("data-step") === "3" &&
  /C\(7,3\)/.test(demoP.querySelector(".demo-eq").textContent), "第 4 步：C(7,4) = C(7,3) = 35");
ok(/7 × 6 × 5 × 4 = 840/.test(demoP.querySelector(".demo-eq").textContent) &&
  /840 ÷ 4! = 35/.test(demoP.querySelector(".demo-eq").textContent),
  "下圖有數字例子（7 × 6 × 5 × 4 = 840 → ÷ 4! = 35，同其他示範一致）");
/* 英文模式（真 CSS 驗證）：步驟格一律 E／N，唔會殘留中文「東／北」
   （示範頁的掛載在 inline script；jsdom 唔會行 inline script，所以這裡照做一次） */
const pEn = bootCss("demos/path.html", "?step=1");
pEn.ctx.window.S5A_DEMO.path(pEn.$("#demo-slot"), { step: 1 });
pEn.doc.body.setAttribute("data-lang", "en");
const pEnSel = '.demo[data-demo="path"]';
const pEnChips = pEn.$$(pEnSel + " .pstep");
ok(cssDisp(pEn, pEnSel + " .pstep") !== "none", "英文模式：步驟格仍然顯示");
ok(pEnChips.length === 7 && pEnChips.every((c) => /^[EN]$/.test(c.textContent)),
  "英文模式：7 格只有 E／N（唔會顯示東／北）");
ok(cssDisp(pEn, pEnSel + " .l-zh") === "none" && cssDisp(pEn, pEnSel + " .l-en") !== "none",
  "英文模式：中文說明收起、英文說明顯示");
const pEnCount = pEn.$(pEnSel + " .demo-count");
ok(!!pEnCount && /Paths found/.test(pEnCount.textContent) && /1 \/ 35/.test(pEnCount.textContent),
  "英文模式：計數行用英文（Paths found 1 / 35）");
ok(/4 步向東、3 步向北/.test(read("data/src/ch17-3.json")), "路徑卡正文已加入 4 東 3 北的例子");

/* ── 至少／至多示範：反面計數 ──────────────────────────────────────────── */
const demoX = p173Overview.$('.demo[data-demo="complement"]');
ok(!!demoX, "至少／至多卡有互動示範");
ok(demoX.querySelectorAll(".pdot").length === 13 &&
  demoX.querySelectorAll(".pdot-boy").length === 6 &&
  demoX.querySelectorAll(".pdot-girl").length === 7, "舞台上 6 男 7 女共 13 點");
const xBtns = demoX.querySelectorAll(".demo-ctrl .btn");
xBtns[1].click();
ok(demoX.getAttribute("data-step") === "1" && demoX.querySelectorAll(".case-row").length === 4,
  "第 2 步：直接分類 4 個 case");
ok(/1260/.test(demoX.querySelector(".case-sum").textContent), "4 個 case 合共 1260");
demoX.querySelector('[data-case="d1"]').click();
ok(demoX.querySelector('[data-case="d1"]').classList.contains("case-on") &&
  demoX.querySelectorAll(".pdot-on").length === 5, "點 case → 亮起該 5 人（1 男 4 女）");
demoX.querySelector('[data-case="d1"]').click();
ok(demoX.querySelectorAll(".pdot-on").length === 0, "再點一次取消標示");
xBtns[1].click();
ok(demoX.getAttribute("data-step") === "2" && demoX.querySelectorAll(".case-row").length === 2,
  "第 3 步：反面只有 2 個唔合法 case");
ok(/27/.test(demoX.querySelector(".case-sum").textContent), "全男 6 + 全女 21 = 27");
ok(/1287/.test(demoX.querySelector(".demo-eq").textContent) &&
  demoX.querySelector(".eq-total .eq").textContent === "1260", "1287 − 6 − 21 = 1260");
xBtns[1].click();
ok(demoX.getAttribute("data-step") === "3" &&
  /唔可以/.test(demoX.querySelector(".demo-guide").textContent), "第 4 步提醒唔可以用 anchor-first 重複計");
const p173Sc = boot("quiz.html", "?c=ch17-3&p=5");
ok(!!p173Sc.$('.q-card[data-qid="ch17-3-sc"]') && p173Sc.$$(".tf-item").length === 6,
  "17.3 Section Check 有 6 個互動判斷項");
const p173Q25 = boot("quiz.html", "?c=ch17-3&p=30", null, "show");
ok(!!p173Q25.$('.q-card[data-qid="ch17-3-l2-25"]') && /90/.test(p173Q25.$(".answer-box").textContent),
  "L2-25(b) 依次探訪的答案為 90");
ok(!/540/.test(p173Q25.$(".sol-card").textContent) && /6!/.test(p173Q25.$(".sol-card").textContent),
  "L2-25 只寫 90，並以 6!/(2!)^3 作驗算（不再提官方 540）");
const p173Q29 = boot("quiz.html", "?c=ch17-3&p=34", null, "show");
ok(!!p173Q29.$('.q-card[data-qid="ch17-3-sm-29"] .fig svg') &&
  /126/.test(p173Q29.$(".answer-box").textContent) && /60/.test(p173Q29.$(".answer-box").textContent),
  "SMART Q29 顯示路徑圖及 126／60 答案");
const p173Last = boot("quiz.html", "?c=ch17-3&p=35");
ok(!!p173Last.$('.q-card[data-qid="ch17-3-ct-30"]'), "17.3 最後一頁是第 30 題跨課題");
const all173 = [];
for (let i = 1; i <= 35; i++) all173.push(boot("quiz.html", "?c=ch17-3&p=" + i, null, "show"));
ok(all173.every((t) => t.$$(".sol-card").length === 1 && t.$$(".sol-card .steps .step").length > 0),
  "17.3 每題都有逐步題解");
ok(all173.every((t) => !!t.$(".sol-card .tip") && t.$$(".sol-card .trap").length > 0),
  "17.3 每題都有技巧與常見錯誤");
ok(all173.every((t) => t.$$(".sol-card .hl").length > 0), "17.3 每題都顯示步驟重點框");
ok(all173.every((t) => !!t.$(".q-stem .l-zh") && !!t.$(".q-stem .l-en")),
  "17.3 所有題幹均有中英版本");

/* ── 6b. 測前溫習：第 17 章「17 測前溫習」（卷頭快測 ＋ 改編自 EPH WS22 的卷）── */
console.log("\n== 第 17 章 · 17 測前溫習（測驗頁）==");
const tPart = INDEX.parts.find((p) => p.id === "ch17-test");
ok(!!tPart && tPart.group === "quiz" && tPart.kind.zh === "測前溫習" &&
  /第 17 章/.test(tPart.unit.zh),
  "首頁「測驗檢討」有「17 測前溫習」，unit 標明第 17 章");
ok(tPart.stats.questions === 15 && tPart.stats.marks === 35 && tPart.meta.marks === 35 &&
  tPart.meta.sections.map((s) => s.marks).join("+") === "5+8+22",
  "17 測前溫習：15 題 35 分（快測 5 分 ＋ 甲部 8 分 ＋ 乙部 22 分）");
ok(/WS22/.test(tPart.source.zh) && /WS22/.test(tPart.source.en) &&
  /快測/.test(tPart.source.zh),
  "課題註明來源：卷頭 5 題快測 ＋ EPH WS22 工作紙與官方答案");

const T_JS = read("data/ch17-test.js");
const T_DATA = JSON.parse(T_JS.slice(T_JS.indexOf("{"), T_JS.lastIndexOf("}") + 1));
const T_QS = T_DATA.sections.reduce((a, s) => a.concat(s.questions || []), []);
const T_MC = T_QS.filter((q) => q.type === "mc" && !q.quick);
ok(T_DATA.sections.map((s) => s.id).join(",") === "Q,A,B" &&
  T_DATA.sections.map((s) => s.questions.length).join(",") === "5,4,6" &&
  T_DATA.sections[0].questions.every((q) => q.quick),
  "卷頭 Q 節 5 題全部係快測題，跟住甲部 4 題 MC、乙部 6 題長題");
ok(T_QS.slice(0, 4).map((q) => q.answer).join("") === "BABA" &&
  JSON.stringify(T_QS[4].answer) === '["A","B","C"]',
  "快測答案：Q1 B（24 360）、Q2 A（4060）、Q3 B、Q4 A；Q5 多選 A、B、C");
ok(T_MC.map((q) => q.answer).join("") === "CDAD",
  "甲部 4 題 MC 的答案＝C、D、A、D（48／10 010／34 902／75 354 180）");
ok(T_QS.filter((q) => q.type === "long").reduce((a, q) => a + q.marks, 0) === 22 &&
  T_QS.filter((q) => q.type === "long").map((q) => q.marks).join(",") === "3,3,4,5,3,4",
  "長題分數 3、3、4、5、3、4，合共 22 分");
const tTraps = T_MC.reduce((a, q, i) => a.concat(q.solution.traps.map((t) => ({ t, i }))), []);
ok(tTraps.length >= 2 && tTraps.every((x) =>
  x.t.opt && [].concat(T_MC[x.i].answer).indexOf(x.t.opt) < 0),
  "MC 陷阱都指向真實選項，而且不會指向正確答案");
ok(T_QS.filter((q) => q.type === "long").every((q) =>
  (q.solution.steps || []).length >= q.parts.length &&
  q.parts.reduce((a, pp) => a + pp.marks, 0) === q.marks),
  "長題：每題步驟不少於小問數，parts 分數加總＝題目分數");
/* 難度星號只得 3 顆：difficulty 大過 3 會令 "☆".repeat(3 - difficulty) 拋 RangeError */
ok(T_QS.every((q) => q.difficulty >= 1 && q.difficulty <= 3),
  "difficulty 只可以用 1–3（網站最多畫 3 顆星）");

const tOv = boot("quiz.html", "?c=ch17-test&p=0");
const tOvPg = tOv.$$("#pagenav .pg").length;
const tOvSec = tOv.$$("#pagenav .pg-sec").length;
const tOvKatex = tOv.$$(".katex-error").length;
ok(/17 測前溫習/.test((tOv.$("#quiz-name") || {}).textContent || "") &&
  tOvPg === 16 && tOvSec === 3 && tOvKatex === 0,
  "總覽頁顯示課題名「17 測前溫習」、15 題（＋總覽）、快測／甲部／乙部三個分隔、KaTeX 零錯誤（實際 " +
  tOvPg + " 頁／" + tOvSec + " 分隔／" + tOvKatex + " error）");
const tA1 = boot("quiz.html", "?c=ch17-test&p=6", null, "show");
ok(!!tA1.$('.q-card[data-qid="ch17-A1"]') && tA1.$$(".opt").length === 4 &&
  tA1.$$(".sol-card .trap").length === 2,
  "A1 渲染 MC 卡：4 個選項、2 個陷阱提示");
const tB4 = boot("quiz.html", "?c=ch17-test&p=13", null, "show");
ok(!!tB4.$('.q-card[data-qid="ch17-B4"]') && tB4.$$(".q-parts li").length === 2 &&
  tB4.$$(".sol-card .steps .step").length === 5 &&
  tB4.$$(".step .marking").length === 5 && tB4.$$(".sol-card .hl").length > 0,
  "B4（綑綁＋插空）：(a)(b) 兩小問、5 個步驟都有 (1M)/(1A) 分數同重點框");
const allT = [];
for (let i = 1; i <= 15; i++) allT.push(boot("quiz.html", "?c=ch17-test&p=" + i, null, "show"));
ok(allT.every((t) => t.$$(".sol-card .steps .step").length > 0 && !!t.$(".sol-card .tip")),
  "15 題都有逐步題解與「帶得走的技巧」");
ok(allT.every((t) => t.$$(".sol-card .trap").length > 0), "15 題都有常見錯誤提示");
ok(allT.every((t) => t.$$(".katex-error").length === 0 &&
  !!t.$(".q-stem .l-zh") && !!t.$(".q-stem .l-en")),
  "17 測前溫習全部 15 題 KaTeX 零錯誤，題幹全部中英對照");
ok(fs.existsSync("docs/worksheets/ch17-test-worksheet.docx") &&
  /data"?, ?"src|data\/src/.test(read("tools/make_worksheet_docx.py")) &&
  !fs.existsSync("docs/worksheets/ch17-qc-worksheet.docx"),
  "Word 工作紙已生成（docs/worksheets/ch17-test-worksheet.docx，15 題），由網站資料檔經 tools/make_worksheet_docx.py 產生");

/* ── 6b-1b. 拆句層（question.parse）：一句一句讀英文原題 ────────────────── */
console.log("\n== 拆句層（question.parse）==");
const tB1 = boot("quiz.html", "?c=ch17-test&p=10", null, "show");
const pBox = tB1.$(".parse-box");
ok(!!pBox && pBox.tagName === "DETAILS" && pBox.open === false,
  "B1 有拆句層，用 <details> 收起（預設合上，先自己讀題）");
ok(!!pBox && /拆句/.test(pBox.querySelector("summary").textContent) &&
  /Sentence by sentence/.test(pBox.querySelector("summary").textContent),
  "拆句層標題中英齊全");
const pHeads = tB1.$$(".parse-head");
ok(pHeads.length === 3 && /題幹/.test(pHeads[0].textContent) &&
  /\(a\)/.test(pHeads[1].textContent) && /\(b\)/.test(pHeads[2].textContent),
  "拆句層分 3 組：題幹 2 句 ＋ (a) ＋ (b)（順序跟資料）");
const pRows = tB1.$$(".parse-row");
ok(pRows.length === 4 && pRows.every((r) => r.querySelector(".parse-src") &&
  r.querySelector(".parse-zh") && r.querySelector(".parse-move")),
  "4 句拆句每行都有：英文原句、中文意思、這句要做的數學動作");
ok(tB1.$$(".parse-n").map((n) => n.textContent).join("") === "1211",
  "句號每組由 1 重新數起（題幹 1,2、(a) 1、(b) 1）");
ok(tB1.$$(".parse-step").length === 2 &&
  /題解第 1 步/.test(tB1.$$(".parse-step")[0].textContent) &&
  /題解第 2 步/.test(tB1.$$(".parse-step")[1].textContent),
  "(a) 指向題解第 1 步、(b) 指向第 2 步（重複計算那步）");
ok(tB1.$$(".parse-move .parse-move-v .l-en").length === 4 &&
  tB1.$$(".parse-move .parse-move-v .l-zh").length === 4,
  "「要做」中英兩版齊全（.parse-move-v 入面，唔會同「要做」標籤撈亂）");
ok(tB1.$$(".katex-error").length === 0 && !!tB1.$(".sol-card .steps .step"),
  "拆句層的 $ 數式渲染成功（KaTeX 零錯誤），題解照樣在下面");
ok(!!tB1.$(".parse-card") && pBox.closest(".card") === tB1.$(".parse-card") &&
  tB1.$(".parse-card") !== tB1.$(".q-card"),
  "拆句層是獨立卡片，不會混入題目卡");
ok(boot("quiz.html", "?c=ch17-test&p=11", null, "show").$(".parse-box") === null,
  "冇 parse 資料的題目不會出現空的拆句層");
ok(allT.every((t) => {
  const b = t.$(".parse-box");
  return !b || (b.open === false && t.$$(".parse-row").length > 0);
}),
  "全卷有拆句層的題目都係預設收起＋至少拆出一句（唔會出現空盒子）");
ok(/\.parse-box\s*>?\s*summary/.test(cssText) && /\.parse-row\b/.test(cssText) &&
  /\.parse-step\b/.test(cssText),
  "style.css 有拆句層樣式（summary／每行／步驟標籤）");

/* ── 6b-2. 卷頭快測（ch17-test 的 Q 節）：即時回饋／輸入／多選 ────────── */
console.log("\n== 第 17 章 · 17 測前溫習 · 卷頭快測（即時回饋／輸入／多選）==");
const QC_QS = T_QS.filter((q) => q.quick);
ok(QC_QS.map((q) => q.code).join(",") === "Q1,Q2,Q3,Q4,Q5" &&
  QC_QS.every((q) => q.marks === 1),
  "快測 5 題（Q1–Q5），每題 1 分，合共 5 分");
ok(QC_QS.every((q) => q.quick.mode === "submit") && QC_QS[4].quick.multi === true,
  "快測 5 題全部要按「提交答案」先出對錯（2026-10-16 老師指示：唔再三點即對）");
ok(QC_QS[2].quick.input.answer === "10080" && QC_QS[3].quick.input.answer === "14400",
  "Q3 輸入格答案 10080、Q4 輸入格答案 14400");
ok(QC_QS[4].quick.rows.map((r) => r.opt).join("") === "ABCD" &&
  QC_QS[4].quick.head.length === 3 && QC_QS[4].quick.rows[3].cells.length === 2,
  "Q5 表格有紅／藍／剔三欄，四行組合 (3,0)(2,1)(1,2)(0,3)");
ok(QC_QS.every((q) => (q.solution.steps || []).length >= 2 && !!q.solution.tip &&
  (q.solution.traps || []).length >= 1),
  "5 題都有逐步題解、技巧同常見錯誤");
ok(!/ch17-qc/.test(read("data/index.js")),
  "快測已經合併入 ch17-test（唔再有獨立課題 ch17-qc）");

/* ── 6b-3. 第 17 章測驗檢討（原卷第 1–11 題，官方題解）────────────────── */
console.log("\n== 第 17 章 · 測驗檢討（Chapter 17 Quiz Review）==");
const qPart = INDEX.parts.find((p) => p.id === "ch17-quiz");
ok(!!qPart && qPart.group === "quiz" && qPart.kind.zh === "測驗檢討" &&
  qPart.title.en === "Chapter 17 Quiz Review" && /第 17 章/.test(qPart.unit.zh),
  "首頁「測驗檢討」有「第 17 章 測驗檢討」（Chapter 17 Quiz Review）");
ok(qPart.stats.questions === 11 && qPart.stats.marks === 37 && qPart.stats.bonus === 3 &&
  qPart.stats.mc === 5 && qPart.stats.long === 6 && qPart.meta.marks === 37 &&
  qPart.meta.date === "15 / 10 / 2026" &&
  qPart.meta.sections.map((s) => s.marks).join("+") === "10+27",
  "第 17 章測驗檢討：11 題 37 分（甲部 10 分 ＋ 乙部 27 分）＋ 3 分加分題，卷面日期 15 / 10 / 2026");
ok(/2026-10-15/.test(qPart.source.zh) && /Chapter 17/.test(qPart.source.en),
  "課題註明來源：校本 Chapter Quiz 第 17 章（2026-10-15）＋ 官方題解");

const Q_JS = read("data/ch17-quiz.js");
const Q_DATA = JSON.parse(Q_JS.slice(Q_JS.indexOf("{"), Q_JS.lastIndexOf("}") + 1));
const Q_QS = Q_DATA.sections.reduce((a, s) => a.concat(s.questions || []), []);
const Q_MC = Q_QS.filter((q) => q.type === "mc");
const Q_LONG = Q_QS.filter((q) => q.type === "long" && !q.bonus);
const Q_BONUS = Q_QS.filter((q) => q.bonus);
ok(Q_DATA.sections.map((s) => s.id).join(",") === "A,B" &&
  Q_DATA.sections.map((s) => s.questions.length).join(",") === "5,6",
  "甲部 5 題 MC、乙部 5 條長題 ＋ 1 題加分題（共 11 題）");
ok(Q_MC.map((q) => q.answer).join("") === "CCABD" && Q_MC.every((q) => q.marks === 2),
  "甲部官方答案＝C、C、A、B、D（1106／720／4620／37 128／604 800，每題 2 分）");
ok(Q_LONG.map((q) => q.marks).join(",") === "4,4,8,4,7" &&
  Q_LONG.reduce((a, q) => a + q.marks, 0) === 27 &&
  Q_BONUS.length === 1 && Q_BONUS[0].marks === 3,
  "乙部長題 4、4、8、4、7（合共 27 分）＋ 3 分加分題（不分別計入 37 分）");
const qNorm = (id) => ((Q_QS.find((q) => q.id === id) || {}).answers || [])
  .map((a) => a.math.replace(/\\times/g, "×").replace(/[\\{},\s]/g, "")).join("|");
ok(qNorm("ch17-quiz-B1") === "4×4=16|(4-2)×(4-1)=2×3=6",
  "B1（商場出入口）：(a) 16、(b) 6");
ok(qNorm("ch17-quiz-B2") === "6!×2!=1440|7!-1440=3600",
  "B2（7 人拍照）：(a) 6! × 2! = 1 440（綑綁）、(b) 7! − 1440 = 3 600");
ok(qNorm("ch17-quiz-B3") ===
  "8!=40320|5!×P^6_3=14400|P^5_2×6!=14400|3!×5!=720",
  "B3（5 男 3 女演員）：40 320／5! × P(6,3)／P(5,2) × 6!／3! × 5! = 720");
ok(qNorm("ch17-quiz-B4") ===
  "C^10_1×C^9_2×C^7_3×C^4_4=12600|12600×4!=302400",
  "B4（10 人分 1／2／3／4 人組）：(a) C(10,1)C(9,2)C(7,3)C(4,4) = 12 600、(b) × 4! = 302 400");
ok(qNorm("ch17-quiz-B5") ===
  "C^8_2×C^8_2=28×28=784|C^5_1C^3_1×C^6_1C^2_1=15×12=180|" +
  "784-180-C^5_2C^2_2-C^3_2C^6_2=784-180-10-45=549",
  "B5（A／B 兩組各選 2 人）：784／180／549（反面扣走三種 2 男 2 女）");
ok(Q_LONG.find((q) => q.id === "ch17-quiz-B5").solution.alt.length === 1 &&
  /549/.test(Q_LONG.find((q) => q.id === "ch17-quiz-B5").solution.alt[0].zh),
  "B5 附「方法二 · 直接數六個情況」作進階／參考解法（549）");
ok(qNorm("ch17-quiz-bonus").indexOf("488864376") >= 0 &&
  qNorm("ch17-quiz-bonus").indexOf("11732745024") >= 0 &&
  Q_BONUS[0].answers[0].note.zh.indexOf("不同意") >= 0,
  "加分題：不同意聲稱的 11 732 745 024，正確是 488 864 376（÷ 4!）");
const qMarkSum = (q) => (q.solution.steps || []).reduce((a, s) =>
  a + ((s.marking || "").match(/\d*[MA]/g) || [])
    .reduce((b, t) => b + (parseInt(t, 10) || 1), 0), 0);
ok(Q_LONG.concat(Q_BONUS).every((q) => qMarkSum(q) === q.marks &&
  q.parts.reduce((a, pp) => a + pp.marks, 0) === q.marks),
  "長題與加分題：parts 分數加總、steps 的 (1M)/(1A) 加總都＝題目分數");
ok(Q_QS.every((q) => q.difficulty >= 1 && q.difficulty <= 3),
  "第 17 章測驗檢討：difficulty 都在 1–3");
ok(/原卷第 6 至 10 題/.test(Q_DATA.introSteps[0].zh) &&
  /A1–A5/.test(Q_DATA.introSteps[1].zh),
  "總覽步驟寫明網站題號與原卷題號的對應（A1–A5／B1–B5／Bonus）");

const qOv = boot("quiz.html", "?c=ch17-quiz&p=0");
ok(/第 17 章 測驗檢討/.test((qOv.$("#quiz-name") || {}).textContent || "") &&
  qOv.$$("#pagenav .pg").length === 12 && qOv.$$("#pagenav .pg-sec").length === 2 &&
  qOv.$$(".katex-error").length === 0,
  "第 17 章測驗檢討總覽：11 題（＋總覽）、甲／乙部兩個分隔、KaTeX 零錯誤");
ok(qOv.$$(".how-paper .how-row").length === Q_DATA.introSteps.length &&
  qOv.$$(".how-paper .how-row .l-en").length === Q_DATA.introSteps.length,
  "總覽頁以編號步驟列「點做這份卷」（" + Q_DATA.introSteps.length + " 步，中英齊全）");
const qHow = qOv.$(".how-paper");
ok(!!qHow && qHow.tagName === "DETAILS" && qHow.open === false &&
  !!qHow.previousElementSibling && qHow.previousElementSibling.classList.contains("start-row") &&
  !!qHow.previousElementSibling.querySelector(".btn-primary"),
  "總覽頁的開始按鈕在用法之前，用法收在預設收起的 details");
const qA1 = boot("quiz.html", "?c=ch17-quiz&p=1", null, "show");
ok(!!qA1.$('.q-card[data-qid="ch17-quiz-A1"]') && qA1.$$(".opt").length === 4 &&
  qA1.$$(".sol-card .trap").length === 3,
  "A1（至少兩個藍球）渲染 MC 卡：4 個選項、3 個「為甚麼會選錯」");
const qB5 = boot("quiz.html", "?c=ch17-quiz&p=10", null, "show");
ok(!!qB5.$('.q-card[data-qid="ch17-quiz-B5"]') && qB5.$$(".q-parts li").length === 3 &&
  qB5.$$(".sol-card .steps .step").length === 7 &&
  qB5.$$(".step .marking").length === 7 && qB5.$$(".sol-card .alt-box").length === 1,
  "B5 渲染：(a)(b)(c) 三個小問、7 個步驟（都有分數）、1 個參考解法摺疊");
const qBonus = boot("quiz.html", "?c=ch17-quiz&p=11", null, "show");
ok(!!qBonus.$('.q-card[data-qid="ch17-quiz-bonus"]') && qBonus.$$(".q-bonus").length === 1,
  "加分題一頁，卡頭顯示「加分題」標籤");
const qAll = [];
for (let i = 1; i <= 11; i++) qAll.push(boot("quiz.html", "?c=ch17-quiz&p=" + i, null, "show"));
ok(qAll.every((t) => t.$$(".sol-card .steps .step").length > 0 &&
  !!t.$(".sol-card .tip") && t.$$(".sol-card .trap").length > 0),
  "11 題都有逐步題解、「帶得走的技巧」與常見錯誤提示");
ok(qAll.every((t) => t.$$(".katex-error").length === 0 &&
  !!t.$(".q-stem .l-zh") && !!t.$(".q-stem .l-en") &&
  !/\$/.test(t.$(".q-stem").textContent)),
  "第 17 章測驗檢討全部 11 題 KaTeX 零錯誤，題幹中英對照且已渲染");
ok(qAll.every((t) => t.$$(".sol-card .hl").length > 0),
  "第 17 章測驗檢討每題都顯示步驟重點框（答案一眼睇到）");
ok(qAll.filter((t) => t.$$(".sol-card .traps").length > 0).length === 11 &&
  !/Chapter 10|第 10 章/.test(read("data/ch17-quiz.js")),
  "第 17 章測驗檢討只包含第 17 章內容（冇混入第 10 章）");

/* ── 6b-5. 全班集體誤區（2026-10 講評）：把本班真實錯法寫入「常見錯誤」── */
console.log("\n== 第 17 章測驗檢討 · 全班集體誤區（講評跟進）==");
const qz = (code) => Q_QS.filter((q) => q.code === code)[0] || {};
const qzTraps = (code) => (qz(code).solution || {}).traps || [];
const qzText = (code) => JSON.stringify(qzTraps(code));
ok(qzTraps("B1").length === 5 && /4! = 24/.test(qzText("B1")) && /256/.test(qzText("B1")),
  "Q6(a) 可重複選擇：補上「當作排次序 4! = 24／C(4,2) = 6」與「當成四步 4×4×4×4 = 256」");
ok(/畫對/.test(qzText("A2")),
  "Q2 視覺化→算式斷層：點明「畫對了兩排線，落計數機卻按 8!」");
ok(qzTraps("B3").length === 8 && /欽點/.test(qzText("B3")) && /綑綁/.test(qzText("B3")) &&
  /respectively/.test(qzText("B3")),
  "Q8 特定對象 vs 任選、固定位置：補上 2!×6!、2!×7!、respectively、多乘 8!/C(8,3)");
ok(qzTraps("B4").length === 5 && /385/.test(qzText("B4")) && /210/.test(qzText("B4")) &&
  /302400/.test(qzText("B4")),
  "Q9 連續抽取不放回：(a) 補上「每次都由 10 人重新抽 385」與「只看見 4 和 10 → C(10,4) = 210」，(b) 補上「只答 4! = 24／4 × 4 = 16」");
ok(qzTraps("B5").length === 7 && /邊界/.test(qzText("B5")) && /208/.test(qzText("B5")) &&
  /用加號/.test(qzText("B5")),
  "Q10 組別邊界／加乘：補上「合併 A、B 兩組」、「13 × 16 = 208」與 (a) 加號 56");
/* 常見錯誤的次序（2026-10-16 老師指示）：長題 (a)→(b)→(c)、MC A→B→C→D */
const trapToken = (t) => {
  const m = (t.label || "").match(/^\(([a-z])\)/);
  if (m) return m[1];
  return /^[A-Z]$/.test(t.opt || "") ? t.opt : "";
};
ok(Q_QS.every((q) => {
  const seq = (q.solution.traps || []).map(trapToken).filter(Boolean);
  return seq.join("") === seq.slice().sort().join("");
}),
  "全份卷的常見錯誤都按小題 (a)→(b)→(c)／選項 A→B→C→D 排好（build.py S18 把關）");
const b5Labs = qB5.$$(".sol-card .trap > b").map((b) => (b.textContent.match(/^\s*\(([a-z])\)/) || [])[1]);
ok(b5Labs.join("") === "aabcccc",
  "Q10 頁面顯示的常見錯誤次序 = (a)(a)(b)(c)(c)(c)(c)（實際 " + b5Labs.join("") + "）");
ok(/525/.test(qzText("Bonus")),
  "加分題 Q11：點出「第 9 題那種都除 4! 會錯得 525」，與本題必須除 4! 對比");
ok(!/學號|座號|班別/.test(read("data/src/ch17-quiz.json")) && !/學號/.test(Q_JS),
  "誤區只寫做法，冇寫學號等個人資料（符合內容規則：不標籤學生）");
ok([["A2", 2, 3], ["B1", 6, 5], ["B3", 8, 8], ["B4", 9, 5], ["B5", 10, 7], ["bonus", 11, 3]]
  .every(([c, p, n]) => {
    const t = boot("quiz.html", "?c=ch17-quiz&p=" + p, null, "show");
    return !!t.$('.q-card[data-qid="ch17-quiz-' + c + '"]') &&
      t.$$(".sol-card .trap").length === n && t.$$(".sol-card .trap .l-en").length === n * 2 &&
      t.$$(".katex-error").length === 0;
  }),
  "六題的補充誤區都在頁面渲染（中英齊全、KaTeX 零錯誤）");

/* Q7(b)（長題「不相鄰」）除了反面，仲要教插空法（老師 2026-10 指示） */
const b2AltSrc = JSON.stringify((qz("B2").solution || {}).alt || []);
ok(b2AltSrc.indexOf("插空法") >= 0 && b2AltSrc.indexOf("P^6_2") >= 0 &&
  b2AltSrc.indexOf("3600") >= 0 && b2AltSrc.indexOf("C^6_2") < 0,
  "Q7(b) 的插空法寫在 solution.alt：$5! \\times P^6_2 = 120 \\times 30 = 3600$（空隙有先後 → 用 P 不用 C）");
const qB2 = boot("quiz.html", "?c=ch17-quiz&p=7", null, "show");
const b2Alt = qB2.$(".sol-card .alt-box");
ok(!!b2Alt && b2Alt.tagName === "DETAILS" && b2Alt.open === false &&
  /插空法/.test(b2Alt.textContent) && /3600/.test(b2Alt.textContent) &&
  b2Alt.querySelectorAll("br").length >= 1 && qB2.$$(".katex-error").length === 0 &&
  !!qB2.$(".sol-card .alt-box .l-en"),
  "Q7(b) 頁面顯示「另一個做法（參考）」摺疊區（預設收起、有分段、中英齊全、KaTeX 零錯誤）");

/* ── 總覽頁可讀性：引言一句摘要 ＋ 編號步驟（唔再係一大段）────────────── */
console.log("\n== 總覽頁引言（摘要 ＋ 編號步驟）==");
ok(T_DATA.introSteps && T_DATA.introSteps.length === 4 &&
  T_DATA.intro.zh.length < 80 && T_DATA.intro.en.length < 200 &&
  T_DATA.introSteps.every((s) => s.zh && s.en),
  "17 測前溫習：intro 收成一句摘要，內容搬去做 4 條 introSteps");
const tHow = tOv.$(".how-paper");
const howAll = (sel) => Array.prototype.slice.call(tHow.querySelectorAll(sel));
ok(!!tHow && howAll(".how-row").length === 4 &&
  howAll(".how-n").map((n) => n.textContent).join("") === "1234" &&
  /點做這份卷/.test(tHow.querySelector(".how-label").textContent),
  "總覽頁渲染「點做這份卷」編號清單（4 步，1–4 編號）");
ok(howAll(".how-t .l-zh").length === 4 && howAll(".how-t .l-en").length === 4 &&
  howAll(".katex-error").length === 0 &&
  /即刻知對錯/.test(tHow.textContent),
  "每一步都有中英兩行，數式冇 KaTeX 錯誤");
ok(/Quick Check/.test(tOv.$("#quiz-name").textContent),
  "課題名係短句「快測 ＋ 精選題」，唔再霸成一大段");
/* 每個課題都用同一個機制（build.py S16 會警告長引言，所以資料必須齊） */
const allParts = INDEX.parts.filter((p) => p.dataFile);
ok(allParts.every((p) => {
  const f = read(p.dataFile);
  const d = JSON.parse(f.slice(f.indexOf("{"), f.lastIndexOf("}") + 1));
  return (d.introSteps || []).length >= 2 &&
    (d.intro.zh || "").length < 200 && (d.intro.en || "").length < 200;
}), "全部課題（" + allParts.length + " 個）都有 introSteps，intro 都短過 200 字");
ok(/How to work through this paper/.test(read("tools/make_worksheet_docx.py")),
  "Word 工作紙都會列印「How to work through this paper」編號步驟");

const qcAll = [];
for (let i = 1; i <= 5; i++) qcAll.push(boot("quiz.html", "?c=ch17-test&p=" + i, null, "show"));
ok(qcAll.every((t) => t.$$(".katex-error").length === 0 &&
  t.$$(".sol-card .steps .step").length >= 2 && !!t.$(".sol-card .tip") &&
  !!t.$(".q-stem .l-zh") && !!t.$(".q-stem .l-en")),
  "卷頭快測 5 題 KaTeX 零錯誤，全部有題解、技巧同中英題幹");
ok(/A, B, C/.test(qcAll[4].$(".answer-box").textContent),
  "Q5 多選答案在答案欄顯示為 A, B, C");

const qcFb = (t) => {
  const n = t.$("[data-feedback]");
  return n ? n.getAttribute("data-feedback") : null;
};
const qcSub = (t) => t.$("[data-quick-submit]");
const qcType = (t, v) => {
  const n = t.$("[data-quick-input]");
  n.value = v;
  n.dispatchEvent(new (t.ctx.window.Event)("input", { bubbles: true }));
};

/* Q1：揀選項之後要按提交才對答案 */
const qc1 = boot("quiz.html", "?c=ch17-test&p=1");
ok(qc1.$$(".opt").length === 4 && !!qcSub(qc1) && qcSub(qc1).disabled === true &&
  !qc1.$("[data-quick-input]") && !qcFb(qc1),
  "Q1 渲染 4 個選項 ＋ 提交按鈕（未揀之前停用、未有任何回饋）");
qc1.$('.opt[data-opt="A"]').click();
ok(!qcFb(qc1) && !qc1.$(".opt[disabled]"),
  "Q1 揀 A 但未提交：唔會出對錯，亦未鎖住");
qcSub(qc1).click();
ok(qcFb(qc1) === "bad" && !qc1.$('.opt[data-opt="A"]').disabled && !qc1.$(".opt[disabled]"),
  "Q1 提交 A：顯示「唔啱」，而且可以再揀");
qc1.$('.opt[data-opt="B"]').click();
qcSub(qc1).click();
ok(qcFb(qc1) === "ok" && qc1.$('.opt[data-opt="B"]').classList.contains("correct") &&
  qc1.$$(".opt[disabled]").length === 4,
  "Q1 改揀 B 再提交：顯示正確並鎖住四個選項");
/* Q2：同一組選項，答案反轉（排列 vs 組合） */
const qc2 = boot("quiz.html", "?c=ch17-test&p=2");
qc2.$('.opt[data-opt="A"]').click();
ok(!qcFb(qc2), "Q2 揀 A 未提交：仍然未出對錯");
qcSub(qc2).click();
ok(qcFb(qc2) === "ok", "Q2 提交 A（C³⁰）正確，與 Q1 分別在次序有冇分別");

/* Q3：揀方法 ＋ 填數，按提交先評 */
const qc3 = boot("quiz.html", "?c=ch17-test&p=3");
ok(!!qcSub(qc3) && !!qc3.$("[data-quick-input]") && qcSub(qc3).disabled === true &&
  qc3.$$(".opt").length === 2 && /排列方法數/.test(qc3.$(".quick-lab").textContent),
  "Q3 有輸入格同提交按鈕（未填時停用），方法選項只得 A／B 兩個");
qc3.$('.opt[data-opt="A"]').click();
ok(qcSub(qc3).disabled === false, "揀咗方法之後提交按鈕先解封");
qcType(qc3, "10 080");
qcSub(qc3).click();
ok(qcFb(qc3) === "bad" && /數量啱/.test(qc3.$(".feedback").textContent) &&
  qc3.$('.opt[data-opt="A"]').disabled === false,
  "Q3 數字啱（10 080 忽略空格）但方法錯：提示「數量啱，但用錯咗方法」，可以再試（實際 " +
  qcFb(qc3) + "／「" + qc3.$(".feedback").textContent.trim().slice(0, 24) + "」／A 停用=" +
  qc3.$('.opt[data-opt="A"]').disabled + "）");
qc3.$('.opt[data-opt="B"]').click();
qcType(qc3, "10080");
qcSub(qc3).click();
ok(qcFb(qc3) === "ok" && qc3.$$(".opt[disabled]").length === 2 &&
  qc3.$("[data-quick-input]").disabled === true,
  "Q3 再揀 B ＋ 填 10080：提交後顯示正確並鎖住（綑綁法 7!×2!）");

/* Q4：插空法 */
const qc4 = boot("quiz.html", "?c=ch17-test&p=4");
qc4.$('.opt[data-opt="B"]').click();
qcType(qc4, "1440");
qcSub(qc4).click();
ok(qcFb(qc4) === "bad" && /兩樣都未啱/.test(qc4.$(".feedback").textContent),
  "Q4 方法錯（應該插空法）＋ 數字錯：提示「兩樣都未啱」再試（實際 " +
  qcFb(qc4) + "／「" + (qc4.$(".feedback") || { textContent: "冇 feedback" }).textContent.trim().slice(0, 24) + "」）");
qc4.$('.opt[data-opt="A"]').click();
qcType(qc4, "14,400");
qcSub(qc4).click();
ok(qcFb(qc4) === "ok", "Q4 揀 A ＋ 填 14,400（忽略千分位逗號）：正確");

/* Q5：表格多選 */
const qc5 = boot("quiz.html", "?c=ch17-test&p=5");
ok(qc5.$$(".quick-grid tr").length === 5 && qc5.$$(".quick-grid th").length === 3 &&
  qc5.$$(".quick-grid .opt.cell").length === 4 && !qc5.$(".opts") && !!qcSub(qc5),
  "Q5 用紅／藍／剔表格（表頭 3 欄、4 行可剔格），唔係普通選項");
qc5.$('.opt.cell[data-opt="A"]').click();
qc5.$('.opt.cell[data-opt="C"]').click();
qcSub(qc5).click();
ok(qcFb(qc5) === "bad" && /再試一次/.test(qc5.$(".feedback").textContent) &&
  !/數量/.test(qc5.$(".feedback").textContent),
  "Q5 只剔 A、C → 錯；純多選題唔會講「數字」，只提示再試一次");
["A", "B", "C"].forEach((L) => qc5.$('.opt.cell[data-opt="' + L + '"]').click());
qcSub(qc5).click();
ok(qcFb(qc5) === "ok" && qc5.$$(".opt.cell.correct").length === 3 &&
  qc5.$$(".opt.cell[disabled]").length === 4,
  "Q5 剔齊 A、B、C：顯示正確，D 唔會被當成答案，全部格鎖住");

ok(fs.existsSync("docs/worksheets/ch17-test-worksheet.docx") &&
  !/["']zh["']/.test(read("tools/make_worksheet_docx.py")),
  "工作紙生成器完全冇讀 zh 欄（工作紙全英，唔中英對照）");

/* ── 6b-4. 長題：輸入答案核對（answers[].input，build.py S19）────────────── */
console.log("\n== 長題 · 輸入答案核對（17 課全開）==");
const ansSub = (t) => t.$("[data-ans-submit]");
const ansType = (t, i, v) => {
  const n = t.$$(".ans-input")[i];
  n.value = v;
  n.dispatchEvent(new (t.ctx.window.Event)("input", { bubbles: true }));
};
ok(["ch17-1", "ch17-2", "ch17-3", "ch17-test", "ch17-quiz"].every(
  (pid) => (INDEX.parts.filter((p) => p.id === pid)[0] || {}).answerInput === true),
  "17 課五個課題都開了 answerInput（長題最後要輸入答案核對）");
ok(T_QS.filter((q) => q.type === "long").every((q) =>
  (q.answers || []).length > 0 &&
  q.answers.every((a) => a.input === null || typeof a.input === "string")),
  "17 測前溫習：全部長題的 answers 都有可核對的 input（build.py 自動抽出）");
const tB1i = boot("quiz.html", "?c=ch17-test&p=10", null, "hide");
ok(tB1i.$$(".ans-row").length === 2 && ansSub(tB1i).disabled === true &&
  tB1i.$$(".ans-row .ans-part").map((n) => n.textContent).join("") === "(a)(b)" &&
  !tB1i.$("[data-feedback]"),
  "B1（扑克牌）：兩個小題各一格，未填時提交停用、未有回饋");
ansType(tB1i, 0, "12");
ok(ansSub(tB1i).disabled === false, "填了第 1 格之後提交按鈕解封");
ansType(tB1i, 1, "16");
ansSub(tB1i).click();
ok(tB1i.$$(".ans-row.ok").length === 2 && tB1i.$$(".ans-mark")[0].textContent === "✓" &&
  tB1i.$$(".ans-input[disabled]").length === 2 && qcFb(tB1i) === "ok" &&
  !!tB1i.$("#pagenav .pg.done"),
  "B1 填 12／16：兩格都對（✓、鎖住輸入格、頁碼標已掌握）");
const tB2i = boot("quiz.html", "?c=ch17-test&p=11", null, "hide");
ansType(tB2i, 0, "12345");
ansSub(tB2i).click();
ok(tB2i.$$(".ans-row.bad").length === 1 && tB2i.$$(".ans-mark")[0].textContent === "✗" &&
  tB2i.$$(".ans-input[disabled]").length === 0 && qcFb(tB2i) === "bad",
  "B2 第 1 格填錯：標 ✗ 提示再試，輸入格唔會鎖住");
ansType(tB2i, 0, "362 880");
ansSub(tB2i).click();
ok(tB2i.$$(".ans-row.ok").length === 1 && tB2i.$$(".ans-row.bad").length === 0 &&
  qcFb(tB2i) === "bad",
  "B2 改成 362 880（空格唔計）轉 ✓；第 2 格未填，成題仍未算完成");
/* 2026-10-16 老師指示：提交完唔可以變灰 —— 要可以再按，重新核對一次 */
const tB1a = boot("quiz.html", "?c=ch17-test&p=10", null, "hide");
ansType(tB1a, 0, "12");
ansSub(tB1a).click();
ok(tB1a.$$(".ans-row.ok").length === 1 && tB1a.$$(".ans-input[disabled]").length === 1 &&
  ansSub(tB1a).disabled === false && qcFb(tB1a) === "bad",
  "B1 只填 (a)：提交後 (a) 轉 ✓，提交按鈕仍然可以按（唔會變灰）");
ansSub(tB1a).click();
ok(ansSub(tB1a).disabled === false && tB1a.$$(".ans-mark")[1].textContent === "" &&
  /先填答案/.test(tB1a.$(".feedback").textContent) && qcFb(tB1a) === "bad",
  "再按一次（冇填新答案）：重新核對；(b) 未填唔會誤標 ✗，改為提示先填答案");
ansType(tB1a, 1, "16");
ansSub(tB1a).click();
ok(tB1a.$$(".ans-row.ok").length === 2 && qcFb(tB1a) === "ok" &&
  !!tB1a.$("#pagenav .pg.done"),
  "補填 (b) 16 再提交：兩格都 ✓，成題完成");
const tB1r = boot("quiz.html", "?c=ch17-test&p=10",
  JSON.stringify({ done: {}, picked: {}, hints: {}, tf: {}, ans: { "ch17-B1/(a)": "12" } }),
  "hide");
ok(tB1r.$$(".ans-input")[0].value === "12" && ansSub(tB1r).disabled === false &&
  !tB1r.$("[data-feedback]"),
  "重開同樣一題（進度已存 (a) 的答案）：提交按鈕一樣可以按，未核對過就冇回饋");
const ce1i = boot("quiz.html", "?c=ch17-1&p=1", null, "hide");
ok(ce1i.$$(".ans-input").length === 2 && /輸入答案核對/.test(ce1i.$(".ans-card").textContent),
  "17.1 CE1（兩小題）一樣有輸入答案卡");
ansType(ce1i, 0, "９０");        // 全形數字
ansType(ce1i, 1, "75");
ansSub(ce1i).click();
ok(ce1i.$$(".ans-row.ok").length === 2,
  "17.1 CE1 填「９０」（全形）／75 都當正確（自動轉半形）");
ok(!boot("quiz.html", "?c=ch17-test&p=6", null, "hide").$(".ans-card"),
  "MC 題（A1）唔會有輸入答案卡，只靠揀選項");
ok(boot("quiz.html", "?c=ch18-1&p=1", null, "hide").$(".ans-card") === null,
  "未開 answerInput 的課題（18.1）維持原狀，唔會有輸入卡");

/* ── 6b-6. 第 18 章 18.2／18.3／18.4 開輸入答案核對（2026-10-16）────────────
   18.1 係集合題，答案唔係數字，所以唔開。 ─────────────────────────────── */
console.log("\n== 第 18 章 · 輸入答案核對（18.2／18.3／18.4）==");
const c18data = {};
["ch18-2", "ch18-3", "ch18-4"].forEach((pid) => {
  const js = read("data/" + pid + ".js");
  c18data[pid] = JSON.parse(js.slice(js.indexOf("{"), js.lastIndexOf("}") + 1));
});
const c18long = Object.keys(c18data).reduce((all, pid) => all.concat(
  c18data[pid].sections.reduce((a, s) => a.concat(s.questions || []), [])), [])
  .filter((q) => q.type === "long");
ok(["ch18-2", "ch18-3", "ch18-4"].every(
  (pid) => (INDEX.parts.filter((p) => p.id === pid)[0] || {}).answerInput === true) &&
  !(INDEX.parts.filter((p) => p.id === "ch18-1")[0] || {}).answerInput,
  "18.2／18.3／18.4 開了 answerInput，18.1（集合）冇開");
ok(c18long.length === 127 && c18long.every((q) =>
  (q.answers || []).length === (q.parts || []).length &&
  q.answers.every((a) => a.input === null || typeof a.input === "string")),
  "18 章三節 127 條長題：answers 與 parts 一對一，每個答案都有 input（或明寫 null）");
ok(boot("quiz.html", "?c=ch18-4&p=36", null, "hide").$(".ans-card") === null,
  "18.4 SM 31（答案係 \\frac{n}{2^n}）三小題都寫了 null → 冇輸入卡");
const c3sm = boot("quiz.html", "?c=ch18-3&p=50", null, "hide");
ok(c3sm.$$(".ans-row").length === 1 && c3sm.$$(".ans-part")[0].textContent === "(a)",
  "18.3 Q45 只有 (a) 有輸入格（(b) 係判斷＋比較式，寫了 null）");
const c3e1 = boot("quiz.html", "?c=ch18-3&p=1", null, "hide");
ok(c3e1.$$(".ans-row").length === 2 &&
  c3e1.$$(".ans-part").map((n) => n.textContent).join("") === "(a)(b)",
  "18.3 CE1 兩小題各一格");

/* 答案比對（2026-10-16）：字串相同 → 精確等值 → 準確至 3 位有效數字（整數要準確） */
const ansPass = (part, page, i, v) => {
  const t = boot("quiz.html", "?c=" + part + "&p=" + page, null, "hide");
  ansType(t, i, v);
  ansSub(t).click();
  return t.$$(".ans-row.ok").length >= 1;
};
ok(ansPass("ch18-3", 1, 0, "1/6") && ansPass("ch18-3", 1, 0, "2/12") &&
  ansPass("ch18-3", 1, 0, "0.167"),
  "18.3 CE1(a)＝1/6：1/6、2/12（等值未約簡）、0.167（3 位有效數字）都當對");
ok(!ansPass("ch18-3", 1, 0, "1/7") && !ansPass("ch18-3", 1, 0, "0.166") &&
  !ansPass("ch18-3", 1, 0, "0.17"),
  "18.3 CE1(a)：1/7、0.166（截尾）、0.17（只 2 位有效數字）都當錯");
ok(ansPass("ch18-2", 1, 0, "30/32") && ansPass("ch18-2", 1, 0, "0.938") &&
  !ansPass("ch18-2", 1, 0, "0.93"),
  "18.2 CE1(a)＝15/16：30/32（等值）、0.938（3 位有效數字）當對；0.93 當錯");
ok(ansPass("ch17-test", 10, 0, "12") && !ansPass("ch17-test", 10, 0, "12.04") &&
  !ansPass("ch17-test", 10, 0, "11.9"),
  "整數答案（17 測前 B1(a)＝12）要準確：12 對；12.04（3 位有效數字一樣）、11.9 都當錯");

/* ── 6b-6b. 第 18 章測驗檢討（ch18-quiz：官方試卷 ＋ 評分參考）──────────── */
console.log("\n== 第 18 章 · 測驗檢討（Chapter 18 Quiz Review）==");
const cqPart = INDEX.parts.find((p) => p.id === "ch18-quiz");
ok(!!cqPart && cqPart.group === "quiz" && cqPart.kind.zh === "測驗檢討" &&
  cqPart.title.en === "Chapter 18 Quiz Review" && /第 18 章/.test(cqPart.unit.zh) &&
  cqPart.answerInput === true,
  "第 18 章測驗檢討已上線（測驗檢討、開 answerInput）");
ok(cqPart.stats.questions === 11 && cqPart.stats.marks === 32 &&
  cqPart.stats.bonus === 3 &&
  cqPart.meta.sections.map((s) => s.marks).join("+") === "12+20",
  "第 18 章測驗檢討：11 題 32 分（甲 12 ＋ 乙 20）＋ 3 分加分題");
const CQ_JS = read("data/ch18-quiz.js");
const CQ_DATA = JSON.parse(CQ_JS.slice(CQ_JS.indexOf("{"), CQ_JS.lastIndexOf("}") + 1));
const CQ_QS = CQ_DATA.sections.reduce((a, s) => a.concat(s.questions || []), []);
const CQ_MC = CQ_QS.filter((q) => q.type === "mc");
const CQ_BONUS = CQ_QS.find((q) => q.bonus);
ok(CQ_BONUS.marks === 3 && CQ_BONUS.parts.map((p) => p.marks).join(",") === "1,2" &&
  CQ_BONUS.solution.steps[3].marking === "(1A)" &&
  CQ_BONUS.solution.steps[6].marking === "(1M)" &&
  CQ_BONUS.solution.steps[7].marking === "(1A)" &&
  /either the numerator 10\/21 or the denominator 11\/21 is correct/.test(CQ_BONUS.solution.steps[6].en),
  "Bonus: (a) 1A; (b) conditional-probability 1M with either numerator or denominator correct, plus final-answer 1A");
ok(CQ_DATA.sections.map((s) => s.id).join(",") === "A,B" &&
  CQ_DATA.sections.map((s) => s.questions.length).join(",") === "6,5",
  "甲部 6 題 MC、乙部 4 條長題 ＋ 1 題加分題（共 11 題）");
ok(CQ_MC.map((q) => q.answer).join("") === "DABACC" &&
  CQ_MC.every((q) => q.marks === 2),
  "甲部官方答案＝D、A、B、A、C、C（每題 2 分）");
ok(CQ_QS.filter((q) => q.type === "long").every((q) =>
  q.parts.reduce((a, p) => a + p.marks, 0) === q.marks &&
  q.answers.length === q.parts.length &&
  q.answers.every((a) => typeof a.input === "string" && a.input) &&
  (q.solution.steps || []).reduce((a, st) =>
    a + ((st.marking || "").match(/1[MA]/g) || []).length, 0) === q.marks),
  "長題：parts 分數加總＝題目分數、answers 與 parts 一對一、步驟分加總相符");
const cqOv = boot("quiz.html", "?c=ch18-quiz&p=0", null, "show");
ok(cqOv.$$("#pagenav .pg").length === 12 &&
  cqOv.$$("#pagenav .pg-sec").length === 2 &&
  cqOv.$$(".katex-error").length === 0,
  "第 18 章測驗檢討總覽：11 題（＋總覽）、甲／乙部兩個分隔、KaTeX 零錯誤");
ok(cqOv.$$(".how-paper .how-row").length === CQ_DATA.introSteps.length &&
  cqOv.$$(".how-paper .how-row .l-en").length === CQ_DATA.introSteps.length,
  "總覽渲染全部中英檢討步驟");
ok(CQ_QS.every((q) => (q.solution.steps || []).length > 0 &&
  !!q.solution.tip && (q.solution.traps || []).length > 0),
  "11 題資料層都有題解步驟、「帶得走的技巧」與常見錯誤");
const cqAll = [1, 7].map((p) =>
  boot("quiz.html", "?c=ch18-quiz&p=" + p, null, "show"));
ok(cqAll.every((t) => t.$$(".katex-error").length === 0 &&
  t.$$(".sol-card .steps .step").length > 0 && !!t.$(".sol-card .tip") &&
  t.$$(".sol-card .trap").length > 0 &&
  !!t.$(".q-stem .l-zh") && !!t.$(".q-stem .l-en")),
  "A1 與 B1 兩頁：逐步題解、技巧、常見錯誤、中英題幹、KaTeX 零錯誤");
const cqB2 = boot("quiz.html", "?c=ch18-quiz&p=8", null, "hide");
ok(cqB2.$$(".ans-row").length === 2 &&
  cqB2.$$(".ans-part").map((n) => n.textContent).join("") === "(a)(b)",
  "B2 兩小題各有一個輸入格");
ansType(cqB2, 0, "3/14");
ansType(cqB2, 1, "71/126");
ansSub(cqB2).click();
ok(cqB2.$$(".ans-row.ok").length === 2, "B2 輸入 3/14、71/126 都當正確");
const cqBonus = boot("quiz.html", "?c=ch18-quiz&p=11", null, "hide");
ansType(cqBonus, 1, "10/11");
ansSub(cqBonus).click();
ok(cqBonus.$$(".ans-row")[1].classList.contains("ok"),
  "加分題 (b) 輸入 10/11 當正確");

console.log("\n== Quiz 18 review: reading, feedback, retry and independent checks ==");
ok(CQ_QS.every((q) => q.review && q.review.prompts.length && q.review.check && q.parse.length),
  "Every original question has reading support, thinking prompts and a follow-up check");
ok(CQ_QS.filter((q) => q.review.visual).length === 6,
  "Six questions have labelled diagrams or tables");
const reviewA4 = boot("quiz.html", "?c=ch18-quiz&p=4", null, "hide");
ok(!!reviewA4.$(".review-original") && !reviewA4.$(".review-translation").open &&
  !reviewA4.$(".review-vocab").open && !reviewA4.$(".review-prompt").open,
  "English original is visible; translation, language support and thinking hints start collapsed");
const bilingual = reviewA4.$(".review-bilingual input");
bilingual.checked = true;
bilingual.dispatchEvent(new reviewA4.dom.window.Event("change"));
ok(reviewA4.$(".review-translation").open && reviewA4.store().reviewBilingual,
  "Full bilingual reading preference opens translations and is saved");
reviewA4.$('[data-opt="B"]').click(); reviewA4.$('[data-check]').click();
ok(/7 blue out of 15/.test(reviewA4.$(".review-target").textContent),
  "A4's first wrong answer gets feedback about changing cup counts");
reviewA4.$('[data-opt="C"]').click(); reviewA4.$('[data-check]').click();
ok(reviewA4.$$(".opt:disabled").length === 4 && !reviewA4.store().done["ch18-quiz-A4"],
  "Revealing the answer after two errors does not mark independent understanding");
reviewA4.$('[data-review-retry]').click();
ok(reviewA4.$$(".opt:disabled").length === 0 && reviewA4.$$(".step").length === 0,
  "Retry unlocks MC and hides worked steps");
reviewA4.$('[data-opt="A"]').click(); reviewA4.$('[data-check]').click();
ok(reviewA4.store().review["ch18-quiz-A4"].checked && !reviewA4.store().done["ch18-quiz-A4"],
  "Correct original answer records answer checking, not independent understanding");
const choose = reviewA4.$('.review-choice input[value="1"]');
choose.checked = true; choose.dispatchEvent(new reviewA4.dom.window.Event("change"));
reviewA4.$('[data-review-check]').click();
ok(reviewA4.$('[data-review-independent]').disabled,
  "A correct follow-up still needs explicit self-confirmation");
const attest = reviewA4.$('.review-attestation input');
attest.checked = true; attest.dispatchEvent(new reviewA4.dom.window.Event("change"));
reviewA4.$('[data-review-independent]').click();
ok(reviewA4.store().done["ch18-quiz-A4"] && reviewA4.store().review["ch18-quiz-A4"].reviewed,
  "Checked original + correct follow-up + self-confirmation records independent understanding");
const reviewRestored = boot("quiz.html", "?c=ch18-quiz&p=4", JSON.stringify(reviewA4.store()), "hide");
ok(reviewRestored.store().done["ch18-quiz-A4"] && /self-confirmed/.test(reviewRestored.$(".review-status").textContent),
  "Reviewed and independent states survive reloading");
reviewRestored.$('[data-review-retry]').click();
ok(!reviewRestored.store().done["ch18-quiz-A4"] && reviewRestored.store().review["ch18-quiz-A4"].reviewed,
  "Retry preserves reviewed status and clears independent completion");
const legacyReview = boot("quiz.html", "?c=ch18-quiz&p=1",
  JSON.stringify({ done: { "ch18-quiz-A1": true } }), "hide");
ok(!legacyReview.store().done["ch18-quiz-A1"] && legacyReview.store().review["ch18-quiz-A1"].reviewed,
  "Previous mastery records migrate to reviewed without claiming independent understanding");
const reviewB1 = boot("quiz.html", "?c=ch18-quiz&p=7", null, "hide");
for (const invalid of ["-0.14", "0.14%", "abc0.14", "1/0"]) {
  ansType(reviewB1, 0, invalid); ansSub(reviewB1).click();
  ok(!reviewB1.$$(".ans-row")[0].classList.contains("ok"), "Reject invalid probability: " + invalid);
}
ansType(reviewB1, 2, "0.5"); ansSub(reviewB1).click();
ok(/equally likely/.test(reviewB1.$(".review-answer-hint").textContent),
  "B1's 0.5 response gets targeted feedback about the biased die");
ansType(reviewB1, 0, "７/５０"); ansType(reviewB1, 1, "0.58"); ansType(reviewB1, 2, "0.42");
ansSub(reviewB1).click();
ok(reviewB1.$$(".ans-row.ok").length === 3 && reviewB1.store().review["ch18-quiz-B1"].checked &&
  !reviewB1.store().done["ch18-quiz-B1"] && !reviewB1.$(".review-answer-hint"),
  "Equivalent full-width fractions accepted; stale hints cleared; answer checking separate from mastery");
reviewB1.$('[data-review-retry]').click();
ok(reviewB1.$$(".ans-input").every((input) => !input.disabled && input.value === ""),
  "Long-question retry clears all input answers and unlocks them");

/* ── 6b-7. 統測乙部檢討（ut-review，2026-10-27）─────────────────────────
   來源：source/UT/Sample paper section B.pdf（乙部 9 題）
        ＋ source/UT/26-27s5math.1ut (solution).docx（官方題解）
        ＋ source/UT/Section B performance.json（全班 31 人成績分析）。
   每一題卡頭顯示全班平均分、答對率與「由易到難」排名；總覽頁多一張
   「全班表現」卡（全班統計 ＋ 逐題比較表）。 ─────────────────────────── */
console.log("\n== 統測乙部檢討（Uniform Test Section B Review）==");
const utPart = INDEX.parts.find((p) => p.id === "ut-review");
ok(!!utPart && utPart.group === "quiz" && utPart.kind.zh === "測驗檢討" &&
  /統測/.test(utPart.title.zh) && /Uniform Test/.test(utPart.title.en),
  "首頁「測驗檢討」有「統測乙部檢討」（Uniform Test Section B Review）");
ok(utPart.stats.questions === 9 && utPart.stats.marks === 50 && utPart.stats.long === 9 &&
  utPart.meta.marks === 50 && utPart.meta.date === "23 / 10 / 2026" &&
  utPart.meta.sections.map((s) => s.marks).join("+") === "50" && utPart.answerInput === true,
  "統測乙部檢討：9 題 50 分（全長題）、卷面 23 / 10 / 2026、已開「輸入答案核對」");

const UT_JS = read("data/ut-review.js");
const UT_DATA = JSON.parse(UT_JS.slice(UT_JS.indexOf("{"), UT_JS.lastIndexOf("}") + 1));
const UT_QS = UT_DATA.sections.reduce((a, s) => a.concat(s.questions || []), []);
const utQ = (id) => UT_QS.find((q) => q.id === id) || {};
const utA = (id, i) => (utQ(id).answers || [])[i || 0] || {};
ok(UT_DATA.sections.map((s) => s.id).join(",") === "B" && UT_QS.length === 9 &&
  UT_DATA.sections[0].marks === 50,
  "資料結構：乙部一節 9 題、該節 50 分（原卷第 11–19 題）");
ok(UT_QS.map((q) => q.code).join(",") === "11,12,13,14,15,16,17,18,19" &&
  UT_QS.map((q) => q.marks).join(",") === "4,6,5,5,6,4,6,5,9",
  "題號 11–19、分數 4・6・5・5・6・4・6・5・9（跟卷面一致）");

ok(utA("ut-b11").math === "k = -28" && /\\frac\{7\}\{3\}/.test(utA("ut-b11", 1).math),
  "第 11 題：(a) k = −28、(b) x = −4 或 7/3");
ok(/^-7, -6, -5, -4, -3, -2, -1$/.test(utA("ut-b12").math.replace(/^k = /, "")),
  "第 12 題：k 的所有可能值 = −7 至 −1（七個）");
ok(utA("ut-b13").math === "-3 - 4i" && utA("ut-b13", 1).math === "-12 + 16i",
  "第 13 題：(a) −3 − 4i、(b) −12 + 16i");
ok(/\\le -7/.test(utA("ut-b14").math) && /\\ge -6/.test(utA("ut-b14").math) &&
  /all real (numbers|values)/.test(utA("ut-b14", 1).math),
  "第 14 題：(a) x ≤ −7 或 x ≥ −6、(b) 所有實數 k");
ok(utA("ut-b15").math === "x \\le 2" && utA("ut-b15", 1).input === "2",
  "第 15 題：(a) x ≤ 2、(b) 最大值 2（可輸入核對）");
ok(utA("ut-b16", 0).input === "40320" && utA("ut-b16", 1).input === "10080" &&
  utA("ut-b16", 2).input === "30240",
  "第 16 題：40 320／10 080／30 240");
ok(utA("ut-b17", 0).input === "360" && utA("ut-b17", 1).input === "180" &&
  utA("ut-b17", 2).input === "144",
  "第 17 題：360／180／144");
ok(utA("ut-b18", 0).input === "3576" && utA("ut-b18", 1).input === "429120" &&
  utA("ut-b18", 2).input === "104832" && (utQ("ut-b18").solution.alt || []).length === 1,
  "第 18 題：3 576／429 120／104 832，並附「分類相加」參考解法");
ok(utA("ut-b19").input === "2" && /A\(8, 0\)/.test(utA("ut-b19", 1).math) &&
  /B\(0, -5\)/.test(utA("ut-b19", 1).math) && utA("ut-b19", 3).input === "568/89",
  "第 19 題：k = 2、A(8, 0)、B(0, −5)、P 的 x 坐標 568/89");

const utMarkSum = (q) => (q.solution.steps || []).reduce((a, s) =>
  a + ((s.marking || "").match(/\d*[MA]/g) || [])
    .reduce((b, t) => b + (parseInt(t, 10) || 1), 0), 0);
ok(UT_QS.every((q) => utMarkSum(q) === q.marks &&
  q.parts.reduce((a, p) => a + p.marks, 0) === q.marks),
  "每題 parts 分數加總、steps 的 (1M)/(1A) 加總都＝該題分數");
ok(UT_QS.every((q) => q.difficulty >= 1 && q.difficulty <= 3) &&
  UT_QS.every((q) => (q.solution.traps || []).length >= 2),
  "難度都在 1–3（三顆星），每題最少 2 個「常見錯誤」");

const utCP = UT_DATA.classPerf || {};
ok(utCP.cohort === 31 && utCP.mean === 35.84 && utCP.median === 37 &&
  utCP.passRate === "61.3%" && utCP.paperTotal === 70 && UT_DATA.classPerf.sectionMarks === 50,
  "全班統計：31 人應考、全卷 70 分、平均 35.84、中位數 37、及格率 61.3%");
ok(UT_QS.every((q) => q.classPerf && q.classPerf.avg <= q.marks) &&
  UT_QS.map((q) => q.classPerf.rank).sort((a, b) => a - b).join(",") === "1,2,3,4,5,6,7,8,9",
  "每題都有全班數據（平均分不超過滿分），排名 1–9 不重複");
ok(utQ("ut-b17").classPerf.avg === 1.42 && utQ("ut-b17").classPerf.facility === 23.7 &&
  utQ("ut-b11").classPerf.rank === 1 && utQ("ut-b17").classPerf.rank === 9,
  "第 17 題最難（平均 1.42/6、答對率 23.7%、排第 9）；第 11 題最易（排第 1）");

const utOv = boot("quiz.html", "?c=ut-review&p=0");
ok(/統測乙部檢討/.test((utOv.$("#quiz-name") || {}).textContent || "") &&
  utOv.$$("#pagenav .pg").length === 10 && utOv.$$(".katex-error").length === 0,
  "統測乙部檢討總覽：9 題＋總覽共 10 格、KaTeX 零錯誤");
ok(utOv.$$(".how-paper .how-row").length === UT_DATA.introSteps.length &&
  utOv.$$(".how-paper .how-row .l-en").length === UT_DATA.introSteps.length,
  "總覽頁以編號步驟列「點做這份卷」（" + UT_DATA.introSteps.length + " 步，中英齊全）");
const utStats = utOv.$$(".perf-card .perf-stat").map((n) => n.textContent.replace(/\s+/g, ""));
ok(utOv.$$(".perf-card").length === 1 && utStats.length === 4 &&
  utStats.join("|").indexOf("31") >= 0 && utStats.join("|").indexOf("35.84/70") >= 0 &&
  utStats.join("|").indexOf("61.3%") >= 0,
  "總覽頁「全班表現」卡：31 人、平均 35.84/70、中位數 37、及格率 61.3%");
const utRows = utOv.$$(".perf-card .perf-line");
ok(utRows.length === 9 && /^11#1/.test(utRows[0].textContent.replace(/\s+/g, "")) &&
  /^17#9/.test(utRows[8].textContent.replace(/\s+/g, "")) &&
  utOv.$$(".perf-card .perf-bar").length === 9,
  "逐題比較表 9 行、由易到難排（第 11 題第一、第 17 題最後），每行有答對率橫條");

const utQ17 = boot("quiz.html", "?c=ut-review&p=7", null, "show");
ok(!!utQ17.$('.q-card[data-qid="ut-b17"]') && utQ17.$$(".q-perf .perf-chip").length === 3 &&
  /1.42 \/ 6/.test(utQ17.$(".q-perf").textContent) &&
  /23.7%/.test(utQ17.$(".q-perf").textContent) &&
  /排第 9/.test(utQ17.$(".q-perf").textContent),
  "第 17 題卡頭：全班平均 1.42/6、答對率 23.7%、由易到難排第 9");
ok(utQ17.$$(".sol-card .steps .step").length === 6 &&
  utQ17.$$(".step .marking").length === 6 && utQ17.$$(".sol-card .trap").length === 3,
  "第 17 題：(a)(b)(c) 六個步驟（都有分數）＋ 3 個常見錯誤");

const utAll = [];
for (let i = 1; i <= 9; i++) utAll.push(boot("quiz.html", "?c=ut-review&p=" + i, null, "show"));
ok(utAll.every((t) => t.$$(".sol-card .steps .step").length > 0 &&
  !!t.$(".sol-card .tip") && t.$$(".sol-card .trap").length >= 2),
  "9 題都有逐步題解、「帶得走的技巧」與最少 2 個常見錯誤");
ok(utAll.every((t) => t.$$(".katex-error").length === 0 &&
  !!t.$(".q-stem .l-zh") && !!t.$(".q-stem .l-en") &&
  !/\$/.test(t.$(".q-stem").textContent)),
  "9 題 KaTeX 零錯誤，題幹中英對照且已渲染");
ok(utAll.filter((t) => !!t.$(".ans-card")).length === 6 &&
  utAll.every((t) => t.$$(".sol-card .hl").length > 0),
  "6 題有「輸入答案核對」格（其餘答案係複數／不等式，只顯示答案欄），每題都有重點框");
ok(!boot("quiz.html", "?c=ut-review&p=3", null, "hide").$(".ans-card"),
  "第 13 題（複數答案）不設輸入格");

const utQ19t = boot("quiz.html", "?c=ut-review&p=9", null, "hide");
ok(utQ19t.$$(".ans-row").length === 2 &&
  utQ19t.$$(".ans-row .ans-part").map((n) => n.textContent).join("") === "(a)(c)(ii)",
  "第 19 題兩格：(a) k 與 (c)(ii) P 的 x 坐標");
ansType(utQ19t, 0, "2");
ansType(utQ19t, 1, "6.38");
ansSub(utQ19t).click();
ok(utQ19t.$$(".ans-row.ok").length === 2,
  "第 19 題填 2 與 6.38（568/89 準確至 3 位有效數字）都當正確");

/* ── 6b-3. 溫習：第 18 章「18 溫習」（卷頭快測 ＋ 校內 Ch.18 Revision Worksheet）── */
console.log("\n== 第 18 章 · 18 溫習（溫習頁）==");
const rPart = INDEX.parts.find((p) => p.id === "ch18-test");
ok(!!rPart && rPart.group === "quiz" && rPart.kind.zh === "溫習" &&
  /第 18 章/.test(rPart.unit.zh),
  "首頁「測驗檢討」有「18 溫習」，unit 標明第 18 章");
ok(rPart.stats.questions === 25 && rPart.stats.marks === 91 && rPart.meta.marks === 91 &&
  rPart.meta.sections.map((s) => s.marks).join("+") === "5+20+66",
  "18 溫習：25 題 91 分（快測 5 分 ＋ 甲部 20 分 ＋ 乙部 66 分）");
ok(/Ch\.18 Revision Worksheet/.test(rPart.source.zh) && /10\(d\)/.test(rPart.source.zh),
  "課題註明來源（校內 Ch.18 Revision Worksheet）並記下 10(d) 官方答案的更正");

const R_JS = read("data/ch18-test.js");
const R_DATA = JSON.parse(R_JS.slice(R_JS.indexOf("{"), R_JS.lastIndexOf("}") + 1));
const R_QS = R_DATA.sections.reduce((a, s) => a.concat(s.questions || []), []);
const R_MC = R_QS.filter((q) => q.type === "mc" && !q.quick);
ok(R_DATA.sections.map((s) => s.id).join(",") === "Q,A,B" &&
  R_DATA.sections.map((s) => s.questions.length).join(",") === "5,10,10",
  "Q 節 5 題快測、甲部 10 題 MC、乙部 10 題長題");
ok(R_QS.slice(0, 4).map((q) => q.answer).join("") === "BBBB" &&
  JSON.stringify(R_QS[4].answer) === '["A","B","D"]',
  "快測答案：Q1–Q4 都係 B，Q5 多選 A、B、D");
ok(R_MC.map((q) => q.answer).join("") === "BBCCDADBBC",
  "甲部 10 題 MC 答案＝B、B、C、C、D、A、D、B、B、C（與官方答案表一致）");
ok(R_QS.slice(2, 4).every((q) => Object.values(q.options).every((v) =>
  v && typeof v === "object" && v.zh && v.en)),
  "Q3／Q4 的「揀方法」選項寫成 {zh, en}，切到 EN 時不會夾雜中文");
ok(R_QS.filter((q) => q.type === "long").reduce((a, q) => a + q.marks, 0) === 66 &&
  R_QS.filter((q) => q.type === "long").map((q) => q.marks).join(",") === "8,8,4,7,7,4,5,5,6,12",
  "長題分數 8、8、4、7、7、4、5、5、6、12，合共 66 分");
ok(R_QS.filter((q) => q.type === "long").every((q) =>
  q.answers.length === q.parts.length && q.answers.every((a) => typeof a.input === "string")),
  "乙部每小題一對一，全部都有輸入格（整數或分數）");
const rB10Data = R_QS.find((q) => q.id === "ch18-B10");
ok(rB10Data.answers[5].input === "62/99" && /\\frac\{62\}\{99\}/.test(rB10Data.answers[5].math),
  "10(d) 按題目原文取 62/99（官方 149/198 與盒內只有 7 粒藍波矛盾）");
ok(R_QS.every((q) => q.difficulty >= 1 && q.difficulty <= 3),
  "18 溫習：difficulty 都在 1–3");

const rOv = boot("quiz.html", "?c=ch18-test&p=0");
ok(/18 溫習/.test((rOv.$("#quiz-name") || {}).textContent || "") &&
  rOv.$$("#pagenav .pg").length === 26 && rOv.$$("#pagenav .pg-sec").length === 3 &&
  rOv.$$(".katex-error").length === 0,
  "總覽頁：25 題（＋總覽）、快測／甲部／乙部三個分隔、KaTeX 零錯誤（實際 " +
  rOv.$$("#pagenav .pg").length + " 頁）");
ok(rOv.$$(".how-paper .how-row").length === 4,
  "總覽頁以 4 步「點做這份卷」列出做法");

const rQ5 = boot("quiz.html", "?c=ch18-test&p=5");
ok(rQ5.$$(".quick-grid .opt.cell").length === 4 &&
  rQ5.$$(".quick-grid tbody tr, .quick-grid tr").length === 5,
  "Q5 表格：1 行表頭 ＋ 4 行情況，每行一個剔格");

const rB1 = boot("quiz.html", "?c=ch18-test&p=16", null, "show");
ok(rB1.$$(".ans-row").length === 4, "B1 有 4 個輸入格（(a)(i)、(a)(ii)、(a)(iii)、(b)）");
ansType(rB1, 3, "0.979");
ansSub(rB1).click();
ok(rB1.$$(".ans-row.ok").length === 1,
  "B1(b) 填 0.979（93/95 準確至 3 位有效數字）都當正確");

const rB10 = boot("quiz.html", "?c=ch18-test&p=25", null, "show");
ok(rB10.$$(".ans-row").length === 6 &&
  rB10.$$(".ans-row .ans-part").map((n) => n.textContent).join("") ===
  "(a)(b)(i)(b)(ii)(c)(i)(c)(ii)(d)",
  "B10 六格：(a)、(b)(i)、(b)(ii)、(c)(i)、(c)(ii)、(d)");
ansType(rB10, 5, "62/99");
ansSub(rB10).click();
ok(rB10.$$(".ans-row.ok").length === 1, "B10(d) 填 62/99 當正確");
const rB10b = boot("quiz.html", "?c=ch18-test&p=25", null, "show");
ansType(rB10b, 5, "149/198");
ansSub(rB10b).click();
ok(rB10b.$$(".ans-row.ok").length === 0, "B10(d) 填官方的 149/198 不算正確");

const R_SAMPLE = [1, 5, 6, 15, 16, 25];
const allR = R_SAMPLE.map((i) => boot("quiz.html", "?c=ch18-test&p=" + i, null, "show"));
ok(allR.every((t) => t.$$(".sol-card .steps .step").length > 0 &&
  !!t.$(".sol-card .tip") && t.$$(".sol-card .trap").length > 0),
  "18 溫習抽樣 6 頁（快測／MC／長題）：都有逐步題解、常見錯誤與「帶得走的技巧」");
ok(allR.every((t) => t.$$(".katex-error").length === 0 &&
  !!t.$(".q-stem .l-zh") && !!t.$(".q-stem .l-en")),
  "18 溫習抽樣頁 KaTeX 零錯誤，題幹中英對照");
ok(R_QS.every((q) => (q.solution.traps || []).length > 0),
  "18 溫習 25 題在資料層全部有 traps（弱生知道錯在哪一步）");

/* ── 6c. 課本練習：第 18 章 → 18.1 集合 ──────────────────────────────── */
console.log("\n== 第 18 章 · 18.1 集合（課本練習頁）==");
const CH18 = CW_CHAPTERS.filter((c) => c.id === "ch18")[0] || {};
ok(!!CH18 && (CH18.sections || []).length === 5, "首頁列出第 18 章，章內分 4 節 ＋ 18R 溫習");
const ch18Page = boot("chapter.html", "?ch=ch18");
ok(/第 18 章/.test((ch18Page.$("#chapter-name") || {}).textContent || ""),
  "章節頁顯示第 18 章名稱");
ok(ch18Page.$$("#chapter-body .part-btn").length === 5, "第 18 章章節頁列出 5 節");
const live18 = ch18Page.$$("#chapter-body .part-btn").filter((b) => !b.disabled);
ok(ch18Page.$$("#chapter-body .part-btn[disabled]").length === 0 && live18.length === 5,
  "四節 ＋ 溫習全部上線（沒有「即將推出」；實際上線 " + live18.length + " 節）");
ok(/18\.1/.test(live18[0].textContent) && /18\.2/.test(live18[1].textContent) &&
  /18\.3/.test(live18[2].textContent) && /18\.4/.test(live18[3].textContent) &&
  /18 溫習/.test(live18[4].textContent),
  "五節依次是 18.1、18.2、18.3、18.4、18 溫習");
live18[0].click();
ok(/c=ch18-1/.test(ch18Page.ctx.window.__S5A_LAST_NAV || ""),
  "按「18.1」會去 quiz.html?c=ch18-1");
live18[1].click();
ok(/c=ch18-2/.test(ch18Page.ctx.window.__S5A_LAST_NAV || ""),
  "按「18.2」會去 quiz.html?c=ch18-2");
live18[2].click();
ok(/c=ch18-3/.test(ch18Page.ctx.window.__S5A_LAST_NAV || ""),
  "按「18.3」會去 quiz.html?c=ch18-3");
live18[3].click();
ok(/c=ch18-4/.test(ch18Page.ctx.window.__S5A_LAST_NAV || ""),
  "按「18.4」會去 quiz.html?c=ch18-4");
live18[4].click();
ok(/c=ch18-test/.test(ch18Page.ctx.window.__S5A_LAST_NAV || ""),
  "按「18 溫習」會去 quiz.html?c=ch18-test");

const P181 = INDEX.parts.filter((p) => p.id === "ch18-1")[0] || {};
ok(P181.stats && P181.stats.questions === 21 && P181.stats.marks === 87,
  "18.1 共 21 題 · 87 分（實際 " +
  (P181.stats ? P181.stats.questions + " 題 · " + P181.stats.marks + " 分" : "缺 stats") + "）");
ok((P181.sections || []).length === 4 && (P181.qids || []).length === 21,
  "18.1 分 4 段（判斷／L1／L2／挑戰）且 qids 數目正確");
const P181_JS = read("data/ch18-1.js");
const P181_DATA = JSON.parse(P181_JS.slice(P181_JS.indexOf("{"), P181_JS.lastIndexOf("}") + 1));
const q181 = (id) => P181_DATA.sections
  .reduce((a, s) => a.concat(s.questions || []), []).filter((q) => q.id === id)[0] || {};
ok(P181_DATA.sections.map((s) => s.id).join(",") === "SC,L1,L2,SM",
  "18.1 分段順序＝判斷題／L1／L2／挑戰題");
ok((P181_DATA.cards || []).length === 4, "18.1 有 4 張教學卡");
ok(P181_DATA.cards.every((c) => !c.demo),
  "18.1 教學卡全部靜態（示範由老師後補，現階段不加 demo）");
ok(P181_DATA.cards.every((c) => (c.math || []).length > 0 && c.warn && c.vocab),
  "18.1 每張卡都有數式、常犯錯誤與詞彙 chips");

/* 官方答案（source/SMS_sol_5B18_e.docx 逐題核對，見 data/raw/ch18-1-source.md） */
const sc181 = q181("ch18-1-sc");
ok(sc181.answers.filter((a) => a.tf === false).map((a) => a.part).join(",") === "(a),(c),(f)",
  "判斷題：只有 (a)、(c)、(f) 是錯（實際錯 " +
  sc181.answers.filter((a) => a.tf === false).length + " 項）");
ok(q181("ch18-1-l1-1").answers[0].math === "A' = \\{1, 3, 5\\}" &&
  q181("ch18-1-l1-1").answers[3].math === "A \\cup B = \\{1, 2, 3, 4, 6\\}",
  "L1-1 官方答案 A′ = {1, 3, 5}、A ∪ B = {1, 2, 3, 4, 6}（5 不在聯集）");
ok(q181("ch18-1-l1-3").answers[2].math === "B' = \\{a, d, f\\}" &&
  q181("ch18-1-l1-3").answers[3].math === "A \\cap B = \\{e\\}",
  "L1-3 官方答案 B′ = {a, d, f}、A ∩ B = {e}");
ok(q181("ch18-1-l1-4").answers[1].math === "A' = \\{1, 2, 5, 7, 8\\}" &&
  q181("ch18-1-l1-4").answers[3].math === "A \\cap C = \\{3, 9\\}",
  "L1-4 官方答案 A′ = {1, 2, 5, 7, 8}、A ∩ C = {3, 9}（C 在 A 之內）");
ok(q181("ch18-1-l1-9").answers[1].math === "n(A) = 26 - 5 = 21" &&
  q181("ch18-1-l1-9").answers[2].math === "P(A) = \\frac{21}{26}",
  "L1-9 官方答案 輔音 21 個、P(A) = 21/26");
ok(q181("ch18-1-l1-10").answers[2].math === "P(E) = \\frac{5}{7} ,\\ P(F) = \\frac{2}{7}",
  "L1-10 官方答案 P(E) = 5/7、P(F) = 2/7");
ok(q181("ch18-1-l1-11").answers[1].math === "P(A) = \\frac{4}{52} = \\frac{1}{13}" &&
  q181("ch18-1-l1-11").answers[2].math === "P(B) = \\frac{13}{52} = \\frac{1}{4}",
  "L1-11 官方答案 P(A) = 1/13、P(B) = 1/4");
ok(q181("ch18-1-l2-14").answers[1].math.indexOf("\\frac{3}{8}") > 0 &&
  q181("ch18-1-l2-14").answers[2].math.indexOf("\\frac{7}{8}") > 0 &&
  /\[8 - 1\] = 7/.test(q181("ch18-1-l2-14").solution.steps[2].zh),
  "L2-14 官方答案 3/8、7/8（用 [8 − 1] = 7 寫明反面減一項）");
ok(q181("ch18-1-l2-15").answers[2].math ===
  "E \\cap F = \\{6, 7, 8\\} ,\\ P(E \\cap F) = \\frac{3}{12} = \\frac{1}{4}",
  "L2-15 官方答案 E ∩ F = {6, 7, 8}、P = 1/4");
ok(q181("ch18-1-l2-16").answers[0].math === "n(S) = 4 \\times 3 = 12" &&
  q181("ch18-1-l2-16").answers[1].math === "n(E) = 3",
  "L2-16 官方答案 n(S) = 12（分步相乘）、n(E) = 3");
ok(q181("ch18-1-l2-17").answers[0].math.indexOf("C^5_2 = \\frac{5 \\times 4}{2} = 10") > 0 &&
  q181("ch18-1-l2-17").answers[2].math === "P(E) = \\frac{3}{10}",
  "L2-17 官方答案 C(5,2) = 10、P(E) = 3/10");
ok(q181("ch18-1-l2-18").answers[2].math === "P(A \\cap B) = \\frac{1}{36}" &&
  q181("ch18-1-l2-18").answers[3].math === "P(A \\cup B) = \\frac{10}{36} = \\frac{5}{18}" &&
  /\[6 \+ 5\] - 1 = 10/.test(q181("ch18-1-l2-18").solution.steps[2].math),
  "L2-18 官方答案 1/36、10/36 = 5/18（[6 + 5] − 1 寫明先加後減）");
ok(q181("ch18-1-l2-19").answers[1].math === "P(A \\cap B) = \\frac{12}{30} = \\frac{2}{5}" &&
  q181("ch18-1-l2-19").answers[2].math.indexOf("\\frac{21}{30} = \\frac{7}{10}") > 0,
  "L2-19 官方答案 2/5、7/10（Venn 圖四區 6／12／3／9）");
ok(q181("ch18-1-l2-19").solution.steps[0].figure === "ch18-1-l2-19-ans",
  "L2-19 的解題步驟附完成後的文氏圖");
ok(q181("ch18-1-sm-20").answers[0].math === "m = \\frac{3}{2}n" &&
  /m = 3, n = 2/.test(q181("ch18-1-sm-20").answers[1].math),
  "SM-20 官方答案 m = (3/2)n、兩組例子 (3, 2) 與 (6, 4)");
ok(q181("ch18-1-l2-13").solution.steps[2].figure === "ch18-1-l2-13",
  "L2-13(b) 畫文氏圖那一步有圖");
ok(sc181.solution.steps.length === 6,
  "判斷題 6 小題各有獨立步驟（實際 " + sc181.solution.steps.length + "）");

/* 頁面渲染 ＋ 真 KaTeX */
const c181 = boot("quiz.html", "?c=ch18-1&p=0");
ok(c181.$$("#pagenav .pg").length === 22, "18.1 分頁列 = 總覽 + 21 題（實際 " + c181.$$("#pagenav .pg").length + "）");
ok(c181.$$("#pagenav .pg-sec").length === 4, "18.1 分頁列有 4 個分段標題");
ok(c181.$$(".cc").length === 4, "18.1 總覽渲染出 4 張教學卡");
ok(c181.$$(".katex-error").length === 0, "18.1 教學卡全部數式 KaTeX 渲染成功");
ok(!/\{\{math:/.test(c181.$("#quiz-body").textContent), "18.1 總覽沒有殘留 {{math:}} 佔位符");

const q181sc = boot("quiz.html", "?c=ch18-1&p=1");
ok(!!q181sc.$('.q-card[data-qid="ch18-1-sc"]') && q181sc.$$(".tf-item").length === 6,
  "第 1 頁判斷題有 6 個互動小題");
ok(q181sc.$$(".tf-opt").length === 12, "每小題有「正確／錯誤」兩按鈕");
const sc181Item0 = q181sc.$$(".tf-item")[0];
const sc181Ans = {};
(sc181.answers || []).forEach((a) => { sc181Ans[a.part] = a.tf; });
const sc181Btn = Array.prototype.slice.call(sc181Item0.querySelectorAll(".tf-opt"))
  .filter((b) => b.dataset.tf === (sc181Ans["(a)"] ? "T" : "F"))[0];
sc181Btn.click();
ok(sc181Item0.querySelectorAll(".tf-opt[disabled]").length === 2,
  "答對 (a)（n(A) = 4，不是 10）後鎖定該小題");

const q181p2 = boot("quiz.html", "?c=ch18-1&p=2", null, "show");
ok(!!q181p2.$('.q-card[data-qid="ch18-1-l1-1"]'), "第 2 頁是 L1-1");
ok(!!q181p2.$(".q-card .fig svg") && q181p2.$$(".q-card .fig svg text").length >= 8,
  "L1-1 題目附上文氏圖，圖內有 S／A／B 與元素文字（實際 " +
  q181p2.$$(".q-card .fig svg text").length + " 個文字）");
ok(q181p2.$$(".katex-error").length === 0, "L1-1 全部數式（含 { } ∩ ∪ 與補集撇號）渲染成功");
ok(q181p2.$$(".answer-box .a-row").length === 4, "L1-1 答案欄有 (a)–(d) 四個答案");
ok(q181p2.$$(".sol-card .steps .step").length === 4, "L1-1 有 4 個解題步驟（每小題 1A）");

const q181shade = boot("quiz.html", "?c=ch18-1&p=13", null, "show");
ok(!!q181shade.$('.q-card[data-qid="ch18-1-l2-12"]'), "第 13 頁是 L2-12 著色題");
ok(q181shade.$$(".sol-card .steps .step .fig svg").length === 4,
  "四個小題各有一幅填色後的文氏圖（實際 " +
  q181shade.$$(".sol-card .steps .step .fig svg").length + "）");
ok(q181shade.$$(".katex-error").length === 0, "L2-12 數式渲染成功");

const q181sm = boot("quiz.html", "?c=ch18-1&p=21", null, "show");
ok(!!q181sm.$('.q-card[data-qid="ch18-1-sm-20"]'), "最後一頁是挑戰題 SM-20");
ok(q181sm.$$(".answer-box .katex").length >= 2 && q181sm.$$(".katex-error").length === 0,
  "SM-20 答案欄以真 KaTeX 渲染（m = (3/2)n 與兩組數值），零渲染錯誤");
const all181 = [];
for (let i = 1; i <= 21; i++) all181.push(boot("quiz.html", "?c=ch18-1&p=" + i, null, "show"));
ok(all181.every((t) => t.$$(".sol-card").length === 1 && t.$$(".sol-card .steps .step").length > 0),
  "18.1 每題都有逐步題解");
ok(all181.every((t) => !!t.$(".sol-card .tip") && t.$$(".sol-card .trap").length > 0),
  "18.1 每題都有技巧與常見錯誤");
ok(all181.every((t) => t.$$(".katex-error").length === 0), "18.1 全部 21 題 KaTeX 零錯誤");
ok(all181.every((t) => !!t.$(".q-stem .l-zh") && !!t.$(".q-stem .l-en")),
  "18.1 所有題幹均有中英版本");
ok(all181.every((t) => !/\$/.test(t.$(".q-stem").textContent)), "18.1 題幹全部已渲染（無殘留 $）");
ok(P181_DATA.sections.every((s) => s.questions.every((q) =>
  q.solution.steps.every((st) => (st.highlight || []).length === 1))),
  "18.1 每個步驟都有 1 個 highlight 重點框（資料層）");
ok(P181_DATA.sections.every((s) => s.questions.every((q) => (q.parts || []).length >= 1 &&
  q.parts.reduce((t, p) => t + p.marks, 0) === q.marks)),
  "18.1 每題 parts 分數加總＝題目分數");
ok(!LABEL_WORDS.some((w) => read("data/src/ch18-1.json").includes(w)),
  "18.1 全部內容沒有標籤學生的字眼");

/* ── 6d. 課本練習：第 18 章 → 18.2 概率的加法定律 ─────────────────────── */
console.log("\n== 第 18 章 · 18.2 概率的加法定律（課本練習頁）==");
const P182 = INDEX.parts.filter((p) => p.id === "ch18-2")[0] || {};
ok(P182.stats && P182.stats.questions === 39 && P182.stats.marks === 146,
  "18.2 共 39 題 · 146 分（實際 " +
  (P182.stats ? P182.stats.questions + " 題 · " + P182.stats.marks + " 分" : "缺 stats") + "）");
ok((P182.sections || []).length === 6 && (P182.qids || []).length === 39,
  "18.2 分 6 段（課堂例題／判斷／L1／L2／挑戰／跨課題）且 qids 數目正確");
const P182_JS = read("data/ch18-2.js");
const P182_DATA = JSON.parse(P182_JS.slice(P182_JS.indexOf("{"), P182_JS.lastIndexOf("}") + 1));
const q182 = (id) => P182_DATA.sections
  .reduce((a, s) => a.concat(s.questions || []), []).filter((q) => q.id === id)[0] || {};
ok(P182_DATA.sections.map((s) => s.id).join(",") === "CE,SC,L1,L2,SM,CT",
  "18.2 分段順序＝課堂例題／判斷題／L1／L2／挑戰題／跨課題");
ok(P182_DATA.sections.map((s) => s.marks).join(",") === "12,6,38,58,14,18",
  "18.2 各段分數 12／6／38／58／14／18");
ok((P182_DATA.cards || []).length === 3, "18.2 有 3 張教學卡");
ok(P182_DATA.cards.every((c) => (c.math || []).length > 0 && c.warn && c.vocab),
  "18.2 每張卡都有數式、常犯錯誤與詞彙 chips");

/* 官方答案（source/SMS_sol_5B18_e.docx 逐題核對，見 data/raw/ch18-2-source.md） */
const sc182 = q182("ch18-2-sc");
ok(sc182.answers.filter((a) => a.tf === false).map((a) => a.part).join(",") === "(c),(f)",
  "判斷題：只有 (c)、(f) 是錯（實際錯 " +
  sc182.answers.filter((a) => a.tf === false).length + " 項）");
ok(q182("ch18-2-l1-1").answers[0].math ===
  "\\frac{6}{12} + \\frac{4}{12} - \\frac{2}{12} = \\frac{8}{12} = \\frac{2}{3}",
  "L1-1 官方答案 2/3（大於 6 或 3 的倍數，交集 8、10）");
ok(q182("ch18-2-l1-8").answers[1].math ===
  "\\frac{8}{15} + \\frac{3}{15} - \\frac{0}{15} = \\frac{11}{15}",
  "L1-8(b) 官方答案 11/15（交集為 0 仍然寫出，示範互斥情形的減項）");
ok(q182("ch18-2-l2-26").answers[1].math === "[0.55 + 0.4] - 0.85 = 0.1",
  "L2-26 官方答案 0.1（用 [0.55 + 0.4] − 0.85 反求交集，先加後減）");
ok(q182("ch18-2-l2-25").answers[0].math === "\\frac{43 - 8}{75} = \\frac{35}{75} = \\frac{7}{15}",
  "L2-25 依官方解答用分母 75（43 + 32 = 75），不是聯集 67");
ok(q182("ch18-2-l2-27").answers[1].math ===
  "\\frac{1}{4} + \\left(\\frac{2}{3} - \\frac{1}{4}\\right) = \\frac{2}{3}",
  "L2-27(a)(ii) 官方答案 2/3（只其中一個社：兩個只區相加）");
ok(q182("ch18-2-sm-31").answers[2].math ===
  "\\frac{30}{36} + \\frac{3}{36} - \\frac{2}{36} = \\frac{31}{36}",
  "SM-31(c) 官方答案 31/36（交集 (1,2)、(2,1) 共 2 個）");
ok(q182("ch18-2-ct-32").answers[2].math === "\\frac{42}{63} = \\frac{2}{3}" &&
  /1 - P\(\\text\{unmarried female\}\)/.test(q182("ch18-2-ct-32").solution.steps[5].zh),
  "CT-32(c) 官方答案 2/3，主解法用反面 1 − P(未婚女職員)");
ok(q182("ch18-2-ct-33").answers[1].math === "x = 2 ,\\ y = 6",
  "CT-33(b) 官方答案 x = 2、y = 6（y = 3x 與 x + y = 8）");
ok(q182("ch18-2-ct-34").answers[1].math === "m = 5 ,\\ n = 3",
  "CT-34(b) 官方答案 m = 5、n = 3");
ok(/5\^\{\\ast\\ast\}/.test(q182("ch18-2-l1-7").stem.zh) &&
  !/\*\*/.test(read("data/src/ch18-2.json")),
  "L1-7 的 DSE 5** 級用 KaTeX 上標 $5^{\\ast\\ast}$（前端沒有 Markdown）");

/* 2026-10-20（老師要求）：L2-23 與 L2-26 的解法改用樹狀圖解釋「反面要減幾次」。
   樹由 tools/make_figures.py 的 tree 類型畫成 SVG（figures.json 的 steps／groups 規格），
   由 step.figure 引用；減的次數由反面在樹上佔幾組決定。 */
const tr23 = q182("ch18-2-l2-23").solution.steps;
const tr26 = q182("ch18-2-l2-26").solution.steps;
const FIGSRC = JSON.parse(read("data/src/figures.json"));
ok(tr23[0].figure === "ch18-2-l2-23-tree" && tr23[2].figure === "ch18-2-l2-23-tree" &&
  !/diagup|begin\{array\}/.test(JSON.stringify(tr23)),
  "L2-23 兩步引用樹狀圖 ch18-2-l2-23-tree（不再是 KaTeX 陣列）");
ok(tr26[0].figure === "ch18-2-l2-26-tree" && !/checkmark/.test(JSON.stringify(tr26)),
  "L2-26(a) 引用樹狀圖 ch18-2-l2-26-tree");
const t23spec = FIGSRC["ch18-2-l2-23-tree"];
const t26spec = FIGSRC["ch18-2-l2-26-tree"];
ok(!!t23spec && t23spec.type === "tree" && t23spec.wide === true &&
  t23spec.steps.length === 8 && t23spec.steps[0] === "HHH" &&
  t23spec.steps[7] === "TTT" && t23spec.edgeProb === "1/2",
  "18.2 Q23 的樹狀圖規格：type=tree、八條結果由左至右、每條分支 1/2、寬版");
ok(!!t26spec && t26spec.type === "tree" && t26spec.groups.length === 2 &&
  t26spec.groups[1].items[1].hl === true && /none/.test(t26spec.groups[1].items[1].note),
  "18.2 Q26 的樹狀圖規格：兩組試卷，hl 標示唯一「兩份都不合格」的葉");
ok(/\\underbrace\{\\frac\{1\}\{8\}\}_\{\\text\{3 次正面\}\}/.test(tr23[3].math) &&
  /\\underbrace\{\\frac\{3\}\{8\}\}_\{\\text\{恰好 2 次正面\}\}/.test(tr23[3].math),
  "L2-23(c) 反面兩組分別 underbrace：1 − 3 次正面 − 恰好 2 次正面");
ok(/\\underbrace\{\\text\{不過、不過\}\}/.test(tr26[1].math) &&
  /1 - 0\.15 = 0\.85/.test(tr26[1].math) && /Q23/.test(tr26[1].zh),
  "L2-26(a)「兩份都不合格」只有一個葉 → 只減一次，並與 Q23 的兩組對照");
ok(tr23.reduce((t, st) => t + (/^\(1[MA]\)$/.test(st.marking) ? 1 : 0), 0) === 4 &&
  tr26.reduce((t, st) => t + (/^\(1[MA]\)$/.test(st.marking) ? 1 : 0), 0) === 4,
  "L2-23 與 L2-26 仍是 4 個步驟 (1M)/(1A) 加總 4 分（改寫解法不改分數）");
const treePage23 = boot("quiz.html", "?c=ch18-2&p=28", null, "show");
const treePage26 = boot("quiz.html", "?c=ch18-2&p=31", null, "show");
ok(treePage23.$$(".fig svg").length >= 2 && treePage26.$$(".fig svg").length >= 1,
  "兩題的樹狀圖在頁面上真的畫出來（.fig 內有 SVG）");
const t23svg = treePage23.$$(".fig svg").map((s) => s.innerHTML).join("");
const t26svg = treePage26.$$(".fig svg").map((s) => s.innerHTML).join("");
ok(/3 HEADS/.test(t23svg) && /1 HEAD 2 TAILS/.test(t23svg) && /3 TAILS/.test(t23svg) &&
  (t23svg.match(/<circle/g) || []).length >= 15,
  "Q23 樹狀圖最右一欄有 8 個結果同「N HEADS / N TAILS」的說明");
ok(/the only/.test(t26svg) && /0\.55/.test(t26svg) && /0\.6/.test(t26svg) &&
  /#F6E05E/i.test(t26svg),
  "Q26 樹狀圖標出唯一「兩份都不合格」的葉（重點色）與各分支概率");
/* 2026-10-13（回應學生提問）：L2-17 加入「下捨入」的推廣 —— 未整除的例子與 m 到 n 的做法 */
const rd217 = q182("ch18-2-l2-17");
ok(rd217.solution.steps[0].math.includes("\\left\\lfloor") &&
  rd217.solution.steps[0].zh.includes("62 \\div 3 = 20.66") &&
  rd217.solution.steps[0].zh.includes("99 \\div 5 = 19.8") &&
  !rd217.solution.steps[0].marking,
  "L2-17 第一步先教 ⌊n/x⌋（下捨入），附 62÷3、99÷5 未整除的例子，且該步不佔步驟分");
ok(rd217.solution.tip.zh.includes("66 - 33 = 33") &&
  rd217.solution.tip.en.includes("66 - 33 = 33") &&
  rd217.solution.traps.length === 4 &&
  rd217.solution.traps.some((t) => /四捨五入/.test(t.zh)) &&
  rd217.solution.traps.some((t) => /100 到 200/.test(t.zh)),
  "L2-17 tip 推廣到 m 到 n（100 到 200 得 33 個），並補「四捨五入」與「忘記減前面」兩個陷阱");

/* 頁面渲染 ＋ 真 KaTeX */
const c182 = boot("quiz.html", "?c=ch18-2&p=0");
ok(c182.$$("#pagenav .pg").length === 40,
  "18.2 分頁列 = 總覽 + 39 題（實際 " + c182.$$("#pagenav .pg").length + "）");
ok(c182.$$("#pagenav .pg-sec").length === 6, "18.2 分頁列有 6 個分段標題");
ok(c182.$$(".cc").length === 3, "18.2 總覽渲染出 3 張教學卡");
ok(c182.$$(".katex-error").length === 0, "18.2 教學卡全部數式 KaTeX 渲染成功");
ok(!/\{\{math:/.test(c182.$("#quiz-body").textContent), "18.2 總覽沒有殘留 {{math:}} 佔位符");

const q182l1 = boot("quiz.html", "?c=ch18-2&p=6", null, "show");
ok(!!q182l1.$('.q-card[data-qid="ch18-2-l1-1"]'),
  "第 6 頁是 L1-1（總覽＋CE1–CE4＋判斷題之後）");
ok(q182l1.$$(".katex-error").length === 0, "L1-1 全部數式（含 { } 分式）渲染成功");

const all182 = [];
for (let i = 1; i <= 39; i++) all182.push(boot("quiz.html", "?c=ch18-2&p=" + i, null, "show"));
ok(all182.every((t) => t.$$(".sol-card").length === 1 && t.$$(".sol-card .steps .step").length > 0),
  "18.2 每題都有逐步題解");
ok(all182.every((t) => !!t.$(".sol-card .tip") && t.$$(".sol-card .trap").length > 0),
  "18.2 每題都有技巧與常見錯誤");
ok(all182.every((t) => t.$$(".katex-error").length === 0), "18.2 全部 39 題 KaTeX 零錯誤");
ok(all182.every((t) => !!t.$(".q-stem .l-zh") && !!t.$(".q-stem .l-en")),
  "18.2 所有題幹均有中英版本");
ok(all182.every((t) => !/\$/.test(t.$(".q-stem").textContent)), "18.2 題幹全部已渲染（無殘留 $）");
ok(P182_DATA.sections.every((s) => s.questions.every((q) =>
  q.solution.steps.every((st) => (st.highlight || []).length >= 1))),
  "18.2 每個步驟都有 highlight 重點框（資料層）");
ok(P182_DATA.sections.every((s) => s.questions.every((q) => (q.parts || []).length >= 1 &&
  q.parts.reduce((t, p) => t + p.marks, 0) === q.marks)),
  "18.2 每題 parts 分數加總＝題目分數");
ok(!LABEL_WORDS.some((w) => read("data/src/ch18-2.json").includes(w)),
  "18.2 全部內容沒有標籤學生的字眼");

/* ── 下捨入示範：62 ÷ 3 除唔盡 → 只可以數到 20 個（18.2 c02）───────────── */
console.log("\n== 18.2 · 下捨入示範 ==");
const demoF = c182.$('.cc .demo-host .demo[data-demo="floor"]');
ok(!!demoF, "18.2 c02（抽 n(A)、n(B)、n(A∩B) 與反求交集）有下捨入示範");
ok(P182_DATA.cards[1].demo && P182_DATA.cards[1].demo.type === "floor" &&
  P182_DATA.cards[1].math[2] === "\\left\\lfloor \\frac{n}{x} \\right\\rfloor" &&
  P182_DATA.cards[1].body.zh.includes("62 \\div 3 = 20.66") &&
  P182_DATA.cards[1].demo.caption.zh.includes("62 ÷ 3"),
  "卡片寫 demo.type = floor；正文、數式與 caption 都用同一組例子（62 ÷ 3、⌊n ÷ x⌋）");
const fBtns = demoF.querySelectorAll(".demo-ctrl .btn");
const fIn = (id) => demoF.querySelector('[data-df="' + id + '"]');
const fType = (id, val) => {
  fIn(id).value = String(val);
  fIn(id).dispatchEvent(new (c182.ctx.window.Event)("input", { bubbles: true }));
};
const fChips = () => Array.prototype.slice.call(demoF.querySelectorAll(".df-countline .df-chip"));
ok(demoF.getAttribute("data-step") === "0" && fBtns.length === 3 &&
  /下一步/.test(demoF.querySelector(".demo-guide").textContent) &&
  /第 1 \/ 4 步/.test(demoF.querySelector(".demo-step").textContent),
  "下捨入示範停在第 1 步（共 4 步），並叫學生按「下一步」");
fBtns[1].click();
ok(demoF.getAttribute("data-step") === "1" &&
  /62 ÷ 3 = 20\.66…/.test(demoF.querySelector(".df-div").textContent),
  "第 2 步：先做除法 62 ÷ 3 = 20.66…（除唔盡）");
fBtns[1].click();
ok(demoF.getAttribute("data-step") === "2" &&
  demoF.querySelector(".df-formula").textContent.replace(/\s+/g, "") === "⌊62÷3⌋=20",
  "第 3 步的結論：⌊62 ÷ 3⌋ = 20（唔係四捨五入的 21）");
const fChipTxt = fChips().map((c) => c.textContent);
ok(fChips().length === 14 &&
  fChipTxt.slice(0, 12).join(",") === "3,6,9,12,15,18,21,24,27,30,33,36" &&
  fChipTxt[12] === "60" && fChipTxt[13] === "63" &&
  fChips()[13].getAttribute("data-off") === "1" &&
  fChips().slice(0, 13).every((c) => !c.classList.contains("df-chip-off")),
  "倍數 chips：3、6、…、60（畫 12 個＋「…」＋第 20 個 60），63 標成灰色的「唔算數」");
fBtns[1].click();
ok(demoF.getAttribute("data-step") === "3" && !!fIn("n") && !!fIn("x") &&
  demoF.getAttribute("data-n") === "62" && demoF.getAttribute("data-x") === "3" &&
  demoF.getAttribute("data-k") === "20" && demoF.getAttribute("data-exact") === "0",
  "第 4 步：計算器預設 62 ÷ 3 → ⌊20.66…⌋ = 20");
const fPreset = (n, x) => demoF.querySelector('[data-preset="' + n + "," + x + '"]').click();
fPreset(60, 3);
ok(demoF.getAttribute("data-k") === "20" && demoF.getAttribute("data-exact") === "1" &&
  demoF.querySelector(".df-calc").classList.contains("df-exact-on"),
  "按 60 ÷ 3：剛好整除 → 20 個，並亮起「唔使捨」提示");
fPreset(99, 5);
ok(demoF.getAttribute("data-n") === "99" && demoF.getAttribute("data-x") === "5" &&
  demoF.getAttribute("data-k") === "19" &&
  /99 ÷ 5 = 19\.8…/.test(demoF.querySelector(".df-live").textContent),
  "按 99 ÷ 5 = 19.8… → 19 個（跟 L2-17 的例子一致）");
fType("n", 100);
ok(demoF.getAttribute("data-k") === "20" && demoF.getAttribute("data-exact") === "1" &&
  /100 ÷ 5 = 20/.test(demoF.querySelector(".df-live").textContent),
  "直接在格仔輸入 n = 100：即時更新（100 ÷ 5 = 20，剛好整除）");
fType("x", 0);
ok(demoF.getAttribute("data-x") === "5", "x 超出範圍（0）會被忽略，唔會搶學生的輸入");
ok(!/[\\$]/.test(demoF.textContent), "下捨入示範的文字冇 $ 或反斜線（唔會原樣顯示）");
ok(demoF.querySelector(".df-formula").getAttribute("aria-live") === "polite" &&
  demoF.querySelector(".df-live").getAttribute("aria-live") === "polite",
  "結論與計算器都用 aria-live 播報（螢幕閱讀器讀得到）");
fBtns[2].click();
ok(demoF.getAttribute("data-step") === "0" && demoF.getAttribute("data-n") === "62" &&
  demoF.getAttribute("data-x") === "3", "「重播」回到第 1 步並還原 62 ÷ 3");
/* 獨立頁（真 CSS）：每步只顯示相關的部分 */
const fSel = '.demo[data-demo="floor"]';
const fP2 = bootCss("demos/floor.html", "?step=2");
fP2.ctx.window.S5A_DEMO.floor(fP2.$("#demo-slot"), { step: 2 });
ok(cssDisp(fP2, fSel + " .df-countline") !== "none" &&
  cssDisp(fP2, fSel + " .df-div") !== "none" &&
  cssDisp(fP2, fSel + " .df-calc") === "none",
  "獨立頁第 3 步：chips 與結論顯示、計算器收起");
const fP3 = bootCss("demos/floor.html", "?step=3");
fP3.ctx.window.S5A_DEMO.floor(fP3.$("#demo-slot"), { step: 3 });
ok(cssDisp(fP3, fSel + " .df-calc") !== "none" &&
  cssDisp(fP3, fSel + " .df-div") === "none" &&
  cssDisp(fP3, fSel + " .df-verdict") === "none" &&
  cssDisp(fP3, fSel + " .df-chip-off") !== "none",
  "獨立頁第 4 步：只顯示計算器（除法行與 chips 收起），灰色的「唔算數」照樣看得到");

/* ── 6e. 課本練習：第 18 章 → 18.3 概率的乘法 ─────────────────────────── */
console.log("\n== 第 18 章 · 18.3 概率的乘法（課本練習頁）==");
const P183 = INDEX.parts.filter((p) => p.id === "ch18-3")[0] || {};
ok(P183.stats && P183.stats.questions === 55 && P183.stats.marks === 201,
  "18.3 共 55 題 · 201 分（實際 " +
  (P183.stats ? P183.stats.questions + " 題 · " + P183.stats.marks + " 分" : "缺 stats") + "）");
ok((P183.sections || []).length === 6 && (P183.qids || []).length === 55,
  "18.3 分 6 段（課堂例題／判斷／L1／L2／挑戰／跨課題）且 qids 數目正確");
const P183_JS = read("data/ch18-3.js");
const P183_DATA = JSON.parse(P183_JS.slice(P183_JS.indexOf("{"), P183_JS.lastIndexOf("}") + 1));
const q183 = (id) => P183_DATA.sections
  .reduce((a, s) => a.concat(s.questions || []), []).filter((q) => q.id === id)[0] || {};
ok(P183_DATA.sections.map((s) => s.id).join(",") === "CE,SC,L1,L2,SM,CT",
  "18.3 分段順序＝課堂例題／判斷題／L1／L2／挑戰題／跨課題");
ok(P183_DATA.sections.map((s) => s.marks).join(",") === "12,6,45,55,14,11",
  "18.3 各段分數 12／6／45／55／14／11");
ok((P183_DATA.cards || []).length === 4, "18.3 有 4 張教學卡");
ok(P183_DATA.cards.every((c) => (c.math || []).length > 0 && c.warn && c.vocab),
  "18.3 每張卡都有數式、常犯錯誤與詞彙 chips");

/* 2026-10-20（老師要求）：18.3 加入樹狀圖繪畫（2 次測驗 pass／fail），並強調
   「等機會」與「非等機會」的分別 —— 後者要沿路徑相乘（乘法法則）。
   樹由 tools/make_figures.py 的 tree 類型畫成 SVG；新支援路徑機會 pathProb。 */
const c183cards = P183_DATA.cards;
const c183tree = c183cards.filter((c) => (c.figures || []).length)[0] || {};
ok(c183tree.id === "ch18-3-c04" &&
  c183tree.figures.join(",") === "ch18-3-tree-equal,ch18-3-tree-unequal",
  "18.3 第 4 張卡掛上等機會／非等機會兩幅樹狀圖");
ok(/equally likely/.test(c183tree.title.en) &&
  /千萬不要靠數條數/.test(c183tree.body.zh) &&
  /乘法法則/.test(c183tree.warn.zh),
  "18.3 樹狀圖卡：中英都點明 equally likely vs 非等機會要逐條相乘");
ok((P183_DATA.introSteps || []).length === 6 &&
  P183_DATA.introSteps[1].en.indexOf("Draw a tree") === 0 &&
  /equally likely/.test(P183_DATA.introSteps[2].en),
  "18.3 總覽引言加了兩步：畫樹狀圖、等機會 vs 不等機會");
const l14 = q183("ch18-3-l1-4");
ok(l14.solution.steps[0].figure === "ch18-3-tree-asha" &&
  /先畫樹狀圖/.test(l14.solution.steps[0].title.zh) &&
  /Luna 失敗/.test(l14.solution.steps[0].zh),
  "L1-4 第 1 步先畫樹狀圖（Asha 1/2、Luna 1/3 的非等機會樹）");
const t183eq = FIGSRC["ch18-3-tree-equal"];
const t183un = FIGSRC["ch18-3-tree-unequal"];
const t183as = FIGSRC["ch18-3-tree-asha"];
/* 兩次測驗的樹必須是三層：根 → 試卷 1 的結果 → 試卷 2 的結果 → 葉（一個組合）。
   早前用 groups（根 → 兩組 → 每組兩個葉）會令葉的標籤同路徑乘積對不上。 */
const leavesOf = (sp) => sp.branches.reduce((a, b) => a.concat(b.to || []), []);
ok(!!t183eq && t183eq.type === "tree" && t183eq.branches.length === 2 &&
  t183eq.branches[0].p === "1/2" && t183eq.branches[1].p === "1/2" &&
  leavesOf(t183eq).length === 4 &&
  leavesOf(t183eq).every((l) => l.pathProb === "1/2 × 1/2 = 1/4") &&
  leavesOf(t183eq)[0].leaf === "兩份都合格" && leavesOf(t183eq)[0].hl === true,
  "18.3 等機會樹：三層兩次測驗，四條路徑都是 1/2 × 1/2 = 1/4，重點標在「兩份都合格」");
ok(!!t183un && t183un.branches[0].p === "0.75" && t183un.branches[1].p === "0.25" &&
  leavesOf(t183un).map((l) => l.pathProb).join("|") ===
  "0.75 × 0.6 = 0.45|0.75 × 0.4 = 0.3|0.25 × 0.6 = 0.15|0.25 × 0.4 = 0.1",
  "18.3 非等機會樹：0.75／0.25 × 0.6／0.4，四條路徑 0.45／0.3／0.15／0.1 各不相同");
ok(!!t183as && t183as.levelLabels[0] === "Asha" && t183as.levelLabels[1] === "Luna" &&
  t183as.branches[1].to[1].p === "2/3" &&
  leavesOf(t183as)[1].leaf === "只有 Asha 成功" && leavesOf(t183as)[1].hl === true &&
  leavesOf(t183as)[1].pathProb === "1/2 × 2/3 = 1/3" &&
  leavesOf(t183as)[2].leaf === "只有 Luna 成功" && leavesOf(t183as)[2].hl === true &&
  leavesOf(t183as)[2].pathProb === "1/2 × 1/3 = 1/6",
  "18.3 Asha／Luna 樹：(a) 只有 Asha＝1/2 × 2/3 = 1/3、(b) 只有 Luna＝1/2 × 1/3 = 1/6，兩者都 hl");
ok(leavesOf(t183un).map((l) => parseFloat(l.pathProb.split("= ")[1]))
  .reduce((t, v) => t + v, 0).toFixed(2) === "1.00",
  "非等機會樹四條路徑機會加起來剛好是 1（可作學生的自我檢查）");
/* levelLabels[i] 標示第 i 層（xs[i] → xs[i+1] 的分支），不是第 i + 1 層。
   兩段分支的樹（根 → 試卷 1 的結果 → 試卷 2 的結果 → 葉）要兩個標題；
   在前面加一個 "" 佔位會令全部標題錯位一層。 */
const twoBranchLevels = (sp) =>
  sp.branches.length === 2 && sp.branches.every((b) =>
    (b.to || []).length === 2 && (b.to || []).every((k) => !(k.to || []).length));
ok([t183eq, t183un, t183as].every((sp) =>
  twoBranchLevels(sp) && sp.levelLabels.length === 2 && sp.levelLabels[0] !== ""),
  "18.3 三幅樹的 levelLabels 剛好兩個，由第一層（根出發）開始排，不會錯位");

/* 官方解答逐題核對，見 data/raw/ch18-3-source.md */
ok(q183("ch18-3-sc").answers.filter((a) => a.tf === false).map((a) => a.part).join(",") === "(a),(b),(e)",
  "判斷題：錯的是 (a)、(b)、(e)（漏情況、反面寫錯、約簡出錯）");
ok(q183("ch18-3-l1-1").answers[0].math === "\\frac{1}{2} \\times \\frac{1}{6} = \\frac{1}{12}",
  "L1-1 官方答案 1/12（硬幣 × 骰子，獨立事件相乘）");
/* 2026-10-20 老師審閱：以下五題原本有數學錯誤，斷言它們不會再走回頭路。 */
ok(q183("ch18-3-l1-3").answers[0].math === "\\frac{1}{9} \\times \\frac{1}{9} = \\frac{1}{81}",
  "L1-3 是 1/81（81 個可能號碼只有 1 個正確），不是「按出不含 0 的號碼」的 81/100");
ok(!/\\frac\{9\}\{10\}/.test(JSON.stringify(q183("ch18-3-l1-3").solution.steps)),
  "L1-3 的題解步驟不再出現 9/10（那是「按出非 0 數字」的概率；常犯錯誤可以提）");
ok(/4 次都是正面/.test(q183("ch18-3-l2-2").answers[1].note.zh) &&
  !/4 次都是反面/.test(JSON.stringify(q183("ch18-3-l2-2"))),
  "L2-2(b) 反面事件是「4 次都是正面」，不是「4 次都是反面」");
ok(/"4 heads"/.test(q183("ch18-3-l2-2").answers[1].note.en),
  "L2-2(b) 英文反面事件寫成 4 heads");
ok(q183("ch18-3-l2-7").answers[0].math === "\\frac{5}{9}" &&
  q183("ch18-3-l2-7").solution.steps[1].math === "\\frac{5}{9}" &&
  !/=\s*\\frac\{2\}\{3\}/.test(JSON.stringify(q183("ch18-3-l2-7"))),
  "L2-7(a) 答案是 5/9（最簡），不會再出現「5/9 = 2/3」");
ok(q183("ch18-3-l2-8").stem.zh.indexOf("$180$") > 0 &&
  q183("ch18-3-l2-8").stem.en.indexOf("180") > 0,
  "L2-8 總人數改為 180（原本 160 但「至少一份」要 120 + 138 − 96 = 162 人）");
ok(!/binom\{6\}\{3\}/.test(JSON.stringify(q183("ch18-3-l2-10").solution)) &&
  !/combinations/i.test(JSON.stringify(q183("ch18-3-l2-10").solution)),
  "L2-10(b) 已刪除「有放回卻用 C(6,3)」的錯誤另解（排列數 C(3,2) 本身仍然正確）");
ok(q183("ch18-3-l1-19").answers[1].math === "\\frac{7}{13} \\times \\frac{6}{12} = \\frac{7}{26}",
  "L1-19(b) 官方答案 7/26（不放回，分母由 13 變 12）");
ok(q183("ch18-3-l2-5").answers[0].math ===
  "0.2 \\times 0.7 \\times 0.1 + 0.2 \\times 0.3 \\times 0.9 + 0.8 \\times 0.7 \\times 0.9 = 0.572",
  "L2-5(a) 官方答案 0.572（恰好兩人遲到的三種情況）");
ok(q183("ch18-3-l2-9").answers[1].math === "1 - \\frac{12}{65} - \\frac{4}{91} = \\frac{27}{35}",
  "L2-9(b) 官方答案 27/35（反面是全朱古力或全牛油，兩種都要減）");
ok(q183("ch18-3-l2-11").answers[1].math ===
  "2 \\times \\left(\\frac{2}{12} \\times \\frac{10}{11}\\right) \\times \\frac{1}{10} = \\frac{1}{33}",
  "L2-11(b) 官方答案 1/33（前兩人中一金，第三位抽到剩下的 1 條金）");
ok(q183("ch18-3-sm-31").answers[0].math ===
  "\\frac{3}{8} + \\frac{5}{8} \\times \\frac{4}{7} \\times \\frac{3}{6} + \\frac{5}{8} \\times \\frac{4}{7} \\times \\frac{3}{6} \\times \\frac{2}{5} \\times \\frac{3}{4} = \\frac{17}{28}" &&
  q183("ch18-3-sm-31").answers[1].math === "\\frac{11}{28} < \\frac{17}{28}",
  "SM-31 官方答案 17/28 對 11/28（Helena 可在第 1、3、5 次抽中，先手確實較有利）");
ok(q183("ch18-3-ct-34").answers[1].math ===
  "56 \\times \\frac{1}{14} + 14 \\times \\frac{1}{7} + 0 \\times \\frac{11}{14} = 6 \\text{ dollars}",
  "CT-34(b) 官方期望收益 6 元（同時抽兩張用組合，28 種）");
const ct34 = q183("ch18-3-ct-34");
ok(!/\*\*/.test(read("data/src/ch18-3.json")),
  "18.3 不用 Markdown **（前端不支援）");
ok(!ct34.stem.en.includes("$") && ct34.parts.every((p) => !(p.en || "").includes("$")),
  "CT-34 金額寫成 dollars，不用 $ 符號（會撞 KaTeX 的數學分界）");

/* 頁面渲染 ＋ 真 KaTeX */
const c183 = boot("quiz.html", "?c=ch18-3&p=0");
ok(c183.$$("#pagenav .pg").length === 56,
  "18.3 分頁列 = 總覽 + 55 題（實際 " + c183.$$("#pagenav .pg").length + "）");
ok(c183.$$("#pagenav .pg-sec").length === 6, "18.3 分頁列有 6 個分段標題");
ok(c183.$$(".cc").length === 4, "18.3 總覽渲染出 4 張教學卡");
ok(c183.$$(".cc .fig svg").length === 2 &&
  /0\.75 × 0\.6 = 0\.45/.test(c183.$$(".cc .fig svg").map((s) => s.innerHTML).join("")),
  "總覽的樹狀圖卡上真的畫出兩幅樹（等機會／非等機會），並列出路徑機會");
const c183l14 = boot("quiz.html", "?c=ch18-3&p=9", null, "show");
const ashaSvg = c183l14.$(".fig svg");
ok(!!c183l14.$('.q-card[data-qid="ch18-3-l1-4"]') && !!ashaSvg &&
  /1\/2 × 2\/3 = 1\/3/.test(ashaSvg.innerHTML) &&
  /1\/2 × 1\/3 = 1\/6/.test(ashaSvg.innerHTML) &&
  /2\/3/.test(ashaSvg.innerHTML),
  "L1-4 的解法步驟內顯示 Asha／Luna 樹狀圖，(a) 1/3、(b) 1/6 的路徑機會齊全");
ok(c183.$$(".katex-error").length === 0, "18.3 教學卡全部數式 KaTeX 渲染成功");
ok(!/\{\{math:/.test(c183.$("#quiz-body").textContent), "18.3 總覽沒有殘留 {{math:}} 佔位符");

const all183 = [];
for (let i = 1; i <= 55; i++) all183.push(boot("quiz.html", "?c=ch18-3&p=" + i, null, "show"));
ok(all183.every((t) => t.$$(".sol-card").length === 1 && t.$$(".sol-card .steps .step").length > 0),
  "18.3 每題都有逐步題解");
ok(all183.every((t) => !!t.$(".sol-card .tip") && t.$$(".sol-card .trap").length > 0),
  "18.3 每題都有技巧與常見錯誤");
ok(all183.every((t) => t.$$(".katex-error").length === 0), "18.3 全部 55 題 KaTeX 零錯誤");
ok(all183.every((t) => !!t.$(".q-stem .l-zh") && !!t.$(".q-stem .l-en")),
  "18.3 所有題幹均有中英版本");
ok(all183.every((t) => !/\$/.test(t.$(".q-stem").textContent)), "18.3 題幹全部已渲染（無殘留 $）");
ok(P183_DATA.sections.every((s) => s.questions.every((q) =>
  q.solution.steps.every((st) => (st.highlight || []).length >= 1))),
  "18.3 每個步驟都有 highlight 重點框（資料層）");
ok(P183_DATA.sections.every((s) => s.questions.every((q) => (q.parts || []).length >= 1 &&
  q.parts.reduce((t, p) => t + p.marks, 0) === q.marks)),
  "18.3 每題 parts 分數加總＝題目分數");
ok(!LABEL_WORDS.some((w) => read("data/src/ch18-3.json").includes(w)),
  "18.3 全部內容沒有標籤學生的字眼");
all183.forEach((t) => t.dom.window.close());
all183.length = 0;

/* ── 6f. 課本練習：第 18 章 → 18.4 概率與計數 ─────────────────────────── */
console.log("\n== 第 18 章 · 18.4 概率與計數（課本練習頁）==");
const P184 = INDEX.parts.filter((p) => p.id === "ch18-4")[0] || {};
ok(P184.stats && P184.stats.questions === 36 && P184.stats.marks === 140,
  "18.4 共 36 題 · 140 分（實際 " +
  (P184.stats ? P184.stats.questions + " 題 · " + P184.stats.marks + " 分" : "缺 stats") + "）");
ok((P184.sections || []).length === 5 && (P184.qids || []).length === 36,
  "18.4 分 5 段（課堂例題／判斷／L1／L2／挑戰）且 qids 數目正確");
const P184_JS = read("data/ch18-4.js");
const P184_DATA = JSON.parse(P184_JS.slice(P184_JS.indexOf("{"), P184_JS.lastIndexOf("}") + 1));
const q184 = (id) => P184_DATA.sections
  .reduce((a, s) => a.concat(s.questions || []), []).filter((q) => q.id === id)[0] || {};
ok(P184_DATA.sections.map((s) => s.id).join(",") === "CE,SC,L1,L2,SM",
  "18.4 分段順序＝課堂例題／判斷題／L1／L2／挑戰題（沒有跨課題段）");
ok((P184_DATA.cards || []).length === 4, "18.4 有 4 張教學卡");
ok(P184_DATA.cards.every((c) => (c.math || []).length > 0 && c.warn && c.vocab),
  "18.4 每張卡都有數式、常犯錯誤與詞彙 chips");

/* 官方解答逐題核對，見 data/raw/ch18-4-source.md */
ok(q184("ch18-4-sc").answers.filter((a) => a.tf === false).map((a) => a.part).join(",") === "(b),(e)",
  "判斷題：錯的是 (b)、(e)（(b) 漏了一奇一偶、(e) 漏乘中間四位的 4!）");
ok(q184("ch18-4-l1-13").answers[0].math.indexOf("\\frac{1}{143}") > 0,
  "L1-13(a) 官方答案 1/143（9 / 1287）");
ok(q184("ch18-4-l1-16").answers[0].math.indexOf("\\frac{7}{33}") > 0 &&
  q184("ch18-4-l1-16").answers[1].math.indexOf("\\frac{8}{33}") > 0,
  "L1-16 官方答案 7/33、8/33（藍或黑合併成 7 把；三色各一 4 × 5 × 2）");
ok(q184("ch18-4-l2-21").answers[1].math.indexOf("\\frac{1}{14}") > 0,
  "L2-21(b) 官方答案 1/14（首位 8 配末位 4；首位 9 配末位 4 或 8）");
ok(q184("ch18-4-l2-25").answers[2].math.indexOf("\\frac{280}{759}") > 0,
  "L2-25(b) 官方答案 280/759（條件概率：分子用 (a)(i)、分母用 (a)(ii)）");
ok(q184("ch18-4-l2-28").answers[2].math.indexOf("\\frac{31}{143}") > 0,
  "L2-28(c) 官方答案 31/143（反面是 0 對與恰好 1 對夫婦）");
ok(q184("ch18-4-sm-29").answers[1].math.indexOf("\\frac{1}{15015}") > 0,
  "SM-29(b) 官方答案 1/15015（紅綁一件 ＋ 2 個白共 3 件，4 個金插入 4 個空隙）");
ok(q184("ch18-4-sm-30").answers[0].math.indexOf("60480") > 0 &&
  q184("ch18-4-sm-30").answers[1].math.indexOf("\\frac{9}{28}") > 0 &&
  q184("ch18-4-sm-30").answers[2].math.indexOf("\\frac{3}{280}") > 0,
  "SM-30 官方答案 60480 種、9/28、3/280（分母是 P(9,6)）");
ok(q184("ch18-4-sm-31").answers[1].math.includes("\\frac{n}{2^n}") &&
  q184("ch18-4-sm-31").answers[2].math.includes("_{n-1}") &&
  q184("ch18-4-sm-31").answers[2].math.includes("C^n_1"),
  "SM-31 官方答案 n/2^n，並同意（C(n,1) = C(n,n−1)）");
ok(!/\*\*/.test(read("data/src/ch18-4.json")),
  "18.4 不用 Markdown **（前端不支援）");

/* 2026-10-20 老師審閱：三個數學問題 ＋ 表達/術語修正，斷言防止走回頭路。 */
ok(q184("ch18-4-l1-9").answers[0].math === "\\frac{7!}{8!} = \\frac{1}{8}" &&
  q184("ch18-4-l1-9").solution.steps[1].math === "\\frac{7!}{8!} = \\frac{1}{8}" &&
  !/7 \\times 7!/.test(JSON.stringify(q184("ch18-4-l1-9"))),
  "L1-9 是 7!/8! = 1/8（綁成一件後只有 7 組，不是 7 × 7! 重複計算）");
ok(/三人相鄰/.test(q184("ch18-4-ce3").parts[0].zh) &&
  /immediately between/.test(q184("ch18-4-ce3").parts[0].en),
  "CE3(a) 題意寫明「三人相鄰／immediately between」，與 1/28 的捆綁解法一致");
ok(q184("ch18-4-ce3").solution.steps[0].math === "6! \\times 2" &&
  !/\\frac\{2\}\{6\}/.test(JSON.stringify(q184("ch18-4-ce3").solution.steps)),
  "CE3(a) 題解不再出現 2/6 = 1/3（那是「不必相鄰」的答案，與 1/28 矛盾）");
/* 老師指定：CE3(b)「不相鄰」用插空法，6! × P(7,2) / 8! = 3/4 */
const ce3b = q184("ch18-4-ce3").solution.steps.filter((st) => st.part === "(b)");
ok(ce3b.length === 2 && ce3b[0].math === "6! \\times P^7_2" &&
  /7\$ 個空隙/.test(ce3b[0].zh) && /6 \+ 1 = 7/.test(ce3b[0].zh) &&
  /P\^7_2/.test(ce3b[0].zh),
  "CE3(b) 主解法是插空法：先排其餘 6 人，6 + 1 = 7 個空隙，放進 2 人用 P(7,2)");
ok(q184("ch18-4-ce3").answers[1].math === "\\frac{6! \\times P^7_2}{8!} = \\frac{3}{4}" &&
  /1 - \\frac\{2 \\times 7!\}\{8!\}/.test(ce3b[1].zh),
  "CE3(b) 答案 6!×P(7,2)/8! = 3/4，並保留反面法作核對");
ok(/空隙數漏了兩端/.test(q184("ch18-4-ce3").solution.traps[1].label) &&
  /binom\{7\}\{2\}/.test(q184("ch18-4-ce3").solution.traps[2].zh),
  "CE3(b) 陷阱針對插空法：漏了兩端空隙、用 C(7,2) 忘了 2!");
ok(/6\$ 個單位/.test(q184("ch18-4-l1-10").solution.steps[2].zh) &&
  /\\frac\{6!\}\{7!\}/.test(q184("ch18-4-l1-10").solution.steps[2].zh),
  "L1-10(b) 2 人綁成 1 件後只剩 6 個單位（6!/7! = 1/7），不是 7 個單位");
ok(!/a fair dice/.test(read("data/src/ch18-4.json")) &&
  /a fair die 3 times/.test(q184("ch18-4-l1-6").stem.en),
  "18.4 骰子單數寫 a fair die（複數才用 dice）");
ok(/respectively/.test(q184("ch18-4-l1-7").parts[1].en),
  "L1-7(b) 加 respectively，與 1/72（不含 2!）的答案一致");
ok(/^Given that at least 1 girl is selected, find the probability that 3 boys and 2 girls are selected\.$/
  .test(q184("ch18-4-l2-25").parts[2].en),
  "L2-25(b) 用標準 DSE 條件概率語序，刪去 to answer questions");
ok(!P184_DATA.sections.some((s) => s.questions.some((q) =>
  (q.parts || []).some((p) => (p.en || "").trim() === "Find the required probability."))),
  "18.4 不再有「Find the required probability.」的單句 parts（改為承接題幹的核心短語）");
ok(read("data/src/ch18-4.json").indexOf("數法") < 0,
  "18.4 中文不再用口語「數法」（改用「所有可能結果的數目／有利結果的數目」）");
ok(/所有可能結果的數目/.test(P184_DATA.cards.filter((c) => c.id === "ch18-4-c01")[0].title.zh),
  "c01 標題改為「概率＝有利結果的數目 ÷ 所有可能結果的數目」");
ok(/插空法/.test(P184_DATA.cards.filter((c) => c.id === "ch18-4-c03")[0].body.zh),
  "c03 補上插空法三步模版");

/* 2026-10-28 老師指示：教學卡要淺白直接、每個算式都要有題目背景；
   c03 由「方法一／二／三」改為「常見題型（Scenario）」，並貫穿 10 男 6 女 選 4 人的例子 */
const card184 = (id) => P184_DATA.cards.filter((c) => c.id === id)[0] || { body: {}, math: [] };
ok(card184("ch18-4-c04").body.zh &&
  /同一套標準/.test(card184("ch18-4-c04").body.zh) &&
  /不放回/.test(card184("ch18-4-c04").body.zh),
  "c04 講分子分母要用同一套標準，並指出 C／P／! 要求物件不同、無放回");
ok(/\(Q\.6\)/.test(card184("ch18-4-c04").body.en) &&
  card184("ch18-4-c04").body.en.indexOf("C^6_3") > 0,
  "c04 用第 6 題（擲骰 P(6,3)/6³ 而非 C(6,3)/6³）做反例");
ok(/Scenario 1/.test(card184("ch18-4-c03").body.en) &&
  /Scenario 3/.test(card184("ch18-4-c03").body.en) &&
  !/Method 1/.test(card184("ch18-4-c03").body.en),
  "c03 英文改成常見題型 Scenario 1／2／3，不再自稱三種解法");
ok(/題型一/.test(card184("ch18-4-c03").body.zh) &&
  /題型三/.test(card184("ch18-4-c03").body.zh),
  "c03 中文用題型一／二／三分類");

/* 每個算式都要交代背景：數字例子要寫齊 10 男 6 女、16 人、4 男 2 女 */
ok(card184("ch18-4-c03").math.join(" ").indexOf("\\frac{720}{1820}") > 0 &&
  /10 男 6 女/.test(card184("ch18-4-c03").body.zh) &&
  card184("ch18-4-c03").math.join(" ").indexOf("\\frac{36}{91}") > 0,
  "c03 的 C(10,3)C(6,1)/C(16,4) 有 10 男 6 女選 4 人的背景，並算出 36/91");
ok(/4 男 2 女/.test(card184("ch18-4-c03").body.zh) &&
  /6! = 720/.test(card184("ch18-4-c03").body.en) &&
  /\\frac\{4! \\times P\^5_2\}\{6!\}/.test(card184("ch18-4-c03").math[1]),
  "c03 插空法用 4 男 2 女的概率題（480/720 = 2/3），不只是排法數");
ok(/求 2 名女生不相鄰的概率/.test(card184("ch18-4-c03").body.zh) &&
  /Find the probability that the 2 girls are not next to each other/.test(
    card184("ch18-4-c03").body.en),
  "c03 題型二有明確的「求概率」問法（與 18.4 概率主題一致）");
ok((card184("ch18-4-c03").body.en.match(/probability/g) || []).length >= 3,
  "c03 三個題型都以概率作結（英文 probability 出現 3 次以上）");
ok(/\\frac\{10\}\{16\}/.test(card184("ch18-4-c01").math.join(" ")) &&
  /C\^\{16\}_2/.test(card184("ch18-4-c01").math.join(" ")),
  "c01 常犯錯誤補上「逐步相乘 = 用 C」的雙方法對比（10/16 × 9/15 = C(10,2)/C(16,2)）");
ok(/10 男 6 女/.test(card184("ch18-4-c01").warn.zh) &&
  /10 boys and 6 girls/.test(card184("ch18-4-c01").warn.en) &&
  /10 boys and 6 girls/.test(card184("ch18-4-c04").body.en),
  "c01／c04 統一用 10 男 6 女選 4 人做貫穿例子（C(16,4) 有背景）");
ok((P184_DATA.introSteps || []).length === 5 &&
  /次序不重要/.test(P184_DATA.introSteps[1].zh) &&
  /symmetry/.test(P184_DATA.introSteps[3].en),
  "總覽補上 5 條「點做這份卷」指引（C／P 判斷、對稱性、分數代號）");

/* 頁面渲染 ＋ 真 KaTeX */
const c184 = boot("quiz.html", "?c=ch18-4&p=0");
ok(c184.$$("#pagenav .pg").length === 37,
  "18.4 分頁列 = 總覽 + 36 題（實際 " + c184.$$("#pagenav .pg").length + "）");
ok(c184.$$("#pagenav .pg-sec").length === 5, "18.4 分頁列有 5 個分段標題");
ok(c184.$$(".cc").length === 4, "18.4 總覽渲染出 4 張教學卡");
ok(c184.$$('.demo[data-demo="tie-up"]').length === 1,
  "18.4 總覽的綑綁法卡有 tie-up 互動示範（實際 " +
  c184.$$('.demo[data-demo="tie-up"]').length + "）");
ok(c184.$$(".katex-error").length === 0, "18.4 教學卡全部數式 KaTeX 渲染成功");
ok(!/\{\{math:/.test(c184.$("#quiz-body").textContent), "18.4 總覽沒有殘留 {{math:}} 佔位符");

const all184 = [];
for (let i = 1; i <= 36; i++) all184.push(boot("quiz.html", "?c=ch18-4&p=" + i, null, "show"));
ok(all184.every((t) => t.$$(".sol-card").length === 1 && t.$$(".sol-card .steps .step").length > 0),
  "18.4 每題都有逐步題解");
ok(all184.every((t) => !!t.$(".sol-card .tip") && t.$$(".sol-card .trap").length > 0),
  "18.4 每題都有技巧與常見錯誤");
ok(all184.every((t) => t.$$(".katex-error").length === 0), "18.4 全部 36 題 KaTeX 零錯誤");
ok(all184.every((t) => !!t.$(".q-stem .l-zh") && !!t.$(".q-stem .l-en")),
  "18.4 所有題幹均有中英版本");
ok(all184.every((t) => !/\$/.test(t.$(".q-stem").textContent)), "18.4 題幹全部已渲染（無殘留 $）");
ok(P184_DATA.sections.every((s) => s.questions.every((q) =>
  q.solution.steps.every((st) => (st.highlight || []).length >= 1))),
  "18.4 每個步驟都有 highlight 重點框（資料層）");
ok(P184_DATA.sections.every((s) => s.questions.every((q) => (q.parts || []).length >= 1 &&
  q.parts.reduce((t, p) => t + p.marks, 0) === q.marks)),
  "18.4 每題 parts 分數加總＝題目分數");
/* 步驟分：共用分母的步驟可以沒有標記，但加總要等於題目分數 */
const markTokens = (m) => ((m || "").match(/\d*[MA]/g) || []).length;
const stepMarks = (q) => q.solution.steps.reduce((t, st) => t + markTokens(st.marking), 0);
ok(P184_DATA.sections.every((s) => s.questions.every((q) => stepMarks(q) === q.marks)),
  "18.4 每題 steps 的 (1M)/(1A) 加總＝題目分數");
ok(!LABEL_WORDS.some((w) => read("data/src/ch18-4.json").includes(w)),
  "18.4 全部內容沒有標籤學生的字眼");
all184.forEach((t) => t.dom.window.close());
all184.length = 0;

/* 2026-10-28 老師拍板：c03 的綑綁法掛上 `tie-up` 示範（同 5 人 A、B 相鄰的例子一致）；
   其餘三張卡保持靜態（下捨入示範仍然掛在 18.2 c02） */
const demo184 = P184_DATA.cards.filter((c) => c.demo);
ok(demo184.length === 1 && demo184[0].id === "ch18-4-c03" &&
  demo184[0].demo.type === "tie-up" &&
  !!demo184[0].demo.caption.zh && !!demo184[0].demo.caption.en,
  "18.4 只有 c03（綑綁法）有 tie-up 示範，中英說明齊全");
ok(P184_DATA.cards.filter((c) => c.id !== "ch18-4-c03").every((c) => !c.demo),
  "18.4 其餘三張教學卡保持靜態");

/* ── 7. 進度記錄（新開頁面仍記得）────────────────────────────────────── */
console.log("\n== 進度 ==");
const saved = JSON.stringify({ done: { "ch10-A1": true, "ch10-A2": true }, picked: { "ch10-A1": "B" } });
const back = boot("index.html", "", saved);
ok(!!back.$(".part-btn.doing") && back.$$(".part-btn.done").length === 0,
  "有進度但未完成的卡會標 .doing（左側色條轉靛藍）");
const cssBar = read("assets/style.css");
ok(/\.part-btn::before\b/.test(cssBar) && /\.part-btn\.doing::before/.test(cssBar) &&
  /--bar-idle/.test(cssBar) && /--bar-off/.test(cssBar),
  "style.css 有狀態色條（四狀態：idle／doing／done／off）");
ok(/已掌握 18%/.test((back.$(".part-btn .t-meta") || {}).textContent || ""),
  "首頁顯示已掌握百分比（2/11 = 18%）");
ok(back.$$(".part-btn .ring.full").length === 0, "未完成時進度環不是 full");

/* ── 6c. 第 11 章 11.1：圓形基本性質（教學卡 ＋ 逐步圖解）──────────── */
console.log("\n== 第 11 章 · 11.1 圓形的基本性質 ==");
const P11_DATA = JSON.parse(read("data/src/ch11-1.json"));
const p11 = boot("quiz.html", "?c=ch11-1");
ok(P11_DATA.cards.length === 6, "11.1 有六張教學卡（實際 " + P11_DATA.cards.length + "）");
ok(P11_DATA.cards.filter((c) => c.demo && c.demo.type === "circle").length === 4,
  "其中四張有 circle 逐步圖解示範（定理一至定理四，連證明）");
ok(p11.$$(".cg").length === 4, "總覽頁嵌入了 4 個圖解（實際 " + p11.$$(".cg").length + "）");
ok(p11.$$(".parts").length === 1 && p11.$$(".parts-svg").length === 2,
  "「圓的各部分」有兩個固定圖（實際 " + p11.$$(".parts-svg").length + "）");
ok(p11.$$(".parts-chip").length === 8,
  "八個名詞各有一個按鈕（實際 " + p11.$$(".parts-chip").length + "）");
ok(p11.$$(".parts-chip[aria-pressed=\"true\"]").length === 1,
  "開頁時只亮起一個名詞（和弦）");
ok(p11.$$(".cg-svg").every((s) => s.querySelectorAll(".cg-label").length >= 3),
  "每個圖解都畫了點與字母");
ok(p11.$$(".cg-next").every((b) => /Next step/.test(b.textContent)),
  "每個圖解都有「下一步 Next step」按鈕");

const p11q = boot("quiz.html", "?c=ch11-1&p=3");
ok(!!p11q.$(".cg-svg"), "題目頁有逐步圖解");
const cgNext = p11q.$(".cg-next");
const arcsBefore = p11q.$$(".cg-arc").length;
const initial111Figure = p11q.$(".cg-svg").textContent;
cgNext.click();
ok(p11q.$$(".cg-arc").length >= arcsBefore && !!p11q.$(".cg-equation"),
  "按「下一步」會畫出第一拍");
ok(/1 \/ \d+/.test((p11q.$(".cg-count") || {}).textContent || ""),
  "計數器由 1 開始（" + ((p11q.$(".cg-count") || {}).textContent || "") + "）");
cgNext.click();
ok(/2 \/ \d+/.test((p11q.$(".cg-count") || {}).textContent || ""), "再按一下就到第 2 步");
const cgBack = p11q.$(".cg-back");
ok(!!cgBack && !cgBack.disabled, "有「上一步 Back」按鈕，而且走到第 2 步時可用");
cgBack.click();
ok(/1 \/ \d+/.test((p11q.$(".cg-count") || {}).textContent || ""),
  "「上一步」退回第 1 步（" + ((p11q.$(".cg-count") || {}).textContent || "") + "）");
const cgRestart = p11q.$(".cg-restart");
cgRestart.click();
ok(p11q.$(".cg-svg").textContent === initial111Figure && /0 \/ \d+/.test((p11q.$(".cg-count") || {}).textContent || ""),
  "「重播 Restart」保留原題資料並回到第 0 步");

ok(P11_DATA.sections[1].questions.every((q) => q.anim),
  "Level 1 每題都有 anim 圖解資料");
ok(P11_DATA.sections[1].questions.every((q) => {
  const pts = (q.anim.points || {});
  return Object.keys(pts).length >= 3 && (q.anim.steps || []).length >= 3;
}), "每個圖解至少 3 個點與 3 拍");
ok(P11_DATA.sections[1].questions.every((q) =>
  (q.anim.steps || []).every((s) => (s.arcs || []).every((a) => a.length >= 4))),
  "每一拍的角都寫明頂點、兩點、標籤與顏色");

const readers111 = P11_DATA.sections.flatMap((s) => s.questions).filter((q) => q.anim).map((q) => q.anim)
  .concat(P11_DATA.cards.filter((c) => c.demo && c.demo.type === "circle").map((c) => c.demo.opts.anim));
ok(readers111.length === 37 && readers111.every((anim) => anim.layout === "side-by-side"),
  "11.1: all 33 animated questions and four theorem cards use the reading panel");
let lesson111Valid = true, replay111Valid = true, construction111Valid = true;
for (const anim of readers111) {
  p11q.doc.body.replaceChildren();
  p11q.ctx.window.S5A_CIRCLE.mount(p11q.doc.body, anim);
  const initial = p11q.$(".cg-svg").textContent, states = [];
  let segments = new Set();
  for (const [index, step] of anim.steps.entries()) {
    p11q.$(".cg-next").click();
    const now = p11q.$$("[data-segment]").map((n) => n.getAttribute("data-segment"));
    if ([...segments].some((key) => !now.includes(key)) || new Set(now).size !== now.length) construction111Valid = false;
    segments = new Set(now);
    if (p11q.$(".cg-progress .l-en").textContent !== `Step ${index + 1} of ${anim.steps.length}` ||
        p11q.$(".cg-ref").textContent !== (step.ref || "") || p11q.$$(".katex-error").length ||
        p11q.$$(".cg-en .cg-equation annotation").map((n) => n.textContent).join("\n") !==
          step.mathLines.map((line) => "\\displaystyle " + line).join("\n")) lesson111Valid = false;
    states.push([p11q.$(".cg-svg").textContent, p11q.$(".cg-say").textContent, [...segments]]);
  }
  p11q.$(".cg-back").click();
  if (JSON.stringify([p11q.$(".cg-svg").textContent, p11q.$(".cg-say").textContent,
    p11q.$$("[data-segment]").map((n) => n.getAttribute("data-segment"))]) !== JSON.stringify(states.at(-2))) replay111Valid = false;
  p11q.$(".cg-restart").click();
  if (p11q.$(".cg-svg").textContent !== initial || p11q.$(".cg-equation") ||
      p11q.$(".cg-ref").textContent || !p11q.$(".cg-back").disabled) replay111Valid = false;
}
ok(lesson111Valid, "11.1: all steps render the matching bilingual formulas and saved reasons");
ok(construction111Valid, "11.1: constructed segments persist without duplicate copies in every player");
ok(replay111Valid, "11.1: Back and Restart restore the matching diagram and reading panel");

// The reported failures: temporary sides vanishing, adjacent angles deleting
// one another, old values stacking, and competing highlight colours.
p11q.doc.body.replaceChildren();
p11q.ctx.window.S5A_CIRCLE.mount(p11q.doc.body, {
  points: { O: { centre: true }, A: { at: 0 }, B: { at: 90 }, C: { at: 180 }, D: { between: ["O", "A"] } },
  steps: [
    { rays: [["O", "A", "given"]] },
    { rays: [["O", "C", "claim"]] },
    { arcs: [["O", "A", "B", "x", "given", 26], ["O", "B", "C", "y", "claim", 26]] },
    { arcs: [["O", "D", "B", "40°", "claim", 44]] },
    { lines: [["O", "A", "claim"], ["A", "O", "claim"]],
      arcs: [["O", "A", "B", "40°", "claim", 44]], radii: ["B"] }
  ]
});
p11q.$(".cg-next").click(); p11q.$(".cg-next").click();
ok(!!p11q.$('[data-segment="A:O"]') && !!p11q.$('[data-segment="C:O"]'),
  "Constructed angle sides remain when the highlight moves to a different side");
p11q.$(".cg-next").click();
ok(p11q.$$(".cg-val").map((n) => n.textContent).sort().join(",") === "x,y",
  "Different angles at the same vertex survive even when their drawing radii match");
p11q.$(".cg-next").click();
ok(p11q.$$(".cg-val").map((n) => n.textContent).sort().join(",") === "40°,y",
  "A new value replaces the same angle even with a new radius and collinear ray endpoint");
p11q.$(".cg-next").click();
ok(p11q.$$('[data-segment="A:O"]').length === 1 &&
   p11q.$$('[data-ray="B:O"]').length === 1 && p11q.$('[data-ray="B:O"]').classList.contains("radii"),
  "Repeated constructions deduplicate; the equal-radius highlight has one consistent green stroke");

console.log("\n== 11.2 CE3: construct the chord distance step by step ==");
const chordPart = JSON.parse(read("data/src/ch11-2.json"));
const chordQuestions = chordPart.sections.flatMap((section) => section.questions);
const chordCE3 = chordQuestions.find((q) => q.id === "ch11-2-ce-3");
const chordAnim = chordCE3.anim;
function chordPoint(name) {
  const point = chordAnim.points[name];
  if (point.centre) return [0, 0];
  const radians = point.at * Math.PI / 180;
  return [Math.cos(radians), Math.sin(radians)];
}
const chordA = chordPoint("A"), chordB = chordPoint("B"), chordC = chordPoint("C"), chordD = chordPoint("D");
ok(Math.abs(chordA[0] - chordB[0]) < 1e-10 && Math.abs(chordC[0] - chordD[0]) < 1e-10 &&
  chordA[0] < 0 && chordD[0] > 0 && chordA[1] > 0 && chordB[1] < 0 &&
  Math.abs((chordA[1] - chordB[1]) * 10 - 16) < 1e-10 &&
  Math.abs((chordD[0] - chordA[0]) * 10 - 12) < 1e-10,
  "Matches source orientation; radius 10, vertical chords 16, separation exactly 12");
// Reuse the completed geometry context; avoid retaining another full KaTeX window.
const chordPage = p11q;
chordPage.doc.body.replaceChildren();
chordPage.ctx.window.S5A_CIRCLE.mount(chordPage.doc.body, chordAnim);
ok(chordPage.$$(".cg-seg").length === 2 && chordPage.$$(".cg-draw").length === 0 &&
  chordPage.$$(".cg-pt").filter((node) => node.style.opacity === "0").length === 3 &&
  /original figure/.test(chordPage.$(".cg-en").textContent),
  "Initial diagram contains only the original chords; O, M, N and construction lines are not revealed");
chordPage.$(".cg-next").click();
ok(chordPage.$$(".cg-length").map((node) => node.textContent).join(",") === "16 cm,16 cm",
  "Step 1 labels the two given 16 cm chords");
chordPage.$(".cg-next").click();
ok(chordPage.$$(".cg-pt").every((node) => node.style.opacity !== "0") &&
  chordPage.$$(".cg-arc").length === 2 && chordPage.$$(".cg-draw").length === 1,
  "Step 2 reveals the perpendicular MN and both right angles");
chordPage.$(".cg-next").click();
ok(chordPage.$$(".cg-tick").length === 8 &&
  chordPage.$('[data-length="AM"]').textContent === "8 cm" &&
  !chordPage.$('[data-length="OA"]'),
  "Step 3 bisects chords with paired ticks and 8 cm labels, before drawing the radius");
chordPage.$(".cg-next").click();
ok(!!chordPage.$(".cg-area") && chordPage.$('[data-length="OA"]').textContent === "10 cm" &&
  !chordPage.$('[data-length="OM"]'),
  "Step 4 highlights right triangle OMA and its 10 cm hypotenuse before revealing OM");
chordPage.$(".cg-next").click();
ok(chordPage.$('[data-length="OM"]').textContent === "6 cm" && !chordPage.$('[data-length="ON"]'),
  "Step 5 shows only the first 6 cm distance");
chordPage.$(".cg-next").click();
ok(chordPage.$('[data-length="ON"]').textContent === "6 cm" && !chordPage.$(".cg-area"),
  "Step 6 uses equal chords to find ON and removes the previous triangle highlight");
chordPage.$(".cg-next").click();
ok(!!chordPage.$('[data-dimension="MN"]') && /12 cm/.test(chordPage.$(".cg-measure").textContent),
  "Final step measures the full chord-to-chord distance, not just one radius-to-chord distance");
chordPage.$(".cg-back").click();
ok(!chordPage.$(".cg-measure") && !chordPage.$(".cg-answer") && !!chordPage.$('[data-length="ON"]'),
  "Back removes the final measurement while retaining the two proven 6 cm distances");
chordPage.$(".cg-restart").click();
ok(chordPage.$$(".cg-length").length === 2 &&
  chordPage.$$(".cg-arc,.cg-area,.cg-measure,.cg-draw,.cg-tick").length === 0 &&
  /0 \/ 7/.test(chordPage.$(".cg-count").textContent),
  "Restart restores the original figure and step 0");

const chordById = (id) => chordQuestions.find((q) => q.id === "ch11-2-" + id);
ok(/40/.test(chordById("l1-1").answers[0].math) &&
  /90/.test(chordById("l1-2").answers[0].math) &&
  /41/.test(chordById("l1-3").answers[0].math),
  "Level 1 questions 1, 2, 3 match the original x, y, z question order");
ok(/SSS/.test(chordById("l1-16").solution.steps[1].en) &&
  /59/.test(chordById("l2-17").solution.steps.at(-1).en) &&
  /4.8/.test(chordById("l2-18").answers[0].math) &&
  /30\\sqrt\{10\}/.test(chordById("l2-22").answers[0].math) &&
  /AB = DE/.test(chordById("l2-27").stem.en) && !/omitted/.test(chordById("l2-27").stem.en),
  "Correct SSS proof, Q17 explanation, Q18 requested chord, Q22 surd and Q27 original equal-chord condition");
ok(["l2-20", "l2-28"].every((id) => chordById(id).parts.length === 2 && chordById(id).answers.length === 2),
  "Q20 and Q28 keep the two separate parts from the source paper");
ok(chordPart.cards.every((card) => card.demo.opts.anim.readable) &&
  chordQuestions.every((q) => q.anim.readable && q.anim.intro.en && q.anim.intro.zh),
  "All 31 questions and five concept cards have readable diagrams and bilingual starting captions");
let wholeChordValid = true, goalsClear = true;
for (const question of chordQuestions) {
  chordPage.doc.body.replaceChildren();
  chordPage.ctx.window.S5A_CIRCLE.mount(chordPage.doc.body, question.anim);
  const hasGoal = !!(question.anim.goal || []).length;
  if (hasGoal && !chordPage.$(".cg-goal-arc")) goalsClear = false;
  for (const step of question.anim.steps) chordPage.$(".cg-next").click();
  if (hasGoal && question.anim.steps.at(-1).clearGoal && chordPage.$(".cg-goal-arc")) goalsClear = false;
  if (chordPage.$$(".cg-svg [d]").some((node) => /NaN|undefined/.test(node.getAttribute("d"))) ||
      chordPage.$$(".katex-error").length) wholeChordValid = false;
  chordPage.$(".cg-back").click();
  if (hasGoal && !chordPage.$(".cg-goal-arc")) goalsClear = false;
  chordPage.$(".cg-restart").click();
}
ok(wholeChordValid, "All 31 animations complete without invalid SVG coordinates or KaTeX errors");
ok(goalsClear, "Target angles appear initially, clear when solved, and return on Back");

const chordReaders = chordQuestions.map((q) => q.anim).concat(
  chordPart.cards.map((card) => card.demo.opts.anim));
ok(chordReaders.length === 36 && chordReaders.every((anim) => anim.layout === "side-by-side"),
  "11.2: all 31 questions and five teaching cards use the synchronised reading panel");
let chordReadingValid = true, chordReplayValid = true;
for (const anim of chordReaders) {
  chordPage.doc.body.replaceChildren();
  chordPage.ctx.window.S5A_CIRCLE.mount(chordPage.doc.body, anim);
  const initialFigure = chordPage.$(".cg-svg").textContent;
  const states = [];
  for (const [index, step] of anim.steps.entries()) {
    chordPage.$(".cg-next").click();
    if (chordPage.$(".cg-progress .l-en").textContent !== `Step ${index + 1} of ${anim.steps.length}` ||
        chordPage.$(".cg-ref").textContent !== (step.ref || "") ||
        chordPage.$$(".cg-en .cg-equation annotation").map((n) => n.textContent).join("\n") !==
          step.mathLines.map((line) => "\\displaystyle " + line).join("\n") ||
        chordPage.$$(".katex-error").length) chordReadingValid = false;
    states.push([chordPage.$(".cg-svg").textContent, chordPage.$(".cg-say").textContent,
      chordPage.$(".cg-ref").textContent]);
  }
  chordPage.$(".cg-back").click();
  if (JSON.stringify([chordPage.$(".cg-svg").textContent, chordPage.$(".cg-say").textContent,
      chordPage.$(".cg-ref").textContent]) !== JSON.stringify(states.at(-2))) chordReplayValid = false;
  chordPage.$(".cg-restart").click();
  if (chordPage.$(".cg-svg").textContent !== initialFigure || chordPage.$(".cg-equation") ||
      chordPage.$(".cg-ref").textContent || !chordPage.$(".cg-back").disabled ||
      !/^Study the figure/.test(chordPage.$(".cg-progress .l-en").textContent)) chordReplayValid = false;
}
ok(chordReadingValid, "11.2: all steps display the matching formula lines and theorem abbreviations");
ok(chordReplayValid, "11.2: Back and Restart restore the matching diagrams, captions and reasons in all 36 players");

console.log("\n== 11.3: complete exercises, curved arc lengths and shaded segments ==");
const arcPart3 = JSON.parse(read("data/src/ch11-3.json"));
const arcQuestions3 = arcPart3.sections.flatMap((section) => section.questions);
ok(arcQuestions3.length === 32 && arcPart3.cards.length === 6,
  "11.3 includes all 32 question pages and six teaching cards");
ok(arcQuestions3.every((question) => question.answers.every((answer) =>
  !String(answer.input || "").includes(","))),
  "Independent unknowns use separate answer boxes");
let arcFiguresValid3 = true;
for (const question of arcQuestions3.filter((q) => q.anim)) {
  chordPage.doc.body.replaceChildren();
  chordPage.ctx.window.S5A_CIRCLE.mount(chordPage.doc.body, question.anim);
  for (const step of question.anim.steps) chordPage.$(".cg-next").click();
  if (chordPage.$$(".cg-svg [d]").some((node) => /NaN|undefined/.test(node.getAttribute("d"))) ||
      chordPage.$$(".katex-error").length) arcFiguresValid3 = false;
  chordPage.$(".cg-restart").click();
}
ok(arcFiguresValid3, "All 31 exercise animations complete without invalid coordinates or formula errors");
const readingQuestions3 = arcQuestions3.filter((q) => q.anim && q.anim.layout === "side-by-side");
ok(readingQuestions3.length === 31 && arcPart3.cards.filter((c) => c.demo).every((c) =>
  c.demo.opts.anim.layout === "side-by-side"),
  "All 31 animated questions and five teaching cards use the synchronised reading panel");
let readingReplayValid3 = true;
for (const question of readingQuestions3) {
  chordPage.doc.body.replaceChildren();
  chordPage.ctx.window.S5A_CIRCLE.mount(chordPage.doc.body, question.anim);
  chordPage.$(".cg-next").click();
  const firstCaption = chordPage.$(".cg-say").textContent;
  const firstFigure = chordPage.$(".cg-svg").textContent;
  chordPage.$(".cg-next").click();
  if (!/^Step 2 of /.test(chordPage.$(".cg-progress .l-en").textContent) ||
      !chordPage.$(".cg-equation .katex")) readingReplayValid3 = false;
  chordPage.$(".cg-back").click();
  if (chordPage.$(".cg-say").textContent !== firstCaption ||
      chordPage.$(".cg-svg").textContent !== firstFigure) readingReplayValid3 = false;
  chordPage.$(".cg-restart").click();
  if (chordPage.$(".cg-equation") || !chordPage.$(".cg-back").disabled ||
      !/^Study the figure/.test(chordPage.$(".cg-progress .l-en").textContent)) readingReplayValid3 = false;
}
ok(readingReplayValid3, "All question captions, formulas and diagrams stay synchronised through Next, Back and Restart");
let cardConstructionsStay3 = true, cardAnglesBothVisible3 = true, cardReplayClean3 = true;
for (const card of arcPart3.cards.filter((c) => c.demo)) {
  const anim = card.demo.opts.anim;
  chordPage.doc.body.replaceChildren();
  chordPage.ctx.window.S5A_CIRCLE.mount(chordPage.doc.body, anim);
  const key = (a, b) => [a, b].sort().join(":");
  const initial = new Set(anim.segments.map((s) => key(s[0], s[1])));
  const expected = new Set(initial);
  for (const step of anim.steps) {
    (step.radii || []).forEach((name) => expected.add(key("O", name)));
    (step.lines || []).forEach((line) => expected.add(key(line[0], line[1])));
    chordPage.$(".cg-next").click();
    const actual = new Set(chordPage.$$("[data-segment]").map((n) => n.getAttribute("data-segment")));
    if ([...expected].some((segment) => !actual.has(segment))) cardConstructionsStay3 = false;
  }
  if (["ch11-3-c01", "ch11-3-c02", "ch11-3-c03"].includes(card.id) &&
      chordPage.$$('.cg-val[data-angle="O"]').filter((n) => n.textContent === "x").length !== 2) {
    cardAnglesBothVisible3 = false;
  }
  chordPage.$(".cg-back").click();
  if (chordPage.$$("[data-segment]").length !== expected.size) cardConstructionsStay3 = false;
  chordPage.$(".cg-restart").click();
  const reset = chordPage.$$("[data-segment]").map((n) => n.getAttribute("data-segment"));
  if (reset.length !== initial.size || reset.some((s) => !initial.has(s))) cardReplayClean3 = false;
}
ok(cardConstructionsStay3, "All five teaching cards retain constructed radii through later steps and Back");
ok(cardAnglesBothVisible3, "Both equal centre-angle labels remain visible in the three equality cards");
ok(cardReplayClean3, "Restart removes construction radii and restores each original teaching figure");
chordPage.doc.body.replaceChildren();
const independentCardHosts3 = [0, 4].map((i) => {
  const host = chordPage.doc.createElement("div");
  chordPage.doc.body.appendChild(host);
  chordPage.ctx.window.S5A_CIRCLE.mount(host, arcPart3.cards[i].demo.opts.anim);
  return host;
});
const independentArc3 = independentCardHosts3[0].querySelector(".cg-arc-guide").getAttribute("d");
independentCardHosts3[0].querySelector(".cg-next").click();
ok(independentCardHosts3[0].querySelector(".cg-arc-guide").getAttribute("d") === independentArc3,
  "A teaching card retains its own circle size when another card has a different radius");
const arcMeasureExample3 = arcQuestions3.find((q) => q.id === "ch11-3-l1-3");
chordPage.doc.body.replaceChildren();
chordPage.ctx.window.S5A_CIRCLE.mount(chordPage.doc.body, arcMeasureExample3.anim);
for (const step of arcMeasureExample3.anim.steps) chordPage.$(".cg-next").click();
ok(chordPage.$('[data-arc-measure="AD"] text').textContent === "y = 16 cm" &&
   chordPage.$$('[data-arc-measure="AD"]').length === 1,
  "The solved arc length replaces its unknown on a curved guide");
chordPage.$(".cg-back").click();
ok(chordPage.$('[data-arc-measure="AD"] text').textContent === "y",
  "Back restores the unknown arc length");
chordPage.$(".cg-restart").click();
ok(chordPage.$('[data-arc-measure="CD"] text').textContent === "x" &&
   chordPage.$('[data-arc-measure="AD"] text').textContent === "y",
  "Restart restores both original arc labels");
chordPage.doc.body.replaceChildren();
chordPage.ctx.window.S5A_CIRCLE.mount(chordPage.doc.body,
  arcQuestions3.find((q) => q.id === "ch11-3-sm-27").anim);
ok(chordPage.$(".cg-region").getAttribute("fill-rule") === "evenodd" &&
   (chordPage.$(".cg-region").getAttribute("d").match(/M/g) || []).length === 2,
  "Q27 shades a semicircle with a genuine unshaded segment cut out");

console.log("\n== 11.4: complete cyclic quadrilaterals and converse tests ==");
const cyclicPart4 = JSON.parse(read("data/src/ch11-4.json"));
const cyclicQuestions4 = cyclicPart4.sections.flatMap((s) => s.questions);
const cyclicReaders4 = cyclicQuestions4.filter((q) => q.anim).map((q) => q.anim)
  .concat(cyclicPart4.cards.filter((c) => c.demo).map((c) => c.demo.opts.anim));
ok(cyclicQuestions4.length === 42 && cyclicReaders4.length === 46 && cyclicPart4.cards.length === 6,
  "11.4: all 4 class exercises, 5 Section Check statements, Q1–Q37 and 6 teaching cards");
ok(cyclicQuestions4.find((q) => q.code === "SC").answers.map((a) => a.tf).join() === "true,false,false,false,true",
  "11.4: Section Check matches all five official answers");
const cyclicOverview4 = boot("quiz.html", "?c=ch11-4&p=0");
ok(cyclicOverview4.$$("#pagenav .pg").length === 43 && cyclicOverview4.$$(".cg-split").length === 5,
  "11.4: overview contains 43 pages and five interactive theorem cards");
const cyclicMeta4 = INDEX.parts.find((p) => p.id === "ch11-4");
ok(cyclicMeta4.stats.questions === 42 && cyclicMeta4.stats.marks === 107 &&
  CW_CHAPTERS.find((c) => c.id === "ch11").sections.some((s) => s.part === "ch11-4"),
  "11.4: chapter registration and 107 teacher-set practice marks agree");
let cyclicReplay4 = true, cyclicFormula4 = true, cyclicSegments4 = true, cyclicPages4 = true, cyclicGivens4 = true;
for (const [index, q] of cyclicQuestions4.entries()) {
  const rendered = boot("quiz.html", `?c=ch11-4&p=${index + 1}`, null, "show");
  if (rendered.$$(".katex-error").length || !rendered.$(".sol-card") ||
      (q.anim && !rendered.$(".cg-split"))) cyclicPages4 = false;
  rendered.dom.window.close();
}
for (const anim of cyclicReaders4) {
  chordPage.doc.body.replaceChildren();
  chordPage.ctx.window.S5A_CIRCLE.mount(chordPage.doc.body, anim);
  const state = () => JSON.stringify([
    chordPage.$(".cg-svg").textContent, chordPage.$(".cg-say").textContent,
    chordPage.$$("[data-segment]").map((n) => n.getAttribute("data-segment"))]);
  const initial = state(), states = [];
  const givenAngles = anim.givens?.arcs || [];
  const initialValues = chordPage.$$(".cg-givens .cg-val").map((n) => n.textContent);
  if (chordPage.$$(".cg-givens path[data-angle-key]").length !== givenAngles.length ||
      givenAngles.some((a) => a[3] !== "90°" && !initialValues.includes(a[3])) ||
      chordPage.$$(".cg-givens [data-tick-key]").length !== (anim.givens?.ticks || []).length ||
      chordPage.$$(".cg-givens [data-arc-measure]").length !== (anim.givens?.arcMeasures || []).length)
    cyclicGivens4 = false;
  let segments = new Set();
  for (const [index, step] of anim.steps.entries()) {
    chordPage.$(".cg-next").click();
    const now = chordPage.$$("[data-segment]").map((n) => n.getAttribute("data-segment"));
    if ([...segments].some((key) => !now.includes(key)) || new Set(now).size !== now.length) cyclicSegments4 = false;
    segments = new Set(now);
    if (chordPage.$(".cg-progress .l-en").textContent !== `Step ${index + 1} of ${anim.steps.length}` ||
        chordPage.$(".cg-ref").textContent !== (step.ref || "") || chordPage.$$(".katex-error").length ||
        chordPage.$$(".cg-en .cg-equation annotation").map((n) => n.textContent).join("\n") !==
          step.mathLines.map((line) => "\\displaystyle " + line).join("\n") ||
        chordPage.$$(".cg-svg [d]").some((n) => /NaN|undefined/.test(n.getAttribute("d")))) cyclicFormula4 = false;
    states.push(state());
  }
  for (let index = states.length - 2; index >= 0; index--) {
    chordPage.$(".cg-back").click();
    if (state() !== states[index]) cyclicReplay4 = false;
  }
  chordPage.$(".cg-restart").click();
  if (state() !== initial || chordPage.$(".cg-equation") || chordPage.$(".cg-ref").textContent ||
      !chordPage.$(".cg-back").disabled) cyclicReplay4 = false;
}
ok(cyclicGivens4, "11.4: all given angles, equal-side marks and arc ratios are visible before Next");
for (const [code, stepIndex] of [["17",2],["23",2],["28",3],["34",3],["35",3]]) {
  const anim = cyclicQuestions4.find((q) => q.code === code).anim;
  chordPage.doc.body.replaceChildren();
  chordPage.ctx.window.S5A_CIRCLE.mount(chordPage.doc.body, anim);
  const givenState = () => chordPage.$(".cg-givens").innerHTML;
  const initial = givenState();
  for (let i=0; i<stepIndex; i++) chordPage.$(".cg-next").click();
  const before = givenState();
  chordPage.$(".cg-next").click();
  const added = givenState() !== before;
  chordPage.$(".cg-back").click();
  const restored = givenState() === before;
  chordPage.$(".cg-restart").click();
  ok(added && restored && givenState() === initial,
    `11.4 Q${code}: extra part-(b) givens appear at that part and are removed by Back/Restart`);
}
ok(cyclicPages4, "11.4: every question page renders bilingual worked solutions with zero KaTeX errors");
ok(cyclicFormula4, "11.4: all 46 players render the matching step, bilingual formulas and saved reasons");
ok(cyclicSegments4, "11.4: auxiliary lines, angle sides and radii persist without duplicate segments");
ok(cyclicReplay4, "11.4: every Back step and Restart restores the matching figure, formulas and reasons");
const cyclicQ22 = cyclicQuestions4.find((q) => q.code === "22");
ok(cyclicQ22.anim.steps.at(-1).mathLines[0] === "\\angle OED=\\angle BOE+\\angle OBE",
  "11.4: Q22 corrects the duplicated angle name in the official solution");
ok(cyclicQuestions4.find((q) => q.code === "37").answers[0].input === "120",
  "11.4: Q37 is included, with the official answer 120°");

console.log("\n== Revision Exercise 11: all 36 long questions and 8 MCs ==");
const revision11 = JSON.parse(read("data/src/ch11-revision.json"));
const revisionQs11 = revision11.sections.flatMap((s) => s.questions);
const revisionReaders11 = revisionQs11.map((q) => q.anim).concat(revision11.cards.map((c) => c.demo.opts.anim));
ok(revisionQs11.length === 44 && revision11.sections.map((s) => s.questions.length).join() === "16,18,2,8",
  "11R: all original questions and groups are present");
ok(revisionQs11.filter((q) => q.type === "mc").map((q) => q.answer).join() === "C,B,A,D,C,C,A,D",
  "11R: all eight official MC answers agree");
const revisionMeta11 = INDEX.parts.find((p) => p.id === "ch11-revision");
ok(revisionMeta11.stats.questions === 44 && revisionMeta11.stats.marks === 110 &&
  CW_CHAPTERS.find((c) => c.id === "ch11").sections.some((s) => s.part === "ch11-revision"),
  "11R: chapter registration and teacher-set marks agree");
const revisionOverview11 = boot("quiz.html", "?c=ch11-revision&p=0");
ok(revisionOverview11.$$("#pagenav .pg").length === 45 && revisionOverview11.$$(".cg-split").length === 5,
  "11R: overview has 45 pages and five interactive revision cards");
let revisionPages11 = true, revisionMC11 = true;
for (const [index, q] of revisionQs11.entries()) {
  const rendered = boot("quiz.html", `?c=ch11-revision&p=${index + 1}`, null, "show");
  if (rendered.$$(".katex-error").length || !rendered.$(".sol-card") || !rendered.$(".cg-split")) revisionPages11 = false;
  if (q.type === "mc") {
    const wrong = Object.keys(q.options).find((key) => key !== q.answer);
    rendered.$(`[data-opt="${wrong}"]`).click();
    if ((rendered.store().done || {})[q.id]) revisionMC11 = false;
    rendered.$("[data-check]").click();
    if ((rendered.store().done || {})[q.id]) revisionMC11 = false;
    rendered.$(`[data-opt="${q.answer}"]`).click();
    if ((rendered.store().done || {})[q.id]) revisionMC11 = false;
    rendered.$("[data-check]").click();
    if (!(rendered.store().done || {})[q.id]) revisionMC11 = false;
  }
  rendered.dom.window.close();
}
ok(revisionPages11, "11R: all 44 pages render bilingual solutions and valid KaTeX");
ok(revisionMC11, "11R: every MC requires submission, accepts retry, and grades the correct option");
let revisionFormula11 = true, revisionReplay11 = true, revisionSegments11 = true;
for (const anim of revisionReaders11) {
  chordPage.doc.body.replaceChildren();chordPage.ctx.window.S5A_CIRCLE.mount(chordPage.doc.body, anim);
  const state = () => JSON.stringify([chordPage.$(".cg-svg").textContent,chordPage.$(".cg-say").textContent,
    chordPage.$$("[data-segment]").map((n) => n.getAttribute("data-segment"))]);
  const initial=state(), states=[];let segments=new Set();
  for (const [index, step] of anim.steps.entries()) {
    chordPage.$(".cg-next").click();
    const now=chordPage.$$("[data-segment]").map((n) => n.getAttribute("data-segment"));
    if ([...segments].some((key) => !now.includes(key)) || new Set(now).size!==now.length) revisionSegments11=false;
    segments=new Set(now);
    if (chordPage.$(".cg-progress .l-en").textContent!==`Step ${index+1} of ${anim.steps.length}` ||
        chordPage.$(".cg-ref").textContent!==(step.ref||"") || chordPage.$$(".katex-error").length ||
        chordPage.$$(".cg-en .cg-equation annotation").map((n)=>n.textContent).join("\n")!==
          step.mathLines.map((line)=>"\\displaystyle "+line).join("\n") ||
        chordPage.$$(".cg-svg [d]").some((n)=>/NaN|undefined/.test(n.getAttribute("d")))) revisionFormula11=false;
    states.push(state());
  }
  for(let index=states.length-2;index>=0;index--){chordPage.$(".cg-back").click();if(state()!==states[index])revisionReplay11=false;}
  chordPage.$(".cg-restart").click();
  if(state()!==initial||chordPage.$(".cg-equation")||chordPage.$(".cg-ref").textContent||!chordPage.$(".cg-back").disabled)revisionReplay11=false;
}
ok(revisionReaders11.length===49 && revisionFormula11,"11R: all 49 players synchronise the figure, bilingual formulas and saved reasons");
ok(revisionSegments11,"11R: all constructed sides and radii persist without duplicate segments");
ok(revisionReplay11,"11R: every backward step and restart restores the matching state");
ok(["3","19","21","24","33"].every((code)=>revisionQs11.find((q)=>q.code===code).solution.tip.en.includes("official")),
  "11R: verified official notation errors are identified in the affected questions");

/* ── 6c-9. 第 11 章章節心得：目錄頁入口卡 ＋ notes.html 全文 ──────────── */
console.log("\n== 第 11 章 · 章節心得（入口卡 ＋ notes.html）==");
const TH11 = JSON.parse(read("data/src/notes/ch11.json"));
const thinkPage = boot("chapter.html", "?ch=ch11");
const notesTile = thinkPage.$('.part-grid a[href="notes.html?ch=ch11"]');
ok(!!TH11 && !!notesTile && notesTile.classList.contains("part-btn"),
  "目錄頁的章節心得是同款節卡（.part-btn）");
ok(thinkPage.$$("#chapter-body > .card").length === 1, "目錄頁冇額外的大卡（只剩章節引言）");
ok(thinkPage.$$(".think-point").length === 0 && thinkPage.$$(".think-shape").length === 0 &&
  thinkPage.$$(".cls-pick").length === 0 && thinkPage.$$(".cg-static").length === 0,
  "目錄頁冇塞入五點／五幅圖／分類器（全文留在心得頁）");
const gridTiles = thinkPage.$$("#chapter-body .part-grid > *");
const ch11Sections = (CW_CHAPTERS.find((c) => c.id === "ch11").sections || []).length;
ok(gridTiles.length === ch11Sections + 1 && gridTiles[gridTiles.length - 1] === notesTile,
  "心得卡與其他節卡同格，排在 11.4／11R 之後（" + (ch11Sections + 1) + " 張）");
ok(new RegExp(TH11.points.length + " 個思考方向").test(notesTile.textContent) &&
  new RegExp(TH11.shapes.length + " 個常見圖形").test(notesTile.textContent),
  "節卡列出「" + TH11.points.length + " 個思考方向 · " + TH11.shapes.length + " 個常見圖形」統計");

const notesPage = boot("notes.html", "?ch=ch11");
ok(!!notesPage.$("#notes-body .think") && notesPage.$$(".think-point").length === TH11.points.length,
  "心得頁列出五個論點");
ok(notesPage.$$(".think-point .think-no").map((n) => n.textContent).join() ===
  TH11.points.map((p) => p.no).join(),
  "論點按 01–0" + TH11.points.length + " 編號列出");
const thinkTitles = notesPage.$$(".think-point .think-h");
ok(thinkTitles.length === TH11.points.length &&
  thinkTitles.map((n) => n.textContent.trim()).join("|") ===
    TH11.points.map((p) => p.title.en).join("|") &&
  !thinkTitles.some((n) => /[\u3400-\u9fff]/.test(n.textContent)),
  "論點標題只印英文（名句原句，連中文版都不譯）");
ok(TH11.points.every((p) => p.title.en && p.subtitle && p.subtitle.zh && p.subtitle.en &&
  p.body.zh && p.body.en) &&
  notesPage.$$(".think-sub").length === TH11.points.length,
  "每個論點都有英文標題、中英副題與中英正文");
ok(notesPage.$$(".think .katex-error").length === 0 &&
  !notesPage.$$(".think-body").some((n) => /\$/.test(n.textContent)),
  "五點正文的 KaTeX 零錯誤，$…$ 全部渲染");
const thinkLinks = notesPage.$$(".think-ex a");
ok(thinkLinks.length >= 5 && thinkLinks.every((a) => /^quiz\.html\?c=ch11/.test(a.getAttribute("href"))),
  "例題連結全部指向第 11 章（" + thinkLinks.length + " 條）");

ok(notesPage.$$(".think-shape").length === TH11.shapes.length &&
  notesPage.$$(".think-shape .cg-static").length === TH11.shapes.length,
  TH11.shapes.length + " 個型態圖用 circle.js 的靜態模式（cg-static）");
const thinkStyle = notesPage.doc.createElement("style");
thinkStyle.textContent = cssText;
notesPage.doc.head.appendChild(thinkStyle);
ok(cssDisp(notesPage, ".think-shape .cg-row") === "none" &&
  cssDisp(notesPage, ".think-shape .cg-say") === "none",
  "型態圖的按鈕與字幕在 CSS 隱藏（只做圖）");
const wantCircleArcs = TH11.shapes.reduce(
  (n, s) => n + ((s.anim.steps[0] || {}).circleArcs || []).length, 0);
ok(notesPage.$$(".think-shape .cg-arc").length >= TH11.shapes.length * 2 &&
  notesPage.$$(".think-shape .cg-circle-arc").length === wantCircleArcs,
  "每幅型態都畫出角度弧，並把「同一條弧」用 accent 標出來（共 " + wantCircleArcs + " 條）");
ok(notesPage.$$(".think-shape .cg-arc").every((n) => {
  const d = n.getAttribute("d") || "";
  return d && !/NaN|undefined/.test(d);
}), "型態圖的弧線都是合法路徑");
const shapeNames = TH11.shapes.map((s) => s.name.en);
ok(["the butterfly", "the fake butterfly", "fortune fan", "dart"].every((n) => shapeNames.includes(n)) &&
  /cyclic quadrilateral/.test(shapeNames.join("|")),
  "保留型態的記憶名稱（真蝴蝶／假蝴蝶／招財進寶／飛鏢／圓內接四邊形）");

const mainCls = notesPage.$$(".cls").pop();
const clsPicks = mainCls ? Array.prototype.slice.call(mainCls.querySelectorAll(".cls-pick")) : [];
ok(clsPicks.length === 4 && mainCls.querySelectorAll(".cls-mark").length === 4,
  "分類器有四隻可點角，圖上亦有四個編號標記");
ok(mainCls.querySelectorAll(".cls-pick[aria-pressed='true']").length === 0 &&
  mainCls.querySelectorAll(".cls-verdict").length === 0,
  "未揀角之前不預設答案");
notesPage.ctx.window.matchMedia = () => ({ matches: true });
clsPicks[1].click();
ok(mainCls.querySelectorAll(".cls-arc.on").length === 1 &&
  mainCls.querySelector(".cls-arc.on").getAttribute("data-angle") === "acd",
  "揀 ∠ACD 只亮那一條弧");
ok(mainCls.querySelectorAll(".cls-row").length === 2, "兩問（頂點／兩臂另一端）都問了");
ok(/圓周角/.test((mainCls.querySelector(".cls-verdict-h") || {}).textContent || "") &&
  /circumference/i.test((mainCls.querySelector(".cls-verdict-h") || {}).textContent || ""),
  "∠ACD 判為「特殊角：圓周角」");
clsPicks[0].click();
ok(/普通角/.test((mainCls.querySelector(".cls-verdict-h") || {}).textContent || ""),
  "∠OCA（一臂止於圓心）判為「普通角」");
clsPicks[2].click();
ok(/圓心角/.test((mainCls.querySelector(".cls-verdict-h") || {}).textContent || ""),
  "∠AOD 判為「特殊角：圓心角」");
clsPicks[3].click();
ok(/普通角/.test((mainCls.querySelector(".cls-verdict-h") || {}).textContent || "") &&
  /AEO/.test((mainCls.querySelector(".cls-sel") || {}).textContent || ""),
  "∠AEO（頂點在交點）判為「普通角」");
ok(mainCls.querySelectorAll(".cls-row-v.l-zh").length === 2 &&
  mainCls.querySelectorAll(".cls-row-v.l-en").length === 2,
  "兩問的答案有中英兩版");

/* 每一點都配一幅圖／示範 */
notesPage.ctx.window.matchMedia = () => ({ matches: true });
const pointFigs = notesPage.$$(".think-point .think-fig");
ok(pointFigs.length === 5, "第 1、3、4、6、7 點有互動示範");
ok(notesPage.$$(".think-illustration").length === 13, "新增十三幅雙語概念圖");
ok(notesPage.$$(".think-point")[1].querySelectorAll(".think-shape").length === TH11.shapes.length,
  "全部常見圖形放在第 2 點內");
ok(notesPage.$$(".think-point").every((p) => p.querySelectorAll("svg").length >= 2),
  "每一節至少有兩幅圖");
const p1picks = pointFigs.length ? pointFigs[0].querySelectorAll(".cls-pick") : [];
ok(p1picks.length === 4, "第一點是「點角亮弧」：四隻角可以點");
p1picks[1].click();
ok(pointFigs[0].querySelectorAll(".cls-arc-hi.on").length === 1,
  "點 ∠ACD 會在圓周亮起弧 AD");
p1picks[0].click();
ok(pointFigs[0].querySelectorAll(".cls-arc-hi.on").length === 0,
  "點 ∠OCA（一臂止於圓心）冇弧可亮");
/* 圓心角（頂點在 O）所對的是劣弧：large-arc-flag 要係 0，而且同圓周角同一條弧 */
const arcHiD = (id) => {
  const n = pointFigs[0].querySelector('[data-arc-hi="' + id + '"]');
  return n ? n.getAttribute("d") || "" : "";
};
const aodArc = arcHiD("aod"), acdArc = arcHiD("acd");
ok(aodArc && /^M[^A]+A[\d.]+ [\d.]+ 0 0 [01] /.test(aodArc),
  "∠AOD 亮的是劣弧（large-arc-flag = 0），不是整個優弧");
ok(aodArc === acdArc, "∠AOD 與 ∠ACD 亮同一條弧 AD（正好示範同一條弧、不同定理）");
ok(/冇弧/.test((pointFigs[0].querySelector(".cls-arcsay") || {}).textContent || ""),
  "冇弧時會講明原因");
// Both classifier modes must show only the selected angle's bilingual hint.
let angleHintsMatch = true;
for (const classifier of [pointFigs[0].querySelector(".cls"), mainCls]) {
  const buttons = [...classifier.querySelectorAll(".cls-pick")];
  for (const i of [0, 1, 2, 3, 2, 1, 0]) {
    buttons[i].click();
    const hints = classifier.querySelectorAll(".cls-hint");
    const expected = TH11.classify.angles[i].hint;
    angleHintsMatch &&= hints.length === 1 &&
      hints[0].querySelector(".l-zh").textContent === expected.zh &&
      hints[0].querySelector(".l-en").textContent === expected.en;
    if (i !== 0) angleHintsMatch &&= !/extend CO|∠FCA/.test(hints[0].textContent);
  }
}
ok(angleHintsMatch, "兩個分類器的四個角各自顯示正確的雙語提示，切換時沒有舊提示殘留");
const noHintHost = notesPage.doc.createElement("div");
notesPage.doc.body.appendChild(noHintHost);
const noHintOpts = JSON.parse(JSON.stringify(TH11.classify));
noHintOpts.hint = {zh:"不應顯示的舊共用提示", en:"Obsolete shared hint"};
noHintOpts.angles.forEach(a => delete a.hint);
notesPage.ctx.window.S5A_DEMO.types.classify(noHintHost, noHintOpts);
noHintHost.querySelector(".cls-pick").click();
ok(!noHintHost.querySelector(".cls-hint"), "沒有專用提示的角不會退回不相關的共用提示");
noHintHost.remove();
const playerFigs = [1, 2, 3, 4].map((i) => pointFigs[i]).filter(Boolean);
ok(playerFigs.length === 4 && playerFigs.every((f) => f.querySelector(".cg-svg")),
  "第 3、4、6、7 點各有逐步動畫（circle.js 播放器）");
ok(playerFigs.every((f) => f.querySelectorAll(".cg-next").length === 1),
  "播放器有「下一步」可以逐格看");
const autoBtns = playerFigs.map((f) => f.querySelector(".cg-auto"));
ok(autoBtns.every((b) => !!b), "四個播放器都有「自動播放」");
autoBtns[0].click();
ok(autoBtns[0].getAttribute("aria-pressed") === "true", "按一下會開始自動播放");
autoBtns[0].click();
ok(autoBtns[0].getAttribute("aria-pressed") === "false", "再按一下會暫停（不會留在背景跑）");

/* 角 ↔ 弧 配對小遊戲 */
const mat = notesPage.$(".mat");
const mPicks = mat ? Array.prototype.slice.call(mat.querySelectorAll(".mat-pick")) : [];
const mHits = mat ? Array.prototype.slice.call(mat.querySelectorAll(".mat-hit")) : [];
ok(!!mat && mPicks.length === 4 && mHits.length === 4,
  "配對遊戲：四隻角、四條可點的弧");
const tapHit = (n) => n.dispatchEvent(new notesPage.ctx.window.MouseEvent("click", { bubbles: true }));
mPicks[0].click();
tapHit(mHits[2]);
ok(mat.querySelectorAll(".mat-arc.bad").length === 1 &&
  /唔對/.test((mat.querySelector(".mat-say") || {}).textContent || ""),
  "配錯弧會閃紅並提示");
tapHit(mHits[0]);
ok(mat.querySelectorAll(".mat-arc.done").length === 1 &&
  mat.querySelectorAll(".mat-pick.done").length === 1 &&
  /1 \/ 4/.test((mat.querySelector(".mat-progress") || {}).textContent || ""),
  "配對正確會鎖住並計分");
mPicks[1].click(); tapHit(mHits[1]);
mPicks[2].click(); tapHit(mHits[2]);
mPicks[3].click(); tapHit(mHits[3]);
ok(!mat.querySelector(".mat-next").hidden && /4 \/ 4/.test(mat.querySelector(".mat-progress").textContent),
  "完成後保留回饋，等待學生繼續");
mat.querySelector(".mat-next").click();
const r2picks = Array.prototype.slice.call(mat.querySelectorAll(".mat-pick"));
ok(r2picks.length === 2 && /0 \/ 2/.test((mat.querySelector(".mat-progress") || {}).textContent || ""),
  "學生按下一回合後進入第二回合（兩隻角）");
r2picks[0].click(); tapHit(mHits[0]);
r2picks[1].click(); tapHit(mHits[0]);
ok(/同一?弓形/.test((mat.querySelector(".mat-say") || {}).textContent || ""),
  "第二回合：兩隻角對同一條弧，示範同弓形相等");

/* Notes: repaired formulas and all 15 inference states, including reverse navigation. */
let noteSync = true, noteSegments = true;
const notePlayers = TH11.points.filter((p) => (p.demo || {}).type === "circle");
playerFigs.forEach((host, i) => {
  const anim = notePlayers[i].demo.anim;
  host.querySelector(".cg-next").click();
  host.querySelector(".cg-restart").click();
  const snapshots = [];
  const state = () => JSON.stringify({svg: host.querySelector("svg").innerHTML,
    zh:host.querySelector(".cg-zh").textContent, en:host.querySelector(".cg-en").textContent,
    ref:host.querySelector(".cg-ref").textContent});
  snapshots.push(state());
  anim.steps.forEach(step => {
    host.querySelector(".cg-next").click();
    noteSync &&= host.querySelector(".cg-ref").textContent === (step.ref || "") &&
      host.querySelectorAll(".cg-zh .cg-equation").length === step.mathLines.length &&
      host.querySelectorAll(".cg-en .cg-equation").length === step.mathLines.length &&
      !host.querySelector(".katex-error") && !/@B@/.test(host.textContent);
    const keys = [...host.querySelectorAll("[data-segment]")].map(n=>n.getAttribute("data-segment"));
    noteSegments &&= new Set(keys).size === keys.length;
    snapshots.push(state());
  });
  for(let n=anim.steps.length-1;n>=0;n--) {
    host.querySelector(".cg-back").click();
    noteSync &&= state() === snapshots[n];
  }
  host.querySelector(".cg-next").click(); host.querySelector(".cg-restart").click();
  noteSync &&= state() === snapshots[0];
});
ok(noteSync && noteSegments, "三個筆記播放器：15 步公式、理由、線段、返回及重播完全同步");
ok(notesPage.$$(".think-shape-replay").length===TH11.shapes.length,
  TH11.shapes.length + " 幅圖均有鍵盤可操作的顯示弧按鈕");
p1picks[2].click();
ok(/兩倍/.test(pointFigs[0].querySelector(".cls-verdict").textContent) &&
  pointFigs[0].querySelectorAll(".cls-rays line").length===2,
  "圓心角高亮兩條半徑，回饋用兩倍而不是一半");
mat.querySelector(".mat-restart").click();
const matchFirst = mat.querySelector(".mat-pick");
matchFirst.click(); tapHit(mHits[2]); tapHit(mHits[3]);
ok(mat.querySelectorAll(".mat-arc.bad").length===1 &&
  mat.querySelectorAll(".mat-selection line").length===2,
  "快速連續配錯只保留當前錯誤；所選角兩邊清楚標示");
tapHit(mHits[0]);
ok(!mat.querySelector(".mat-arc.bad") && mat.querySelectorAll(".mat-pick.done").length===1,
  "改正後立即清除錯誤高亮");
mat.querySelector(".mat-restart").click();
ok(!mat.querySelector(".mat-arc.done") && !mat.querySelector(".mat-selection line") &&
  /0 \/ 4/.test(mat.querySelector(".mat-progress").textContent),
  "重新配對會清除選角、得分及所有弧的高亮");

const backLink = notesPage.$("#notes-back");
ok(!!backLink && backLink.getAttribute("href") === "chapter.html?ch=ch11",
  "心得頁的返回鍵指回這一章的目錄頁");
ok(/第 11 章/.test((notesPage.$("#notes-name") || {}).textContent || "") &&
  /章節心得/.test((notesPage.$("#notes-ch") || {}).textContent || ""),
  "心得頁頂欄顯示章名，右邊標明「章節心得」");

const ch17NoThink = boot("chapter.html", "?ch=ch17");
ok(ch17NoThink.$$(".think-entry").length === 0 && ch17NoThink.$$(".cls-pick").length === 0,
  "其他章節（ch17）沒有入口卡，版面照舊");
const notes17 = boot("notes.html", "?ch=ch17");
ok(!notes17.$("#notes-body .think") &&
  /未有章節心得/.test((notes17.$("#notes-body") || {}).textContent || ""),
  "未有心得時 notes.html 只顯示一句提示，不會爆");

console.log("\n== Chapter 12.1: tangents, all questions and step players ==");
const tangent12 = JSON.parse(read("data/src/ch12-1.json"));
const tangentQs12 = tangent12.sections.flatMap(s => s.questions);
const tangentMeta12 = INDEX.parts.find(p => p.id === "ch12-1");
ok(tangentQs12.length === 54 && tangent12.sections.map(s=>s.questions.length).join() === "6,3,4,22,17,1,1",
  "12.1: class exercises, four Section Check items and all Questions 1–41 are present");
ok(tangentMeta12.answerInput && tangentMeta12.stats.questions === 54 && tangentMeta12.stats.marks === tangentQs12.reduce((s,q)=>s+q.marks,0) && CW_CHAPTERS.find(c=>c.id==="ch12").sections[0].part==="ch12-1",
  "12.1: chapter navigation, counts and numerical-answer flag agree");
const tangentOverview12=boot("quiz.html","?c=ch12-1&p=0");
ok(tangentOverview12.$$("#pagenav .pg").length===55 && tangentOverview12.$$(".cg-split").length===6,
  "12.1: overview includes all 55 pages and six interactive teaching cards");
const tangentSummary12 = tangentOverview12.$(".cc");
ok(tangent12.cards[0].id === "ch12-1-card-tangents-summary" &&
  tangentSummary12.querySelector(".cg-static") &&
  ["O", "T"].every(v => tangentSummary12.querySelectorAll("path[data-angle='" + v + "']").length === 2) &&
  ["AT", "BT"].every(side => tangentSummary12.querySelectorAll("[data-tick='" + side + "'] line").length === 2) &&
  tangentSummary12.querySelectorAll(".l-en .formula annotation").length === 3 &&
  tangentSummary12.textContent.includes("without repeating the congruent-triangle proof") &&
  tangentSummary12.textContent.includes("(tangents from ext. pt.)"),
  "12.1: first card immediately shows equal tangents and both angle bisectors, with the reusable theorem reason");
let tangentPages12=true,tangentInputs12=true,tangentTF12=true;
for(const [index,q] of tangentQs12.entries()){
 const rendered=boot("quiz.html",`?c=ch12-1&p=${index+1}`,null,"show");
 if(rendered.$$(".katex-error").length || !rendered.$(".sol-card") || !rendered.$(".cg-split"))tangentPages12=false;
 const answers=q.answers.filter(a=>a.input!=null);
 if(q.type==="long" && answers.length){
  if(rendered.$$(".ans-input").length!==answers.length)tangentInputs12=false;
  ansType(rendered,0,"99999");ansSub(rendered).click();
  if((rendered.store().done||{})[q.id])tangentInputs12=false;
  answers.forEach((a,i)=>ansType(rendered,i,a.input));
  if((rendered.store().done||{})[q.id])tangentInputs12=false;
  ansSub(rendered).click();
  if(rendered.$$(".ans-input").some(n=>!n.disabled))tangentInputs12=false;
 }
 if(q.type==="tf"){
  const item=rendered.$(".tf-item"),want=q.answers[0].tf?"T":"F";
  item.querySelector(`[data-tf="${want==="T"?"F":"T"}"]`).click();
  if(item.querySelector(".tf-opt.correct"))tangentTF12=false;
  item.querySelector(`[data-tf="${want}"]`).click();
  if(!item.querySelector(".tf-opt.correct"))tangentTF12=false;
 }
 rendered.dom.window.close();
}
ok(tangentPages12,"12.1: every question renders bilingual solutions, an interactive figure and valid KaTeX");
ok(tangentInputs12,"12.1: all numerical answers require submission, reject a wrong value and accept a corrected answer");
ok(tangentTF12,"12.1: all four Section Check items support wrong-first retries and the official answer");
let tangentSync12=true,tangentReplay12=true,tangentGivens12=true;
const tangentPlayers12=tangentQs12.map(q=>q.anim).concat(tangent12.cards.filter(c=>!c.demo.opts.static).map(c=>c.demo.opts.anim));
for(const anim of tangentPlayers12){
 chordPage.doc.body.replaceChildren();chordPage.ctx.window.S5A_CIRCLE.mount(chordPage.doc.body,anim);
 const state=()=>JSON.stringify([chordPage.$(".cg-svg").textContent,chordPage.$(".cg-say").textContent,chordPage.$(".cg-ref").textContent]);
 const initial=state(),states=[];
 const initialGivens=chordPage.$$(".cg-givens text").map(n=>n.textContent);
 for(const step of anim.steps){
  chordPage.$(".cg-next").click();
  if(chordPage.$(".cg-ref").textContent!==(step.ref||"") || chordPage.$$(".katex-error").length ||
    chordPage.$$(".cg-en .cg-equation annotation").map(n=>n.textContent).join("\n")!==step.mathLines.map(l=>"\\displaystyle "+l).join("\n") ||
    chordPage.$$(".cg-svg [d]").some(n=>/NaN|undefined/.test(n.getAttribute("d"))))tangentSync12=false;
  const displayedGivens=chordPage.$$(".cg-givens text").map(n=>n.textContent);
  if(initialGivens.some(value=>!displayedGivens.includes(value)))tangentGivens12=false;
  states.push(state());
 }
 for(let i=states.length-2;i>=0;i--){chordPage.$(".cg-back").click();if(state()!==states[i])tangentReplay12=false;}
 chordPage.$(".cg-restart").click();if(state()!==initial)tangentReplay12=false;
}
ok(tangentPlayers12.length===60 && tangentSync12,"12.1: all 60 players synchronise formulas, figures and theorem reasons");
ok(tangentReplay12,"12.1: every Back step and Restart restores the matching figure and explanation");
ok(["26","38"].every(k=>tangentQs12.find(q=>q.code===k).solution.tip.en.includes("official")),"12.1: verified official notation errors are explained");

ok(tangentGivens12,"12.1: original given labels remain visible throughout every step player");

// The equal-tangent premise must be visible before Q22 uses equal base angles.
const pacedQ22=tangentQs12.find(q=>q.code==="22");
const pacedQ22Page=boot("quiz.html",`?c=ch12-1&p=${tangentQs12.indexOf(pacedQ22)+1}`,null,"show");
pacedQ22Page.$(".cg-next").click();pacedQ22Page.$(".cg-next").click();
ok(pacedQ22Page.$(".cg-en annotation").textContent.includes("TA=TB") &&
  pacedQ22Page.$(".cg-ref").textContent==="(tangents from ext. pt.)" &&
  pacedQ22Page.$$(".cg-svg [data-tick]").length>=2 &&
  pacedQ22.solution.steps[1].math==="TA=TB",
  "12.1 Q22: a separate equal-tangent step shows TA = TB and matching ticks before base angles");
pacedQ22Page.$(".cg-next").click();
ok(pacedQ22Page.$(".cg-en annotation").textContent.includes("\\angle BAT=\\angle ABT") &&
  pacedQ22Page.$(".cg-ref").textContent==="(base ∠s, isos. △)",
  "12.1 Q22: the next step establishes equal base angles before calculating 62 degrees");
pacedQ22Page.dom.window.close();

// Givens are visible at study time and survive all clearAngle, Back and Restart operations.
const fixedQ22=boot("quiz.html","?c=ch12-1&p=35");
const q22GivenValues=()=>fixedQ22.$$(".cg-givens .cg-val.given").map(n=>n.textContent).sort().join();
ok(q22GivenValues()==="118°,56°" && !fixedQ22.$(".cg-svg").textContent.includes("62°"),
  "12.1 Q22: 56 and 118 degrees are shown as givens before revealing any deduction");
for(let i=0;i<6;i++)fixedQ22.$(".cg-next").click();
ok(q22GivenValues()==="118°,56°" && fixedQ22.$$(".cg-givens .cg-val").length===2,
  "12.1 Q22: both givens persist without duplicate angle labels at the end of the proof");
fixedQ22.$(".cg-restart").click();
ok(q22GivenValues()==="118°,56°" && !fixedQ22.$(".cg-svg").textContent.includes("62°"),
  "12.1 Q22: Restart restores the annotated question without derived answers");
fixedQ22.dom.window.close();
const stagedQ19=boot("quiz.html","?c=ch12-1&p=32");
const extraLength19=()=>stagedQ19.$$(".cg-givens text").some(n=>n.textContent==="26 cm");
ok(!extraLength19(),"12.1 Q19: part (b)'s extra length is not used in the part (a) figure");
for(let i=0;i<6;i++)stagedQ19.$(".cg-next").click();
ok(extraLength19(),"12.1 Q19: part (b)'s 26 cm is annotated when that condition is introduced");
stagedQ19.$(".cg-back").click();
ok(!extraLength19(),"12.1 Q19: Back removes the future part's given condition");
stagedQ19.$(".cg-restart").click();
ok(!extraLength19(),"12.1 Q19: Restart preserves the initial givens and clears later conditions");
stagedQ19.dom.window.close();

const tangentTestCard12 = JSON.parse(read("data/src/ch12-1.json")).cards
  .find((c) => c.id === "ch12-1-card-test").demo.opts.anim;
chordPage.doc.body.replaceChildren();
chordPage.ctx.window.S5A_CIRCLE.mount(chordPage.doc.body, tangentTestCard12);
const tangentTestGivens12 = () => chordPage.$(".cg-givens").innerHTML;
const tangentTestInitial12 = tangentTestGivens12();
ok(chordPage.$$(".cg-givens .cg-length").map((n) => n.textContent).join() === "5,12,13" &&
  chordPage.$$(".cg-givens path[data-angle-key]").length === 0,
  "12.1 tangent-test teaching card: 5, 12 and 13 are visible before Next, without assuming a right angle");
chordPage.$(".cg-next").click();
chordPage.$(".cg-next").click();
chordPage.$(".cg-back").click();
const tangentTestBack12 = tangentTestGivens12();
chordPage.$(".cg-restart").click();
ok(tangentTestBack12 === tangentTestInitial12 && tangentTestGivens12() === tangentTestInitial12,
  "12.1 tangent-test teaching card: givens persist on Back and Restart");

// Inspect the final diagrams after normal playback and after rewinding.
for (const card of tangent12.cards.filter(c => !c.demo.opts.static)) {
 chordPage.doc.body.replaceChildren();
 chordPage.ctx.window.S5A_CIRCLE.mount(chordPage.doc.body, card.demo.opts.anim);
 const finish = () => { while (!chordPage.$(".cg-next").disabled) chordPage.$(".cg-next").click(); };
 const checkFinal = () => {
  if (["ch12-1-card-radius", "ch12-1-card-centre", "ch12-1-card-test"].includes(card.id))
   return chordPage.$$(".cg-svg path[data-angle='A']").length === 1;
  if (card.id === "ch12-1-card-equal")
   return ["AT", "BT"].every(side => chordPage.$$("[data-tick='" + side + "'] line").length === 2) &&
     ["OA", "OB"].every(side => chordPage.$$("[data-tick='" + side + "'] line").length === 1);
  if (card.id === "ch12-1-card-bisect")
   return ["O", "T"].every(v => chordPage.$$(".cg-svg path[data-angle='" + v + "']").length === 2) &&
     chordPage.$(".cg-ref").textContent === "(corr. ∠s, ≅ △s)";
  return chordPage.$(".cg-ref").textContent === "(tangents from ext. pt.)";
 };
 finish();
 const played = checkFinal();
 if (card.id === "ch12-1-card-test") {
  const equations = chordPage.$$(".cg-en .cg-equation annotation").map(n => n.textContent);
  ok(equations.length === 2 && equations[0].includes("\\because OA\\perp AP") &&
    equations[1].includes("\\therefore AP\\text{ is tangent at }A"),
    "12.1 tangent test: the perpendicular premise appears above the tangent conclusion");
 }
 chordPage.$(".cg-back").click(); finish();
 const rewound = checkFinal();
 chordPage.$(".cg-restart").click(); finish();
 ok(played && rewound && checkFinal(), "12.1 teaching card playback, Back and Restart preserve final geometry: " + card.id);
}

console.log("\n== Chapter 12.2: tangent–chord theorems and all step players ==");
const tangentChord122=JSON.parse(read("data/src/ch12-2.json"));
const questions122=tangentChord122.sections.flatMap(s=>s.questions);
const meta122=INDEX.parts.find(p=>p.id==="ch12-2");
ok(questions122.length===36 && tangentChord122.sections.map(s=>s.questions.length).join()==="3,3,17,11,1,1",
 "12.2: three class exercises, three Section Check items and Questions 1–30 are present");
ok(meta122.answerInput && meta122.stats.questions===36 && meta122.stats.marks===120 &&
 CW_CHAPTERS.find(c=>c.id==="ch12").sections.some(s=>s.part==="ch12-2"),
 "12.2: navigation, marks and numerical-answer checks are registered");
const overview122=boot("quiz.html","?c=ch12-2&p=0");
ok(overview122.$$("#pagenav .pg").length===37 && overview122.$$(".cg-split").length===4,
 "12.2: all 37 pages and four interactive teaching cards are available");
overview122.dom.window.close();
let pages122=true,inputs122=true,tf122=true;
for(const [index,q] of questions122.entries()){
 const rendered=boot("quiz.html",`?c=ch12-2&p=${index+1}`,null,"show");
 if(rendered.$$(".katex-error").length || !rendered.$(".sol-card") || !rendered.$(".cg-split"))pages122=false;
 const answers=q.answers.filter(a=>a.input!=null);
 if(q.type==="long" && answers.length){
  if(rendered.$$(".ans-input").length!==answers.length)inputs122=false;
  ansType(rendered,0,"99999");ansSub(rendered).click();
  if((rendered.store().done||{})[q.id])inputs122=false;
  answers.forEach((a,i)=>ansType(rendered,i,a.input));
  if((rendered.store().done||{})[q.id])inputs122=false;
  ansSub(rendered).click();
  if(rendered.$$(".ans-input").some(n=>!n.disabled))inputs122=false;
 }
 if(q.type==="tf"){
  const item=rendered.$(".tf-item"),want=q.answers[0].tf?"T":"F";
  item.querySelector(`[data-tf="${want==="T"?"F":"T"}"]`).click();
  if(item.querySelector(".tf-opt.correct"))tf122=false;
  item.querySelector(`[data-tf="${want}"]`).click();
  if(!item.querySelector(".tf-opt.correct"))tf122=false;
 }
 rendered.dom.window.close();
}
ok(pages122,"12.2: all question pages render the bilingual solution, figure and valid formulas");
ok(inputs122,"12.2: numerical inputs reject a wrong answer and accept correction only after submission");
ok(tf122,"12.2: all three Section Check items allow wrong-first retries with the verified answer");
let sync122=true,replay122=true,givens122=true;
const players122=questions122.map(q=>q.anim).concat(tangentChord122.cards.map(c=>c.demo.opts.anim));
chordPage.ctx.window.matchMedia=()=>({matches:true});
for(const anim of players122){
 chordPage.doc.body.replaceChildren();chordPage.ctx.window.S5A_CIRCLE.mount(chordPage.doc.body,anim);
 const state=()=>{
  const svg=chordPage.$(".cg-svg").cloneNode(true);
  svg.querySelectorAll(".cg-pt").forEach(n=>{if(n.style.opacity==="1")n.style.removeProperty("opacity");if(!n.getAttribute("style"))n.removeAttribute("style");});
  return JSON.stringify([svg.innerHTML,chordPage.$(".cg-say").textContent,chordPage.$(".cg-ref").textContent]);
 };
 const initial=state(),states=[];
 const expected=new Map();
 const arcKey=a=>a[0]+":"+[a[1],a[2]].sort().join(":");
 (anim.givens?.arcs||[]).forEach(a=>expected.set(arcKey(a),a[3]));
 const checkGivens=()=>{
  const shown=chordPage.$$(".cg-givens .cg-val.given").map(n=>n.textContent);
  return shown.length===expected.size && [...expected.values()].every(v=>shown.includes(v));
 };
 if(!checkGivens())givens122=false;
 for(const step of anim.steps){
  chordPage.$(".cg-next").click();
  if(chordPage.$(".cg-ref").textContent!==(step.ref||"") || chordPage.$$(".katex-error").length ||
   chordPage.$$(".cg-en .cg-equation annotation").map(n=>n.textContent).join("\n")!==step.mathLines.map(l=>"\\displaystyle "+l).join("\n") ||
   chordPage.$$(".cg-svg [d]").some(n=>/NaN|undefined/.test(n.getAttribute("d"))))sync122=false;
  (step.givens?.arcs||[]).forEach(a=>expected.set(arcKey(a),a[3]));
  if(!checkGivens())givens122=false;
  states.push(state());
 }
 for(let i=states.length-2;i>=0;i--){chordPage.$(".cg-back").click();if(state()!==states[i])replay122=false;}
 chordPage.$(".cg-restart").click();if(state()!==initial)replay122=false;
}
ok(players122.length===40 && sync122,"12.2: all 40 players synchronise every formula, figure and reason");
ok(givens122,"12.2: all initial and staged given angles remain visible without duplicate labels");
ok(replay122,"12.2: every Back and Restart restores the exact figure and explanation");
for(const code of ["13","18","20","24","27","30"]){
 const anim=questions122.find(q=>q.code===code).anim;
 chordPage.doc.body.replaceChildren();chordPage.ctx.window.S5A_CIRCLE.mount(chordPage.doc.body,anim);
 const extras=anim.steps.findIndex(s=>s.givens);
 const initial=chordPage.$(".cg-givens").innerHTML;
 for(let i=0;i<extras;i++)chordPage.$(".cg-next").click();
 const before=chordPage.$(".cg-givens").innerHTML;
 chordPage.$(".cg-next").click();const after=chordPage.$(".cg-givens").innerHTML;
 chordPage.$(".cg-back").click();const back=chordPage.$(".cg-givens").innerHTML;
 chordPage.$(".cg-restart").click();
 ok(extras>=0 && initial===before && before!==after && back===before && chordPage.$(".cg-givens").innerHTML===initial,
  `12.2 Q${code}: later-part givens appear at their own step and disappear on Back/Restart`);
}

console.log("\n== Chapter 11.1–11.3: source givens, construction continuity and replay ==");
const audited1113 = readers111.concat(chordReaders,
  arcPart3.sections.flatMap(s => s.questions.filter(q => q.anim).map(q => q.anim)),
  arcPart3.cards.filter(c => c.demo?.type === "circle").map(c => c.demo.opts.anim));
let continuity1113 = true, replayAll1113 = true, valid1113 = true, frames1113 = 0;
function auditState1113() {
  return JSON.stringify([
    chordPage.$(".cg-svg").textContent,
    chordPage.$$("[data-segment]").map(n => n.getAttribute("data-segment")).sort(),
    chordPage.$$(".cg-pt").map(n => n.style.opacity === "0"),
    chordPage.$(".cg-say").textContent, chordPage.$(".cg-ref").textContent
  ]);
}
for (const anim of audited1113) {
  chordPage.doc.body.replaceChildren();
  chordPage.ctx.window.S5A_CIRCLE.mount(chordPage.doc.body, anim);
  const snapshots = [auditState1113()];
  let previous = new Set(chordPage.$$("[data-segment]").map(n => n.getAttribute("data-segment")));
  for (const step of anim.steps) {
    chordPage.$(".cg-next").click();frames1113++;
    const actual = chordPage.$$("[data-segment]").map(n => n.getAttribute("data-segment"));
    if ([...previous].some(key => !actual.includes(key)) || actual.length !== new Set(actual).size) continuity1113 = false;
    previous = new Set(actual);
    if (chordPage.$$(".katex-error").length || chordPage.$$("svg [d]").some(n => /NaN|undefined/.test(n.getAttribute("d")))) valid1113 = false;
    snapshots.push(auditState1113());
  }
  for (let index = anim.steps.length - 1; index >= 0; index--) {
    chordPage.$(".cg-back").click();
    if (auditState1113() !== snapshots[index]) replayAll1113 = false;
  }
  chordPage.$(".cg-next").click();chordPage.$(".cg-restart").click();
  if (auditState1113() !== snapshots[0]) replayAll1113 = false;
}
ok(audited1113.length === 109 && continuity1113, "All 109 players retain every original and constructed segment without duplicate lines");
ok(valid1113, `All ${frames1113} steps render valid geometry and formulas`);
ok(replayAll1113, "Every Back frame and Restart restore the exact givens, unknowns, hidden points and explanation");
const auditedQuestions1113 = [P11_DATA, chordPart, arcPart3].flatMap(d => d.sections.flatMap(s => s.questions.filter(q => q.anim)));
ok(auditedQuestions1113.length === 95 && auditedQuestions1113.every(q => q.anim.givens),
  "Every one of the 95 animated questions declares its original givens separately from its deductions");
for (const id of ["ch11-1-l1-21", "ch11-1-l2-25", "ch11-1-l2-26", "ch11-1-l2-28", "ch11-2-l1-16", "ch11-2-l2-24", "ch11-3-l2-21", "ch11-3-l2-26"]) {
  const anim = auditedQuestions1113.find(q => q.id === id).anim;
  chordPage.doc.body.replaceChildren();chordPage.ctx.window.S5A_CIRCLE.mount(chordPage.doc.body, anim);
  const boundary = anim.steps.findIndex(s => s.givens);
  const start = chordPage.$(".cg-givens").textContent;
  for (let index=0; index<boundary; index++) chordPage.$(".cg-next").click();
  const before = chordPage.$(".cg-givens").textContent;
  chordPage.$(".cg-next").click();
  const after = chordPage.$(".cg-givens").textContent;
  chordPage.$(".cg-back").click();
  ok(boundary > 0 && start === before && before !== after && chordPage.$(".cg-givens").textContent === before,
    `${id}: later-part conditions appear at the correct boundary and disappear on Back`);
}
const majorMinor1113 = auditedQuestions1113.find(q => q.id === "ch11-3-l1-5").anim;
chordPage.doc.body.replaceChildren();chordPage.ctx.window.S5A_CIRCLE.mount(chordPage.doc.body, majorMinor1113);
ok(chordPage.$('[data-arc-measure="AB-minor"] text').textContent === "x" &&
   chordPage.$('[data-arc-measure="AB-major"] text').textContent === "76 cm",
  "11.3 Q5: minor unknown and given major arc both appear initially");
for (const step of majorMinor1113.steps) chordPage.$(".cg-next").click();
ok(/20/.test(chordPage.$('[data-arc-measure="AB-minor"] text').textContent) &&
   chordPage.$('[data-arc-measure="AB-major"] text').textContent === "76 cm",
  "11.3 Q5: solving the minor arc preserves the major-arc length");
const symbolic1113 = auditedQuestions1113.find(q => q.id === "ch11-3-l2-21").anim;
chordPage.doc.body.replaceChildren();chordPage.ctx.window.S5A_CIRCLE.mount(chordPage.doc.body, symbolic1113);
for (const step of symbolic1113.steps) chordPage.$(".cg-next").click();
ok(!chordPage.$$(".cg-svg text").some(n => /^(x|y)$/.test(n.textContent)) &&
   chordPage.$$(".cg-svg text").some(n => n.textContent === "74°"),
  "11.3 Q21: computed angle values replace the initial symbolic labels");
chordPage.$(".cg-restart").click();
ok(chordPage.$$(".cg-svg text").some(n => n.textContent === "x") &&
   chordPage.$$(".cg-svg text").some(n => n.textContent === "y") &&
   !chordPage.$$(".cg-svg text").some(n => n.textContent === "74°"),
  "11.3 Q21: Restart restores both original unknowns without revealing the later 74° condition");

console.log("\n== Revision Exercise 12: all 41 conventional questions and 14 MCs ==");
const revision12=JSON.parse(read("data/src/ch12-revision.json"));
const revisionQs12=revision12.sections.flatMap(s=>s.questions);
const revisionPlayers12=revisionQs12.map(q=>q.anim).concat(revision12.cards.map(c=>c.demo.opts.anim));
const revisionMeta12=INDEX.parts.find(p=>p.id==="ch12-revision");
ok(revisionQs12.length===55 && revision12.sections.map(s=>s.questions.length).join()==="18,20,1,2,14",
 "12R: all original questions and all five book sections are present");
ok(revisionMeta12.answerInput && revisionMeta12.stats.questions===55 && revisionMeta12.stats.marks===190 &&
 CW_CHAPTERS.find(c=>c.id==="ch12").sections.some(s=>s.part==="ch12-revision"),
 "12R: chapter navigation, scalar answer inputs and teaching marks are registered");
ok(revisionQs12.filter(q=>q.type==="mc").map(q=>q.answer).join()==="D,B,C,B,C,B,C,B,B,C,D,B,B,D",
 "12R: all 14 official MC answers agree");
const overview12R=boot("quiz.html","?c=ch12-revision&p=0");
ok(overview12R.$$("#pagenav .pg").length===56 && overview12R.$$(".cg-split").length===6,
 "12R: overview has all 56 pages and six interactive teaching cards");
overview12R.dom.window.close();
let pages12R=true,mc12R=true,inputs12R=true;
for(const [index,q]of revisionQs12.entries()){
 const rendered=boot("quiz.html",`?c=ch12-revision&p=${index+1}`,null,"show");
 if(rendered.$$(".katex-error").length || !rendered.$(".sol-card") || !rendered.$(".cg-split"))pages12R=false;
 if(q.type==="mc"){
  const wrong=Object.keys(q.options).find(k=>k!==q.answer);
  rendered.$(`[data-opt="${wrong}"]`).click();
  if((rendered.store().done||{})[q.id])mc12R=false;
  rendered.$("[data-check]").click();
  if((rendered.store().done||{})[q.id])mc12R=false;
  rendered.$(`[data-opt="${q.answer}"]`).click();
  if((rendered.store().done||{})[q.id])mc12R=false;
  rendered.$("[data-check]").click();
  if(!(rendered.store().done||{})[q.id])mc12R=false;
 }else{
  const answers=q.answers.filter(a=>a.input!=null);
  if(rendered.$$(".ans-input").length!==answers.length)inputs12R=false;
  if(answers.length){
   ansType(rendered,0,"99999");ansSub(rendered).click();
   if((rendered.store().done||{})[q.id])inputs12R=false;
   answers.forEach((a,i)=>ansType(rendered,i,a.input));
   if((rendered.store().done||{})[q.id])inputs12R=false;
   ansSub(rendered).click();
   if(rendered.$$(".ans-input").some(n=>!n.disabled))inputs12R=false;
  }
 }
 rendered.dom.window.close();
}
ok(pages12R,"12R: every question renders a bilingual solution, valid formulas and an interactive figure");
ok(mc12R,"12R: all MCs require submission and allow a wrong-first retry");
ok(inputs12R,"12R: every scalar input rejects a wrong answer and accepts a correction only after submission");
let sync12R=true,replay12R=true,continuity12R=true,givens12R=true;
chordPage.ctx.window.matchMedia=()=>({matches:true});
for(const anim of revisionPlayers12){
 chordPage.doc.body.replaceChildren();chordPage.ctx.window.S5A_CIRCLE.mount(chordPage.doc.body,anim);
 const state=()=>{
  const svg=chordPage.$(".cg-svg").cloneNode(true);
  svg.querySelectorAll(".cg-pt").forEach(n=>{if(n.style.opacity==="1")n.style.removeProperty("opacity");if(!n.getAttribute("style"))n.removeAttribute("style");});
  return JSON.stringify([svg.innerHTML,chordPage.$(".cg-say").textContent,chordPage.$(".cg-ref").textContent]);
 };
 const initial=state(),states=[initial];let segments=new Set(chordPage.$$("[data-segment]").map(n=>n.getAttribute("data-segment")));
 const expected=new Map(),arcKey=a=>a[0]+":"+[a[1],a[2]].sort().join(":")+(a[6]==="reflex"?":reflex":"");
 (anim.givens?.arcs||[]).forEach(a=>expected.set(arcKey(a),a[3]));
 const checkGivens=()=>{
  const shown=chordPage.$$(".cg-givens .cg-val.given").map(n=>n.textContent);
  const values=[...expected.values()].filter(v=>v!=="90°");
  return shown.length===values.length && values.every(v=>shown.includes(v)) &&
   chordPage.$$(".cg-givens .cg-arc.given").length===expected.size;
 };
 if(!checkGivens())givens12R=false;
 for(const [i,step]of anim.steps.entries()){
  chordPage.$(".cg-next").click();
  const now=chordPage.$$("[data-segment]").map(n=>n.getAttribute("data-segment"));
  if([...segments].some(k=>!now.includes(k)) || new Set(now).size!==now.length)continuity12R=false;
  segments=new Set(now);
  if(chordPage.$(".cg-ref").textContent!==step.ref || chordPage.$$(".katex-error").length ||
   chordPage.$$(".cg-en .cg-equation annotation").map(n=>n.textContent).join("\n")!==step.mathLines.map(l=>"\\displaystyle "+l).join("\n") ||
   chordPage.$$("svg [d]").some(n=>/NaN|undefined/.test(n.getAttribute("d"))))sync12R=false;
  (step.givens?.arcs||[]).forEach(a=>expected.set(arcKey(a),a[3]));
  if(!checkGivens())givens12R=false;
  states.push(state());
 }
 for(let i=states.length-2;i>=0;i--){chordPage.$(".cg-back").click();if(state()!==states[i])replay12R=false;}
 chordPage.$(".cg-next").click();chordPage.$(".cg-restart").click();if(state()!==initial)replay12R=false;
}
ok(revisionPlayers12.length===61 && sync12R,"12R: all 61 players synchronise every diagram, bilingual formula and reason");
ok(continuity12R,"12R: all original and constructed lines persist without duplicate segments");
ok(givens12R,"12R: original and staged given angles remain visible without duplicate labels");
ok(replay12R,"12R: every backward frame and restart restore the exact figure and explanation");
for(const code of ["20","23","38","40"]){
 const anim=revisionQs12.find(q=>q.code===code).anim;
 chordPage.doc.body.replaceChildren();chordPage.ctx.window.S5A_CIRCLE.mount(chordPage.doc.body,anim);
 const boundary=anim.steps.findIndex(s=>s.givens),before=chordPage.$(".cg-givens").innerHTML;
 for(let i=0;i<boundary;i++)chordPage.$(".cg-next").click();
 const prior=chordPage.$(".cg-givens").innerHTML;
 chordPage.$(".cg-next").click();const after=chordPage.$(".cg-givens").innerHTML;
 chordPage.$(".cg-back").click();
 ok(before===prior && after!==before && chordPage.$(".cg-givens").innerHTML===before,
  `12R Q${code}: later-part conditions appear at their own step and disappear on Back`);
}
const reflex12R=revisionQs12.find(q=>q.code==="3").anim;
chordPage.doc.body.replaceChildren();chordPage.ctx.window.S5A_CIRCLE.mount(chordPage.doc.body,reflex12R);
const reflexPath12R=chordPage.$(".cg-goal-arc").getAttribute("d");
ok(reflexPath12R.split("A")[1].trim().split(/\s+/)[3]==="1",
 "12R Q3: the initial target marks the reflex angle with a large arc");
chordPage.$(".cg-next").click();chordPage.$(".cg-next").click();
ok(chordPage.$(".cg-goal-arc").getAttribute("d")===reflexPath12R &&
 chordPage.$(".cg-arc.claim").getAttribute("d").split("A")[1].trim().split(/\s+/)[3]==="0",
 "12R Q3: reflex target and derived minor central angle remain distinct");
chordPage.$(".cg-next").click();
ok(!chordPage.$(".cg-goal-arc") && chordPage.$(".cg-val.claim").textContent==="242°",
 "12R Q3: the solved reflex value replaces its target marker");

/* Chapter 10: every source page and every reversible player frame. */
console.log("\n== Chapter 10 Inequalities ==");
let iqPages=true,iqInputs=true,iqChoices=true,iqFrames=true,iqReplay=true,iqFrameCount=0;
const iqParts=['ch10-1','ch10-2','ch10-3','ch10-revision'];
const iqExpected=[72,27,57,83],iqData=iqParts.map(id=>JSON.parse(read(`data/src/${id}.json`)));
const iqHarness=boot('quiz.html','?c=ch10-1&p=0');
function iqAudit(spec){
 const host=iqHarness.doc.createElement('div');iqHarness.doc.body.replaceChildren(host);
 iqHarness.ctx.window.S5A_INEQUALITIES.mount(host,spec);
 const count=(spec.cases||[spec]).length;
 for(let c=0;c<count;c++){
  if(spec.cases)host.querySelectorAll('.iq-case')[c].click();
  const s=(spec.cases||[spec])[c],player=host.querySelector('.iq-player');
  const signature=()=>JSON.stringify([host.querySelector('.iq-svg').innerHTML,host.querySelector('.cg-say').textContent,player.dataset.step]);
  const states=[signature()];
  for(let i=0;i<s.steps.length;i++){
   host.querySelector('.cg-next').click();iqFrameCount++;
   if(host.querySelector('.katex-error')||Number(player.dataset.step)!==i+1)iqFrames=false;
   const rendered=[...host.querySelectorAll('.cg-zh .cg-equation')].map(n=>n.dataset.formula);
   if(JSON.stringify(rendered)!==JSON.stringify(s.steps[i].mathLines))iqFrames=false;
   if(!host.querySelector('.cg-ref')||host.querySelector('.cg-ref').textContent!==(s.steps[i].ref||''))iqFrames=false;
   states.push(signature());
  }
  if(!host.querySelector('.cg-next').disabled)iqReplay=false;
  for(let i=s.steps.length-1;i>=0;i--){host.querySelector('.cg-back').click();if(signature()!==states[i])iqReplay=false;}
  // Rapid calls are deliberately synchronous, including an extra click at the end.
  for(let i=0;i<s.steps.length+3;i++)host.querySelector('.cg-next').click();
  if(signature()!==states[states.length-1])iqReplay=false;
  host.querySelector('.cg-restart').click();if(signature()!==states[0]||!host.querySelector('.cg-back').disabled)iqReplay=false;
 }
}
for(const [partIndex,d]of iqData.entries()){
 const id=iqParts[partIndex],qs=d.sections.flatMap(s=>s.questions),meta=INDEX.parts.find(p=>p.id===id);
 ok(qs.length===iqExpected[partIndex]&&meta.stats.questions===qs.length&&meta.stats.marks===qs.reduce((n,q)=>n+q.marks,0),`${id}: complete original inventory and mark totals`);
 const overview=boot('quiz.html',`?c=${id}&p=0`);
 ok(overview.$$('.iq-player').length===d.cards.length&&overview.$$('.katex-error').length===0,`${id}: every teaching card mounts with valid formulas`);
 overview.dom.window.close();
 d.cards.forEach(c=>iqAudit(c.demo.opts));
 for(const [i,q]of qs.entries()){
  const t=boot('quiz.html',`?c=${id}&p=${i+1}`,null,'show');
  if(!t.$('.sol-card')||t.$$('.katex-error').length||Boolean(t.$('.iq-player'))!==Boolean(q.inequalityAnim)) {iqPages=false;console.log('CH10 PAGE FAILURE',id,q.code);}
  if(q.inequalityAnim)iqAudit(q.inequalityAnim);
  if(q.type==='mc'){
   const wrong=Object.keys(q.options).find(k=>k!==q.answer);
   t.$(`[data-opt="${wrong}"]`).click();t.$('[data-check]').click();if(t.store().done?.[q.id])iqChoices=false;
   t.$(`[data-opt="${q.answer}"]`).click();if(t.store().done?.[q.id])iqChoices=false;
   t.$('[data-check]').click();if(!t.store().done?.[q.id])iqChoices=false;
  }else if(q.type==='tf'){
   const buttons=t.$$('.tf-opt'),answer=q.answers[0].tf;
   const b=buttons.find(n=>n.getAttribute('data-tf')===(answer?'T':'F'));
   // The existing renderer stores the boolean choice as 1 or 0.
   const correct=b||buttons.find(n=>n.dataset.v===(answer?'1':'0'));
   if(correct){correct.click();if(!t.$('.tf-opt.correct'))iqChoices=false;}else{iqChoices=false;console.log('TF SELECTOR',buttons.map(n=>n.outerHTML));}
  }else{
   const numeric=q.answers.filter(a=>a.input!=null);
   if(t.$$('.ans-input').length!==numeric.length)iqInputs=false;
   if(numeric.length){ansType(t,0,'999999');ansSub(t).click();if(t.store().done?.[q.id])iqInputs=false;numeric.forEach((a,j)=>ansType(t,j,a.input));ansSub(t).click();if(t.$$('.ans-input').some(n=>!n.disabled))iqInputs=false;}
  }
  t.dom.window.close();
 }
}
ok(iqPages,'Ch10: all 239 pages render bilingual solutions and valid KaTeX');
ok(iqFrames,`Ch10: all ${iqFrameCount} player frames match formulas and reasons`);
ok(iqReplay,'Ch10: every frame restores on Back, Restart and rapid repeated Next');
ok(iqInputs,'Ch10: every numeric input rejects a wrong answer and accepts correction after submission');
ok(iqChoices,'Ch10: all MC and Section Check answers grade correctly');
const iqNegativeData=iqData[0].sections.flatMap(s=>s.questions),iqNegativeIndex=iqNegativeData.findIndex(q=>q.code==='CE B5');
const iqNegative=boot('quiz.html',`?c=ch10-1&p=${iqNegativeIndex+1}`);
ansType(iqNegative,0,'28');ansSub(iqNegative).click();const iqWrongSign=iqNegative.$$('.ans-input[disabled]').length===0;
ansType(iqNegative,0,'-56/2');ansSub(iqNegative).click();
ok(iqWrongSign&&iqNegative.$$('.ans-input[disabled]').length===1,'Ch10: negative answers reject the wrong sign and accept equivalent signed fractions');
const iqOv1=boot('quiz.html','?c=ch10-1&p=0');
ok(iqOv1.$$('.iq-player .iq-inline-math[data-tex]').length>=3 && iqOv1.$$('.iq-player .iq-inline-math .katex').length>=3 &&
 !/Example:\s*\./.test(iqOv1.$('.iq-host').textContent),
 'Ch10: teaching card Step 0 intros render inline KaTeX formulas instead of erasing them');
ok(iqOv1.$$('.iq-player .cg-back .arw').length===3 && iqOv1.$$('.iq-player .cg-next .arw').length===3 &&
 iqOv1.$$('.iq-player .cg-back .l-zh').every(n=>!/←/.test(n.textContent)),
 'Ch10: player buttons keep arrows outside bilingual .bi spans');
ok(iqOv1.$$('.iq-player .cg-auto').length===3,'Ch10: inequality players provide an Auto play control');
iqOv1.dom.window.close();
const iqOv2=boot('quiz.html','?c=ch10-2&p=0');
const tangCard=iqOv2.$$('.iq-host')[1];
tangCard.querySelectorAll('.iq-case')[3].click();
while(!tangCard.querySelector('.cg-next').disabled)tangCard.querySelector('.cg-next').click();
ok(!!tangCard.querySelector('.iq-highlight-point'),'Ch10: tangent singleton solution renders a visible highlight point on the parabola');
iqOv2.dom.window.close();
const iqFlipData=iqData[0].sections.flatMap(s=>s.questions);
const iqFlipIdx=iqFlipData.findIndex(q=>q.code==='14');
const iqFlipPage=boot('quiz.html',`?c=ch10-1&p=${iqFlipIdx+1}`);
iqFlipPage.$('.iq-player .cg-next').click();
ok(!!iqFlipPage.$('.iq-callout-alg'),'Ch10: algebraic-only step renders an on-stage operation callout');
let sawFlip=false;
while(!iqFlipPage.$('.iq-player .cg-next').disabled){
 iqFlipPage.$('.iq-player .cg-next').click();
 if(iqFlipPage.$('.iq-callout-flip'))sawFlip=true;
}
ok(sawFlip,'Ch10: negative sign-reversal step renders an on-stage sign-flip callout');
iqFlipPage.dom.window.close();
const iqQ12Data=iqData[1].sections.flatMap(s=>s.questions);
const iqQ12Idx=iqQ12Data.findIndex(q=>q.code==='12');
const iqQ12Page=boot('quiz.html',`?c=ch10-2&p=${iqQ12Idx+1}`);
const iqPartsBtns=iqQ12Page.$$('.iq-part');
ok(iqPartsBtns.length===4,'Ch10: multi-part question 10.2 Q12 shows 4 clickable part-jump pills');
iqPartsBtns[2].click();
ok(iqPartsBtns[2].getAttribute('aria-pressed')==='true' && Number(iqQ12Page.$('.iq-player').dataset.step)>1,
 'Ch10: clicking a part-jump pill jumps directly to that part');
iqQ12Page.dom.window.close();
const iqAlgData=iqData[2].sections.flatMap(s=>s.questions);
const iqAlgPage=boot('quiz.html',`?c=ch10-3&p=1`);
ok(!iqAlgPage.$('.iq-curve'),'Ch10: algebraic quadratic question keeps Step 0 clean without spoiling the derived parabola');
iqAlgPage.$('.iq-player .cg-next').click();
ok(!!iqAlgPage.$('.iq-curve.iq-anim-draw'),'Ch10: derived parabola draws in when stepping to the derivation frame');
ok(iqAlgData[0].solution.steps.length>=6,'Ch10: 10.3 CE A1 breaks quadratic solving into gentle steps including quadratic formula');
iqAlgPage.dom.window.close();
const iqMc14Data=iqData[3].sections.flatMap(s=>s.questions);
const iqMc14Idx=iqMc14Data.findIndex(q=>q.code==='MC14');
const iqMc14Page=boot('quiz.html',`?c=ch10-revision&p=${iqMc14Idx+1}`);
while(!iqMc14Page.$('.iq-player .cg-next').disabled)iqMc14Page.$('.iq-player .cg-next').click();
const mc14Xs=iqMc14Page.$$('.iq-svg text').filter(n=>n.textContent==='44'||n.textContent==='46').map(n=>Number(n.getAttribute('x')));
ok(mc14Xs.length>=2 && Math.abs(mc14Xs[1]-mc14Xs[0])>=30,
 'Ch10: close roots/endpoints (MC14 44 & 46) are separated automatically without label collision');
iqMc14Page.dom.window.close();
iqNegative.dom.window.close();iqHarness.dom.window.close();

/* ── 6d. 第 11 章測驗檢討（ch11-quiz：Quiz 4 ＋ Ch.11 同步圖解）──────────── */
console.log("\n== Chapter 11 Quiz 4 (ch11-quiz): 9 questions, answer inputs & step players ==");
const q11Data = JSON.parse(read("data/src/ch11-quiz.json"));
const q11Meta = INDEX.parts.find((p) => p.id === "ch11-quiz");
const q11Qs = q11Data.sections.flatMap((s) => s.questions);
const q11Players = q11Qs.map((q) => q.anim).concat((q11Data.cards || []).map((c) => c.demo.opts.anim));
ok(!!q11Meta && q11Meta.group === "quiz" && q11Meta.answerInput === true &&
  q11Meta.stats.questions === 9 && q11Meta.stats.marks === 28 && q11Meta.stats.bonus === 3,
  "ch11-quiz: site.json metadata, group, answerInput and mark totals agree");
ok(q11Qs.length === 9 && q11Data.sections.map((s) => s.questions.length).join(",") === "4,5" &&
  q11Qs.filter((q) => q.type === "mc").map((q) => q.answer).join(",") === "C,B,B,A",
  "ch11-quiz: 4 MC + 5 conventional/bonus questions with official answers C,B,B,A");
const q11Home = boot("index.html");
ok(q11Home.$$("#parts .part-btn").some((b) => /Quiz 4/.test(b.textContent)),
  "ch11-quiz: appears in Quiz reviews on index.html");
q11Home.dom.window.close();
const q11Ov = boot("quiz.html", "?c=ch11-quiz&p=0");
ok(q11Ov.$$("#pagenav .pg").length === 10 && q11Ov.$$(".how-row").length === 4 &&
  q11Ov.$$(".cg-split").length === 2 && q11Ov.$$(".katex-error").length === 0,
  "ch11-quiz: overview has 10 pages, 4 introSteps and 2 interactive circle review cards");
q11Ov.dom.window.close();
let q11PagesOk = true, q11McOk = true, q11InputOk = true, q11B1Ok = false, q11NoCircleCount = 0;
const q11ExpectedInputs = {
  "ch11-quiz-B1": ["15", "9"],
  "ch11-quiz-B2": ["24"],
  "ch11-quiz-B3": ["135"],
  "ch11-quiz-B4": ["71"],
  "ch11-quiz-bonus": ["30"],
};
for (const [idx, q] of q11Qs.entries()) {
  const page = boot("quiz.html", `?c=ch11-quiz&p=${idx + 1}`, null, "show");
  if (page.$$(".katex-error").length || !page.$(".sol-card") || !page.$(".cg-split") ||
      !page.$(".kw") || (q.bonus && !page.$(".q-bonus"))) q11PagesOk = false;
  if (q.id === "ch11-quiz-B1") {
    const initMc = page.$('[data-length="MC"]').textContent === "x cm";
    while (!page.$(".cg-next").disabled) page.$(".cg-next").click();
    const solvedMc = page.$('[data-length="MC"]').textContent === "9 cm";
    page.$(".cg-restart").click();
    q11B1Ok = initMc && solvedMc && page.$('[data-length="MC"]').textContent === "x cm";
  }
  if ((q.id === "ch11-quiz-B4" || q.id === "ch11-quiz-bonus") && page.$$(".cg-circle").length === 0) {
    q11NoCircleCount++;
  }
  if (q.type === "mc") {
    const wrong = Object.keys(q.options).find((k) => k !== q.answer);
    page.$(`[data-opt="${wrong}"]`).click();
    if ((page.store().done || {})[q.id]) q11McOk = false;
    page.$("[data-check]").click();
    if ((page.store().done || {})[q.id]) q11McOk = false;
    page.$(`[data-opt="${q.answer}"]`).click();
    if ((page.store().done || {})[q.id]) q11McOk = false;
    page.$("[data-check]").click();
    if (!(page.store().done || {})[q.id]) q11McOk = false;
  } else {
    const want = q11ExpectedInputs[q.id];
    if (page.$$(".ans-input").length !== want.length) q11InputOk = false;
    ansType(page, 0, "999");
    ansSub(page).click();
    if ((page.store().done || {})[q.id]) q11InputOk = false;
    want.forEach((v, j) => ansType(page, j, v));
    ansSub(page).click();
    if (!(page.store().done || {})[q.id] || page.$$(".ans-input").some((n) => !n.disabled)) q11InputOk = false;
  }
  page.dom.window.close();
}
ok(q11PagesOk, "ch11-quiz: all 9 pages render bilingual solutions, keywords, circle players and valid KaTeX");
ok(q11McOk, "ch11-quiz: all 4 MC questions require submission, allow retry and grade C,B,B,A");
ok(q11InputOk, "ch11-quiz: all 5 conventional/bonus questions grade numeric answer inputs accurately");

let q11FormulaOk = true, q11SegmentsOk = true, q11ReplayOk = true;
for (const anim of q11Players) {
  chordPage.doc.body.replaceChildren();
  chordPage.ctx.window.S5A_CIRCLE.mount(chordPage.doc.body, anim);
  const state = () => JSON.stringify([
    chordPage.$(".cg-svg").textContent,
    chordPage.$(".cg-say").textContent,
    chordPage.$$("[data-segment]").map((n) => n.getAttribute("data-segment")),
  ]);
  const initial = state(), states = [];
  let segments = new Set();
  for (const [i, step] of anim.steps.entries()) {
    chordPage.$(".cg-next").click();
    const now = chordPage.$$("[data-segment]").map((n) => n.getAttribute("data-segment"));
    if ([...segments].some((k) => !now.includes(k)) || new Set(now).size !== now.length) q11SegmentsOk = false;
    segments = new Set(now);
    if (chordPage.$(".cg-progress .l-en").textContent !== `Step ${i + 1} of ${anim.steps.length}` ||
        chordPage.$(".cg-ref").textContent !== (step.ref || "") ||
        chordPage.$$(".katex-error").length ||
        chordPage.$$(".cg-en .cg-equation annotation").map((n) => n.textContent).join("\n") !==
          step.mathLines.map((line) => "\\displaystyle " + line).join("\n") ||
        chordPage.$$(".cg-svg [d]").some((n) => /NaN|undefined/.test(n.getAttribute("d")))) q11FormulaOk = false;
    states.push(state());
  }
  for (let i = states.length - 2; i >= 0; i--) {
    chordPage.$(".cg-back").click();
    if (state() !== states[i]) q11ReplayOk = false;
  }
  chordPage.$(".cg-restart").click();
  if (state() !== initial || chordPage.$(".cg-equation") || chordPage.$(".cg-ref").textContent ||
      !chordPage.$(".cg-back").disabled) q11ReplayOk = false;
}
ok(q11Players.length === 11 && q11FormulaOk,
  "ch11-quiz: all 11 circle players synchronise figures, bilingual formulas and theorem reasons");
ok(q11SegmentsOk, "ch11-quiz: constructed lines and radii persist without duplicate segments");
ok(q11ReplayOk, "ch11-quiz: Back and Restart restore every frame cleanly");
ok(q11B1Ok, "ch11-quiz B1: solving replaces x cm with 9 cm and Restart restores x cm");
ok(q11NoCircleCount === 2, "ch11-quiz: concyclicity proof questions (B4, Bonus) omit the unproved circle");

console.log("\n" + (fails ? "有 " + fails + " 項未通過" : "全部通過 all smoke tests passed"));
process.exit(fails ? 1 : 0);
