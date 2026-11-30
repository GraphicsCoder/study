/* 渲染完一条视频，抽几帧出来肉眼核对画面对不对（有没有白页、人物黑影、字幕错位）。

   用法：
       node 抽帧核对.js 6                   # 从 视频/英语4A-Unit6.mp4 抽 10/40/75/110/150/175 秒各一帧
       node 抽帧核对.js 6 20 60 200         # 自己指定秒数
       node 抽帧核对.js 6 --nocn            # 抽无字幕那份

   图片写到 _tts/r{unit}-{秒}.jpg（_tts 不入库），用看图软件或编辑器打开就行。 */
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), { spawnSync } = require("child_process");

const HERE = __dirname;
const args = process.argv.slice(2);
const unit = (args.find(a => /^\d+$/.test(a)) || "");
const nocn = args.includes("--nocn");
const times = args.filter((a, i) => /^\d+$/.test(a) && i > args.indexOf(unit));
if (!unit) { console.error("用法：node 抽帧核对.js <unit号> [秒 秒 ...] [--nocn]"); process.exit(2); }
const secs = times.length ? times : ["10", "40", "75", "110", "150", "175"];

/* 找 ffmpeg：跟 渲染视频.js 一样，winget 装的每个版本都试一遍，最后试 PATH 上的 */
function findFfmpeg() {
  const cands = [];
  const wg = path.join(os.homedir(), "AppData/Local/Microsoft/WinGet/Packages");
  if (fs.existsSync(wg)) {
    for (const d of fs.readdirSync(wg)) if (/^Gyan\.FFmpeg/.test(d)) {
      for (const v of fs.readdirSync(path.join(wg, d))) cands.push(path.join(wg, d, v, "bin", "ffmpeg.exe"));
    }
  }
  cands.push("ffmpeg", "ffmpeg.exe");
  for (const c of cands) {
    const r = spawnSync(c, ["-version"], { encoding: "utf8" });
    if (r.status === 0) return c;
  }
  console.error("找不到 ffmpeg：winget install Gyan.FFmpeg\n试过：\n  " + cands.join("\n  "));
  process.exit(2);
}

const ff = findFfmpeg();
const mp4 = path.join(HERE, "视频", `英语4A-Unit${unit}${nocn ? "-无字幕" : ""}.mp4`);
if (!fs.existsSync(mp4)) { console.error("找不到 " + mp4 + "，先跑 node 渲染视频.js " + unit); process.exit(2); }
const outDir = path.join(HERE, "_tts"); fs.mkdirSync(outDir, { recursive: true });

let bad = 0;
for (const t of secs) {
  const out = path.join(outDir, `r${unit}${nocn ? "n" : ""}-${t}.jpg`);
  const r = spawnSync(ff, ["-y", "-loglevel", "error", "-ss", String(t), "-i", mp4, "-frames:v", "1", "-q:v", "3", out], { encoding: "utf8" });
  if (r.status === 0 && fs.existsSync(out)) console.log(`${t}s  ${path.relative(HERE, out)}  ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
  else { bad++; console.log(`${t}s  失败 ${(r.error ? r.error.message : r.stderr || "").trim()}`); }
}
process.exit(bad ? 1 : 0);
