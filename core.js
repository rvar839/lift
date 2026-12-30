/* Lift core: accounts, local storage, cloud sync and all the training maths.
   No UI in this file. app.js draws the screens. */
window.Lift = (function () {
  'use strict';

  // The key below is a publishable key: it only lets the page call the lift_* functions,
  // and every one of those checks the signed-in user's session before touching data.
  const CFG = {
    url: 'https://jxtyvhweipzasqnbtkbm.supabase.co',
    key: 'sb_publishable__k9RwDnqBBfzk2Gs2zT2jA_FMNWTNb3'
  };
  const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const BASE = LOCAL ? '/mock' : CFG.url;

  const REGIONS = window.LIFT_REGIONS;
  const AREAS = window.LIFT_MUSCLES;
  const AREA = Object.fromEntries(AREAS.map(m => [m.id, m]));
  const ALIAS = window.LIFT_ALIAS;
  const areaId = id => (id && AREA[id]) ? id : (ALIAS[id] && AREA[ALIAS[id]] ? ALIAS[id] : null);
  const LIB = window.LIFT_EXERCISES.map(([id, name, area, sec, eq, x], i) => Object.assign({ id, name, area, sec, eq, order: i }, x || {}));
  const LIB_BY_ID = Object.fromEntries(LIB.map(e => [e.id, e]));

  const DAY = 864e5;
  // sets: sets for a new exercise. cue: areas cued per session. top: weekly sets for a 100-point area.
  // va / tg: priority and weekly-set overrides per area. rr / inc: rep range and weight step per exercise.
  // meas: body measurements. reps, target, plan and tr are left from the first version.
  const DEFAULTS = { name: '', unit: 'lb', sets: 3, reps: 8, rest: 120, target: 10, plan: {}, locs: [], custom: [], tr: {},
    va: {}, tg: {}, cue: 6, top: 14, rr: {}, inc: {}, meas: [], u: 0 };
  const fresh = extra => Object.assign(JSON.parse(JSON.stringify(DEFAULTS)), extra || {});
  const K = { session: 'lift.session', db: id => 'lift.db.' + id };

  const S = { session: null, db: null, ver: 0, sync: { state: 'idle', at: 0 }, onChange: () => {} };

  // ---------- small helpers ----------
  function uuid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }
  const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

  // ---------- server ----------
  async function rpc(fn, args) {
    const res = await fetch(`${BASE}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CFG.key, Authorization: 'Bearer ' + CFG.key },
      body: JSON.stringify(args || {})
    });
    if (!res.ok) throw new Error('http ' + res.status);
    return res.json();
  }

  // The password never leaves the phone. What is sent is a one-way key stretched from it,
  // and the server stores only a bcrypt hash of that.
  async function derive(username, password) {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({
      name: 'PBKDF2', hash: 'SHA-256', iterations: 150000,
      salt: enc.encode('lift.vibgen.com/' + username.trim().toLowerCase())
    }, key, 256);
    return [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, '0')).join('');
  }

  // ---------- local data ----------
  function loadDb(userId) {
    const d = read(K.db(userId)) || {};
    return {
      workouts: d.workouts || {},
      profile: fresh(d.profile),
      rev: d.rev || 0,
      dirty: d.dirty || {},
      profDirty: !!d.profDirty
    };
  }
  let saveTimer = 0;
  function saveNow() {
    clearTimeout(saveTimer); saveTimer = 0;
    if (S.session && S.db) write(K.db(S.session.user.id), S.db);
  }
  function saveSoon() { if (!saveTimer) saveTimer = setTimeout(saveNow, 250); }

  function boot() {
    S.session = read(K.session);
    if (S.session && S.session.user) S.db = loadDb(S.session.user.id); else S.session = null;
    addEventListener('pagehide', saveNow);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) saveNow(); else sync();
    });
    addEventListener('online', () => sync());
    setInterval(() => { if (!document.hidden && pending() > 0) sync(); }, 45000);
    if (S.session) sync();
  }

  // ---------- accounts ----------
  function startSession(r) {
    S.session = { token: r.token, user: r.user };
    write(K.session, S.session);
    S.db = loadDb(r.user.id);
    S.ver++;
  }
  async function signIn(username, password) {
    const r = await rpc('lift_sign_in', { p_username: username.trim(), p_secret: await derive(username, password) });
    if (r.ok) { startSession(r); await sync(); }
    return r;
  }
  async function signUp(username, password, invite) {
    const r = await rpc('lift_sign_up', {
      p_username: username.trim(), p_secret: await derive(username, password), p_invite: invite || null
    });
    if (r.ok) {
      startSession(r);
      if (!S.db.profile.name) { S.db.profile.name = username.trim(); touchProfile(); }
      await sync();
    }
    return r;
  }
  function dropSession() {
    saveNow();
    S.session = null; S.db = null; S.ver++;
    try { localStorage.removeItem(K.session); } catch (e) { /* ignore */ }
  }
  async function signOut() {
    await sync();
    const token = S.session && S.session.token;
    dropSession();
    if (token) { try { await rpc('lift_sign_out', { p_token: token }); } catch (e) { /* offline is fine */ } }
  }
  async function changePassword(oldPw, newPw) {
    const name = S.session.user.username;
    return rpc('lift_change_password', {
      p_token: S.session.token, p_old: await derive(name, oldPw), p_new: await derive(name, newPw)
    });
  }
  const status = () => rpc('lift_status');
  const invite = () => rpc('lift_invite', { p_token: S.session.token });

  // ---------- sync ----------
  let syncing = false, again = false, syncTimer = 0;
  const pending = () => S.db ? Object.keys(S.db.dirty).length + (S.db.profDirty ? 1 : 0) : 0;

  function syncSoon(ms) {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(sync, ms == null ? 1500 : ms);
  }

  async function sync() {
    if (!S.session || !S.db) return;
    if (syncing) { again = true; return; }
    syncing = true;
    const db = S.db, token = S.session.token;
    const sent = Object.keys(db.dirty).filter(id => db.workouts[id]).slice(0, 300).map(id => {
      const w = db.workouts[id];
      return { id, updated_at: w.u, deleted: !!w.del, data: w.del ? {} : w };
    });
    const sentProf = db.profDirty ? { updated_at: db.profile.u, data: db.profile } : null;
    let changed = false;
    try {
      const r = await rpc('lift_sync', { p_token: token, p_since: db.rev, p_workouts: sent, p_profile: sentProf });
      if (S.db !== db) return;
      if (!r.ok) {
        if (r.error === 'auth') { dropSession(); S.onChange('signed-out'); return; }
        throw new Error(r.error);
      }
      for (const x of r.workouts || []) {
        const cur = db.workouts[x.id];
        if (!cur || x.updated_at > cur.u) {
          db.workouts[x.id] = x.deleted ? { id: x.id, u: x.updated_at, del: true }
            : Object.assign({}, x.data, { id: x.id, u: x.updated_at });
          delete db.dirty[x.id];
          changed = true;
        }
      }
      if (r.profile && r.profile.updated_at > (db.profile.u || 0)) {
        db.profile = fresh(Object.assign({}, r.profile.data, { u: r.profile.updated_at }));
        db.profDirty = false;
        changed = true;
      }
      for (const s of sent) {
        const w = db.workouts[s.id];
        if (w && w.u === s.updated_at) delete db.dirty[s.id];
      }
      if (sentProf && db.profile.u === sentProf.updated_at) db.profDirty = false;
      db.rev = r.rev;
      if (r.user) { S.session.user = r.user; write(K.session, S.session); }
      S.sync = { state: 'ok', at: Date.now() };
      saveNow();
    } catch (e) {
      S.sync = { state: navigator.onLine === false ? 'offline' : 'error', at: S.sync.at };
    } finally {
      syncing = false;
      if (changed) { S.ver++; S.onChange('sync'); } else S.onChange('status');
      if (again) { again = false; sync(); }
    }
  }

  // ---------- reading and changing data ----------
  const P = () => S.db.profile;
  function touchProfile() {
    S.db.profile.u = Date.now(); S.db.profDirty = true; S.ver++; saveSoon(); syncSoon();
  }
  function commit(w) {
    w.u = Date.now();
    S.db.workouts[w.id] = w; S.db.dirty[w.id] = 1; S.ver++; saveSoon(); syncSoon(w.end ? 1500 : 6000);
  }
  function removeWorkout(id) {
    S.db.workouts[id] = { id, u: Date.now(), del: true };
    S.db.dirty[id] = 1; S.ver++; saveSoon(); syncSoon();
  }


  // ---------- exercises ----------
  const norm = (e, i) => ({ id: e.id, name: e.name, area: areaId(e.area || e.muscle) || 'chest', sec: (e.sec || []).map(areaId).filter(Boolean), eq: e.eq || 'other', order: 5000 + i, custom: true });
  function exercise(id) {
    if (LIB_BY_ID[id]) return LIB_BY_ID[id];
    const list = P().custom || [], i = list.findIndex(e => e.id === id);
    return i >= 0 ? norm(list[i], i) : { id, name: 'Removed exercise', area: 'chest', sec: [], eq: 'other', order: 9999 };
  }
  const allExercises = () => LIB.concat((P().custom || []).map(norm));
  function addCustom(name, area, eq) {
    const e = { id: 'c-' + uuid().slice(0, 8), name: name.trim(), muscle: area, sec: [], eq: eq || 'other' };
    P().custom = (P().custom || []).concat([e]);
    touchProfile();
    return exercise(e.id);
  }
  // The area an exercise was logged under. Usually its own main area.
  const entryArea = e => areaId(e.a) || exercise(e.id).area;

  // ---------- units and formatting ----------
  const conv = (w, from, to) => (!w || from === to) ? w : (from === 'kg' ? w * 2.2046226 : w / 2.2046226);
  const half = n => Math.round(n * 2) / 2;
  function fmtW(n) {
    if (n == null || isNaN(n)) return '';
    return (Math.round(n * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
  }
  const fmtInt = n => Math.round(n).toLocaleString('en-US');
  const fmtSets = n => (Math.round(n * 2) / 2).toLocaleString('en-US', { maximumFractionDigits: 1 });
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const startOfDay = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  function weekStart(t) {
    const d = new Date(t); d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d.getTime();
  }
  const addDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };
  const daysAgo = t => Math.round((startOfDay(Date.now()) - startOfDay(t)) / DAY);
  function fmtDate(t, withYear) {
    const d = new Date(t);
    const y = withYear || d.getFullYear() !== new Date().getFullYear();
    return `${MONTHS[d.getMonth()]} ${d.getDate()}${y ? ', ' + d.getFullYear() : ''}`;
  }
  function fmtAgo(t) {
    const n = daysAgo(t);
    if (n <= 0) return 'Today';
    if (n === 1) return 'Yesterday';
    if (n < 14) return n + ' days ago';
    if (n < 60) return Math.round(n / 7) + ' weeks ago';
    return Math.round(n / 30) + ' months ago';
  }
  function fmtTime(t) {
    const d = new Date(t); let h = d.getHours(); const m = d.getMinutes();
    const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12;
    return `${h}:${String(m).padStart(2, '0')} ${ap}`;
  }
  function fmtDur(ms) {
    const m = Math.max(1, Math.round(ms / 60000));
    return m < 60 ? m + ' min' : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
  }
  function fmtClock(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0');
  }
  function listText(a) {
    if (a.length < 2) return a[0] || '';
    return a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  }
  // "185 × 8, 8, 7"  or  "185 × 8, 195 × 6"  or  "10, 9, 8 reps"
  function setsText(sets) {
    if (!sets.length) return '';
    if (sets.every(s => !s.w)) return sets.map(s => s.r).join(', ') + ' reps';
    if (sets.every(s => s.w === sets[0].w)) return `${fmtW(sets[0].w)} × ${sets.map(s => s.r).join(', ')}`;
    return sets.map(s => `${fmtW(s.w)} × ${s.r}`).join(', ');
  }

  // ---------- training maths ----------
  // Estimated one-rep max (Epley). Reps are capped so a 30-rep set does not inflate it.
  const e1rm = (w, r) => !w || !r ? 0 : r === 1 ? w : w * (1 + Math.min(r, 20) / 30);

  let ix = null;
  function index() {
    if (ix && ix.ver === S.ver) return ix;
    const unit = P().unit;
    const list = Object.values(S.db.workouts).filter(w => !w.del && w.start).sort((a, b) => b.start - a.start);
    const byEx = {};
    for (let i = list.length - 1; i >= 0; i--) {
      const w = list[i];
      for (const e of w.ex || []) {
        const sets = (e.sets || []).filter(s => s.done && s.r > 0)
          .map(s => ({ w: !s.w ? 0 : (w.unit || unit) === unit ? s.w : half(conv(s.w, w.unit, unit)), r: s.r }));
        if (!sets.length) continue;
        const arr = byEx[e.id] || (byEx[e.id] = []);
        let ses = arr[arr.length - 1];
        if (!ses || ses.wid !== w.id) { ses = { t: w.start, wid: w.id, live: !w.end, sets: [] }; arr.push(ses); }
        ses.sets.push(...sets);
      }
    }
    const prs = [];
    for (const id in byEx) {
      const arr = byEx[id];
      const loaded = arr.some(s => s.sets.some(x => x.w > 0));
      let best = 0;
      arr.mode = loaded ? 'load' : 'reps';
      arr.forEach((s, n) => {
        s.top = Math.max(...s.sets.map(x => x.w));
        s.reps = Math.max(...s.sets.map(x => x.r));
        s.rt = s.sets.reduce((a, x) => a + x.r, 0);
        s.vol = s.sets.reduce((a, x) => a + x.w * x.r, 0);
        s.e1 = Math.max(...s.sets.map(x => e1rm(x.w, x.r)));
        s.best = loaded ? s.e1 : s.reps;
        s.prev = best;
        s.pr = n > 0 && s.best > best;
        // Beat the session before it: a better top set, or more work at the same top weight or heavier.
        const p = arr[n - 1];
        s.up = !!p && (loaded ? (s.e1 > p.e1 + 1e-6 || (s.top >= p.top && s.vol > p.vol + 1e-6)) : s.rt > p.rt);
        if (s.pr) prs.push({ id, t: s.t, wid: s.wid, value: s.best, prev: best, mode: arr.mode });
        best = Math.max(best, s.best);
      });
    }
    prs.sort((a, b) => b.t - a.t);
    ix = { ver: S.ver, list, byEx, prs };
    return ix;
  }
  const workouts = () => index().list;
  const finished = () => index().list.filter(w => w.end);
  const active = () => index().list.find(w => !w.end) || null;
  const sessions = id => index().byEx[id] || [];
  const before = (id, w) => sessions(id).filter(s => s.wid !== w.id && s.t < w.start);
  // The last time this exercise was done before workout w
  function lastSession(id, w) { const arr = before(id, w); return arr[arr.length - 1] || null; }
  // Best result before workout w, to flag records while logging
  function bestBefore(id, w) {
    const arr = before(id, w);
    return { best: arr.reduce((b, s) => Math.max(b, s.best), 0), n: arr.length, mode: sessions(id).mode || null };
  }

  // ---------- progressive resistance ----------
  // Every exercise works inside a rep range. Add reps until every set reaches the top of the range,
  // then add the smallest step of weight and start again from the bottom.
  const RANGES = [[5, 8], [6, 10], [8, 12], [10, 15], [12, 20], [15, 25]];
  function range(id) {
    const p = P(), r = (p.rr || {})[id];
    if (r && r.length === 2) return r;
    const t = (p.tr || {})[id];
    if (t) return [Math.max(1, t - 4), t];
    return AREA[exercise(id).area].reps;
  }
  function step(id, unit, w) {
    const own = (P().inc || {})[id];
    if (own > 0) return own;
    if (unit === 'kg') return w < 10 ? 1 : exercise(id).eq === 'dumbbell' ? 2 : 2.5;
    return w < 20 ? 2.5 : 5;
  }
  /* What to do today for one exercise.
     state: first (no history), up (add weight), hold (same weight, add reps), stall (three sessions
     without progress), reps (no weight used, add reps). */
  function planFor(id, w) {
    const p = P(), unit = w.unit || p.unit, [lo, hi] = range(id);
    const hist = before(id, w), last = hist[hist.length - 1] || null;
    if (!last) {
      return {
        last: null, lo, hi, state: 'first', lastText: '',
        sets: Array.from({ length: p.sets }, () => ({ w: null, r: lo })),
        today: `First time. Find a weight you can move for ${lo} to ${hi} clean reps.`
      };
    }
    const prev = last.sets.map(s => ({ w: s.w ? (p.unit === unit ? s.w : half(conv(s.w, p.unit, unit))) : 0, r: s.r }));
    const lastText = `${setsText(prev)}${prev.some(s => s.w) ? ' ' + unit : ''}, ${fmtAgo(last.t).toLowerCase()}`;
    let sets, today, state;
    if (prev.every(s => !s.w)) {
      state = 'reps';
      sets = prev.map(s => ({ w: null, r: s.r + 1 }));
      today = prev.every(s => s.r >= hi) ? `Every set reached ${hi}. Add weight, or keep adding reps.` : 'Add a rep to any set.';
    } else if (prev.every(s => s.r >= hi)) {
      state = 'up';
      const topW = Math.max(...prev.map(s => s.w)), inc = step(id, unit, topW);
      sets = prev.map(s => ({ w: s.w ? s.w + inc : null, r: lo }));
      today = `Every set reached ${hi}. Go up to ${fmtW(topW + inc)} ${unit} and aim for ${lo} or more.`;
    } else {
      state = 'hold';
      const topW = Math.max(...prev.map(s => s.w));
      sets = prev.map(s => ({ w: s.w || null, r: Math.min(hi, s.r + 1) }));
      today = `Stay at ${fmtW(topW)} ${unit}. Add a rep where you can until every set reaches ${hi}.`;
      const h3 = hist.slice(-3);
      if (h3.length === 3 && h3.every(s => s.top === h3[0].top) && h3[2].rt <= h3[0].rt && h3[1].rt <= h3[0].rt) {
        state = 'stall';
        // drop about a tenth, and at least one step
        const st = step(id, unit, topW - 0.01), down = Math.max(st, topW - Math.max(st, Math.round(topW * 0.1 / st) * st));
        today = `Three sessions at ${fmtW(topW)} ${unit} without more reps. Drop to ${fmtW(down)} ${unit} and rebuild, or swap the exercise.`;
      }
    }
    while (sets.length < p.sets) sets.push(Object.assign({}, sets[sets.length - 1]));
    return { last, prev, lo, hi, state, lastText, sets, today };
  }
  function newEntry(id, w, area) {
    const e = { id, sets: planFor(id, w).sets.map(s => ({ w: s.w, r: s.r, done: false })) };
    if (areaId(area)) e.a = areaId(area);
    return e;
  }
  // How a logged set compares with the same set last time: 1 better, 0 the same, -1 less, null nothing to compare.
  function setVs(s, pv) {
    if (!s.done || !(s.r > 0)) return null;
    if (!pv) return 1;
    const a = s.w || 0, b = pv.w || 0;
    if (a === b) return s.r > pv.r ? 1 : s.r === pv.r ? 0 : -1;
    if (a && b) { const x = e1rm(a, s.r), y = e1rm(b, pv.r); return x > y + 1e-6 ? 1 : x < y - 1e-6 ? -1 : 0; }
    return a > b ? 1 : -1;
  }

  // ---------- workouts ----------
  function stats(w) {
    const unit = P().unit; let sets = 0, vol = 0; const mus = {}, order = [];
    for (const e of w.ex || []) {
      const a = entryArea(e);
      for (const s of e.sets || []) {
        if (!s.done || !(s.r > 0)) continue;
        sets++; vol += (conv(s.w || 0, w.unit || unit, unit) || 0) * s.r;
        if (!mus[a]) { mus[a] = 0; order.push(a); }
        mus[a]++;
      }
    }
    return { sets, vol, muscles: order, mus, dur: (w.end || Date.now()) - w.start, exCount: (w.ex || []).length };
  }
  // The areas of a workout in the order they were picked, then any that only show up through an exercise.
  function sections(w) {
    const out = [];
    (w.focus || []).forEach(id => { const a = areaId(id); if (a && !out.includes(a)) out.push(a); });
    (w.ex || []).forEach(e => { const a = entryArea(e); if (!out.includes(a)) out.push(a); });
    return out;
  }
  // One or two areas are named. More than that is named by body region: "Forearm, delts and abs".
  function muscleLabel(ids) {
    ids = (ids || []).map(areaId).filter(Boolean);
    if (!ids.length) return '';
    let names = ids.map(id => AREA[id].name);
    if (ids.length > 2) names = [...new Set(ids.map(id => AREA[id].region))].map(r => { const x = REGIONS.find(g => g.id === r); return x.short || x.name; });
    names = names.map((n, i) => i ? n.toLowerCase() : n);
    return names.length > 3 ? `${names[0]}, ${names[1]} and ${names.length - 2} more` : listText(names);
  }
  const autoName = w => muscleLabel(sections(w)) || 'Workout';
  const title = w => (w.name || '').trim() || autoName(w);

  // ---------- focus areas ----------
  const prio = id => { const v = (P().va || {})[id]; return v == null ? AREA[id].va : v; };
  function target(id) {
    const own = (P().tg || {})[id];
    if (own != null) return own;
    const top = P().top || 14;
    return Math.max(1, Math.round(3 + prio(id) / 100 * (top - 3)));
  }
  // Sets per area between two times. A set counts in full for the area it was logged under
  // and as half for every other area the exercise works.
  function areaSets(from, to) {
    const out = {};
    for (const w of index().list) {
      if (w.start < from || w.start >= to) continue;
      for (const e of w.ex || []) {
        const n = (e.sets || []).filter(s => s.done && s.r > 0).length;
        if (!n) continue;
        const ex = exercise(e.id), main = entryArea(e);
        out[main] = (out[main] || 0) + n;
        const helpers = new Set(ex.sec || []); helpers.add(ex.area); helpers.delete(main);
        helpers.forEach(m => { out[m] = (out[m] || 0) + n * 0.5; });
      }
    }
    return out;
  }
  function lastTrained() {
    const out = {};
    for (const w of index().list) {
      for (const e of w.ex || []) {
        if (!(e.sets || []).some(s => s.done && s.r > 0)) continue;
        const m = entryArea(e);
        if (!out[m]) out[m] = w.start;
      }
    }
    return out;
  }
  /* The board: every area with its priority, rank, sets in the last 7 days against its target,
     and how due it is. Due = priority × how far short of the target × how recovered.
     gap is the same without recovery: how much priority volume is still missing. */
  let bd = null;
  function board() {
    const day = startOfDay(Date.now());
    if (bd && bd.ver === S.ver && bd.day === day) return bd;
    const sets = areaSets(addDays(day, -6), addDays(day, 1)), last = lastTrained();
    const scores = [...new Set(AREAS.map(a => prio(a.id)).filter(v => v > 0))].sort((a, b) => b - a);
    const rows = AREAS.map(a => {
      const pr = prio(a.id), tg = target(a.id), n = sets[a.id] || 0, t = last[a.id] || 0;
      const days = t ? Math.max(0, daysAgo(t)) : null;
      const short = Math.max(0, 1 - n / tg);
      const ready = days == null ? 1 : days === 0 ? 0 : Math.min(1, days / (a.rest || 2));
      return { a, id: a.id, pr, rank: pr > 0 ? scores.indexOf(pr) + 1 : 0, tg, n, t, days, short, ready, gap: pr * short, due: (0.08 + 0.92 * pr / 100) * short * ready };
    });
    let num = 0, den = 0, hit = 0, cnt = 0;
    rows.forEach(x => { if (x.pr > 0) { num += x.pr * Math.min(1, x.n / x.tg); den += x.pr; cnt++; if (x.n >= x.tg) hit++; } });
    bd = { ver: S.ver, day, rows, by: Object.fromEntries(rows.map(x => [x.id, x])), score: den ? num / den : 0, hit, cnt };
    return bd;
  }
  // Today's cue: the most due areas, spread across the body so one region does not fill the list.
  function cue(n, skip) {
    const left = board().rows.filter(x => x.due > 0.04 && !(skip || []).includes(x.id)), out = [], used = {};
    n = n == null ? (P().cue || 6) : n;
    while (out.length < n && left.length) {
      let bi = 0, bv = -1;
      left.forEach((x, i) => { const v = x.due * Math.pow(0.88, used[x.a.region] || 0); if (v > bv + 1e-9) { bv = v; bi = i; } });
      const x = left.splice(bi, 1)[0];
      used[x.a.region] = (used[x.a.region] || 0) + 1;
      out.push(x);
    }
    return out.sort((a, b) => b.pr - a.pr).map(x => x.id);
  }
  // Exercises for an area: the ones done most recently first, then the built-in order.
  function areaExercises(id, w) {
    const tOf = e => { const s = w ? lastSession(e.id, w) : sessions(e.id)[sessions(e.id).length - 1]; return s ? s.t : 0; };
    return allExercises().filter(e => e.area === id).map(e => ({ e, t: tOf(e) }))
      .sort((a, b) => (b.t - a.t) || (a.e.order - b.e.order)).map(x => x.e);
  }
  function suggest(id, w, n) {
    const have = new Set((w.ex || []).map(e => e.id));
    return areaExercises(id, w).filter(e => !have.has(e.id)).slice(0, n || 2);
  }

  // Change in each lift between its first and latest session inside the range
  function trends(from) {
    const out = [];
    const byEx = index().byEx;
    for (const id in byEx) {
      const all = byEx[id], arr = all.filter(s => s.t >= from);
      if (!arr.length) continue;
      const first = arr[0], last = arr[arr.length - 1];
      out.push({
        id, area: exercise(id).area, mode: all.mode, n: arr.length, total: all.length, points: arr.map(s => ({ t: s.t, v: s.best })),
        first: first.best, last: last.best, lastT: last.t, ups: arr.filter(s => s.up).length,
        delta: last.best - first.best, pct: arr.length > 1 && first.best ? (last.best - first.best) / first.best : null
      });
    }
    return out.sort((a, b) => b.n - a.n || b.lastT - a.lastT);
  }
  // Average change across the lifts of each area
  function areaTrends(from) {
    const out = {};
    trends(from).forEach(t => {
      if (t.pct == null) return;
      const o = out[t.area] || (out[t.area] = { sum: 0, n: 0 });
      o.sum += t.pct; o.n++;
    });
    for (const k in out) out[k].pct = out[k].sum / out[k].n;
    return out;
  }

  // ---------- body measurements ----------
  const METRICS = [
    { id: 'bw', name: 'Body weight', mass: true }, { id: 'forearm', name: 'Forearm' }, { id: 'shoulders', name: 'Shoulders' },
    { id: 'arm', name: 'Upper arm' }, { id: 'neck', name: 'Neck' }, { id: 'chest', name: 'Chest' },
    { id: 'waist', name: 'Waist' }, { id: 'calf', name: 'Calf' }, { id: 'thigh', name: 'Thigh' }
  ];
  const METRIC = Object.fromEntries(METRICS.map(m => [m.id, m]));
  const measUnit = k => METRIC[k].mass ? P().unit : (P().unit === 'kg' ? 'cm' : 'in');
  function measConv(v, from, to) {
    if (from === to) return v;
    if (from === 'kg' || from === 'lb') return conv(v, from, to);
    return from === 'cm' ? v / 2.54 : v * 2.54;
  }
  function measSeries(k) {
    const u = measUnit(k);
    return (P().meas || []).filter(m => m.k === k).sort((a, b) => a.t - b.t)
      .map(m => ({ t: m.t, v: Math.round(measConv(m.v, m.u || u, u) * 10) / 10 }));
  }
  function addMeas(k, v, t) {
    const p = P();
    p.meas = (p.meas || []).concat([{ t: t || Date.now(), k, v, u: measUnit(k) }]).slice(-2000);
    touchProfile();
  }
  function delMeas(k, t) { const p = P(); p.meas = (p.meas || []).filter(m => !(m.k === k && m.t === t)); touchProfile(); }

  function exportData() {
    return JSON.stringify({
      app: 'Lift', exported: new Date().toISOString(), user: S.session.user.username,
      profile: P(), workouts: finished().map(w => Object.assign({}, w, {
        ex: (w.ex || []).map(e => Object.assign({ name: exercise(e.id).name, area: AREA[entryArea(e)].name }, e))
      }))
    }, null, 2);
  }

  return {
    S, REGIONS, AREAS, AREA, areaId, RANGES, METRICS, METRIC, DAY, MONTHS, MONTHS_LONG, DAYS, DAYS_LONG,
    boot, signIn, signUp, signOut, changePassword, status, invite, sync, pending,
    P, touchProfile, commit, removeWorkout, uuid,
    exercise, allExercises, addCustom, entryArea,
    conv, half, fmtW, fmtInt, fmtSets, fmtDate, fmtAgo, fmtTime, fmtDur, fmtClock, listText, setsText,
    startOfDay, weekStart, addDays, daysAgo, e1rm,
    workouts, finished, active, sessions, lastSession, bestBefore, range, step, planFor, newEntry, setVs,
    stats, sections, muscleLabel, autoName, title,
    prio, target, areaSets, lastTrained, board, cue, areaExercises, suggest, trends, areaTrends,
    measUnit, measSeries, addMeas, delMeas, exportData,
    prs: () => index().prs
  };
})();
