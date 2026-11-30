/* 发布视频.js 和 视频播放器.js 对 mp4 下载地址的约定必须一致：
   一个负责传上去，一个负责拼地址给下载按钮。这里把两边掰开看一遍。 */
"use strict";
const fs = require("fs");
const P = require("./发布视频.js");

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; return; }
  fail++;
  console.log("✗ " + name + (extra ? "  → " + extra : ""));
}

ok("资源名是 ASCII", /^[\x21-\x7e]+$/.test(P.资源名(6, true)) && /^[\x21-\x7e]+$/.test(P.资源名(6, false)));
ok("带字幕 / 无字幕名字不同", P.资源名(6, true) !== P.资源名(6, false));
ok("带字幕：en4a-u6.mp4", P.资源名(6, true) === "en4a-u6.mp4", P.资源名(6, true));
ok("无字幕：en4a-u6-nosub.mp4", P.资源名(6, false) === "en4a-u6-nosub.mp4", P.资源名(6, false));
ok("本地名和渲染脚本一致", P.本地名(7, true) === "英语4A-Unit7.mp4" && P.本地名(7, false) === "英语4A-Unit7-无字幕.mp4");
ok("下载地址落在 releases/download 下", P.下载地址(7, false) === `https://github.com/${P.REPO}/releases/download/${P.TAG}/en4a-u7-nosub.mp4`, P.下载地址(7, false));

const player = fs.readFileSync("视频播放器.js", "utf8");
ok("播放器用同一个下载根地址", player.indexOf(P.DL_BASE) > -1);
ok("播放器拼的是 en4a-u{n} 这套名字", /"en4a-u"\s*\+\s*cfg\.unit/.test(player) && player.indexOf('"-nosub.mp4"') > -1);
ok("播放器不再指向仓库里的 视频/ 目录", player.indexOf('"视频/') < 0);

const render = fs.readFileSync("渲染视频.js", "utf8");
ok("渲染脚本输出的本地名没变", render.indexOf("英语4A-Unit${unit}.mp4") > -1 && render.indexOf("英语4A-Unit${unit}-无字幕.mp4") > -1);

const ignore = fs.readFileSync(".gitignore", "utf8");
ok(".gitignore 不再放行 视频/ 里的 mp4", !/^!视频\//m.test(ignore));

console.log(fail ? `\n${fail} 项没过，${pass} 项通过` : `全部 ${pass} 项通过`);
process.exit(fail ? 1 : 0);
