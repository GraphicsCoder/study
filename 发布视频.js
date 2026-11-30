/* 把渲染好的 mp4 传到 GitHub Releases，页面上的「下载 mp4」按钮从那儿下载。

   为什么不直接进仓库：一条视频十几 MB，每个单元两条，重渲一次历史里就多一份，
   仓库只会越来越胖。Releases 单文件 2 GB、不限流量、走 CDN，覆盖上传同名资源
   不占仓库历史，正合适。

   用法（渲染完跑一次）：
       node 发布视频.js 6            # 传 Unit 6 的两条（带字幕 / 无字幕）
       node 发布视频.js 6 7          # 几个单元一起传
       node 发布视频.js --all        # 视频/ 目录里有的全传

   准备（只做一次）：gh auth login -h github.com，登 GraphicsCoder 那个号。

   所有单元的 mp4 都挂在同一个固定 tag 的 release 下（TAG），资源名只能是 ASCII，
   所以本地的 视频/英语4A-Unit6.mp4 传上去叫 en4a-u6.mp4，无字幕的叫 en4a-u6-nosub.mp4。
   视频播放器.js 里拼下载地址用的也是这套名字，两边必须一致（发布视频测试.js 盯着）。 */
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), { spawnSync } = require("child_process");

const REPO = "GraphicsCoder/study";
const TAG = "videos";
const DL_BASE = `https://github.com/${REPO}/releases/download/${TAG}/`;
const HERE = __dirname;
const DIR = path.join(HERE, "视频");

const 本地名 = (u, cn) => `英语4A-Unit${u}${cn ? "" : "-无字幕"}.mp4`;
const 资源名 = (u, cn) => `en4a-u${u}${cn ? "" : "-nosub"}.mp4`;
const 下载地址 = (u, cn) => DL_BASE + 资源名(u, cn);

function gh(args, opts) {
  const r = spawnSync("gh", args, Object.assign({ encoding: "utf8", env: Object.assign({}, process.env, { GH_HOST: "github.com" }) }, opts || {}));
  if (r.error) { console.error("跑不起 gh：" + r.error.message + "\n先装 GitHub CLI：winget install GitHub.cli"); process.exit(2); }
  return r;
}

function main() {
  const argv = process.argv.slice(2);
  let units;
  if (argv.includes("--all")) {
    units = fs.existsSync(DIR) ? [...new Set(fs.readdirSync(DIR).map(f => f.match(/^英语4A-Unit(\d+)(-无字幕)?\.mp4$/)).filter(Boolean).map(m => +m[1]))].sort((a, b) => a - b) : [];
  } else {
    units = argv.map(Number).filter(n => n > 0);
  }
  if (!units.length) { console.error("用法：node 发布视频.js <unit号…> | --all"); process.exit(2); }

  const files = [];
  for (const u of units) for (const cn of [true, false]) {
    const p = path.join(DIR, 本地名(u, cn));
    if (!fs.existsSync(p)) { console.error(`找不到 ${path.relative(HERE, p)}，先跑 node 渲染视频.js ${u}`); process.exit(2); }
    files.push({ u, cn, p });
  }

  const auth = gh(["auth", "status", "-h", "github.com"]);
  if (auth.status !== 0) { console.error("gh 没登录 github.com：\n    gh auth login -h github.com\n" + (auth.stderr || "").trim()); process.exit(2); }

  if (gh(["release", "view", TAG, "-R", REPO]).status !== 0) {
    console.log(`release ${TAG} 还没有，建一个`);
    const c = gh(["release", "create", TAG, "-R", REPO, "--title", "AI 短视频 mp4", "--notes",
      "各单元 AI 短视频渲染出来的 mp4，页面上的「下载 mp4」按钮指向这里。由 发布视频.js 维护，重渲后覆盖上传。"]);
    if (c.status !== 0) { console.error(c.stderr || c.stdout); process.exit(1); }
  }

  // gh 用文件名当资源名，中文会被 GitHub 换成点，所以先拷一份 ASCII 名字的再传
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "study-videos-"));
  const uploads = files.map(f => { const q = path.join(tmp, 资源名(f.u, f.cn)); fs.copyFileSync(f.p, q); return q; });
  console.log("上传 " + uploads.map(p => path.basename(p)).join("  ") + " …");
  const up = gh(["release", "upload", TAG, ...uploads, "-R", REPO, "--clobber"], { stdio: "inherit" });
  fs.rmSync(tmp, { recursive: true, force: true });
  if (up.status !== 0) { console.error("上传失败"); process.exit(1); }

  for (const f of files) console.log(`[OK] ${下载地址(f.u, f.cn)}`);
  console.log("\n页面上的下载按钮现在就指向这些地址，不用改代码也不用重新发布。");
}

if (require.main === module) main();
module.exports = { REPO, TAG, DL_BASE, 本地名, 资源名, 下载地址 };
