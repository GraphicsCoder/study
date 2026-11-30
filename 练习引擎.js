/* 专项练习页共用引擎（管 DOM）
 *
 * 以前七个练习页各自带一份两三百行的「引擎」：渲染章节、批改、错题本、
 * 只看错题、存档回填……全都一样，只有题型不同。现在页面只放题库，
 * 底部先引 练习逻辑.js 和 练习引擎.js，再写一行：
 *
 *   const DATA = [ ... ];
 *   练习引擎.init({ key: "prep-practice-v1", data: DATA, 题型: "英语" });
 *
 * 题型按学科分三套，名字沿用各页题库里原来的 type / t：
 *   英语  choice（选一选）blank（填一填）fix（改一改）full（写完整句）
 *   数学  order（先算哪一步）calc（递等式填空）fix（找错步 + 得数）
 *   语文  choice  fill（题干里挖空）open（简答，对照参考答案后自评）
 * 要加新题型，照着下面写一个 {题干, 主体, 答案, 批改} 就行，其它都不用碰。
 *
 * 页面上的 DOM 约定没变：#app #jump #totalBar #totalTxt #mbox #msum #mlist
 * #markStat #btnOnlyWrong #btnRedo #btnClearMarks，样式类名也和原来一样，
 * 各页自己的 CSS 继续用。存档格式和题号也没变，老记录照样能读。
 *
 * 其它选项：跳题聚焦:false  点错题本跳过去时不自动聚焦输入框（语文页写长句不想弹键盘）
 */
(function (root) {
  "use strict";
  const L = root.练习逻辑 || (typeof require === "function" ? require("./练习逻辑.js") : null);
  if (!L) throw new Error("练习引擎 需要先加载 练习逻辑.js");
  const esc = L.esc, 圈数 = L.圈数;
  const $ = id => document.getElementById(id);
  const 字母 = k => String.fromCharCode(65 + k);

  /* ================= 各题型共用的小零件 ================= */
  const 注 = it => it.cn ? `<span class="cn">${esc(it.cn)}</span>` : "";
  const why = it => it.why ? `<span class="why">${esc(it.why)}</span>` : "";
  const whyRaw = it => it.why ? `<span class="why">${it.why}</span>` : "";     // 数学页的 why 里有 <b>
  const 标 = (q, cls) => esc(q).replace(/【(.+?)】/g, `<span class="${cls}">$1</span>`);
  const 选项按钮 = (id, opts, 文) => `<div class="opts" id="op-${id}">` + opts.map((o, k) =>
    `<button class="opt" data-act="pick" data-id="${id}" data-k="${k}">${文 ? 文(o, k) : 字母(k) + ". " + esc(o)}</button>`).join("") + `</div>`;
  function 填空行(tpl, id) {
    const segs = String(tpl).split("___"); let h = "";
    segs.forEach((sg, k) => { h += esc(sg); if (k < segs.length - 1) h += `<input class="blank" id="in-${id}-${k}" autocomplete="off" spellcheck="false">`; });
    return h;
  }
  const 填空答案 = (tpl, a) => String(tpl).split("___").map((s, k) => esc(s) + (k < a.length ? "<b>" + esc(a[k][0]) + "</b>" : "")).join("");

  function 选项着色(id, 对, 选) {
    document.querySelectorAll(`button.opt[data-id="${id}"]`).forEach((b, k) => {
      b.className = "opt" + (k === 对 ? " good" : (k === 选 ? " bad" : ""));
    });
  }
  /* 单选题批改：没选 → 提示；选了 → 把对的涂绿、选错的涂红 */
  function 单选(it, id, ctx, 文, w) {
    const sel = ctx.picked[id];
    if (sel === undefined) return { res: null, fb: `<span class="note">${文.未选}</span>` };
    选项着色(id, it.a, sel);
    if (sel === it.a) return { res: true, fb: `<span class="good">${文.对}</span> ` + w };
    return { res: false, fb: `<span class="bad">${文.错}</span> ` + w };
  }
  /* 一组填空批改：alts = [[可接受的写法...], ...]，norm 是比对前的归一化 */
  function 批改空(id, alts, norm) {
    let all = true, empty = true, 首错 = -1;
    alts.forEach((acc, k) => {
      const el = $(`in-${id}-${k}`); if (!el) { all = false; return; }
      const v = norm(el.value);
      if (v) empty = false;
      const ok = v !== "" && acc.some(x => norm(x) === v);
      el.className = "blank" + (v ? (ok ? " good" : " bad") : "");
      if (!ok) { all = false; if (首错 < 0) 首错 = k; }
    });
    return { res: empty ? null : all, 首错 };
  }

  /* ================= 英语：介词 / 对划线部分提问 ================= */
  const 英语 = {
    choice: {
      题干: it => esc(it.s) + 注(it),
      主体: (it, id) => 选项按钮(id, it.opts),
      答案: it => `<b>${esc(it.opts[it.a])}</b>` + why(it),
      批改: (it, id, ctx) => 单选(it, id, ctx, { 未选: "先选一个答案～", 对: "✓ 正确！", 错: "✗ 错了，正确答案是 " + esc(it.opts[it.a]) }, why(it)),
      正确项: it => it.a,
      摘要: it => esc(it.s),
    },
    blank: {
      题干: it => (it.q ? 标(it.q, "ul") : "") + 注(it),
      主体: (it, id) => `<div class="tplrow">${填空行(it.tpl, id)}</div>`,
      答案: it => 填空答案(it.tpl, it.a) + why(it),
      批改: (it, id) => 英语填空反馈(批改空(id, it.a, L.英文词), it),
      摘要: it => it.q ? 标(it.q, "ul") : esc(it.tpl),
    },
    fix: {
      题干: it => 标(it.s, "bad-word") + 注(it),
      主体: (it, id) => `<div class="tplrow">改成 → <input class="blank" id="in-${id}-0" autocomplete="off" spellcheck="false"></div>`,
      答案: it => `<b>${esc(it.a[0])}</b>${it.a.length > 1 ? "（或 " + it.a.slice(1).map(esc).join(" / ") + "）" : ""}` + why(it),
      批改: (it, id) => 英语填空反馈(批改空(id, [it.a], L.英文词), it),
      摘要: it => 标(it.s, "bad-word"),
    },
    full: {
      题干: it => 标(it.q, "ul"),
      行内: (it, id) => `<input class="ans" id="in-${id}" placeholder="在这里写出完整的问句…" autocomplete="off" spellcheck="false">`,
      答案: it => it.a.map(a => esc(a.charAt(0).toUpperCase() + a.slice(1) + "?")).join(" &nbsp;/&nbsp; "),
      批改: (it, id) => {
        const el = $("in-" + id), raw = el.value.trim();
        if (!raw) { el.className = "ans"; return { res: null, fb: '<span class="note">还没写哦～</span>' }; }
        if (it.a.some(a => L.英文句(a) === L.英文句(raw))) {
          el.className = "ans good";
          let note = "";
          if (!raw.endsWith("?")) note += " 别忘了句末的问号 <b>?</b>！";
          if (raw[0] !== raw[0].toUpperCase()) note += " 句首字母要大写。";
          return { res: true, fb: '<span class="good">✓ 正确！</span>' + (note ? '<span class="note">' + note + '</span>' : "") };
        }
        el.className = "ans bad";
        return { res: false, fb: '<span class="bad">✗ 再想想：</span> 疑问词用 <b>' + esc(it.hint) + '</b>，然后检查①助动词 ②动词形式 ③人称（I/we→you, my→your）。' };
      },
      摘要: it => 标(it.q, "ul"),
    },
  };
  function 英语填空反馈(r, it) {
    if (r.res === null) return { res: null, fb: '<span class="note">还没写哦～</span>' };
    if (r.res) return { res: true, fb: '<span class="good">✓ 正确！</span> ' + why(it) };
    const 提示 = it.hint
      ? ' 疑问词用 <b>' + esc(it.hint) + '</b>；检查助动词（do / does / did / is / are）和动词形式。'
      : (it.why ? ' <span class="why">💡 ' + esc(it.why) + '</span>' : "");
    return { res: false, fb: '<span class="bad">✗ 红色的空再想想。</span>' + 提示 };
  }

  /* ================= 数学：递等式计算 / 巧算 ================= */
  const 算式 = it => String(it.e).split("   列式：").pop();
  const 数学题干 = it => `<span class="expr">${esc(it.e)}</span>`;
  const 数学 = {
    order: {
      题干: 数学题干,
      主体: (it, id) => 选项按钮(id, it.opts),
      答案: it => `<b>${esc(it.opts[it.a])}</b>` + whyRaw(it),
      批改: (it, id, ctx) => 单选(it, id, ctx, { 未选: "先选一个～", 对: "✓ 对！", 错: "✗ 应该选 " + esc(it.opts[it.a]) }, whyRaw(it)),
      正确项: it => it.a,
      摘要: it => esc(it.e),
    },
    calc: {
      题干: 数学题干,
      主体: (it, id) => {
        let n = 0, h = `<div class="steps"><div class="orig">${esc(算式(it))}</div>`;
        it.lines.forEach(ln => {
          let row = "";
          L.拆空(ln).forEach(p => {
            if (p.空) { row += `<input class="blank" id="in-${id}-${n}" autocomplete="off" inputmode="numeric" style="width:${Math.max(62, p.答.length * 16 + 28)}px">`; n++; }
            else row += esc(p.文);
          });
          h += `<div><span class="eq">=</span>${row}</div>`;
        });
        return h + `</div>`;
      },
      答案: it => `<div class="mono">  ${esc(算式(it))}\n` + it.lines.map(l => "= " + esc(l.replace(/【(.*?)】/g, "$1"))).join("\n") + `</div>` + whyRaw(it),
      批改: (it, id) => {
        const r = 批改空(id, L.空答案(it.lines).map(a => [a]), L.数字);
        if (r.res === null) return { res: null, fb: '<span class="note">还没算哦～</span>' };
        if (r.res) return { res: true, fb: '<span class="good">✓ 每一步都对！</span> ' + whyRaw(it) };
        return { res: false, fb: '<span class="bad">✗ 第 ' + (r.首错 + 1) + ' 个空开始错了。</span> <span class="why">💡 ' + (it.why || "") + '</span>' };
      },
      摘要: it => esc(it.e),
    },
    fix: {
      题干: 数学题干,
      主体: (it, id) => {
        let h = `<div class="wrongsol"><div>  ${esc(it.e)}</div>`;
        it.sol.forEach((l, k) => h += `<div><span class="sn">${圈数[k]}</span>= ${esc(l)}</div>`);
        h += `</div>` + 选项按钮(id, it.sol, (o, k) => `第 ${圈数[k]} 步错`) +
          `<div class="row" style="margin-bottom:6px">正确的得数是 <input class="blank" id="in-${id}-0" autocomplete="off" inputmode="numeric"></div>`;
        return h;
      },
      答案: it => `第 <b>${圈数[it.bad]}</b> 步开始错，正确得数 <b>${esc(it.a)}</b>` + whyRaw(it),
      选后不判: true,       // 选了错步还要填得数，等点「检查」
      批改: (it, id, ctx) => {
        const sel = ctx.picked[id], el = $(`in-${id}-0`), v = L.数字(el.value);
        if (sel === undefined && !v) return { res: null, fb: '<span class="note">先选出错的那一步，再写出正确得数～</span>' };
        const okStep = (sel === it.bad), okNum = (v !== "" && v === L.数字(it.a));
        选项着色(id, it.bad, sel);
        el.className = "blank" + (v ? (okNum ? " good" : " bad") : "");
        if (okStep && okNum) return { res: true, fb: '<span class="good">✓ 全对！</span> ' + whyRaw(it) };
        return { res: false, fb: '<span class="bad">✗ ' + (okStep ? "错的那一步找对了，但得数不对。" : "错的是第 " + 圈数[it.bad] + " 步。") + '</span> ' + whyRaw(it) };
      },
      正确项: it => it.bad,
      摘要: it => esc(it.e),
    },
  };

  /* ================= 语文：阅读理解 / 习作 ================= */
  const 标签 = { choice: "选择", fill: "填空", open: "简答" };
  const 语文题干 = (it, 正文) => `<span class="tag">${标签[it.t] || ""}</span>` + 正文;
  const 语文 = {
    choice: {
      题干: it => 语文题干(it, esc(it.q)),
      主体: (it, id) => 选项按钮(id, it.opts),
      答案: it => `<b>${字母(it.a)}. ${esc(it.opts[it.a])}</b>` + why(it),
      批改: (it, id, ctx) => 单选(it, id, ctx, { 未选: "先选一个～", 对: "✓ 对！", 错: "✗ 应该选 " + 字母(it.a) }, why(it)),
      正确项: it => it.a,
      摘要: it => esc(L.截断(it.q, 30)),
    },
    fill: {
      题干: (it, id) => {
        let n = 0;
        return 语文题干(it, L.拆空(it.q).map(p => p.空 ? `<input class="blank" id="in-${id}-${n++}" autocomplete="off">` : esc(p.文)).join(""));
      },
      答案: it => `<b>${it.as.map(a => esc(a[0])).join("　|　")}</b><span class="why">（意思对即可）${esc(it.why || "")}</span>`,
      批改: (it, id) => {
        const r = 批改空(id, it.as, L.中文);
        if (r.res === null) return { res: null, fb: '<span class="note">还没写哦～</span>' };
        if (r.res) return { res: true, fb: '<span class="good">✓ 对！</span> ' + why(it) };
        return { res: false, fb: '<span class="bad">✗ 第 ' + (r.首错 + 1) + ' 个空还不对。</span>' +
          ' <span class="note">（意思对但写法不同，可以点「答案」自己判断）</span> <span class="why">💡 ' + esc(it.why || "") + '</span>' };
      },
      摘要: it => esc(L.截断(it.q.replace(/【.*?】/g, "____"), 30)),
    },
    open: {
      题干: it => 语文题干(it, esc(it.q)),
      主体: (it, id) => `<textarea class="ans" id="tx-${id}" placeholder="写在这里……想好了再写，写完点下面的「对照参考答案」"></textarea>
          <div class="selfbar" id="sb-${id}"><span class="lab">对照之后，自己评一下：</span>
            <button class="self" data-act="self" data-id="${id}" data-v="1">✓ 答对了</button>
            <button class="self" data-act="self" data-id="${id}" data-v="0.5">◐ 答得不全</button>
            <button class="self" data-act="self" data-id="${id}" data-v="0">✗ 没答对</button>
          </div>`,
      按钮: (it, id) => `<button class="primary" data-act="show" data-id="${id}">对照参考答案</button>`,
      无前缀: true,
      答案: it => `<b>参考答案：</b>${esc(it.ref)}<ul>` + (it.points || []).map(x => `<li>${esc(x)}</li>`).join("") + `</ul>` + why(it),
      批改: (it, id, ctx) => {
        const v = ctx.picked[id];
        if (v === undefined) return { res: null, fb: '<span class="note">先点「对照参考答案」，再自己评一下～</span>' };
        if (v === "1") return { res: true, fb: '<span class="good">✓ 自评：答对了</span>' };
        if (v === "0.5") return { res: "half", fb: '<span class="note">◐ 自评：答得不全 —— 对照上面的要点，把漏掉的补上。</span>' };
        return { res: false, fb: '<span class="bad">✗ 自评：没答对 —— 收进错题本，过两天再写一遍。</span>' };
      },
      摘要: it => esc(L.截断(it.q, 30)),
    },
  };

  const 题型库 = { 英语, 数学, 语文 };

  /* ================= 引擎本体 ================= */
  function init(opts) {
    opts = opts || {};
    const 题型 = typeof opts.题型 === "string" ? 题型库[opts.题型] : opts.题型;
    if (!题型) throw new Error("练习引擎.init：不认识的题型组 " + opts.题型);
    const KEY = opts.key;
    if (!KEY) throw new Error("练习引擎.init：缺 key");
    const 聚焦 = opts.跳题聚焦 !== false;

    const { 节, 全部 } = L.展开(opts.data);
    const INDEX = {}; 全部.forEach(r => { INDEX[r.id] = r; });
    const TOTAL = 全部.length;
    const 档 = L.读档(localStorage.getItem(KEY));
    const S = 档.state, picked = 档.picked;
    const ctx = { S, picked, $ };

    function H(rec) {
      const h = 题型[rec.type];
      if (!h) throw new Error(`练习引擎：题 ${rec.id} 的题型 "${rec.type}" 没有对应的渲染器`);
      return h;
    }
    const 出处 = rec => rec.setTitle + (rec.part ? " · " + rec.part : "") + ` 第 ${rec.num} 题` + (rec.item.hint ? " · 考点 " + esc(rec.item.hint) : "");
    const 摘要 = rec => { const h = H(rec), it = rec.item; return h.摘要 ? h.摘要(it) : esc(it.q || it.s || it.e || it.tpl || ""); };

    function 显示答案(id, on) {
      const rv = $("rv-" + id); if (!rv) return;
      rv.classList.toggle("show", on);
      const sb = $("sb-" + id); if (sb) sb.classList.toggle("show", on);
      const b = document.querySelector(`button[data-act="show"][data-id="${id}"]`);
      if (b) b.textContent = on ? "收起参考答案" : "对照参考答案";
    }

    function 短文(p) {
      if (!p) return "";
      const body = p.html ? p.html : (p.paras || []).map((t, i) => `<p><span class="pn">${圈数[i] || ""}</span>${esc(t)}</p>`).join("");
      return `<div class="passage"><h3>${esc(p.title || "")}</h3>${p.by ? `<div class="by">${esc(p.by)}</div>` : ""}${body}</div>`;
    }

    function 条目(rec) {
      const h = H(rec), it = rec.item, id = rec.id;
      const div = document.createElement("div");
      div.className = "item"; div.id = "it-" + id;
      const 主按钮 = h.按钮 ? h.按钮(it, id)
        : `<button data-act="one" data-id="${id}">检查</button>` +
          (it.hint ? `<button data-act="hint" data-id="${id}">提示</button>` : "") +
          `<button data-act="ans" data-id="${id}">答案</button>`;
      div.innerHTML =
        `<p class="q"><span class="n">${rec.num}.</span>${h.题干(it, id)}<span class="badge" id="bd-${id}"></span></p>` +
        (h.主体 ? h.主体(it, id) : "") +
        `<div class="row">${h.行内 ? h.行内(it, id) : ""}${主按钮}` +
          `<button class="flag" data-act="flag" data-id="${id}" title="标记这道题，之后要复习">🚩</button></div>` +
        (it.hint ? `<div class="hintbox" id="hint-${id}">💡 用 <b>${esc(it.hint)}</b> 开头</div>` : "") +
        `<div class="fb" id="fb-${id}"></div>` +
        `<div class="reveal" id="rv-${id}">${h.无前缀 ? "" : "<b>参考答案：</b>"}${h.答案(it, id)}</div>`;
      return div;
    }

    function render() {
      const app = $("app"), jump = $("jump");
      节.forEach(sec => {
        if (jump) jump.insertAdjacentHTML("beforeend", `<a href="#${sec.id}">${sec.title.split(" · ")[0]}</a>`);
        const el = document.createElement("section");
        el.className = "set"; el.id = sec.id;
        el.innerHTML = `<h2>${sec.title}</h2><p class="tip">${sec.tip}</p>
          <div class="setbar">
            <button class="primary" data-act="check" data-set="${sec.id}">检查本节</button>
            <button data-act="reveal" data-set="${sec.id}">显示本节答案</button>
            <button data-act="clear" data-set="${sec.id}">清空重做</button>
            <span class="sc" id="sc-${sec.id}"></span>
          </div>` + 短文(sec.passage);
        sec.组.forEach(g => {
          if (g.label) el.insertAdjacentHTML("beforeend", `<h3 class="part">${g.label}</h3>`);
          g.items.forEach(rec => el.appendChild(条目(rec)));
        });
        app.appendChild(el);
      });

      // 回填上次做的内容
      Object.keys(档.inputs).forEach(k => { const e = $("in-" + k); if (e) e.value = 档.inputs[k]; });
      Object.keys(档.texts).forEach(k => { const e = $("tx-" + k); if (e) e.value = 档.texts[k]; });
      Object.keys(picked).forEach(id => {
        const b = document.querySelector(`button.opt[data-id="${id}"][data-k="${picked[id]}"]`) ||
                  document.querySelector(`button.self[data-id="${id}"][data-v="${picked[id]}"]`);
        if (!b) return;
        b.classList.add("pick");
        if (b.classList.contains("self")) 显示答案(id, true);   // 上次已经自评过，答案保持展开
      });
      S.correct.forEach(id => {
        const rec = INDEX[id], el = $("it-" + id); if (!rec || !el) return;
        el.querySelectorAll("input.blank, input.ans").forEach(e => e.classList.add("good"));
        const h = H(rec);
        if (h.正确项) {
          const b = document.querySelector(`button.opt[data-id="${id}"][data-k="${h.正确项(rec.item)}"]`);
          if (b) { b.classList.remove("pick"); b.classList.add("good"); }
        }
      });
      节.forEach(sec => updateSetScore(sec.id));
      updateTotal(); 全部.forEach(r => updateMarks(r.id)); renderMistakes();
    }

    function save() {
      const inputs = {}, texts = {};
      document.querySelectorAll("input.blank, input.ans").forEach(el => { if (el.value.trim()) inputs[el.id.slice(3)] = el.value; });
      document.querySelectorAll("textarea.ans").forEach(el => { if (el.value.trim()) texts[el.id.slice(3)] = el.value; });
      localStorage.setItem(KEY, JSON.stringify(L.存档(S, { inputs, texts, picked })));
    }

    function checkOne(id) {
      const rec = INDEX[id]; if (!rec) return;
      const fb = $("fb-" + id);
      const r = H(rec).批改(rec.item, id, ctx);
      fb.className = "fb show"; fb.innerHTML = r.fb || "";
      if (L.判定(S, id, r.res)) fb.innerHTML += ' <span class="note">👏 错题订正成功！</span>';
      updateMarks(id); renderMistakes(); updateSetScore(rec.setId); updateTotal(); save();
    }

    function updateMarks(id) {
      const el = $("it-" + id), bd = $("bd-" + id); if (!el) return;
      const st = L.条目状态(S, id);
      Object.keys(st).forEach(k => el.classList.toggle(k, st[k]));
      const fbtn = document.querySelector(`button.flag[data-id="${id}"]`); if (fbtn) fbtn.classList.toggle("on", S.flag.has(id));
      const b = L.徽章(S, id); bd.className = b.cls; bd.textContent = b.text;
    }

    function renderMistakes() {
      const ids = 全部.filter(r => S.wrong.has(r.id) || S.flag.has(r.id));
      $("msum").textContent = L.错题本标题(S);
      $("mlist").innerHTML = !ids.length
        ? '<p class="empty">还没有错题 👍 做错的题会自动收进这里，点题目可以跳回去订正。</p>'
        : '<ol class="mlist">' + ids.map(r =>
            `<li>${L.错题符(S, r.id)} <a href="#it-${r.id}" data-go="${r.id}">${摘要(r)}</a>
        <span class="where">（${出处(r)}）</span></li>`).join("") + '</ol>';
      $("markStat").textContent = L.统计条(S);
      节.forEach(sec => {
        const has = sec.组.some(g => g.items.some(r => S.wrong.has(r.id) || S.flag.has(r.id)));
        $(sec.id).classList.toggle("nowrong", !has);
      });
    }
    function eachId(setId, fn) {
      const sec = 节.find(s => s.id === setId); if (!sec) return;
      sec.组.forEach(g => g.items.forEach(r => fn(r.id, r)));
    }
    function updateSetScore(setId) {
      let n = 0; eachId(setId, id => { if (S.correct.has(id)) n++; });
      const sec = 节.find(s => s.id === setId);
      $("sc-" + setId).textContent = L.本节分(n, sec.总数);
    }
    function updateTotal() {
      $("totalTxt").textContent = `${S.correct.size} / ${TOTAL} 题答对`;
      $("totalBar").style.width = (TOTAL ? S.correct.size / TOTAL * 100 : 0) + "%";
    }
    function clearItem(id) {
      const el = $("it-" + id); if (!el) return;
      delete picked[id];
      el.querySelectorAll("button.opt").forEach(b => { b.className = "opt"; });
      el.querySelectorAll("button.self").forEach(b => { b.className = "self"; });
      el.querySelectorAll("input.blank").forEach(e => { e.value = ""; e.className = "blank"; });
      el.querySelectorAll("input.ans").forEach(e => { e.value = ""; e.className = "ans"; });
      el.querySelectorAll("textarea.ans").forEach(e => { e.value = ""; });
      $("fb-" + id).className = "fb";
      显示答案(id, false);
      const hb = $("hint-" + id); if (hb) hb.classList.remove("show");
      S.correct.delete(id); S.half.delete(id);
    }
    function flash(id) {
      const el = $("it-" + id); if (!el) return;
      document.body.classList.remove("only-wrong");
      $("btnOnlyWrong").textContent = "只看错题 🔍";
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add("flash"); setTimeout(() => el.classList.remove("flash"), 1200);
      if (聚焦) { const f = el.querySelector("input"); if (f) setTimeout(() => f.focus(), 400); }
    }

    document.addEventListener("click", e => {
      const go = e.target.closest("a[data-go]"); if (go) { flash(go.dataset.go); return; }
      const b = e.target.closest("button"); if (!b) return;
      const act = b.dataset.act, id = b.dataset.id;
      if (!act) return;
      if (act === "pick") {
        picked[id] = +b.dataset.k;
        document.querySelectorAll(`button.opt[data-id="${id}"]`).forEach(x => { x.className = "opt"; });
        b.classList.add("pick"); save();
        if (!H(INDEX[id]).选后不判) checkOne(id);
      }
      if (act === "self") {
        picked[id] = b.dataset.v;
        document.querySelectorAll(`button.self[data-id="${id}"]`).forEach(x => { x.className = "self"; });
        b.classList.add("pick"); save(); checkOne(id);
      }
      if (act === "show" || act === "ans") 显示答案(id, !$("rv-" + id).classList.contains("show"));
      if (act === "hint") $("hint-" + id).classList.toggle("show");
      if (act === "one") checkOne(id);
      if (act === "flag") { S.flag.has(id) ? S.flag.delete(id) : S.flag.add(id); updateMarks(id); renderMistakes(); save(); }
      if (act === "check") eachId(b.dataset.set, x => checkOne(x));
      if (act === "reveal") {
        const on = b.textContent.indexOf("显示") > -1;
        eachId(b.dataset.set, x => 显示答案(x, on));
        b.textContent = on ? "隐藏本节答案" : "显示本节答案";
      }
      if (act === "clear") {
        eachId(b.dataset.set, x => { clearItem(x); updateMarks(x); });
        updateSetScore(b.dataset.set); updateTotal(); renderMistakes(); save();
      }
    });
    document.addEventListener("keydown", e => {
      if (e.key !== "Enter") return;
      const t = e.target;
      if (t.classList.contains("blank")) {
        // 回车：还有下一个空就跳过去，没有了就批改这题
        const cut = t.id.lastIndexOf("-"), id = t.id.slice(3, cut), k = +t.id.slice(cut + 1);
        const next = $(`in-${id}-${k + 1}`);
        if (next) next.focus(); else checkOne(id);
      } else if (t.tagName === "INPUT" && t.classList.contains("ans")) {
        checkOne(t.id.slice(3));
      }
    });
    document.addEventListener("input", e => {
      const c = e.target.classList;
      if (c.contains("blank") || c.contains("ans")) save();
    });
    $("btnOnlyWrong").addEventListener("click", function () {
      const on = document.body.classList.toggle("only-wrong");
      this.textContent = on ? "显示全部题目 ↩" : "只看错题 🔍";
      if (on) $("mbox").open = false;
    });
    $("btnRedo").addEventListener("click", () => {
      const ids = [...S.wrong];
      if (!ids.length) { alert("现在没有错题，太棒了 🎉"); return; }
      ids.forEach(id => { clearItem(id); updateMarks(id); });
      节.forEach(sec => updateSetScore(sec.id)); updateTotal(); renderMistakes(); save(); flash(ids[0]);
    });
    $("btnClearMarks").addEventListener("click", () => {
      if (!confirm("清除所有错题记录和🚩标记？（已填的答案会保留）")) return;
      [...S.wrong, ...S.fixed, ...S.flag, ...S.half].forEach(id => {
        S.wrong.delete(id); S.fixed.delete(id); S.flag.delete(id); S.half.delete(id); updateMarks(id);
      });
      renderMistakes(); save();
    });

    render();
    return { checkOne, save, state: S, INDEX, 节 };
  }

  const api = { init, 题型: 题型库 };
  root.练习引擎 = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : this);
