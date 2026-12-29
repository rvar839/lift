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

  const MUSCLES = window.LIFT_MUSCLES;
  const MUSCLE = Object.fromEntries(MUSCLES.map(m => [m.id, m]));
  const LIB = window.LIFT_EXERCISES.map(([id, name, muscle, sec, eq], i) => ({ id, name, muscle, sec, eq, order: i }));
  const LIB_BY_ID = Object.fromEntries(LIB.map(e => [e.id, e]));

  const DAY = 864e5;
  const DEFAULTS = { name: '', unit: 'lb', sets: 3, reps: 8, rest: 120, target: 10, plan: {}, locs: [], custom: [], tr: {}, u: 0 };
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
      profile: Object.assign({}, DEFAULTS, d.profile || {}),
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
        db.profile = Object.assign({}, DEFAULTS, r.profile.data, { u: r.profile.updated_at });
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

  function exercise(id) {
    return LIB_BY_ID[id] || (P().custom || []).find(e => e.id === id)
      || { id, name: 'Removed exercise', muscle: 'chest', sec: [], eq: 'other', order: 9999 };
  }
  const allExercises = () => LIB.concat((P().custom || []).map((e, i) => Object.assign({ sec: [], order: 5000 + i }, e)));

  function addCustom(name, muscle, eq) {
    const e = { id: 'c-' + uuid().slice(0, 8), name: name.trim(), muscle, sec: [], eq };
    P().custom = (P().custom || []).concat([e]);
    touchProfile();
    return e;
  }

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
  function fmtDate(t, withYear) {
    const d = new Date(t);
    const y = withYear || d.getFullYear() !== new Date().getFullYear();
    return `${MONTHS[d.getMonth()]} ${d.getDate()}${y ? ', ' + d.getFullYear() : ''}`;
  }
  function fmtAgo(t) {
    const n = Math.round((startOfDay(Date.now()) - startOfDay(t)) / DAY);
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
        s.vol = s.sets.reduce((a, x) => a + x.w * x.r, 0);
        s.e1 = Math.max(...s.sets.map(x => e1rm(x.w, x.r)));
        s.best = loaded ? s.e1 : s.reps;
        s.prev = best;
        s.pr = n > 0 && s.best > best;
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
  // The last time this exercise was done before workout w
  function lastSession(id, w) {
    const arr = sessions(id);
    for (let i = arr.length - 1; i >= 0; i--) if (arr[i].wid !== w.id && arr[i].t < w.start) return arr[i];
    return null;
  }
  // Best result before workout w, to flag records while logging
  function bestBefore(id, w) {
    const arr = sessions(id); let best = 0, n = 0;
    for (const s of arr) if (s.wid !== w.id && s.t < w.start) { best = Math.max(best, s.best); n++; }
    return { best, n, mode: arr.mode || null };
  }

  const targetReps = id => (P().tr || {})[id] || P().reps;
  function step(ex, unit) {
    if (unit === 'kg') return ex.eq === 'dumbbell' ? 2 : 2.5;
    return 5;
  }
  // What to load today: same sets as last time, heavier once every set reaches the target reps.
  function planFor(id, w) {
    const p = P(), ex = exercise(id), target = targetReps(id), unit = w.unit || p.unit;
    const last = lastSession(id, w);
    if (!last) {
      return {
        last: null,
        sets: Array.from({ length: p.sets }, () => ({ w: null, r: target })),
        hint: `First time logging this. Start with a weight you can move for ${target} clean reps.`
      };
    }
    const prev = last.sets.map(s => ({ w: s.w ? half(conv(s.w, p.unit, unit)) : 0, r: s.r }));
    let sets, hint;
    const text = setsText(prev);
    if (prev.every(s => !s.w)) {
      sets = prev.map(s => ({ w: null, r: s.r }));
      hint = `Last time ${text}. Add a rep to any set.`;
    } else if (prev.every(s => s.r >= target)) {
      const inc = step(ex, unit);
      sets = prev.map(s => ({ w: s.w ? s.w + inc : null, r: target }));
      hint = `Last time ${text}. Every set reached ${target}, so add ${fmtW(inc)} ${unit}.`;
    } else {
      sets = prev.map(s => ({ w: s.w || null, r: target }));
      hint = `Last time ${text}. Stay at this weight until every set reaches ${target}.`;
    }
    while (sets.length < p.sets) sets.push(Object.assign({}, sets[sets.length - 1]));
    return { last, prev, sets, hint };
  }
  function newEntry(id, w) {
    return { id, sets: planFor(id, w).sets.map(s => ({ w: s.w, r: s.r, done: false })) };
  }

  function stats(w) {
    const unit = P().unit; let sets = 0, vol = 0; const mus = {};
    for (const e of w.ex || []) {
      const ex = exercise(e.id);
      for (const s of e.sets || []) {
        if (!s.done || !(s.r > 0)) continue;
        sets++; vol += (conv(s.w || 0, w.unit || unit, unit) || 0) * s.r;
        mus[ex.muscle] = (mus[ex.muscle] || 0) + 1;
      }
    }
    const muscles = Object.keys(mus).sort((a, b) => mus[b] - mus[a]);
    return { sets, vol, muscles, mus, dur: (w.end || Date.now()) - w.start, exCount: (w.ex || []).length };
  }
  const GROUPS = {
    Push: ['chest', 'shoulders', 'triceps'], Pull: ['back', 'traps', 'biceps', 'forearms'],
    Legs: ['quads', 'hamstrings', 'glutes', 'calves']
  };
  // "Push", "Legs", "Upper body", or "Chest and triceps". Names keep the order given.
  function muscleLabel(ids) {
    if (!ids || !ids.length) return '';
    const set = new Set(ids), count = g => GROUPS[g].filter(m => set.has(m)).length;
    const push = count('Push'), pull = count('Pull'), legs = count('Legs'), main = ids.filter(m => m !== 'abs').length;
    if (push && pull && legs && main >= 5) return 'Full body';
    if (!legs && push >= 2 && pull >= 2) return 'Upper body';
    if (legs >= 3 && legs === main) return 'Legs';
    if (push === 3 && main === 3) return 'Push';
    if (pull === main && set.has('back') && set.has('biceps')) return 'Pull';
    const names = ids.map((id, i) => i ? MUSCLE[id].name.toLowerCase() : MUSCLE[id].name);
    return names.length > 3 ? `${names[0]}, ${names[1]} and more` : listText(names);
  }
  const autoName = w => muscleLabel(stats(w).muscles.slice(0, 4)) || 'Workout';
  const title = w => (w.name || '').trim() || autoName(w);

  // Sets per muscle between two times. A set counts in full for the main muscle and half for helpers.
  function muscleSets(from, to) {
    const out = {};
    for (const w of index().list) {
      if (w.start < from || w.start >= to) continue;
      for (const e of w.ex || []) {
        const n = (e.sets || []).filter(s => s.done && s.r > 0).length;
        if (!n) continue;
        const ex = exercise(e.id);
        out[ex.muscle] = (out[ex.muscle] || 0) + n;
        for (const m of ex.sec || []) out[m] = (out[m] || 0) + n * 0.5;
      }
    }
    return out;
  }
  function lastTrained() {
    const out = {};
    for (const w of index().list) {
      for (const e of w.ex || []) {
        if (!(e.sets || []).some(s => s.done && s.r > 0)) continue;
        const m = exercise(e.id).muscle;
        if (!out[m]) out[m] = w.start;
      }
    }
    return out;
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
        id, mode: all.mode, n: arr.length, total: all.length, points: arr.map(s => ({ t: s.t, v: s.best })),
        first: first.best, last: last.best, lastT: last.t,
        delta: last.best - first.best, pct: arr.length > 1 && first.best ? (last.best - first.best) / first.best : null
      });
    }
    return out.sort((a, b) => b.n - a.n || b.lastT - a.lastT);
  }

  function exportData() {
    return JSON.stringify({
      app: 'Lift', exported: new Date().toISOString(), user: S.session.user.username,
      profile: P(), workouts: finished().map(w => Object.assign({}, w, {
        ex: (w.ex || []).map(e => Object.assign({ name: exercise(e.id).name }, e))
      }))
    }, null, 2);
  }

  return {
    S, MUSCLES, MUSCLE, GROUPS, DAY, MONTHS, MONTHS_LONG, DAYS, DAYS_LONG,
    boot, signIn, signUp, signOut, changePassword, status, invite, sync, pending,
    P, touchProfile, commit, removeWorkout, uuid,
    exercise, allExercises, addCustom,
    conv, half, fmtW, fmtInt, fmtSets, fmtDate, fmtAgo, fmtTime, fmtDur, fmtClock, listText, setsText,
    startOfDay, weekStart, addDays, e1rm,
    workouts, finished, active, sessions, lastSession, bestBefore, targetReps, planFor, newEntry,
    stats, muscleLabel, autoName, title, muscleSets, lastTrained, trends, exportData,
    prs: () => index().prs
  };
})();
