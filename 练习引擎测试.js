/* 练习引擎.js 的测试：拿一个够用的假 DOM，把七个练习页的题库真的各跑一遍。
   每一页都：渲染全部题 → 做错一道再订正 → 填对一道填空 → 存档再开一次看能不能回来
   → 清空一节。再加一个老存档能不能读的检查。    node 练习引擎测试.js

   假 DOM 只认引擎用到的那几样：getElementById、按 tag.class[attr] 查、innerHTML 解析出
   带 id/class/data-* 的子元素、classList、dataset、value、事件派发。够用就行。 */
"use strict";
const fs = require("fs"), vm = require("vm"), path = require("path");
const HERE = __dirname;
const 读 = f => fs.readFileSync(path.join(HERE, f), "utf8");
const 逻辑源 = 读("练习逻辑.js"), 引擎源 = 读("练习引擎.js");

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; return; }
  fail++;
  console.log("✗ " + name + (extra !== undefined ? "  → " + String(extra).slice(0, 200) : ""));
}

/* ================= 假 DOM ================= */
function makeDoc() {
  const all = [], byId = new Map(), on = {};
  function parseAttrs(s) { const a = {}; String(s).replace(/([\w-]+)="([^"]*)"/g, (m, k, v) => { a[k] = v; }); return a; }
  function parse(html) {
    const out = [], re = /<(\w+)([^>]*)>([^<]*)/g; let m;
    while ((m = re.exec(html))) { const e = new El(m[1], parseAttrs(m[2])); e.textContent = m[3]; out.push(e); }
    return out;
  }
  function selOne(sel) {
    const m = sel.trim().match(/^(\w+)?((?:\.[\w-]+)*)((?:\[[\w-]+(?:="[^"]*")?\])*)$/);
    if (!m) throw new Error("假 DOM 不认识的选择器：" + sel);
    const cls = (m[2] || "").split(".").filter(Boolean);
    const attrs = []; (m[3] || "").replace(/\[([\w-]+)(?:="([^"]*)")?\]/g, (x, k, v) => { attrs.push([k, v]); });
    return { tag: m[1] ? m[1].toUpperCase() : null, cls, attrs };
  }
  function matches(e, sel) {
    return sel.split(",").some(s => {
      const q = selOne(s);
      if (q.tag && e.tagName !== q.tag) return false;
      if (!q.cls.every(c => e._cls.has(c))) return false;
      return q.attrs.every(([k, v]) => k in e.attrs && (v === undefined || e.attrs[k] === v));
    });
  }
  class El {
    constructor(tag, attrs) {
      this.tagName = tag.toUpperCase(); this.attrs = attrs || {};
      this._cls = new Set((this.attrs.class || "").split(/\s+/).filter(Boolean));
      this.children = []; this.parsed = []; this.value = ""; this.textContent = ""; this.style = {}; this.open = true; this._html = "";
      this._id = ""; if (this.attrs.id) this.id = this.attrs.id;
      all.push(this);
    }
    get id() { return this._id; } set id(v) { this._id = v; this.attrs.id = v; byId.set(v, this); }
    get className() { return [...this._cls].join(" "); }
    set className(v) { this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); }
    get classList() {
      const s = this._cls;
      return { add: (...c) => c.forEach(x => s.add(x)), remove: (...c) => c.forEach(x => s.delete(x)), contains: c => s.has(c),
        toggle: (c, o) => { if (o === undefined) o = !s.has(c); o ? s.add(c) : s.delete(c); return o; },
        replace: (a, b) => { if (!s.has(a)) return false; s.delete(a); s.add(b); return true; } };
    }
    get dataset() { const d = {}; Object.keys(this.attrs).forEach(k => { if (k.startsWith("data-")) d[k.slice(5).replace(/-(\w)/g, (m, c) => c.toUpperCase())] = this.attrs[k]; }); return d; }
    get innerHTML() { return this._html; } set innerHTML(h) { this._html = h; this.parsed = parse(h); }
    insertAdjacentHTML(pos, h) { this._html += h; this.parsed.push(...parse(h)); }
    appendChild(c) { this.children.push(c); return c; }
    descendants() { const out = [...this.parsed]; this.children.forEach(c => out.push(c, ...c.descendants())); return out; }
    querySelectorAll(sel) { return this.descendants().filter(e => matches(e, sel)); }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    closest(sel) { return matches(this, sel) ? this : null; }
    scrollIntoView() {} focus() {}
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
    setAttribute(k, v) { this.attrs[k] = String(v); if (k === "id") this.id = v; }
    addEventListener(t, fn) { (this._on = this._on || {})[t] = fn; }
  }
  const body = new El("body", {});
  const doc = {
    body, hidden: false,
    createElement: t => new El(t, {}),
    getElementById: id => byId.get(id) || null,
    querySelectorAll: sel => all.filter(e => matches(e, sel)),
    querySelector: sel => all.find(e => matches(e, sel)) || null,
    addEventListener: (t, fn) => { on[t] = fn; },
    currentScript: null,
  };
  const fire = (t, target, extra) => { if (on[t]) on[t](Object.assign({ target }, extra || {})); };
  return {
    doc,
    click: el => { if (el._on && el._on.click) el._on.click.call(el, { target: el }); else fire("click", el); },
    type: (el, v) => { el.value = v; fire("input", el); },
    enter: el => fire("keydown", el, { key: "Enter" }),
  };
}

/* ================= 把一页跑起来 ================= */
const 页面 = [
  { file: "介词专项练习.html", key: "prep-practice-v1", 科: "英语" },
  { file: "划线部分提问专项练习.html", key: "ul-question-practice-v2", 科: "英语" },
  { file: "递等式计算专项练习.html", key: "math-tdsjs-v1", 科: "数学" },
  { file: "递等式巧算专项练习.html", key: "math-qiaosuan-v1", 科: "数学" },
  { file: "阅读理解专项练习.html", key: "reading-practice-v1", 科: "语文" },
  { file: "习作专项练习.html", key: "writing-practice-v1", 科: "语文" },
  { file: "习作单元专项练习.html", key: "writing-unit-v1", 科: "语文" },
];

function 取页面脚本(html) {
  const m = /<script src="练习引擎\.js(?:\?v=\d+)?"><\/script>/.exec(html);
  if (!m) throw new Error("页面没引 练习引擎.js");
  const a = m.index;
  const b = html.indexOf("<script>", a), c = html.indexOf("</script>", b);
  return html.slice(b + 8, c);
}
function 取静态骨架(html) {
  const m = /<body[^>]*>/.exec(html); if (!m) throw new Error("页面没有 <body>");
  const a = m.index + m[0].length, b = html.indexOf("<script", a);
  return html.slice(a, b);
}

function 开页(p, storage) {
  const html = 读(p.file);
  const dom = makeDoc();
  dom.doc.body.innerHTML = 取静态骨架(html);
  const store = storage || new Map();
  const ctx = {
    document: dom.doc, console,
    localStorage: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    alert: () => {}, confirm: () => true, setTimeout: () => 0, clearTimeout: () => {},
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(逻辑源, ctx, { filename: "练习逻辑.js" });
  vm.runInContext(引擎源, ctx, { filename: "练习引擎.js" });
  const 原init = ctx.练习引擎.init;
  let api = null, initOpts = null;
  ctx.练习引擎.init = o => { initOpts = o; return (api = 原init(o)); };
  vm.runInContext(取页面脚本(html), ctx, { filename: p.file });
  return { ctx, dom, api, initOpts, store, $: id => dom.doc.getElementById(id), L: ctx.练习逻辑 };
}

/* 每种题型「正确答案」怎么填，测试自己知道 */
function 正确填法(科, rec) {
  const it = rec.item, t = rec.type;
  if (科 === "英语" && t === "blank") return it.a.map(x => x[0]);
  if (科 === "英语" && t === "fix") return [it.a[0]];
  if (科 === "数学" && t === "calc") return rec._L.空答案(it.lines);
  if (科 === "语文" && t === "fill") return it.as.map(x => x[0]);
  return null;
}

for (const p of 页面) {
  const 名 = p.file.replace(".html", "");
  let 页;
  try { 页 = 开页(p); } catch (e) { ok(`${名}：能跑起来`, false, e && e.stack); continue; }
  const { api, dom, $, store, initOpts, L } = 页;
  const S = api.state, 全部 = Object.values(api.INDEX);
  全部.forEach(r => { r._L = L; });

  ok(`${名}：init 用的 key 和页面 data-key 一致`, initOpts.key === p.key, initOpts.key);
  ok(`${名}：题型组对`, initOpts.题型 === p.科, initOpts.题型);
  const DATA = vm.runInContext("DATA", 页.ctx);
  const 应有 = DATA.reduce((n, s) => n + (s.parts ? s.parts.reduce((m, q) => m + q.items.length, 0) : s.items.length), 0);
  ok(`${名}：每道题都渲染出来了（${应有} 道）`, 全部.length === 应有 && 全部.every(r => $("it-" + r.id) && $("fb-" + r.id) && $("rv-" + r.id) && $("bd-" + r.id)), 全部.length);
  ok(`${名}：每一节都有导航和分数`, DATA.every(s => $(s.id) && $("sc-" + s.id)));
  ok(`${名}：总分从 0 开始`, $("totalTxt").textContent === `0 / ${应有} 题答对`, $("totalTxt").textContent);
  ok(`${名}：错题本是空的`, $("mlist").innerHTML.indexOf("还没有错题") > -1);

  /* 1. 单选：先选错，再选对 */
  const 选 = 全部.find(r => dom.doc.querySelectorAll(`button.opt[data-id="${r.id}"]`).length && !(p.科 === "数学" && r.type === "fix"));
  if (选) {
    const 对 = 选.item.a, 按钮 = dom.doc.querySelectorAll(`button.opt[data-id="${选.id}"]`);
    const 错 = 按钮.findIndex((b, k) => k !== 对);
    dom.click(按钮[错]);
    ok(`${名}：选错进错题本`, S.wrong.has(选.id) && !S.correct.has(选.id) && $("bd-" + 选.id).textContent === "✗ 错题" && 按钮[错]._cls.has("bad") && 按钮[对]._cls.has("good"));
    ok(`${名}：错题本列出来，出处带节名`, $("mlist").innerHTML.indexOf(`data-go="${选.id}"`) > -1 && $("mlist").innerHTML.indexOf(选.setTitle) > -1, $("mlist").innerHTML.slice(0, 200));
    ok(`${名}：错题本标题计数`, $("msum").textContent.indexOf("1 道待订正") > -1, $("msum").textContent);
    dom.click(按钮[对]);
    ok(`${名}：再选对算订正`, S.fixed.has(选.id) && S.correct.has(选.id) && !S.wrong.has(选.id) && $("fb-" + 选.id).innerHTML.indexOf("订正成功") > -1);
    ok(`${名}：总分涨了`, $("totalTxt").textContent.startsWith("1 / "), $("totalTxt").textContent);
    const 节 = DATA.find(s => s.id === 选.setId);
    ok(`${名}：本节分涨了`, $("sc-" + 选.setId).textContent.startsWith("本节：1 / "), $("sc-" + 选.setId).textContent);
  }

  /* 2. 填空：先空着检查，再填对 */
  const 填 = 全部.find(r => 正确填法(p.科, r));
  if (填) {
    const 答 = 正确填法(p.科, 填);
    const 检 = dom.doc.querySelector(`button[data-act="one"][data-id="${填.id}"]`);
    dom.click(检);
    ok(`${名}：空着检查不算错`, !S.wrong.has(填.id) && !S.correct.has(填.id) && $("fb-" + 填.id).innerHTML.indexOf("还没") > -1, $("fb-" + 填.id).innerHTML);
    答.forEach((v, k) => dom.type($(`in-${填.id}-${k}`), v + " "));   // 多个空格，归一化要吃掉
    dom.click(检);
    ok(`${名}：填对算对，每个空变绿`, S.correct.has(填.id) && 答.every((v, k) => $(`in-${填.id}-${k}`)._cls.has("good")), $("fb-" + 填.id).innerHTML);
    /* 填错一个空 */
    dom.type($(`in-${填.id}-0`), "瞎写9x");
    dom.click(检);
    ok(`${名}：填错一个空就算错，那个空变红`, S.wrong.has(填.id) && $(`in-${填.id}-0`)._cls.has("bad") && !S.correct.has(填.id));
    dom.type($(`in-${填.id}-0`), 答[0]);
    dom.enter($(`in-${填.id}-${答.length - 1}`));   // 最后一个空按回车 = 检查
    ok(`${名}：改回来按回车订正成功`, S.fixed.has(填.id) && S.correct.has(填.id));
    if (答.length > 1) {
      dom.enter($(`in-${填.id}-0`));
      ok(`${名}：中间的空按回车不重复批改（不该再弹订正提示）`, S.fixed.has(填.id));
    }
  }

  /* 3. 科目特有 */
  if (p.科 === "英语") {
    const 句 = 全部.find(r => r.type === "full");
    if (句) {
      const el = $("in-" + 句.id);
      dom.type(el, "what's wrong here");
      dom.enter(el);
      ok(`${名}：完整句写错算错`, S.wrong.has(句.id) && el._cls.has("bad"));
      dom.type(el, 句.item.a[0].toLowerCase());
      dom.enter(el);
      ok(`${名}：完整句意思对就算对，还提醒大写和问号`, S.correct.has(句.id) && $("fb-" + 句.id).innerHTML.indexOf("问号") > -1 && $("fb-" + 句.id).innerHTML.indexOf("大写") > -1, $("fb-" + 句.id).innerHTML);
      const 提 = dom.doc.querySelector(`button[data-act="hint"][data-id="${句.id}"]`);
      dom.click(提);
      ok(`${名}：提示按钮能展开`, $("hint-" + 句.id)._cls.has("show"));
    }
  }
  if (p.科 === "数学") {
    const 错步 = 全部.find(r => r.type === "fix");
    const 按钮 = dom.doc.querySelectorAll(`button.opt[data-id="${错步.id}"]`);
    dom.click(按钮[错步.item.bad]);
    ok(`${名}：找错步选了步数不立刻判（还要填得数）`, !S.correct.has(错步.id) && !S.wrong.has(错步.id) && 按钮[错步.item.bad]._cls.has("pick"));
    dom.type($(`in-${错步.id}-0`), String(错步.item.a));
    dom.click(dom.doc.querySelector(`button[data-act="one"][data-id="${错步.id}"]`));
    ok(`${名}：步数和得数都对才算全对`, S.correct.has(错步.id) && 按钮[错步.item.bad]._cls.has("good"));
    const 算 = 全部.find(r => r.type === "calc");
    const 数 = L.空答案(算.item.lines);
    ok(`${名}：递等式每个空都有输入框，数量和【】一样`, 数.every((v, k) => $(`in-${算.id}-${k}`)) && !$(`in-${算.id}-${数.length}`));
    // rv-xx 是从父节点 innerHTML 里解析出来的，假 DOM 不给它单独的 innerHTML，所以看整道题的
    const 整题 = $("it-" + 算.id).innerHTML;
    ok(`${名}：参考答案把【】去掉了`, 整题.indexOf("【") < 0 && 整题.indexOf("= " + 数[数.length - 1]) > -1);
  }
  if (p.科 === "语文") {
    const 开 = 全部.find(r => r.type === "open");
    const 看 = dom.doc.querySelector(`button[data-act="show"][data-id="${开.id}"]`);
    ok(`${名}：开放题没有「检查」按钮，只有对照`, 看 && !dom.doc.querySelector(`button[data-act="one"][data-id="${开.id}"]`));
    dom.click(看);
    ok(`${名}：对照后答案和自评条一起出来，按钮文字变了`, $("rv-" + 开.id)._cls.has("show") && $("sb-" + 开.id)._cls.has("show") && 看.textContent === "收起参考答案");
    dom.type($("tx-" + 开.id), "我写的答案");
    dom.click(dom.doc.querySelector(`button.self[data-id="${开.id}"][data-v="0.5"]`));
    ok(`${名}：自评不全：进 half，徽章是 ◐`, S.half.has(开.id) && S.wrong.has(开.id) && $("bd-" + 开.id).textContent === "◐ 不全" && $("it-" + 开.id)._cls.has("half") && !$("it-" + 开.id)._cls.has("wrong"));
    ok(`${名}：错题本里不全用 ◐`, $("mlist").innerHTML.indexOf(`◐ <a href="#it-${开.id}"`) > -1, $("mlist").innerHTML.slice(0, 300));
    dom.click(dom.doc.querySelector(`button.self[data-id="${开.id}"][data-v="1"]`));
    ok(`${名}：自评答对：算订正，half 清掉`, S.correct.has(开.id) && S.fixed.has(开.id) && !S.half.has(开.id));
    dom.click(看);
    ok(`${名}：对照答案能收起`, !$("rv-" + 开.id)._cls.has("show") && 看.textContent === "对照参考答案");
    const 有文 = DATA.find(s => s.passage);
    if (有文) ok(`${名}：短文渲染在节里`, $(有文.id).innerHTML.indexOf('class="passage"') > -1 && $(有文.id).innerHTML.indexOf(有文.passage.title) > -1);
    ok(`${名}：题干带题型标签`, $("it-" + 开.id).innerHTML.indexOf('<span class="tag">简答</span>') > -1);
  }

  /* 4. 标记、只看错题 */
  const 旗 = 全部[全部.length - 1];
  dom.click(dom.doc.querySelector(`button.flag[data-id="${旗.id}"]`));
  ok(`${名}：🚩 标记后进错题本、徽章是旗`, S.flag.has(旗.id) && $("bd-" + 旗.id).textContent === "🚩" && $("mlist").innerHTML.indexOf(`🚩 <a href="#it-${旗.id}"`) > -1);
  dom.click($("btnOnlyWrong"));
  ok(`${名}：只看错题切到 body 上`, dom.doc.body._cls.has("only-wrong") && $("btnOnlyWrong").textContent.indexOf("显示全部") > -1);
  const 无错节 = DATA.find(s => !全部.some(r => r.setId === s.id && (S.wrong.has(r.id) || S.flag.has(r.id))));
  if (无错节) ok(`${名}：没错题的节标 nowrong`, $(无错节.id)._cls.has("nowrong"));

  /* 5. 存档 → 重开 */
  const 存 = JSON.parse(store.get(p.key));
  ok(`${名}：存档字段和老格式一样`, ["inputs", "picked", "correct", "wrong", "fixed", "flag"].every(k => k in 存), Object.keys(存));
  const 再 = 开页(p, store);
  const S2 = 再.api.state;
  ok(`${名}：重开后 correct / fixed / flag / half 都回来了`,
    [...S.correct].every(id => S2.correct.has(id)) && S.correct.size === S2.correct.size &&
    [...S.fixed].every(id => S2.fixed.has(id)) && [...S.flag].every(id => S2.flag.has(id)) && S.half.size === S2.half.size);
  if (填) ok(`${名}：重开后填过的字还在、还是绿的`, 再.$(`in-${填.id}-0`).value.trim() === 正确填法(p.科, 填)[0] && 再.$(`in-${填.id}-0`)._cls.has("good"), 再.$(`in-${填.id}-0`).value);
  if (选) ok(`${名}：重开后选对的选项是绿的`, 再.dom.doc.querySelector(`button.opt[data-id="${选.id}"][data-k="${选.item.a}"]`)._cls.has("good"));
  ok(`${名}：重开后错题本标题一致`, 再.$("msum").textContent === $("msum").textContent, 再.$("msum").textContent);
  if (p.科 === "语文") {
    const 开 = 全部.find(r => r.type === "open");
    ok(`${名}：重开后开放题的字和自评还在、答案保持展开`, 再.$("tx-" + 开.id).value === "我写的答案" && 再.$("rv-" + 开.id)._cls.has("show") && 再.dom.doc.querySelector(`button.self[data-id="${开.id}"][data-v="1"]`)._cls.has("pick"));
  }

  /* 6. 清空一节 */
  if (选) {
    dom.click(dom.doc.querySelector(`button[data-act="clear"][data-set="${选.setId}"]`));
    ok(`${名}：清空重做把这节的 correct 清掉、选项复位`, !S.correct.has(选.id) && dom.doc.querySelectorAll(`button.opt[data-id="${选.id}"]`).every(b => b.className === "opt"));
    ok(`${名}：清空不动错题标记（还显示已订正）`, S.fixed.has(选.id) && $("sc-" + 选.setId).textContent.startsWith("本节：0 / "), $("sc-" + 选.setId).textContent);
  }

  /* 7. 显示本节答案 / 清除错题记录 */
  const 节0 = DATA[0];
  const 显 = dom.doc.querySelector(`button[data-act="reveal"][data-set="${节0.id}"]`);
  dom.click(显);
  const 节0题 = 全部.filter(r => r.setId === 节0.id);
  ok(`${名}：显示本节答案全节展开`, 节0题.every(r => $("rv-" + r.id)._cls.has("show")) && 显.textContent === "隐藏本节答案");
  dom.click(显);
  ok(`${名}：再点收起`, 节0题.every(r => !$("rv-" + r.id)._cls.has("show")));
  dom.click($("btnClearMarks"));
  ok(`${名}：清除错题记录后四个集合都空，correct 保留`, !S.wrong.size && !S.fixed.size && !S.flag.size && !S.half.size);
}

/* ================= 老存档：以前页面写的 JSON 原样能读 ================= */
{
  const store = new Map();
  store.set("prep-practice-v1", JSON.stringify({ inputs: { "p1-1-0-0": "in", "p1-2-0-0": "under" }, picked: { "p1-0-0": 0, "p1-0-1": 2 },
    correct: ["p1-0-0", "p1-1-0"], wrong: ["p1-0-1"], fixed: [], flag: ["p1-2-0"] }));
  const 页 = 开页(页面[0], store), S = 页.api.state;
  ok("老存档：答对的题徽章 ✓、选项绿", 页.$("bd-p1-0-0").textContent === "✓" && 页.dom.doc.querySelector('button.opt[data-id="p1-0-0"][data-k="0"]')._cls.has("good"));
  ok("老存档：错题还在错题本", S.wrong.has("p1-0-1") && 页.$("mlist").innerHTML.indexOf('data-go="p1-0-1"') > -1 && 页.dom.doc.querySelector('button.opt[data-id="p1-0-1"][data-k="2"]')._cls.has("pick"));
  ok("老存档：填过的字回填", 页.$("in-p1-1-0-0").value === "in" && 页.$("in-p1-2-0-0").value === "under");
  ok("老存档：旗子还在", S.flag.has("p1-2-0") && 页.$("bd-p1-2-0").textContent === "🚩");
  ok("老存档：没有 half 字段也不炸", S.half.size === 0);
  ok("不认识的题型组会报错而不是静默", (() => {
    try { 页.ctx.练习引擎.init({ key: "k", data: [], 题型: "体育" }); return false; } catch (e) { return /题型/.test(e.message); }
  })());
  ok("缺 key 会报错", (() => {
    try { 页.ctx.练习引擎.init({ data: [], 题型: "英语" }); return false; } catch (e) { return /key/.test(e.message); }
  })());
}

/* ================= 文件本身 ================= */
ok("引擎文件里没有裸的 script 结束标签", !/<\/script/i.test(引擎源) && !/<\/script/i.test(逻辑源));
ok("七个页面都引了逻辑 + 引擎、没留老引擎", 页面.every(p => {
  const h = 读(p.file);
  return /<script src="练习逻辑\.js(?:\?v=\d+)?"><\/script>/.test(h) && h.indexOf("function renderMistakes") < 0 && h.indexOf(`data-key="${p.key}"`) > -1;
}));

console.log(fail ? `\n${fail} 项没过，${pass} 项通过` : `全部 ${pass} 项通过`);
process.exit(fail ? 1 : 0);
