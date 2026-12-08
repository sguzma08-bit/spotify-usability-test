(function () {
  "use strict";
  const S = window.STUDY;
  const W = S.phone.w, H = S.phone.h;
  const app = document.getElementById("app");
  const bar = document.getElementById("progress");

  // ---------- parse screens ----------
  const screens = {};
  for (const [id, raw] of Object.entries(S.screens)) {
    const [name, hsRaw] = raw.split("|");
    const hs = (hsRaw || "").split(";").filter(Boolean).map(s => {
      const [x, y, w, h, a, d] = s.split(",");
      return { x: +x, y: +y, w: +w, h: +h, a, d };
    });
    screens[id] = { id, name, hs, img: "s_" + id.replace(":", "-") + ".png" };
  }
  const preloaded = {};
  function preload(id) {
    if (!id || preloaded[id] || !screens[id]) return;
    preloaded[id] = new Image();
    preloaded[id].src = screens[id].img;
  }

  // ---------- participant + block order ----------
  const pid = Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  const result = {
    participant: pid, startedAt: new Date().toISOString(), finishedAt: null,
    statsOrder: "", device: (window.innerWidth < 820 ? "mobile" : "desktop") + " " + window.innerWidth + "x" + window.innerHeight,
    userAgent: navigator.userAgent, answers: {}, tasks: []
  };
  const flow = [];
  for (const b of S.blocks) {
    if (b.type === "abgroup") {
      const g = b.groups.slice();
      if (Math.random() < 0.5) g.reverse();
      result.statsOrder = g.map(grp => grp[0].version).join("");
      g.forEach(grp => grp.forEach(x => flow.push(x)));
    } else flow.push(b);
  }
  let idx = 0;

  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === "class") n.className = v; else if (k === "html") n.innerHTML = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v);
    }
    kids.flat().forEach(k => k != null && n.append(k.nodeType ? k : document.createTextNode(k)));
    return n;
  }
  function next() { idx++; render(); }
  function setProgress() { bar.style.width = Math.round((idx / (flow.length - 1)) * 100) + "%"; }

  // ---------- renderers ----------
  function render() {
    setProgress();
    window.scrollTo(0, 0);
    const b = flow[idx];
    app.innerHTML = "";
    if (b.type === "welcome" || b.type === "context") return renderInfo(b);
    if (b.type === "task") return renderTaskIntro(b);
    if (b.type === "choice") return renderChoice(b);
    if (b.type === "scale") return renderScale(b);
    if (b.type === "open") return renderOpen(b);
    if (b.type === "thanks") return renderThanks(b);
  }

  function renderInfo(b) {
    const btn = el("button", { class: "btn", onclick: next }, b.type === "welcome" ? "Get started" : "Continue");
    app.append(el("div", { class: "card" },
      b.type === "context" ? el("div", { class: "eyebrow" }, "Before you continue") : null,
      el("h1", {}, b.title), el("p", {}, b.text), el("div", { class: "actions" }, btn)));
    if (b.type === "welcome") Object.values(screens).slice(0, 4).forEach(s => preload(s.id));
  }

  function renderChoice(b) {
    let opts = b.options.slice();
    if (b.shuffle) { const last = b.keepLast ? opts.pop() : null; shuffle(opts); if (last) opts.push(last); }
    let sel = null;
    const go = el("button", { class: "btn", disabled: "", onclick: () => { result.answers[b.id] = sel; next(); } }, "Continue");
    const list = el("div", { class: "options" }, opts.map(o => {
      const row = el("button", { class: "opt", onclick: () => { sel = o; list.querySelectorAll(".opt").forEach(x => x.classList.remove("sel")); row.classList.add("sel"); go.disabled = false; } },
        el("span", { class: "dot" }), o);
      return row;
    }));
    app.append(el("div", { class: "card" }, el("h2", {}, b.text),
      b.image ? el("img", { class: "q-img", src: b.image, alt: "Version A and Version B side by side" }) : null,
      list, el("div", { class: "actions" }, go)));
  }

  function renderScale(b) {
    let sel = null; const n = b.max - b.min + 1;
    const go = el("button", { class: "btn", disabled: "", onclick: () => { result.answers[b.id] = sel; next(); } }, "Continue");
    const grid = el("div", { class: "scale", style: "--n:" + n });
    for (let v = b.min; v <= b.max; v++) {
      const btn = el("button", { onclick: () => { sel = v; grid.querySelectorAll("button").forEach(x => x.classList.remove("sel")); btn.classList.add("sel"); go.disabled = false; } }, String(v));
      grid.append(btn);
    }
    app.append(el("div", { class: "card" }, el("h2", {}, b.text), grid,
      el("div", { class: "scale-labels" }, el("span", {}, b.minLabel), el("span", {}, b.maxLabel)),
      el("div", { class: "actions" }, go)));
  }

  function renderOpen(b) {
    const ta = el("textarea", { placeholder: "Type your answer here" });
    const go = el("button", { class: "btn", onclick: () => { result.answers[b.id] = ta.value.trim(); next(); } }, b.optional ? "Continue" : "Continue");
    if (!b.optional) { go.disabled = true; ta.addEventListener("input", () => go.disabled = !ta.value.trim()); }
    app.append(el("div", { class: "card" }, el("h2", {}, b.text), b.sub ? el("p", {}, b.sub) : null, ta,
      el("div", { class: "actions" }, go)));
  }

  // ---------- prototype task ----------
  function renderTaskIntro(b) {
    preload(b.start);
    screens[b.start].hs.forEach(h => preload(h.d));
    app.append(el("div", { class: "card" }, el("div", { class: "eyebrow" }, "Task"),
      el("h1", {}, b.title), el("p", {}, b.text),
      el("div", { class: "actions" }, el("button", { class: "btn", onclick: () => runTask(b) }, "Start task"))));
  }

  function runTask(b) {
    app.innerHTML = "";
    const alias = b.alias || {};
    const goals = new Set(b.goals);
    const rec = { id: b.id, version: b.version || "", title: b.title, success: false, endedBy: "", durationMs: 0,
      clicks: 0, misclicks: 0, path: [], firstClick: null };
    const t0 = performance.now();
    let base = alias[b.start] || b.start, overlays = [], history = [], finished = false;

    const viewport = el("div", { class: "viewport" });
    const phone = el("div", { class: "phone" }, viewport);
    const panel = el("div", { class: "task-panel" }, el("div", { class: "eyebrow" }, "Task"), el("h2", {}, b.title), el("p", {}, b.text),
      el("button", { class: "btn full", onclick: () => finish("done") }, "I’m done"),
      el("div", { style: "height:10px" }),
      el("button", { class: "btn secondary full", onclick: () => finish("gave up") }, "Give up"));
    const mbar = el("div", { class: "mobile-bar" },
      el("button", { class: "btn secondary", onclick: showSheet }, "Instructions"),
      el("button", { class: "btn", onclick: () => finish("done") }, "I’m done"));
    app.append(el("div", { class: "task" }, panel, el("div", { class: "stage" }, phone)), mbar);

    function showSheet() {
      const sh = el("div", { class: "sheet", onclick: e => { if (e.target === sh) sh.remove(); } },
        el("div", { class: "inner" }, el("div", { class: "eyebrow" }, "Task"), el("h2", {}, b.title),
          el("p", { style: "color:#5b6170;line-height:1.5" }, b.text),
          el("div", { style: "display:flex;gap:8px" },
            el("button", { class: "btn secondary", style: "flex:1", onclick: () => { sh.remove(); finish("gave up"); } }, "Give up"),
            el("button", { class: "btn", style: "flex:1", onclick: () => sh.remove() }, "Back to task"))));
      document.body.append(sh);
    }

    let scale = 1;
    function size() {
      const mobile = window.innerWidth < 820;
      const availH = window.innerHeight - (mobile ? 48 + 74 + 28 : 48 + 60);
      const availW = window.innerWidth - (mobile ? 28 : 420);
      scale = Math.max(0.35, Math.min(1, availH / H, availW / W));
      viewport.style.width = W * scale + "px";
      viewport.style.height = H * scale + "px";
      draw();
    }

    function resolve(id) { return alias[id] || id; }
    function top() { return overlays.length ? overlays[overlays.length - 1] : base; }
    function visit(id) { rec.path.push(screens[id] ? screens[id].name : id); screens[id] && screens[id].hs.forEach(h => preload(resolve(h.d))); }

    function layer(id, isTop) {
      const s = screens[id];
      const L = el("div", { class: "layer", style: `transform:scale(${scale});width:${W}px;height:${H}px` },
        el("div", { class: "img", style: `background-image:url('${s.img}')` }));
      if (isTop) s.hs.forEach(h => {
        L.append(el("div", { class: "hs", style: `left:${h.x}px;top:${h.y}px;width:${h.w}px;height:${h.h}px`, "data-a": h.a, "data-d": h.d || "" }));
      });
      return L;
    }
    function draw() {
      viewport.innerHTML = "";
      viewport.append(layer(base, overlays.length === 0));
      overlays.forEach((o, i) => viewport.append(layer(o, i === overlays.length - 1)));
    }

    viewport.addEventListener("click", e => {
      if (finished) return;
      const r = viewport.getBoundingClientRect();
      const x = (e.clientX - r.left) / scale, y = (e.clientY - r.top) / scale;
      rec.clicks++;
      if (!rec.firstClick) rec.firstClick = { screen: screens[top()].name, x: Math.round(x), y: Math.round(y) };
      const fl = el("div", { class: "flash", style: `left:${e.clientX - r.left}px;top:${e.clientY - r.top}px` });
      viewport.append(fl); setTimeout(() => fl.remove(), 500);
      const hsEl = e.target.closest(".hs");
      if (!hsEl) { rec.misclicks++; return; }
      const a = hsEl.dataset.a, d = resolve(hsEl.dataset.d);
      if (a === "N" && screens[d]) { history.push(base); overlays = []; base = d; visit(d); }
      else if (a === "O" && screens[d]) { overlays.push(d); visit(d); }
      else if (a === "B") { if (overlays.length) overlays.pop(); else if (history.length) { base = history.pop(); visit(base); } }
      else if (a === "C") { overlays.pop(); }
      else return; // state change: a hit, nothing moves
      draw();
      if (goals.has(top())) finish("goal");
    });

    function finish(how) {
      if (finished) return;
      finished = true;
      rec.durationMs = Math.round(performance.now() - t0);
      rec.success = how === "goal";
      rec.endedBy = how;
      result.tasks.push(rec);
      window.removeEventListener("resize", size);
      if (how === "goal") {
        viewport.append(el("div", { class: "done-toast" }, el("div", {}, el("span", { class: "check" }, "✓"), "Task complete")));
        setTimeout(next, 1100);
      } else next();
    }

    window.addEventListener("resize", size);
    visit(base);
    size();
  }

  // ---------- submit ----------
  function renderThanks(b) {
    result.finishedAt = new Date().toISOString();
    const status = el("p", {}, "Saving your answers…");
    app.append(el("div", { class: "card" }, el("h1", {}, b.title), status));
    try { localStorage.setItem("spotify-test-" + pid, JSON.stringify(result)); } catch (e) {}
    const payload = JSON.stringify(result);
    if (!S.endpoint) {
      status.textContent = "Thanks! (This copy of the test isn’t connected to a results sheet yet, so your answers were only saved in this browser.)";
      return;
    }
    fetch(S.endpoint, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: payload })
      .then(() => { status.textContent = b.text; })
      .catch(() => {
        status.textContent = "We couldn’t reach the results sheet. Please tap the button below to try again.";
        status.after(el("button", { class: "btn", onclick: () => { app.innerHTML = ""; renderThanks(b); } }, "Try again"));
      });
  }

  render();
})();
