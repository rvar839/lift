/* Lift: every screen. Data and numbers live in core.js.
   Three tabs: Log, Analytics, History. Logging is one form: date, exercise, weight, reps × sets. */
(function () {
  'use strict';
  const L = window.Lift, S = L.S;
  const root = document.getElementById('app');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const REPS = 8, SETS = 3; // what the form starts with

  const svg = d => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = {
    log: svg('<rect x="4" y="4" width="16" height="16" rx="4.5"/><path d="M12 8.5v7M8.5 12h7"/>'),
    bars: svg('<path d="M5 20v-6M12 20V5M19 20v-9"/>'),
    clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    x: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
    left: svg('<path d="M15 5l-7 7 7 7"/>'),
    right: svg('<path d="M9 5l7 7-7 7"/>'),
    search: svg('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>'),
    plus: svg('<path d="M12 5.5v13M5.5 12h13"/>'),
    play: svg('<path d="M9 6.5v11l9-5.5z" fill="currentColor"/>')
  };

  const U = {
    tab: 'log', layers: [], aview: 'muscles', lq: '', toast: null, pop: false, pendingRender: false,
    auth: { mode: 'in', busy: false, error: '', status: null, username: '' }
  };
  const top = () => U.layers[U.layers.length - 1];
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
    U.layers.splice(Math.min(U.layers.length, (e.state && e.state.d) || 0)).forEach(l => { if (l.url) URL.revokeObjectURL(l.url); });
    render();
  });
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
    U.layers.forEach(l => { l.fresh = false; });
    if (!U.layers.length) U.pop = false;
  }
  function layerHtml(l, i) {
    const z = `style="z-index:${20 + i}"`, enter = l.fresh ? ' enter' : '';
    if (l.k === 'page') return `<div class="layer page${enter}" ${z}>${PAGES[l.name](l, i)}</div>`;
    return `<div class="layer sheet-wrap${enter}" ${z}><div class="scrim" data-a="back"></div>
      <div class="sheet${l.tall ? ' tall' : ''}" role="dialog" aria-modal="true">${SHEETS[l.name](l, i)}</div></div>`;
  }
  const sheetHead = t => `<header class="sheet-head"><h2>${esc(t)}</h2><button class="icon" data-a="back" aria-label="Close">${I.x}</button></header>`;
  const pageHead = t => `<header class="bar"><button class="icon" data-a="back" aria-label="Back">${I.left}</button><div class="bar-t">${esc(t || '')}</div><div class="bar-r"></div></header>`;
  const seg = (opts, cur, action) => `<div class="seg">${opts.map(([v, label]) =>
    `<button data-a="${action}" data-v="${esc(v)}" class="${String(v) === String(cur) ? 'on' : ''}" aria-pressed="${String(v) === String(cur)}">${esc(label)}</button>`).join('')}</div>`;
  const stepper = (label, key, val, note) => `<div class="row"><span class="row-l"><b>${esc(label)}</b>${note ? `<small>${esc(note)}</small>` : ''}</span>
    <span class="stepper"><button data-a="step" data-k="${esc(key)}" data-d="-1" aria-label="Less">−</button><b class="num">${esc(val)}</b><button data-a="step" data-k="${esc(key)}" data-d="1" aria-label="More">+</button></span></div>`;
  const tickMark = `<i class="tick">${I.check}</i>`, chev = `<span class="chev">${I.right}</span>`;
  // weight, reps and sets, side by side. Used by the log form and by the edit sheet.
  const numbers = (l, u) => `<div class="f3">
    <label class="f"><span>Weight, ${u}</span><input class="num" data-i="fnum" data-f="w" inputmode="decimal" enterkeyhint="done" autocomplete="off" value="${esc(l.w)}" placeholder="0"></label>
    <label class="f"><span>Reps</span><input class="num" data-i="fnum" data-f="r" inputmode="numeric" enterkeyhint="done" autocomplete="off" value="${esc(l.r)}"></label>
    <span class="times" aria-hidden="true">×</span>
    <label class="f"><span>Sets</span><input class="num" data-i="fnum" data-f="s" inputmode="numeric" enterkeyhint="done" autocomplete="off" value="${esc(l.s)}"></label></div>`;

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
      <p class="auth-tag">Three muscles a day. Log it and go.</p>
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
    return `<nav class="tabbar" aria-label="Sections">${[['log', 'Log', I.log], ['analytics', 'Analytics', I.bars], ['history', 'History', I.clock]]
      .map(([id, label, icon]) => `<button class="tab${U.tab === id ? ' on' : ''}" data-a="tab" data-v="${id}" ${U.tab === id ? 'aria-current="page"' : ''}>${icon}<span>${label}</span></button>`).join('')}</nav>`;
  }

  // ---------- Log: today's goal, a search, then the muscles ----------
  const lastOf = id => { const s = L.sessions(id); return s.length ? s[s.length - 1] : null; };
  const lastLine = s => `${L.fmtDate(s.t)} · ${L.brief(s.sets, unit())}`;
  const names = ids => ids.map(id => L.AREA[id].name).join(' · ');
  function goalCard() {
    const b = L.board(), g = L.goal(), n = b.done, met = n >= g, td = L.day(L.today0());
    const pips = Array.from({ length: g }, (_, i) => `<i class="${i < n ? 'on' : ''}${U.pop && i === Math.min(n, g) - 1 ? ' pop' : ''}"></i>`).join('');
    return `<section class="goal${met ? ' met' : ''}" aria-label="Today: ${n} of ${g} muscles">
      <div class="goal-h"><b class="num">${n}<span>/${g}</span></b><em>${met ? 'Goal hit' : 'muscles today'}</em></div>
      <div class="pips">${pips}</div>
      <small>${td ? esc(names(td.muscles)) : `Pick ${g} muscles. One exercise each.`}</small></section>`;
  }
  const muscleRow = (x, rank) => `<button class="row${x.today ? ' done' : ''}" data-a="open-form" data-area="${x.id}">
    ${rank ? `<span class="rank num">${rank}</span>` : ''}
    <span class="row-l"><b>${x.a.name}</b><small>${x.today ? plural(x.today, 'exercise') + ' today' : x.t ? L.fmtAgo(x.t) : 'Not logged yet'}</small></span>${x.today ? tickMark : chev}</button>`;
  function logList() {
    const b = L.board(), q = U.lq.trim().toLowerCase();
    if (!q) {
      return `<h3>Priority</h3><div class="list">${b.top.map((x, i) => muscleRow(x, i + 1)).join('')}</div>
        <h3>All muscles, A to Z</h3><div class="list">${b.rest.map(x => muscleRow(x)).join('')}</div>`;
    }
    const region = id => (L.REGIONS.find(r => r.id === id) || {}).name || '';
    const mus = b.rows.filter(x => `${x.a.name} ${x.a.sub || ''} ${region(x.a.region)}`.toLowerCase().includes(q))
      .sort((x, y) => y.pr - x.pr || x.a.name.localeCompare(y.a.name));
    const exs = L.allExercises().filter(e => e.name.toLowerCase().includes(q)).map(e => ({ e, s: lastOf(e.id) }))
      .sort((x, y) => (y.s ? y.s.t : 0) - (x.s ? x.s.t : 0) || x.e.order - y.e.order).slice(0, 30);
    if (!mus.length && !exs.length) return '<p class="note">No muscle or exercise matches. To add your own exercise, pick its muscle and type the name there.</p>';
    return (mus.length ? `<h3>Muscles</h3><div class="list">${mus.map(x => muscleRow(x)).join('')}</div>` : '')
      + (exs.length ? `<h3>Exercises</h3><div class="list">${exs.map(({ e, s }) => `<button class="row" data-a="open-form" data-area="${e.area}" data-ex="${esc(e.id)}">
          <span class="row-l"><b>${esc(e.name)}</b><small class="${s ? 'ref' : ''}">${s ? esc(lastLine(s)) : L.AREA[e.area].name}</small></span>${chev}</button>`).join('')}</div>` : '');
  }
  function viewLog() {
    const p = L.P(), d = new Date();
    return `<header class="top"><span class="top-date">${L.DAYS_LONG[d.getDay()]}, ${L.MONTHS_LONG[d.getMonth()]} ${d.getDate()}</span>
        <button class="avatar" data-a="profile" aria-label="Profile and settings">${esc((p.name || S.session.user.username).charAt(0).toUpperCase())}</button></header>
      <h1 class="title">Log</h1>
      ${goalCard()}
      <label class="search">${I.search}<input type="search" data-i="lq" value="${esc(U.lq)}" placeholder="Search a muscle or exercise" autocorrect="off" autocapitalize="none" enterkeyhint="search" aria-label="Search a muscle or exercise">
<button class="icon sm" data-a="lq-clear" aria-label="Clear search">${I.x}</button></label>
      <div id="log-list">${logList()}</div>`;
  }

  // ---------- Analytics ----------
  const valText = (v, mode) => mode === 'reps' ? plural(Math.round(v), 'rep') : `${L.fmtW(v)} ${unit()}`;
  function deltaTag(d, mode) {
    const r = Math.round(d * 10) / 10;
    if (!r) return '<span class="delta flat">Same</span>';
    return `<span class="delta ${r > 0 ? 'up' : 'down'}">${r > 0 ? '+' : '−'}${L.fmtW(Math.abs(r))}${mode === 'reps' ? '' : ' ' + unit()}</span>`;
  }
  function dayBars() {
    const g = L.goal(), ds = L.lastDays(14), max = Math.max(g + 1, ...ds.map(d => d.n)), hits = ds.filter(d => d.n >= g).length;
    return `<section class="card bars-card"><div class="card-h"><b>Muscles per day</b><small>Last 14 days · goal ${g}</small></div>
      <div class="bars" role="img" aria-label="Muscles logged per day over the last 14 days. The goal of ${g} was reached on ${plural(hits, 'day')}.">
        <span class="goal-line" style="bottom:${g / max * 100}%"><i class="num">${g}</i></span>
        ${ds.map(d => `<span class="col"><i class="${d.n >= g ? 'hit' : d.n ? '' : 'zero'}" style="height:${d.n ? d.n / max * 100 : 0}%"></i></span>`).join('')}</div>
      <div class="bars-x" aria-hidden="true">${ds.map((d, i) => `<span class="${i === ds.length - 1 ? 'now' : ''}">${L.DAYS[new Date(d.t).getDay()].charAt(0)}</span>`).join('')}</div></section>`;
  }
  function viewAnalytics() {
    const b = L.board(), g = L.goal(), all = L.days(), week = L.lastDays(7).filter(d => d.n >= g).length;
    const tile = (v, label) => `<div class="tile"><b class="num">${v}</b><small>${label}</small></div>`;
    let body;
    if (U.aview === 'muscles') {
      const md = L.muscleDays(30), row = (x, rank) => `<div class="row">${rank ? `<span class="rank num">${rank}</span>` : ''}
        <span class="row-l"><b>${x.a.name}</b><small>${x.t ? L.fmtAgo(x.t) : 'Not logged yet'}</small></span>
        <span class="row-r"><b class="num${md[x.id] ? '' : ' nil'}">${md[x.id] || 0}</b><small>${md[x.id] === 1 ? 'day' : 'days'}</small></span></div>`;
      body = `<h3>Priority</h3><div class="list">${b.top.map((x, i) => row(x, i + 1)).join('')}</div>
        <h3>All muscles, A to Z</h3><div class="list">${b.rest.map(x => row(x)).join('')}</div>
        <p class="note">Days each muscle was logged on in the last 30 days.</p>`;
    } else {
      const ls = L.lifts();
      body = ls.length ? `<div class="list gap">${ls.map(t => `<button class="row" data-a="open-lift" data-id="${esc(t.id)}">
          <span class="row-l"><b>${esc(L.exercise(t.id).name)}</b><small>${L.AREA[t.area].name} · ${plural(t.n, 'time')}</small></span>
          <span class="row-r"><b class="num">${valText(t.last, t.mode)}</b>${t.n > 1 ? deltaTag(t.last - t.first, t.mode) : ''}</span></button>`).join('')}</div>
        <p class="note">Latest top weight, and the change since the first time.</p>`
        : '<p class="note">Log an exercise and it shows up here with its trend.</p>';
    }
    return `<header class="top"><h1 class="title">Analytics</h1></header>
      <div class="tiles">${tile(L.streak(), 'day streak')}${tile(`${week}<span>/7</span>`, 'goal days, past week')}${tile(all.length, 'days logged')}</div>
      ${dayBars()}
      ${seg([['muscles', 'Muscles'], ['exercises', 'Exercises']], U.aview, 'aview')}
      ${body}`;
  }

  // ---------- History ----------
  function viewHistory() {
    const all = L.days(), g = L.goal();
    let html = `<header class="top"><h1 class="title">History</h1></header>`;
    if (!all.length) return html + '<p class="note">Every day you log is kept here.</p>';
    let month = '';
    all.forEach(x => {
      const d = new Date(x.t), m = `${L.MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`;
      if (m !== month) { html += `${month ? '</div>' : ''}<h3>${m}</h3><div class="list">`; month = m; }
      html += `<button class="row" data-a="open-day" data-t="${x.t}"><span class="hdate"><b class="num">${d.getDate()}</b><small>${L.DAYS[d.getDay()]}</small></span>
        <span class="row-l"><b>${esc(names(x.muscles))}</b><small>${plural(x.muscles.length, 'muscle')} · ${plural(x.items.length, 'exercise')}</small></span>${x.muscles.length >= g ? tickMark : chev}</button>`;
    });
    return html + '</div>';
  }
  const TABS = { log: viewLog, analytics: viewAnalytics, history: viewHistory };

  // ---------- pages ----------
  // What was done before, most recent first. This is the reference shown when an exercise is picked.
  function prior(id) {
    const arr = L.sessions(id).slice(-3).reverse();
    if (!arr.length) return '<p class="prior none">First time. Nothing logged for this exercise yet.</p>';
    return `<div class="prior"><small>Last time</small><ul>${arr.map(s => `<li><span>${L.fmtDate(s.t)}</span><b class="num">${esc(L.brief(s.sets, unit()))}</b></li>`).join('')}</ul></div>`;
  }
  function sugList(l) {
    const q = l.exName.trim().toLowerCase(), row = (e, other) => { const s = lastOf(e.id); return `<button type="button" class="row" data-a="ex-pick" data-id="${esc(e.id)}">
      <span class="row-l"><b>${esc(e.name)}</b>${s ? `<small class="ref">${esc(lastLine(s))}</small>` : other ? `<small>${L.AREA[e.area].name}</small>` : ''}</span></button>`; };
    let here = L.areaExercises(l.area).filter(e => !q || e.name.toLowerCase().includes(q));
    const others = q ? L.allExercises().filter(e => e.area !== l.area && e.name.toLowerCase().includes(q)).slice(0, 5) : [];
    const exact = q && here.concat(others).some(e => e.name.toLowerCase() === q);
    const total = here.length, cut = !q && !l.all && total > 5;
    if (cut) here = here.slice(0, 5);
    return (q && !exact ? `<p class="hint">“${esc(l.exName.trim())}” will be saved as a new exercise.</p>` : '')
      + (here.length || others.length ? `<div class="list tight">${here.map(e => row(e)).join('')}${others.map(e => row(e, true)).join('')}
        ${cut ? `<button type="button" class="row all" data-a="ex-all"><span class="row-l"><b>Show all ${total}</b></span></button>` : ''}</div>` : '');
  }

  // Reference photos and videos for an exercise. Optional: with none saved it is one quiet button.
  function refs(id) {
    const list = L.mediaOf(id);
    if (!list.length) return `<button type="button" class="ref-add" data-a="ref-add" data-id="${esc(id)}">${I.plus}<span>Add a reference photo or video</span></button>`;
    return `<div class="refs"><small>Reference</small><div class="ref-strip">${list.map((m, n) => `<button type="button" class="rtile${m.kind === 'video' ? ' vid' : ''}" data-a="ref-open" data-ex="${esc(id)}" data-id="${m.id}" aria-label="Open reference ${m.kind} ${n + 1}">
        ${m.thumb ? `<img src="${m.thumb}" alt="">` : ''}${m.kind === 'video' ? `<i>${I.play}</i>` : ''}</button>`).join('')}
      <button type="button" class="rtile add" data-a="ref-add" data-id="${esc(id)}" aria-label="Add a reference photo or video">${I.plus}</button></div></div>`;
  }

  const PAGES = {
    // The log form: date, exercise, weight, reps × sets. One button.
    form(l, i) {
      const a = L.AREA[l.area], ex = l.exId ? L.exercise(l.exId) : null, d = L.day(L.parseDay(l.date));
      const done = d ? d.items.filter(x => x.area === l.area) : [], isToday = L.parseDay(l.date) === L.today0();
      return `${pageHead('Log')}<main class="scroll" data-scroll="L${i}"><h1 class="title sm">${a.name}</h1>
        <form data-s="log" novalidate autocomplete="off">
          <label class="f"><span>Date</span><input type="date" data-i="fdate" value="${esc(l.date)}" max="${L.isoDay(Date.now())}" required></label>
          <div class="f"><span id="ex-label">Exercise</span>
            ${ex ? `<div class="picked"><b>${esc(ex.name)}</b><button type="button" class="icon sm" data-a="ex-clear" aria-label="Change exercise">${I.x}</button></div>${prior(ex.id)}${refs(ex.id)}`
              : `<input data-i="fex" value="${esc(l.exName)}" placeholder="Pick one, or type your own" autocorrect="off" autocapitalize="sentences" enterkeyhint="done" aria-labelledby="ex-label">
                 <div id="ex-sug">${sugList(l)}</div>`}
          </div>
          ${numbers(l, unit())}
          ${l.error ? `<p class="error" role="alert">${esc(l.error)}</p>` : ''}
          <button class="btn primary big">Log</button>
        </form>
        ${done.length ? `<h3>${isToday ? 'Logged today' : 'Logged on ' + L.fmtDate(L.parseDay(l.date))}</h3><div class="list">${done.map(x => `<div class="row">
          <span class="row-l"><b>${esc(L.exercise(x.id).name)}</b><small class="ref">${esc(L.brief(x.sets, x.unit))}</small></span></div>`).join('')}</div>` : ''}</main>`;
    },

    lift(l, i) {
      const ex = L.exercise(l.id), t = L.lifts().find(x => x.id === l.id);
      let body = `<p class="note">Not logged yet.</p>${refs(l.id)}`;
      if (t) {
        const arr = L.sessions(l.id), first = t.points[0];
        body = `<div class="score"><b class="num">${valText(t.last, t.mode)}</b><small>${t.mode === 'reps' ? 'best set' : 'top weight'}${t.n > 1 ? `, ${deltaTag(t.last - t.first, t.mode)} since ${L.fmtDate(first.t)}` : ''}</small></div>
          <div class="card">${lineChart(t.points, v => valText(v, t.mode))}</div>
          ${refs(l.id)}
          <h3>Every time</h3><div class="list">${arr.slice().reverse().slice(0, 60).map(s => `<button class="row" data-a="open-day" data-t="${L.startOfDay(s.t)}">
            <span class="row-l"><b>${L.fmtDate(s.t)}</b></span><span class="row-r wide"><b class="num">${esc(L.brief(s.sets, unit()))}</b></span></button>`).join('')}</div>`;
      }
      return `${pageHead(L.AREA[ex.area].name)}<main class="scroll" data-scroll="L${i}"><h1 class="title sm">${esc(ex.name)}</h1>${body}</main>`;
    },

    // One reference photo or video, full size
    media(l, i) {
      const m = L.mediaOf(l.ex).find(x => x.id === l.id), name = L.exercise(l.ex).name;
      if (!m) return `${pageHead('Reference')}<main class="scroll"><p class="note">This reference was deleted.</p></main>`;
      const view = l.failed ? '<p class="note">This file could not be opened on this device.</p>'
        : !l.url ? '<p class="note">Opening</p>'
        : m.kind === 'video' ? `<video class="media" src="${l.url}" controls playsinline preload="metadata" aria-label="Reference video for ${esc(name)}"></video>`
        : `<img class="media" src="${l.url}" alt="Reference photo for ${esc(name)}">`;
      return `${pageHead('Reference')}<main class="scroll" data-scroll="L${i}"><h1 class="title sm">${esc(name)}</h1>
        ${view}
        <p class="note">Added ${L.fmtDate(m.t)}. Kept on this device only.</p>
        <button class="btn danger-quiet" data-a="ask-ref-del">Delete this ${m.kind}</button></main>`;
    },

    day(l, i) {
      const x = L.day(l.t);
      if (!x) return `${pageHead('')}<main class="scroll"><p class="note">Nothing is logged on this day.</p></main>`;
      const d = new Date(x.t), met = x.muscles.length >= L.goal();
      return `${pageHead('')}<main class="scroll" data-scroll="L${i}"><h1 class="title sm">${L.DAYS_LONG[d.getDay()]}, ${L.fmtDate(x.t)}</h1>
        <p class="lede">${plural(x.muscles.length, 'muscle')} · ${plural(x.items.length, 'exercise')}${met ? ' · goal hit' : ''}</p>
        ${x.muscles.map(m => `<h3>${L.AREA[m].name}</h3><div class="list">${x.items.filter(it => it.area === m).map(it => `<button class="row" data-a="edit-entry" data-wid="${it.wid}" data-n="${it.i}">
          <span class="row-l"><b>${esc(L.exercise(it.id).name)}</b></span><span class="row-r wide"><b class="num">${esc(L.brief(it.sets, it.unit))}</b></span></button>`).join('')}</div>`).join('')}
        <p class="note">Tap a line to change or delete it.</p>
        <button class="btn danger-quiet" data-a="ask-delete" data-t="${x.t}">Delete this day</button></main>`;
    }
  };

  // ---------- sheets ----------
  const guessEq = name => {
    const n = ' ' + name.toLowerCase() + ' ';
    return /dumbbell| db /.test(n) ? 'dumbbell' : /cable|rope/.test(n) ? 'cable' : /barbell| bar | ez/.test(n) ? 'barbell' : /machine|smith/.test(n) ? 'machine' : /band/.test(n) ? 'band' : 'other';
  };

  const SHEETS = {
    entry(l) {
      const w = S.db.workouts[l.wid], e = w && !w.del && w.ex && w.ex[l.i];
      if (!e) return `${sheetHead('Entry')}<div class="sheet-body"><p class="note">This line was deleted.</p></div>`;
      return `${sheetHead(L.exercise(e.id).name)}<form class="sheet-body" data-s="entry" novalidate autocomplete="off">
        ${numbers(l, w.unit || unit())}
        ${l.error ? `<p class="error" role="alert">${esc(l.error)}</p>` : ''}
        <button class="btn primary">Save</button>
        <button type="button" class="btn danger-quiet" data-a="entry-del">Delete this line</button></form>`;
    },

    priorities(l, i) {
      const b = L.board(), preset = !Object.keys(L.P().va || {}).length;
      return `${sheetHead('Priorities')}<div class="scroll sheet-body" data-scroll="L${i}">
        <p class="note">Score each muscle from 0 to 100. The 8 highest are listed first on Log, in this order.</p>
        ${preset ? '' : '<button class="btn quiet" data-a="va-reset">Back to the Bulk Focus ranking</button>'}
        <div class="list">${l.order.map(id => stepper(b.by[id].a.name, 'va:' + id, b.by[id].pr)).join('')}</div>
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
          ${stepper('Muscles a day', 'goal', L.goal())}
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
  const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isNaN(n) || n < 0 ? null : n; };
  // Reads weight, reps and sets off a form layer. Returns null and shows why when something is missing.
  function readNumbers(l) {
    const w = num(l.w) || 0, r = Math.round(num(l.r) || 0), s = Math.round(num(l.s) || 0);
    const bad = !(r > 0) ? ['Enter the reps.', 'r'] : r > 500 ? ['That is too many reps.', 'r'] : !(s > 0) ? ['Enter the sets.', 's'] : s > 20 ? ['Use 20 sets or fewer.', 's'] : w > 5000 ? ['Check the weight.', 'w'] : null;
    if (bad) { fail(l, bad[0], `input[data-f="${bad[1]}"]`); return null; }
    return { w, r, s };
  }
  function fail(l, msg, sel) {
    l.error = msg; render();
    const el = [...root.querySelectorAll(sel)].pop();
    if (el) el.focus();
  }

  const A = {
    back: () => back(),
    tab: d => { U.tab = d.v; render(); const el = root.querySelector('.tabview > .scroll'); if (el) el.scrollTop = 0; },
    aview: d => { U.aview = d.v; render(); },
    'auth-mode': d => {
      const f = root.querySelector('form[data-s="auth"]');
      if (f) U.auth.username = f.elements.username.value;
      U.auth.mode = d.v; U.auth.error = ''; render();
    },
    'lq-clear': () => { U.lq = ''; render(); },

    // logging
    'open-form': d => {
      const l = { k: 'page', name: 'form', area: d.area, date: L.isoDay(Date.now()), exId: null, exName: '', w: '', r: REPS, s: SETS, all: false, error: '' };
      if (d.ex) pickEx(l, d.ex);
      open(l);
    },
    'ex-pick': d => { const l = top(); pickEx(l, d.id); l.error = ''; render(); },
    'ex-clear': () => { const l = top(); l.exId = null; l.exName = ''; l.w = ''; render(); const el = root.querySelector('input[data-i="fex"]'); if (el) el.focus(); },
    'ex-all': () => { const l = top(); l.all = true; const el = document.getElementById('ex-sug'); if (el) el.innerHTML = sugList(l); },
    // reference photos and videos
    'ref-add': d => { picker.dataset.ex = d.id; picker.value = ''; picker.click(); },
    'ref-open': d => {
      const m = L.mediaOf(d.ex).find(x => x.id === d.id);
      if (!m) return;
      const l = { k: 'page', name: 'media', ex: d.ex, id: d.id, url: null, failed: false };
      open(l);
      L.mediaBlob(m).then(b => {
        const url = URL.createObjectURL(b);
        if (!U.layers.includes(l)) return URL.revokeObjectURL(url);
        l.url = url; render();
      }).catch(() => { l.failed = true; if (U.layers.includes(l)) render(); });
    },
    'ask-ref-del': () => {
      const v = top(), m = L.mediaOf(v.ex).find(x => x.id === v.id);
      if (!m) return;
      open({ k: 'sheet', name: 'confirm', title: `Delete this ${m.kind}?`, body: 'It is removed from this exercise on this device. Your log is not changed.', cta: 'Delete', danger: true,
        fn: () => L.removeMedia(m).then(() => { toast('Deleted'); back(2); }).catch(() => toast('Could not delete it')) });
    },
    'open-lift': d => open({ k: 'page', name: 'lift', id: d.id }),
    'open-day': d => open({ k: 'page', name: 'day', t: Number(d.t) }),
    'edit-entry': d => {
      const w = S.db.workouts[d.wid], e = w && w.ex[Number(d.n)], sets = e ? e.sets.filter(s => s.done && s.r > 0) : [];
      if (!sets.length) return;
      open({ k: 'sheet', name: 'entry', wid: d.wid, i: Number(d.n), w: sets[0].w ? L.fmtW(sets[0].w).replace(/,/g, '') : '', r: sets[0].r, s: sets.length, error: '' });
    },
    'entry-del': () => {
      const l = top(), w = S.db.workouts[l.wid], t = L.startOfDay(w.start);
      L.removeEntry(l.wid, l.i);
      toast('Deleted');
      back(L.day(t) ? 1 : 2);
    },
    'ask-delete': d => open({ k: 'sheet', name: 'confirm', title: 'Delete this day?', body: 'Everything logged on it comes out of your history and analytics. This cannot be undone.', cta: 'Delete', danger: true,
      fn: () => { L.removeDay(Number(d.t)); toast('Deleted'); back(2); } }),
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
      } else if (d.k === 'goal') p.goal = clamp(L.goal() + n, 1, 6);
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
        body: n ? `${plural(n, 'change')} ${n === 1 ? "hasn't" : "haven't"} reached your account yet. They stay on this phone and sync when you sign back in here.` : 'Your log is saved to your account. Sign in again any time.',
        fn: async () => { await L.signOut(); U.layers.length = 0; U.tab = 'log'; U.lq = ''; U.auth = { mode: 'in', busy: false, error: '', status: U.auth.status, username: '' }; history.replaceState({ d: 0 }, ''); render(); loadStatus(); } });
    }
  };
  // Choosing an exercise fills in the weight used last time, so the usual case is one tap on Log.
  function pickEx(l, id) {
    const e = L.exercise(id), s = lastOf(id);
    l.exId = id; l.exName = e.name;
    if (l.w === '' && s && s.top) l.w = L.fmtW(s.top).replace(/,/g, '');
  }

  // ---------- adding a reference ----------
  // The file picker sits outside the app root, so a redraw while the photo library is open cannot lose the choice.
  const picker = document.createElement('input');
  picker.type = 'file'; picker.accept = 'image/*,video/*'; picker.multiple = true; picker.hidden = true;
  picker.setAttribute('aria-hidden', 'true'); picker.tabIndex = -1;
  document.body.appendChild(picker);
  const REF_ERR = {
    type: 'Choose a photo or a video.', big: 'That video is over 200 MB. Trim it and try again.',
    unreadable: 'That file could not be read.', storage: 'No room left on this device to save it.'
  };
  picker.addEventListener('change', async () => {
    const files = [...picker.files], id = picker.dataset.ex;
    if (!files.length || !id || !S.session) return;
    toast(files.length > 1 ? `Adding ${files.length}` : 'Adding');
    let ok = 0, err = '';
    for (const f of files) {
      try { await L.addMedia(id, f); ok++; } catch (e) { err = REF_ERR[e.message] || REF_ERR.unreadable; }
    }
    picker.value = '';
    if (typing()) U.pendingRender = true; else render();
    toast(err ? (ok ? `Added ${ok}. ${err}` : err) : ok > 1 ? `Added ${ok}` : 'Added');
  });

  // ---------- typing ----------
  const IN = {
    lq: el => {
      U.lq = el.value;
      const list = document.getElementById('log-list'); if (list) list.innerHTML = logList();
    },
    fex: el => { const l = top(); l.exName = el.value; const s = document.getElementById('ex-sug'); if (s) s.innerHTML = sugList(l); },
    fnum: (el, d) => { top()[d.f] = el.value; },
    fdate: el => { top().date = el.value || L.isoDay(Date.now()); },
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
        else { a.username = ''; U.tab = 'log'; L.closeOpen(); }
      } catch (e) { a.busy = false; a.error = AUTH_ERR.network; }
      render();
    },
    // The Log button. Whatever is in the form goes straight into the log.
    log: () => {
      const l = top(), name = l.exName.trim();
      if (!l.exId && !name) return fail(l, 'Pick an exercise, or type your own.', 'input[data-i="fex"]');
      const v = readNumbers(l);
      if (!v) return;
      let id = l.exId;
      if (!id) {
        const hit = L.allExercises().find(e => e.name.toLowerCase() === name.toLowerCase());
        id = hit ? hit.id : L.addCustom(name.charAt(0).toUpperCase() + name.slice(1), l.area, guessEq(name)).id;
      }
      L.logEntry(L.parseDay(l.date), id, l.area, v.w, v.r, v.s);
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      U.lq = ''; U.pop = L.parseDay(l.date) === L.today0();
      toast(`Logged · ${L.AREA[l.area].name}`);
      back();
    },
    entry: () => {
      const l = top(), v = readNumbers(l);
      if (!v) return;
      L.setEntry(l.wid, l.i, v.w, v.r, v.s);
      toast('Saved');
      back();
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
  root.addEventListener('focusin', e => { if (e.target.matches('.f3 input')) setTimeout(() => { try { e.target.select(); } catch (x) { /* ignore */ } }, 0); });
  root.addEventListener('focusout', () => setTimeout(() => {
    if (typing()) return;
    if (window.scrollY) window.scrollTo(0, 0); // iOS can leave the page shifted after the keyboard closes
    if (U.pendingRender) render();
  }, 50));
  // Enter closes the keyboard. Only the Log button logs.
  root.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.matches('.f input, .search input, input.row-in')) { e.preventDefault(); e.target.blur(); }
  });
  const typing = () => { const el = document.activeElement; return !!el && root.contains(el) && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName); };

  // a new day brings a fresh goal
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
    // a redraw would restart a video that is playing, so it waits until that page closes
    if (typing() || (top() && top().name === 'media')) U.pendingRender = true; else render();
  };
  history.replaceState({ d: 0 }, '');
  L.boot();
  if (S.session) L.closeOpen();
  render();
  if (!S.session) loadStatus();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
