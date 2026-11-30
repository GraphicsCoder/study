/* 练习逻辑.js 的测试：记分规则、存档格式、题号、答案归一化、挖空解析、界面文案。
   纯 node，不用浏览器：  node 练习逻辑测试.js */
"use strict";
const L = require("./练习逻辑.js");

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; return; }
  fail++;
  console.log("✗ " + name + (extra !== undefined ? "  → " + JSON.stringify(extra) : ""));
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---- 展开：两种题库结构，题号必须和老页面一致 ---- */
const 分节 = [{ id: "p1", title: "专项一 · 地点", tip: "t", parts: [
  { label: "A · 选一选", type: "choice", items: [{ s: "a" }, { s: "b" }] },
  { label: "B · 填一填", type: "blank", items: [{ tpl: "c" }] },
]}];
let r = L.展开(分节);
ok("parts 结构的题号是 set-part-i", eq(r.全部.map(x => x.id), ["p1-0-0", "p1-0-1", "p1-1-0"]), r.全部.map(x => x.id));
ok("parts 结构带上题型和小节名", r.全部[2].type === "blank" && r.全部[2].part === "B" && r.全部[2].setTitle === "专项一");
ok("节里统计总数", r.节[0].总数 === 3);

const 平铺 = [{ id: "r1", title: "专项一 · 读", items: [{ t: "choice" }, { t: "fill" }, { t: "open" }] }];
r = L.展开(平铺);
ok("items 结构的题号是 set-i", eq(r.全部.map(x => x.id), ["r1-0", "r1-1", "r1-2"]), r.全部.map(x => x.id));
ok("items 结构题型取自 item.t", r.全部[1].type === "fill" && r.全部[1].part === "");
ok("空题库不炸", L.展开([]).全部.length === 0 && L.展开(undefined).全部.length === 0);

/* ---- 判定：对 / 错 / 不全 / 没作答 ---- */
let S = L.新状态();
ok("第一次做对：进 correct，不算订正", L.判定(S, "x", true) === false && S.correct.has("x") && !S.fixed.has("x"));
ok("做错：进 wrong，出 correct", (L.判定(S, "x", false), S.wrong.has("x") && !S.correct.has("x")));
ok("错了再做对：算订正，出 wrong 进 fixed", L.判定(S, "x", true) === true && S.fixed.has("x") && !S.wrong.has("x") && S.correct.has("x"));
ok("订正过又错：fixed 清掉，回到 wrong", (L.判定(S, "x", false), S.wrong.has("x") && !S.fixed.has("x")));
ok("没作答：只清 correct，不动 wrong", (L.判定(S, "x", null), S.wrong.has("x") && !S.correct.has("x")));
S = L.新状态();
L.判定(S, "y", "half");
ok("答得不全：算错，另记 half", S.wrong.has("y") && S.half.has("y") && !S.correct.has("y"));
L.判定(S, "y", false);
ok("不全之后答错：half 清掉", !S.half.has("y") && S.wrong.has("y"));
L.判定(S, "y", "half"); L.判定(S, "y", true);
ok("不全之后答对：half 清掉、算订正", !S.half.has("y") && S.fixed.has("y") && S.correct.has("y"));

/* ---- 读档 / 存档：格式和老页面一样 ---- */
const 老档 = JSON.stringify({ inputs: { "p1-1-0-0": "in" }, picked: { "p1-0-0": 1 }, correct: ["p1-0-0"], wrong: ["p1-1-0"], fixed: [], flag: ["p1-0-1"] });
let d = L.读档(老档);
ok("读老档：集合齐全", d.state.correct.has("p1-0-0") && d.state.wrong.has("p1-1-0") && d.state.flag.has("p1-0-1") && d.state.half.size === 0);
ok("读老档：输入和选项带回来", d.inputs["p1-1-0-0"] === "in" && d.picked["p1-0-0"] === 1 && eq(d.texts, {}));
ok("坏 JSON 当空档", L.读档("{oops").state.correct.size === 0);
ok("空串 / null 当空档", L.读档("").state.wrong.size === 0 && L.读档(null).state.wrong.size === 0);
ok("存的是数组不是对象也不炸", L.读档("[1,2]").state.correct.size === 0);
ok("某个字段不是数组就忽略", L.读档('{"correct":"p1"}').state.correct.size === 0);
const 回 = L.存档(d.state, { inputs: d.inputs, picked: d.picked });
ok("存档字段齐全", eq(Object.keys(回).sort(), ["correct", "fixed", "flag", "half", "inputs", "picked", "texts", "wrong"]), Object.keys(回));
ok("存档再读回来一致", eq([...L.读档(JSON.stringify(回)).state.wrong], ["p1-1-0"]));

/* ---- 归一化 ---- */
ok("英文词：小写、去标点、留词间空格", L.英文词("  In Front OF. ") === "in front of");
ok("英文词：撇号保留", L.英文词("Tom's") === "tom's");
ok("英文句：缩写展开、尾标点去掉", L.英文句("What's the pencil?") === "what is the pencil" && L.英文句("Where’s Kitty reading") === "where is kitty reading");
ok("英文句：color 归成 colour", L.英文句("What color is it?") === "what colour is it");
ok("英文句：Mr. 的点去掉", L.英文句("What does Mr. Li teach?") === "what does mr li teach");
ok("数字：去空格和逗号", L.数字(" 1,600 ") === "1600" && L.数字("4 590") === "4590");
ok("中文：去空格和中英文标点", L.中文("事情发展。") === "事情发展" && L.中文(" 奶奶 说的话 ") === "奶奶说的话");

/* ---- 挖空 ---- */
ok("拆空：文字和空交替", eq(L.拆空("36 + 【4】"), [{ 空: false, 文: "36 + " }, { 空: true, 答: "4" }]), L.拆空("36 + 【4】"));
ok("拆空：开头就是空", eq(L.拆空("【100】 × 17"), [{ 空: true, 答: "100" }, { 空: false, 文: " × 17" }]));
ok("拆空：没有空", eq(L.拆空("25 × 4 × 17"), [{ 空: false, 文: "25 × 4 × 17" }]));
ok("空答案：按行按序", eq(L.空答案(["【30】 + 【56】", "【86】"]), ["30", "56", "86"]));

/* ---- 文案 ---- */
S = L.新状态();
ok("白板徽章空", L.徽章(S, "a").text === "" && L.徽章(S, "a").cls === "badge");
S.flag.add("a");
ok("只标记显示旗子", L.徽章(S, "a").text === "🚩");
S.correct.add("a");
ok("对了盖过旗子", L.徽章(S, "a").text === "✓" && L.徽章(S, "a").cls === "badge ok");
S.wrong.add("a"); S.correct.delete("a");
ok("错题最醒目", L.徽章(S, "a").text === "✗ 错题");
S.half.add("a");
ok("不全比错题优先", L.徽章(S, "a").text === "◐ 不全" && L.错题符(S, "a") === "◐");
ok("条目状态：不全时不算 wrong", eq(L.条目状态(S, "a"), { half: true, wrong: false, fixed: false, flagged: false }));
S = L.新状态(); S.wrong.add("b"); S.fixed.add("c"); S.flag.add("d"); S.flag.add("e");
ok("错题本标题", L.错题本标题(S) === "📕 错题本（1 道待订正，🚩 2 道待复习）", L.错题本标题(S));
ok("统计条", L.统计条(S) === "错题 1 道 · 已订正 1 道 · 标记 2 道");
ok("本节分：全对加庆祝", L.本节分(3, 3).indexOf("🎉") > -1 && L.本节分(2, 3) === "本节：2 / 3");
ok("错题符：错是叉，标记是旗", L.错题符(S, "b") === "✗" && L.错题符(S, "d") === "🚩");
ok("截断", L.截断("一二三四五", 3) === "一二三…" && L.截断("一二", 3) === "一二");
ok("esc 三个尖括号符号都转", L.esc("<b>&</b>") === "&lt;b&gt;&amp;&lt;/b&gt;");

console.log(fail ? `\n${fail} 项没过，${pass} 项通过` : `全部 ${pass} 项通过`);
process.exit(fail ? 1 : 0);
