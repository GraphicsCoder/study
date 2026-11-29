/* Unit 7「Healthy food」短视频的分镜脚本
 *
 * 一条就是一个「镜头拍」(beat)：谁说、说什么、屏幕上做什么动作。
 * 播放器按顺序一条条放，放完这条的配音再放下一条，所以不用掐时间。
 *
 *   s     属于哪个场景（换场景时播放器做转场）
 *   v     配音角色：robo 机器人 / lisa 女孩 Lisa / word 单词朗读（全英文，没有中文旁白）
 *   t     说的话（就是送去生成配音的原文）
 *   cn    中文字幕（没有就不显示）
 *   hl    这一拍要点亮的目标词（必须是预习单 Unit 7 里的原词）
 *   act   场景动作，播放器照着做：menu:milk、bar:energy、cal:7、quiz:🍌 ……
 *   wait  不说话、纯等待多少毫秒（抢答环节先亮图再揭晓）
 *
 * 故事：机器人 Robo 早上给 Lisa 打视频电话，用「AI 菜单」帮她把无聊的早餐
 * 换成健康早餐——顺带把 21 个词全说一遍。结尾大字打出口号：AI 学习的时代来了（屏幕上打中文，配音只有英文）。
 *
 * 生成U7视频音频.py 会把这里每一条 t 生成 mp3；浏览器里挂到 window.U7脚本。
 */
(function (root) {
  "use strict";

  /* 配音角色 → edge-tts 声音。英音，跟熏听一致（牛津教材）。
     机器人把音调抬高一点，孩子一听就知道是 Robo 在说。
     全片只有英文配音：中文旁白一出来耳朵就切回中文，再听英文要重新进状态；
     旁白要交代的事画面都在演，中文只留在字幕里。 */
  var VOICES = {
    robo: { voice: "en-GB-RyanNeural",      rate: "-8%",  pitch: "+18Hz" },
    lisa: { voice: "en-GB-SoniaNeural",     rate: "-10%", pitch: "+6Hz"  },
    word: { voice: "en-GB-SoniaNeural",     rate: "-18%", pitch: "+0Hz"  }
  };

  var BEATS = [
    /* ---------- 片头 ---------- */
    { s: "title", v: "robo", t: "Hi! I'm Robo. Let's learn Unit seven together!", cn: "嗨！我是 Robo。我们一起学第七单元！" },
    { s: "title", v: "robo", t: "Unit seven. Healthy food! Let's go!", cn: "第七单元，健康食物！出发！", hl: ["healthy"] },

    /* ---------- 场景一：视频通话 ---------- */
    { s: "call", v: "robo", t: "It's seven o'clock. Ring, ring!", cn: "早上七点。叮铃铃！", act: "ring" },
    { s: "call", v: "robo", t: "Good morning, Lisa! Let's make a video call about breakfast!",
      cn: "早上好，Lisa！我们来视频聊聊早餐吧！", act: "say:robo", hl: ["make a video call", "breakfast"] },
    { s: "call", v: "lisa", t: "Breakfast? I eat bread every day. It's so boring!",
      cn: "早餐？我每天都吃面包，好无聊啊！", act: "say:lisa", hl: ["eat", "every day"] },
    { s: "call", v: "robo", t: "Don't cry! I have an AI menu. It's easy!",
      cn: "别喊啦！我有一份 AI 菜单，很简单的！", act: "say:robo", hl: ["cry", "menu", "easy"] },

    /* ---------- 场景二：AI 菜单 ---------- */
    { s: "menu", v: "robo", t: "Look at my AI menu!", cn: "看我的 AI 菜单！", act: "menu:open", hl: ["menu"] },
    { s: "menu", v: "word", t: "milk",       cn: "牛奶",  act: "menu:milk",      hl: ["milk"] },
    { s: "menu", v: "word", t: "soya milk",  cn: "豆浆",  act: "menu:soya milk", hl: ["soya milk"] },
    { s: "menu", v: "word", t: "juice",      cn: "果汁",  act: "menu:juice",     hl: ["juice"] },
    { s: "menu", v: "word", t: "banana",     cn: "香蕉",  act: "menu:banana",    hl: ["banana"] },
    { s: "menu", v: "word", t: "vegetable",  cn: "蔬菜",  act: "menu:vegetable", hl: ["vegetable"] },
    { s: "menu", v: "lisa", t: "Wow! Milk, soya milk, juice, a banana and vegetables. What's your favourite?",
      cn: "哇！牛奶、豆浆、果汁、香蕉还有蔬菜。你最喜欢哪个？", act: "say:lisa", hl: ["favourite"] },
    { s: "menu", v: "robo", t: "My favourite is... electricity! Beep boop!",
      cn: "我最喜欢的是……电！哔卟！", act: "say:robo", hl: ["favourite"] },

    /* ---------- 场景三：能量扫描 ---------- */
    { s: "power", v: "robo", t: "Why? Let me scan!", cn: "为什么？让我扫一扫！", act: "scan" },
    { s: "power", v: "robo", t: "Scanning... Banana gives you energy!",
      cn: "扫描中……香蕉给你能量！", act: "bar:energy", hl: ["energy", "banana"] },
    { s: "power", v: "robo", t: "Milk and soya milk give you protein!",
      cn: "牛奶和豆浆给你蛋白质！", act: "bar:protein", hl: ["protein", "milk", "soya milk"] },
    { s: "power", v: "robo", t: "Vegetables and juice give you vitamins!",
      cn: "蔬菜和果汁给你维生素！", act: "bar:vitamin", hl: ["vitamin", "vegetable", "juice"] },
    { s: "power", v: "lisa", t: "Energy, protein, vitamins. So that's healthy food!",
      cn: "能量、蛋白质、维生素。原来这就是健康食物！", act: "bar:all", hl: ["healthy", "energy", "protein", "vitamin"] },

    /* ---------- 场景四：多久一次 ---------- */
    { s: "week", v: "lisa", t: "How often do you eat vegetables?",
      cn: "你多久吃一次蔬菜？", act: "cal:ask", hl: ["how often", "eat", "vegetable"] },
    { s: "week", v: "robo", t: "Every day! Seven days a week!",
      cn: "每天！一周七天！", act: "cal:7", hl: ["every day", "week"] },
    { s: "week", v: "lisa", t: "How often do you drink juice?",
      cn: "你多久喝一次果汁？", act: "cal:ask", hl: ["how often", "juice"] },
    { s: "week", v: "robo", t: "Two or three times a week.",
      cn: "一周两到三次。", act: "cal:3", hl: ["two or three times a week"] },
    { s: "week", v: "robo", t: "Tomorrow, let's eat a healthy breakfast together!",
      cn: "明天，我们一起吃健康早餐吧！", act: "cal:tomorrow", hl: ["tomorrow", "healthy", "breakfast"] },

    /* ---------- 场景五：AI 抢答 ---------- */
    { s: "quiz", v: "robo", t: "Quiz time! Look and say!", cn: "抢答时间！看图，大声说！", act: "quiz:start" },
    { s: "quiz", wait: 1600, act: "quiz:🍌" },
    { s: "quiz", v: "word", t: "banana",     cn: "香蕉",   act: "quiz:reveal", hl: ["banana"] },
    { s: "quiz", wait: 1600, act: "quiz:🥛" },
    { s: "quiz", v: "word", t: "milk",       cn: "牛奶",   act: "quiz:reveal", hl: ["milk"] },
    { s: "quiz", wait: 1600, act: "quiz:🧃" },
    { s: "quiz", v: "word", t: "juice",      cn: "果汁",   act: "quiz:reveal", hl: ["juice"] },
    { s: "quiz", wait: 1600, act: "quiz:🥦" },
    { s: "quiz", v: "word", t: "vegetable",  cn: "蔬菜",   act: "quiz:reveal", hl: ["vegetable"] },
    { s: "quiz", wait: 1600, act: "quiz:📋" },
    { s: "quiz", v: "word", t: "menu",       cn: "菜单",   act: "quiz:reveal", hl: ["menu"] },
    { s: "quiz", wait: 1600, act: "quiz:📱" },
    { s: "quiz", v: "word", t: "make a video call", cn: "进行视频通话", act: "quiz:reveal", hl: ["make a video call"] },
    { s: "quiz", v: "robo", t: "Six out of six! You are faster than AI!",
      cn: "六题全对！你比 AI 还快！", act: "quiz:done" },

    /* ---------- 片尾 ---------- */
    { s: "end", v: "robo", t: "Twenty-one words. All in your head!", cn: "二十一个词，全部装进脑袋！", act: "rain" },
    { s: "end", v: "lisa", t: "Healthy food, healthy me! Eat well every day!",
      cn: "健康食物，健康的我！每天好好吃！", act: "chant", hl: ["healthy", "eat", "every day"] },
    { s: "end", v: "robo", t: "Are you ready? Let's go!", cn: "AI 学习的时代来了。你，准备好了吗？", act: "final" }
  ];

  /* 场景顺序和中文名，播放器底下的进度分段用 */
  var SCENES = [
    { id: "title", name: "片头" },
    { id: "call",  name: "视频通话" },
    { id: "menu",  name: "AI 菜单" },
    { id: "power", name: "能量扫描" },
    { id: "week",  name: "多久一次" },
    { id: "quiz",  name: "AI 抢答" },
    { id: "end",   name: "片尾" }
  ];

  /* 配音文件的键：角色 + 原文。生成脚本和播放器用同一个函数，才对得上。 */
  function audioKey(b) { return b.v + "|" + b.t; }

  var api = { VOICES: VOICES, BEATS: BEATS, SCENES: SCENES, audioKey: audioKey };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.U7脚本 = api;
})(typeof window !== "undefined" ? window : this);
