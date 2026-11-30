/* 把一条 AI 短视频页面渲染成 mp4。mp4 不入库，渲染完用 node 发布视频.js {u} 传到
   GitHub Releases，页面上的「下载 mp4」按钮指向那边。

   准备（只做一次）：
       npm i -g playwright-core
       winget install Gyan.FFmpeg          # Playwright 自带的 ffmpeg 没有 H.264，不能用
   机器上要有 Chrome 或 Edge。

   用法：
       node 渲染视频.js 7                  # 渲染 Unit 7 两个版本：
                                           #   视频/英语4A-Unit7.mp4         带中文字幕
                                           #   视频/英语4A-Unit7-无字幕.mp4  纯英文，当听力材料
       node 渲染视频.js 7 --cn             # 只渲染带字幕那份
       node 渲染视频.js 7 --nocn           # 只渲染无字幕那份
       node 渲染视频.js 7 --keep           # 保留中间文件（帧 + 音轨），排查用

   做法：
     1. 起一个本地静态服务，用无头 Chrome 打开 英语4A-Unit{u}短视频.html?render=1
        （渲染模式只留舞台、铺满窗口；窗口内 800×500 乘 1.6 倍像素比，录出来 1280×800）
     2. 用 CDP 的 Page.startScreencast 拿帧：每帧带一个 epoch 时间戳
     3. 页面播放时在 window.__render.beats 里记下每一拍配音真正响起的 epoch 时刻
     4. 帧按 25fps 重采样（同一时刻没新帧就重复上一帧）；配音、音效按时刻 adelay 混成一条，
        背景音乐循环铺底，配音响时侧链压低
     5. ffmpeg 合成：H.264 + AAC，yuv420p，手机都能直接放

   帧和配音用的是同一个时钟（epoch 毫秒），所以不需要猜偏移，口型和字幕对得上。
   改了台词或配音之后重跑一次就行，两三分钟出片。 */
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const { execSync, spawnSync } = require("child_process");

const HERE = __dirname;
const FPS = 25;
/* 页面是按手机 / iPad 宽度排的，直接开 1280 宽内容会缩在中间一小块。
   所以让页面以 800×500 排版、设备像素比 1.6，录出来是 1280×800，版面跟 iPad 上一样满。
   注意：CDP 录屏抓的是真实窗口的内尺寸，不是 Playwright 模拟的视口，所以这里不用
   viewport 模拟，而是把窗口开成 822×598（无头 Chrome 的外框占 22×98），内尺寸正好 800×500。 */
const VW = 800, VH = 500, DPR = 1.6;
const W = VW * DPR, H = VH * DPR;     // 1280×800，舞台是 16:10
const CHROME_W = 22, CHROME_H = 98;   // 无头 Chrome 窗口外框
const LEAD = 0.6;                     // 片头前留一点静止
const TAIL = 1.8;                     // 最后一拍说完后多停一会再黑

const unit = (process.argv[2] || "").replace(/\D/g, "");
const keep = process.argv.includes("--keep");
if (!unit) { console.error("用法：node 渲染视频.js <unit号>   例如 node 渲染视频.js 7"); process.exit(2); }

const PAGE = `英语4A-Unit${unit}短视频.html`;
const OUT_DIR = path.join(HERE, "视频");
if (!fs.existsSync(path.join(HERE, PAGE))) { console.error("找不到 " + PAGE); process.exit(2); }

/* 要渲染哪几个版本：默认两个都渲 */
const VARIANTS = [
  { cn: true,  out: `英语4A-Unit${unit}.mp4`,        query: "?render=1" },
  { cn: false, out: `英语4A-Unit${unit}-无字幕.mp4`, query: "?render=1&cn=0" }
].filter(v => process.argv.includes("--cn") ? v.cn : process.argv.includes("--nocn") ? !v.cn : true);

/* ---------- 找工具 ---------- */
function requireGlobal(name) {
  try { return require(name); } catch (e) { /* 本地没有，去全局找 */ }
  const root = execSync("npm root -g", { encoding: "utf8" }).trim();
  try { return require(path.join(root, name)); }
  catch (e) { console.error(`缺 ${name}：先跑  npm i -g ${name}`); process.exit(2); }
}
function findFfmpeg() {
  const cands = [];
  const wg = path.join(os.homedir(), "AppData/Local/Microsoft/WinGet/Packages");
  if (fs.existsSync(wg)) {
    for (const d of fs.readdirSync(wg)) if (/^Gyan\.FFmpeg/.test(d)) {
      for (const v of fs.readdirSync(path.join(wg, d))) cands.push(path.join(wg, d, v, "bin", "ffmpeg.exe"));
    }
  }
  cands.push("ffmpeg");
  for (const c of cands) {
    const r = spawnSync(c, ["-hide_banner", "-encoders"], { encoding: "utf8" });
    if (r.status === 0 && /libx264/.test(r.stdout)) return c;
  }
  console.error("找不到带 libx264 的 ffmpeg：winget install Gyan.FFmpeg");
  process.exit(2);
}
function findBrowser() {
  const c = [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe"
  ].find(fs.existsSync);
  if (!c) { console.error("找不到 Chrome 或 Edge"); process.exit(2); }
  return c;
}

const { chromium } = requireGlobal("playwright-core");
const FFMPEG = findFfmpeg();
const BROWSER = findBrowser();

/* ---------- 静态服务：页面要从 http 打开，file:// 下 Audio 和脚本会被拦 ---------- */
const MIME = { ".html": "text/html;charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".mp3": "audio/mpeg", ".svg": "image/svg+xml", ".png": "image/png", ".txt": "text/plain" };
function serve() {
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const p = path.join(HERE, decodeURIComponent(req.url.split("?")[0]));
      fs.readFile(p, (e, d) => {
        if (e) { res.writeHead(404); return res.end(); }
        res.writeHead(200, { "content-type": MIME[path.extname(p)] || "application/octet-stream" });
        res.end(d);
      });
    }).listen(0, "127.0.0.1", () => resolve(srv));
  });
}

async function render(variant) {
  const OUT = path.join(OUT_DIR, variant.out);
  const t0 = Date.now();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `u${unit}render-`));
  const frameDir = path.join(tmp, "frames"); fs.mkdirSync(frameDir);
  const srv = await serve();
  const base = `http://127.0.0.1:${srv.address().port}/`;

  const browser = await chromium.launch({
    executablePath: BROWSER, headless: true,
    args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio",
      `--force-device-scale-factor=${DPR}`, `--window-size=${VW + CHROME_W},${VH + CHROME_H}`]
  });
  const page = await browser.newPage({ viewport: null });
  const inner = await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio]);
  if (inner[0] !== VW || inner[1] !== VH) console.log(`[!] 窗口内尺寸是 ${inner[0]}×${inner[1]}，不是 ${VW}×${VH}，录出来的尺寸会不对`);
  const errs = [];
  page.on("pageerror", e => errs.push(e.message));
  page.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
  page.on("response", r => { if (r.status() >= 400) errs.push(r.status() + " " + decodeURIComponent(r.url())); });

  await page.goto(base + encodeURIComponent(PAGE) + variant.query);
  await page.waitForFunction(() => window.__render);
  await page.waitForTimeout(400);   // 字体、emoji 到位

  /* 共用样式没加载上的话，录出来是一页白底黑字、人物是黑影（Unit 6 第一次就这么废了一片）。
     渲染模式下 视频播放器.css 会把顶栏藏掉，拿这个当样式到位的信号，不到位就别往下走。 */
  const styled = await page.evaluate(() => {
    const bar = document.querySelector(".topbar"), st = document.getElementById("stage");
    return !!bar && getComputedStyle(bar).display === "none" && !!st && getComputedStyle(st).position === "fixed";
  });
  if (!styled) {
    console.error("样式没生效：视频播放器.css 没加载上，渲染出来会是白底文字。页面报错：" + (errs.join(" | ") || "无"));
    await browser.close(); srv.close(); process.exit(1);
  }

  /* 录帧：CDP 推一帧我们就存一帧，记下它的时间戳 */
  const cdp = await page.context().newCDPSession(page);
  const frames = [];           // { ts(秒 epoch), file }
  let n = 0;
  cdp.on("Page.screencastFrame", async ev => {
    const file = path.join(frameDir, String(n++).padStart(6, "0") + ".jpg");
    fs.writeFileSync(file, Buffer.from(ev.data, "base64"));
    frames.push({ ts: ev.metadata.timestamp, file });
    try { await cdp.send("Page.screencastFrameAck", { sessionId: ev.sessionId }); } catch (e) { /* 收尾时会话已关 */ }
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
  await page.waitForTimeout(LEAD * 1000);

  const startAt = await page.evaluate(() => { window.__render.start(); return performance.timeOrigin + performance.now(); });
  process.stdout.write((variant.cn ? "带字幕版" : "无字幕版") + " 播放中 ");
  let lastN = -1;
  while (true) {
    await page.waitForTimeout(1000);
    const st = await page.evaluate(() => ({ done: window.__render.done, n: window.__render.beats.length }));
    if (st.n !== lastN) { process.stdout.write("."); lastN = st.n; }
    if (st.done) break;
    if (Date.now() - t0 > 10 * 60 * 1000) { console.error("\n十分钟还没放完，放弃"); process.exit(1); }
  }
  await page.waitForTimeout(TAIL * 1000);
  const r = await page.evaluate(() => window.__render);
  await cdp.send("Page.stopScreencast");
  await browser.close(); srv.close();
  console.log(`\n收到 ${frames.length} 帧，${r.beats.length} 拍，页面报错 ${errs.length} 条`);
  if (errs.length) errs.forEach(e => console.log("  ! " + e));
  if (frames.length < 50) { console.error("帧太少，录屏没跑起来"); process.exit(1); }
  /* 哪句台词没生成 mp3，页面会悄悄退回系统 TTS，无头浏览器里就是没声——录到的配音数会比脚本少 */
  if (r.expect && r.beats.length !== r.expect) {
    console.error(`脚本里有 ${r.expect} 句台词，只录到 ${r.beats.length} 句配音。多半是改了台词没重新生成 mp3：python 生成视频音频.py ${unit}`);
    process.exit(1);
  }

  /* ---------- 时间轴：以 LEAD 之前那一刻为 0 ---------- */
  const origin = startAt / 1000 - LEAD;                 // 秒 epoch
  const endAt = r.done / 1000 + TAIL - origin;          // 总时长（秒）
  frames.sort((a, b) => a.ts - b.ts);

  /* 25fps 重采样：每个输出时刻用「最近一张不晚于它的帧」 */
  const total = Math.round(endAt * FPS);
  const lines = [];
  let k = 0;
  for (let f = 0; f < total; f++) {
    const t = origin + f / FPS;
    while (k + 1 < frames.length && frames[k + 1].ts <= t) k++;
    lines.push(`file '${frames[k].file.replace(/\\/g, "/")}'`, `duration ${1 / FPS}`);
  }
  lines.push(`file '${frames[k].file.replace(/\\/g, "/")}'`);   // concat demuxer 要求最后再列一次
  const listFile = path.join(tmp, "frames.txt");
  fs.writeFileSync(listFile, lines.join("\n"));

  /* ---------- 音轨 ----------
     配音：每段按真正响起的时刻 adelay，混成 [voice]
     音效：同上，混成 [fx]
     音乐：从页面里 bgm 响起的时刻开始循环到片尾，配音响的时候用 sidechaincompress 自动压低，
           最后两秒淡出。页面里是改 volume 做的闪避，录不进来，所以这里重做一遍。 */
  const rel = b => Math.max(0, Math.round((b.at / 1000 - origin) * 1000));
  const spoken = r.beats.filter(b => b.audio);
  const sfxs = (r.sounds || []).filter(s => s.kind === "sfx");
  const bgmEv = (r.sounds || []).find(s => s.kind === "bgm");
  const inputs = [], chain = [];
  let nIn = 1;
  const addIn = file => { inputs.push("-i", path.join(HERE, decodeURIComponent(file))); return nIn++; };

  const vLabels = spoken.map((b, i) => { const k = addIn(b.audio); chain.push(`[${k}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${rel(b)}|${rel(b)}[v${i}]`); return `[v${i}]`; });
  chain.push(`${vLabels.join("")}amix=inputs=${vLabels.length}:normalize=0:dropout_transition=0,apad[voice]`);

  const fxLabels = sfxs.map((s, i) => { const k = addIn(s.file); chain.push(`[${k}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${(s.gain || .5).toFixed(2)},adelay=${rel(s)}|${rel(s)}[f${i}]`); return `[f${i}]`; });
  let mixIns = "[voice]";
  if (fxLabels.length) { chain.push(`${fxLabels.join("")}amix=inputs=${fxLabels.length}:normalize=0:dropout_transition=0,apad[fx]`); mixIns += "[fx]"; }

  if (bgmEv) {
    const k = addIn(bgmEv.file);
    const start = rel(bgmEv) / 1000, len = Math.max(0, endAt - start);
    chain.push(`[${k}:a]aresample=48000,aformat=channel_layouts=stereo,aloop=loop=-1:size=2147483647,atrim=0:${len.toFixed(3)},volume=${(bgmEv.gain || .26).toFixed(2)},afade=t=out:st=${Math.max(0, len - 2.2).toFixed(3)}:d=2.2,adelay=${Math.round(start * 1000)}|${Math.round(start * 1000)}[bgraw]`);
    chain.push(`[voice]asplit[voiceA][voiceB]`);
    chain.push(`[bgraw][voiceB]sidechaincompress=threshold=0.015:ratio=10:attack=40:release=500:makeup=1[bg]`);
    mixIns = mixIns.replace("[voice]", "[voiceA]") + "[bg]";
  }
  const nIns = (mixIns.match(/\[/g) || []).length;
  chain.push(`${mixIns}amix=inputs=${nIns}:normalize=0:dropout_transition=0,alimiter=limit=0.95[aout]`);
  const filter = chain.join(";");
  console.log(`音轨：${spoken.length} 句配音，${sfxs.length} 个音效${bgmEv ? "，背景音乐从 " + (rel(bgmEv) / 1000).toFixed(1) + "s 起" : ""}`);

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const args = [
    "-y", "-hide_banner", "-loglevel", "error", "-stats",
    "-f", "concat", "-safe", "0", "-r", String(FPS), "-i", listFile,
    ...inputs,
    "-filter_complex", filter,
    "-map", "0:v", "-map", "[aout]",
    "-c:v", "libx264", "-preset", "medium", "-crf", "22", "-pix_fmt", "yuv420p", "-r", String(FPS),
    "-c:a", "aac", "-b:a", "128k",
    "-t", endAt.toFixed(3),
    "-movflags", "+faststart",
    OUT
  ];
  console.log("ffmpeg 合成中…");
  const ff = spawnSync(FFMPEG, args, { stdio: "inherit" });
  if (ff.status !== 0) { console.error("ffmpeg 失败"); process.exit(1); }

  const mb = (fs.statSync(OUT).size / 1048576).toFixed(1);
  console.log(`[OK] ${path.relative(HERE, OUT)}  ${mb} MB  ${endAt.toFixed(0)} 秒  用时 ${((Date.now() - t0) / 1000).toFixed(0)} 秒`);
  if (!keep) fs.rmSync(tmp, { recursive: true, force: true });
  else console.log("中间文件在 " + tmp);
}

(async () => {
  for (const v of VARIANTS) await render(v);
})().catch(e => { console.error(e); process.exit(1); });
