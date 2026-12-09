(function () {
  "use strict";
  const S = window.STUDY;
  const W = S.phone.w, H = S.phone.h;
  const app = document.getElementById("app");
  const bar = document.getElementById("progress");

  // ---------- parse screens ----------
  const screens = {};
  for (const [id, raw] of Object.entries(S.screens)) {
    const [name, hsRaw, shRaw, frRaw] = raw.split("|");
    const hs = (hsRaw || "").split(";").filter(Boolean).map(s => {
      const [x, y, w, h, a, d, f] = s.split(",");
      return { x: +x, y: +y, w: +w, h: +h, a, d, fixed: f === "F" };
    });
    const sh = Math.max(H, +shRaw || H);
    const fr = (frRaw || "").split(";").filter(Boolean).map(s => s.split(",").map(Number));
    const key = id.replace(":", "-");
    screens[id] = { id, name, hs, sh, fr, scroll: sh > H, img: "s_" + key + ".png", fimg: sh > H && fr.length ? "f_" + key + ".png" : null };
  }
  const preloaded = {};
  function preload(id) {
    if (!id || preloaded[id] || !screens[id]) return;
    preloaded[id] = new Image();
    preloaded[id].src = screens[id].img;
    if (screens[id].fimg) { const f = new Image(); f.src = screens[id].fimg; }
  }

  // ---------- participant + block order ----------
  const pid = Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  const result = {
    participant: pid, startedAt: new Date().toISOString(), finishedAt: null,
    completed: false, lastStep: "", taskOrder: "", statsOrder: "", device: (window.innerWidth < 820 ? "mobile" : "desktop") + " " + window.innerWidth + "x" + window.innerHeight,
    userAgent: navigator.userAgent, answers: {}, tasks: []
  };
  const flow = [];
  for (const b of S.blocks) {
    if (b.type === "abgroup") {
      const g = b.groups.map((grp, i) => ({ grp, key: b.keys ? b.keys[i] : grp[0].version }));
      if (Math.random() < 0.5) g.reverse();
      const order = g.map(x => x.key).join("");
      if (b.id === "stats_ab") result.statsOrder = order; else result.taskOrder = order;
      g.forEach(x => x.grp.forEach(item => flow.push(item)));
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
    { const cur = flow[idx]; result.lastStep = (idx + 1) + ". " + (cur.id || cur.title || cur.type); }
    window.scrollTo(0, 0);
    const b = flow[idx];
    app.innerHTML = "";
    if (b.type === "welcome" || b.type === "context") return renderInfo(b);
    if (b.type === "task") return renderTaskIntro(b);
    if (b.type === "choice") return renderChoice(b);
    if (b.type === "scale") return renderScale(b);
    if (b.type === "open") return renderOpen(b);
    if (b.type === "tree") return renderTree(b);
    if (b.type === "thanks") return renderThanks(b);
  }

  // ---------- tree test (find it in a text-only menu) ----------
  function renderTree(b) {
    const rec = { id: b.id, version: "tree", title: b.text, success: false, endedBy: "", durationMs: 0,
      clicks: 0, misclicks: 0, path: [], firstClick: null, choice: "", direct: false };
    const t0 = performance.now();
    let trail = []; let picked = null;
    const card = el("div", { class: "card" });
    app.append(card);
    function nodeAt(tr) { let n = S.tree; tr.forEach(k => n = n[k]); return n; }
    function finish(how) {
      rec.durationMs = Math.round(performance.now() - t0);
      rec.endedBy = how;
      if (how === "chosen") {
        rec.choice = trail.concat(picked).join(" > ");
        rec.success = b.correct.includes(rec.choice);
        rec.direct = rec.success && rec.misclicks === 0;
      }
      result.answers[b.id] = rec.choice || "(skipped)";
      result.tasks.push(rec); next();
    }
    function draw() {
      const n = nodeAt(trail);
      card.innerHTML = "";
      card.append(el("div", { class: "eyebrow" }, "Find it"), el("h2", {}, b.text),
        el("div", { class: "crumbs" }, ["Menu"].concat(trail).join("  ›  ")));
      const list = el("div", { class: "options tree" });
      if (trail.length) list.append(el("button", { class: "opt back", onclick: () => { rec.clicks++; rec.misclicks++; rec.path.push("‹ Back"); trail.pop(); picked = null; draw(); } }, "‹  Back"));
      Object.keys(n).forEach(k => {
        const leaf = n[k] === null;
        const row = el("button", { class: "opt" + (picked === k ? " sel" : ""), onclick: () => {
          rec.clicks++; rec.path.push(k); if (!rec.firstClick) rec.firstClick = { screen: k };
          if (leaf) { picked = k; draw(); } else { trail.push(k); picked = null; draw(); }
        } }, leaf ? el("span", { class: "dot" }) : null, el("span", { style: "flex:1" }, k), leaf ? null : el("span", { class: "chev" }, "›"));
        list.append(row);
      });
      card.append(list, el("div", { class: "actions" },
        el("button", { class: "btn secondary", onclick: () => finish("skipped") }, "I’m not sure"),
        el("button", Object.assign({ class: "btn", onclick: () => finish("chosen") }, picked ? {} : { disabled: "" }), "I’d find it here")));
    }
    draw();
  }

  // ---------- save people who leave part-way (for the drop-off rate) ----------
  let submitted = false, lastBeacon = -1;
  function sendPartial() {
    if (submitted || idx === 0 || !S.endpoint || lastBeacon === idx || !navigator.sendBeacon) return;
    lastBeacon = idx;
    try { navigator.sendBeacon(S.endpoint, new Blob([JSON.stringify(result)], { type: "text/plain;charset=utf-8" })); } catch (e) {}
  }
  window.addEventListener("pagehide", sendPartial);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") sendPartial(); });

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
    // switches people flip during this task (screen + position -> on/off)
    const flips = {};
    const togStart = (sid, h) => { const m = (S.toggles || {})[sid]; return m ? m[h.x + "," + h.y] : undefined; };
    // reaching the goal is recorded, but the task keeps going so people can look at the result and explore;
    // it ends only when they tap "I'm done" (or give up)
    function reached() { if (!rec.success) { rec.success = true; rec.goalMs = Math.round(performance.now() - t0); } }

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

    const hsEl_ = h => el("div", { class: "hs", style: `left:${h.x}px;top:${h.y}px;width:${h.w}px;height:${h.h}px`, "data-a": h.a, "data-d": h.d || "", "data-f": h.fixed ? "1" : "" });
    // One screen = a scrolling content layer (+ a fixed layer for bars that stay put, like the phone).
    function layer(id, isTop, keepScroll) {
      const s = screens[id];
      // some shortcuts are switched off for a task (e.g. "Listening stats" in the profile menu during the stats tasks)
      const blocked = (b.block && b.block[id]) || [];
      // a strip of the screen can be hidden for a task (the rows below move up to close the gap)
      const cut = (b.hide && b.hide[id]) || null, gap = cut ? cut[1] - cut[0] : 0;
      const ok = h => !blocked.includes(h.d) && !(cut && !h.fixed && h.y >= cut[0] && h.y < cut[1]);
      const mv = h => (cut && !h.fixed && h.y >= cut[1]) ? Object.assign({}, h, { y: h.y - gap }) : h;
      const sh = s.sh - gap, scrolls = sh > H;
      const imgs = (fullH) => cut
        ? [el("div", { class: "img", style: `background-image:url('${s.img}');height:${cut[0]}px;background-size:${W}px ${fullH}px` }),
           el("div", { class: "img", style: `background-image:url('${s.img}');top:${cut[0]}px;height:${fullH - cut[1]}px;background-size:${W}px ${fullH}px;background-position:0 -${cut[1]}px` })]
        : [el("div", { class: "img", style: `background-image:url('${s.img}');height:${fullH}px;background-size:${W}px ${fullH}px` })];
      const group = el("div", { class: "group" });
      if (!scrolls && !s.fimg) {
        const L = el("div", { class: "layer", style: `transform:scale(${scale});width:${W}px;height:${H}px` }, imgs(s.sh));
        addToggles(L, id, false);
        if (isTop) s.hs.filter(ok).map(mv).forEach(h => L.append(hsEl_(h)));
        group.append(L);
        return group;
      }
      const L = el("div", { class: "layer", style: `transform:scale(${scale});width:${W}px;height:${Math.max(sh, H)}px` }, imgs(s.sh));
      addToggles(L, id, false);
      if (isTop) s.hs.filter(h => !h.fixed && ok(h)).map(mv).forEach(h => L.append(hsEl_(h)));
      const wrap = el("div", { class: "scroller", style: `width:${W * scale}px;height:${H * scale}px` },
        el("div", { style: `position:relative;width:${W * scale}px;height:${Math.max(sh, H) * scale}px` }, L));
      group.append(wrap);
      if (s.fimg) {
        const FL = el("div", { class: "layer fixed", style: `transform:scale(${scale});width:${W}px;height:${H}px` },
          el("div", { class: "img", style: `background-image:url('${s.fimg}')` }));
        addToggles(FL, id, true);
        if (isTop) s.hs.filter(h => h.fixed && ok(h)).forEach(h => FL.append(hsEl_(h)));
        group.append(FL);
      }
      // a thin scroll bar that shows while scrolling (and briefly when the screen opens), like on a phone
      const ind = el("div", { class: "scroll-ind" }); group.append(ind);
      const showInd = () => {
        const max = wrap.scrollHeight - wrap.clientHeight; if (max <= 0) return;
        const hgt = Math.max(30, wrap.clientHeight * wrap.clientHeight / wrap.scrollHeight);
        ind.style.height = hgt + "px"; ind.style.top = (wrap.scrollTop / max) * (wrap.clientHeight - hgt) + "px";
        ind.classList.add("on"); clearTimeout(ind._t); ind._t = setTimeout(() => ind.classList.remove("on"), 900);
      };
      wrap.addEventListener("scroll", showInd);
      if (isTop && !keepScroll) setTimeout(showInd, 250);
      if (keepScroll) requestAnimationFrame(() => { wrap.scrollTop = keepScroll * scale; });
      return group;
    }
    function addToggles(L, id, fixedLayer) {
      const s = screens[id];
      s.hs.forEach(h => {
        if (!!h.fixed !== fixedLayer) return;
        const k = id + "@" + h.x + "," + h.y; const start = togStart(id, h);
        if (start === undefined || flips[k] === undefined || flips[k] === !!start) return;
        L.append(el("div", { class: "tog" + (flips[k] ? " on" : ""), style: `left:${h.x}px;top:${h.y}px;width:${h.w}px;height:${h.h}px` }, el("span")));
      });
    }
    let lastBase = null;
    function scrollOf(i) { const g = viewport.children[i]; const w = g && g.querySelector(".scroller"); return w ? w.scrollTop / scale : 0; }
    function draw() {
      const keep = lastBase === base ? scrollOf(0) : 0;
      lastBase = base;
      viewport.innerHTML = "";
      viewport.append(layer(base, overlays.length === 0, keep));
      overlays.forEach((o, i) => viewport.append(layer(o, i === overlays.length - 1, 0)));
    }

    // click-and-drag scrolls with a mouse, the way a finger would on a phone
    let drag = null, dragged = false;
    viewport.addEventListener("pointerdown", e => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      const g = viewport.children[viewport.children.length - 1]; const w = g && g.querySelector(".scroller");
      drag = w ? { w, y: e.clientY, top: w.scrollTop } : null; dragged = false;
    });
    window.addEventListener("pointermove", e => {
      if (!drag) return;
      const dy = e.clientY - drag.y;
      if (Math.abs(dy) > 5) dragged = true;
      if (dragged) { drag.w.scrollTop = drag.top - dy; e.preventDefault(); }
    });
    window.addEventListener("pointerup", () => { drag = null; });
    viewport.addEventListener("click", e => {
      if (finished) return;
      if (dragged) { dragged = false; return; }   // that was a drag to scroll, not a tap
      const r = viewport.getBoundingClientRect();
      const x = (e.clientX - r.left) / scale, y = (e.clientY - r.top) / scale;
      const ts = screens[top()];
      const yc = y + scrollOf(viewport.children.length - 1);
      rec.clicks++;
      if (!rec.firstClick) rec.firstClick = { screen: ts.name, x: Math.round(x), y: Math.round(ts.scroll ? yc : y) };
      const fl = el("div", { class: "flash", style: `left:${e.clientX - r.left}px;top:${e.clientY - r.top}px` });
      viewport.append(fl); setTimeout(() => fl.remove(), 500);
      let hsEl = e.target.closest(".hs");
      // a tap on a fixed bar never reaches the content scrolled underneath it
      if (hsEl && ts.scroll && !hsEl.dataset.f && ts.fr.some(f => x >= f[0] && x <= f[0] + f[2] && y >= f[1] && y <= f[1] + f[3])) hsEl = null;
      if (!hsEl) { rec.misclicks++; return; }
      const a = hsEl.dataset.a, d = resolve(hsEl.dataset.d);
      if (a === "N" && screens[d]) { history.push(base); overlays = []; base = d; lastBase = null; visit(d); }
      else if (a === "O" && screens[d]) { overlays.push(d); visit(d); }
      else if (a === "B") { if (overlays.length) overlays.pop(); else if (history.length) { base = history.pop(); lastBase = null; visit(base); } }
      else if (a === "C") { overlays.pop(); }
      else { // state change (e.g. a switch)
        const hx = +hsEl.style.left.slice(0, -2), hy = +hsEl.style.top.slice(0, -2);
        const st = togStart(top(), { x: hx, y: hy });
        let turnedOn = true;
        if (st !== undefined) { const k = top() + "@" + hx + "," + hy; const cur = flips[k] === undefined ? !!st : flips[k]; flips[k] = !cur; turnedOn = flips[k]; draw(); }
        if (turnedOn && (b.goalTaps || []).some(g => g[0] === top() && hx === g[1] && hy === g[2])) reached();
        return;
      }
      draw();
      if (goals.has(top())) reached();
    });

    function finish(how) {
      if (finished) return;
      finished = true;
      rec.totalMs = Math.round(performance.now() - t0);
      rec.durationMs = rec.success ? rec.goalMs : rec.totalMs;   // time to reach the goal (or total time if they never did)
      rec.endedBy = how;
      result.tasks.push(rec);
      window.removeEventListener("resize", size);
      next();
    }

    window.addEventListener("resize", size);
    visit(base);
    size();
  }

  // ---------- submit ----------
  function renderThanks(b) {
    result.finishedAt = new Date().toISOString();
    result.completed = true; submitted = true;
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
