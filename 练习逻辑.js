/* 专项练习页共用的纯逻辑
 *
 * 介词、划线提问、两个递等式、阅读、两个习作——七个练习页底下的记分、错题本、
 * 存档规则是一模一样的。抽到这里，node 里能直接测；页面上的 DOM 操作在
 * 练习引擎.js，这个文件一行 document 都不碰。
 *
 *   展开(DATA)            把两种题库结构（set.parts[].items[] / set.items[]）摊平成统一记录。
 *                         题号 id 和以前各页自己算的完全一样，老存档照用。
 *   判定(状态, id, 结果)   一道题批完之后 correct / wrong / fixed / half 四个集合怎么变。
 *   读档 / 存档            localStorage 里那份 JSON 的格式。
 *   英文词 / 英文句 / 数字 / 中文   各科比对答案前的归一化。
 *   拆空 / 空答案          「【x】」挖空写法的解析。
 *   徽章 / 条目状态 / 错题本标题 / 统计条 / 本节分 / 错题符   界面上那几句固定文案。
 */
(function (root) {
  "use strict";

  const 圈数 = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨", "⑩"];
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  /* ---------- 题库结构 ---------- */
  function 展开(data) {
    const 全部 = [], 节 = [];
    (data || []).forEach(set => {
      const setTitle = String(set.title || "").split(" · ")[0];
      const groups = set.parts
        ? set.parts.map((p, pi) => ({ label: p.label || "", part: String(p.label || "").split(" · ")[0], type: p.type, items: p.items || [], pi }))
        : [{ label: "", part: "", type: "", items: set.items || [], pi: -1 }];
      const 组 = groups.map(g => ({
        label: g.label,
        items: g.items.map((item, i) => {
          const id = set.parts ? `${set.id}-${g.pi}-${i}` : `${set.id}-${i}`;
          const rec = { id, setId: set.id, setTitle, part: g.part, type: g.type || item.t, num: i + 1, item };
          全部.push(rec);
          return rec;
        }),
      }));
      节.push({ id: set.id, title: set.title || "", tip: set.tip || "", passage: set.passage || null, set, 组,
                总数: 组.reduce((n, g) => n + g.items.length, 0) });
    });
    return { 节, 全部 };
  }

  /* ---------- 做题状态 ---------- */
  function 新状态() {
    return { correct: new Set(), wrong: new Set(), fixed: new Set(), half: new Set(), flag: new Set() };
  }

  /* 结果：true 对 / false 错 / "half" 答得不全（也算错，另记一笔）/ null 没作答。
     返回这一下是不是「错题订正成功」，页面用它决定要不要鼓掌。 */
  function 判定(S, id, res) {
    let 刚订正 = false;
    if (res === true) {
      S.correct.add(id); S.half.delete(id);
      if (S.wrong.has(id)) { S.wrong.delete(id); S.fixed.add(id); 刚订正 = true; }
    } else if (res === false || res === "half") {
      S.correct.delete(id); S.wrong.add(id); S.fixed.delete(id);
      if (res === "half") S.half.add(id); else S.half.delete(id);
    } else {
      S.correct.delete(id);
    }
    return 刚订正;
  }

  function 读档(raw) {
    let o = {};
    try { o = JSON.parse(raw || "{}") || {}; } catch (e) { o = {}; }
    if (typeof o !== "object" || Array.isArray(o)) o = {};
    const S = 新状态();
    ["correct", "wrong", "fixed", "half", "flag"].forEach(k => {
      (Array.isArray(o[k]) ? o[k] : []).forEach(id => S[k].add(String(id)));
    });
    return { state: S, inputs: o.inputs || {}, texts: o.texts || {}, picked: o.picked || {} };
  }

  function 存档(S, extra) {
    extra = extra || {};
    return {
      inputs: extra.inputs || {}, texts: extra.texts || {}, picked: extra.picked || {},
      correct: [...S.correct], wrong: [...S.wrong], half: [...S.half], fixed: [...S.fixed], flag: [...S.flag],
    };
  }

  /* ---------- 答案归一化 ---------- */
  const 英文词 = s => String(s).toLowerCase().replace(/[^a-z' ]/g, "").replace(/\s+/g, " ").trim();
  const 数字 = s => String(s).replace(/[\s,，]/g, "").trim();
  const 中文 = s => String(s).replace(/[\s，,。．.、；;：:！!？?"'“”‘’（）()《》【】]/g, "").trim();
  function 英文句(s) {
    return String(s).toLowerCase()
      .replace(/[‘’´]/g, "'")
      .replace(/[?.!,;:]+$/g, "")
      .replace(/\s+/g, " ").trim()
      .replace(/\bwhat's\b/g, "what is").replace(/\bwho's\b/g, "who is")
      .replace(/\bwhere's\b/g, "where is").replace(/\bwhen's\b/g, "when is")
      .replace(/\bhow's\b/g, "how is").replace(/\bit's\b/g, "it is")
      .replace(/\bthere's\b/g, "there is").replace(/\bthey're\b/g, "they are")
      .replace(/\byou're\b/g, "you are").replace(/\bcolor\b/g, "colour")
      .replace(/\b(mr|mrs)\.(?=\s|$)/g, "$1")
      .replace(/\s+/g, " ").trim();
  }

  /* ---------- 挖空 ---------- */
  /* "36 + 【4】" → [{空:false, 文:"36 + "}, {空:true, 答:"4"}] */
  function 拆空(text) {
    return String(text).split(/(【.*?】)/).filter(x => x !== "").map(seg => {
      const m = seg.match(/^【(.*?)】$/);
      return m ? { 空: true, 答: m[1] } : { 空: false, 文: seg };
    });
  }
  function 空答案(lines) {
    const out = [];
    (lines || []).forEach(l => 拆空(l).forEach(p => { if (p.空) out.push(p.答); }));
    return out;
  }

  /* ---------- 文案 ---------- */
  const 半对 = (S, id) => S.half.has(id) && !S.correct.has(id);
  function 徽章(S, id) {
    if (半对(S, id)) return { cls: "badge half", text: "◐ 不全" };
    if (S.wrong.has(id)) return { cls: "badge wrong", text: "✗ 错题" };
    if (S.fixed.has(id)) return { cls: "badge fixed", text: "✓ 已订正" };
    if (S.correct.has(id)) return { cls: "badge ok", text: "✓" };
    if (S.flag.has(id)) return { cls: "badge", text: "🚩" };
    return { cls: "badge", text: "" };
  }
  function 条目状态(S, id) {
    const h = 半对(S, id);
    return {
      half: h,
      wrong: S.wrong.has(id) && !h,
      fixed: S.fixed.has(id) && !S.wrong.has(id),
      flagged: S.flag.has(id) && !S.wrong.has(id) && !S.fixed.has(id) && !h,
    };
  }
  const 错题本标题 = S => `📕 错题本（${S.wrong.size} 道待订正${S.flag.size ? "，🚩 " + S.flag.size + " 道待复习" : ""}）`;
  const 统计条 = S => `错题 ${S.wrong.size} 道 · 已订正 ${S.fixed.size} 道 · 标记 ${S.flag.size} 道`;
  const 本节分 = (n, t) => `本节：${n} / ${t}` + (n === t ? "  🎉 全对！" : "");
  const 错题符 = (S, id) => 半对(S, id) ? "◐" : S.wrong.has(id) ? "✗" : "🚩";
  const 截断 = (s, n) => { s = String(s); return s.length > n ? s.slice(0, n) + "…" : s; };

  const api = { 圈数, esc, 展开, 新状态, 判定, 读档, 存档, 英文词, 英文句, 数字, 中文, 拆空, 空答案,
                徽章, 条目状态, 错题本标题, 统计条, 本节分, 错题符, 截断 };
  root.练习逻辑 = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : this);
