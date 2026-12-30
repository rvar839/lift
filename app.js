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
    up: svg('<path d="M12 19V6M6 11l6-6 6 6"/>'),
    more: svg('<circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/>'),
    pin: svg('<path d="M12 21s-6.5-5.6-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.3"/>'),
    search: svg('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>'),
    play: svg('<path d="M8 5.5v13l11-6.5z"/>')
  };

  const U = {
    tab: 'today', layers: [], range: 90, rest: null, toast: null, pendingRender: false, sel: null, selDay: 0, scrollTo: null,
    auth: { mode: 'in', busy: false, error: '', status: null, username: '' }
  };
  const top = () => U.layers[U.layers.length - 1];
  const below = () => U.layers[U.layers.length - 2];
  const W = l => S.db.workouts[l.wid];
  const unit = () => L.P().unit;
  const loggerLayer = () => U.layers.slice().reverse().find(x => x.k === 'logger');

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
    let html = `<div class="tabview"><main class="scroll" data-scroll="tab-${U.tab}">${TABS[U.tab]()}</main>${U.tab === 'today' ? ctaBar() : ''}${miniBar()}${tabBar()}</div>`;
    U.layers.forEach((l, i) => { html += layerHtml(l, i); });
    html += `<div id="toast" class="toast" role="status" ${U.toast ? '' : 'hidden'}>${esc(U.toast || '')}</div>`;
    root.innerHTML = html;
    root.querySelectorAll('[data-scroll]').forEach(el => {
      const k = keep[el.dataset.scroll];
      if (k) { el.scrollTop = k[0]; el.scrollLeft = k[1]; }
    });
    if (U.scrollTo) {
      const el = document.getElementById(U.scrollTo), box = el && el.closest('.scroll');
      if (box) box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - 8;
      U.scrollTo = null;
    }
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
    <span class="stepper"><button data-a="step" data-k="${esc(key)}" data-d="-1" aria-label="Less">−</button><b class="num">${esc(val)}</b><button data-a="step" data-k="${esc(key)}" data-d="1" aria-label="More">+</button></span></div>`;

  // ---------- charts ----------
  function niceMax(v) {
    if (v <= 0) return 2;
    const p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p;
    return Math.max(2, (n <= 1 ? 1 : n <= 2 ? 2 : n <= 4 ? 4 : n <= 6 ? 6 : n <= 8 ? 8 : 10) * p);
  }
  function niceStep(range) {
    const raw = Math.max(range, 1e-9) / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
  }
  const compact = v => v >= 10000 ? (Math.round(v / 100) / 10) + 'K' : L.fmtInt(v);
  const axisNum = v => v >= 10000 ? compact(v) : L.fmtW(Math.round(v * 10) / 10);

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
    const P = pts.map(p => ({ x: X(p.t), y: Yv(p.v), label: `${fmt(p.v)}`, sub: L.fmtDate(p.t) }));
    CH[id] = { w, pts: P };
    const path = P.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');
    const last = P[P.length - 1];
    const stepV = niceStep(hi - lo), ticks = [];
    for (let v = Math.ceil(lo / stepV) * stepV; v <= hi + 1e-9; v += stepV) ticks.push(v);
    const grid = ticks.map(v => {
      const y = Yv(v);
      return `<line class="grid" x1="${x0}" x2="${x1 + 8}" y1="${y}" y2="${y}"/><text class="axis" x="${x1 + 14}" y="${y + 4}">${axisNum(v)}</text>`;
    }).join('');
    return `<div class="chart" data-chart="${id}">
      <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Line chart, ${pts.length} entries, latest ${esc(last.label)}">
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
    const Yv = v => y1 - v / max * (y1 - y0);
    const id = 'c' + (chN++);
    CH[id] = { w, pts: items.map((it, i) => ({ x: x0 + band * (i + 0.5), y: Yv(it.v), label: it.tip, sub: it.sub })) };
    const bars = items.map((it, i) => {
      const cx = x0 + band * (i + 0.5), x = cx - bw / 2, y = Yv(it.v), r = Math.min(4, bw / 2, (y1 - y));
      const body = it.v > 0
        ? `<path class="bar${it.on ? ' on' : ''}" d="M${x} ${y1}V${y + r}a${r} ${r} 0 0 1 ${r} ${-r}h${bw - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}V${y1}Z"/>`
        : `<rect class="bar zero" x="${x}" y="${y1 - 2}" width="${bw}" height="2"/>`;
      return body + (it.label ? `<text class="axis" x="${cx}" y="${h - 8}" text-anchor="middle">${esc(it.label)}</text>` : '');
    }).join('');
    const grid = [0, 0.5, 1].map(f => {
      const y = Yv(max * f);
      return `<line class="grid" x1="${x0}" x2="${x1 + 4}" y1="${y}" y2="${y}"/><text class="axis" x="${x1 + 10}" y="${y + 4}">${compact(max * f)}</text>`;
    }).join('');
    const target = opt.target ? `<line class="ref" x1="${x0}" x2="${x1 + 4}" y1="${Yv(opt.target)}" y2="${Yv(opt.target)}"/>` : '';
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
      <p class="auth-tag">Pick the focus. Beat last time.</p>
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
    return `<nav class="tabbar" aria-label="Sections">${[['today', 'Today', I.home], ['focus', 'Focus', I.body], ['progress', 'Progress', I.trend], ['history', 'History', I.clock]]
      .map(([id, label, icon]) => `<button class="tab${U.tab === id ? ' on' : ''}" data-a="tab" data-v="${id}" ${U.tab === id ? 'aria-current="page"' : ''}>${icon}<span>${label}</span></button>`).join('')}</nav>`;
  }
  function miniBar() {
    const a = L.active();
    if (!a) return '';
    return `<button class="mini" data-a="resume"><span class="live-dot"></span><span class="mini-t">${esc(L.title(a))}</span><span class="num" id="mini-clock">${L.fmtClock(Date.now() - a.start)}</span></button>`;
  }

  // ---------- focus areas ----------
  const rankCls = x => 'rank' + (!x.rank ? ' none' : x.rank <= 3 ? ' hi' : '');
  const whenText = x => x.t ? L.fmtAgo(x.t) : 'Not trained yet';
  /* One area on the board: rank, name, when it was last trained, sets in the last 7 days against its target.
     o.tick shows a select circle, otherwise a chevron. */
  function areaRow(x, o) {
    const pct = Math.min(100, x.n / x.tg * 100), a = x.a;
    return `<button class="arow${o.on ? ' on' : ''}" data-a="${o.action}" data-id="${a.id}" ${o.tick ? `aria-pressed="${!!o.on}"` : ''} ${o.disabled ? 'disabled' : ''}>
      <span class="${rankCls(x)}" aria-label="${x.rank ? 'Priority ' + x.rank : 'Maintenance'}">${x.rank || ''}</span>
      <span class="arow-m"><b>${a.name}${o.due ? '<em class="tag">Due</em>' : ''}</b><small>${esc(o.note || whenText(x))}</small>
        <span class="abar"><i class="${x.n >= x.tg ? 'hit' : ''}" style="width:${pct}%"></i></span></span>
      <span class="arow-n"><b class="num">${L.fmtSets(x.n)}</b><small>of ${x.tg}</small></span>
      ${o.tick ? `<i class="tick">${o.on ? I.check : ''}</i>` : o.plus ? `<span class="plus">${I.plus}</span>` : `<span class="chev">${I.right}</span>`}</button>`;
  }
  const regionLists = row => L.REGIONS.map(r => `<h3>${r.name}</h3><div class="list">${L.AREAS.filter(a => a.region === r.id).map(a => row(a.id)).join('')}</div>`).join('');

  // ---------- Today ----------
  const todayIdx = () => (new Date().getDay() + 6) % 7;
  const today0 = () => L.startOfDay(Date.now());
  // The day counts as done once a finished workout today has a few sets in it. A single stray set does not.
  function doneToday() {
    const ws = L.finished().filter(w => L.startOfDay(w.start) === today0());
    return ws.reduce((n, w) => n + L.stats(w).sets, 0) >= 3 ? ws[0] : null;
  }
  // The areas picked for the next workout. Until you change it, it is today's cue.
  function selection() {
    const a = L.active(), inW = a ? L.sections(a) : [];
    if (U.sel && U.selDay === today0()) return U.sel.filter(id => !inW.includes(id));
    U.sel = null;
    return a || doneToday() ? [] : L.cue();
  }
  function setSel(ids) { U.sel = ids; U.selDay = today0(); }
  function workoutRow(w) {
    const st = L.stats(w), d = new Date(w.start);
    return `<button class="hrow" data-a="open-workout" data-id="${w.id}">
      <span class="hdate"><b class="num">${d.getDate()}</b><small>${L.DAYS[d.getDay()]}</small></span>
      <span class="hmain"><b>${esc(L.title(w))}</b><small>${esc([w.loc, L.fmtDur(st.dur)].filter(Boolean).join(', '))}</small></span>
      <span class="hside"><b class="num">${st.sets}</b><small>${st.sets === 1 ? 'set' : 'sets'}</small></span></button>`;
  }
  function viewToday() {
    const p = L.P(), now = Date.now(), a = L.active(), fin = L.finished(), b = L.board(), d = new Date();
    const inW = a ? L.sections(a) : [], sel = selection(), cueIds = L.cue(null, inW), done = doneToday();
    const preset = !Object.keys(p.va || {}).length;
    let head, sub, cta = '';
    if (a) {
      const st = L.stats(a);
      head = L.title(a); sub = `In progress since ${L.fmtTime(a.start)}. ${plural(st.sets, 'set')} logged.`;
      cta = '<button class="btn primary" data-a="resume">Resume workout</button>';
    } else if (done) {
      const st = L.stats(done);
      head = 'Done for today'; sub = `${L.title(done)}: ${plural(st.sets, 'set')} in ${L.fmtDur(st.dur)}.`;
    } else {
      head = "Today's focus";
      sub = fin.length ? `${Math.round(b.score * 100)}% of your priority volume is in for the last 7 days.` : 'Pick the areas, then the exercises. The cue follows your priorities.';
    }
    const row = (id, inCue) => areaRow(b.by[id], { action: 'sel-area', tick: true, on: sel.includes(id), due: !inCue && cueIds.includes(id), disabled: inW.includes(id), note: inW.includes(id) ? 'In this workout' : '' });
    const allOn = cueIds.length > 0 && cueIds.every(id => sel.includes(id));

    // this week
    const ws = L.weekStart(now), week = L.workouts().filter(w => w.start >= ws);
    let wSets = 0, wVol = 0;
    week.forEach(w => { const st = L.stats(w); wSets += st.sets; wVol += st.vol; });
    const strip = 'MTWTFSS'.split('').map((ch, i) => {
      const day = L.addDays(ws, i), trained = week.some(w => L.startOfDay(w.start) === day), isToday = i === todayIdx();
      return `<div class="day${isToday ? ' today' : ''}" aria-label="${L.DAYS_LONG[(i + 1) % 7]}${trained ? ', trained' : ''}">
        <span>${ch}</span><i class="${trained ? 'done' : ''}">${trained ? I.check : ''}</i></div>`;
    }).join('');

    return `<header class="top"><span class="top-date">${L.DAYS_LONG[d.getDay()]}, ${L.MONTHS_LONG[d.getMonth()]} ${d.getDate()}</span>
        <button class="avatar" data-a="profile" aria-label="Profile and settings">${esc((p.name || S.session.user.username).charAt(0).toUpperCase())}</button></header>
      <section class="hero">${preset ? '<p class="eyebrow">Forearm · Deltoid · Serratus · Lower abs</p>' : ''}<h1>${esc(head)}</h1><p>${esc(sub)}</p>${cta}</section>
      <section class="block"><div class="block-h"><h2>${a || done ? 'Cued next' : 'Cued today'}</h2>
          ${cueIds.length ? `<button class="link" data-a="${allOn ? 'sel-clear' : 'sel-cue'}">${allOn ? 'Clear' : 'Select all'}</button>` : ''}</div>
        ${cueIds.length ? `<div class="list">${cueIds.map(id => row(id, true)).join('')}</div>`
        : '<p class="note">Every area is on target or still recovering. Pick anything below, or rest.</p>'}</section>
      <section class="block"><h2>All areas</h2><p class="note">Tap to add to today. The number is sets in the last 7 days against the weekly target.</p>
        ${regionLists(id => row(id))}</section>
      <section class="block"><h2>This week</h2>
        <div class="card"><div class="week">${strip}</div>
          <div class="trio"><div><b class="num">${week.length}</b><small>${week.length === 1 ? 'workout' : 'workouts'}</small></div>
            <div><b class="num">${wSets}</b><small>sets</small></div>
            <div><b class="num">${compact(wVol)}</b><small>${unit()} lifted</small></div></div></div></section>
      ${fin.length ? `<section class="block"><h2>Recent</h2><div class="list">${fin.slice(0, 3).map(workoutRow).join('')}</div></section>` : ''}`;
  }
  function ctaBar() {
    const a = L.active(), n = selection().length;
    if (n) return `<div class="cta-bar"><button class="btn primary" data-a="go"><span>${a ? 'Add to workout' : 'Start workout'}</span><span class="btn-n num">${plural(n, 'area')}</span></button></div>`;
    if (a) return '';
    return `<div class="cta-bar"><button class="btn quiet" data-a="go">${doneToday() ? 'Start another workout' : 'Start without a focus'}</button></div>`;
  }

  // ---------- Focus ----------
  function trendNote(t) {
    if (!t) return '';
    const v = Math.round(t.pct * 100);
    return v ? `, lifts ${v > 0 ? 'up' : 'down'} ${Math.abs(v)}%` : ', lifts steady';
  }
  function viewFocus() {
    const b = L.board(), tr = L.areaTrends(L.addDays(today0(), -90));
    const d0 = L.addDays(today0(), -6), wk = L.workouts().filter(w => w.start >= d0);
    const sets = wk.reduce((s, w) => s + L.stats(w).sets, 0);
    const byPr = b.rows.slice().sort((x, y) => y.pr - x.pr);
    const row = x => areaRow(x, { action: 'open-area', note: whenText(x) + trendNote(tr[x.id]) });
    const ranked = byPr.filter(x => x.pr > 0), rest = byPr.filter(x => x.pr <= 0);
    const gaps = ranked.filter(x => x.short > 0.15).sort((x, y) => y.gap - x.gap).slice(0, 3).map(x => x.a.name.toLowerCase());
    const pct = Math.round(b.score * 100);
    return `<header class="top"><h1>Focus</h1><button class="link" data-a="priorities">Edit priorities</button></header>
      <section class="score card"><div class="bignum"><b class="num">${pct}%</b><small>of priority volume in the last 7 days</small></div>
        <span class="mbar big"><i class="${pct >= 100 ? 'hit' : ''}" style="width:${Math.min(100, pct)}%"></i></span>
        <div class="trio"><div><b class="num">${b.hit}<small> of ${b.cnt}</small></b><small>areas on target</small></div>
          <div><b class="num">${wk.length}</b><small>${wk.length === 1 ? 'workout' : 'workouts'}</small></div>
          <div><b class="num">${sets}</b><small>sets</small></div></div>
        ${gaps.length ? `<p class="chart-note">Biggest gaps: ${esc(L.listText(gaps))}.</p>` : ''}</section>
      <section class="block"><h2>Priorities</h2>
        <p class="note">Ranked by your score. A higher score means more weekly sets and an earlier cue. Lift changes are for the last 90 days.</p>
        <div class="list">${ranked.map(row).join('')}</div></section>
      ${rest.length ? `<section class="block"><h2>Maintenance</h2><div class="list">${rest.map(row).join('')}</div></section>` : ''}
      <p class="note foot">A set counts in full for the area it is logged under and as half for the other areas the exercise works.</p>`;
  }

  // ---------- Progress ----------
  const valText = (v, mode) => mode === 'reps' ? plural(Math.round(v), 'rep') : `${L.fmtInt(v)} ${unit()}`;
  function deltaTag(d, mode, dec) {
    const r = dec ? Math.round(d * 10) / 10 : Math.round(d);
    if (!r) return '<span class="delta flat">No change</span>';
    return `<span class="delta ${r > 0 ? 'up' : 'down'}">${r > 0 ? '+' : '−'}${dec ? L.fmtW(Math.abs(r)) : L.fmtInt(Math.abs(r))}${mode === 'reps' ? '' : ' ' + (mode === 'load' ? unit() : mode)}</span>`;
  }
  const pctTag = p => { const v = Math.round(p * 100); return v ? `<span class="delta ${v > 0 ? 'up' : 'down'}">${v > 0 ? '+' : '−'}${Math.abs(v)}%</span>` : '<span class="delta flat">Steady</span>'; };
  function weeklyBars(valueOf, fmt, aria, min) {
    const ws = L.weekStart(Date.now()), items = [];
    for (let i = 11; i >= 0; i--) {
      const a = L.addDays(ws, -7 * i), b = L.addDays(a, 7);
      const v = valueOf(L.finished().filter(w => w.start >= a && w.start < b));
      items.push({ v, on: i === 0, label: i === 0 ? 'Now' : i % 4 === 3 ? L.fmtDate(a) : '', tip: fmt(v), sub: i === 0 ? 'This week' : 'Week of ' + L.fmtDate(a) });
    }
    return barChart(items, { aria, min });
  }
  function bodyBlock() {
    const have = L.METRICS.map(m => ({ m, s: L.measSeries(m.id) })).filter(x => x.s.length);
    if (!have.length) {
      return `<section class="block"><h2>Body</h2><p class="note">Log body weight and a tape measure of the areas you are building, and the change shows up here.</p>
        <button class="btn quiet" data-a="meas">Log measurements</button></section>`;
    }
    return `<section class="block"><div class="block-h"><h2>Body</h2><button class="link" data-a="meas">Log</button></div><div class="list">${have.map(({ m, s }) => {
      const last = s[s.length - 1], u = L.measUnit(m.id);
      return `<button class="lrow" data-a="open-metric" data-id="${m.id}"><span class="lrow-l"><b>${m.name}</b><small>${L.fmtAgo(last.t)}</small></span>
        ${spark(s)}<span class="lrow-r"><b class="num">${L.fmtW(last.v)} ${u}</b>${s.length > 1 ? deltaTag(last.v - s[0].v, u, true) : '<span class="delta flat">First entry</span>'}</span></button>`;
    }).join('')}</div></section>`;
  }
  function viewProgress() {
    const fin = L.finished();
    if (!fin.length) {
      return `<header class="top"><h1>Progress</h1></header><div class="empty"><h2>Nothing to chart yet</h2>
        <p>Finish a workout and your lifts, weekly volume and records show up here.</p></div>${bodyBlock()}`;
    }
    const from = U.range ? today0() - U.range * L.DAY : 0;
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
    const at = L.areaTrends(from), b = L.board();
    const areas = b.rows.filter(x => at[x.id]).sort((x, y) => y.pr - x.pr);
    const prs = L.prs().filter(x => x.t >= from).slice(0, 6);
    return `<header class="top"><h1>Progress</h1></header>
      ${seg([[30, '30 days'], [90, '90 days'], [365, '1 year'], [0, 'All']], U.range, 'range')}
      <section class="verdict"><h2>${esc(head)}</h2><p>${esc(sub)}</p></section>
      ${areas.length ? `<section class="block"><h2>By focus area</h2><div class="list">${areas.map(x => `
        <button class="row" data-a="open-area" data-id="${x.id}"><span class="${rankCls(x)}">${x.rank || ''}</span><span class="row-l">${x.a.name}<small>${plural(at[x.id].n, 'lift')}</small></span>
          <span class="row-r">${pctTag(at[x.id].pct)}</span></button>`).join('')}</div></section>` : ''}
      ${tr.length ? `<section class="block"><h2>Lifts</h2><div class="list">${tr.slice(0, 14).map(t => `
        <button class="lrow" data-a="open-lift" data-id="${esc(t.id)}"><span class="lrow-l"><b>${esc(L.exercise(t.id).name)}</b><small>${L.AREA[t.area].name}, ${plural(t.n, 'session')}</small></span>
          ${spark(t.points)}<span class="lrow-r"><b class="num">${valText(t.last, t.mode)}</b>${t.n > 1 ? deltaTag(t.delta, t.mode) : '<span class="delta flat">First session</span>'}</span></button>`).join('')}</div></section>` : ''}
      ${bodyBlock()}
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
    if (!fin.length) return html + `<div class="empty"><h2>No workouts yet</h2><p>Every workout you finish is kept here with its areas, exercises and sets.</p></div>`;
    let month = '';
    fin.forEach(w => {
      const d = new Date(w.start), m = `${L.MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`;
      if (m !== month) { html += `${month ? '</div>' : ''}<h3>${m}</h3><div class="list">`; month = m; }
      html += workoutRow(w);
    });
    return html + '</div>';
  }
  const TABS = { today: viewToday, focus: viewFocus, progress: viewProgress, history: viewHistory };

  // ---------- pages ----------
  const rangeChips = id => {
    const [lo, hi] = L.range(id);
    return `<div class="opt"><span class="opt-l">Rep range<small>Add reps to the top of the range, then add weight</small></span>
      <div class="chips wrap tight">${L.RANGES.map(r => `<button class="chip${r[0] === lo && r[1] === hi ? ' on' : ''}" data-a="set-range" data-id="${esc(id)}" data-v="${r[0]}-${r[1]}" aria-pressed="${r[0] === lo && r[1] === hi}">${r[0]} to ${r[1]}</button>`).join('')}</div></div>`;
  };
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
            <div><b class="num">${mode === 'reps' ? L.fmtAgo(arr[arr.length - 1].t) : arr.filter(s => s.up).length + ' of ' + Math.max(0, arr.length - 1)}</b><small>${mode === 'reps' ? 'Last done' : 'Sessions that progressed'}</small></div></div>`;
      }
      const sessions = arr.length ? `<section class="block"><h2>Sessions</h2><div class="list">${arr.slice().reverse().slice(0, 40).map(s => `
            <button class="row" data-a="open-workout" data-id="${s.wid}"><span class="row-l">${L.fmtDate(s.t)}${s.pr ? '<em class="tag">Record</em>' : ''}</span><span class="row-r num">${esc(L.setsText(s.sets))}</span></button>`).join('')}</div></section>` : '';
      return `${pageHead('')}<main class="scroll" data-scroll="L${i}"><div class="page-h"><h1>${esc(ex.name)}</h1><p>${L.AREA[ex.area].name}, ${ex.eq}</p></div>${body}
        <div class="card">${rangeChips(l.id)}</div>
        ${ex.link ? `<a class="btn quiet" href="${esc(ex.link)}" target="_blank" rel="noopener">${I.play}<span>Watch the demo</span></a>` : ''}
        ${sessions}</main>`;
    },

    area(l, i) {
      const x = L.board().by[l.id], m = x.a, ws = L.weekStart(Date.now());
      const region = L.REGIONS.find(r => r.id === m.region).name;
      const items = [];
      for (let k = 7; k >= 0; k--) {
        const a = L.addDays(ws, -7 * k), v = L.areaSets(a, L.addDays(a, 7))[m.id] || 0;
        items.push({ v, on: k === 0, label: k === 0 ? 'Now' : k % 2 === 1 ? L.fmtDate(a) : '', tip: `${L.fmtSets(v)} sets`, sub: k === 0 ? 'This week' : 'Week of ' + L.fmtDate(a) });
      }
      const exs = L.areaExercises(m.id), a = L.active(), own = (L.P().tg || {})[m.id] != null;
      const inW = a && L.sections(a).includes(m.id);
      return `${pageHead('')}<main class="scroll" data-scroll="L${i}"><div class="page-h"><h1>${m.name}</h1>
          <p>${[region, m.sub, x.rank ? 'priority ' + x.rank : 'maintenance', m.ref ? 'look: ' + m.ref : ''].filter(Boolean).join(', ')}</p></div>
        <p class="quote">${esc(m.cue)}</p>
        <div class="bignum"><b class="num">${L.fmtSets(x.n)}</b><small>of ${x.tg} sets in the last 7 days, ${whenText(x).toLowerCase()}</small></div>
        <div class="card">${barChart(items, { target: x.tg, min: x.tg, aria: `${m.name} sets per week, last 8 weeks` })}<p class="chart-note">Sets per calendar week. Dashed line: the target of ${x.tg} sets.</p></div>
        <button class="btn ${a ? 'quiet' : 'primary'}" data-a="train-area" data-id="${m.id}">${inW ? 'Go to this area in your workout' : a ? `Add ${m.name.toLowerCase()} to this workout` : `Train ${m.name.toLowerCase()} now`}</button>
        <div class="list">${stepper('Priority score', 'va:' + m.id, x.pr, '0 to 100. Sets the rank and the weekly sets')}
          ${stepper('Weekly sets', 'tg:' + m.id, x.tg, own ? 'Set by you' : 'From the priority score')}</div>
        <section class="block"><h2>Exercises</h2><div class="list">${exs.map(e => {
          const s = L.sessions(e.id), ls = s[s.length - 1];
          return `<button class="row" data-a="open-lift" data-id="${esc(e.id)}"><span class="row-l">${esc(e.name)}<small>${ls ? `${esc(L.setsText(ls.sets))}, ${L.fmtAgo(ls.t).toLowerCase()}` : [cap(e.eq), e.mine ? 'your 2018 list' : ''].filter(Boolean).join(', ')}</small></span><span class="chev">${I.right}</span></button>`;
        }).join('')}</div></section></main>`;
    },

    metric(l, i) {
      const m = L.METRIC[l.id], s = L.measSeries(m.id), u = L.measUnit(m.id);
      if (!s.length) return `${pageHead('')}<main class="scroll"><div class="page-h"><h1>${m.name}</h1></div><div class="empty"><p>No entries yet.</p></div><button class="btn primary" data-a="meas">Log measurements</button></main>`;
      const first = s[0], last = s[s.length - 1];
      return `${pageHead('', '<button class="link" data-a="meas">Log</button>')}<main class="scroll" data-scroll="L${i}"><div class="page-h"><h1>${m.name}</h1></div>
        <div class="bignum"><b class="num">${L.fmtW(last.v)} ${u}</b>${s.length > 1 ? `${deltaTag(last.v - first.v, u, true)}<small>since ${L.fmtDate(first.t)}</small>` : '<small>First entry</small>'}</div>
        <div class="card">${lineChart(s, v => `${L.fmtW(v)} ${u}`)}</div>
        <section class="block"><h2>Entries</h2><div class="list">${s.slice().reverse().slice(0, 60).map(e => `<div class="row split"><span class="row-main">${L.fmtDate(e.t, true)}<b class="num">${L.fmtW(e.v)} ${u}</b></span>
          <button class="icon sm" data-a="meas-del" data-id="${m.id}" data-t="${e.t}" aria-label="Delete entry">${I.x}</button></div>`).join('')}</div></section></main>`;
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
          return `<section class="wex"><button class="wex-h" data-a="open-lift" data-id="${esc(e.id)}"><span><b>${esc(ex.name)}</b><small>${L.AREA[L.entryArea(e)].name}</small></span>${ses && ses.pr ? '<em class="tag">Record</em>' : ses && ses.up ? '<em class="tag soft">Beat last time</em>' : ''}<span class="chev">${I.right}</span></button>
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
  function exCard(w, e, ei, live) {
    const ex = L.exercise(e.id), plan = L.planFor(e.id, w), pr = prSet(e, w), u = w.unit || unit();
    const bw = ex.eq === 'bodyweight';
    return `<section class="ex"><div class="ex-h"><button class="ex-name" data-a="ex-menu" data-e="${ei}"><b>${esc(ex.name)}</b><small>${plan.lo} to ${plan.hi} reps</small></button>
        <button class="icon" data-a="ex-menu" data-e="${ei}" aria-label="Options for ${esc(ex.name)}">${I.more}</button></div>
      ${live ? `<p class="hint">${plan.lastText ? `<span>Last ${esc(plan.lastText)}</span>` : ''}<b class="${plan.state}">${esc(plan.today)}</b></p>` : ''}
      <div class="sets"><div class="set head"><span>Set</span><span>Last time</span><span>${bw ? '+' + u : u}</span><span>Reps</span><span></span></div>
      ${e.sets.map((s, si) => {
        const pv = plan.prev && plan.prev[si], vs = plan.prev ? L.setVs(s, pv) : null;
        return `<div class="set${s.done ? ' done' : ''}"><span class="set-n num">${pr === si ? '<em class="tag">PR</em>' : vs === 1 ? `<i class="beat" aria-label="Set ${si + 1}, beat last time">${I.up}</i>` : si + 1}</span>
          <span class="set-prev num">${pv ? (pv.w ? `${L.fmtW(pv.w)} × ${pv.r}` : pv.r + ' reps') : ''}</span>
          <input class="num cell" inputmode="decimal" enterkeyhint="done" data-i="set" data-f="w" data-e="${ei}" data-s="${si}" value="${s.w == null ? '' : s.w}" placeholder="${bw ? 'BW' : '0'}" aria-label="Weight, set ${si + 1}">
          <input class="num cell" inputmode="numeric" enterkeyhint="done" data-i="set" data-f="r" data-e="${ei}" data-s="${si}" value="${s.r == null ? '' : s.r}" placeholder="0" aria-label="Reps, set ${si + 1}">
          <button class="check${s.done ? ' on' : ''}" data-a="check" data-e="${ei}" data-s="${si}" aria-pressed="${!!s.done}" aria-label="Set ${si + 1} done">${I.check}</button></div>`;
      }).join('')}</div>
      <div class="set-acts"><button data-a="add-set" data-e="${ei}">Add set</button>${e.sets.length > 1 ? `<button data-a="rm-set" data-e="${ei}">Remove last set</button>` : ''}</div></section>`;
  }
  // One focus area in the workout: its exercises, then one or two suggestions and a way to add your own.
  function areaSection(w, aid, live, b) {
    const x = b.by[aid], a = x.a;
    const mine = (w.ex || []).map((e, ei) => ({ e, ei })).filter(o => L.entryArea(o.e) === aid);
    const sug = L.suggest(aid, w, 2);
    return `<section class="area" id="sec-${aid}">
      <div class="area-h"><span class="${rankCls(x)}">${x.rank || ''}</span>
        <button class="area-t" data-a="open-area" data-id="${aid}"><h2>${a.name}</h2><small>${L.fmtSets(x.n)} of ${x.tg} sets in 7 days${a.ref ? ', look: ' + a.ref : ''}</small></button>
        ${mine.length ? '' : `<button class="icon sm" data-a="area-rm" data-id="${aid}" aria-label="Remove ${a.name} from this workout">${I.x}</button>`}</div>
      ${mine.length ? '' : `<p class="area-cue">${esc(a.cue)}</p>`}
      ${mine.map(o => exCard(w, o.e, o.ei, live)).join('')}
      <div class="sugs">${sug.map(ex => {
        const plan = L.planFor(ex.id, w);
        return `<button class="sug" data-a="sug-add" data-id="${esc(ex.id)}" data-area="${aid}"><span class="plus">${I.plus}</span>
          <span class="row-l">${esc(ex.name)}<small>${plan.last ? 'Last ' + esc(plan.lastText) : [cap(ex.eq), ex.mine ? 'your 2018 list' : ''].filter(Boolean).join(', ')}</small></span>
          ${plan.state === 'up' ? '<em class="tag">Add weight</em>' : ''}</button>`;
      }).join('')}
        <button class="sug other" data-a="area-pick" data-id="${aid}"><span class="plus">${I.search}</span><span class="row-l">${sug.length ? 'Another exercise, or your own' : 'Choose an exercise, or type your own'}</span></button></div></section>`;
  }
  function viewLogger(l, i) {
    const w = W(l);
    if (!w || w.del) return `${pageHead('')}<main class="scroll"></main>`;
    const live = !w.end, secs = L.sections(w), b = L.board();
    const dt = new Date(w.start - new Date(w.start).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    const head = live
      ? `<header class="bar"><button class="icon" data-a="back" aria-label="Minimize workout">${I.down}</button><div class="bar-t num" id="clock">${L.fmtClock(Date.now() - w.start)}</div><div class="bar-r"><button class="btn primary sm" data-a="finish">Finish</button></div></header>`
      : `<header class="bar"><span class="bar-pad"></span><div class="bar-t">Edit workout</div><div class="bar-r"><button class="btn primary sm" data-a="edit-done">Done</button></div></header>`;
    return `${head}<main class="scroll" data-scroll="L${i}">
      <input class="title-in" data-i="wname" value="${esc(w.name || '')}" placeholder="${esc(L.autoName(w))}" aria-label="Workout name" maxlength="60" enterkeyhint="done">
      <div class="meta"><button class="chip" data-a="loc">${I.pin}<span>${esc(w.loc || 'Add location')}</span></button></div>
      ${live ? '' : `<div class="list"><label class="row"><span class="row-l">Date</span><input type="datetime-local" data-i="wstart" value="${dt}"></label>
        <label class="row"><span class="row-l">Minutes</span><input class="num cell" inputmode="numeric" data-i="wdur" value="${Math.max(1, Math.round((w.end - w.start) / 60000))}"></label></div>`}
      ${secs.map(aid => areaSection(w, aid, live, b)).join('')}
      ${secs.length ? '' : '<p class="note">Add a focus area and its exercises show up with your last weights.</p>'}
      <button class="btn quiet" data-a="area-add">${I.plus}<span>Add focus area</span></button>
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
    w.focus = L.stats(w).muscles;
    const stale = Date.now() - (w.u || w.start) > 3 * 3600000;
    w.end = stale ? Math.max(w.u, w.start + 60000) : Date.now();
    if (!(w.name || '').trim()) w.name = L.autoName(w);
    U.rest = null;
    L.commit(w);
    L.sync();
  }

  // ---------- sheets ----------
  const guessEq = name => {
    const n = ' ' + name.toLowerCase() + ' ';
    return /dumbbell| db /.test(n) ? 'dumbbell' : /cable|rope/.test(n) ? 'cable' : /barbell| bar | ez/.test(n) ? 'barbell' : /machine|smith/.test(n) ? 'machine' : /band/.test(n) ? 'band' : 'other';
  };
  function pickList(l) {
    const w = W(loggerLayer()), q = l.q.trim().toLowerCase(), have = new Set(w.ex.map(e => e.id));
    const row = (e, other) => {
      const ls = L.lastSession(e.id, w), has = have.has(e.id);
      return `<button class="pick" data-a="pick-add" data-id="${esc(e.id)}" ${has ? 'disabled' : ''}>
        <span class="row-l">${esc(e.name)}<small>${has ? 'Already in this workout' : ls ? `Last ${esc(L.setsText(ls.sets))}, ${L.fmtAgo(ls.t).toLowerCase()}` : [other ? L.AREA[e.area].name : '', other ? e.eq : cap(e.eq), e.mine ? 'your 2018 list' : ''].filter(Boolean).join(', ')}</small></span>
        <span class="plus">${I.plus}</span></button>`;
    };
    const here = L.areaExercises(l.area, w).filter(e => !q || e.name.toLowerCase().includes(q));
    const others = q ? L.allExercises().filter(e => e.area !== l.area && e.name.toLowerCase().includes(q)).slice(0, 12) : [];
    const exact = q && here.concat(others).some(e => e.name.toLowerCase() === q);
    let html = '';
    if (q && !exact) html += `<button class="btn primary" data-a="new-ex-go">${I.plus}<span>Add “${esc(l.q.trim())}”</span></button>`;
    if (here.length) html += `<div class="list">${here.map(e => row(e)).join('')}</div>`;
    if (others.length) html += `<h3>From other areas</h3><div class="list">${others.map(e => row(e, true)).join('')}</div>`;
    if (!q) html += `<p class="note foot">Not here? Type its name above and it is saved under ${L.AREA[l.area].name.toLowerCase()}.</p>`;
    return html;
  }

  const SHEETS = {
    picker(l, i) {
      return `${sheetHead(L.AREA[l.area].name)}
        <div class="sheet-fixed"><form data-s="pickq"><label class="search">${I.search}<input type="search" data-i="q" value="${esc(l.q)}" placeholder="Search, or type your own exercise" autocorrect="off" autocapitalize="sentences" enterkeyhint="done" aria-label="Search, or type your own exercise"></label></form></div>
        <div class="scroll sheet-body" data-scroll="L${i}" id="pick-list">${pickList(l)}</div>`;
    },

    areas(l, i) {
      const w = W(loggerLayer()), inW = L.sections(w), b = L.board(), cueIds = L.cue(null, inW);
      const row = (id, inCue) => areaRow(b.by[id], { action: 'area-add-go', plus: true, due: !inCue && cueIds.includes(id), disabled: inW.includes(id), note: inW.includes(id) ? 'In this workout' : '' });
      return `${sheetHead('Add focus area')}<div class="scroll sheet-body" data-scroll="L${i}">
        ${cueIds.length ? `<h3>Cued next</h3><div class="list">${cueIds.map(id => row(id, true)).join('')}</div>` : ''}
        ${regionLists(id => row(id))}</div>`;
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
      const w = W(below()), e = w.ex[l.e], ex = L.exercise(e.id), aid = L.entryArea(e);
      const same = w.ex.map((x, n) => n).filter(n => L.entryArea(w.ex[n]) === aid), pos = same.indexOf(l.e);
      const u = w.unit || unit(), own = (L.P().inc || {})[e.id] || 0;
      const steps = u === 'kg' ? [[0, 'Auto'], [1, '1'], [2.5, '2.5'], [5, '5']] : [[0, 'Auto'], [2.5, '2.5'], [5, '5'], [10, '10']];
      return `${sheetHead(ex.name)}<div class="sheet-body">
        <div class="card">${rangeChips(e.id)}
          <div class="opt"><span class="opt-l">Weight step, ${u}<small>How much to add when every set reaches the top</small></span>${seg(steps, own, 'set-inc')}</div></div>
        <div class="list"><button class="row" data-a="open-lift" data-id="${esc(e.id)}"><span class="row-l">See progress</span><span class="chev">${I.right}</span></button>
          ${ex.link ? `<a class="row" href="${esc(ex.link)}" target="_blank" rel="noopener"><span class="row-l">Watch the demo</span><span class="chev">${I.right}</span></a>` : ''}
          ${pos > 0 ? `<button class="row" data-a="ex-move" data-d="-1"><span class="row-l">Move up</span></button>` : ''}
          ${pos < same.length - 1 ? `<button class="row" data-a="ex-move" data-d="1"><span class="row-l">Move down</span></button>` : ''}</div>
        <button class="btn danger-quiet" data-a="ex-remove">Remove from workout</button></div>`;
    },

    finish(l) {
      return `${sheetHead('Finish workout')}<div class="sheet-body"><p class="note">${plural(l.open, 'set')} ${l.open === 1 ? "isn't" : "aren't"} checked off. Sets that aren't checked off are not saved.</p>
        <button class="btn primary" data-a="finish-go" data-all="1">Check them all off and finish</button>
        <button class="btn quiet" data-a="finish-go">Finish without them</button></div>`;
    },

    summary(l, i) {
      const w = S.db.workouts[l.wid], st = L.stats(w), b = L.board();
      const ses = (w.ex || []).map(e => ({ e, s: L.sessions(e.id).find(s => s.wid === w.id), all: L.sessions(e.id) })).filter(x => x.s);
      const recs = ses.filter(x => x.s.pr), repeat = ses.filter(x => x.all.indexOf(x.s) > 0), ups = repeat.filter(x => x.s.up).length;
      const arrMode = id => L.sessions(id).mode;
      return `${sheetHead('Workout saved')}<div class="scroll sheet-body" data-scroll="L${i}">
        <div class="page-h"><h1>${esc(L.title(w))}</h1><p>${esc([w.loc, L.fmtDate(w.start)].filter(Boolean).join(', '))}</p></div>
        <div class="trio card"><div><b class="num">${L.fmtDur(st.dur).replace(' min', '')}</b><small>${st.dur >= 3600000 ? 'duration' : st.dur < 90000 ? 'minute' : 'minutes'}</small></div>
          <div><b class="num">${st.sets}</b><small>sets</small></div><div><b class="num">${compact(st.vol)}</b><small>${unit()} lifted</small></div></div>
        ${repeat.length ? `<div class="card beatline"><b class="num">${ups} of ${repeat.length}</b><span>${repeat.length === 1 ? 'lift' : 'lifts'} beat last time</span></div>` : ''}
        ${recs.length ? `<section class="block"><h2>${recs.length === 1 ? 'New record' : 'New records'}</h2><div class="list">${recs.map(x => `<div class="row"><span class="row-l">${esc(L.exercise(x.e.id).name)}<small>${arrMode(x.e.id) === 'reps' ? 'Most reps' : 'Best estimated one-rep max'}</small></span>
          <span class="row-r"><b class="num">${valText(x.s.best, arrMode(x.e.id))}</b>${deltaTag(x.s.best - x.s.prev, arrMode(x.e.id))}</span></div>`).join('')}</div></section>` : ''}
        <section class="block"><h2>Areas trained</h2><div class="list">${st.muscles.map(m => areaRow(b.by[m], { action: 'open-area', note: `${plural(st.mus[m], 'set')} today` })).join('')}</div></section>
        </div><footer class="sheet-foot"><button class="btn primary" data-a="back">Done</button></footer>`;
    },

    priorities(l, i) {
      const b = L.board(), preset = !Object.keys(L.P().va || {}).length;
      return `${sheetHead('Priorities')}<div class="scroll sheet-body" data-scroll="L${i}">
        <p class="note">Score each area from 0 to 100. The top score gets ${L.P().top} sets a week, a zero gets 3 for maintenance.</p>
        <div class="chips wrap"><button class="chip${preset ? ' on' : ''}" data-a="va-preset" data-v="va">Bulk Focus ranking</button><button class="chip" data-a="va-preset" data-v="even">Everything equal</button></div>
        <div class="list">${l.order.map(id => { const x = b.by[id]; return stepper(x.a.name, 'va:' + id, x.pr, `${x.tg} sets a week${x.a.ref ? ', look: ' + x.a.ref : ''}`); }).join('')}</div>
        </div><footer class="sheet-foot"><button class="btn primary" data-a="back">Done</button></footer>`;
    },

    meas(l, i) {
      return `${sheetHead('Log measurements')}<form class="scroll sheet-body" data-s="meas" data-scroll="L${i}">
        <p class="note">Fill in what you measured today. Measure cold, same spot, same time of day.</p>
        <div class="list">${L.METRICS.map(m => { const s = L.measSeries(m.id), last = s[s.length - 1];
          return `<label class="row"><span class="row-l">${m.name}<small>${last ? `Last ${L.fmtW(last.v)} ${L.measUnit(m.id)}, ${L.fmtAgo(last.t).toLowerCase()}` : L.measUnit(m.id)}</small></span>
            <input class="num cell" name="${m.id}" inputmode="decimal" enterkeyhint="done" placeholder="${last ? L.fmtW(last.v) : '0'}" aria-label="${m.name}"></label>`; }).join('')}</div>
        <button class="btn primary">Save</button></form>`;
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
          <button class="row" data-a="priorities"><span class="row-l">Focus priorities<small>Which areas come first</small></span><span class="chev">${I.right}</span></button>
          ${stepper('Areas cued a day', 'cue', p.cue)}
          ${stepper('Top weekly sets', 'top', p.top, 'For a 100-point area. Others scale down')}
          ${stepper('Sets for a new exercise', 'sets', p.sets)}
          ${stepper('Rest timer', 'rest', p.rest ? L.fmtClock(p.rest * 1000) : 'Off')}
          <div class="row"><span class="row-l">Units</span>${seg([['lb', 'lb'], ['kg', 'kg']], p.unit, 'unit')}</div></div></section>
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
  function newWorkout(focus) {
    const p = L.P(), last = L.finished()[0];
    const w = { id: L.uuid(), start: Date.now(), end: null, name: '', loc: (last && last.loc) || (p.locs || [])[0] || '', note: '', unit: unit(), focus: focus.slice(), ex: [] };
    L.commit(w);
    return w;
  }
  function rememberLoc(name) {
    const p = L.P();
    if (name && !(p.locs || []).includes(name)) { p.locs = (p.locs || []).concat([name]).slice(-12); L.touchProfile(); }
  }
  function addAreas(w, ids) {
    const have = L.sections(w), add = ids.filter(id => !have.includes(id));
    w.focus = have.concat(add);
    L.commit(w);
    return add;
  }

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

    // today
    'sel-area': d => {
      const sel = selection().slice(), i = sel.indexOf(d.id);
      if (i < 0) sel.push(d.id); else sel.splice(i, 1);
      setSel(sel); render();
    },
    'sel-cue': () => { const a = L.active(); setSel(L.cue(null, a ? L.sections(a) : [])); render(); },
    'sel-clear': () => { setSel([]); render(); },
    go: () => {
      const sel = selection(), a = L.active();
      U.sel = null;
      if (a) {
        const add = addAreas(a, sel);
        U.scrollTo = add[0] ? 'sec-' + add[0] : null;
        return open({ k: 'logger', wid: a.id });
      }
      open({ k: 'logger', wid: newWorkout(sel).id });
    },
    resume: () => { const a = L.active(); if (a) open({ k: 'logger', wid: a.id }); },
    range: d => { U.range = Number(d.v); render(); },
    metric: d => { top().metric = d.v; render(); },
    'open-area': d => open({ k: 'page', name: 'area', id: d.id }),
    'open-lift': d => open({ k: 'page', name: 'lift', id: d.id }),
    'open-workout': d => open({ k: 'page', name: 'workout', id: d.id }),
    'open-metric': d => open({ k: 'page', name: 'metric', id: d.id }),
    'train-area': d => {
      const a = L.active() || newWorkout([]);
      addAreas(a, [d.id]);
      U.scrollTo = 'sec-' + d.id;
      const lg = loggerLayer();
      if (lg && lg.wid === a.id) return back(U.layers.length - U.layers.indexOf(lg) - 1);
      swap(top(), { k: 'logger', wid: a.id });
    },
    'log-past': () => {
      const now = Date.now();
      const w = { id: L.uuid(), start: now - 3600000, end: now, name: '', loc: '', note: '', unit: unit(), focus: [], ex: [] };
      L.commit(w);
      open({ k: 'logger', wid: w.id, isNew: true });
    },
    'edit-workout': d => open({ k: 'logger', wid: d.id }),
    'edit-done': () => {
      const l = top(), w = W(l);
      w.ex.forEach(e => { e.sets = e.sets.filter(s => s.done && s.r > 0); });
      w.ex = w.ex.filter(e => e.sets.length);
      w.focus = L.stats(w).muscles;
      if (!w.ex.length && l.isNew) L.removeWorkout(w.id);
      else { if (!(w.name || '').trim()) w.name = L.autoName(w); rememberLoc(w.loc); L.commit(w); }
      back();
    },
    repeat: d => {
      const src = S.db.workouts[d.id];
      if (L.active()) { toast('Finish the workout in progress first'); return; }
      const w = { id: L.uuid(), start: Date.now(), end: null, name: '', loc: src.loc || '', note: '', unit: unit(), focus: L.sections(src), ex: [] };
      w.ex = (src.ex || []).map(e => L.newEntry(e.id, w, L.entryArea(e)));
      L.commit(w);
      swap(top(), { k: 'logger', wid: w.id });
    },

    // areas and exercises inside a workout
    'area-add': () => open({ k: 'sheet', name: 'areas', tall: true }),
    'area-add-go': d => { addAreas(W(below()), [d.id]); U.scrollTo = 'sec-' + d.id; back(); },
    'area-rm': d => { const w = W(top()); w.focus = L.sections(w).filter(id => id !== d.id); L.commit(w); render(); },
    'sug-add': d => { const w = W(top()); w.ex.push(L.newEntry(d.id, w, d.area)); L.commit(w); render(); },
    'area-pick': d => open({ k: 'sheet', name: 'picker', tall: true, area: d.id, q: '' }),
    'pick-add': d => { const l = top(), w = W(below()); w.ex.push(L.newEntry(d.id, w, l.area)); L.commit(w); back(); },
    'new-ex-go': () => {
      const l = top(), w = W(below()), name = l.q.trim();
      if (!name) return;
      const e = L.addCustom(name.charAt(0).toUpperCase() + name.slice(1), l.area, guessEq(name));
      w.ex.push(L.newEntry(e.id, w, l.area)); L.commit(w); back();
    },
    'set-range': d => {
      const p = L.P(), r = d.v.split('-').map(Number);
      p.rr = p.rr || {}; p.rr[d.id] = r; L.touchProfile(); render();
    },
    'set-inc': d => {
      const p = L.P(), e = W(below()).ex[top().e], v = Number(d.v);
      p.inc = p.inc || {};
      if (v) p.inc[e.id] = v; else delete p.inc[e.id];
      L.touchProfile(); render();
    },

    // location
    loc: () => open({ k: 'sheet', name: 'loc', cur: W(top()).loc }),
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
      e.sets.push({ w: last ? last.w : null, r: last ? last.r : L.range(e.id)[0], done: false });
      L.commit(w); render();
    },
    'rm-set': d => { const w = W(top()), e = w.ex[d.e]; e.sets.pop(); L.commit(w); render(); },
    'ex-menu': d => open({ k: 'sheet', name: 'exmenu', e: Number(d.e) }),
    'ex-move': d => {
      const l = top(), w = W(below()), aid = L.entryArea(w.ex[l.e]);
      const same = w.ex.map((x, n) => n).filter(n => L.entryArea(w.ex[n]) === aid), j = same[same.indexOf(l.e) + Number(d.d)];
      if (j != null) { const x = w.ex[l.e]; w.ex[l.e] = w.ex[j]; w.ex[j] = x; L.commit(w); }
      back();
    },
    'ex-remove': () => {
      const l = top(), w = W(below()), aid = L.entryArea(w.ex[l.e]);
      w.focus = L.sections(w);
      w.ex.splice(l.e, 1); L.commit(w); U.scrollTo = 'sec-' + aid; back();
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
      const lg = below(), w = W(lg);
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

    // priorities
    priorities: () => open({ k: 'sheet', name: 'priorities', tall: true, order: L.board().rows.slice().sort((x, y) => y.pr - x.pr).map(x => x.id) }),
    'va-preset': d => {
      const p = L.P(); p.va = {};
      if (d.v === 'even') L.AREAS.forEach(a => { p.va[a.id] = a.region === 'athletic' ? 10 : 50; });
      L.touchProfile();
      top().order = L.board().rows.slice().sort((x, y) => y.pr - x.pr).map(x => x.id);
      render();
    },

    // body
    meas: () => open({ k: 'sheet', name: 'meas', tall: true }),
    'meas-del': d => { L.delMeas(d.id, Number(d.t)); if (!L.measSeries(d.id).length) back(); else render(); },

    // profile
    unit: d => { L.P().unit = d.v; L.touchProfile(); render(); },
    step: d => {
      const p = L.P(), n = Number(d.d), clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
      if (d.k.startsWith('va:')) {
        const id = d.k.slice(3), v = clamp(Math.round((L.prio(id) + n * 5) / 5) * 5, 0, 100);
        p.va = p.va || {};
        if (v === L.AREA[id].va) delete p.va[id]; else p.va[id] = v;
      } else if (d.k.startsWith('tg:')) {
        const id = d.k.slice(3), v = clamp(L.target(id) + n, 1, 40);
        p.tg = p.tg || {}; delete p.tg[id];
        if (v !== L.target(id)) p.tg[id] = v;
      } else if (d.k === 'sets') p.sets = clamp(p.sets + n, 1, 8);
      else if (d.k === 'cue') p.cue = clamp(p.cue + n, 2, 12);
      else if (d.k === 'top') p.top = clamp(p.top + n, 6, 30);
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
        fn: async () => { await L.signOut(); U.layers.length = 0; U.tab = 'today'; U.sel = null; U.auth = { mode: 'in', busy: false, error: '', status: U.auth.status, username: '' }; history.replaceState({ d: 0 }, ''); render(); loadStatus(); } });
    }
  };
  function setLoc(v) {
    const w = W(below());
    w.loc = v; L.commit(w);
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
        else { a.username = ''; U.tab = 'today'; U.sel = null; }
      } catch (e) { a.busy = false; a.error = AUTH_ERR.network; }
      render();
    },
    // Enter in the exercise search: add the only match, or save what was typed as a new exercise
    pickq: () => {
      const l = top(), q = l.q.trim().toLowerCase();
      if (!q) return;
      const w = W(below()), have = new Set(w.ex.map(e => e.id));
      const hits = L.allExercises().filter(e => e.name.toLowerCase().includes(q) && !have.has(e.id));
      const exact = hits.find(e => e.name.toLowerCase() === q) || (hits.length === 1 ? hits[0] : null);
      if (exact) return A['pick-add']({ id: exact.id });
      A['new-ex-go']();
    },
    meas: f => {
      let n = 0;
      L.METRICS.forEach(m => { const v = num(f.elements[m.id]); if (v) { L.addMeas(m.id, Math.round(v * 100) / 100); n++; } });
      if (!n) return toast('Enter at least one number');
      toast(n === 1 ? 'Measurement saved' : `${n} measurements saved`);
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
  root.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input.cell:not([name]), input.title-in, input.row-in')) e.target.blur(); });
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

  // A workout that was started but never logged into is dropped once it is half a day old.
  function tidy() {
    if (!S.session || U.layers.length) return;
    const a = L.active();
    if (a && Date.now() - a.start > 12 * 3600000 && !L.stats(a).sets) L.removeWorkout(a.id);
  }
  let seenDay = today0();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !S.session) return;
    tidy();
    if (today0() !== seenDay) { seenDay = today0(); if (!typing()) render(); } // a new day brings a new cue
  });

  // ---------- start ----------
  S.onChange = what => {
    if (what === 'status') return;
    if (what === 'signed-out') { U.layers.length = 0; U.auth.error = 'You were signed out. Sign in again.'; render(); loadStatus(); return; }
    if (typing()) U.pendingRender = true; else render();
  };
  history.replaceState({ d: 0 }, '');
  L.boot();
  tidy();
  render();
  if (!S.session) loadStatus();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
