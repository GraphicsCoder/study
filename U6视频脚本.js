/* Unit 6「Autumn」短视频的分镜脚本 ——《金叶子寻宝》
 *
 * 一条就是一个「镜头拍」(beat)：谁说、说什么、屏幕上做什么动作。
 * 播放器按顺序一条条放，放完这条的配音再放下一条，所以不用掐时间。
 *
 *   s     属于哪一页（绘本式，换页时翻页转场）
 *   v     配音角色：robo / lisa / boy（Tom）/ girl（Amy）/ word 单词朗读（全英文，没有中文旁白）
 *   t     说的话（就是送去生成配音的原文）
 *   cn    中文字幕
 *   hl    这一拍要点亮的目标词（必须是预习单 Unit 6 里的原词）
 *   act   场景动作，分号隔开：say:robo;card:leaf;leaves:storm ……页面照着做
 *   wait  不说话、纯等待多少毫秒（走路、松鼠跑掉这种纯画面的拍）
 *
 * 故事：秋天的公园落叶纷飞，Robo 找到一张旧地图——农场里藏着一片金叶子。两人穿过农场，
 * 看工人摘水果、男孩女孩摘苹果、松鼠收集食物、大雁往南飞，最后金叶子从天上飘下来
 * 正好落在 Lisa 头上。结尾回顾像翻幻灯片一样把 17 个词过一遍。
 *
 * 生成视频音频.py 6 会把这里每一条 t 生成 mp3；浏览器里挂到 window.U6脚本。
 */
(function (root) {
  "use strict";

  var VOICES = {
    robo: { voice: "en-GB-RyanNeural",    rate: "-8%",  pitch: "+18Hz" },
    lisa: { voice: "en-GB-SoniaNeural",   rate: "-10%", pitch: "+6Hz"  },
    boy:  { voice: "en-GB-ThomasNeural",  rate: "-8%",  pitch: "+22Hz" },
    girl: { voice: "en-GB-MaisieNeural",  rate: "-8%",  pitch: "+0Hz"  },
    word: { voice: "en-GB-SoniaNeural",   rate: "-18%", pitch: "+0Hz"  }
  };

  /* 回顾按故事出场顺序过一遍 17 个词 */
  var RECAP = [
    "colourful leaves", "autumn", "leaf", "fall", "golden", "farm", "worker", "pick fruit", "fruit",
    "boy", "girl", "apple", "get closer", "collect food", "fly across the sky", "fly south", "found"
  ];

  var BEATS = [
    /* ---------- 封面 ---------- */
    { s: "cover", v: "robo", t: "Hi! I'm Robo. Autumn is here! Let's find the Golden Leaf!",
      cn: "嗨！我是 Robo。秋天来了！我们去找金叶子！", act: "bgm:start;say:robo" },

    /* ---------- 公园：落叶 ---------- */
    { s: "park", wait: 1400, act: "sky:day;leaves:soft;cam:wide" },
    { s: "park", v: "lisa", t: "Wow! Colourful leaves! Red, yellow and orange!",
      cn: "哇！五颜六色的叶子！红的、黄的、橙的！", hl: ["colourful leaves"], act: "say:lisa;card:colourful leaves;mood:happy" },
    { s: "park", v: "robo", t: "It's autumn! In autumn, leaves fall.",
      cn: "秋天到了！秋天，叶子会掉下来。", hl: ["autumn", "fall"], act: "say:robo;card:autumn;leaves:storm" },
    { s: "park", v: "lisa", t: "A leaf! I caught a leaf!",
      cn: "一片叶子！我接住了一片叶子！", hl: ["leaf"], act: "say:lisa;card:leaf;catch;mood:happy" },
    { s: "park", v: "robo", t: "Fall, fall, fall! Leaves fall down, down, down.",
      cn: "掉呀掉呀掉！叶子往下掉、往下掉、往下掉。", hl: ["fall"], act: "say:robo;card:fall;leaves:storm" },

    /* ---------- 地图 ---------- */
    { s: "map", v: "robo", t: "Beep beep! A map! Look: the Golden Leaf is on the farm!",
      cn: "哔哔！一张地图！看：金叶子在农场里！", hl: ["golden", "farm"], act: "say:robo;map:show;card:golden" },
    { s: "map", v: "lisa", t: "A golden leaf? Let's go to the farm!",
      cn: "金叶子？我们去农场吧！", hl: ["golden", "farm"], act: "say:lisa;card:farm;mood:happy" },
    { s: "map", wait: 3200, act: "map:hide;walk" },

    /* ---------- 农场 ---------- */
    { s: "farm", wait: 700, act: "sky:day;farm:show;leaves:soft" },
    { s: "farm", v: "robo", t: "Here is the farm! Look at the workers.",
      cn: "农场到了！看那些工人。", hl: ["farm", "worker"], act: "say:robo;card:worker;workers:show" },
    { s: "farm", v: "robo", t: "The workers pick fruit. Apples, pears, oranges!",
      cn: "工人们在摘水果。苹果、梨、橙子！", hl: ["worker", "pick fruit", "fruit"], act: "say:robo;card:pick fruit;workers:pick" },
    { s: "farm", v: "lisa", t: "Look! A boy and a girl! They pick apples too!",
      cn: "看！一个男孩和一个女孩！他们也在摘苹果！", hl: ["boy", "girl", "apple"], act: "say:lisa;card:boy;kids:show;mood:happy" },
    { s: "farm", v: "boy",  t: "Hi! I'm Tom. I pick big red apples!",
      cn: "嗨！我是 Tom。我摘大红苹果！", hl: ["apple"], act: "say:boy;card:apple;kids:pick" },
    { s: "farm", v: "girl", t: "Hi! I'm Amy. I collect the fruit in my basket!",
      cn: "嗨！我是 Amy。我把水果收进篮子！", hl: ["fruit"], act: "say:girl;card:girl;kids:basket" },
    { s: "farm", v: "lisa", t: "Can I pick an apple?",
      cn: "我可以摘一个苹果吗？", hl: ["apple"], act: "say:lisa;mood:think" },
    { s: "farm", v: "robo", t: "Yes! Get closer... closer... closer!",
      cn: "可以！靠近点……再近点……再近点！", hl: ["get closer"], act: "say:robo;card:get closer;cam:tree" },
    { s: "farm", wait: 900, act: "apple:pick;sfx:pop" },
    { s: "farm", v: "lisa", t: "Oops! The apple falls! Bonk!",
      cn: "哎呀！苹果掉了！咚！", hl: ["apple", "fall"], act: "say:lisa;apple:fall;mood:shrug" },

    /* ---------- 松鼠 ---------- */
    { s: "squirrel", v: "robo", t: "Shh! Look! A squirrel!",
      cn: "嘘！看！一只松鼠！", act: "say:robo;squirrel:show;cam:squirrel" },
    { s: "squirrel", v: "robo", t: "Squirrels collect food for winter. Nuts and apples!",
      cn: "松鼠在为冬天收集食物。坚果和苹果！", hl: ["collect food"], act: "say:robo;card:collect food;squirrel:collect" },
    { s: "squirrel", v: "lisa", t: "Let's get closer!",
      cn: "我们靠近点！", hl: ["get closer"], act: "say:lisa;cam:squirrel2;mood:think" },
    { s: "squirrel", wait: 1100, act: "squirrel:run;sfx:whoosh" },
    { s: "squirrel", v: "lisa", t: "Oh no! It ran away!",
      cn: "哦不！它跑掉了！", act: "say:lisa;mood:shrug;cam:wide" },

    /* ---------- 天空：大雁 ---------- */
    { s: "sky", v: "robo", t: "Look up! Birds fly across the sky!",
      cn: "抬头看！鸟儿飞过天空！", hl: ["fly across the sky"], act: "sky:golden;say:robo;card:fly across the sky;birds:fly" },
    { s: "sky", v: "lisa", t: "Where do they go?",
      cn: "它们要去哪儿？", act: "say:lisa;mood:think" },
    { s: "sky", v: "robo", t: "They fly south. It's cold in autumn, so they fly south!",
      cn: "它们往南飞。秋天冷了，所以它们往南飞！", hl: ["fly south", "autumn"], act: "say:robo;card:fly south" },
    { s: "sky", wait: 2600, act: "leaf:golden;sfx:ding" },

    /* ---------- 找到了 ---------- */
    { s: "found", v: "lisa", t: "Look! A golden leaf! It falls... and falls... onto my head!",
      cn: "看！一片金叶子！它飘呀飘……落到了我头上！", hl: ["golden", "leaf", "fall"], act: "say:lisa;leaf:land;mood:happy" },
    { s: "found", v: "lisa", t: "I found it! I found the Golden Leaf!",
      cn: "我找到了！我找到金叶子了！", hl: ["found"], act: "say:lisa;card:found;mood:win;sfx:tada;confetti" },
    { s: "found", v: "robo", t: "Mission complete! Happy autumn, Lisa!",
      cn: "任务完成！秋天快乐，Lisa！", hl: ["autumn"], act: "say:robo;sky:dusk" },

    /* ---------- 回顾 ---------- */
    { s: "recap", v: "robo", t: "Now, let's look back. Seventeen words!",
      cn: "现在，我们回头看看。十七个词！", act: "recap:start" }
  ];
  RECAP.forEach(function (w) { BEATS.push({ s: "recap", v: "word", t: w, hl: [w], act: "recap:" + w }); });
  BEATS.push(
    { s: "recap", v: "robo", t: "Seventeen words! You remember them all!",
      cn: "十七个词！你全都记住了！", act: "recap:done;sfx:tada" },
    { s: "end", v: "robo", t: "Autumn is golden. See you next time!",
      cn: "AI 学习的时代来了。你，准备好了吗？", act: "final" }
  );

  var SCENES = [
    { id: "cover",    name: "封面" },
    { id: "park",     name: "落叶" },
    { id: "map",      name: "地图" },
    { id: "farm",     name: "农场" },
    { id: "squirrel", name: "松鼠" },
    { id: "sky",      name: "天空" },
    { id: "found",    name: "找到了" },
    { id: "recap",    name: "回顾" },
    { id: "end",      name: "片尾" }
  ];

  function audioKey(b) { return b.v + "|" + b.t; }

  var api = { unit: 6, VOICES: VOICES, BEATS: BEATS, SCENES: SCENES, RECAP: RECAP, audioKey: audioKey };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.U6脚本 = api;
})(typeof window !== "undefined" ? window : this);
