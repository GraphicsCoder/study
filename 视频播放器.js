/* AI 短视频共用播放器
 *
 * 每个单元的页面只管自己的「世界」：舞台里的布景、道具和它们怎么动。
 * 这里管所有单元一样的部分：
 *   - 按分镜脚本逐拍播放：配音放完再推下一拍，倒回 / 快进 / 调速
 *   - 字幕、单词卡、对话气泡、角色说话张嘴、表情
 *   - 封面 / 回顾（翻卡 + 进度墙）/ 片尾 三个全屏层
 *   - 背景音乐（配音一响就压低）和音效
 *   - 单词墙、下载按钮跟着字幕开关走
 *   - 渲染模式（?render=1）：给 渲染视频.js 记每句配音、每个音效真正响起的时刻
 *
 * 用法（页面底部）：
 *   视频播放器.init({
 *     unit: 6,
 *     script: window.U6脚本, audio: window.U6音频,
 *     bgm: "音频/sfx/bgm-autumn.mp3",
 *     emoji: { autumn: "🍂", ... },          // 单词卡 / 回顾卡 / 单词墙上的图
 *     title: "英语4A Unit 6 Autumn",         // 下载文件名
 *     world: { reset(), enter(sceneId), act(kind, arg, beat) }   // 本单元自己的动作
 *   });
 *
 * 动作串（beat.act）用分号隔开，这里先认通用的：
 *   bgm:start  sfx:名字  sky:名字  say:角色  mood:表情  card:词  confetti  recap:…  final  cam:…（交给世界）
 * 认不出的交给 world.act。世界里需要用到的工具都在 init 返回的 api 上：
 *   api.quiet  跳着看时静默重放前面动作，别出声、别打点、别等
 *   api.sfx(name)  api.later(fn, ms)  api.confetti()  api.mark(text, hl)  api.$(id)  api.stage
 */
(function (root) {
  "use strict";

  /* ================= 角色 SVG =================
     所有人形角色共用一副骨架：腿、躯干、手臂、头。换发色、衣服色、发型就是另一个人。
     零件都带 class，CSS 里按 class 做眨眼 / 张嘴 / 摆臂 / 表情。 */
  function personSvg(o) {
    o = o || {};
    var hair = o.hair || "#f5b82e", shirt = o.shirt || "#e0567c", boy = !!o.boy, hat = o.hat;
    var head = boy
      ? '<circle cx="60" cy="52" r="29" class="skin"/>' +
        '<path d="M31 50 Q33 22 60 20 Q87 22 89 50 Q80 34 60 34 Q40 34 31 50 Z" class="hair" fill="' + hair + '"/>'
      : '<ellipse cx="60" cy="48" rx="34" ry="32" class="hair" fill="' + hair + '"/>' +
        '<circle cx="60" cy="52" r="29" class="skin"/>' +
        '<path d="M31 48 Q40 20 60 20 Q82 20 89 48 Q78 38 60 40 Q44 42 31 48 Z" class="hair" fill="' + hair + '"/>' +
        '<circle cx="28" cy="64" r="8" class="hair" fill="' + hair + '"/><circle cx="92" cy="64" r="8" class="hair" fill="' + hair + '"/>';
    var body = boy
      ? '<rect x="36" y="98" width="48" height="40" rx="6" fill="' + shirt + '"/><rect x="38" y="134" width="44" height="24" rx="4" fill="#3b4a6b"/>'
      : '<path d="M38 98 L82 98 L94 158 L26 158 Z" class="shirt" fill="' + shirt + '"/>';
    var hatSvg = hat ? '<path d="M22 36 L98 36 L92 28 L28 28 Z" fill="' + hat + '"/><path d="M34 30 Q60 4 86 30 Z" fill="' + hat + '"/>' : "";
    return '<svg viewBox="0 0 120 200">' +
      '<g class="leg l"><rect x="44" y="150" width="12" height="40" rx="6" class="skin"/><ellipse cx="50" cy="192" rx="10" ry="5" fill="' + (o.shoe || "#e11d48") + '"/></g>' +
      '<g class="leg r"><rect x="64" y="150" width="12" height="40" rx="6" class="skin"/><ellipse cx="70" cy="192" rx="10" ry="5" fill="' + (o.shoe || "#e11d48") + '"/></g>' +
      '<g class="torso">' + body +
        '<rect x="52" y="84" width="16" height="16" class="skin"/>' +
        '<g class="arm l"><rect x="32" y="98" width="11" height="42" rx="5.5" class="skin"/></g>' +
        '<g class="arm r"><rect x="77" y="98" width="11" height="42" rx="5.5" class="skin"/><text class="held" x="70" y="150" font-size="22">🍁</text></g>' +
        head + hatSvg +
        '<circle cx="44" cy="58" r="4.5" fill="#f9a8d4" opacity=".7"/><circle cx="76" cy="58" r="4.5" fill="#f9a8d4" opacity=".7"/>' +
        '<g class="eyes"><circle class="eye l" cx="49" cy="50" r="4" fill="#2b2b2b"/><circle class="eye r" cx="71" cy="50" r="4" fill="#2b2b2b"/>' +
          '<rect class="lid" x="43" y="42" width="12" height="7" fill="#ffd9b3"/><rect class="lid" x="65" y="42" width="12" height="7" fill="#ffd9b3"/>' +
          '<text class="star" x="42" y="56" font-size="16">★</text><text class="star" x="64" y="56" font-size="16">★</text></g>' +
        '<g class="mouth">' +
          '<path class="m-smile" d="M52 66 Q60 73 68 66" stroke="#b4443f" stroke-width="2.5" fill="none" stroke-linecap="round"/>' +
          '<path class="m-frown" d="M52 70 Q60 63 68 70" stroke="#b4443f" stroke-width="2.5" fill="none" stroke-linecap="round"/>' +
          '<path class="m-o" d="M60 62 a5 6 0 1 0 0.1 0" fill="#b4443f"/>' +
          '<path class="m-big" d="M49 64 Q60 80 71 64 Z" fill="#b4443f"/>' +
          '<path class="m-yuck" d="M50 67 Q60 63 70 67 L66 75 Q60 79 54 75 Z" fill="#e05a7a"/></g>' +
        '<text class="prop p-sweat" x="92" y="40" font-size="14">💧</text>' +
        '<text class="prop p-zzz" x="90" y="30" font-size="16" fill="#1e3a8a">z z z</text>' +
        '<text class="prop p-q" x="92" y="30" font-size="22" fill="#e11d48">?</text>' +
      '</g></svg>';
  }

  var ROBO_SVG = '<svg viewBox="0 0 120 140">' +
    '<ellipse class="jet" cx="60" cy="132" rx="16" ry="7" fill="#22d3ee" opacity=".8"/>' +
    '<line x1="60" y1="18" x2="60" y2="4" stroke="#94a3b8" stroke-width="3"/><circle class="ball" cx="60" cy="4" r="5" fill="#22d3ee"/>' +
    '<rect x="20" y="18" width="80" height="62" rx="18" fill="#e8ecf5" stroke="#cbd5e1" stroke-width="2"/>' +
    '<rect x="10" y="38" width="10" height="22" rx="4" fill="#f472b6"/><rect x="100" y="38" width="10" height="22" rx="4" fill="#f472b6"/>' +
    '<rect x="30" y="28" width="60" height="44" rx="12" fill="#1b2340"/>' +
    '<g class="eyes"><rect class="eye" x="40" y="38" width="12" height="16" rx="5" fill="#38bdf8"/><rect class="eye" x="68" y="38" width="12" height="16" rx="5" fill="#38bdf8"/></g>' +
    '<g class="led" fill="#a3e635"><rect x="44" y="58" width="5" height="9" rx="2"/><rect x="51" y="58" width="5" height="9" rx="2"/><rect x="58" y="58" width="5" height="9" rx="2"/><rect x="65" y="58" width="5" height="9" rx="2"/><rect x="72" y="58" width="5" height="9" rx="2"/></g>' +
    '<rect x="34" y="84" width="52" height="40" rx="12" fill="#e8ecf5" stroke="#cbd5e1" stroke-width="2"/>' +
    '<circle cx="60" cy="104" r="8" fill="#f472b6"/><circle cx="60" cy="104" r="4" fill="#fff"/>' +
    '<rect x="20" y="88" width="12" height="28" rx="6" fill="#cbd5e1"/><rect x="88" y="88" width="12" height="28" rx="6" fill="#cbd5e1"/></svg>';

  /* ================= 共用 DOM ================= */
  var CHROME_HTML =
    '<div class="bubble" data-who="lisa" id="bubLisa"></div>' +
    '<div class="bubble" data-who="robo" id="bubRobo"></div>' +
    '<div class="bubble" data-who="boy" id="bubBoy"></div>' +
    '<div class="bubble" data-who="girl" id="bubGirl"></div>' +
    '<div class="wordcard" id="wordcard"><div class="e"></div><div class="w"></div><div class="c"></div></div>' +
    '<div class="shade"></div>' +
    '<div class="sub-en" id="subEn"></div><div class="sub-cn" id="subCn"></div>' +
    '<div class="segs" id="segs"></div>' +
    '<div class="wipe" id="wipe"></div><div class="confetti" id="confetti"></div>' +
    '<div class="layer show" id="cover"><div class="t1" id="coverT1"></div><div class="t2" id="coverT2"></div><div class="t3" id="coverT3"></div>' +
      '<div class="cast"><div id="castLisa" class="who"></div><div id="castRobo" class="who"></div></div><div class="slogan">AI 学习的时代来了</div></div>' +
    '<div class="layer" id="recap"><div class="big"><div class="card" id="rcard">' +
      '<div class="face front"><div class="e" id="rfe"></div><div class="w" id="rfw"></div><div class="c" id="rfc"></div></div>' +
      '<div class="face back"><div class="e" id="rbe"></div><div class="w" id="rbw"></div><div class="c" id="rbc"></div></div></div></div>' +
      '<div class="grid" id="rgrid"></div><div class="count">WORDS <b id="rcount">0</b> / <span id="rtotal"></span></div></div>' +
    '<div class="layer" id="final"><div class="robo who" id="finalRobo"></div><div class="big">AI 学习的时代来了</div><div class="q">你，准备好了吗？</div></div>' +
    '<div class="startcover" id="startcover"><div class="play">▶ 开始播放</div><div class="sub" id="startSub"></div></div>';

  function init(cfg) {
    var S = cfg.script, M = cfg.audio || {}, L = root.词库4A, W = cfg.world || {};
    var BEATS = S.BEATS, SCENES = S.SCENES;
    var AUDIO_BASE = "音频/u" + cfg.unit + "/", SFX_BASE = "音频/sfx/", BGM_FILE = cfg.bgm;
    var $ = function (id) { return document.getElementById(id); };
    var stage = $("stage");
    var EMOJI = cfg.emoji || {};

    /* 把共用的层插进舞台（世界的布景已经在舞台里了，这些盖在最上面） */
    var chrome = document.createElement("div"); chrome.innerHTML = CHROME_HTML;
    while (chrome.firstChild) stage.appendChild(chrome.firstChild);
    $("coverT1").textContent = cfg.cover.small; $("coverT2").textContent = cfg.cover.big; $("coverT3").innerHTML = cfg.cover.cn;
    $("startSub").textContent = cfg.cover.start || "全英文配音 · 有音乐";
    $("castLisa").innerHTML = personSvg(); $("castRobo").innerHTML = ROBO_SVG; $("finalRobo").innerHTML = ROBO_SVG;
    document.querySelectorAll("[data-person]").forEach(function (el) {
      var o = {}; el.dataset.person.split(",").forEach(function (kv) { var p = kv.split("="); if (p[0]) o[p[0].trim()] = p[1] === undefined ? true : p[1].trim(); });
      el.innerHTML = personSvg(o);
    });
    document.querySelectorAll("[data-robo]").forEach(function (el) { el.innerHTML = ROBO_SVG; });

    /* ---------- 渲染模式 ---------- */
    var RENDER = /[?&]render=1/.test(location.search);
    if (RENDER) {
      document.body.classList.add("render");
      if (/[?&]cn=0/.test(location.search)) { $("tgCn").checked = false; document.body.classList.add("nocn"); }
      root.__render = { beats: [], sounds: [], done: 0, expect: BEATS.filter(function (b) { return b.t; }).length, start: function () { restart(); } };
    }
    function now() { return performance.timeOrigin + performance.now(); }
    function stampVoice(i, file) { if (RENDER) root.__render.beats.push({ i: i, at: now(), audio: file }); }
    function stampSound(kind, file, gain) { if (RENDER) root.__render.sounds.push({ kind: kind, at: now(), file: file, gain: gain }); }

    /* ---------- 词表 / 单词墙 ---------- */
    var unit = L.UNITS.filter(function (u) { return u.u === cfg.unit; })[0];
    var CN = {}; unit.words.forEach(function (w) { CN[w[0]] = w[2]; });
    var chipEl = {}, lit = {};
    unit.words.forEach(function (w) {
      var d = document.createElement("span");
      d.className = "chip"; d.innerHTML = (EMOJI[w[0]] || "•") + " " + w[0] + "<small>" + w[2] + "</small>";
      d.addEventListener("click", function () { speak(w[0]); });
      $("chips").appendChild(d); chipEl[w[0]] = d;
    });
    $("allN").textContent = unit.words.length; $("rtotal").textContent = S.RECAP.length;
    function light(words) {
      Object.keys(chipEl).forEach(function (k) { chipEl[k].classList.remove("hot"); });
      (words || []).forEach(function (w) { if (chipEl[w]) { chipEl[w].classList.add("lit", "hot"); lit[w] = 1; } });
      $("litN").textContent = Object.keys(lit).length;
    }
    function relight() { Object.keys(chipEl).forEach(function (k) { chipEl[k].classList.remove("lit", "hot"); }); lit = {}; $("litN").textContent = 0; }
    function speak(text) {
      var f = M["word|" + text];
      if (f) { var a = new Audio(AUDIO_BASE + f); a.play().catch(function () {}); return; }
      if (!root.speechSynthesis) return;
      var u = new SpeechSynthesisUtterance(text); u.lang = "en-GB"; u.rate = .85;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    }

    /* ---------- 音乐 / 音效 ---------- */
    var SFX_GAIN = { ding:.55, pop:.5, whoosh:.4, sad:.6, whistle:.6, tada:.7, eat:.6, ring:.5, scan:.5, rise:.5, cheer:.5,
      rustle:.45, bird:.5, squeak:.5, bonk:.7, sparkle:.6 };
    var bgm = null, bgmWanted = false, bgmFade = null;
    var BGM_HI = .26, BGM_LO = .08;
    var quiet = false;
    function sfx(name) {
      if (quiet) return;
      var file = SFX_BASE + "sfx-" + name + ".mp3", g = SFX_GAIN[name] || .5;
      var a = new Audio(file); a.volume = g;
      a.addEventListener("playing", function () { stampSound("sfx", file, g); }, { once: true });
      a.play().catch(function () {});
    }
    function bgmStart() {
      bgmWanted = true;
      if (bgmFade) { clearInterval(bgmFade); bgmFade = null; }   // 片尾还在淡出就重播，别让淡出把新一遍的音乐掐掉
      if (!$("tgBgm").checked || !BGM_FILE) return;
      if (!bgm) { bgm = new Audio(BGM_FILE); bgm.loop = true; }
      bgm.volume = BGM_HI;
      if (bgm.paused) {
        bgm.addEventListener("playing", function () { stampSound("bgm", BGM_FILE, BGM_HI); }, { once: true });
        bgm.currentTime = 0; bgm.play().catch(function () {});
      }
    }
    function bgmStop() { bgmWanted = false; if (bgmFade) { clearInterval(bgmFade); bgmFade = null; } if (bgm) bgm.pause(); }
    function duck(on) { if (bgm && !bgm.paused) bgm.volume = on ? BGM_LO : BGM_HI; }
    $("tgBgm").addEventListener("change", function () {
      if ($("tgBgm").checked) { if (bgmWanted && playing) bgmStart(); } else if (bgm) bgm.pause();
    });

    /* ---------- 小部件 ---------- */
    SCENES.forEach(function () { $("segs").appendChild(document.createElement("i")); });
    function showSegs(id) {
      var k = SCENES.map(function (s) { return s.id; }).indexOf(id);
      Array.prototype.forEach.call($("segs").childNodes, function (i, n) { i.className = n < k ? "done" : n === k ? "now" : ""; });
    }
    S.RECAP.forEach(function (w) { var s = document.createElement("span"); s.textContent = w; s.dataset.w = w; $("rgrid").appendChild(s); });
    $("rgrid").style.gridTemplateColumns = "repeat(" + Math.min(7, Math.ceil(S.RECAP.length / 3)) + ",1fr)";

    function esc(s) { return s.replace(/[&<>]/g, function (c) { return { "&":"&amp;", "<":"&lt;", ">":"&gt;" }[c]; }); }
    function mark(text, hl) {
      var out = esc(text);
      (hl || []).slice().sort(function (a, b) { return b.length - a.length; }).forEach(function (w) {
        var re = new RegExp("(" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "s?)(?![^<]*>)", "i");
        out = out.replace(re, "<b>$1</b>");
      });
      return out;
    }
    function later(fn, ms) { if (quiet) fn(); else setTimeout(fn, ms); }

    function setMood(m, who) {
      var el = $(who || "lisa"); if (!el) return;
      el.className = el.className.replace(/\bmood-\w+/g, "").replace(/\s+/g, " ").trim();
      if (m) el.classList.add("mood-" + m);
    }
    function talk(who) { document.querySelectorAll(".who").forEach(function (el) { el.classList.toggle("talk", el.id === who); }); }
    function bubble(who, html) {
      document.querySelectorAll(".bubble").forEach(function (b) {
        var on = b.dataset.who === who; b.classList.toggle("show", on); if (on) b.innerHTML = html;
      });
    }
    function setSky(k) { stage.className = stage.className.replace(/\bsky-\w+/g, "").replace(/\s+/g, " ").trim() + " sky-" + k; }
    function wordCard(w) {
      var c = $("wordcard");
      c.querySelector(".e").textContent = EMOJI[w] || "✨";
      c.querySelector(".w").innerHTML = w.split("").map(function (ch, i) { return '<span style="animation-delay:' + (i * 40) + 'ms">' + (ch === " " ? "&nbsp;" : esc(ch)) + "</span>"; }).join("");
      c.querySelector(".c").textContent = CN[w] || "";
      c.classList.remove("show"); void c.offsetWidth; c.classList.add("show");
      sfx("ding");
    }
    function confetti() {
      if (quiet) return;
      var box = $("confetti"); box.innerHTML = "";
      var colors = ["#22d3ee","#f472b6","#a3e635","#fbbf24","#a78bfa","#fff"];
      for (var i = 0; i < 70; i++) {
        var s = document.createElement("i");
        s.style.left = Math.random() * 100 + "%"; s.style.background = colors[i % colors.length];
        s.style.animationDuration = (2.2 + Math.random() * 1.6) + "s"; s.style.animationDelay = (Math.random() * .8) + "s";
        box.appendChild(s);
      }
      setTimeout(function () { box.innerHTML = ""; }, 5000);
    }
    function wipe() { if (quiet) return; var w = $("wipe"); w.classList.remove("go"); void w.offsetWidth; w.classList.add("go"); sfx("whoosh"); }

    var recapN = 0, recapFlip = false;
    var api = { $: $, stage: stage, sfx: sfx, later: later, confetti: confetti, mark: mark, esc: esc, setMood: setMood, talk: talk, bubble: bubble,
      setSky: setSky, wordCard: wordCard, personSvg: personSvg, roboSvg: ROBO_SVG, EMOJI: EMOJI, CN: CN };
    Object.defineProperty(api, "quiet", { get: function () { return quiet; } });

    function act(b) {
      if (!b.act) return;
      b.act.split(";").forEach(function (one) {
        var p = one.indexOf(":"), kind = p < 0 ? one : one.slice(0, p), arg = p < 0 ? "" : one.slice(p + 1);
        switch (kind) {
          case "bgm": if (arg === "start" && !quiet) bgmStart(); return;
          case "sfx": sfx(arg); return;
          case "sky": setSky(arg); return;
          case "say": talk(arg); bubble(arg, mark(b.t || "", b.hl)); return;
          case "mood": var mp = arg.split(":"); setMood(mp[mp.length - 1], mp.length > 1 ? mp[0] : "lisa"); return;
          case "card": wordCard(arg); return;
          case "confetti": confetti(); return;
          case "recap":
            if (arg === "start") {
              $("recap").classList.add("show"); recapN = 0; recapFlip = false; $("rcount").textContent = 0;
              document.querySelectorAll("#rgrid span").forEach(function (s) { s.className = ""; });
              $("rcard").classList.remove("flip"); $("rfe").textContent = "🤖"; $("rfw").textContent = "Look back!"; $("rfc").textContent = "回顾";
            } else if (arg === "done") {
              document.querySelectorAll("#rgrid span").forEach(function (s) { s.className = "done"; }); confetti();
            } else {
              recapFlip = !recapFlip;
              var tgt = recapFlip ? ["rbe","rbw","rbc"] : ["rfe","rfw","rfc"];
              $(tgt[0]).textContent = EMOJI[arg] || "✨"; $(tgt[1]).textContent = arg; $(tgt[2]).textContent = CN[arg] || "";
              $("rcard").classList.toggle("flip", recapFlip);
              recapN++; $("rcount").textContent = recapN;
              document.querySelectorAll("#rgrid span").forEach(function (s) { s.classList.remove("on"); if (s.dataset.w === arg) s.classList.add("on", "done"); });
              sfx("whoosh");
            }
            return;
          case "final": $("recap").classList.remove("show"); $("final").classList.add("show"); confetti(); return;
        }
        if (W.act) W.act(kind, arg, b, api);
      });
    }

    function resetWorld() {
      setSky("day"); talk(""); bubble("");
      document.querySelectorAll(".who").forEach(function (el) { setMood("", el.id); });
      $("wordcard").classList.remove("show");
      $("cover").classList.add("show"); $("recap").classList.remove("show"); $("final").classList.remove("show"); $("confetti").innerHTML = "";
      if (W.reset) W.reset(api);
    }
    function enterScene(id) {
      $("cover").classList.toggle("show", id === "cover");
      $("wordcard").classList.remove("show"); bubble(""); talk("");
      if (id !== "recap") $("recap").classList.remove("show");
      if (W.enter) W.enter(id, api);
      wipe();
    }

    /* ---------- 播放器 ---------- */
    var idx = -1, playing = false, timer = null, cur = null, curScene = null, ended = false, lastRendered = -1;
    /* body 上挂 playing：检查更新.js 看到它就不会在放到一半时把页面刷掉 */
    function setPlaying(v) { playing = v; document.body.classList.toggle("playing", v); }
    var SPEAKER = { robo:"🤖", lisa:"👧", boy:"👦", girl:"👧", word:"🔊" };

    function stopCur() {
      if (timer) { clearTimeout(timer); timer = null; }
      if (cur) { cur.onended = null; cur.onerror = null; cur.pause(); cur = null; }
      if (root.speechSynthesis) speechSynthesis.cancel();
      talk(""); duck(false);
    }
    /* 顺着放：只做这一拍的动作。跳着看：从头静默重放到前一拍，再正常做这一拍。 */
    function render(i) {
      var b = BEATS[i];
      if (i !== lastRendered + 1) {
        quiet = true; resetWorld(); curScene = null;
        for (var k = 0; k < i; k++) {
          if (BEATS[k].s !== curScene) { enterScene(BEATS[k].s); curScene = BEATS[k].s; }
          act(BEATS[k]);
        }
        quiet = false;
      }
      if (b.s !== curScene) { enterScene(b.s); curScene = b.s; }
      showSegs(b.s);
      act(b);
      if (b.t) {
        $("subEn").innerHTML = '<span class="spk">' + (SPEAKER[b.v] || "") + "</span>" + mark(b.t, b.hl);
        $("subCn").textContent = b.cn || (b.v === "word" ? (CN[b.t] || "") : "");
      } else { $("subEn").innerHTML = ""; $("subCn").textContent = ""; }
      light(b.hl);
      lastRendered = i;
    }
    function playBeat(i) {
      stopCur();
      if (i >= BEATS.length) { finish(); return; }
      idx = i; ended = false; render(i);
      var b = BEATS[i];
      if (!playing) return;
      if (!b.t) { timer = setTimeout(function () { playBeat(i + 1); }, (b.wait || 1200) / rate()); return; }
      var f = M[S.audioKey(b)];
      if (f) {
        cur = new Audio(AUDIO_BASE + f); cur.playbackRate = rate();
        cur.onplaying = function () { stampVoice(i, AUDIO_BASE + f); duck(true); };
        cur.onended = function () { talk(""); duck(false); timer = setTimeout(function () { playBeat(i + 1); }, 350 / rate()); };
        cur.onerror = function () { fallback(b, i); };
        cur.play().catch(function () { fallback(b, i); });
      } else fallback(b, i);
    }
    function fallback(b, i) {
      cur = null;
      if (root.speechSynthesis) {
        var u = new SpeechSynthesisUtterance(b.t); u.lang = "en-GB"; u.rate = .9 * rate();
        u.onend = function () { talk(""); timer = setTimeout(function () { playBeat(i + 1); }, 350); }; u.onerror = u.onend;
        speechSynthesis.cancel(); speechSynthesis.speak(u);
      } else timer = setTimeout(function () { playBeat(i + 1); }, (900 + b.t.length * 70) / rate());
    }
    function rate() { return parseFloat($("rate").value) || 1; }
    function finish() {
      setPlaying(false); ended = true; idx = BEATS.length - 1; $("btnPlay").textContent = "↺ 再看一遍";
      if (bgm && !bgm.paused) { bgmFade = setInterval(function () { if (!bgm || bgm.volume <= .02) { clearInterval(bgmFade); bgmFade = null; bgm && bgm.pause(); return; } bgm.volume = Math.max(0, bgm.volume - .02); }, 120); }
      if (RENDER) root.__render.done = now();
    }
    /* 从头再来：片尾层、回顾层、布景都得收干净，不然第二遍配音在响、画面还停在片尾那张卡上 */
    function restart() {
      stopCur(); bgmStop();
      quiet = true; resetWorld(); quiet = false;
      idx = -1; lastRendered = -1; curScene = null; ended = false; relight(); setPlaying(true); $("btnPlay").textContent = "⏸ 暂停"; playBeat(0);
    }
    function togglePlay() {
      if (ended) { restart(); return; }
      if (playing) { setPlaying(false); stopCur(); if (bgm) bgm.pause(); $("btnPlay").textContent = "▶ 播放"; return; }
      setPlaying(true); $("btnPlay").textContent = "⏸ 暂停"; if (bgmWanted) bgmStart(); playBeat(idx < 0 ? 0 : idx);
    }
    function uncover() { $("startcover").classList.add("off"); }
    /* mp4 放在 GitHub Releases（见 发布视频.js），不在仓库里：地址固定，重渲后覆盖上传就行 */
    var DL_BASE = "https://github.com/GraphicsCoder/study/releases/download/videos/";
    function syncDownload() {
      var cn = $("tgCn").checked, base = DL_BASE + "en4a-u" + cfg.unit;
      $("dl").href = cn ? base + ".mp4" : base + "-nosub.mp4";
      $("dl").download = cfg.title + (cn ? "" : " 无字幕") + ".mp4";
      $("dl").textContent = cn ? "⬇ 下载 mp4" : "⬇ 下载 mp4（无字幕）";
    }
    syncDownload();

    $("startcover").addEventListener("click", function () { uncover(); restart(); });
    $("btnPlay").addEventListener("click", function () { uncover(); togglePlay(); });
    $("btnRestart").addEventListener("click", function () { uncover(); restart(); });
    $("btnNext").addEventListener("click", function () { uncover(); if (idx < BEATS.length - 1) { ended = false; playBeat(idx + 1); } });
    $("btnPrev").addEventListener("click", function () { uncover(); ended = false; playBeat(Math.max(0, idx - 1)); });
    $("rate").addEventListener("input", function () { $("rateV").textContent = rate().toFixed(1) + "×"; if (cur) cur.playbackRate = rate(); });
    $("tgCn").addEventListener("change", function () { document.body.classList.toggle("nocn", !$("tgCn").checked); syncDownload(); });
    document.addEventListener("keydown", function (e) {
      if (e.target.tagName === "INPUT") return;
      if (e.code === "Space") { e.preventDefault(); $("btnPlay").click(); }
      if (e.code === "ArrowRight") $("btnNext").click();
      if (e.code === "ArrowLeft") $("btnPrev").click();
    });

    quiet = true; resetWorld(); quiet = false; showSegs("cover");
    return api;
  }

  root.视频播放器 = { init: init, personSvg: personSvg, ROBO_SVG: ROBO_SVG };
})(window);
