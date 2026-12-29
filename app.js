/* Lift: every screen. Data and maths live in core.js. */
(function () {
  'use strict';
  const L = window.Lift, S = L.S;
  const root = document.getElementById('app');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  const svg = d => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = {
    home: svg('<path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z"/>'),
    body: svg('<circle cx="12" cy="4.5" r="2"/><path d="M5 9.5c2.5 1 4.5 1.2 7 1.2s4.5-.2 7-1.2M12 10.7V15m0 0-3 6m3-6 3 6"/>'),
    trend: svg('<path d="M4 17l5-5 4 3 7-8"/><path d="M15 7h5v5"/>'),
    clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    x: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
    left: svg('<path d="M15 5l-7 7 7 7"/>'),
    right: svg('<path d="M9 5l7 7-7 7"/>'),
    down: svg('<path d="M5 9l7 7 7-7"/>'),
    more: svg('<circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/>'),
    pin: svg('<path d="M12 21s-6.5-5.6-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.3"/>'),
    search: svg('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>')
  };

  const U = {
    tab: 'today', layers: [], range: 90, weekOff: 0, rest: null, toast: null, pendingRender: false,
    auth: { mode: 'in', busy: false, error: '', status: null, username: '' }
  };
  const top = () => U.layers[U.layers.length - 1];
  const W = l => S.db.workouts[l.wid];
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
    const d = Math.min(U.layers.length, (e.state && e.state.d) || 0);
    const closed = U.layers.splice(d);
    // an edited workout left with no sets is not worth keeping
    closed.forEach(l => {
      const w = l.k === 'logger' && S.db && S.db.workouts[l.wid];
      if (w && !w.del && w.end && !L.stats(w).sets) L.removeWorkout(w.id);
    });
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
    toast.t = setTimeout(() => { U.toast = null; const x = document.getElementById('toast'); if (x) x.hidden = true; }, 2400);
  }

  // ---------- render ----------
  const CH = {}; let chN = 0;
  function render() {
    U.pendingRender = false;
    const keep = {};
    root.querySelectorAll('[data-scroll]').forEach(el => { keep[el.dataset.scroll] = [el.scrollTop, el.scrollLeft]; });
    for (const k in CH) delete CH[k];
    chN = 0;
    if (!S.session) { root.innerHTML = viewAuth(); return; }
    let html = `<div class="tabview"><main class="scroll" data-scroll="tab-${U.tab}">${TABS[U.tab]()}</main>${miniBar()}${tabBar()}</div>`;
    U.layers.forEach((l, i) => { html += layerHtml(l, i); });
    html += `<div id="toast" class="toast" role="status" ${U.toast ? '' : 'hidden'}>${esc(U.toast || '')}</div>`;
    root.innerHTML = html;
    root.querySelectorAll('[data-scroll]').forEach(el => {
      const k = keep[el.dataset.scroll];
      if (k) { el.scrollTop = k[0]; el.scrollLeft = k[1]; }
      else if (el.classList.contains('chips')) { const on = el.querySelector('.on'); if (on) el.scrollLeft = on.offsetLeft - 20; }
    });
    U.layers.forEach(l => { l.fresh = false; });
    tick();
  }
  function layerHtml(l, i) {
    const z = `style="z-index:${20 + i}"`, enter = l.fresh ? ' enter' : '';
    if (l.k === 'page') return `<div class="layer page${enter}" ${z}>${PAGES[l.name](l, i)}</div>`;
    if (l.k === 'logger') return `<div class="layer page logger${enter}" ${z}>${viewLogger(l, i)}</div>`;
    return `<div class="layer sheet-wrap${enter}" ${z}><div class="scrim" data-a="back"></div>
      <div class="sheet${l.tall ? ' tall' : ''}" role="dialog" aria-modal="true">${SHEETS[l.name](l, i)}</div></div>`;
  }
  const sheetHead = t => `<header class="sheet-head"><h2>${esc(t)}</h2><button class="icon" data-a="back" aria-label="Close">${I.x}</button></header>`;
  const pageHead = (t, right) => `<header class="bar"><button class="icon" data-a="back" aria-label="Back">${I.left}</button><div class="bar-t">${esc(t || '')}</div><div class="bar-r">${right || ''}</div></header>`;
  const seg = (opts, cur, action) => `<div class="seg">${opts.map(([v, label]) =>
    `<button data-a="${action}" data-v="${esc(v)}" class="${String(v) === String(cur) ? 'on' : ''}" aria-pressed="${String(v) === String(cur)}">${esc(label)}</button>`).join('')}</div>`;
  const stepper = (label, key, val, note) => `<div class="row"><span class="row-l">${esc(label)}${note ? `<small>${esc(note)}</small>` : ''}</span>
    <span class="stepper"><button data-a="step" data-k="${key}" data-d="-1" aria-label="Less">−</button><b class="num">${esc(val)}</b><button data-a="step" data-k="${key}" data-d="1" aria-label="More">+</button></span></div>`;

  // ---------- charts ----------
  function niceMax(v) {
    if (v <= 0) return 2;
    const p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p;
    return Math.max(2, (n <= 1 ? 1 : n <= 2 ? 2 : n <= 4 ? 4 : n <= 6 ? 6 : n <= 8 ? 8 : 10) * p);
  }
  function niceStep(range) {
    const raw = Math.max(range, 1e-9) / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
    return Math.max(1, (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p);
  }
  const compact = v => v >= 10000 ? (Math.round(v / 100) / 10) + 'K' : L.fmtInt(v);

  // One series over time. Thin ink line, the latest point marked in the accent colour.
  function lineChart(pts, fmt) {
    const w = 340, h = 170, x0 = 8, x1 = 292, y0 = 14, y1 = 140;
    const vs = pts.map(p => p.v);
    let lo = Math.min(...vs), hi = Math.max(...vs);
    const pad = (hi - lo) * 0.18 || hi * 0.06 || 1;
    lo = Math.max(0, lo - pad); hi = hi + pad;
    const t0 = pts[0].t, t1 = pts[pts.length - 1].t;
    const X = t => t1 === t0 ? (x0 + x1) / 2 : x0 + (t - t0) / (t1 - t0) * (x1 - x0);
    const Y = v => y1 - (v - lo) / (hi - lo) * (y1 - y0);
    const id = 'c' + (chN++);
    const P = pts.map(p => ({ x: X(p.t), y: Y(p.v), label: `${fmt(p.v)}`, sub: L.fmtDate(p.t) }));
    CH[id] = { w, pts: P };
    const path = P.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');
    const last = P[P.length - 1];
    const stepV = niceStep(hi - lo), ticks = [];
    for (let v = Math.ceil(lo / stepV) * stepV; v <= hi + 1e-9; v += stepV) ticks.push(v);
    const grid = ticks.map(v => {
      const y = Y(v);
      return `<line class="grid" x1="${x0}" x2="${x1 + 8}" y1="${y}" y2="${y}"/><text class="axis" x="${x1 + 14}" y="${y + 4}">${compact(v)}</text>`;
    }).join('');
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
  // items: [{label, v, tip, on}]
  function barChart(items, opt) {
    opt = opt || {};
    const w = 340, h = 150, x0 = 6, x1 = 300, y0 = 12, y1 = 122;
    const max = niceMax(Math.max(...items.map(i => i.v), opt.target || 0, opt.min || 1));
    const band = (x1 - x0) / items.length, bw = Math.min(24, band - 4);
    const Y = v => y1 - v / max * (y1 - y0);
    const id = 'c' + (chN++);
    CH[id] = { w, pts: items.map((it, i) => ({ x: x0 + band * (i + 0.5), y: Y(it.v), label: it.tip, sub: it.sub })) };
    const bars = items.map((it, i) => {
      const cx = x0 + band * (i + 0.5), x = cx - bw / 2, y = Y(it.v), r = Math.min(4, bw / 2, (y1 - y));
      const body = it.v > 0
        ? `<path class="bar${it.on ? ' on' : ''}" d="M${x} ${y1}V${y + r}a${r} ${r} 0 0 1 ${r} ${-r}h${bw - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}V${y1}Z"/>`
        : `<rect class="bar zero" x="${x}" y="${y1 - 2}" width="${bw}" height="2"/>`;
      return body + (it.label ? `<text class="axis" x="${cx}" y="${h - 8}" text-anchor="middle">${esc(it.label)}</text>` : '');
    }).join('');
    const grid = [0, 0.5, 1].map(f => {
      const y = Y(max * f);
      return `<line class="grid" x1="${x0}" x2="${x1 + 4}" y1="${y}" y2="${y}"/><text class="axis" x="${x1 + 10}" y="${y + 4}">${compact(max * f)}</text>`;
    }).join('');
    const target = opt.target ? `<line class="ref" x1="${x0}" x2="${x1 + 4}" y1="${Y(opt.target)}" y2="${Y(opt.target)}"/>` : '';
    return `<div class="chart" data-chart="${id}"><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(opt.aria || 'Bar chart')}">
      ${grid}${bars}${target}<line class="cursor" x1="0" x2="0" y1="${y0 - 6}" y2="${y1}" visibility="hidden"/></svg><div class="tip" hidden></div></div>`;
  }
  function spark(pts) {
    if (pts.length < 2) return '<svg class="spark" viewBox="0 0 64 24"></svg>';
    const vs = pts.map(p => p.v), lo = Math.min(...vs), hi = Math.max(...vs), n = pts.length;
    const xy = pts.map((p, i) => [3 + i / (n - 1) * 56, hi === lo ? 12 : 20 - (p.v - lo) / (hi - lo) * 16]);
    return `<svg class="spark" viewBox="0 0 64 24" aria-hidden="true"><path d="${xy.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('')}"/><circle cx="${xy[n - 1][0]}" cy="${xy[n - 1][1].toFixed(1)}" r="2.6"/></svg>`;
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
    const pct = best.x / c.w * 100;
    tip.style.left = Math.min(Math.max(pct, 16), 84) + '%';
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
      <p class="auth-tag">Log every set. Lift a little more next time.</p>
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

  // ---------- tab bar ----------
  function tabBar() {
    return `<nav class="tabbar" aria-label="Sections">${[['today', 'Today', I.home], ['muscles', 'Muscles', I.body], ['progress', 'Progress', I.trend], ['history', 'History', I.clock]]
      .map(([id, label, icon]) => `<button class="tab${U.tab === id ? ' on' : ''}" data-a="tab" data-v="${id}" ${U.tab === id ? 'aria-current="page"' : ''}>${icon}<span>${label}</span></button>`).join('')}</nav>`;
  }
  function miniBar() {
    const a = L.active();
    if (!a) return '';
    return `<button class="mini" data-a="resume"><span class="live-dot"></span><span class="mini-t">${esc(L.title(a))}</span><span class="num" id="mini-clock">${L.fmtClock(Date.now() - a.start)}</span></button>`;
  }

  // ---------- Today ----------
  const todayIdx = () => (new Date().getDay() + 6) % 7;
  function workoutRow(w) {
    const st = L.stats(w), d = new Date(w.start);
    return `<button class="hrow" data-a="open-workout" data-id="${w.id}">
      <span class="hdate"><b class="num">${d.getDate()}</b><small>${L.DAYS[d.getDay()]}</small></span>
      <span class="hmain"><b>${esc(L.title(w))}</b><small>${esc([w.loc, L.fmtDur(st.dur)].filter(Boolean).join(', '))}</small></span>
      <span class="hside"><b class="num">${st.sets}</b><small>${st.sets === 1 ? 'set' : 'sets'}</small></span></button>`;
  }
  function viewToday() {
    const p = L.P(), now = Date.now(), a = L.active(), fin = L.finished();
    const d = new Date(), plan = p.plan || {}, planned = plan[todayIdx()] || [];
    const hasPlan = Object.values(plan).some(v => v && v.length);
    const doneToday = fin.find(w => L.startOfDay(w.start) === L.startOfDay(now));
    let head, sub, cta;
    if (a) {
      head = L.title(a); sub = `In progress since ${L.fmtTime(a.start)}`;
      cta = '<button class="btn primary" data-a="resume">Resume workout</button>';
    } else if (doneToday) {
      const st = L.stats(doneToday);
      head = 'Done for today'; sub = `${L.title(doneToday)}: ${plural(st.sets, 'set')} in ${L.fmtDur(st.dur)}`;
      cta = '<button class="btn quiet" data-a="start">Start another workout</button>';
    } else if (planned.length) {
      head = L.muscleLabel(planned); sub = "Today's plan";
      cta = '<button class="btn primary" data-a="start">Start workout</button>';
    } else if (hasPlan) {
      head = 'Rest day'; sub = 'Nothing planned today';
      cta = '<button class="btn quiet" data-a="start">Start a workout anyway</button>';
    } else {
      head = fin.length ? 'Ready to train' : 'Log your first workout';
      sub = fin.length ? `Last workout ${L.fmtAgo(fin[0].start).toLowerCase()}` : 'Pick the muscles, then the exercises';
      cta = '<button class="btn primary" data-a="start">Start workout</button>';
    }

    // this week
    const ws = L.weekStart(now), week = L.workouts().filter(w => w.start >= ws);
    const sets = L.muscleSets(ws, ws + 7 * L.DAY), last = L.lastTrained();
    let wSets = 0, wVol = 0;
    week.forEach(w => { const st = L.stats(w); wSets += st.sets; wVol += st.vol; });
    const strip = 'MTWTFSS'.split('').map((ch, i) => {
      const day = L.addDays(ws, i), trained = week.some(w => L.startOfDay(w.start) === day);
      const isPlan = (plan[i] || []).length > 0, isToday = i === todayIdx();
      return `<div class="day${isToday ? ' today' : ''}" aria-label="${L.DAYS_LONG[(i + 1) % 7]}${trained ? ', trained' : isPlan ? ', planned' : ''}">
        <span>${ch}</span><i class="${trained ? 'done' : isPlan ? 'plan' : ''}">${trained ? I.check : ''}</i></div>`;
    }).join('');

    const behind = L.MUSCLES.map(m => ({ m, n: sets[m.id] || 0, t: last[m.id] || 0 }))
      .filter(x => x.n < p.target && fin.length)
      .sort((x, y) => (!x.t - !y.t) || (x.n - y.n) || (x.t - y.t)).slice(0, 4);

    return `<header class="top"><span class="top-date">${L.DAYS_LONG[d.getDay()]}, ${L.MONTHS_LONG[d.getMonth()]} ${d.getDate()}</span>
        <button class="avatar" data-a="profile" aria-label="Profile and settings">${esc((p.name || S.session.user.username).charAt(0).toUpperCase())}</button></header>
      <section class="hero"><h1>${esc(head)}</h1><p>${esc(sub)}</p>${cta}
        ${!hasPlan && !a ? '<button class="link" data-a="plan">Set up a weekly split</button>' : ''}</section>
      <section class="block"><h2>This week</h2>
        <div class="card"><div class="week">${strip}</div>
          <div class="trio"><div><b class="num">${week.length}</b><small>${week.length === 1 ? 'workout' : 'workouts'}</small></div>
            <div><b class="num">${wSets}</b><small>sets</small></div>
            <div><b class="num">${compact(wVol)}</b><small>${unit()} lifted</small></div></div></div></section>
      ${behind.length ? `<section class="block"><h2>Train next</h2><div class="list">${behind.map(x => `
        <button class="row" data-a="open-muscle" data-id="${x.m.id}"><span class="row-l">${x.m.name}<small>${x.t ? 'Last trained ' + L.fmtAgo(x.t).toLowerCase() : 'Not trained yet'}</small></span>
          <span class="row-r"><b class="num">${L.fmtSets(x.n)}</b> of ${p.target} sets</span></button>`).join('')}</div></section>` : ''}
      ${fin.length ? `<section class="block"><h2>Recent</h2><div class="list">${fin.slice(0, 3).map(workoutRow).join('')}</div></section>` : ''}`;
  }

  // ---------- Muscles ----------
  const PRESETS = {
    ppl: { name: 'Push, pull, legs', days: { 0: 'Push', 1: 'Pull', 2: 'Legs', 3: 'Push', 4: 'Pull', 5: 'Legs' } },
    ul: { name: 'Upper, lower', days: { 0: 'Upper', 1: 'Lower', 3: 'Upper', 4: 'Lower' } },
    full: { name: 'Full body', days: { 0: 'Full', 2: 'Full', 4: 'Full' } }
  };
  const PRESET_SETS = {
    Push: L.GROUPS.Push, Pull: L.GROUPS.Pull, Legs: L.GROUPS.Legs.concat(['abs']),
    Upper: L.GROUPS.Push.concat(L.GROUPS.Pull), Lower: L.GROUPS.Legs.concat(['abs']),
    Full: ['chest', 'shoulders', 'triceps', 'back', 'biceps', 'quads', 'hamstrings', 'glutes', 'calves', 'abs']
  };
  function muscleBar(n, target) {
    const scale = Math.max(20, target * 1.5), pct = Math.min(100, n / scale * 100);
    return `<span class="mbar"><i class="${n >= target ? 'hit' : ''}" style="width:${pct}%"></i><u style="left:${target / scale * 100}%"></u></span>`;
  }
  function viewMuscles() {
    const p = L.P(), ws = L.addDays(L.weekStart(Date.now()), U.weekOff * 7), we = L.addDays(ws, 7);
    const sets = L.muscleSets(ws, we), last = L.lastTrained(), plan = p.plan || {};
    const label = U.weekOff === 0 ? 'This week' : U.weekOff === -1 ? 'Last week' : `${L.fmtDate(ws)} to ${L.fmtDate(L.addDays(we, -1))}`;
    const planDays = [0, 1, 2, 3, 4, 5, 6].filter(i => (plan[i] || []).length);
    const groups = ['Push', 'Pull', 'Legs', 'Core'].map(g => `<h3>${g}</h3><div class="list">${L.MUSCLES.filter(m => m.group === g).map(m => {
      const n = sets[m.id] || 0;
      return `<button class="mrow" data-a="open-muscle" data-id="${m.id}">
        <span class="mrow-t"><b>${m.name}</b><span><b class="num">${L.fmtSets(n)}</b> of ${p.target} sets</span></span>
        ${muscleBar(n, p.target)}
        <small>${last[m.id] ? 'Last trained ' + L.fmtAgo(last[m.id]).toLowerCase() : 'Not trained yet'}</small></button>`;
    }).join('')}</div>`).join('');
    return `<header class="top"><h1>Muscles</h1></header>
      <section><div class="weeknav"><button class="icon" data-a="week" data-d="-1" aria-label="Earlier week">${I.left}</button><h2>${label}</h2>
        <button class="icon" data-a="week" data-d="1" aria-label="Later week" ${U.weekOff >= 0 ? 'disabled' : ''}>${I.right}</button></div>
        <p class="note">Sets per muscle. A set counts in full for the main muscle and as half for the muscles that assist. The mark is your weekly target.</p>
        ${groups}</section>
      <section class="block"><div class="block-h"><h2>Weekly split</h2><button class="link" data-a="plan">${planDays.length ? 'Edit' : 'Set up'}</button></div>
        ${planDays.length ? `<div class="list">${planDays.map(i => `<div class="row${i === todayIdx() ? ' is-today' : ''}"><span class="row-l">${L.DAYS_LONG[(i + 1) % 7]}</span><span class="row-r">${esc(L.muscleLabel(plan[i]))}</span></div>`).join('')}</div>`
        : '<p class="note">Give each training day its muscles. Today then opens with the right exercises ready to pick.</p>'}</section>`;
  }

  // ---------- Progress ----------
  const valText = (v, mode) => mode === 'reps' ? plural(Math.round(v), 'rep') : `${L.fmtInt(v)} ${unit()}`;
  function deltaTag(d, mode) {
    const r = Math.round(d);
    if (!r) return '<span class="delta flat">No change</span>';
    return `<span class="delta ${r > 0 ? 'up' : 'down'}">${r > 0 ? '+' : '−'}${L.fmtInt(Math.abs(r))}${mode === 'reps' ? '' : ' ' + unit()}</span>`;
  }
  function weeklyBars(valueOf, fmt, aria, min) {
    const ws = L.weekStart(Date.now()), items = [];
    for (let i = 11; i >= 0; i--) {
      const a = L.addDays(ws, -7 * i), b = L.addDays(a, 7);
      const v = valueOf(L.finished().filter(w => w.start >= a && w.start < b));
      items.push({ v, on: i === 0, label: i === 0 ? 'Now' : i % 4 === 3 ? L.fmtDate(a) : '', tip: fmt(v), sub: i === 0 ? 'This week' : 'Week of ' + L.fmtDate(a) });
    }
    return barChart(items, { aria, min });
  }
  function viewProgress() {
    const fin = L.finished();
    if (!fin.length) {
      return `<header class="top"><h1>Progress</h1></header><div class="empty"><h2>Nothing to chart yet</h2>
        <p>Finish a workout and your lifts, weekly volume and records show up here.</p><button class="btn primary" data-a="start">Start workout</button></div>`;
    }
    const from = U.range ? L.startOfDay(Date.now()) - U.range * L.DAY : 0;
    const tr = L.trends(from), multi = tr.filter(t => t.pct != null);
    const since = U.range ? L.fmtDate(from) : L.fmtDate(fin[fin.length - 1].start);
    let head, sub;
    if (!multi.length) {
      head = 'Repeat a lift to see your trend';
      sub = 'Progress is measured from the first to the latest session of each lift in this period.';
    } else {
      const avg = multi.reduce((s, t) => s + t.pct, 0) / multi.length, up = multi.filter(t => t.delta > 0).length;
      const pct = Math.abs(avg * 100).toFixed(Math.abs(avg) < 0.1 ? 1 : 0);
      head = avg >= 0.005 ? `Up ${pct}% across ${plural(multi.length, 'lift')}` : avg <= -0.005 ? `Down ${pct}% across ${plural(multi.length, 'lift')}` : `Holding steady across ${plural(multi.length, 'lift')}`;
      sub = `${up} of ${multi.length} improved since ${since}, by best estimated one-rep max per session.`;
    }
    const prs = L.prs().filter(x => x.t >= from).slice(0, 6);
    return `<header class="top"><h1>Progress</h1></header>
      ${seg([[30, '30 days'], [90, '90 days'], [365, '1 year'], [0, 'All']], U.range, 'range')}
      <section class="verdict"><h2>${esc(head)}</h2><p>${esc(sub)}</p></section>
      ${tr.length ? `<section class="block"><h2>Lifts</h2><div class="list">${tr.slice(0, 12).map(t => `
        <button class="lrow" data-a="open-lift" data-id="${esc(t.id)}"><span class="lrow-l"><b>${esc(L.exercise(t.id).name)}</b><small>${plural(t.n, 'session')}</small></span>
          ${spark(t.points)}<span class="lrow-r"><b class="num">${valText(t.last, t.mode)}</b>${t.n > 1 ? deltaTag(t.delta, t.mode) : '<span class="delta flat">First session</span>'}</span></button>`).join('')}</div></section>` : ''}
      <section class="block"><h2>Workouts per week</h2><div class="card">${weeklyBars(ws => ws.length, v => plural(v, 'workout'), 'Workouts per week, last 12 weeks', 4)}</div></section>
      <section class="block"><h2>Weight lifted per week</h2><div class="card">${weeklyBars(ws => ws.reduce((s, w) => s + L.stats(w).vol, 0), v => `${L.fmtInt(v)} ${unit()}`, 'Weight lifted per week, last 12 weeks')}</div></section>
      ${prs.length ? `<section class="block"><h2>Records</h2><div class="list">${prs.map(x => `
        <button class="row" data-a="open-lift" data-id="${esc(x.id)}"><span class="row-l">${esc(L.exercise(x.id).name)}<small>${L.fmtDate(x.t)}</small></span>
          <span class="row-r"><b class="num">${valText(x.value, x.mode)}</b></span></button>`).join('')}</div></section>` : ''}`;
  }

  // ---------- History ----------
  function viewHistory() {
    const fin = L.finished();
    let html = `<header class="top"><h1>History</h1><button class="link" data-a="log-past">Log a past workout</button></header>`;
    if (!fin.length) return html + `<div class="empty"><h2>No workouts yet</h2><p>Every workout you finish is kept here with its location, exercises and sets.</p></div>`;
    let month = '';
    fin.forEach(w => {
      const d = new Date(w.start), m = `${L.MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`;
      if (m !== month) { html += `${month ? '</div>' : ''}<h3>${m}</h3><div class="list">`; month = m; }
      html += workoutRow(w);
    });
    return html + '</div>';
  }
  const TABS = { today: viewToday, muscles: viewMuscles, progress: viewProgress, history: viewHistory };

  // ---------- pages ----------
  const PAGES = {
    lift(l, i) {
      const ex = L.exercise(l.id), arr = L.sessions(l.id), mode = arr.mode || 'load';
      const metric = mode === 'reps' ? 'best' : (l.metric || 'best');
      const fmt = metric === 'vol' ? v => `${L.fmtInt(v)} ${unit()}` : v => valText(v, mode);
      const val = s => metric === 'top' ? s.top : metric === 'vol' ? s.vol : s.best;
      let body;
      if (!arr.length) {
        body = `<div class="empty"><h2>Not logged yet</h2><p>Add ${esc(ex.name.toLowerCase())} to a workout and its progress shows up here.</p></div>`;
      } else {
        const pts = arr.map(s => ({ t: s.t, v: val(s) })), first = pts[0], last = pts[pts.length - 1];
        const bestS = arr.reduce((a, s) => s.best > a.best ? s : a, arr[0]);
        let heavy = null;
        arr.forEach(s => s.sets.forEach(x => { if (!heavy || x.w > heavy.w || (x.w === heavy.w && x.r > heavy.r)) heavy = x; }));
        body = `${mode === 'load' ? seg([['best', 'Est. 1RM'], ['top', 'Top weight'], ['vol', 'Volume']], metric, 'metric') : ''}
          <div class="bignum"><b class="num">${fmt(last.v)}</b>${pts.length > 1 ? `${deltaTag(last.v - first.v, metric === 'vol' ? 'load' : mode)}<small>since ${L.fmtDate(first.t)}</small>` : '<small>First session</small>'}</div>
          <div class="card">${lineChart(pts, fmt)}</div>
          <div class="trio card"><div><b class="num">${valText(bestS.best, mode)}</b><small>${mode === 'reps' ? 'Most reps' : 'Best est. 1RM'}</small></div>
            <div><b class="num">${mode === 'reps' ? arr.length : `${L.fmtW(heavy.w)} × ${heavy.r}`}</b><small>${mode === 'reps' ? 'Sessions' : 'Heaviest set'}</small></div>
            <div><b class="num">${mode === 'reps' ? L.fmtAgo(arr[arr.length - 1].t) : arr.length}</b><small>${mode === 'reps' ? 'Last done' : 'Sessions'}</small></div></div>
          <div class="list">${stepper('Target reps', 'tr:' + l.id, L.targetReps(l.id), 'Weight goes up once every set reaches this')}</div>
          <section class="block"><h2>Sessions</h2><div class="list">${arr.slice().reverse().slice(0, 40).map(s => `
            <button class="row" data-a="open-workout" data-id="${s.wid}"><span class="row-l">${L.fmtDate(s.t)}${s.pr ? '<em class="tag">Record</em>' : ''}</span><span class="row-r num">${esc(L.setsText(s.sets))}</span></button>`).join('')}</div></section>`;
      }
      return `${pageHead('')}<main class="scroll" data-scroll="L${i}"><div class="page-h"><h1>${esc(ex.name)}</h1><p>${L.MUSCLE[ex.muscle].name}, ${ex.eq}</p></div>${body}</main>`;
    },

    muscle(l, i) {
      const m = L.MUSCLE[l.id], p = L.P(), ws = L.weekStart(Date.now());
      const now = L.muscleSets(ws, L.addDays(ws, 7))[m.id] || 0, last = L.lastTrained()[m.id];
      const items = [];
      for (let k = 7; k >= 0; k--) {
        const a = L.addDays(ws, -7 * k), v = L.muscleSets(a, L.addDays(a, 7))[m.id] || 0;
        items.push({ v, on: k === 0, label: k === 0 ? 'Now' : k % 2 === 1 ? L.fmtDate(a) : '', tip: `${L.fmtSets(v)} sets`, sub: k === 0 ? 'This week' : 'Week of ' + L.fmtDate(a) });
      }
      const exs = L.allExercises().filter(e => e.muscle === m.id)
        .sort((a, b) => L.sessions(b.id).length - L.sessions(a.id).length || a.order - b.order);
      const a = L.active();
      return `${pageHead('')}<main class="scroll" data-scroll="L${i}"><div class="page-h"><h1>${m.name}</h1>
          <p>${last ? 'Last trained ' + L.fmtAgo(last).toLowerCase() : 'Not trained yet'}</p></div>
        <div class="bignum"><b class="num">${L.fmtSets(now)}</b><small>of ${p.target} sets this week</small></div>
        <div class="card">${barChart(items, { target: p.target, min: p.target, aria: `${m.name} sets per week, last 8 weeks` })}<p class="chart-note">Dashed line: your target of ${p.target} sets a week</p></div>
        <button class="btn ${a ? 'quiet' : 'primary'}" data-a="train-muscle" data-id="${m.id}">${a ? `Add ${m.name.toLowerCase()} exercises to this workout` : `Start a ${m.name.toLowerCase()} workout`}</button>
        <section class="block"><h2>Exercises</h2><div class="list">${exs.map(e => {
          const s = L.sessions(e.id), ls = s[s.length - 1];
          return `<button class="row" data-a="open-lift" data-id="${esc(e.id)}"><span class="row-l">${esc(e.name)}<small>${ls ? `${esc(L.setsText(ls.sets))}, ${L.fmtAgo(ls.t).toLowerCase()}` : cap(e.eq)}</small></span><span class="chev">${I.right}</span></button>`;
        }).join('')}</div></section></main>`;
    },

    workout(l, i) {
      const w = S.db.workouts[l.id];
      if (!w || w.del) return `${pageHead('')}<main class="scroll"><div class="empty"><h2>This workout was deleted</h2></div></main>`;
      const st = L.stats(w), d = new Date(w.start), u = w.unit || unit();
      return `${pageHead('', `<button class="link" data-a="edit-workout" data-id="${w.id}">Edit</button>`)}
        <main class="scroll" data-scroll="L${i}"><div class="page-h"><h1>${esc(L.title(w))}</h1>
          <p>${L.DAYS_LONG[d.getDay()]}, ${L.fmtDate(w.start, true)} at ${L.fmtTime(w.start)}${w.loc ? `<br>${esc(w.loc)}` : ''}</p></div>
        <div class="trio card"><div><b class="num">${L.fmtDur(st.dur).replace(' min', '')}</b><small>${st.dur >= 3600000 ? 'duration' : st.dur < 90000 ? 'minute' : 'minutes'}</small></div>
          <div><b class="num">${st.sets}</b><small>sets</small></div><div><b class="num">${compact(st.vol)}</b><small>${unit()} lifted</small></div></div>
        ${(w.ex || []).map(e => {
          const ex = L.exercise(e.id), ses = L.sessions(e.id).find(s => s.wid === w.id);
          return `<section class="wex"><button class="wex-h" data-a="open-lift" data-id="${esc(e.id)}"><b>${esc(ex.name)}</b>${ses && ses.pr ? '<em class="tag">Record</em>' : ''}<span class="chev">${I.right}</span></button>
            ${(e.sets || []).filter(s => s.done).map((s, n) => `<div class="wset"><span class="num">${n + 1}</span><span class="num">${s.w ? `${L.fmtW(s.w)} ${u} × ${s.r}` : plural(s.r, 'rep')}</span></div>`).join('')}</section>`;
        }).join('')}
        ${w.note ? `<section class="block"><h2>Notes</h2><p class="note">${esc(w.note)}</p></section>` : ''}
        <button class="btn quiet" data-a="repeat" data-id="${w.id}">Repeat this workout</button>
        <button class="btn danger-quiet" data-a="ask-delete" data-id="${w.id}">Delete workout</button></main>`;
    }
  };

  // ---------- the logger ----------
  function prSet(e, w) {
    const bb = L.bestBefore(e.id, w);
    if (!bb.n) return -1;
    const p = unit(); let best = bb.best, at = -1;
    e.sets.forEach((s, i) => {
      if (!s.done || !(s.r > 0)) return;
      const wt = L.conv(s.w || 0, w.unit || p, p);
      const v = bb.mode === 'reps' && !wt ? s.r : L.e1rm(wt, s.r);
      if (v > best + 1e-6) { best = v; at = i; }
    });
    return at;
  }
  function viewLogger(l, i) {
    const w = W(l);
    if (!w || w.del) return `${pageHead('')}<main class="scroll"></main>`;
    const live = !w.end, u = w.unit || unit();
    const exHtml = (w.ex || []).map((e, ei) => {
      const ex = L.exercise(e.id), plan = L.planFor(e.id, w), pr = prSet(e, w);
      const bw = ex.eq === 'bodyweight';
      return `<section class="ex"><div class="ex-h"><button class="ex-name" data-a="ex-menu" data-e="${ei}"><b>${esc(ex.name)}</b><small>${L.MUSCLE[ex.muscle].name}</small></button>
          <button class="icon" data-a="ex-menu" data-e="${ei}" aria-label="Options for ${esc(ex.name)}">${I.more}</button></div>
        ${live ? `<p class="hint">${esc(plan.hint)}</p>` : ''}
        <div class="sets"><div class="set head"><span>Set</span><span>Last time</span><span>${bw ? '+' + u : u}</span><span>Reps</span><span></span></div>
        ${e.sets.map((s, si) => {
          const pv = plan.prev && plan.prev[si];
          return `<div class="set${s.done ? ' done' : ''}"><span class="set-n num">${pr === si ? '<em class="tag">PR</em>' : si + 1}</span>
            <span class="set-prev num">${pv ? (pv.w ? `${L.fmtW(pv.w)} × ${pv.r}` : pv.r + ' reps') : ''}</span>
            <input class="num cell" inputmode="decimal" enterkeyhint="done" data-i="set" data-f="w" data-e="${ei}" data-s="${si}" value="${s.w == null ? '' : s.w}" placeholder="${bw ? 'BW' : '0'}" aria-label="Weight, set ${si + 1}">
            <input class="num cell" inputmode="numeric" enterkeyhint="done" data-i="set" data-f="r" data-e="${ei}" data-s="${si}" value="${s.r == null ? '' : s.r}" placeholder="0" aria-label="Reps, set ${si + 1}">
            <button class="check${s.done ? ' on' : ''}" data-a="check" data-e="${ei}" data-s="${si}" aria-pressed="${!!s.done}" aria-label="Set ${si + 1} done">${I.check}</button></div>`;
        }).join('')}</div>
        <div class="set-acts"><button data-a="add-set" data-e="${ei}">Add set</button>${e.sets.length > 1 ? `<button data-a="rm-set" data-e="${ei}">Remove last set</button>` : ''}</div></section>`;
    }).join('');
    const dt = new Date(w.start - new Date(w.start).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    const head = live
      ? `<header class="bar"><button class="icon" data-a="back" aria-label="Minimize workout">${I.down}</button><div class="bar-t num" id="clock">${L.fmtClock(Date.now() - w.start)}</div><div class="bar-r"><button class="btn primary sm" data-a="finish">Finish</button></div></header>`
      : `<header class="bar"><span class="bar-pad"></span><div class="bar-t">Edit workout</div><div class="bar-r"><button class="btn primary sm" data-a="edit-done">Done</button></div></header>`;
    return `${head}<main class="scroll" data-scroll="L${i}">
      <input class="title-in" data-i="wname" value="${esc(w.name || '')}" placeholder="${esc(L.autoName(w))}" aria-label="Workout name" maxlength="60" enterkeyhint="done">
      <div class="meta"><button class="chip" data-a="loc">${I.pin}<span>${esc(w.loc || 'Add location')}</span></button></div>
      ${live ? '' : `<div class="list"><label class="row"><span class="row-l">Date</span><input type="datetime-local" data-i="wstart" value="${dt}"></label>
        <label class="row"><span class="row-l">Minutes</span><input class="num cell" inputmode="numeric" data-i="wdur" value="${Math.max(1, Math.round((w.end - w.start) / 60000))}"></label></div>`}
      ${exHtml}
      <button class="btn quiet" data-a="add-ex">${I.plus}<span>Add exercise</span></button>
      <textarea class="notes" data-i="wnote" placeholder="Notes" rows="2" aria-label="Notes">${esc(w.note || '')}</textarea>
      <button class="btn danger-quiet" data-a="${live ? 'ask-discard' : 'ask-delete'}" data-id="${w.id}">${live ? 'Discard workout' : 'Delete workout'}</button>
      </main>${live && U.rest ? `<div class="rest" id="rest"><i id="rest-fill"></i><span>Rest</span><b class="num" id="rest-t">${L.fmtClock(U.rest.end - Date.now() + 999)}</b>
        <button data-a="rest-add" data-d="-15" aria-label="15 seconds less">−15</button><button data-a="rest-add" data-d="15" aria-label="15 seconds more">+15</button><button data-a="rest-skip">Skip</button></div>` : ''}`;
  }
  function finishWorkout(w, markAll) {
    (w.ex || []).forEach(e => {
      if (markAll) e.sets.forEach(s => { if (s.r > 0) s.done = true; });
      e.sets = e.sets.filter(s => s.done && s.r > 0);
    });
    w.ex = w.ex.filter(e => e.sets.length);
    const stale = Date.now() - (w.u || w.start) > 3 * 3600000;
    w.end = stale ? Math.max(w.u, w.start + 60000) : Date.now();
    if (!(w.name || '').trim()) w.name = L.autoName(w);
    U.rest = null;
    L.commit(w);
    L.sync();
  }

  // ---------- sheets ----------
  function pickList(l) {
    const q = l.q.trim().toLowerCase(), inW = new Set(l.have || []);
    const list = L.allExercises().filter(e => (!l.muscles.length || l.muscles.includes(e.muscle)) && (!q || e.name.toLowerCase().includes(q)));
    let html = '';
    L.MUSCLES.forEach(m => {
      const rows = list.filter(e => e.muscle === m.id).sort((a, b) => L.sessions(b.id).length - L.sessions(a.id).length || a.order - b.order);
      if (!rows.length) return;
      html += `<h3>${m.name}</h3><div class="list">${rows.map(e => {
        const on = l.picked.includes(e.id), s = L.sessions(e.id), ls = s[s.length - 1], has = inW.has(e.id);
        return `<button class="pick${on ? ' on' : ''}" data-a="pick" data-id="${esc(e.id)}" aria-pressed="${on}" ${has ? 'disabled' : ''}>
          <span class="row-l">${esc(e.name)}<small>${has ? 'Already in this workout' : ls ? `${esc(L.setsText(ls.sets))}, ${L.fmtAgo(ls.t).toLowerCase()}` : cap(e.eq)}</small></span>
          <i class="tick">${on ? I.check : ''}</i></button>`;
      }).join('')}</div>`;
    });
    html += `<button class="btn quiet" data-a="new-ex">${I.plus}<span>${q && !list.length ? `Create “${esc(l.q.trim())}”` : 'Create your own exercise'}</span></button>`;
    return html;
  }
  const pickCta = l => l.mode === 'start'
    ? (l.picked.length ? `Start with ${plural(l.picked.length, 'exercise')}` : 'Start an empty workout')
    : (l.picked.length ? `Add ${plural(l.picked.length, 'exercise')}` : 'Choose exercises');

  const SHEETS = {
    picker(l, i) {
      return `${sheetHead(l.mode === 'start' ? 'Start workout' : 'Add exercises')}
        <div class="sheet-fixed">
          ${l.mode === 'start' ? `<div class="meta"><button class="chip" data-a="loc">${I.pin}<span>${esc(l.loc || 'Add location')}</span></button></div>` : ''}
          <label class="search">${I.search}<input type="search" data-i="q" value="${esc(l.q)}" placeholder="Search exercises" autocorrect="off" enterkeyhint="search" aria-label="Search exercises"></label>
          <div class="chips" data-scroll="chips${i}">${L.MUSCLES.map(m => `<button class="chip${l.muscles.includes(m.id) ? ' on' : ''}" data-a="pick-muscle" data-id="${m.id}" aria-pressed="${l.muscles.includes(m.id)}">${m.name}</button>`).join('')}</div>
        </div>
        <div class="scroll sheet-body" data-scroll="L${i}" id="pick-list">${pickList(l)}</div>
        <footer class="sheet-foot"><button class="btn primary" id="pick-go" data-a="pick-go" ${l.mode === 'add' && !l.picked.length ? 'disabled' : ''}>${pickCta(l)}</button></footer>`;
    },

    newex(l) {
      return `${sheetHead('New exercise')}<form class="sheet-body" data-s="newex">
        <label class="field"><span>Name</span><input name="exname" value="${esc(l.exName || '')}" maxlength="50" autocapitalize="sentences"></label>
        <label class="field"><span>Main muscle</span><select name="muscle">${L.MUSCLES.map(m => `<option value="${m.id}" ${m.id === l.muscle ? 'selected' : ''}>${m.name}</option>`).join('')}</select></label>
        <label class="field"><span>Equipment</span><select name="eq">${window.LIFT_EQUIPMENT.map(e => `<option value="${e}">${cap(e)}</option>`).join('')}</select></label>
        <button class="btn primary">Save exercise</button></form>`;
    },

    loc(l) {
      const p = L.P(), cur = l.cur || '';
      return `${sheetHead('Location')}<div class="sheet-body">
        ${(p.locs || []).length ? `<div class="list">${p.locs.map(x => `<div class="row split"><button class="row-main" data-a="loc-set" data-v="${esc(x)}">${esc(x)}${x === cur ? `<i class="tick">${I.check}</i>` : ''}</button>
          <button class="icon sm" data-a="loc-del" data-v="${esc(x)}" aria-label="Forget ${esc(x)}">${I.x}</button></div>`).join('')}</div>` : ''}
        <form data-s="loc" class="inline"><input name="loc" placeholder="Gym name, home, hotel" maxlength="40" autocapitalize="words" aria-label="New location"><button class="btn primary sm">Add</button></form>
        ${cur ? '<button class="btn quiet" data-a="loc-set" data-v="">No location</button>' : ''}</div>`;
    },

    exmenu(l) {
      const w = W(U.layers[U.layers.length - 2]), e = w.ex[l.e], ex = L.exercise(e.id), n = w.ex.length;
      return `${sheetHead(ex.name)}<div class="sheet-body">
        <div class="list">${stepper('Target reps', 'tr:' + e.id, L.targetReps(e.id), 'Weight goes up once every set reaches this')}</div>
        <div class="list"><button class="row" data-a="open-lift" data-id="${esc(e.id)}"><span class="row-l">See progress</span><span class="chev">${I.right}</span></button>
          ${l.e > 0 ? `<button class="row" data-a="ex-move" data-d="-1"><span class="row-l">Move up</span></button>` : ''}
          ${l.e < n - 1 ? `<button class="row" data-a="ex-move" data-d="1"><span class="row-l">Move down</span></button>` : ''}</div>
        <button class="btn danger-quiet" data-a="ex-remove">Remove from workout</button></div>`;
    },

    finish(l) {
      return `${sheetHead('Finish workout')}<div class="sheet-body"><p class="note">${plural(l.open, 'set')} ${l.open === 1 ? "isn't" : "aren't"} checked off. Sets that aren't checked off are not saved.</p>
        <button class="btn primary" data-a="finish-go" data-all="1">Check them all off and finish</button>
        <button class="btn quiet" data-a="finish-go">Finish without them</button></div>`;
    },

    summary(l, i) {
      const w = S.db.workouts[l.wid], st = L.stats(w);
      const recs = (w.ex || []).map(e => ({ e, s: L.sessions(e.id).find(s => s.wid === w.id) })).filter(x => x.s && x.s.pr);
      const arrMode = id => L.sessions(id).mode;
      return `${sheetHead('Workout saved')}<div class="scroll sheet-body" data-scroll="L${i}">
        <div class="page-h"><h1>${esc(L.title(w))}</h1><p>${esc([w.loc, L.fmtDate(w.start)].filter(Boolean).join(', '))}</p></div>
        <div class="trio card"><div><b class="num">${L.fmtDur(st.dur).replace(' min', '')}</b><small>${st.dur >= 3600000 ? 'duration' : st.dur < 90000 ? 'minute' : 'minutes'}</small></div>
          <div><b class="num">${st.sets}</b><small>sets</small></div><div><b class="num">${compact(st.vol)}</b><small>${unit()} lifted</small></div></div>
        ${recs.length ? `<section class="block"><h2>${recs.length === 1 ? 'New record' : 'New records'}</h2><div class="list">${recs.map(x => `<div class="row"><span class="row-l">${esc(L.exercise(x.e.id).name)}<small>${arrMode(x.e.id) === 'reps' ? 'Most reps' : 'Best estimated one-rep max'}</small></span>
          <span class="row-r"><b class="num">${valText(x.s.best, arrMode(x.e.id))}</b>${deltaTag(x.s.best - x.s.prev, arrMode(x.e.id))}</span></div>`).join('')}</div></section>` : ''}
        <section class="block"><h2>Muscles worked</h2><div class="list">${st.muscles.map(m => `<div class="row"><span class="row-l">${L.MUSCLE[m].name}</span><span class="row-r"><b class="num">${st.mus[m]}</b> ${st.mus[m] === 1 ? 'set' : 'sets'}</span></div>`).join('')}</div></section>
        </div><footer class="sheet-foot"><button class="btn primary" data-a="back">Done</button></footer>`;
    },

    plan(l, i) {
      const plan = L.P().plan || {};
      return `${sheetHead('Weekly split')}<div class="scroll sheet-body" data-scroll="L${i}">
        <p class="note">Start from a common split, then adjust any day.</p>
        <div class="chips wrap">${Object.keys(PRESETS).map(k => `<button class="chip" data-a="plan-preset" data-v="${k}">${PRESETS[k].name}</button>`).join('')}<button class="chip" data-a="plan-preset" data-v="">Clear</button></div>
        <div class="list">${[0, 1, 2, 3, 4, 5, 6].map(d => {
          const ids = plan[d] || [], openDay = l.day === d;
          return `<div class="plan-day"><button class="row" data-a="plan-day" data-d="${d}" aria-expanded="${openDay}"><span class="row-l">${L.DAYS_LONG[(d + 1) % 7]}</span>
            <span class="row-r${ids.length ? '' : ' dim'}">${esc(L.muscleLabel(ids) || 'Rest')}</span></button>
            ${openDay ? `<div class="chips wrap in">${L.MUSCLES.map(m => `<button class="chip${ids.includes(m.id) ? ' on' : ''}" data-a="plan-muscle" data-d="${d}" data-id="${m.id}" aria-pressed="${ids.includes(m.id)}">${m.name}</button>`).join('')}</div>` : ''}</div>`;
        }).join('')}</div></div><footer class="sheet-foot"><button class="btn primary" data-a="back">Done</button></footer>`;
    },

    profile(l, i) {
      const p = L.P(), u = S.session.user, n = L.pending(), inv = l.inv;
      const syncText = n ? `${plural(n, 'change')} waiting to sync${S.sync.state === 'offline' ? '. You are offline.' : ''}`
        : S.sync.at ? `Everything is saved to your account` : 'Saved on this phone';
      let partner = '';
      if (inv && inv.partner) partner = `<section class="block"><h2>Training partner</h2><div class="list"><div class="row"><span class="row-l">${esc(inv.partner)}<small>Has their own account. You can't see each other's workouts.</small></span></div></div></section>`;
      else if (inv && inv.code) partner = `<section class="block"><h2>Invite your training partner</h2><div class="card invite"><b class="num">${esc(inv.code.slice(0, 4))} ${esc(inv.code.slice(4))}</b>
        <p>They open lift.vibgen.com, choose Create account and enter this code. It works once. Their workouts stay separate from yours.</p></div></section>`;
      return `${sheetHead('Profile')}<div class="scroll sheet-body" data-scroll="L${i}">
        <div class="list"><label class="row"><span class="row-l">Name</span><input class="row-in" data-i="pname" value="${esc(p.name || '')}" placeholder="${esc(u.username)}" maxlength="30" aria-label="Name"></label>
          <div class="row"><span class="row-l">Username</span><span class="row-r">${esc(u.username)}</span></div></div>
        <section class="block"><h2>Training</h2><div class="list">
          <div class="row"><span class="row-l">Units</span>${seg([['lb', 'lb'], ['kg', 'kg']], p.unit, 'unit')}</div>
          ${stepper('Sets for a new exercise', 'sets', p.sets)}
          ${stepper('Target reps', 'reps', p.reps, 'Per set, unless an exercise has its own')}
          ${stepper('Weekly sets per muscle', 'target', p.target, '10 to 20 suits most people building muscle')}
          ${stepper('Rest timer', 'rest', p.rest ? L.fmtClock(p.rest * 1000) : 'Off')}</div></section>
        ${partner}
        <section class="block"><h2>Account</h2><p class="note">${esc(syncText)}</p><div class="list">
          <button class="row" data-a="password"><span class="row-l">Change password</span><span class="chev">${I.right}</span></button>
          <button class="row" data-a="export"><span class="row-l">Export my data</span><span class="chev">${I.right}</span></button></div>
          <button class="btn quiet" data-a="ask-signout">Sign out</button></section></div>`;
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
        <button class="btn quiet" data-a="back">Cancel</button></div>`;
    }
  };

  // ---------- actions ----------
  function startPicker(muscles) {
    const p = L.P(), last = L.finished()[0];
    open({ k: 'sheet', name: 'picker', tall: true, mode: 'start', muscles: muscles || [], picked: [], q: '', loc: (last && last.loc) || (p.locs || [])[0] || '' });
  }
  function rememberLoc(name) {
    const p = L.P();
    if (name && !(p.locs || []).includes(name)) { p.locs = (p.locs || []).concat([name]).slice(-12); L.touchProfile(); }
  }
  function loggerLayer() { return U.layers.slice().reverse().find(x => x.k === 'logger'); }

  const A = {
    back: () => back(),
    tab: d => { U.tab = d.v; render(); const el = root.querySelector('.tabview > .scroll'); if (el) el.scrollTop = 0; },
    'auth-mode': d => {
      const f = root.querySelector('form[data-s="auth"]');
      if (f) U.auth.username = f.elements.username.value;
      U.auth.mode = d.v; U.auth.error = ''; render();
    },
    profile: () => {
      const l = { k: 'sheet', name: 'profile', tall: true, inv: null };
      open(l);
      L.invite().then(r => { if (r.ok && top() === l) { l.inv = r; render(); } }).catch(() => {});
    },
    start: () => {
      if (L.active()) return A.resume();
      const planned = (L.P().plan || {})[todayIdx()] || [];
      startPicker(planned.slice());
    },
    resume: () => { const a = L.active(); if (a) open({ k: 'logger', wid: a.id }); },
    plan: () => open({ k: 'sheet', name: 'plan', tall: true, day: null }),
    week: d => { U.weekOff = Math.min(0, U.weekOff + Number(d.d)); render(); },
    range: d => { U.range = Number(d.v); render(); },
    metric: d => { top().metric = d.v; render(); },
    'open-muscle': d => open({ k: 'page', name: 'muscle', id: d.id }),
    'open-lift': d => open({ k: 'page', name: 'lift', id: d.id }),
    'open-workout': d => open({ k: 'page', name: 'workout', id: d.id }),
    'train-muscle': d => {
      const a = L.active();
      if (a) open({ k: 'sheet', name: 'picker', tall: true, mode: 'add', direct: a.id, muscles: [d.id], picked: [], q: '', have: a.ex.map(e => e.id) });
      else startPicker([d.id]);
    },
    'log-past': () => {
      const now = Date.now();
      const w = { id: L.uuid(), start: now - 3600000, end: now, name: '', loc: '', note: '', unit: unit(), ex: [] };
      L.commit(w);
      open({ k: 'logger', wid: w.id, isNew: true });
    },
    'edit-workout': d => open({ k: 'logger', wid: d.id }),
    'edit-done': () => {
      const l = top(), w = W(l);
      w.ex.forEach(e => { e.sets = e.sets.filter(s => s.done && s.r > 0); });
      w.ex = w.ex.filter(e => e.sets.length);
      if (!w.ex.length && l.isNew) L.removeWorkout(w.id);
      else { if (!(w.name || '').trim()) w.name = L.autoName(w); rememberLoc(w.loc); L.commit(w); }
      back();
    },
    repeat: d => {
      const src = S.db.workouts[d.id];
      if (L.active()) { toast('Finish the workout in progress first'); return; }
      const w = { id: L.uuid(), start: Date.now(), end: null, name: src.name || '', loc: src.loc || '', note: '', unit: unit(), ex: [] };
      w.ex = (src.ex || []).map(e => L.newEntry(e.id, w));
      L.commit(w);
      swap(top(), { k: 'logger', wid: w.id });
    },

    // picker
    pick: d => {
      const l = top(), i = l.picked.indexOf(d.id);
      if (i < 0) l.picked.push(d.id); else l.picked.splice(i, 1);
      render();
    },
    'pick-muscle': d => {
      const l = top(), i = l.muscles.indexOf(d.id);
      if (i < 0) l.muscles.push(d.id); else l.muscles.splice(i, 1);
      render();
      const el = document.getElementById('pick-list'); if (el) el.scrollTop = 0;
    },
    'pick-go': () => {
      const l = top();
      if (l.mode === 'start') {
        const w = { id: L.uuid(), start: Date.now(), end: null, name: '', loc: l.loc || '', note: '', unit: unit(), ex: [] };
        w.ex = l.picked.map(id => L.newEntry(id, w));
        rememberLoc(w.loc);
        L.commit(w);
        swap(l, { k: 'logger', wid: w.id });
      } else {
        const w = l.direct ? S.db.workouts[l.direct] : W(U.layers[U.layers.length - 2]);
        l.picked.forEach(id => w.ex.push(L.newEntry(id, w)));
        L.commit(w);
        if (l.direct) swap(l, { k: 'logger', wid: w.id }); else back();
      }
    },
    'new-ex': () => { const l = top(); open({ k: 'sheet', name: 'newex', exName: l.q.trim(), muscle: l.muscles[0] || 'chest' }); },

    // location
    loc: () => {
      const l = top();
      open({ k: 'sheet', name: 'loc', cur: l.k === 'logger' ? W(l).loc : l.loc });
    },
    'loc-set': d => setLoc(d.v),
    'loc-del': d => { const p = L.P(); p.locs = (p.locs || []).filter(x => x !== d.v); L.touchProfile(); render(); },

    // logger
    check: (d, el) => {
      const w = W(top()), set = w.ex[d.e].sets[d.s];
      if (!set.done && !(set.r > 0)) {
        toast('Enter the reps first');
        const inp = el.parentNode.querySelector('[data-f="r"]'); if (inp) inp.focus();
        return;
      }
      set.done = !set.done;
      const rest = L.P().rest;
      if (set.done && !w.end && rest > 0) U.rest = { end: Date.now() + rest * 1000, total: rest * 1000 };
      L.commit(w); render();
    },
    'add-set': d => {
      const w = W(top()), e = w.ex[d.e], last = e.sets[e.sets.length - 1];
      e.sets.push({ w: last ? last.w : null, r: last ? last.r : L.targetReps(e.id), done: false });
      L.commit(w); render();
    },
    'rm-set': d => { const w = W(top()), e = w.ex[d.e]; e.sets.pop(); L.commit(w); render(); },
    'add-ex': () => {
      const w = W(top());
      open({ k: 'sheet', name: 'picker', tall: true, mode: 'add', muscles: [], picked: [], q: '', have: w.ex.map(e => e.id) });
    },
    'ex-menu': d => open({ k: 'sheet', name: 'exmenu', e: Number(d.e) }),
    'ex-move': d => {
      const l = top(), w = W(U.layers[U.layers.length - 2]), j = l.e + Number(d.d);
      const x = w.ex.splice(l.e, 1)[0]; w.ex.splice(j, 0, x);
      L.commit(w); back();
    },
    'ex-remove': () => {
      const l = top(), w = W(U.layers[U.layers.length - 2]);
      w.ex.splice(l.e, 1); L.commit(w); back();
    },
    'rest-add': d => { if (U.rest) { U.rest.end += Number(d.d) * 1000; U.rest.total = Math.max(U.rest.total, U.rest.end - Date.now()); tick(); } },
    'rest-skip': () => { U.rest = null; const r = document.getElementById('rest'); if (r) r.remove(); },
    finish: () => {
      const l = top(), w = W(l);
      let done = 0, openSets = 0;
      w.ex.forEach(e => e.sets.forEach(s => { if (s.done && s.r > 0) done++; else if (s.r > 0 && (s.w > 0 || L.exercise(e.id).eq === 'bodyweight')) openSets++; }));
      if (!done && !openSets) {
        return open({ k: 'sheet', name: 'confirm', title: 'Nothing logged yet', body: 'No sets are checked off, so there is nothing to save. Keep going, or discard this workout.', cta: 'Discard workout', danger: true,
          fn: () => { L.removeWorkout(w.id); U.rest = null; back(2); } });
      }
      if (openSets) return open({ k: 'sheet', name: 'finish', open: openSets });
      finishWorkout(w); rememberLoc(w.loc);
      swap(l, { k: 'sheet', name: 'summary', tall: true, wid: w.id });
    },
    'finish-go': d => {
      const lg = U.layers[U.layers.length - 2], w = W(lg);
      const anyDone = w.ex.some(e => e.sets.some(s => s.done && s.r > 0));
      if (!d.all && !anyDone) { L.removeWorkout(w.id); U.rest = null; toast('Workout discarded'); return back(2); }
      finishWorkout(w, !!d.all); rememberLoc(w.loc);
      // drop the small sheet, turn the logger into the summary
      U.layers.pop();
      Object.keys(lg).forEach(k => delete lg[k]);
      Object.assign(lg, { k: 'sheet', name: 'summary', tall: true, wid: w.id, fresh: true });
      history.back();
    },
    'ask-discard': d => open({ k: 'sheet', name: 'confirm', title: 'Discard this workout?', body: 'Everything logged in this workout is removed. This cannot be undone.', cta: 'Discard workout', danger: true,
      fn: () => { L.removeWorkout(d.id); U.rest = null; toast('Workout discarded'); back(2); } }),
    'ask-delete': d => open({ k: 'sheet', name: 'confirm', title: 'Delete this workout?', body: 'Its sets come out of your history, records and charts. This cannot be undone.', cta: 'Delete workout', danger: true,
      fn: () => { const n = U.layers.filter(x => x.wid === d.id || x.id === d.id).length + 1; L.removeWorkout(d.id); toast('Workout deleted'); back(n); } }),
    'confirm-yes': () => top().fn(),

    // plan
    'plan-preset': d => {
      const p = L.P(), preset = PRESETS[d.v]; p.plan = {};
      if (preset) for (const day in preset.days) p.plan[day] = PRESET_SETS[preset.days[day]].slice();
      top().day = null; L.touchProfile(); render();
    },
    'plan-day': d => { const l = top(), n = Number(d.d); l.day = l.day === n ? null : n; render(); },
    'plan-muscle': d => {
      const p = L.P(); p.plan = p.plan || {};
      const ids = (p.plan[d.d] || []).slice(), i = ids.indexOf(d.id);
      if (i < 0) ids.push(d.id); else ids.splice(i, 1);
      p.plan[d.d] = L.MUSCLES.map(m => m.id).filter(id => ids.includes(id));
      L.touchProfile(); render();
    },

    // profile
    unit: d => { L.P().unit = d.v; L.touchProfile(); render(); },
    step: d => {
      const p = L.P(), n = Number(d.d);
      if (d.k.startsWith('tr:')) {
        const id = d.k.slice(3); p.tr = p.tr || {};
        p.tr[id] = Math.min(30, Math.max(1, L.targetReps(id) + n));
      } else if (d.k === 'sets') p.sets = Math.min(8, Math.max(1, p.sets + n));
      else if (d.k === 'reps') p.reps = Math.min(30, Math.max(1, p.reps + n));
      else if (d.k === 'target') p.target = Math.min(30, Math.max(2, p.target + n));
      else if (d.k === 'rest') p.rest = Math.min(600, Math.max(0, p.rest + n * 15));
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
  function setLoc(v) {
    const below = U.layers[U.layers.length - 2];
    if (below.k === 'logger') { const w = W(below); w.loc = v; L.commit(w); } else below.loc = v;
    rememberLoc(v);
    back();
  }

  // ---------- typing ----------
  const num = el => { const v = parseFloat(String(el.value).replace(',', '.')); return isNaN(v) || v < 0 ? null : v; };
  const IN = {
    set: (el, d) => {
      const w = W(top()), sets = w.ex[d.e].sets, set = sets[d.s], v = num(el);
      if (d.f === 'w') {
        const old = set.w; set.w = v;
        // carry a new weight down to the sets below that have not been done yet
        for (let j = Number(d.s) + 1; j < sets.length; j++) {
          if (sets[j].done || sets[j].w !== old) break;
          sets[j].w = v;
          const all = root.querySelectorAll(`[data-f="w"][data-e="${d.e}"][data-s="${j}"]`), inp = all[all.length - 1];
          if (inp) inp.value = v == null ? '' : v;
        }
      } else set.r = v == null ? null : Math.round(v);
      L.commit(w);
    },
    wname: el => { const w = W(top()); w.name = el.value; L.commit(w); },
    wnote: el => { const w = W(top()); w.note = el.value; L.commit(w); },
    wstart: el => {
      const w = W(top()), t = new Date(el.value).getTime();
      if (!isNaN(t)) { const dur = w.end - w.start; w.start = t; w.end = t + dur; L.commit(w); }
    },
    wdur: el => { const w = W(top()), v = num(el); if (v) { w.end = w.start + Math.round(v) * 60000; L.commit(w); } },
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
        else { a.username = ''; U.tab = 'today'; }
      } catch (e) { a.busy = false; a.error = AUTH_ERR.network; }
      render();
    },
    newex: f => {
      const el = f.elements, name = el.exname.value.trim();
      if (!name) return el.exname.focus();
      const e = L.addCustom(name.charAt(0).toUpperCase() + name.slice(1), el.muscle.value, el.eq.value);
      const below = U.layers[U.layers.length - 2];
      if (below && below.name === 'picker') { below.picked.push(e.id); below.q = ''; if (below.muscles.length && !below.muscles.includes(e.muscle)) below.muscles.push(e.muscle); }
      back();
    },
    loc: f => { const v = f.elements.loc.value.trim(); if (v) setLoc(v); },
    password: async f => {
      const l = top();
      const o = f.elements.old.value, n = f.elements.new.value;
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
  root.addEventListener('focusin', e => { if (e.target.matches('input.cell')) setTimeout(() => { try { e.target.select(); } catch (x) { /* ignore */ } }, 0); });
  root.addEventListener('focusout', () => setTimeout(() => {
    if (typing()) return;
    if (window.scrollY) window.scrollTo(0, 0); // iOS can leave the page shifted after the keyboard closes
    if (U.pendingRender) render();
  }, 50));
  root.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input.cell, input.title-in, input.row-in')) e.target.blur(); });
  const typing = () => { const el = document.activeElement; return !!el && root.contains(el) && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName); };

  // ---------- clocks ----------
  function tick() {
    if (!S.session) return;
    const a = L.active();
    if (a) {
      const t = L.fmtClock(Date.now() - a.start);
      const c = document.getElementById('clock'), m = document.getElementById('mini-clock');
      if (c) c.textContent = t; if (m) m.textContent = t;
    }
    if (U.rest) {
      const left = U.rest.end - Date.now(), r = document.getElementById('rest');
      if (left <= 0) { U.rest = null; if (r) r.remove(); }
      else if (r) {
        document.getElementById('rest-t').textContent = L.fmtClock(left + 999);
        document.getElementById('rest-fill').style.transform = `scaleX(${Math.min(1, left / U.rest.total)})`;
      }
    }
  }
  setInterval(tick, 500);

  // ---------- start ----------
  S.onChange = what => {
    if (what === 'status') return;
    if (what === 'signed-out') { U.layers.length = 0; U.auth.error = 'You were signed out. Sign in again.'; render(); loadStatus(); return; }
    if (typing()) U.pendingRender = true; else render();
  };
  history.replaceState({ d: 0 }, '');
  L.boot();
  render();
  if (!S.session) loadStatus();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
