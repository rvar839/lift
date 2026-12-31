/* Lift core: accounts, local storage, cloud sync, the log and its numbers, reference photos and videos.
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
  // goal: muscles to log each day. va: priority score overrides per muscle. custom: the user's own exercises.
  // The other fields are left from earlier versions and are kept so old profiles still load.
  const DEFAULTS = { name: '', unit: 'lb', goal: 3, sets: 3, reps: 8, rest: 120, target: 10, plan: {}, locs: [], custom: [], tr: {},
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
    if (S.session) { sync(); loadMedia(); }
  }

  // ---------- accounts ----------
  function startSession(r) {
    S.session = { token: r.token, user: r.user };
    write(K.session, S.session);
    S.db = loadDb(r.user.id);
    S.ver++;
    loadMedia();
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
    M.uid = null; M.by = {};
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

  // ---------- reference photos and videos ----------
  // A photo or video kept under an exercise, to look at before a set. They stay on this device
  // (IndexedDB), filed by account and exercise. They are not sent to the account: a video is far
  // too big for the sync. `meta` holds the small record with its thumbnail, `data` the file itself.
  const MEDIA_MAX = 200 * 1048576;
  const M = { uid: null, by: {} };
  let mdb = null;
  const idb = () => mdb || (mdb = new Promise((res, rej) => {
    const r = indexedDB.open('lift-media', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('meta', { keyPath: 'id' }).createIndex('uid', 'uid'); r.result.createObjectStore('data'); };
    r.onsuccess = () => res(r.result);
    r.onerror = r.onblocked = () => { mdb = null; rej(r.error); };
  }));
  async function mtx(mode, fn) {
    const d = await idb();
    return new Promise((res, rej) => {
      const t = d.transaction(['meta', 'data'], mode), r = fn(t.objectStore('meta'), t.objectStore('data'));
      t.oncomplete = () => res(r && r.result);
      t.onerror = t.onabort = () => rej(t.error || new Error('storage'));
    });
  }
  async function loadMedia() {
    const uid = S.session && S.session.user.id;
    M.uid = uid; M.by = {};
    if (!uid) return;
    try {
      const all = await mtx('readonly', meta => meta.index('uid').getAll(uid));
      if (M.uid !== uid) return;
      const by = {};
      (all || []).sort((a, b) => a.t - b.t).forEach(m => { (by[m.ex] || (by[m.ex] = [])).push(m); });
      M.by = by;
      if (all && all.length) S.onChange('media');
    } catch (e) { /* no storage here (some private modes): the app works without it */ }
  }
  const mediaOf = id => M.by[id] || [];
  const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  // A small square cut from the middle, for the strip under the exercise
  function squareThumb(src, w, h) {
    const n = 200, c = canvasOf(n, n), k = Math.min(w, h);
    c.getContext('2d').drawImage(src, (w - k) / 2, (h - k) / 2, k, k, 0, 0, n, n);
    return c.toDataURL('image/jpeg', 0.72);
  }
  function readImage(file) {
    return new Promise((res, rej) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => { URL.revokeObjectURL(url); res(img); };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('unreadable')); };
      img.src = url;
    });
  }
  // Photos are saved at 1600 px on the long side, which is plenty on a phone and keeps them small.
  async function shrinkPhoto(file) {
    const img = await readImage(file), w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) throw new Error('unreadable');
    const k = Math.min(1, 1600 / Math.max(w, h)), c = canvasOf(Math.round(w * k), Math.round(h * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.85));
    if (!blob) throw new Error('unreadable');
    return { blob, thumb: squareThumb(img, w, h) };
  }
  // A frame from the start of the video. Some phones will not give one; the strip then shows a play mark alone.
  function videoThumb(file) {
    return new Promise(res => {
      const v = document.createElement('video'), url = URL.createObjectURL(file);
      let over = false;
      const end = out => { if (over) return; over = true; v.removeAttribute('src'); try { v.load(); } catch (e) { /* ignore */ } URL.revokeObjectURL(url); res(out); };
      v.muted = true; v.playsInline = true; v.preload = 'auto';
      v.onloadeddata = () => { try { v.currentTime = Math.min(0.2, (v.duration || 1) / 2); } catch (e) { end(''); } };
      v.onseeked = () => { try { end(v.videoWidth ? squareThumb(v, v.videoWidth, v.videoHeight) : ''); } catch (e) { end(''); } };
      v.onerror = () => end('');
      setTimeout(() => end(''), 3000);
      v.src = url;
    });
  }
  // Saves one file under an exercise. Throws 'type', 'big', 'unreadable' or 'storage'.
  async function addMedia(exId, file) {
    const uid = S.session.user.id, video = /^video\//.test(file.type), photo = /^image\//.test(file.type);
    if (!video && !photo) throw new Error('type');
    if (video && file.size > MEDIA_MAX) throw new Error('big');
    let blob = file, thumb = '';
    if (photo) ({ blob, thumb } = await shrinkPhoto(file)); else thumb = await videoThumb(file);
    const m = { id: uuid(), uid, ex: exId, kind: video ? 'video' : 'photo', mime: blob.type || file.type, size: blob.size, thumb, t: Date.now() };
    let buf;
    try { buf = await blob.arrayBuffer(); } catch (e) { throw new Error('unreadable'); }
    try { await mtx('readwrite', (meta, data) => { meta.put(m); data.put(buf, m.id); }); } catch (e) { throw new Error('storage'); }
    if (M.uid === uid) (M.by[exId] || (M.by[exId] = [])).push(m);
    // ask the phone not to clear these when it runs short of space
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* ignore */ }
    return m;
  }
  async function mediaBlob(m) {
    const buf = await mtx('readonly', (meta, data) => data.get(m.id));
    if (!buf) throw new Error('missing');
    return new Blob([buf], { type: m.mime });
  }
  async function removeMedia(m) {
    await mtx('readwrite', (meta, data) => { meta.delete(m.id); data.delete(m.id); });
    M.by[m.ex] = mediaOf(m.ex).filter(x => x.id !== m.id);
  }

  // ---------- units and formatting ----------
  const conv = (w, from, to) => (!w || from === to) ? w : (from === 'kg' ? w * 2.2046226 : w / 2.2046226);
  const half = n => Math.round(n * 2) / 2;
  function fmtW(n) {
    if (n == null || isNaN(n)) return '';
    return (Math.round(n * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
  }
  const fmtInt = n => Math.round(n).toLocaleString('en-US');
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const startOfDay = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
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
  const sessions = id => index().byEx[id] || [];

  // ---------- workouts ----------
  function stats(w) {
    let sets = 0;
    for (const e of w.ex || []) for (const s of e.sets || []) if (s.done && s.r > 0) sets++;
    return { sets };
  }
  const today0 = () => startOfDay(Date.now());
  // Workouts left open by the first version of the app are closed, or dropped if nothing was logged.
  function closeOpen() {
    Object.values(S.db.workouts).filter(w => !w.del && !w.end).forEach(w => {
      (w.ex || []).forEach(e => { e.sets = (e.sets || []).filter(s => s.done && s.r > 0); });
      w.ex = (w.ex || []).filter(e => e.sets.length);
      if (!w.ex.length) return removeWorkout(w.id);
      w.end = Math.max(w.u || 0, w.start + 60000); commit(w);
    });
  }

  // ---------- logging ----------
  // One entry is one line of the log: an exercise under a muscle, with a weight and reps × sets.
  // Each day keeps one workout; an entry joins the workout of its date.
  const two = n => String(n).padStart(2, '0');
  const isoDay = t => { const d = new Date(t); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
  function parseDay(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    return m ? Math.min(new Date(+m[1], +m[2] - 1, +m[3]).getTime(), today0()) : today0();
  }
  const uniform = (weight, reps, sets) => Array.from({ length: sets }, () => ({ w: weight > 0 ? weight : null, r: reps, done: true }));
  function logEntry(dayT, id, area, weight, reps, sets) {
    const d0 = startOfDay(dayT), now = Date.now(), p = P();
    let w = index().list.find(x => startOfDay(x.start) === d0);
    if (!w) { const t = d0 === today0() ? now : d0 + 12 * 36e5; w = { id: uuid(), start: t, end: t, unit: p.unit, ex: [] }; }
    const wu = w.unit || p.unit;
    w.ex.push({ id, a: area, sets: uniform(wu === p.unit ? weight : half(conv(weight, p.unit, wu)), reps, sets) });
    if (d0 === today0()) w.end = now;
    commit(w);
    return w;
  }
  function setEntry(wid, i, weight, reps, sets) {
    const w = S.db.workouts[wid];
    if (!w || !w.ex || !w.ex[i]) return;
    w.ex[i].sets = uniform(weight, reps, sets);
    commit(w);
  }
  function removeEntry(wid, i) {
    const w = S.db.workouts[wid];
    if (!w || !w.ex || !w.ex[i]) return;
    w.ex.splice(i, 1);
    if (!stats(w).sets) removeWorkout(w.id); else commit(w);
  }
  // "25 lb · 8×3". Sets that differ are listed in runs: "25 lb · 8×2, 30 lb · 6×1".
  function brief(sets, unit) {
    const runs = [];
    sets.forEach(s => {
      const k = runs[runs.length - 1], wt = s.w || 0;
      if (k && k.w === wt && k.r === s.r) k.n++; else runs.push({ w: wt, r: s.r, n: 1 });
    });
    return runs.map(k => `${k.w ? fmtW(k.w) + ' ' + unit + ' · ' : ''}${k.r}×${k.n}`).join(', ');
  }

  // ---------- days ----------
  // Every day with something logged, newest first: its muscles and its entries.
  let dz = null;
  function days() {
    if (dz && dz.ver === S.ver) return dz.list;
    const by = {}, unit = P().unit;
    for (const w of index().list) {
      const t = startOfDay(w.start);
      (w.ex || []).forEach((e, i) => {
        const sets = (e.sets || []).filter(s => s.done && s.r > 0);
        if (!sets.length) return;
        const d = by[t] || (by[t] = { t, muscles: [], items: [], wids: [] });
        const a = entryArea(e);
        if (!d.muscles.includes(a)) d.muscles.push(a);
        if (!d.wids.includes(w.id)) d.wids.push(w.id);
        d.items.push({ wid: w.id, i, id: e.id, area: a, sets, unit: w.unit || unit });
      });
    }
    const list = Object.values(by).sort((a, b) => b.t - a.t);
    dz = { ver: S.ver, list, by };
    return list;
  }
  const day = t => { days(); return dz.by[startOfDay(t)] || null; };
  function removeDay(t) { const d = day(t); if (d) d.wids.slice().forEach(removeWorkout); }

  // ---------- the goal: a set number of muscles a day, one exercise or more each ----------
  const goal = () => P().goal || 3;
  // Days in a row that reached the goal. Today counts once it is reached and does not break the run before that.
  function streak() {
    const g = goal(), hit = t => { const d = day(t); return !!d && d.muscles.length >= g; };
    let t = today0(), n = 0;
    if (!hit(t)) t = addDays(t, -1);
    while (hit(t)) { n++; t = addDays(t, -1); }
    return n;
  }
  // The last n days, oldest first, with how many muscles each one had
  function lastDays(n) {
    const out = [];
    for (let i = n - 1; i >= 0; i--) { const t = addDays(today0(), -i), d = day(t); out.push({ t, n: d ? d.muscles.length : 0 }); }
    return out;
  }
  // Days each muscle was logged on, in the last n days
  function muscleDays(n) {
    const from = addDays(today0(), -(n - 1)), out = {};
    days().forEach(d => { if (d.t >= from) d.muscles.forEach(m => { out[m] = (out[m] || 0) + 1; }); });
    return out;
  }

  // ---------- muscles ----------
  const TOP = 8; // how many muscles the priority list holds
  const prio = id => { const v = (P().va || {})[id]; return v == null ? AREA[id].va : v; };
  /* The board: every muscle with its priority, when it was last logged and whether it is in today.
     top is the priority list, highest score first. rest is every other muscle, A to Z. */
  let bd = null;
  function board() {
    const d0 = today0();
    if (bd && bd.ver === S.ver && bd.day === d0) return bd;
    const last = {}, now = {}, td = day(d0);
    days().forEach(d => d.muscles.forEach(m => { if (!last[m]) last[m] = d.t; }));
    if (td) td.items.forEach(x => { now[x.area] = (now[x.area] || 0) + 1; });
    const rows = AREAS.map(a => ({ a, id: a.id, pr: prio(a.id), t: last[a.id] || 0, today: now[a.id] || 0 }));
    const top = rows.filter(x => x.pr > 0).sort((x, y) => y.pr - x.pr).slice(0, TOP);
    const rest = rows.filter(x => !top.includes(x)).sort((x, y) => x.a.name.localeCompare(y.a.name));
    bd = { ver: S.ver, day: d0, rows, by: Object.fromEntries(rows.map(x => [x.id, x])), top, rest, done: td ? td.muscles.length : 0 };
    return bd;
  }
  // Exercises for a muscle: the ones done most recently first, then the built-in order.
  function areaExercises(id) {
    const tOf = e => { const s = sessions(e.id); return s.length ? s[s.length - 1].t : 0; };
    return allExercises().filter(e => e.area === id).map(e => ({ e, t: tOf(e) }))
      .sort((a, b) => (b.t - a.t) || (a.e.order - b.e.order)).map(x => x.e);
  }
  // Every exercise that has been logged, most recent first, with its top weight per session
  // (or its best reps when no weight was used).
  function lifts() {
    const out = [], byEx = index().byEx;
    for (const id in byEx) {
      const arr = byEx[id], mode = arr.mode, v = s => mode === 'reps' ? s.reps : s.top, last = arr[arr.length - 1];
      out.push({ id, area: exercise(id).area, mode, n: arr.length, first: v(arr[0]), last: v(last), lastT: last.t, points: arr.map(s => ({ t: s.t, v: v(s) })) });
    }
    return out.sort((a, b) => b.lastT - a.lastT);
  }
  function exportData() {
    return JSON.stringify({
      app: 'Lift', exported: new Date().toISOString(), user: S.session.user.username,
      profile: P(), workouts: workouts().map(w => Object.assign({}, w, {
        ex: (w.ex || []).map(e => Object.assign({ name: exercise(e.id).name, area: AREA[entryArea(e)].name }, e))
      }))
    }, null, 2);
  }

  return {
    S, REGIONS, AREAS, AREA, areaId, DAY, MONTHS, MONTHS_LONG, DAYS, DAYS_LONG,
    boot, signIn, signUp, signOut, changePassword, status, invite, sync, pending,
    P, touchProfile, removeWorkout,
    exercise, allExercises, addCustom, entryArea,
    mediaOf, addMedia, mediaBlob, removeMedia,
    conv, fmtW, fmtInt, fmtDate, fmtAgo, startOfDay, addDays,
    workouts, sessions, today0, closeOpen,
    isoDay, parseDay, logEntry, setEntry, removeEntry, brief,
    days, day, removeDay, goal, streak, lastDays, muscleDays,
    prio, board, areaExercises, lifts, exportData
  };
})();
