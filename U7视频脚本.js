/* Unit 7「Healthy food」短视频的分镜脚本 ——《Lisa 的能量任务》
 *
 * 一条就是一个「镜头拍」(beat)：谁说、说什么、屏幕上做什么动作。
 * 播放器按顺序一条条放，放完这条的配音再放下一条，所以不用掐时间。
 *
 *   s     属于哪一页（绘本式，换页时翻页转场）
 *   v     配音角色：robo 机器人 / lisa 女孩 Lisa / word 单词朗读（全英文，没有中文旁白）
 *   t     说的话（就是送去生成配音的原文）
 *   cn    中文字幕（没有就不显示）
 *   hl    这一拍要点亮的目标词（必须是预习单 Unit 7 里的原词）
 *   act   场景动作，分号隔开可以好几个：say:robo;card:cry;energy:30 ……播放器照着做
 *   wait  不说话、纯等待多少毫秒（跑步、翻页这种纯画面的拍）
 *
 * 故事：周一早上 Lisa 在操场上跑不动了，Robo 一扫描——能量只剩 10%，因为她不吃早餐。
 * 于是开始「能量任务」：一周里每天 Robo 打视频电话送一样健康早餐，能量槽一天天涨，
 * 周六运动会 Lisa 跑了第一。结尾回顾像翻幻灯片一样把 21 个词过一遍。
 *
 * 生成视频音频.py 7 会把这里每一条 t 生成 mp3；浏览器里挂到 window.U7脚本。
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

  /* 回顾环节按故事出场顺序过一遍 21 个词 */
  var RECAP = [
    "cry", "energy", "eat", "breakfast", "healthy", "every day", "week", "easy", "menu",
    "make a video call", "milk", "protein", "banana", "soya milk", "vegetable", "vitamin",
    "juice", "favourite", "how often", "two or three times a week", "tomorrow"
  ];

  var BEATS = [
    /* ---------- 封面 ---------- */
    { s: "cover", v: "robo", t: "Hi! I'm Robo. This is Lisa's Energy Mission. Let's go!",
      cn: "嗨！我是 Robo。这是《Lisa 的能量任务》。出发！", act: "bgm:start;say:robo" },

    /* ---------- 周一：操场，跑不动 ---------- */
    { s: "monday", wait: 1400, act: "sky:dawn;day:MON;race:slow" },
    { s: "monday", v: "lisa", t: "Huff... puff... I'm so tired!",
      cn: "呼……呼……我好累！", act: "say:lisa;mood:tired" },
    { s: "monday", v: "lisa", t: "Help! Help! I can't run!",
      cn: "救命！救命！我跑不动了！", act: "say:lisa;mood:tired;sfx:sad" },
    { s: "monday", v: "robo", t: "Don't cry, Lisa! I can help you.",
      cn: "别喊啦，Lisa！我能帮你。", hl: ["cry"], act: "say:robo;card:cry" },

    /* ---------- 扫描 ---------- */
    { s: "scan", v: "robo", t: "Scanning... Energy: ten percent!",
      cn: "扫描中……能量：百分之十！", hl: ["energy"], act: "scan;energy:10;card:energy" },
    { s: "scan", v: "robo", t: "What do you eat for breakfast?",
      cn: "你早餐吃什么？", hl: ["eat", "breakfast"], act: "say:robo;card:breakfast" },
    { s: "scan", v: "lisa", t: "Breakfast? I don't eat breakfast.",
      cn: "早餐？我不吃早餐。", hl: ["breakfast", "eat"], act: "say:lisa;card:eat;mood:shrug" },
    { s: "scan", v: "robo", t: "No breakfast, no energy!",
      cn: "不吃早餐，就没有能量！", hl: ["breakfast", "energy"], act: "say:robo" },

    /* ---------- 任务 ---------- */
    { s: "mission", v: "robo", t: "Mission: eat a healthy breakfast every day, for one week!",
      cn: "任务：一周里每天吃一顿健康早餐！", hl: ["eat", "healthy", "breakfast", "every day", "week"],
      act: "sky:day;say:robo;card:healthy;mission" },
    { s: "mission", v: "lisa", t: "One week? Every day? Is it easy?",
      cn: "一周？每天？简单吗？", hl: ["week", "every day", "easy"], act: "say:lisa;card:week;mood:think" },
    { s: "mission", v: "robo", t: "It's easy!",
      cn: "很简单！", hl: ["easy"], act: "say:robo;card:easy" },
    { s: "mission", v: "robo", t: "Look at my AI menu!",
      cn: "看我的 AI 菜单！", hl: ["menu"], act: "say:robo;card:menu;menu:show" },
    { s: "mission", v: "robo", t: "Milk, soya milk, a banana, vegetables and juice.",
      cn: "牛奶、豆浆、一根香蕉、蔬菜和果汁。", hl: ["milk", "soya milk", "banana", "vegetable", "juice"],
      act: "say:robo;menu:all" },

    /* ---------- 第一天：牛奶 ---------- */
    { s: "day1", v: "robo", t: "Day one! Ring, ring! Let's make a video call!",
      cn: "第一天！叮铃铃！我们来视频通话！", hl: ["make a video call"],
      act: "sky:dawn;day:DAY 1;ring;say:robo;card:make a video call" },
    { s: "day1", v: "lisa", t: "Good morning, Robo!",
      cn: "早上好，Robo！", act: "say:lisa;mood:sleepy" },
    { s: "day1", v: "robo", t: "Good morning, Lisa! Today: milk!",
      cn: "早上好，Lisa！今天：牛奶！", hl: ["milk"], act: "say:robo;card:milk;food:milk" },
    { s: "day1", v: "robo", t: "Milk gives you protein. Protein makes you strong!",
      cn: "牛奶给你蛋白质。蛋白质让你强壮！", hl: ["milk", "protein"], act: "say:robo;card:protein" },
    { s: "day1", v: "lisa", t: "Mmm! Yummy!",
      cn: "嗯！好喝！", act: "say:lisa;eat;energy:30;mood:happy" },

    /* ---------- 第二天：香蕉 ---------- */
    { s: "day2", v: "robo", t: "Day two! Today: a banana!",
      cn: "第二天！今天：一根香蕉！", hl: ["banana"], act: "sky:dawn;day:DAY 2;say:robo;card:banana;food:banana" },
    { s: "day2", v: "robo", t: "Bananas give you energy!",
      cn: "香蕉给你能量！", hl: ["banana", "energy"], act: "say:robo;card:energy" },
    { s: "day2", v: "lisa", t: "Yummy! I love bananas!",
      cn: "好吃！我爱香蕉！", hl: ["banana"], act: "say:lisa;eat;energy:50;mood:happy" },

    /* ---------- 第三天：豆浆和蔬菜 ---------- */
    { s: "day3", v: "robo", t: "Day three! Soya milk and vegetables!",
      cn: "第三天！豆浆和蔬菜！", hl: ["soya milk", "vegetable"], act: "sky:dawn;day:DAY 3;say:robo;card:soya milk;food:soya" },
    { s: "day3", v: "lisa", t: "Vegetables? Yuck!",
      cn: "蔬菜？呕！", hl: ["vegetable"], act: "say:lisa;mood:yuck;card:vegetable;food:veg" },
    { s: "day3", v: "robo", t: "Vegetables give you vitamins! Try it!",
      cn: "蔬菜给你维生素！试试看！", hl: ["vegetable", "vitamin"], act: "say:robo;card:vitamin" },
    { s: "day3", v: "lisa", t: "Hmm... Mmm! Not bad!",
      cn: "嗯……咦！还不错！", act: "say:lisa;eat;energy:70;mood:happy" },

    /* ---------- 第四天：果汁 ---------- */
    { s: "day4", v: "robo", t: "Day four! Today: orange juice!",
      cn: "第四天！今天：橙汁！", hl: ["juice"], act: "sky:dawn;day:DAY 4;say:robo;card:juice;food:juice" },
    { s: "day4", v: "lisa", t: "Juice! My favourite!",
      cn: "果汁！我的最爱！", hl: ["juice", "favourite"], act: "say:lisa;card:favourite;eat;energy:90;mood:happy" },
    { s: "day4", v: "robo", t: "Juice gives you vitamins too!",
      cn: "果汁也给你维生素！", hl: ["juice", "vitamin"], act: "say:robo" },

    /* ---------- 多久一次 ---------- */
    { s: "often", v: "robo", t: "Lisa, how often do you eat breakfast now?",
      cn: "Lisa，你现在多久吃一次早餐？", hl: ["how often", "eat", "breakfast"],
      act: "sky:day;day:DAY 4;say:robo;card:how often;cal:ask" },
    { s: "often", v: "lisa", t: "Every day!",
      cn: "每天！", hl: ["every day"], act: "say:lisa;card:every day;cal:7;mood:happy" },
    { s: "often", v: "robo", t: "How often do you drink juice?",
      cn: "你多久喝一次果汁？", hl: ["how often", "juice"], act: "say:robo;cal:ask" },
    { s: "often", v: "lisa", t: "Two or three times a week.",
      cn: "一周两到三次。", hl: ["two or three times a week"], act: "say:lisa;card:two or three times a week;cal:3" },
    { s: "often", v: "robo", t: "Great! Healthy food, every day!",
      cn: "太棒了！健康食物，每天都吃！", hl: ["healthy", "every day"], act: "say:robo" },

    /* ---------- 运动会 ---------- */
    { s: "sports", v: "robo", t: "Day five! Sports Day! Energy: one hundred percent!",
      cn: "第五天！运动会！能量：百分之百！", hl: ["energy"], act: "sky:day;day:DAY 5;say:robo;energy:100" },
    { s: "sports", wait: 900, act: "race:ready;sfx:whistle" },
    { s: "sports", v: "robo", t: "Run, Lisa, run!",
      cn: "跑，Lisa，跑！", act: "say:robo;race:run" },
    { s: "sports", wait: 2200, act: "race:run" },
    { s: "sports", v: "lisa", t: "I win! I win!",
      cn: "我赢了！我赢了！", act: "race:win;mood:win;say:lisa" },
    { s: "sports", v: "lisa", t: "Healthy food, healthy me!",
      cn: "健康食物，健康的我！", hl: ["healthy"], act: "say:lisa;card:healthy;mood:win" },

    /* ---------- 明天 ---------- */
    { s: "tomorrow", v: "lisa", t: "Robo, what about tomorrow?",
      cn: "Robo，那明天呢？", hl: ["tomorrow"], act: "sky:evening;day:DAY 5;say:lisa;card:tomorrow;mood:think" },
    { s: "tomorrow", v: "robo", t: "Tomorrow? A healthy breakfast again! Every day!",
      cn: "明天？再来一顿健康早餐！每天都要！", hl: ["tomorrow", "healthy", "breakfast", "every day"], act: "say:robo" },
    { s: "tomorrow", v: "lisa", t: "Every day! Easy!",
      cn: "每天！简单！", hl: ["every day", "easy"], act: "say:lisa;mood:happy" },

    /* ---------- 回顾：像翻幻灯片一样过一遍 ---------- */
    { s: "recap", v: "robo", t: "Now, let's look back. Twenty-one words!",
      cn: "现在，我们回头看看。二十一个词！", act: "recap:start" }
  ];
  RECAP.forEach(function (w) {
    BEATS.push({ s: "recap", v: "word", t: w, hl: [w], act: "recap:" + w });
  });
  BEATS.push(
    { s: "recap", v: "robo", t: "Twenty-one words! You remember them all!",
      cn: "二十一个词！你全都记住了！", act: "recap:done;sfx:tada" },

    /* ---------- 片尾 ---------- */
    { s: "end", v: "robo", t: "Are you ready for tomorrow? Let's go!",
      cn: "AI 学习的时代来了。你，准备好了吗？", act: "final" }
  );

  /* 页面顺序和中文名，播放器顶上的进度分段用 */
  var SCENES = [
    { id: "cover",    name: "封面" },
    { id: "monday",   name: "周一" },
    { id: "scan",     name: "扫描" },
    { id: "mission",  name: "任务" },
    { id: "day1",     name: "第一天" },
    { id: "day2",     name: "第二天" },
    { id: "day3",     name: "第三天" },
    { id: "day4",     name: "第四天" },
    { id: "often",    name: "多久一次" },
    { id: "sports",   name: "运动会" },
    { id: "tomorrow", name: "明天" },
    { id: "recap",    name: "回顾" },
    { id: "end",      name: "片尾" }
  ];

  /* 配音文件的键：角色 + 原文。生成脚本和播放器用同一个函数，才对得上。 */
  function audioKey(b) { return b.v + "|" + b.t; }

  var api = { unit: 7, VOICES: VOICES, BEATS: BEATS, SCENES: SCENES, RECAP: RECAP, audioKey: audioKey };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.U7脚本 = api;
})(typeof window !== "undefined" ? window : this);
