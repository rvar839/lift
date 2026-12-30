/* Lift: every screen. Data and maths live in core.js.
   The whole app is three taps deep: an area, an exercise, a set. */
(function () {
  'use strict';
  const L = window.Lift, S = L.S;
  const root = document.getElementById('app');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  const svg = d => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = {
    home: svg('<path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z"/>'),
    trend: svg('<path d="M4 17l5-5 4 3 7-8"/><path d="M15 7h5v5"/>'),
    clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    minus: svg('<path d="M5 12h14"/>'),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    x: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
    left: svg('<path d="M15 5l-7 7 7 7"/>'),
    right: svg('<path d="M9 5l7 7-7 7"/>'),
    up: svg('<path d="M12 19V6M6 11l6-6 6 6"/>'),
    more: svg('<circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/>'),
    search: svg('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>')
  };

  const U = {
    tab: 'today', layers: [], pview: 'areas', rest: null, toast: null, pendingRender: false,
    auth: { mode: 'in', busy: false, error: '', status: null, username: '' }
  };
  const top = () => U.layers[U.layers.length - 1];
  const below = () => U.layers[U.layers.length - 2];
  const unit = () => L.P().unit;

  // ---------- layers (pages and sheets stack; the browser back gesture closes the top one) ----------
  function open(layer) {
    layer.fresh = true;
    U.layers.push(layer);
    history.pushState({ d: U.layers.length }, '');
    render();
  }
  function back(n) {
    n = Math.min(n || 1, U.layers.length);
    if (n > 0) history.go(-n);
  }
  addEventListener('popstate', e => {
    U.layers.splice(Math.min(U.layers.length, (e.state && e.state.d) || 0));
    render();
  });
  function swap(l, next) {
    Object.keys(l).forEach(k => delete l[k]);
    Object.assign(l, next, { fresh: true });
    render();
  }
  function toast(msg) {
    U.toast = msg;
    const el = document.getElementById('toast');
    if (el) { el.textContent = msg; el.hidden = false; }
    clearTimeout(toast.t);
    toast.t = setTimeout(() => { U.toast = null; const x = document.getElementById('toast'); if (x) x.hidden = true; }, 2200);
  }

  // ---------- render ----------
  const CH = {}; let chN = 0;
  function render() {
    U.pendingRender = false;
    const keep = {};
    root.querySelectorAll('[data-scroll]').forEach(el => { keep[el.dataset.scroll] = el.scrollTop; });
    for (const k in CH) delete CH[k];
    chN = 0;
    if (!S.session) { root.innerHTML = viewAuth(); return; }
    let html = `<div class="tabview"><main class="scroll" data-scroll="tab-${U.tab}">${TABS[U.tab]()}</main>${tabBar()}</div>`;
    U.layers.forEach((l, i) => { html += layerHtml(l, i); });
    html += `<div id="toast" class="toast" role="status" ${U.toast ? '' : 'hidden'}>${esc(U.toast || '')}</div>`;
    root.innerHTML = html;
    root.querySelectorAll('[data-scroll]').forEach(el => { if (keep[el.dataset.scroll]) el.scrollTop = keep[el.dataset.scroll]; });
    U.layers.forEach(l => { l.fresh = false; l.flash = false; });
    tick();
  }
  function layerHtml(l, i) {
    const z = `style="z-index:${20 + i}"`, enter = l.fresh ? ' enter' : '';
    if (l.k === 'page') return `<div class="layer page${enter}" ${z}>${PAGES[l.name](l, i)}</div>`;
    return `<div class="layer sheet-wrap${enter}" ${z}><div class="scrim" data-a="back"></div>
      <div class="sheet${l.tall ? ' tall' : ''}" role="dialog" aria-modal="true">${SHEETS[l.name](l, i)}</div></div>`;
  }
  const sheetHead = t => `<header class="sheet-head"><h2>${esc(t)}</h2><button class="icon" data-a="back" aria-label="Close">${I.x}</button></header>`;
  const pageHead = (t, right) => `<header class="bar"><button class="icon" data-a="back" aria-label="Back">${I.left}</button><div class="bar-t">${esc(t || '')}</div><div class="bar-r">${right || ''}</div></header>`;
  const seg = (opts, cur, action) => `<div class="seg">${opts.map(([v, label]) =>
    `<button data-a="${action}" data-v="${esc(v)}" class="${String(v) === String(cur) ? 'on' : ''}" aria-pressed="${String(v) === String(cur)}">${esc(label)}</button>`).join('')}</div>`;
  const stepper = (label, key, val, note) => `<div class="row"><span class="row-l"><b>${esc(label)}</b>${note ? `<small>${esc(note)}</small>` : ''}</span>
    <span class="stepper"><button data-a="step" data-k="${esc(key)}" data-d="-1" aria-label="Less">−</button><b class="num">${esc(val)}</b><button data-a="step" data-k="${esc(key)}" data-d="1" aria-label="More">+</button></span></div>`;
  const tickMark = `<i class="tick">${I.check}</i>`, chev = `<span class="chev">${I.right}</span>`;

  // ---------- chart ----------
  function niceStep(range) {
    const raw = Math.max(range, 1e-9) / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
  }
  // One series over time. Thin ink line, the latest point marked in the accent colour.
  function lineChart(pts, fmt) {
    const w = 340, h = 170, x0 = 8, x1 = 292, y0 = 14, y1 = 140;
    const vs = pts.map(p => p.v);
    let lo = Math.min(...vs), hi = Math.max(...vs);
    const pad = (hi - lo) * 0.18 || hi * 0.06 || 1;
    lo = Math.max(0, lo - pad); hi = hi + pad;
    const t0 = pts[0].t, t1 = pts[pts.length - 1].t;
    const X = t => t1 === t0 ? (x0 + x1) / 2 : x0 + (t - t0) / (t1 - t0) * (x1 - x0);
    const Yv = v => y1 - (v - lo) / (hi - lo) * (y1 - y0);
    const id = 'c' + (chN++);
    const P = pts.map(p => ({ x: X(p.t), y: Yv(p.v), label: fmt(p.v), sub: L.fmtDate(p.t) }));
    CH[id] = { w, pts: P };
    const path = P.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');
    const last = P[P.length - 1];
    const stepV = niceStep(hi - lo), ticks = [];
    for (let v = Math.ceil(lo / stepV) * stepV; v <= hi + 1e-9; v += stepV) ticks.push(v);
    const grid = ticks.map(v => `<line class="grid" x1="${x0}" x2="${x1 + 8}" y1="${Yv(v)}" y2="${Yv(v)}"/><text class="axis" x="${x1 + 14}" y="${Yv(v) + 4}">${L.fmtW(Math.round(v * 10) / 10)}</text>`).join('');
    return `<div class="chart" data-chart="${id}">
      <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Line chart, ${pts.length} sessions, latest ${esc(last.label)}">
        ${grid}
        ${P.length > 1 ? `<path class="area" d="${path}L${last.x.toFixed(1)} ${y1}L${P[0].x.toFixed(1)} ${y1}Z"/><path class="line" d="${path}"/>` : ''}
        ${P.length <= 40 ? P.slice(0, -1).map(p => `<circle class="pt" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="2.6"/>`).join('') : ''}
        <line class="cursor" x1="0" x2="0" y1="${y0 - 6}" y2="${y1}" visibility="hidden"/>
        <circle class="last" cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="5"/>
        <text class="axis" x="${x0}" y="${h - 6}">${L.fmtDate(t0)}</text>
        ${t1 !== t0 ? `<text class="axis" x="${x1}" y="${h - 6}" text-anchor="end">${L.fmtDate(t1)}</text>` : ''}
      </svg><div class="tip" hidden></div></div>`;
  }
  function chartPoint(e) {
    const el = e.target.closest && e.target.closest('.chart');
    if (!el) return;
    const c = CH[el.dataset.chart]; if (!c || !c.pts.length) return;
    const r = el.getBoundingClientRect(), vx = (e.clientX - r.left) / r.width * c.w;
    let best = c.pts[0];
    for (const p of c.pts) if (Math.abs(p.x - vx) < Math.abs(best.x - vx)) best = p;
    const cur = el.querySelector('.cursor'), tip = el.querySelector('.tip');
    cur.setAttribute('x1', best.x); cur.setAttribute('x2', best.x); cur.setAttribute('visibility', 'visible');
    tip.innerHTML = `<b>${esc(best.label)}</b><span>${esc(best.sub || '')}</span>`;
    tip.hidden = false;
    tip.style.left = Math.min(Math.max(best.x / c.w * 100, 16), 84) + '%';
    clearTimeout(el._t);
    el._t = setTimeout(() => { tip.hidden = true; cur.setAttribute('visibility', 'hidden'); }, 2600);
  }
  root.addEventListener('pointerdown', chartPoint);
  root.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.pressure > 0) chartPoint(e); });

  // ---------- sign in ----------
  const AUTH_ERR = {
    invalid: "That username and password don't match.",
    locked: 'Too many tries. Wait 15 minutes, then try again.',
    taken: 'That username is taken. Pick another.',
    bad_invite: "That invite code isn't right. Your partner can find it in their profile.",
    closed: 'Both accounts are already set up. Sign in instead.',
    bad_username: 'Use 3 to 24 letters, numbers, dots or dashes for the username.',
    network: "Can't reach the server. Check your connection and try again."
  };
  function viewAuth() {
    const a = U.auth, st = a.status, create = a.mode === 'up';
    const canCreate = !st || st.open;
    return `<div class="auth"><div class="auth-in">
      <h1 class="wordmark">Lift</h1>
      <p class="auth-tag">Pick an area. Beat last time.</p>
      ${canCreate ? seg([['in', 'Sign in'], ['up', 'Create account']], a.mode, 'auth-mode') : ''}
      <form data-s="auth" autocomplete="on" novalidate>
        <label class="field"><span>Username</span>
          <input name="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="24" value="${esc(a.username)}"></label>
        <label class="field"><span>Password</span>
          <input name="password" type="password" autocomplete="${create ? 'new-password' : 'current-password'}"></label>
        ${create && st && st.invite_required ? `<label class="field"><span>Invite code</span>
          <input name="invite" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="From your training partner"></label>` : ''}
        ${a.error ? `<p class="error" role="alert">${esc(a.error)}</p>` : ''}
        <button class="btn primary" ${a.busy ? 'disabled' : ''}>${a.busy ? 'One moment' : create ? 'Create account' : 'Sign in'}</button>
      </form>
      ${create ? '<p class="fine">Choose a password of 8 or more characters and let your iPhone save it. There is no reset by email.</p>' : ''}
    </div></div>`;
  }
  function loadStatus() {
    L.status().then(st => {
      U.auth.status = st;
      if (st.open && !st.invite_required && !U.auth.username) U.auth.mode = 'up';
      if (!st.open) U.auth.mode = 'in';
      const el = document.activeElement;
      if (!S.session && !(el && el.tagName === 'INPUT' && el.value)) render();
    }).catch(() => {});
  }

  function tabBar() {
    return `<nav class="tabbar" aria-label="Sections">${[['today', 'Today', I.home], ['progress', 'Progress', I.trend], ['history', 'History', I.clock]]
      .map(([id, label, icon]) => `<button class="tab${U.tab === id ? ' on' : ''}" data-a="tab" data-v="${id}" ${U.tab === id ? 'aria-current="page"' : ''}>${icon}<span>${label}</span></button>`).join('')}</nav>`;
  }

  // ---------- Today: the areas to train. Tap one. ----------
  const areaRow = x => `<button class="row big${x.today ? ' done' : ''}" data-a="open-area" data-id="${x.id}">
    <span class="row-l"><b>${x.a.name}</b><small>${x.today ? plural(x.today, 'set') + ' today' : x.t ? L.fmtAgo(x.t) : 'Not trained yet'}</small></span>${x.today ? tickMark : chev}</button>`;
  const meter = (pct, text) => `<span class="mbar"><i class="${pct >= 100 ? 'hit' : ''}" style="width:${Math.min(100, pct)}%"></i></span><small>${text}</small>`;
  function viewToday() {
    const p = L.P(), b = L.board(), d = new Date(), ids = L.cue();
    b.rows.forEach(x => { if (x.today && !ids.includes(x.id)) ids.push(x.id); });
    const pct = Math.round(b.score * 100);
    return `<header class="top"><span class="top-date">${L.DAYS_LONG[d.getDay()]}, ${L.MONTHS_LONG[d.getMonth()]} ${d.getDate()}</span>
        <button class="avatar" data-a="profile" aria-label="Profile and settings">${esc((p.name || S.session.user.username).charAt(0).toUpperCase())}</button></header>
      <h1 class="title">Today</h1>
      ${ids.length ? `<div class="list">${ids.map(id => areaRow(b.by[id])).join('')}</div>` : '<p class="note">Every area is on target or recovering. Pick any area, or rest.</p>'}
      <button class="more" data-a="open-areas"><span>All areas</span>${I.right}</button>
      <button class="meter" data-a="tab" data-v="progress">${meter(pct, `<b class="num">${pct}%</b> of your priority sets, last 7 days`)}</button>`;
  }

  // ---------- Progress ----------
  const valText = (v, mode) => mode === 'reps' ? plural(Math.round(v), 'rep') : `${L.fmtInt(v)} ${unit()}`;
  function deltaTag(d, mode) {
    const r = Math.round(d);
    if (!r) return '<span class="delta flat">Same</span>';
    return `<span class="delta ${r > 0 ? 'up' : 'down'}">${r > 0 ? '+' : '−'}${L.fmtInt(Math.abs(r))}${mode === 'reps' ? '' : ' ' + unit()}</span>`;
  }
  function viewProgress() {
    const b = L.board(), pct = Math.round(b.score * 100);
    let body;
    if (U.pview === 'areas') {
      const rows = b.rows.slice().sort((x, y) => y.pr - x.pr);
      body = `<div class="list">${rows.map(x => `<button class="row prow" data-a="open-area" data-id="${x.id}">
          <span class="rank num">${x.rank || ''}</span>
          <span class="row-l"><b>${x.a.name}</b><span class="mbar"><i class="${x.n >= x.tg ? 'hit' : ''}" style="width:${Math.min(100, x.n / x.tg * 100)}%"></i></span></span>
          <span class="row-r"><b class="num">${L.fmtSets(x.n)}</b><small>of ${x.tg}</small></span></button>`).join('')}</div>
        <p class="note">Sets in the last 7 days against each area's weekly target, in priority order.</p>
        <button class="btn quiet" data-a="priorities">Edit priorities</button>`;
    } else {
      const tr = L.trends(0);
      body = tr.length ? `<div class="list">${tr.map(t => `<button class="row" data-a="open-lift" data-id="${esc(t.id)}">
          <span class="row-l"><b>${esc(L.exercise(t.id).name)}</b><small>${L.AREA[t.area].name}, ${plural(t.total, 'session')}</small></span>
          <span class="row-r"><b class="num">${valText(t.last, t.mode)}</b>${t.n > 1 ? deltaTag(t.delta, t.mode) : ''}</span></button>`).join('')}</div>
        <p class="note">Best estimated one-rep max, and the change since the first session.</p>`
        : '<p class="note">Log a set and the lift shows up here with its trend.</p>';
    }
    return `<header class="top"><h1 class="title">Progress</h1></header>
      <div class="score"><b class="num">${pct}%</b>${meter(pct, 'of your priority sets, last 7 days')}</div>
      ${seg([['areas', 'Areas'], ['lifts', 'Lifts']], U.pview, 'pview')}
      ${body}`;
  }

  // ---------- History ----------
  function viewHistory() {
    const all = L.workouts().filter(w => L.stats(w).sets);
    let html = `<header class="top"><h1 class="title">History</h1></header>`;
    if (!all.length) return html + '<p class="note">Every day you train is kept here.</p>';
    let month = '';
    all.forEach(w => {
      const d = new Date(w.start), m = `${L.MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`, st = L.stats(w);
      if (m !== month) { html += `${month ? '</div>' : ''}<h3>${m}</h3><div class="list">`; month = m; }
      html += `<button class="row" data-a="open-day" data-id="${w.id}"><span class="hdate"><b class="num">${d.getDate()}</b><small>${L.DAYS[d.getDay()]}</small></span>
        <span class="row-l"><b>${esc(L.title(w))}</b><small>${plural(st.sets, 'set')}</small></span>${chev}</button>`;
    });
    return html + '</div>';
  }
  const TABS = { today: viewToday, progress: viewProgress, history: viewHistory };

  // ---------- pages ----------
  // The workout a screen is working in: a past day when one was opened from History, otherwise today.
  const ctx = l => (l.wid && S.db.workouts[l.wid] && !S.db.workouts[l.wid].del) ? S.db.workouts[l.wid] : (L.todayWorkout() || L.blank());
  function exRow(e, w, area) {
    const mine = L.entryOf(w, e.id, area), last = L.lastSession(e.id, w);
    return `<button class="row big${mine ? ' done' : ''}" data-a="open-ex" data-id="${esc(e.id)}" data-area="${area}">
      <span class="row-l"><b>${esc(e.name)}</b><small>${mine ? esc(L.setsText(mine.sets)) + ' today' : last ? 'Last ' + esc(L.setsText(last.sets)) : 'New'}</small></span>${mine ? tickMark : chev}</button>`;
  }
  // Which of the logged sets is a record, if any
  function prSet(e, id, w) {
    const bb = L.bestBefore(id, w);
    if (!bb.n) return -1;
    const p = unit(); let best = bb.best, at = -1;
    e.sets.forEach((s, i) => {
      const wt = L.conv(s.w || 0, w.unit || p, p), v = bb.mode === 'reps' && !wt ? s.r : L.e1rm(wt, s.r);
      if (v > best + 1e-6) { best = v; at = i; }
    });
    return at;
  }

  const PAGES = {
    areas(l, i) {
      const b = L.board();
      return `${pageHead('')}<main class="scroll" data-scroll="L${i}"><h1 class="title">All areas</h1>
        ${L.REGIONS.map(r => `<h3>${r.name}</h3><div class="list">${L.AREAS.filter(a => a.region === r.id).map(a => areaRow(b.by[a.id])).join('')}</div>`).join('')}</main>`;
    },

    // An area: two exercises to pick from, and the ones already done today.
    area(l, i) {
      const x = L.board().by[l.id], a = x.a, w = ctx(l);
      const done = (w.ex || []).filter(e => L.entryArea(e) === a.id).map(e => L.exercise(e.id));
      const sug = L.areaExercises(a.id, w).filter(e => !done.some(d => d.id === e.id)).slice(0, 2);
      return `${pageHead('')}<main class="scroll" data-scroll="L${i}"><h1 class="title">${a.name}</h1>
        <p class="lede">${esc(a.cue)}</p>
        <div class="list">${done.concat(sug).map(e => exRow(e, w, a.id)).join('')}</div>
        <button class="more" data-a="pick" data-id="${a.id}"><span>Another exercise, or your own</span>${I.right}</button>
        <div class="meter">${meter(x.n / x.tg * 100, `<b class="num">${L.fmtSets(x.n)}</b> of ${x.tg} sets, last 7 days`)}</div></main>`;
    },

    // An exercise: what you did last time, what to do now, and one button.
    ex(l, i) {
      const ex = L.exercise(l.id), w = ctx(l), u = w.unit || unit(), past = L.startOfDay(w.start) !== L.today0();
      const e = L.entryOf(w, l.id, l.area), sets = e ? e.sets : [], n = sets.length;
      const plan = L.planFor(l.id, w), goal = plan.sets.length, pv = plan.prev && plan.prev[n], pr = e ? prSet(e, l.id, w) : -1;
      if (l.w === undefined) {
        const t = plan.sets[n], prev = sets[n - 1];
        l.w = prev ? prev.w : t ? t.w : null;
        l.r = t && !(prev && prev.w !== t.w) ? t.r : prev ? prev.r : plan.lo;
      }
      const dial = (f, val, label, mode) => `<div class="dial"><button data-a="bump" data-f="${f}" data-d="-1" aria-label="Less ${label}">${I.minus}</button>
        <label><input class="num" data-i="draft" data-f="${f}" inputmode="${mode}" enterkeyhint="done" value="${val == null ? '' : val}" style="width:${wch(val)}" placeholder="0" aria-label="${label}"><span>${label}</span></label>
        <button data-a="bump" data-f="${f}" data-d="1" aria-label="More ${label}">${I.plus}</button></div>`;
      return `${pageHead(L.AREA[l.area].name, `<button class="icon" data-a="ex-menu" aria-label="Options">${I.more}</button>`)}
        <main class="scroll" data-scroll="L${i}"><h1 class="title sm">${esc(ex.name)}</h1>
        <dl class="brief">${plan.last ? `<div><dt>Last</dt><dd class="num">${esc(plan.lastText)}${plan.prev.some(s => s.w) ? ' ' + u : ''}</dd></div>` : ''}
          <div class="${plan.state}"><dt>${past ? 'Goal' : 'Today'}</dt><dd>${esc(plan.today)}</dd></div></dl>
        ${n ? `<ol class="logged">${sets.map((s, si) => {
          const vs = plan.prev ? L.setVs(s, plan.prev[si]) : null;
          return `<li class="${l.flash && si === n - 1 ? 'new' : ''}"><span class="num">${si + 1}</span><b class="num">${s.w ? `${L.fmtW(s.w)} × ${s.r}` : plural(s.r, 'rep')}</b>
            ${pr === si ? '<em class="tag">Record</em>' : vs === 1 ? `<i class="beat" aria-label="Beat last time">${I.up}</i>` : ''}
            <button class="icon sm" data-a="set-del" data-s="${si}" aria-label="Delete set ${si + 1}">${I.x}</button></li>`;
        }).join('')}</ol>` : ''}
        <section class="next"><div class="next-h"><b>Set ${n + 1}</b>${pv ? `<span class="num">Last ${pv.w ? `${L.fmtW(pv.w)} × ${pv.r}` : plural(pv.r, 'rep')}</span>` : ''}</div>
          ${dial('w', l.w, ex.eq === 'bodyweight' ? '+' + u : u, 'decimal')}${dial('r', l.r, 'reps', 'numeric')}
          <button class="btn ${n >= goal ? 'quiet' : 'primary'}" data-a="log">Log set ${n + 1}</button>
          ${n ? `<button class="btn ${n >= goal ? 'primary' : 'plain'}" data-a="back">Done</button>` : ''}
          ${U.rest && !past ? `<button class="rest" id="rest" data-a="rest-skip">Rest <b class="num" id="rest-t">${L.fmtClock(U.rest.end - Date.now() + 999)}</b></button>` : ''}</section></main>`;
    },

    lift(l, i) {
      const ex = L.exercise(l.id), arr = L.sessions(l.id), mode = arr.mode || 'load';
      let body = '<p class="note">Not logged yet.</p>';
      if (arr.length) {
        const pts = arr.map(s => ({ t: s.t, v: s.best })), first = pts[0], last = pts[pts.length - 1];
        body = `<div class="score"><b class="num">${valText(last.v, mode)}</b><small>${mode === 'reps' ? 'best set' : 'estimated one-rep max'}${pts.length > 1 ? `, ${deltaTag(last.v - first.v, mode)} since ${L.fmtDate(first.t)}` : ''}</small></div>
          <div class="card">${lineChart(pts, v => valText(v, mode))}</div>
          <h3>Sessions</h3><div class="list">${arr.slice().reverse().slice(0, 40).map(s => `<button class="row" data-a="open-day" data-id="${s.wid}">
            <span class="row-l"><b>${L.fmtDate(s.t)}</b></span><span class="row-r wide"><b class="num">${esc(L.setsText(s.sets))}</b></span></button>`).join('')}</div>`;
      }
      return `${pageHead(L.AREA[ex.area].name)}<main class="scroll" data-scroll="L${i}"><h1 class="title sm">${esc(ex.name)}</h1>${body}</main>`;
    },

    day(l, i) {
      const w = S.db.workouts[l.id];
      if (!w || w.del) return `${pageHead('')}<main class="scroll"><p class="note">This day was deleted.</p></main>`;
      const st = L.stats(w), d = new Date(w.start), u = w.unit || unit();
      return `${pageHead('')}<main class="scroll" data-scroll="L${i}"><h1 class="title sm">${L.DAYS_LONG[d.getDay()]}, ${L.fmtDate(w.start)}</h1>
        <p class="lede">${plural(st.sets, 'set')}. Tap an exercise to change it.</p>
        <div class="list">${(w.ex || []).filter(e => e.sets.length).map(e => `<button class="row big" data-a="open-ex" data-id="${esc(e.id)}" data-area="${L.entryArea(e)}" data-wid="${w.id}">
          <span class="row-l"><b>${esc(L.exercise(e.id).name)}</b><small>${L.AREA[L.entryArea(e)].name}, ${esc(L.setsText(e.sets))}${e.sets.some(s => s.w) ? ' ' + u : ''}</small></span>${chev}</button>`).join('')}</div>
        <button class="btn danger-quiet" data-a="ask-delete" data-id="${w.id}">Delete this day</button></main>`;
    }
  };

  // ---------- sheets ----------
  const guessEq = name => {
    const n = ' ' + name.toLowerCase() + ' ';
    return /dumbbell| db /.test(n) ? 'dumbbell' : /cable|rope/.test(n) ? 'cable' : /barbell| bar | ez/.test(n) ? 'barbell' : /machine|smith/.test(n) ? 'machine' : /band/.test(n) ? 'band' : 'other';
  };
  function pickList(l) {
    const w = L.todayWorkout() || L.blank(), q = l.q.trim().toLowerCase();
    const row = (e, other) => { const ls = L.lastSession(e.id, w); return `<button class="row" data-a="pick-go" data-id="${esc(e.id)}">
      <span class="row-l"><b>${esc(e.name)}</b><small>${ls ? 'Last ' + esc(L.setsText(ls.sets)) : other ? L.AREA[e.area].name : 'New'}</small></span>${chev}</button>`; };
    const here = L.areaExercises(l.area, w).filter(e => !q || e.name.toLowerCase().includes(q));
    const others = q ? L.allExercises().filter(e => e.area !== l.area && e.name.toLowerCase().includes(q)).slice(0, 10) : [];
    const exact = q && here.concat(others).some(e => e.name.toLowerCase() === q);
    return (q && !exact ? `<button class="btn primary" data-a="new-ex">Add “${esc(l.q.trim())}”</button>` : '')
      + (here.length ? `<div class="list">${here.map(e => row(e)).join('')}</div>` : '')
      + (others.length ? `<h3>Other areas</h3><div class="list">${others.map(e => row(e, true)).join('')}</div>` : '');
  }

  const SHEETS = {
    picker(l, i) {
      return `${sheetHead(L.AREA[l.area].name)}
        <form class="sheet-fixed" data-s="pickq"><label class="search">${I.search}<input type="search" data-i="q" value="${esc(l.q)}" placeholder="Search, or type your own" autocorrect="off" autocapitalize="sentences" enterkeyhint="done" aria-label="Search, or type your own exercise"></label></form>
        <div class="scroll sheet-body" data-scroll="L${i}" id="pick-list">${pickList(l)}</div>`;
    },

    exmenu(l) {
      const ex = L.exercise(l.id), [lo, hi] = L.range(l.id), own = (L.P().inc || {})[l.id] || 0;
      const steps = l.unit === 'kg' ? [[0, 'Auto'], [1, '1'], [2.5, '2.5'], [5, '5']] : [[0, 'Auto'], [2.5, '2.5'], [5, '5'], [10, '10']];
      return `${sheetHead(ex.name)}<div class="sheet-body">
        <h3>Rep range</h3>
        <div class="chips">${L.RANGES.map(r => `<button class="chip${r[0] === lo && r[1] === hi ? ' on' : ''}" data-a="set-range" data-v="${r[0]}-${r[1]}" aria-pressed="${r[0] === lo && r[1] === hi}">${r[0]} to ${r[1]}</button>`).join('')}</div>
        <p class="note">Add reps until every set reaches the top, then add weight.</p>
        <h3>Weight step, ${l.unit}</h3>${seg(steps, own, 'set-inc')}
        <div class="list"><button class="row" data-a="open-lift" data-id="${esc(l.id)}"><span class="row-l"><b>History and chart</b></span>${chev}</button>
          ${ex.link ? `<a class="row" href="${esc(ex.link)}" target="_blank" rel="noopener"><span class="row-l"><b>Watch the demo</b></span>${chev}</a>` : ''}</div></div>`;
    },

    priorities(l, i) {
      const b = L.board(), preset = !Object.keys(L.P().va || {}).length;
      return `${sheetHead('Priorities')}<div class="scroll sheet-body" data-scroll="L${i}">
        <p class="note">Score each area from 0 to 100. A higher score is cued sooner and gets more weekly sets.</p>
        ${preset ? '' : '<button class="btn quiet" data-a="va-reset">Back to the Bulk Focus ranking</button>'}
        <div class="list">${l.order.map(id => { const x = b.by[id]; return stepper(x.a.name, 'va:' + id, x.pr, `${x.tg} sets a week`); }).join('')}</div>
        </div><footer class="sheet-foot"><button class="btn primary" data-a="back">Done</button></footer>`;
    },

    profile(l, i) {
      const p = L.P(), u = S.session.user, n = L.pending(), inv = l.inv;
      const syncText = n ? `${plural(n, 'change')} waiting to sync${S.sync.state === 'offline' ? '. You are offline.' : ''}`
        : S.sync.at ? 'Everything is saved to your account.' : 'Saved on this phone.';
      let partner = '';
      if (inv && inv.partner) partner = `<h3>Training partner</h3><div class="list"><div class="row"><span class="row-l"><b>${esc(inv.partner)}</b><small>Has their own account. You can't see each other's workouts.</small></span></div></div>`;
      else if (inv && inv.code) partner = `<h3>Invite your training partner</h3><div class="card invite"><b class="num">${esc(inv.code.slice(0, 4))} ${esc(inv.code.slice(4))}</b>
        <p>They open lift.vibgen.com, choose Create account and enter this code. It works once.</p></div>`;
      return `${sheetHead('Profile')}<div class="scroll sheet-body" data-scroll="L${i}">
        <div class="list"><label class="row"><span class="row-l"><b>Name</b></span><input class="row-in" data-i="pname" value="${esc(p.name || '')}" placeholder="${esc(u.username)}" maxlength="30" aria-label="Name"></label></div>
        <h3>Training</h3><div class="list">
          <button class="row" data-a="priorities"><span class="row-l"><b>Priorities</b></span>${chev}</button>
          ${stepper('Areas a day', 'cue', p.cue)}
          ${stepper('Sets per exercise', 'sets', p.sets)}
          ${stepper('Rest timer', 'rest', p.rest ? L.fmtClock(p.rest * 1000) : 'Off')}
          <div class="row"><span class="row-l"><b>Units</b></span>${seg([['lb', 'lb'], ['kg', 'kg']], p.unit, 'unit')}</div></div>
        ${partner}
        <h3>Account</h3><div class="list">
          <div class="row"><span class="row-l"><b>${esc(u.username)}</b><small>${esc(syncText)}</small></span></div>
          <button class="row" data-a="password"><span class="row-l"><b>Change password</b></span>${chev}</button>
          <button class="row" data-a="export"><span class="row-l"><b>Export my data</b></span>${chev}</button></div>
        <button class="btn plain" data-a="ask-signout">Sign out</button></div>`;
    },

    password(l) {
      return `${sheetHead('Change password')}<form class="sheet-body" data-s="password" autocomplete="on">
        <input name="username" autocomplete="username" value="${esc(S.session.user.username)}" hidden>
        <label class="field"><span>Current password</span><input name="old" type="password" autocomplete="current-password" required></label>
        <label class="field"><span>New password</span><input name="new" type="password" autocomplete="new-password" required minlength="8"></label>
        ${l.error ? `<p class="error" role="alert">${esc(l.error)}</p>` : ''}
        <button class="btn primary" ${l.busy ? 'disabled' : ''}>${l.busy ? 'One moment' : 'Change password'}</button>
        <p class="fine">Changing it signs you out on your other devices.</p></form>`;
    },

    confirm(l) {
      return `${sheetHead(l.title)}<div class="sheet-body"><p class="note">${esc(l.body)}</p>
        <button class="btn ${l.danger ? 'danger' : 'primary'}" data-a="confirm-yes">${esc(l.cta)}</button>
        <button class="btn plain" data-a="back">Cancel</button></div>`;
    }
  };

  // ---------- actions ----------
  const byPrio = () => L.board().rows.slice().sort((x, y) => y.pr - x.pr).map(x => x.id);
  const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) || n < 0 ? null : n; };
  const openEx = (id, area, wid) => ({ k: 'page', name: 'ex', id, area, wid: wid || null });
  // the number field is exactly as wide as its digits, so the unit sits right beside it
  const wch = v => Math.max(1, String(v == null ? '' : v).length) + 0.15 + 'ch';
  const lastInput = f => [...root.querySelectorAll(`.dial input[data-f="${f}"]`)].pop();

  const A = {
    back: () => back(),
    tab: d => { U.tab = d.v; render(); const el = root.querySelector('.tabview > .scroll'); if (el) el.scrollTop = 0; },
    pview: d => { U.pview = d.v; render(); },
    'auth-mode': d => {
      const f = root.querySelector('form[data-s="auth"]');
      if (f) U.auth.username = f.elements.username.value;
      U.auth.mode = d.v; U.auth.error = ''; render();
    },
    'open-areas': () => open({ k: 'page', name: 'areas' }),
    'open-area': d => open({ k: 'page', name: 'area', id: d.id }),
    'open-ex': d => open(openEx(d.id, d.area, d.wid)),
    'open-lift': d => open({ k: 'page', name: 'lift', id: d.id }),
    'open-day': d => open({ k: 'page', name: 'day', id: d.id }),

    // choosing an exercise
    pick: d => open({ k: 'sheet', name: 'picker', tall: true, area: d.id, q: '' }),
    'pick-go': d => { const l = top(); swap(l, openEx(d.id, l.area)); },
    'new-ex': () => {
      const l = top(), name = l.q.trim();
      if (!name) return;
      const e = L.addCustom(name.charAt(0).toUpperCase() + name.slice(1), l.area, guessEq(name));
      swap(l, openEx(e.id, l.area));
    },

    // logging
    bump: d => {
      const l = top(), n = Number(d.d);
      if (d.f === 'w') {
        const cur = Number(l.w) || 0, st = L.step(l.id, ctx(l).unit || unit(), n > 0 ? cur : cur - 0.01);
        l.w = Math.max(0, Math.round((cur + n * st) * 100) / 100) || null;
      } else l.r = Math.max(1, (Number(l.r) || 0) + n);
      const inp = lastInput(d.f);
      if (inp) { inp.value = l[d.f] == null ? '' : l[d.f]; inp.style.width = wch(l[d.f]); }
    },
    log: () => {
      const l = top(), r = Math.round(Number(l.r) || 0);
      if (!(r > 0)) { toast('Enter the reps'); const inp = lastInput('r'); if (inp) inp.focus(); return; }
      const w = L.logSet(l.wid, l.id, l.area, Number(l.w) || 0, r), rest = L.P().rest;
      l.w = l.r = undefined; l.flash = true;
      U.rest = rest > 0 && L.startOfDay(w.start) === L.today0() ? { end: Date.now() + rest * 1000 } : null;
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      render();
    },
    'set-del': d => {
      const l = top(), w = ctx(l);
      L.removeSet(w.id, l.id, l.area, Number(d.s));
      l.w = l.r = undefined;
      if (l.wid && S.db.workouts[l.wid].del) return back(2);
      render();
    },
    'rest-skip': () => { U.rest = null; const r = document.getElementById('rest'); if (r) r.remove(); },
    'ex-menu': () => { const l = top(); open({ k: 'sheet', name: 'exmenu', id: l.id, unit: ctx(l).unit || unit() }); },
    'set-range': d => {
      const p = L.P(), l = top(), under = below();
      p.rr = p.rr || {}; p.rr[l.id] = d.v.split('-').map(Number);
      if (under) under.w = under.r = undefined;
      L.touchProfile(); render();
    },
    'set-inc': d => {
      const p = L.P(), v = Number(d.v), id = top().id;
      p.inc = p.inc || {};
      if (v) p.inc[id] = v; else delete p.inc[id];
      L.touchProfile(); render();
    },
    'ask-delete': d => open({ k: 'sheet', name: 'confirm', title: 'Delete this day?', body: 'Its sets come out of your history and charts. This cannot be undone.', cta: 'Delete', danger: true,
      fn: () => { L.removeWorkout(d.id); toast('Deleted'); back(2); } }),
    'confirm-yes': () => top().fn(),

    // settings
    profile: () => {
      const l = { k: 'sheet', name: 'profile', tall: true, inv: null };
      open(l);
      L.invite().then(r => { if (r.ok && U.layers.includes(l)) { l.inv = r; if (top() === l) render(); } }).catch(() => {});
    },
    priorities: () => open({ k: 'sheet', name: 'priorities', tall: true, order: byPrio() }),
    'va-reset': () => { L.P().va = {}; L.touchProfile(); top().order = byPrio(); render(); },
    unit: d => { L.P().unit = d.v; L.touchProfile(); render(); },
    step: d => {
      const p = L.P(), n = Number(d.d), clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
      if (d.k.startsWith('va:')) {
        const id = d.k.slice(3), v = clamp(Math.round((L.prio(id) + n * 5) / 5) * 5, 0, 100);
        p.va = p.va || {};
        if (v === L.AREA[id].va) delete p.va[id]; else p.va[id] = v;
      } else if (d.k === 'sets') p.sets = clamp(p.sets + n, 1, 8);
      else if (d.k === 'cue') p.cue = clamp(p.cue + n, 2, 12);
      else if (d.k === 'rest') p.rest = clamp(p.rest + n * 15, 0, 600);
      L.touchProfile(); render();
    },
    password: () => open({ k: 'sheet', name: 'password', error: '', busy: false }),
    export: async () => {
      const name = `lift-${new Date().toISOString().slice(0, 10)}.json`, blob = new Blob([L.exportData()], { type: 'application/json' });
      try {
        const file = new File([blob], name, { type: 'application/json' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; }
      } catch (e) { if (e && e.name === 'AbortError') return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    },
    'ask-signout': () => {
      const n = L.pending();
      open({ k: 'sheet', name: 'confirm', title: 'Sign out?', cta: 'Sign out',
        body: n ? `${plural(n, 'change')} ${n === 1 ? "hasn't" : "haven't"} reached your account yet. They stay on this phone and sync when you sign back in here.` : 'Your workouts are saved to your account. Sign in again any time.',
        fn: async () => { await L.signOut(); U.layers.length = 0; U.tab = 'today'; U.auth = { mode: 'in', busy: false, error: '', status: U.auth.status, username: '' }; history.replaceState({ d: 0 }, ''); render(); loadStatus(); } });
    }
  };

  // ---------- typing ----------
  const IN = {
    draft: (el, d) => { const l = top(), v = num(el.value); l[d.f] = d.f === 'r' && v != null ? Math.round(v) : v; el.style.width = wch(el.value); },
    q: el => { const l = top(); l.q = el.value; const list = document.getElementById('pick-list'); if (list) { list.innerHTML = pickList(l); list.scrollTop = 0; } },
    pname: el => { L.P().name = el.value.trim(); L.touchProfile(); }
  };
  const SUB = {
    auth: async f => {
      const a = U.auth, create = a.mode === 'up';
      const el = f.elements, username = el.username.value.trim(), password = el.password.value, inviteCode = el.invite ? el.invite.value.trim() : '';
      a.username = username; a.error = '';
      if (!/^[A-Za-z0-9_.-]{3,24}$/.test(username)) a.error = AUTH_ERR.bad_username;
      else if (!password) a.error = 'Enter your password.';
      else if (create && password.length < 8) a.error = 'Use 8 or more characters for the password.';
      else if (create && el.invite && !inviteCode) a.error = 'Enter the invite code from your training partner.';
      if (a.error) return render();
      a.busy = true; render();
      try {
        const r = create ? await L.signUp(username, password, inviteCode) : await L.signIn(username, password);
        a.busy = false;
        if (!r.ok) { a.error = AUTH_ERR[r.error] || 'Something went wrong. Try again.'; if (r.error === 'closed') loadStatus(); }
        else { a.username = ''; U.tab = 'today'; L.closeOpen(); }
      } catch (e) { a.busy = false; a.error = AUTH_ERR.network; }
      render();
    },
    // Enter in the exercise search: open the only match, or save what was typed as a new exercise
    pickq: () => {
      const l = top(), q = l.q.trim().toLowerCase();
      if (!q) return;
      const hits = L.allExercises().filter(e => e.name.toLowerCase().includes(q));
      const hit = hits.find(e => e.name.toLowerCase() === q) || (hits.length === 1 ? hits[0] : null);
      if (hit) return A['pick-go']({ id: hit.id });
      A['new-ex']();
    },
    password: async f => {
      const l = top(), o = f.elements.old.value, n = f.elements.new.value;
      if (n.length < 8) { l.error = 'Use 8 or more characters for the new password.'; return render(); }
      l.busy = true; l.error = ''; render();
      try {
        const r = await L.changePassword(o, n);
        l.busy = false;
        if (r.ok) { toast('Password changed'); return back(); }
        l.error = r.error === 'invalid' ? "The current password isn't right." : AUTH_ERR[r.error] || 'Something went wrong. Try again.';
      } catch (e) { l.busy = false; l.error = AUTH_ERR.network; }
      render();
    }
  };

  root.addEventListener('click', e => {
    const el = e.target.closest('[data-a]');
    if (!el || el.disabled) return;
    const fn = A[el.dataset.a];
    if (fn) fn(el.dataset, el, e);
  });
  root.addEventListener('input', e => { const fn = IN[e.target.dataset.i]; if (fn) fn(e.target, e.target.dataset); });
  root.addEventListener('submit', e => { e.preventDefault(); const fn = SUB[e.target.dataset.s]; if (fn) fn(e.target); });
  root.addEventListener('focusin', e => { if (e.target.matches('.dial input')) setTimeout(() => { try { e.target.select(); } catch (x) { /* ignore */ } }, 0); });
  root.addEventListener('focusout', () => setTimeout(() => {
    if (typing()) return;
    if (window.scrollY) window.scrollTo(0, 0); // iOS can leave the page shifted after the keyboard closes
    if (U.pendingRender) render();
  }, 50));
  root.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.dial input, input.row-in')) e.target.blur(); });
  const typing = () => { const el = document.activeElement; return !!el && root.contains(el) && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName); };

  // ---------- rest clock ----------
  function tick() {
    if (!U.rest) return;
    const left = U.rest.end - Date.now(), t = document.getElementById('rest-t');
    if (left <= 0) { U.rest = null; const r = document.getElementById('rest'); if (r) r.remove(); }
    else if (t) t.textContent = L.fmtClock(left + 999);
  }
  setInterval(tick, 500);

  // a new day brings a new list
  let seenDay = L.today0();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !S.session || L.today0() === seenDay) return;
    seenDay = L.today0();
    if (!typing()) render();
  });

  // ---------- start ----------
  S.onChange = what => {
    if (what === 'status') return;
    if (what === 'signed-out') { U.layers.length = 0; U.auth.error = 'You were signed out. Sign in again.'; render(); loadStatus(); return; }
    L.closeOpen();
    if (typing()) U.pendingRender = true; else render();
  };
  history.replaceState({ d: 0 }, '');
  L.boot();
  if (S.session) L.closeOpen();
  render();
  if (!S.session) loadStatus();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
