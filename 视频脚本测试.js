/* 分镜脚本体检：词必须全是预习单这一单元的原词，而且一条都不能漏——
   视频的卖点就是「把这一单元的词全编进去」，漏一条就是白做。
   目录里有几个 U{n}视频脚本.js 就测几个。 */
"use strict";
const fs = require("fs");
const path = require("path");
const L = require("./英语4A词库.js");

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; return; }
  fail++;
  console.log("✗ " + name + (extra ? "  → " + extra : ""));
}

const units = fs.readdirSync(__dirname).map(f => f.match(/^U(\d+)视频脚本\.js$/)).filter(Boolean).map(m => +m[1]).sort((a, b) => a - b);
ok("至少有一个单元的脚本", units.length > 0);

for (const u of units) {
console.log(`— Unit ${u} —`);
const S = require(`./U${u}视频脚本.js`);
const unit = L.UNITS.find(x => x.u === u);
ok("脚本里的 unit 号跟文件名一致", S.unit === u, "S.unit=" + S.unit);
const vocab = new Set(unit.words.map(w => w[0]));

/* ---- 点亮的词都在本单元里 ---- */
const strangers = [];
S.BEATS.forEach((b, i) => (b.hl || []).forEach(w => { if (!vocab.has(w)) strangers.push(i + ":" + w); }));
ok("点亮的词全是本单元原词", strangers.length === 0, strangers.join(" "));

/* ---- 本单元的词一条不漏 ---- */
const lit = new Set();
S.BEATS.forEach(b => (b.hl || []).forEach(w => lit.add(w)));
const missing = [...vocab].filter(w => !lit.has(w));
ok("本单元 " + vocab.size + " 条全都点亮过", missing.length === 0, "漏了：" + missing.join("，"));

/* ---- 点亮的词真的出现在台词里 ---- */
const liar = [];
S.BEATS.forEach((b, i) => {
  if (!b.t) return;
  (b.hl || []).forEach(w => {
    const stem = w.replace(/s$/, "");
    if (!b.t.toLowerCase().includes(stem.toLowerCase())) liar.push(i + ":" + w);
  });
});
ok("英文台词里确实说到了点亮的词", liar.length === 0, liar.join(" "));

/* ---- 结构 ---- */
ok("每条要么有台词要么是等待", S.BEATS.every(b => (b.t && b.v) || b.wait > 0));
ok("回顾表正好是本单元 " + vocab.size + " 条、不多不少不重复",
   S.RECAP.length === vocab.size && new Set(S.RECAP).size === vocab.size && S.RECAP.every(w => vocab.has(w)),
   S.RECAP.filter(w => !vocab.has(w)).join(" "));
ok("回顾之前故事里就把每个词都点亮过（回顾是复习，不是第一次见）", (() => {
  const seen = new Set();
  for (const b of S.BEATS) { if (b.s === "recap") break; (b.hl || []).forEach(w => seen.add(w)); }
  return [...vocab].every(w => seen.has(w));
})(), [...vocab].filter(w => { const seen = new Set(); for (const b of S.BEATS) { if (b.s === "recap") break; (b.hl || []).forEach(x => seen.add(x)); } return !seen.has(w); }).join(" "));
ok("动作串里每一段都是 名字 或 名字:参数", S.BEATS.every(b => !b.act || b.act.split(";").every(a => /^[a-z]+(:[^;]+)?$/.test(a))));
ok("配音角色都配了声音", S.BEATS.every(b => !b.v || S.VOICES[b.v]));
const sceneIds = new Set(S.SCENES.map(s => s.id));
ok("每条的场景都在场景表里", S.BEATS.every(b => sceneIds.has(b.s)));
ok("场景按脚本顺序出现、不回头", (() => {
  const order = S.SCENES.map(s => s.id);
  let last = -1;
  return S.BEATS.every(b => { const k = order.indexOf(b.s); if (k < last) return false; last = k; return true; });
})());
ok("配音全是英文，没有中文旁白", S.BEATS.every(b => !b.t || !/[一-龥]/.test(b.t)),
   S.BEATS.filter(b => b.t && /[一-龥]/.test(b.t)).map(b => b.t.slice(0, 12)).join(" / "));
ok("每句英文台词都配了中文字幕", S.BEATS.every(b => !b.t || b.v === "word" || b.cn));
ok("结尾那一拍打出口号大字", S.BEATS[S.BEATS.length - 1].act === "final");
ok("音频键不会撞车（同角色同句子才共用）", (() => {
  const m = new Map();
  return S.BEATS.filter(b => b.t).every(b => { const k = S.audioKey(b); if (m.has(k) && m.get(k) !== b.v) return false; m.set(k, b.v); return true; });
})());

/* ---- 配音齐不齐：改了台词忘了跑生成脚本，页面会悄悄退回系统 TTS，渲染出来那句就没声 ---- */
const manifestFile = path.join(__dirname, `U${u}视频音频.js`);
ok("有配音清单 U" + u + "视频音频.js", fs.existsSync(manifestFile), "python 生成视频音频.py " + u);
if (fs.existsSync(manifestFile)) {
  const M = require(manifestFile);
  const spoken = S.BEATS.filter(b => b.t);
  const noAudio = spoken.filter(b => !M[S.audioKey(b)]).map(b => b.v + ": " + b.t.slice(0, 40));
  ok("每句台词都在配音清单里", noAudio.length === 0, "缺 " + noAudio.length + " 句，跑 python 生成视频音频.py " + u + "\n      " + noAudio.join("\n      "));
  const lost = [...new Set(spoken.map(b => M[S.audioKey(b)]).filter(Boolean))].filter(f => !fs.existsSync(path.join(__dirname, "音频", "u" + u, f)));
  ok("清单里的 mp3 文件都在 音频/u" + u + "/", lost.length === 0, lost.join(" "));
}

}

console.log(`\n${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
