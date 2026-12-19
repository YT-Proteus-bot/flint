import type { GenerateOutput } from "./types";

/**
 * 演示模式：没有配置模型 Key 时，用内置模板让整条链路（生成 → 预览 → 迭代 → 持久化）
 * 依然可跑通、可演示。配置 OPENAI_API_KEY 后走 llm.ts 的真实生成。
 */

type TemplateKey = "todo" | "expense" | "vote" | "pomodoro" | "notes";

const COLORS: Array<{ pattern: RegExp; hex: string; name: string }> = [
  { pattern: /蓝|blue/i, hex: "#2563eb", name: "蓝色" },
  { pattern: /绿|green/i, hex: "#059669", name: "绿色" },
  { pattern: /紫|purple|violet/i, hex: "#7c3aed", name: "紫色" },
  { pattern: /红|red/i, hex: "#dc2626", name: "红色" },
  { pattern: /橙|orange/i, hex: "#ea580c", name: "橙色" },
  { pattern: /粉|pink/i, hex: "#db2777", name: "粉色" },
  { pattern: /黑|black/i, hex: "#111827", name: "黑色" },
  { pattern: /青|cyan|teal/i, hex: "#0891b2", name: "青色" },
];

const TEMPLATE_META: Record<TemplateKey, { title: string; summary: string; matcher: RegExp }> = {
  todo: {
    title: "今日清单",
    summary: "已生成待办清单：添加、勾选完成、筛选与清除，数据保存在浏览器本地。",
    matcher: /待办|清单|todo|任务|记事/i,
  },
  expense: {
    title: "我的账本",
    summary: "已生成记账本：记录收支、分类统计本月结余，数据保存在浏览器本地。",
    matcher: /记账|账本|收支|预算|开销|花销|ledger/i,
  },
  vote: {
    title: "团队投票",
    summary: "已生成投票工具：点击选项投票、实时查看占比、可新增选项并重置。",
    matcher: /投票|问卷|poll|vote|表决/i,
  },
  pomodoro: {
    title: "番茄钟",
    summary: "已生成番茄钟：25 分钟专注 + 休息节奏，记录今天完成的专注次数。",
    matcher: /番茄|专注|pomodoro|计时器/i,
  },
  notes: {
    title: "灵感便签",
    summary: "已生成便签应用：随手记录想法，自动保存在浏览器本地。",
    matcher: /便签|笔记|note|灵感/i,
  },
};

const TEMPLATES: Record<TemplateKey, string> = {
  todo: `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>今日清单</title>
<style>
  :root { --accent: #e8552d; --bg: #f7f6f2; --surface: #ffffff; --ink: #17181c; --muted: #8a8f98; --line: #eae7e0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: "PingFang SC","Microsoft YaHei",system-ui,-apple-system,"Segoe UI",sans-serif; background: var(--bg); color: var(--ink); min-height: 100vh; display: flex; justify-content: center; padding: 56px 20px; }
  .app { width: 100%; max-width: 560px; }
  .eyebrow { font-size: 12px; letter-spacing: .14em; text-transform: uppercase; color: var(--accent); font-weight: 700; margin-bottom: 10px; }
  h1 { font-size: 34px; line-height: 1.15; letter-spacing: -0.02em; margin-bottom: 8px; }
  .subtitle { color: var(--muted); font-size: 14px; margin-bottom: 28px; }
  .progress-row { display: flex; align-items: center; gap: 12px; margin-bottom: 18px; }
  .progress { flex: 1; height: 6px; background: var(--line); border-radius: 99px; overflow: hidden; }
  .progress > i { display: block; height: 100%; width: 0; background: var(--accent); border-radius: 99px; transition: width .3s ease; }
  .progress-text { font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; }
  .card { background: var(--surface); border: 1px solid var(--line); border-radius: 20px; box-shadow: 0 18px 40px -28px rgba(23,24,28,.25); overflow: hidden; }
  form.add { display: flex; gap: 10px; padding: 16px; border-bottom: 1px solid var(--line); }
  form.add input { flex: 1; border: none; outline: none; font-size: 15px; background: transparent; color: var(--ink); padding: 8px 6px; }
  form.add input::placeholder { color: #b3b7bf; }
  form.add button { border: none; background: var(--accent); color: #fff; font-size: 14px; font-weight: 600; padding: 10px 18px; border-radius: 10px; cursor: pointer; transition: transform .12s ease, opacity .2s; }
  form.add button:hover { opacity: .9; }
  form.add button:active { transform: scale(.97); }
  .filters { display: flex; gap: 4px; padding: 12px 16px 0; }
  .filters button { border: none; background: transparent; color: var(--muted); font-size: 13px; padding: 6px 12px; border-radius: 999px; cursor: pointer; }
  .filters button.on { background: #f1efe9; color: var(--ink); font-weight: 600; }
  ul.list { list-style: none; padding: 8px 8px 4px; }
  li.item { display: flex; align-items: center; gap: 12px; padding: 12px 10px; border-radius: 12px; transition: background .15s; }
  li.item:hover { background: #faf9f6; }
  .check { width: 22px; height: 22px; border-radius: 50%; border: 1.5px solid #cfd2d8; background: transparent; cursor: pointer; display: grid; place-items: center; flex: none; color: transparent; transition: all .15s; }
  .check.done { background: var(--accent); border-color: var(--accent); color: #fff; }
  .check svg { width: 12px; height: 12px; }
  .text { flex: 1; font-size: 15px; word-break: break-word; }
  .text.done { color: #b0b4bc; text-decoration: line-through; }
  .del { border: none; background: transparent; color: #c0c3ca; cursor: pointer; font-size: 14px; padding: 4px 6px; border-radius: 8px; opacity: 0; transition: opacity .15s, color .15s; }
  li.item:hover .del { opacity: 1; }
  .del:hover { color: var(--accent); }
  .empty { text-align: center; color: var(--muted); font-size: 14px; padding: 36px 0 40px; list-style: none; }
  .foot { display: flex; justify-content: space-between; align-items: center; padding: 12px 18px 16px; color: var(--muted); font-size: 12px; }
  .foot button { border: none; background: transparent; color: var(--muted); cursor: pointer; text-decoration: underline; text-underline-offset: 3px; font-size: 12px; }
  @media (max-width: 520px) { body { padding: 32px 14px; } h1 { font-size: 28px; } .del { opacity: 1; } }
</style>
</head>
<body>
  <div class="app">
    <p class="eyebrow">FLINT · TODOLIST</p>
    <h1>今日清单</h1>
    <p class="subtitle" id="today"></p>
    <div class="progress-row">
      <div class="progress"><i id="bar"></i></div>
      <span class="progress-text" id="progressText">0 / 0</span>
    </div>
    <div class="card">
      <form class="add" id="addForm">
        <input id="addInput" type="text" placeholder="添加一件事，按回车确认" maxlength="80" autocomplete="off">
        <button type="submit">添加</button>
      </form>
      <div class="filters" id="filters">
        <button data-filter="all" class="on" type="button">全部</button>
        <button data-filter="active" type="button">待完成</button>
        <button data-filter="done" type="button">已完成</button>
      </div>
      <ul class="list" id="list"></ul>
      <div class="foot"><span id="countText"></span><button id="clearDone" type="button">清除已完成</button></div>
    </div>
  </div>
<script>
(function () {
  var KEY = "flint.todo.v1";
  var filter = "all";
  var state = load();
  var list = document.getElementById("list");
  var form = document.getElementById("addForm");
  var input = document.getElementById("addInput");

  function load() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY) || "null");
      if (raw && Array.isArray(raw.items)) return raw;
    } catch (e) {}
    return { items: [
      { id: "s1", text: "列出今天最重要的三件事", done: false },
      { id: "s2", text: "把想法写成一句话，交给 Flint 生成原型", done: true },
      { id: "s3", text: "给完成的事项打勾", done: false }
    ] };
  }
  function save() { localStorage.setItem(KEY, JSON.stringify(state)); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  function render() {
    var items = state.items;
    var done = items.filter(function (i) { return i.done; }).length;
    document.getElementById("bar").style.width = items.length ? (done / items.length * 100) + "%" : "0";
    document.getElementById("progressText").textContent = done + " / " + items.length;
    document.getElementById("countText").textContent = items.length ? ("还有 " + (items.length - done) + " 项待完成") : "清单是空的";
    var shown = items.filter(function (i) { return filter === "all" || (filter === "done") === i.done; });
    list.innerHTML = "";
    if (!shown.length) {
      var empty = document.createElement("li");
      empty.className = "empty";
      empty.textContent = filter === "done" ? "还没有完成的事项" : "没有待办，享受当下";
      list.appendChild(empty);
    }
    shown.forEach(function (item) {
      var li = document.createElement("li");
      li.className = "item";
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "check" + (item.done ? " done" : "");
      btn.setAttribute("aria-label", item.done ? "标记为未完成" : "标记为完成");
      btn.innerHTML = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6.5 5 9l5-6"/></svg>';
      btn.addEventListener("click", function () { item.done = !item.done; save(); render(); });
      var span = document.createElement("span");
      span.className = "text" + (item.done ? " done" : "");
      span.textContent = item.text;
      var del = document.createElement("button");
      del.type = "button";
      del.className = "del";
      del.innerHTML = "&#10005;";
      del.setAttribute("aria-label", "删除");
      del.addEventListener("click", function () { state.items = state.items.filter(function (i) { return i.id !== item.id; }); save(); render(); });
      li.appendChild(btn); li.appendChild(span); li.appendChild(del);
      list.appendChild(li);
    });
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var text = input.value.trim();
    if (!text) return;
    state.items.unshift({ id: uid(), text: text, done: false });
    input.value = "";
    save(); render();
  });
  document.getElementById("filters").addEventListener("click", function (e) {
    var target = e.target;
    if (target.tagName !== "BUTTON") return;
    filter = target.getAttribute("data-filter");
    Array.prototype.forEach.call(document.querySelectorAll("#filters button"), function (b) {
      b.classList.toggle("on", b === target);
    });
    render();
  });
  document.getElementById("clearDone").addEventListener("click", function () {
    state.items = state.items.filter(function (i) { return !i.done; });
    save(); render();
  });
  document.getElementById("today").textContent = new Date().toLocaleDateString("zh-CN", { year: "numeric", month: "long", day: "numeric", weekday: "long" });
  render();
})();
</script>
</body>
</html>`,

  expense: `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>我的账本</title>
<style>
  :root { --accent: #0f9d77; --bg: #f3f6f4; --surface: #ffffff; --ink: #141916; --muted: #7f8a84; --line: #e5eae6; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: "PingFang SC","Microsoft YaHei",system-ui,-apple-system,"Segoe UI",sans-serif; background: var(--bg); color: var(--ink); min-height: 100vh; display: flex; justify-content: center; padding: 48px 20px; }
  .app { width: 100%; max-width: 600px; }
  .eyebrow { font-size: 12px; letter-spacing: .14em; text-transform: uppercase; color: var(--accent); font-weight: 700; margin-bottom: 10px; }
  h1 { font-size: 32px; letter-spacing: -0.02em; margin-bottom: 20px; }
  .hero { background: linear-gradient(135deg, var(--accent), #0a6e55); color: #fff; border-radius: 24px; padding: 26px 28px; box-shadow: 0 24px 44px -30px var(--accent); }
  .hero-label { font-size: 13px; opacity: .8; margin-bottom: 6px; }
  .hero-amount { font-size: 42px; font-weight: 700; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; margin-bottom: 20px; }
  .hero-stats { display: flex; gap: 32px; }
  .hero-stats span { display: block; font-size: 12px; opacity: .75; margin-bottom: 3px; }
  .hero-stats strong { font-size: 16px; font-variant-numeric: tabular-nums; }
  form.add { display: grid; grid-template-columns: auto 1fr 1fr; gap: 10px; margin: 22px 0 14px; background: var(--surface); padding: 16px; border-radius: 18px; border: 1px solid var(--line); }
  .type-toggle { display: flex; background: #eef2ef; border-radius: 10px; padding: 3px; gap: 2px; grid-row: span 2; align-items: center; }
  .type-toggle button { border: none; background: transparent; padding: 8px 14px; border-radius: 8px; font-size: 13px; color: var(--muted); cursor: pointer; font-weight: 600; }
  .type-toggle button.on { background: #fff; color: var(--ink); box-shadow: 0 2px 6px -2px rgba(0,0,0,.12); }
  input, select { border: 1px solid var(--line); background: #fbfcfb; border-radius: 10px; padding: 10px 12px; font-size: 14px; color: var(--ink); outline: none; font-family: inherit; min-width: 0; }
  input:focus, select:focus { border-color: var(--accent); background: #fff; }
  .submit { grid-column: 1 / -1; border: none; background: var(--ink); color: #fff; font-size: 14px; font-weight: 600; padding: 11px; border-radius: 10px; cursor: pointer; transition: opacity .15s, transform .1s; }
  .submit:hover { opacity: .9; } .submit:active { transform: scale(.99); }
  h2 { font-size: 14px; color: var(--muted); font-weight: 600; margin: 22px 4px 10px; }
  ul.entries { list-style: none; background: var(--surface); border: 1px solid var(--line); border-radius: 18px; overflow: hidden; }
  li.entry { display: flex; align-items: center; gap: 12px; padding: 13px 16px; border-bottom: 1px solid var(--line); }
  li.entry:last-child { border-bottom: none; }
  .dot { width: 36px; height: 36px; border-radius: 12px; display: grid; place-items: center; font-size: 16px; background: #eef2ef; flex: none; }
  .dot.income { background: #e3f5ee; }
  .info { flex: 1; min-width: 0; }
  .info .note { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .info .meta { font-size: 12px; color: var(--muted); margin-top: 2px; }
  .amt { font-size: 15px; font-weight: 700; font-variant-numeric: tabular-nums; flex: none; }
  .amt.income { color: var(--accent); }
  .del { border: none; background: transparent; color: #c2c8c4; cursor: pointer; padding: 4px 6px; font-size: 14px; }
  .del:hover { color: #dc2626; }
  .empty { text-align: center; color: var(--muted); font-size: 14px; padding: 40px 0; background: var(--surface); border-radius: 18px; border: 1px solid var(--line); }
  @media (max-width: 520px) { body { padding: 32px 14px; } form.add { grid-template-columns: 1fr 1fr; } .type-toggle { grid-column: 1 / -1; grid-row: auto; justify-self: start; } }
</style>
</head>
<body>
  <div class="app">
    <p class="eyebrow">FLINT · LEDGER</p>
    <h1>我的账本</h1>
    <section class="hero">
      <p class="hero-label">累计结余</p>
      <p class="hero-amount" id="balance">¥0.00</p>
      <div class="hero-stats">
        <div><span>总收入</span><strong id="income">¥0.00</strong></div>
        <div><span>总支出</span><strong id="expense">¥0.00</strong></div>
      </div>
    </section>
    <form class="add" id="addForm">
      <div class="type-toggle" id="typeToggle">
        <button type="button" data-type="expense" class="on">支出</button>
        <button type="button" data-type="income">收入</button>
      </div>
      <input id="amount" type="number" min="0.01" step="0.01" placeholder="金额" required>
      <select id="category"></select>
      <input id="note" type="text" placeholder="备注（可选）" maxlength="24">
      <input id="date" type="date" aria-label="日期">
    </form>
    <button class="submit" id="submitBtn" type="button" form="addForm">记一笔</button>
    <h2>最近记录</h2>
    <ul class="entries" id="list"></ul>
    <p class="empty" id="empty" hidden>还没有记录，从第一笔开始吧</p>
  </div>
<script>
(function () {
  var KEY = "flint.ledger.v1";
  var CATS = { expense: ["餐饮", "交通", "购物", "居住", "其他"], income: ["工资", "副业", "理财", "其他"] };
  var ICONS = { "餐饮": "🍜", "交通": "🚇", "购物": "🛍️", "居住": "🏠", "工资": "💼", "副业": "✨", "理财": "📈", "其他": "📦" };
  var type = "expense";
  var state = load();
  var listEl = document.getElementById("list");
  var catEl = document.getElementById("category");

  function load() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY) || "null");
      if (raw && Array.isArray(raw.items)) return raw;
    } catch (e) {}
    var today = new Date();
    function d(offset) { var t = new Date(today.getTime() - offset * 86400000); return t.toISOString().slice(0, 10); }
    return { items: [
      { id: "a1", type: "expense", amount: 32.5, category: "餐饮", note: "午餐", date: d(0) },
      { id: "a2", type: "expense", amount: 6, category: "交通", note: "地铁", date: d(1) },
      { id: "a3", type: "income", amount: 8000, category: "工资", note: "本月工资", date: d(2) }
    ] };
  }
  function save() { localStorage.setItem(KEY, JSON.stringify(state)); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function money(n) { return "¥" + n.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

  function fillCats() {
    catEl.innerHTML = "";
    CATS[type].forEach(function (c) { var o = document.createElement("option"); o.value = c; o.textContent = c; catEl.appendChild(o); });
  }

  function render() {
    var income = 0, expense = 0;
    state.items.forEach(function (it) { if (it.type === "income") income += it.amount; else expense += it.amount; });
    document.getElementById("income").textContent = money(income);
    document.getElementById("expense").textContent = money(expense);
    document.getElementById("balance").textContent = money(income - expense);
    document.getElementById("empty").hidden = state.items.length > 0;
    listEl.innerHTML = "";
    state.items.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).forEach(function (it) {
      var li = document.createElement("li");
      li.className = "entry";
      var dot = document.createElement("div");
      dot.className = "dot" + (it.type === "income" ? " income" : "");
      dot.textContent = ICONS[it.category] || "📦";
      var info = document.createElement("div");
      info.className = "info";
      var note = document.createElement("div");
      note.className = "note";
      note.textContent = it.note || it.category;
      var meta = document.createElement("div");
      meta.className = "meta";
      meta.textContent = it.category + " · " + it.date;
      info.appendChild(note); info.appendChild(meta);
      var amt = document.createElement("div");
      amt.className = "amt" + (it.type === "income" ? " income" : "");
      amt.textContent = (it.type === "income" ? "+" : "-") + money(it.amount);
      var del = document.createElement("button");
      del.type = "button"; del.className = "del"; del.innerHTML = "&#10005;"; del.setAttribute("aria-label", "删除");
      del.addEventListener("click", function () { state.items = state.items.filter(function (x) { return x.id !== it.id; }); save(); render(); });
      li.appendChild(dot); li.appendChild(info); li.appendChild(amt); li.appendChild(del);
      listEl.appendChild(li);
    });
  }

  document.getElementById("addForm").addEventListener("submit", function (e) {
    e.preventDefault();
    document.getElementById("submitBtn").click();
  });
  document.getElementById("typeToggle").addEventListener("click", function (e) {
    var t = e.target;
    if (t.tagName !== "BUTTON") return;
    type = t.getAttribute("data-type");
    Array.prototype.forEach.call(document.querySelectorAll("#typeToggle button"), function (b) { b.classList.toggle("on", b === t); });
    fillCats();
  });
  document.getElementById("submitBtn").addEventListener("click", function () {
    var amount = parseFloat(document.getElementById("amount").value);
    if (!amount || amount <= 0) { document.getElementById("amount").focus(); return; }
    var date = document.getElementById("date").value || new Date().toISOString().slice(0, 10);
    state.items.unshift({ id: uid(), type: type, amount: Math.round(amount * 100) / 100, category: catEl.value, note: document.getElementById("note").value.trim(), date: date });
    document.getElementById("amount").value = "";
    document.getElementById("note").value = "";
    save(); render();
  });
  document.getElementById("date").value = new Date().toISOString().slice(0, 10);
  fillCats();
  render();
})();
</script>
</body>
</html>`,

  vote: `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>团队投票</title>
<style>
  :root { --accent: #4f46e5; --bg: #f6f5fb; --surface: #ffffff; --ink: #17162b; --muted: #82809a; --line: #e8e6f3; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: "PingFang SC","Microsoft YaHei",system-ui,-apple-system,"Segoe UI",sans-serif; background: var(--bg); color: var(--ink); min-height: 100vh; display: flex; justify-content: center; padding: 56px 20px; }
  .app { width: 100%; max-width: 560px; }
  .eyebrow { font-size: 12px; letter-spacing: .14em; text-transform: uppercase; color: var(--accent); font-weight: 700; margin-bottom: 10px; }
  h1 { font-size: 32px; letter-spacing: -0.02em; margin-bottom: 10px; }
  .sub { color: var(--muted); font-size: 14px; margin-bottom: 26px; }
  .card { background: var(--surface); border: 1px solid var(--line); border-radius: 22px; padding: 24px; box-shadow: 0 24px 50px -36px rgba(79,70,229,.35); }
  .question { font-size: 18px; font-weight: 700; margin-bottom: 18px; line-height: 1.4; }
  .options { display: flex; flex-direction: column; gap: 10px; }
  .option { position: relative; border: 1.5px solid var(--line); border-radius: 14px; padding: 14px 16px; cursor: pointer; background: #fff; overflow: hidden; text-align: left; font-family: inherit; color: inherit; width: 100%; transition: border-color .15s, transform .1s; }
  .option:hover { border-color: #c9c4f5; } .option:active { transform: scale(.995); }
  .option.voted { border-color: var(--accent); }
  .option .bar { position: absolute; left: 0; top: 0; bottom: 0; width: 0; background: #efedff; transition: width .45s cubic-bezier(.2,.8,.2,1); z-index: 0; }
  .option .row { position: relative; z-index: 1; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .option .label { font-size: 15px; font-weight: 600; }
  .option .pct { font-size: 14px; font-weight: 700; color: var(--accent); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .option .pct small { font-weight: 500; color: var(--muted); margin-left: 4px; }
  .option .check { color: var(--accent); margin-left: 6px; }
  .meta { display: flex; justify-content: space-between; align-items: center; margin-top: 18px; color: var(--muted); font-size: 13px; }
  .meta .total b { color: var(--ink); }
  .actions { display: flex; gap: 8px; margin-top: 18px; }
  .actions input { flex: 1; border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; font-size: 14px; outline: none; font-family: inherit; min-width: 0; background: #fbfbfe; }
  .actions input:focus { border-color: var(--accent); background: #fff; }
  .btn { border: none; border-radius: 10px; padding: 10px 16px; font-size: 13px; font-weight: 600; cursor: pointer; font-family: inherit; white-space: nowrap; transition: opacity .15s; }
  .btn:hover { opacity: .9; }
  .btn.primary { background: var(--accent); color: #fff; }
  .btn.ghost { background: transparent; color: var(--muted); border: 1px solid var(--line); }
  .toast { text-align: center; font-size: 12px; color: var(--accent); margin-top: 14px; min-height: 16px; }
  @media (max-width: 520px) { body { padding: 32px 14px; } }
</style>
</head>
<body>
  <div class="app">
    <p class="eyebrow">FLINT · POLL</p>
    <h1>团队投票</h1>
    <p class="sub">点击你支持的选项，结果实时更新。</p>
    <div class="card">
      <p class="question" id="question"></p>
      <div class="options" id="options"></div>
      <div class="meta"><span class="total">共 <b id="total">0</b> 票</span><button class="btn ghost" id="resetBtn" type="button">重置投票</button></div>
      <div class="actions">
        <input id="newOption" type="text" placeholder="没有合适的？添加一个选项" maxlength="30">
        <button class="btn primary" id="addBtn" type="button">添加</button>
      </div>
      <p class="toast" id="toast"></p>
    </div>
  </div>
<script>
(function () {
  var KEY = "flint.poll.v1";
  var state = load();
  var optionsEl = document.getElementById("options");
  var toastEl = document.getElementById("toast");

  function load() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY) || "null");
      if (raw && Array.isArray(raw.options)) return raw;
    } catch (e) {}
    return {
      question: "下周五的团建去哪里？",
      votedId: null,
      options: [
        { id: "o1", text: "山野露营 🏕️", votes: 5 },
        { id: "o2", text: "剧本杀 🎭", votes: 8 },
        { id: "o3", text: "海边烧烤 🍢", votes: 3 }
      ]
    };
  }
  function save() { localStorage.setItem(KEY, JSON.stringify(state)); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function toast(msg) { toastEl.textContent = msg; setTimeout(function () { if (toastEl.textContent === msg) toastEl.textContent = ""; }, 2200); }

  function render() {
    document.getElementById("question").textContent = state.question;
    var total = state.options.reduce(function (s, o) { return s + o.votes; }, 0);
    document.getElementById("total").textContent = total;
    optionsEl.innerHTML = "";
    state.options.forEach(function (o) {
      var pct = total ? Math.round(o.votes / total * 100) : 0;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "option" + (state.votedId === o.id ? " voted" : "");
      var bar = document.createElement("span");
      bar.className = "bar"; bar.style.width = pct + "%";
      var row = document.createElement("span");
      row.className = "row";
      var label = document.createElement("span");
      label.className = "label"; label.textContent = o.text;
      var pctEl = document.createElement("span");
      pctEl.className = "pct";
      pctEl.innerHTML = pct + "% <small>" + o.votes + " 票</small>" + (state.votedId === o.id ? ' <span class="check">✓</span>' : "");
      row.appendChild(label); row.appendChild(pctEl);
      btn.appendChild(bar); btn.appendChild(row);
      btn.addEventListener("click", function () {
        if (state.votedId) { toast("你已经投过票了，先重置再改选"); return; }
        state.votedId = o.id; o.votes += 1; save(); render(); toast("已投给「" + o.text + "」");
      });
      optionsEl.appendChild(btn);
    });
  }

  document.getElementById("resetBtn").addEventListener("click", function () {
    state.options.forEach(function (o) { o.votes = 0; });
    state.votedId = null; save(); render(); toast("投票已重置");
  });
  document.getElementById("addBtn").addEventListener("click", function () {
    var input = document.getElementById("newOption");
    var text = input.value.trim();
    if (!text) return;
    state.options.push({ id: uid(), text: text, votes: 0 });
    input.value = ""; save(); render(); toast("已添加选项");
  });
  render();
})();
</script>
</body>
</html>`,

  pomodoro: `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>番茄钟</title>
<style>
  :root { --accent: #e8552d; --bg: #f7f4ef; --surface: #ffffff; --ink: #1a1613; --muted: #93897f; --line: #ece6dd; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: "PingFang SC","Microsoft YaHei",system-ui,-apple-system,"Segoe UI",sans-serif; background: var(--bg); color: var(--ink); min-height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 40px 20px; }
  .app { width: 100%; max-width: 420px; text-align: center; }
  .eyebrow { font-size: 12px; letter-spacing: .14em; text-transform: uppercase; color: var(--accent); font-weight: 700; margin-bottom: 10px; }
  h1 { font-size: 28px; letter-spacing: -0.02em; margin-bottom: 26px; }
  .modes { display: inline-flex; background: #eee9e1; border-radius: 999px; padding: 4px; margin-bottom: 30px; }
  .modes button { border: none; background: transparent; padding: 8px 18px; border-radius: 999px; font-size: 13px; color: var(--muted); cursor: pointer; font-family: inherit; font-weight: 600; }
  .modes button.on { background: #fff; color: var(--ink); box-shadow: 0 2px 8px -3px rgba(0,0,0,.15); }
  .dial { position: relative; width: 260px; height: 260px; margin: 0 auto 30px; }
  svg.ring { width: 100%; height: 100%; transform: rotate(-90deg); }
  circle { fill: none; stroke-width: 10; }
  .ring-bg { stroke: #e9e2d8; }
  .ring-fg { stroke: var(--accent); stroke-linecap: round; stroke-dasharray: 754; transition: stroke-dashoffset .4s linear; }
  .time { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; }
  .time .digits { font-size: 52px; font-weight: 700; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
  .time .caption { font-size: 13px; color: var(--muted); margin-top: 4px; }
  .controls { display: flex; justify-content: center; gap: 12px; margin-bottom: 28px; }
  .controls button { border: none; border-radius: 999px; font-family: inherit; cursor: pointer; font-size: 15px; font-weight: 600; padding: 13px 34px; transition: transform .1s, opacity .15s; }
  .controls button:active { transform: scale(.97); }
  .start { background: var(--accent); color: #fff; box-shadow: 0 14px 26px -16px var(--accent); }
  .reset { background: transparent; color: var(--muted); border: 1px solid var(--line) !important; padding-left: 24px; padding-right: 24px; }
  .today { background: var(--surface); border: 1px solid var(--line); border-radius: 18px; padding: 16px 20px; display: flex; justify-content: space-between; align-items: center; font-size: 13px; color: var(--muted); }
  .today b { color: var(--ink); font-size: 20px; font-variant-numeric: tabular-nums; margin-right: 4px; }
  .hint { margin-top: 16px; font-size: 12px; color: var(--muted); }
  @media (max-width: 480px) { .dial { width: 230px; height: 230px; } .time .digits { font-size: 46px; } }
</style>
</head>
<body>
  <div class="app">
    <p class="eyebrow">FLINT · FOCUS</p>
    <h1>番茄钟</h1>
    <div class="modes" id="modes">
      <button type="button" data-mode="focus" class="on">专注 25′</button>
      <button type="button" data-mode="short">短休 5′</button>
      <button type="button" data-mode="long">长休 15′</button>
    </div>
    <div class="dial">
      <svg class="ring" viewBox="0 0 280 280">
        <circle class="ring-bg" cx="140" cy="140" r="120"></circle>
        <circle class="ring-fg" id="ring" cx="140" cy="140" r="120"></circle>
      </svg>
      <div class="time"><div class="digits" id="digits">25:00</div><div class="caption" id="caption">准备开始</div></div>
    </div>
    <div class="controls">
      <button type="button" class="start" id="startBtn">开始专注</button>
      <button type="button" class="reset" id="resetBtn">重置</button>
    </div>
    <div class="today"><span>今天已完成的专注</span><span><b id="doneCount">0</b>次</span></div>
    <p class="hint">每完成 4 个番茄，自动进入 15 分钟长休。</p>
  </div>
<script>
(function () {
  var DURATIONS = { focus: 25 * 60, short: 5 * 60, long: 15 * 60 };
  var LABELS = { focus: "专注", short: "短休息", long: "长休息" };
  var STATS_KEY = "flint.pomodoro.stats.v1";
  var mode = "focus";
  var remaining = DURATIONS.focus;
  var running = false;
  var timerId = null;
  var CIRC = 754;
  var digitsEl = document.getElementById("digits");
  var captionEl = document.getElementById("caption");
  var ringEl = document.getElementById("ring");
  var startBtn = document.getElementById("startBtn");

  function todayKey() {
    var d = new Date();
    return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
  }
  function loadStats() {
    try {
      var s = JSON.parse(localStorage.getItem(STATS_KEY) || "null");
      if (s && s.date === todayKey()) return s;
    } catch (e) {}
    return { date: todayKey(), done: 0 };
  }
  function saveStats() { try { localStorage.setItem(STATS_KEY, JSON.stringify(stats)); } catch (e) {} }
  var stats = loadStats();

  function fmt(sec) {
    var m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }
  function paint() {
    digitsEl.textContent = fmt(remaining);
    var progress = 1 - remaining / DURATIONS[mode];
    ringEl.style.strokeDashoffset = CIRC * (1 - progress);
    startBtn.textContent = running ? "暂停" : (mode === "focus" ? "开始专注" : "开始休息");
    captionEl.textContent = running ? LABELS[mode] + "中…" : (remaining === DURATIONS[mode] ? "准备开始" : "已暂停 · 点击继续");
    document.getElementById("doneCount").textContent = stats.done;
    document.title = (running ? fmt(remaining) + " · " : "") + "番茄钟";
  }
  function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; } running = false; }

  function tick() {
    remaining -= 1;
    if (remaining <= 0) {
      stopTimer();
      if (mode === "focus") {
        stats.done += 1; stats.date = todayKey(); saveStats();
        var nextMode = stats.done % 4 === 0 ? "long" : "short";
        setMode(nextMode);
        captionEl.textContent = "完成一个番茄！休息一下吧 🎉";
        return;
      }
      setMode("focus");
      captionEl.textContent = "休息结束，继续专注";
      return;
    }
    paint();
  }
  function setMode(next) {
    stopTimer();
    mode = next;
    remaining = DURATIONS[mode];
    Array.prototype.forEach.call(document.querySelectorAll("#modes button"), function (b) {
      b.classList.toggle("on", b.getAttribute("data-mode") === mode);
    });
    paint();
  }

  startBtn.addEventListener("click", function () {
    if (running) { stopTimer(); paint(); return; }
    running = true;
    timerId = setInterval(tick, 1000);
    paint();
  });
  document.getElementById("resetBtn").addEventListener("click", function () {
    stopTimer(); remaining = DURATIONS[mode]; paint(); captionEl.textContent = "准备开始";
  });
  document.getElementById("modes").addEventListener("click", function (e) {
    var t = e.target;
    if (t.tagName !== "BUTTON") return;
    setMode(t.getAttribute("data-mode"));
  });
  paint();
})();
</script>
</body>
</html>`,

  notes: `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>灵感便签</title>
<style>
  :root { --accent: #e8552d; --bg: #f7f3ec; --surface: #ffffff; --ink: #1a1713; --muted: #8e857b; --line: #ebe3d8; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: "PingFang SC","Microsoft YaHei",system-ui,-apple-system,"Segoe UI",sans-serif; background: var(--bg); color: var(--ink); min-height: 100vh; display: flex; justify-content: center; padding: 52px 20px; }
  .app { width: 100%; max-width: 620px; }
  .eyebrow { font-size: 12px; letter-spacing: .14em; text-transform: uppercase; color: var(--accent); font-weight: 700; margin-bottom: 10px; }
  h1 { font-size: 32px; letter-spacing: -0.02em; margin-bottom: 8px; }
  .sub { color: var(--muted); font-size: 14px; margin-bottom: 24px; }
  .composer { background: var(--surface); border: 1px solid var(--line); border-radius: 18px; padding: 16px; box-shadow: 0 20px 40px -32px rgba(26,23,19,.3); margin-bottom: 20px; }
  textarea { width: 100%; border: none; outline: none; resize: vertical; min-height: 72px; font-family: inherit; font-size: 15px; line-height: 1.6; color: var(--ink); background: transparent; }
  textarea::placeholder { color: #b8b0a5; }
  .composer .row { display: flex; justify-content: space-between; align-items: center; margin-top: 8px; }
  .composer .hint { font-size: 12px; color: var(--muted); }
  .btn { border: none; background: var(--accent); color: #fff; font-size: 13px; font-weight: 600; padding: 9px 18px; border-radius: 10px; cursor: pointer; font-family: inherit; }
  .btn:active { transform: scale(.97); }
  .notes { display: grid; gap: 12px; }
  .note { background: var(--surface); border: 1px solid var(--line); border-radius: 16px; padding: 16px 18px; position: relative; }
  .note p { font-size: 14px; line-height: 1.65; white-space: pre-wrap; word-break: break-word; padding-right: 24px; }
  .note .time { font-size: 11px; color: var(--muted); margin-top: 10px; }
  .note .del { position: absolute; top: 12px; right: 12px; border: none; background: transparent; color: #c9c0b4; cursor: pointer; font-size: 13px; }
  .note .del:hover { color: #dc2626; }
  .empty { text-align: center; color: var(--muted); font-size: 14px; padding: 36px 0; }
</style>
</head>
<body>
  <div class="app">
    <p class="eyebrow">FLINT · NOTES</p>
    <h1>灵感便签</h1>
    <p class="sub">想到什么就写下来，自动保存在浏览器本地。</p>
    <div class="composer">
      <textarea id="input" placeholder="写点什么…"></textarea>
      <div class="row"><span class="hint">Ctrl / ⌘ + Enter 快速保存</span><button class="btn" id="saveBtn" type="button">保存便签</button></div>
    </div>
    <div class="notes" id="notes"></div>
  </div>
<script>
(function () {
  var KEY = "flint.notes.v1";
  var notes = load();
  var input = document.getElementById("input");
  var notesEl = document.getElementById("notes");
  function load() {
    try { var raw = JSON.parse(localStorage.getItem(KEY) || "null"); if (Array.isArray(raw)) return raw; } catch (e) {}
    return [{ id: "n1", text: "试着把今天冒出的第一个想法写在这里。", ts: Date.now() - 3600000 }];
  }
  function save() { localStorage.setItem(KEY, JSON.stringify(notes)); }
  function render() {
    notesEl.innerHTML = "";
    if (!notes.length) {
      var empty = document.createElement("p");
      empty.className = "empty"; empty.textContent = "还没有便签";
      notesEl.appendChild(empty);
      return;
    }
    notes.forEach(function (n) {
      var card = document.createElement("div");
      card.className = "note";
      var p = document.createElement("p");
      p.textContent = n.text;
      var time = document.createElement("div");
      time.className = "time";
      time.textContent = new Date(n.ts).toLocaleString("zh-CN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
      var del = document.createElement("button");
      del.type = "button"; del.className = "del"; del.innerHTML = "&#10005;"; del.setAttribute("aria-label", "删除");
      del.addEventListener("click", function () { notes = notes.filter(function (x) { return x.id !== n.id; }); save(); render(); });
      card.appendChild(p); card.appendChild(time); card.appendChild(del);
      notesEl.appendChild(card);
    });
  }
  function add() {
    var text = input.value.trim();
    if (!text) return;
    notes.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text: text, ts: Date.now() });
    input.value = "";
    save(); render();
  }
  document.getElementById("saveBtn").addEventListener("click", add);
  input.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); add(); }
  });
  render();
})();
</script>
</body>
</html>`,
};

function detectTemplate(prompt: string): TemplateKey {
  for (const key of Object.keys(TEMPLATE_META) as TemplateKey[]) {
    if (TEMPLATE_META[key].matcher.test(prompt)) return key;
  }
  return "notes";
}

export function demoGenerate(input: { prompt: string; currentHtml: string | null }): GenerateOutput {
  const { prompt, currentHtml } = input;

  // 迭代：当前已有页面时，演示模式支持颜色调整这一种常见修改
  if (currentHtml) {
    const color = COLORS.find((c) => c.pattern.test(prompt));
    if (color) {
      const html = currentHtml.replace(/--accent:\s*[^;]+;/, `--accent: ${color.hex};`);
      return {
        title: TEMPLATE_META[detectTemplate(currentHtml)].title,
        summary: `演示模式：已把主色调调整为${color.name}（配置模型后可理解任意修改指令）。`,
        html,
      };
    }
    const key = detectTemplate(currentHtml);
    return {
      title: TEMPLATE_META[key].title,
      summary: "演示模式：未配置模型，保留当前版本。配置 OPENAI_API_KEY 后可执行任意修改指令。",
      html: currentHtml,
    };
  }

  const key = detectTemplate(prompt);
  return {
    title: TEMPLATE_META[key].title,
    summary: TEMPLATE_META[key].summary,
    html: TEMPLATES[key],
  };
}
