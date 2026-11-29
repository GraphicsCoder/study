/* Unit 7「Healthy food」短视频的分镜脚本
 *
 * 一条就是一个「镜头拍」(beat)：谁说、说什么、屏幕上做什么动作。
 * 播放器按顺序一条条放，放完这条的配音再放下一条，所以不用掐时间。
 *
 *   s     属于哪个场景（换场景时播放器做转场）
 *   v     配音角色：robo 机器人 / mei 小美 / cn 中文旁白 / word 单词朗读
 *   t     说的话（就是送去生成配音的原文）
 *   cn    中文字幕（没有就不显示）
 *   hl    这一拍要点亮的目标词（必须是预习单 Unit 7 里的原词）
 *   act   场景动作，播放器照着做：menu:milk、bar:energy、cal:7、quiz:🍌 ……
 *   wait  不说话、纯等待多少毫秒（抢答环节先亮图再揭晓）
 *
 * 故事：机器人 Robo 早上给小美打视频电话，用「AI 菜单」帮她把无聊的早餐
 * 换成健康早餐——顺带把 21 个词全说一遍。结尾喊口号：AI 学习的时代来了。
 *
 * 生成U7视频音频.py 会把这里每一条 t 生成 mp3；浏览器里挂到 window.U7脚本。
 */
(function (root) {
  "use strict";

  /* 配音角色 → edge-tts 声音。英音，跟熏听一致（牛津教材）。
     机器人把音调抬高一点，孩子一听就知道是 Robo 在说。 */
  var VOICES = {
    robo: { voice: "en-GB-RyanNeural",      rate: "-8%",  pitch: "+18Hz" },
    mei:  { voice: "en-GB-SoniaNeural",     rate: "-10%", pitch: "+6Hz"  },
    cn:   { voice: "zh-CN-XiaoxiaoNeural",  rate: "-4%",  pitch: "+0Hz"  },
    word: { voice: "en-GB-SoniaNeural",     rate: "-18%", pitch: "+0Hz"  }
  };

  var BEATS = [
    /* ---------- 片头 ---------- */
    { s: "title", v: "cn",   t: "AI 学习的时代来了！今天，机器人 Robo 带你学第七单元：Healthy food，健康食物。" },
    { s: "title", v: "robo", t: "Unit seven. Healthy food! Let's go!", cn: "第七单元，健康食物！出发！", hl: ["healthy"] },

    /* ---------- 场景一：视频通话 ---------- */
    { s: "call", v: "cn",   t: "早上七点，Robo 给小美打了一个视频电话。", act: "ring", hl: ["make a video call"] },
    { s: "call", v: "robo", t: "Good morning, Mei! Let's make a video call about breakfast!",
      cn: "早上好，小美！我们来视频聊聊早餐吧！", act: "say:robo", hl: ["make a video call", "breakfast"] },
    { s: "call", v: "mei",  t: "Breakfast? I eat bread every day. It's so boring!",
      cn: "早餐？我每天都吃面包，好无聊啊！", act: "say:mei", hl: ["eat", "every day"] },
    { s: "call", v: "robo", t: "Don't cry! I have an AI menu. It's easy!",
      cn: "别喊啦！我有一份 AI 菜单，很简单的！", act: "say:robo", hl: ["cry", "menu", "easy"] },

    /* ---------- 场景二：AI 菜单 ---------- */
    { s: "menu", v: "cn",   t: "Robo 的 AI 菜单亮了。念一个，跳出来一个。", act: "menu:open" },
    { s: "menu", v: "word", t: "milk",       cn: "牛奶",  act: "menu:milk",      hl: ["milk"] },
    { s: "menu", v: "word", t: "soya milk",  cn: "豆浆",  act: "menu:soya milk", hl: ["soya milk"] },
    { s: "menu", v: "word", t: "juice",      cn: "果汁",  act: "menu:juice",     hl: ["juice"] },
    { s: "menu", v: "word", t: "banana",     cn: "香蕉",  act: "menu:banana",    hl: ["banana"] },
    { s: "menu", v: "word", t: "vegetable",  cn: "蔬菜",  act: "menu:vegetable", hl: ["vegetable"] },
    { s: "menu", v: "mei",  t: "Wow! Milk, soya milk, juice, a banana and vegetables. What's your favourite?",
      cn: "哇！牛奶、豆浆、果汁、香蕉还有蔬菜。你最喜欢哪个？", act: "say:mei", hl: ["favourite"] },
    { s: "menu", v: "robo", t: "My favourite is... electricity! Beep boop!",
      cn: "我最喜欢的是……电！哔卟！", act: "say:robo", hl: ["favourite"] },

    /* ---------- 场景三：能量扫描 ---------- */
    { s: "power", v: "cn",   t: "为什么要吃这些？Robo 用 AI 扫一扫就知道。", act: "scan" },
    { s: "power", v: "robo", t: "Scanning... Banana gives you energy!",
      cn: "扫描中……香蕉给你能量！", act: "bar:energy", hl: ["energy", "banana"] },
    { s: "power", v: "robo", t: "Milk and soya milk give you protein!",
      cn: "牛奶和豆浆给你蛋白质！", act: "bar:protein", hl: ["protein", "milk", "soya milk"] },
    { s: "power", v: "robo", t: "Vegetables and juice give you vitamins!",
      cn: "蔬菜和果汁给你维生素！", act: "bar:vitamin", hl: ["vitamin", "vegetable", "juice"] },
    { s: "power", v: "mei",  t: "Energy, protein, vitamins. So that's healthy food!",
      cn: "能量、蛋白质、维生素。原来这就是健康食物！", act: "bar:all", hl: ["healthy", "energy", "protein", "vitamin"] },

    /* ---------- 场景四：多久一次 ---------- */
    { s: "week", v: "mei",  t: "How often do you eat vegetables?",
      cn: "你多久吃一次蔬菜？", act: "cal:ask", hl: ["how often", "eat", "vegetable"] },
    { s: "week", v: "robo", t: "Every day! Seven days a week!",
      cn: "每天！一周七天！", act: "cal:7", hl: ["every day", "week"] },
    { s: "week", v: "mei",  t: "How often do you drink juice?",
      cn: "你多久喝一次果汁？", act: "cal:ask", hl: ["how often", "juice"] },
    { s: "week", v: "robo", t: "Two or three times a week.",
      cn: "一周两到三次。", act: "cal:3", hl: ["two or three times a week"] },
    { s: "week", v: "robo", t: "Tomorrow, let's eat a healthy breakfast together!",
      cn: "明天，我们一起吃健康早餐吧！", act: "cal:tomorrow", hl: ["tomorrow", "healthy", "breakfast"] },

    /* ---------- 场景五：AI 抢答 ---------- */
    { s: "quiz", v: "cn",   t: "AI 抢答时间！看图，大声说出单词！", act: "quiz:start" },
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
    { s: "end", v: "cn",   t: "二十一个词，全部装进脑袋！", act: "rain" },
    { s: "end", v: "mei",  t: "Healthy food, healthy me! Eat well every day!",
      cn: "健康食物，健康的我！每天好好吃！", act: "chant", hl: ["healthy", "eat", "every day"] },
    { s: "end", v: "cn",   t: "AI 学习的时代来了。你，准备好了吗？", act: "final" }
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
