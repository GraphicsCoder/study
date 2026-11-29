/* 分镜脚本体检：词必须全是预习单 Unit 7 的原词，而且 21 条一条都不能漏——
   视频的卖点就是「把这一单元的词全编进去」，漏一条就是白做。 */
"use strict";
const S = require("./U7视频脚本.js");
const L = require("./英语4A词库.js");

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; return; }
  fail++;
  console.log("✗ " + name + (extra ? "  → " + extra : ""));
}

const u7 = L.UNITS.find(u => u.u === 7);
const vocab = new Set(u7.words.map(w => w[0]));

/* ---- 点亮的词都在 Unit 7 里 ---- */
const strangers = [];
S.BEATS.forEach((b, i) => (b.hl || []).forEach(w => { if (!vocab.has(w)) strangers.push(i + ":" + w); }));
ok("点亮的词全是 Unit 7 原词", strangers.length === 0, strangers.join(" "));

/* ---- Unit 7 的词一条不漏 ---- */
const lit = new Set();
S.BEATS.forEach(b => (b.hl || []).forEach(w => lit.add(w)));
const missing = [...vocab].filter(w => !lit.has(w));
ok("Unit 7 的 " + vocab.size + " 条全都点亮过", missing.length === 0, "漏了：" + missing.join("，"));

/* ---- 点亮的词真的出现在台词里（中文旁白除外，旁白点亮是为了提前亮牌） ---- */
const liar = [];
S.BEATS.forEach((b, i) => {
  if (!b.t || b.v === "cn") return;
  (b.hl || []).forEach(w => {
    const stem = w.replace(/s$/, "");
    if (!b.t.toLowerCase().includes(stem.toLowerCase())) liar.push(i + ":" + w);
  });
});
ok("英文台词里确实说到了点亮的词", liar.length === 0, liar.join(" "));

/* ---- 结构 ---- */
ok("每条要么有台词要么是等待", S.BEATS.every(b => (b.t && b.v) || b.wait > 0));
ok("配音角色都配了声音", S.BEATS.every(b => !b.v || S.VOICES[b.v]));
const sceneIds = new Set(S.SCENES.map(s => s.id));
ok("每条的场景都在场景表里", S.BEATS.every(b => sceneIds.has(b.s)));
ok("场景按脚本顺序出现、不回头", (() => {
  const order = S.SCENES.map(s => s.id);
  let last = -1;
  return S.BEATS.every(b => { const k = order.indexOf(b.s); if (k < last) return false; last = k; return true; });
})());
ok("开头和结尾都喊了 AI 学习的时代", S.BEATS[0].t.includes("AI 学习的时代") && S.BEATS[S.BEATS.length - 1].t.includes("AI 学习的时代"));
ok("音频键不会撞车（同角色同句子才共用）", (() => {
  const m = new Map();
  return S.BEATS.filter(b => b.t).every(b => { const k = S.audioKey(b); if (m.has(k) && m.get(k) !== b.v) return false; m.set(k, b.v); return true; });
})());

console.log(`\n${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
