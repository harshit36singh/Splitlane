// Hellfire Duel: up to 8 riders on a crumbling, winding road over lava. Last one riding wins the round.
// Every browser runs the same simulation. The host decides falls and rounds; guests are nudged towards the host's state.
import * as T from 'three';
import * as A from './art.js';
import * as K from './bikes.js';
const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, rnd = (a, b) => a + Math.random() * (b - a);
export const MAX = 8; const START = 40, WIN = 3, SHOVE_CD = 1.5;
const COL = [0xff4b3e, 0x3f9bff, 0xffc21a, 0x4fd08a, 0xf77fc0, 0xb18cff, 0xff8f3a, 0xf6f1e6], css = i => '#' + COL[i % MAX].toString(16).padStart(6, '0'), BOTS = ['Blaze', 'Ember', 'Cinder', 'Ash', 'Scorch', 'Soot', 'Magma'];

/* ---------- track (centreline is mirrored in art.js) ---------- */
export const halfWidth = d => 7.8 - 4.3 * ss(700, 2000, d) - 1.5 * ss(2300, 3200, d);
const hash = (s, i) => { const x = Math.sin(s * 12.9898 + i * 78.233) * 43758.5453; return x - Math.floor(x); };
const phases = seed => [hash(seed, 7001) * 6.283, hash(seed, 7002) * 6.283];
const centre = (ph, d) => ss(60, 220, d) * (13 * Math.sin(d * .02244 + ph[0]) + 4 * Math.sin(d * .03307 + ph[1]));
const slope = (ph, d) => centre(ph, d + .5) - centre(ph, d - .5), curve = (ph, d) => (centre(ph, d + 2) - 2 * centre(ph, d) + centre(ph, d - 2)) / 4;
const WK = [['sedan', 1.05, 2.4], ['taxi', .95, 2.2], ['pickup', 1.1, 2.4], ['muscle', 1, 2.4]], LAST_WRECK = 17, PADS = 14;
export function wreck(seed, i) { const d = 250 + i * 86 + hash(seed, i) * 30, h = halfWidth(d) - 1.6, k = WK[hash(seed, i + 900) * 4 | 0]; return { d, x: (hash(seed, i + 400) * 2 - 1) * h, kind: k[0], hw: k[1], hl: k[2] }; }
export function pad(seed, i) { const d = 210 + i * 172; return { d, x: (hash(seed, i + 1500) * 2 - 1) * (halfWidth(d) - 1.8) }; }

/* ---------- simulation ---------- */
export const rider = (x = 0, back = 0) => ({ s: START - back, x, v: 0, vx: 0, cd: 0, dash: 0, dir: 0, stun: 0, boost: 0, dead: 0, w: .49, l: 1.1, m: 1 });
const grid = n => Array.from({ length: n }, (_, i) => { const row = i / 4 | 0, inRow = Math.min(4, n - row * 4), k = i % 4; return rider((k - (inRow - 1) / 2) * 3.2, row * 4.5); });
export function simulate(r, inp, seed, dt, ev) { // inp[i] = { x: -1..1, g: -1..1, k: shove }
  const ph = phases(seed), live = r.filter(a => !a.dead), mean = live.reduce((n, a) => n + a.s, 0) / (live.length || 1);
  r.forEach((a, i) => {
    if (a.dead) return; const n = inp[i], d = a.s - START; for (const k of ['cd', 'dash', 'stun', 'boost']) a[k] = Math.max(0, a[k] - dt);
    if (n.k && a.cd <= 0 && a.stun <= 0) { let q = null; for (const b of live) if (b !== a && Math.abs(b.s - a.s) < 5 && (!q || Math.abs(b.x - a.x) < Math.abs(q.x - a.x))) q = b; a.cd = SHOVE_CD; a.dash = .22; a.dir = Math.abs(n.x) > .25 || !q ? Math.sign(n.x) || 1 : Math.sign(q.x - a.x) || 1; ev('dash', i); }
    const want = a.dash > 0 ? a.dir * (a.m > 1 ? 14.5 : 17) : n.x * (a.m > 1 ? 8.4 : 8.6), rate = a.dash > 0 ? 22 : a.stun > 0 ? 1.7 : 8; a.vx += (want - a.vx) * (1 - Math.exp(-dt * rate));
    a.x += (a.vx - curve(ph, d) * a.v * a.v * .2) * dt; // bends throw you to the outside
    const tv = 46 + n.g * 6 + (a.boost > 0 ? 10 : 0) + clamp((mean - a.s) * .9, -9, 9); a.v += clamp(tv - a.v, -34 * dt, 34 * dt); a.s += a.v * dt;
    const j = Math.round((d - 210) / 172); if (j >= 0 && j < PADS && a.boost <= 0) { const p = pad(seed, j); if (Math.abs(p.d - d) < 2.4 && Math.abs(p.x - a.x) < 1.5) { a.boost = .9; a.cd = 0; ev('pad', i); } }
  });
  for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) {
    const a = r[i], b = r[j]; if (a.dead || b.dead) continue; const dx = b.x - a.x, ds = b.s - a.s; const W = a.w + b.w; if (Math.abs(dx) >= W || Math.abs(ds) >= a.l + b.l) continue;
    const sg = Math.sign(dx) || 1, pen = W - Math.abs(dx), M = a.m + b.m, fa = 2 * b.m / M, fb = 2 * a.m / M; a.x -= sg * pen * fa / 2; b.x += sg * pen * fb / 2; const rel = (a.vx - b.vx) * sg; if (rel <= .4) continue;
    const pa = a.vx, pb = b.vx, da = a.dash > 0, db = b.dash > 0;
    if (da && !db) { b.vx = pa * 1.02 * fb; a.vx = pb * .3; b.stun = .62 * fb; a.dash = 0; } else if (db && !da) { a.vx = pb * 1.02 * fa; b.vx = pa * .3; a.stun = .62 * fa; b.dash = 0; } else { a.vx = pb * 1.15 * fa; b.vx = pa * 1.15 * fb; a.stun = b.stun = da ? .4 : .16; a.dash = b.dash = 0; }
    if (rel > 3) ev('hit', rel, i, j);
  }
}
export function deaths(r, seed) { // 1 = off the edge, 2 = hit a wreck
  return r.map(a => { if (a.dead) return 0; const d = a.s - START; if (Math.abs(a.x) > halfWidth(d) + .12) return 1; const c = Math.floor((d - 250) / 86); for (let i = Math.max(0, c - 1); i <= Math.min(LAST_WRECK, c + 1); i++) { const w = wreck(seed, i); if (Math.abs(w.d - d) < w.hl + a.l - .35 && Math.abs(w.x - a.x) < w.hw + (a.m > 1 ? .6 : .3)) return 2; } return 0; });
}

/* ---------- mode ---------- */
export function createDuel(api) {
  const { scene, puff, nz, tone, U } = api;
  let on = false, kind = '', phase = 'idle', t = 0, round = 0, seed = 1, winner = -1, shake = 0, first = true, clock = 0;
  let room = [], pl = [], me = 0, r = [], inp = [], foc = 0; // room = everyone here, pl = who is in this round (same objects on the host)
  let peer = null, conns = new Map(), up = null, code = '', lastMsg = 0, lastSend = 0, seq = 0, rseq = 0, myShove = 0, full = false;
  const now = () => performance.now() / 1000, down = {}, touch = { id: null, x0: 0, bx: 0, dx: 0 }, num = (v, d = 0) => Number.isFinite(v) ? v : d;
  const clean = s => String(s ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 10), bikeNo = v => clamp(num(v) | 0, 0, K.RIDES.length - 1);
  const host = () => !up, mine = i => kind === 'local' || i === me;

  /* bikes, wrecks, boards, pads */
  const mesh = g => { const m = new T.Mesh(g || new T.BufferGeometry(), A.objMat()); m.frustumCulled = false; m.visible = false; scene.add(m); return m; };
  const rigs = Array.from({ length: MAX }, () => { const g = new T.Group(), l = new T.Group(), b = new T.Mesh(new T.BufferGeometry(), A.objMat()), m = new T.Mesh(new T.BufferGeometry(), A.objMat()); b.frustumCulled = m.frustumCulled = false; l.add(b, m); l.scale.setScalar(1.16); g.add(l); g.visible = false; scene.add(g); const e = document.createElement('div'); e.className = 'tg'; $('tags').append(e); return { g, l, b, m, e, lean: 0, roll: 0, f: null }; });
  const wm = Array.from({ length: 5 }, () => { const m = mesh(); m.material.uniforms.uTint.value.set(.34, .27, .3); return m; }), bg = A.boardGeo(), bm = Array.from({ length: 12 }, () => mesh(bg)), pg = A.padGeo(), pm = [mesh(pg), mesh(pg), mesh(pg)];
  const gc = {}; const geos = p => gc[p.id + ':' + p.b] ??= (c => { const o = K.RIDES[p.b], s = { ...o, a: c, suit2: c, helm: c, b: o.b === c ? 0x2a2833 : o.b }; return K.rideGeo(s); })(COL[p.id]);

  /* ---------- interface ---------- */
  const li = (p, right, tag = 'li') => { const e = document.createElement(tag), i = document.createElement('i'), n = document.createElement('span'); i.style.background = css(p.id); n.textContent = p.name; e.append(i, n); if (right !== undefined) { const b = document.createElement('b'); b.textContent = right; e.append(b); } return e; };
  const say = (a, b = '') => { $('dmsg').hidden = !a; $('dbig').textContent = a; $('dsub').textContent = b; }, status = s => $('dstat').textContent = s;
  let hudKey = ''; const hud = () => { const k = JSON.stringify([me, pl.map((p, i) => [p.id, p.name, p.score, r[i]?.dead ? 1 : 0])]); if (k === hudKey) return; hudKey = k; $('dsc').replaceChildren(...pl.map((p, i) => { const e = li(p, p.score, 'div'); if (r[i]?.dead) e.className = 'x'; return e; })); };
  let lobKey = ''; const lobby = () => { const k = JSON.stringify([room.map(p => [p.id, p.name]), code, host()]); if (k === lobKey) return; lobKey = k; $('dlist').replaceChildren(...room.map(p => li(p))); $('dstart').hidden = $('dhc').hidden = !host(); $('dstart').disabled = room.length < 2; $('dadd').disabled = room.length >= MAX; $('drem').disabled = !room.some(p => p.bot); $('dcode').textContent = code; $('dlr').hidden = !code; };
  const inRoom = v => { $('dpre').hidden = v; $('droom').hidden = !v; if (v) { lobKey = ''; lobby(); } };
  const myName = () => clean($('dname').value) || 'Rider ' + (10 + Math.random() * 89 | 0);
  try { $('dname').value = localStorage.getItem('splitlane-name') || ''; } catch { } $('dname').onchange = () => { try { localStorage.setItem('splitlane-name', clean($('dname').value)); } catch { } };
  const slot = () => { for (let i = 0; i < MAX; i++) if (!room.some(p => p.id === i)) return i; return -1; };
  const join1 = (o) => { const id = slot(); if (id < 0) return null; const p = { id, name: 'Rider', b: 0, score: 0, bot: false, ...o }; const base = p.name; for (let n = 2; room.some(q => q.name === p.name); n++) p.name = base.slice(0, 8) + n; room.push(p); lobby(); return p; };
  const addBot = () => join1({ name: BOTS.find(n => !room.some(p => p.name === n)) || 'Bot', b: Math.random() * K.RIDES.length | 0, bot: true });

  /* ---------- rounds ---------- */
  function enter() { if (on) return; on = true; $('duelP').hidden = true; $('dhud').hidden = false; $('dhelp').textContent = kind === 'local' ? 'P1: A D steer, Space shove.  P2: ← → steer, Enter shove.' : api.coarse ? 'Slide to steer. Tap Shove to ram.' : '← → steer, Space shove, ↑ ↓ speed'; $('shove').hidden = kind === 'local' || !api.coarse; $('cd').hidden = kind === 'local'; api.enter(); }
  function setup(sd) { seed = sd; phase = 'count'; t = 0; winner = -1; first = true; r = grid(pl.length); r.forEach((a, i) => { if (K.isCar(pl[i].b)) Object.assign(a, { w: .94, l: 2.05, m: 1.55 }); }); inp = pl.map(() => ({ x: 0, g: 0, k: 0 })); foc = Math.max(0, me); api.reset(true); const ph = phases(seed); U.uTr.value.set(ph[0], ph[1], 0, 0); rigs.forEach((q, i) => { const p = pl[i]; q.g.visible = !!p; q.f = null; q.lean = 0; if (!p) return; [q.b.geometry, q.m.geometry] = geos(p); q.car = K.isCar(p.b); q.l.scale.setScalar(q.car ? 1.02 : 1.16); for (const o of [q.b, q.m]) { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); } q.e.textContent = p.name; q.e.style.background = css(p.id); }); $('dend').hidden = true; hudKey = ''; hud(); }
  function newRound() { pl = room.slice(); round++; me = kind === 'local' ? 0 : pl.findIndex(p => p.me); setup(1 + Math.random() * 1e4 | 0); }
  function match() { if (room.length < 2) return; room.forEach(p => p.score = 0); enter(); newRound(); }
  const zOf = s => api.P.s - s;
  function fall(i, how) { const a = r[i], q = rigs[i]; if (a.dead) return; a.dead = how; hud(); if (how === 3) { q.g.visible = false; return; } q.f = { t: 0, how, vy: how === 1 ? 2.6 : 5.5, vx: a.vx, v: how === 1 ? a.v : a.v * .25, y: 0, ax: 0, az: 0, x: a.x, s: a.s, done: false, sg: Math.sign(a.x) || 1 }; shake = Math.max(shake, mine(i) ? 1 : .4); nz(.6, 1400, 120, .7, 'lowpass'); if (mine(i)) tone([330, 247, 185, 123], .3, .1, 'sawtooth'); if (how === 2) for (let k = 0; k < 16; k++) puff(a.x + rnd(-1, 1), rnd(.3, 1.5), zOf(a.s) + rnd(-2, 1), rnd(.2, .5), { life: rnd(.8, 1.6), fire: k < 7 ? 1 : 0, vz: -20 }); if (phase === 'go' && r.filter(x => !x.dead).length > 1) { if (kind !== 'local' && i === me) say('You are out', how === 2 ? 'Straight into a wreck.' : 'Into the fire.'); else api.pop(pl[i].name + ' is out', innerWidth / 2, innerHeight * .3); } }
  function ev(n, v, i, j) { if (n === 'dash') { nz(.22, 500, 2400, .4); for (let k = 0; k < 4; k++) puff(r[v].x - r[v].dir * .4, .4, zOf(r[v].s) + .6, .16, { life: .5, fire: 1, vz: -30 }); return; } if (n === 'pad') { if (mine(v)) { tone([523, 784, 1046], .12, .1); shake = Math.max(shake, .15); } for (let k = 0; k < 5; k++) puff(r[v].x + rnd(-.2, .2), .4, zOf(r[v].s) + 1.2, .15, { life: .45, fire: 1, vz: -26 }); return; } const x = (r[i].x + r[j].x) / 2, z = zOf((r[i].s + r[j].s) / 2), m = mine(i) || mine(j); shake = Math.max(shake, clamp(v / 16, .2, .8) * (m ? 1 : .25)); nz(.25, 2600, 300, m ? .8 : .3); if (m) tone([110], .15, .25, 'square'); for (let k = 0; k < 6; k++) puff(x, .7, z, rnd(.08, .2), { life: .4, fire: k % 2, vz: -36, vx: rnd(-3, 3) }); if (v > 9 && m) { const [a, b] = scr(x, 2.4, z); api.pop(['BAM', 'WHAM', 'OOF', 'SMACK'][Math.random() * 4 | 0], a, b); } }
  const wins = () => { hud(); const p = pl[winner]; say(!p ? 'Nobody survived' : winner === me && kind !== 'local' ? 'You win the round' : p.name + ' wins the round', ''); };
  function finish() { const p = pl[winner]; if (!p) return; say(''); $('dend').hidden = false; $('det').textContent = winner === me && kind !== 'local' ? 'You win!' : p.name + ' wins!'; $('des').replaceChildren(...pl.slice().sort((a, b) => b.score - a.score).map(q => li(q, q.score))); $('dre').hidden = !host(); $('dwait').textContent = host() ? '' : 'Waiting for the host to start a rematch.'; tone(mine(winner) ? [523, 659, 784, 1046] : [392, 330, 262], .3, .12); }
  function gone(msg) { closeNet(); phase = 'idle'; if (!on) { inRoom(false); return status(msg); } say(''); $('dend').hidden = false; $('det').textContent = msg; $('des').replaceChildren(); $('dre').hidden = true; $('dwait').textContent = ''; }
  function leave() { on = false; phase = 'idle'; closeNet(); room = []; pl = []; r = []; rigs.forEach(q => { q.g.visible = false; q.e.style.visibility = 'hidden'; }); for (const m of [...wm, ...bm, ...pm]) m.visible = false; U.uHead.value = 0; $('dhud').hidden = $('dend').hidden = true; say(''); inRoom(false); status(''); api.exit(); }

  /* ---------- input ---------- */
  const ax = (l, q) => (down[q] ? 1 : 0) - (down[l] ? 1 : 0), shoveQ = [0, 0];
  addEventListener('keydown', e => { if (!on || e.target.closest?.('input')) return; down[e.code] = 1; if (e.repeat) return; if (e.code === 'Space') { shoveQ[0] = 1; if (!e.target.closest?.('button')) e.preventDefault(); } if (e.code === 'Enter' || e.code === 'ShiftRight') shoveQ[kind === 'local' ? 1 : 0] = 1; });
  addEventListener('keyup', e => down[e.code] = 0); addEventListener('blur', () => { for (const k in down) down[k] = 0; touch.id = null; });
  api.canvas.addEventListener('pointerdown', e => { if (!on || kind === 'local' || touch.id !== null || !r[me]) return; touch.id = e.pointerId; touch.x0 = e.clientX; touch.bx = r[me].x; touch.dx = 0; }); api.canvas.addEventListener('pointermove', e => { if (e.pointerId === touch.id) touch.dx = e.clientX - touch.x0; }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (e.pointerId === touch.id) touch.id = null; });
  $('shove').addEventListener('pointerdown', e => { e.preventDefault(); shoveQ[0] = 1; });
  function readMine() { if (touch.id !== null && r[me]) { const tx = touch.bx + touch.dx / Math.min(innerWidth, 620) * 13; return { x: clamp((tx - r[me].x) * 1.1, -1, 1), g: 0 }; } return { x: clamp(ax('ArrowLeft', 'ArrowRight') + ax('KeyA', 'KeyD'), -1, 1), g: clamp(ax('ArrowDown', 'ArrowUp') + ax('KeyS', 'KeyW'), -1, 1) }; }
  function bot(i, dt) {
    const a = r[i], d = a.s - START, h = halfWidth(d + 25); let b = null; for (const o of r) if (o !== a && !o.dead && Math.abs(o.s - a.s) < 9 && (!b || Math.abs(o.x - a.x) < Math.abs(b.x - a.x))) b = o;
    let goal = b ? b.x + (Math.abs(b.x) > .8 ? -Math.sign(b.x) : Math.sign(a.x - b.x) || 1) * 1.5 : 0; const edge = Math.max(.3, h - 1.5); goal = clamp(goal, -edge, edge);
    for (let k = Math.max(0, Math.floor((d - 260) / 86)); k <= Math.min(LAST_WRECK, Math.floor((d - 200) / 86) + 1); k++) { const w = wreck(seed, k), g = w.d - d; if (g > -4 && g < 50 && Math.abs(goal - w.x) < w.hw + .8 + a.w) goal = w.x + (w.x > 0 ? -1 : 1) * (w.hw + 1.2 + a.w); }
    const push = curve(phases(seed), d + 4) * a.v * a.v * .2 / 8.6, out = b ? Math.sign(b.x - a.x) : 0, near = b && Math.abs(b.x - a.x) < 2.1 + a.w + b.w && Math.abs(b.s - a.s) < .6 + a.l, safe = b && Math.abs(a.x + out * 2.6) < h - .8 && out * b.x > -1.2, k = near && safe && t > 1.5 && Math.random() < dt * 1.1 ? 1 : 0;
    return { x: k ? out : clamp((goal - a.x) * .5 + push * .9, -.95, .95), g: 0, k };
  }

  /* ---------- network: host in the middle, everyone else connects to it ---------- */
  const lib = () => window.Peer ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = './vendor/peerjs.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
  const ID = c => 'splitlane-duel-' + c, CH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  function closeNet() { const p = peer; peer = up = null; conns.clear(); code = ''; try { p?.destroy(); } catch { } }
  const explain = e => ({ 'peer-unavailable': 'No room with that code. Check it, and make sure the host still has the game open.', network: 'Could not reach the matchmaking server. Check your connection and try again.', 'browser-incompatible': 'This browser cannot play online. Try Chrome, Edge, Firefox or Safari.' }[e?.type] || 'Could not connect. Try again, or make a new room.');
  const NOLIB = 'Could not load the online part. Reload and try again.';
  async function open() { closeNet(); kind = 'net'; status('Making a room...'); try { await lib(); } catch { return status(NOLIB); } const c = Array.from(crypto.getRandomValues(new Uint8Array(5)), v => CH[v % CH.length]).join(''), p = peer = new Peer(ID(c), window.__peerOpts);
    p.on('open', () => { if (peer !== p || code) return; code = c; const u = new URL(location.href); u.search = '?duel=' + c; u.hash = ''; $('dlink').value = u.href; room = []; join1({ name: myName(), b: api.bike(), me: true }); phase = 'lobby'; inRoom(true); status('Share the link. Press Start when everyone is in.'); });
    p.on('connection', k => { k.on('data', m => { if (peer === p && m && typeof m === 'object') fromGuest(k, m); }); const bye = () => { if (peer === p) drop(k); }; k.on('close', bye); k.on('error', bye); });
    p.on('error', e => { if (peer === p && !on && !code) status(explain(e)); }); p.on('disconnected', () => { if (peer === p) try { p.reconnect(); } catch { } }); }
  function fromGuest(k, m) { let g = conns.get(k); if (!g) { if (m.h === undefined) return; const p = join1({ name: clean(m.h) || 'Rider', b: bikeNo(m.b) }); if (!p) { try { k.send({ full: 1 }); } catch { } return; } g = { p, seq: 0, k: num(m.k), last: now() }; conns.set(k, g); tone([440, 660], .15, .1); } g.last = now(); const n = num(m.n); if (n && n <= g.seq) return; g.seq = n; const i = pl.indexOf(g.p); if (i < 0 || !inp[i]) { g.k = num(m.k); return; } inp[i].x = clamp(num(m.x), -1, 1); inp[i].g = clamp(num(m.g), -1, 1); if (num(m.k) > g.k) { g.k = m.k; inp[i].k = 1; } }
  function drop(k) { const g = conns.get(k); if (!g) return; conns.delete(k); try { k.close(); } catch { } room = room.filter(p => p !== g.p); lobby(); const i = pl.indexOf(g.p); if (on && i >= 0 && r[i]) { api.pop(g.p.name + ' left', innerWidth / 2, innerHeight * .3); if (phase === 'go' || phase === 'count') fall(i, 3); } }
  async function join(c) { c = String(c).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5); if (c.length < 5) return status('Type the 5-letter room code.'); closeNet(); kind = 'net'; full = false; status('Joining ' + c + '...'); try { await lib(); } catch { return status(NOLIB); } const p = peer = new Peer(window.__peerOpts), nm = myName();
    p.on('open', () => { if (peer !== p || up) return; const k = up = p.connect(ID(c), { reliable: false, serialization: 'json' }); seq = rseq = 0; lastMsg = 0; round = 0; k.on('open', () => { status('Connected.'); const hi = setInterval(() => { if (up !== k || lastMsg || full) return clearInterval(hi); k.send({ h: nm, b: api.bike(), k: myShove }); }, 250); }); k.on('data', m => { if (up === k && m && typeof m === 'object') fromHost(m, c); }); const bye = () => { if (up === k) gone('The host left'); }; k.on('close', bye); k.on('error', bye); });
    p.on('error', e => { if (peer === p && !lastMsg) { closeNet(); status(explain(e)); } }); setTimeout(() => { if (peer === p && !lastMsg) status('Still trying. Some mobile or college networks block direct connections. Try another network if this does not connect.'); }, 12000); }
  function fromHost(m, c) {
    if (m.full) { full = true; closeNet(); return status('That room is full (8 riders).'); } const n = num(m.n); if (n <= rseq || !Array.isArray(m.R)) return; rseq = n; lastMsg = now();
    const R = m.R.slice(0, MAX).map(v => ({ id: clamp(num(v[0]) | 0, 0, MAX - 1), name: clean(v[1]) || 'Rider', b: bikeNo(v[2]), score: num(v[3]) })), y = num(m.y, -1), ph = String(m.p);
    if (ph === 'lobby') { room = R; if (code !== c || $('droom').hidden) { code = c; const u = new URL(location.href); u.search = '?duel=' + c; $('dlink').value = u.href; phase = 'lobby'; inRoom(true); status('You are in. Waiting for the host to start.'); } lobby(); return; }
    if (!Array.isArray(m.a) || m.a.length !== R.length) return; enter(); if (num(m.o) !== round) { round = num(m.o); pl = R; me = y; setup(num(m.d, 1)); if (me < 0) { foc = 0; } } R.forEach((p, i) => { if (pl[i]) pl[i].score = p.score; });
    if (r.length !== m.a.length) return; const lat = .05; m.a.forEach((v, i) => { const a = r[i], s = num(v[0]) + num(v[2]) * lat, x = num(v[1]) + num(v[3]) * lat; if (num(v[5])) { if (!a.dead) { a.x = num(v[1]); fall(i, num(v[5])); } return; } if (a.dead) return; const es = s - a.s, ex = x - a.x, hard = Math.abs(ex) > 2.5 || Math.abs(es) > 6; a.s += es * (hard ? 1 : .15); a.x += ex * (hard ? 1 : i === me ? .1 : .3); a.vx = lerp(a.vx, num(v[3]), i === me ? .18 : .5); a.v = lerp(a.v, num(v[2]), .3); a.stun = Math.max(a.stun, num(v[4])); if (i !== me && inp[i]) { inp[i].x = clamp(num(v[6]), -1, 1); inp[i].g = clamp(num(v[7]), -1, 1); if (num(v[8])) inp[i].k = 1; } });
    t = num(m.t); if (ph !== phase) { phase = ph; winner = num(m.w, -1); if (ph === 'end') wins(); if (ph === 'done') finish(); } hud(); }
  const f2 = v => Math.round(v * 100) / 100;
  function send() { if (kind !== 'net') return; lastSend = now(); if (up) { if (!up.open || !lastMsg) return; const i = inp[me]; try { up.send({ n: ++seq, x: f2(i?.x || 0), g: i?.g || 0, k: myShove }); } catch { } return; }
    if (!conns.size) return; const lob = !on, L = lob ? room : pl, m = { n: ++seq, p: lob ? 'lobby' : phase, R: L.map(p => [p.id, p.name, p.b, p.score]) }; if (!lob) Object.assign(m, { t: f2(t), d: seed, o: round, w: winner, a: r.map((a, i) => [f2(a.s), f2(a.x), f2(a.v), f2(a.vx), f2(a.stun), a.dead, f2(inp[i].x), inp[i].g, a.dash > .1 ? 1 : 0]) }); for (const [k, g] of conns) if (k.open) try { k.send({ ...m, y: L.indexOf(g.p) }); } catch { } }
  setInterval(() => { if (kind !== 'net' || !peer) return; const n = now(); if (n - lastSend > .2) send(); if (up) { if (lastMsg && n - lastMsg > 8) gone('Connection lost'); } else for (const [k, g] of conns) if (n - g.last > 8) drop(k); }, 250);

  /* ---------- frame ---------- */
  function step(dt) {
    clock += dt; t += dt; const m = readMine(), ph = phases(seed);
    if (kind === 'local') { Object.assign(inp[0], { x: ax('KeyA', 'KeyD'), g: ax('KeyS', 'KeyW'), k: shoveQ[0] }); Object.assign(inp[1], { x: ax('ArrowLeft', 'ArrowRight'), g: ax('ArrowDown', 'ArrowUp'), k: shoveQ[1] }); } else if (inp[me]) Object.assign(inp[me], m, { k: shoveQ[0] });
    if (host()) pl.forEach((p, i) => { if (p.bot && !r[i].dead) Object.assign(inp[i], bot(i, dt)); }); if (shoveQ[0] && phase === 'go') myShove++; shoveQ[0] = shoveQ[1] = 0;
    if (phase === 'count') { const n = 3 - Math.floor(t); say(n > 0 ? String(n) : 'Go!', me < 0 && kind !== 'local' ? 'You join next round.' : n === 3 ? `Last one riding wins. First to ${WIN}.` : ''); if (first || Math.floor(t) !== Math.floor(t - dt)) { first = false; tone([n > 0 ? 392 : 784], .2, .12); } r.forEach(a => { a.v = Math.min(3, t) * 5; a.s += a.v * dt; }); if (t >= 3 && host()) { phase = 'go'; t = 0; } }
    if (phase === 'go') {
      if ($('dbig').textContent === 'Go!' ? t > .7 : /^\d$/.test($('dbig').textContent)) say(t > .7 ? '' : 'Go!'); simulate(r, inp, seed, dt, ev);
      if (host()) { const k = deaths(r, seed), before = r.map(a => !a.dead); k.forEach((v, i) => { if (v) fall(i, v); }); const live = r.map((a, i) => i).filter(i => !r[i].dead); if (live.length < 2) { winner = live.length ? live[0] : before.reduce((w, b, i) => b && (w < 0 || r[i].s > r[w].s) ? i : w, -1); if (pl[winner]) pl[winner].score++; phase = 'end'; t = 0; wins(); } }
    }
    if (phase === 'end' || phase === 'done') { const w = r[winner]; if (w && !w.dead) { const d = w.s - START, h = halfWidth(d + 10) - 1.2; let goal = clamp(w.x, -h, h); for (let i = 0; i <= LAST_WRECK; i++) { const q = wreck(seed, i), g = q.d - d; if (g > -3 && g < 45 && Math.abs(q.x - goal) < q.hw + 1) goal = q.x + (q.x > 0 ? -1 : 1) * (q.hw + 1.4); } w.vx = clamp((goal - w.x) * 3, -7, 7); w.x += w.vx * dt; w.v = Math.max(phase === 'done' ? 12 : 22, w.v - 9 * dt); w.s += w.v * dt; }
      if (phase === 'end' && t > 2.6 && host()) { if (room.length < 2) return gone('Everyone left'); if (pl[winner]?.score >= WIN) { phase = 'done'; finish(); } else newRound(); } }
    for (const i of inp) i.k = 0; if (now() - lastSend > .033) send();
    // who the camera follows
    const mf = rigs[me]?.f, own = kind !== 'local' && r[me], showFall = own && r[me].dead && mf && mf.t < 1.5; if (!(own && !r[me].dead) && !showFall && (!r[foc] || r[foc].dead)) { let b = -1; r.forEach((a, i) => { if (!a.dead && (b < 0 || a.s > r[b].s)) b = i; }); if (b >= 0) foc = b; } if (own && !r[me].dead) foc = me;
    const live = r.filter(a => !a.dead), f = kind === 'local' && live.length ? live.reduce((n, a) => n + a.s, 0) / live.length : showFall ? mf.s : r[foc] ? (r[foc].dead && rigs[foc].f ? rigs[foc].f.s : r[foc].s) : api.P.s, P = api.P, old = P.s; P.s = lerp(P.s, f, Math.abs(f - P.s) > 40 ? 1 : 1 - Math.exp(-dt * (Math.abs(f - P.s) > 3 ? 7 : 30))); P.v = clamp((P.s - old) / Math.max(dt, .001), 0, 90);
    const D = P.s - START, sl = slope(ph, D); U.uD.value = D; U.uTr.value.set(ph[0], ph[1], centre(ph, D), sl); U.uHead.value = Math.atan(sl); draw(dt, D, ph); if (kind !== 'local') $('cd').style.setProperty('--p', r[me] ? (1 - r[me].cd / SHOVE_CD) * 100 : 0);
  }
  function draw(dt, D, ph) {
    r.forEach((a, i) => { const q = rigs[i], f = q.f, k = curve(ph, a.s - START); q.roll -= a.v * dt / .38; q.b.material.uniforms.uRoll.value = q.roll;
      if (!f) { q.lean = lerp(q.lean, q.car ? clamp(a.vx * .008 + k * a.v * a.v * .003, -.1, .1) : clamp(-a.vx * .045 - k * a.v * a.v * .017, -.8, .8), 1 - Math.exp(-dt * 11)); q.g.position.set(a.x, .02, zOf(a.s)); q.g.rotation.y = -Math.atan(slope(ph, a.s - START) - U.uTr.value.w); q.l.rotation.set(0, q.car ? -a.vx * .03 - k * a.v * a.v * .009 : -a.vx * .012, q.lean); q.m.rotation.z = q.lean * .2; if (a.stun > .1) q.l.rotation.y += Math.sin(clock * 34) * .12; if ((Math.abs(a.vx) > 7 || a.dash > 0 || Math.abs(k) > .009) && Math.random() < dt * 30) puff(a.x + (q.car ? (Math.random() < .5 ? -.76 : .76) : 0), .13, zOf(a.s) + (q.car ? 1.6 : 1.15), q.car ? .17 : .13, { life: rnd(.3, .55), vz: -a.v * .86, vy: rnd(.1, .6), grow: 2.1, dust: pl[i] ? [4, 3, 5, 3, 2, 2, 5, 0][pl[i].id] : 0 }); if (a.boost > 0 && Math.random() < dt * 40) puff(a.x + .2, q.car ? .35 : .6, zOf(a.s) + (q.car ? 2.3 : 1.2), .1, { life: .3, fire: 1, vz: -a.v * .7, grow: .8 }); return; }
      f.t += dt; f.vy -= 15 * dt; f.y += f.vy * dt; f.x += f.vx * dt; f.v *= Math.exp(-dt * .6); f.s += f.v * dt; f.az -= f.sg * dt * 4.6; f.ax -= dt * 2; if (f.how === 2 && f.y < 0) { f.y = 0; f.vy *= -.3; f.v *= .8; } q.g.position.set(f.x, f.y, zOf(f.s)); q.l.rotation.set(0, 0, 0); q.b.rotation.set(f.ax, 0, f.az); q.m.position.set(f.sg * f.t * 1.6, f.t * 1.2, 0); q.m.rotation.set(-f.ax * 1.6, f.az * .4, f.az * 1.3);
      if (f.how === 1 && f.y < -9 && !f.done) { f.done = true; q.g.visible = false; nz(1.1, 900, 80, .8, 'lowpass'); if (mine(i)) shake = Math.max(shake, .6); for (let n = 0; n < 18; n++) puff(f.x + rnd(-1.5, 1.5), -9 + rnd(0, 2), zOf(f.s) + rnd(-1.5, 1.5), rnd(.5, 1.2), { life: rnd(.8, 1.9), vy: rnd(3, 13), vx: rnd(-4, 4), vz: -api.P.v * .6, fire: n % 4 ? 1 : 0, grow: 1.4 }); } });
    const i0 = Math.max(0, Math.floor((D - 300) / 86)); wm.forEach((_, k) => { const i = i0 + k, w = i <= LAST_WRECK ? wreck(seed, i) : null, m = wm[i % 5]; m.visible = !!w; if (!w) return; const z = D - w.d; m.geometry = api.models[w.kind]; m.position.set(w.x, .02, z); m.rotation.set(0, (hash(seed, i + 77) - .5) * .7 + (hash(seed, i + 55) > .5 ? Math.PI : 0), 0); if (z > -120 && z < 8 && Math.random() < dt * 10) puff(w.x + rnd(-.5, .5), 1.1, z + rnd(-1, 1), rnd(.22, .5), { life: rnd(.5, 1.1), vy: rnd(1.5, 4), vz: -api.P.v, fire: Math.random() < .7 ? 1 : 0, grow: 1.1 }); });
    const p0 = Math.max(0, Math.floor((D - 230) / 172)); pm.forEach((_, k) => { const i = p0 + k, m = pm[i % 3]; m.visible = i < PADS; if (i < PADS) { const p = pad(seed, i); m.position.set(p.x, .03, D - p.d); } });
    let n = 0; for (let d = Math.ceil((D - 12) / 22) * 22; d < D + 250 && n < bm.length; d += 22) { const k = curve(ph, d); if (Math.abs(k) < .0045) continue; const m = bm[n++], s = -Math.sign(k); m.visible = true; m.position.set(s * (halfWidth(d) + 1.9), -.3, D - d); m.scale.x = Math.sign(k); m.rotation.y = -s * .3; } for (; n < bm.length; n++) bm[n].visible = false;
  }
  const v = new T.Vector3(); let cam0 = null, vw = [1, 1]; const TX = z => { const d = U.uD.value - z, tr = U.uTr.value; return centre([tr.x, tr.y], d) - tr.z - tr.w * (d - U.uD.value); }, scr = (x, y, z) => { v.set(x + TX(z), y, z).project(cam0); return [clamp((v.x * .5 + .5) * vw[0], 60, vw[0] - 60), clamp((-v.y * .5 + .5) * vw[1], 60, vw[1] - 100)]; };
  const tP = new T.Vector3(), tL = new T.Vector3(), cP = new T.Vector3(), cL = new T.Vector3(); let snap = -1, tilt = 0;
  function camera(dt, cam, W, H, calm) { cam0 = cam; vw = [W, H]; const port = H > W, live = r.filter(a => !a.dead), two = kind === 'local' && live.length > 1, fx = two ? (r[0].x + r[1].x) / 2 : rigs[foc]?.f ? rigs[foc].f.x * .6 : rigs[me]?.f && rigs[me].f.t < 1.5 ? rigs[me].f.x * .6 : r[foc]?.x || 0, sp = two ? Math.abs(r[0].x - r[1].x) : 0; tP.set(fx * .62, 5.6 + sp * .12, 8.4 + sp * .3 + (port ? 3 : 0)); tL.set(fx * .7 + TX(-20) * .45, .5, -8); const k = snap !== round || cP.y === 0 ? 1 : 1 - Math.exp(-dt * 7); snap = round; cP.lerp(tP, k); cL.lerp(tL, k); shake *= Math.exp(-dt * 5); const s = calm ? 0 : shake * .4; tilt = lerp(tilt, calm ? 0 : clamp(curve(phases(seed), U.uD.value + 10) * 9, -.1, .1), 1 - Math.exp(-dt * 3)); cam.position.set(cP.x + rnd(-s, s), cP.y + rnd(-s, s), cP.z); cam.up.set(tilt, 1, 0).normalize(); cam.lookAt(cL); cam.fov = port ? 72 : 62; cam.clearViewOffset(); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    rigs.forEach((q, i) => { const g = q.g.position; v.set(g.x + TX(g.z), g.y + (q.car ? 1.9 : 2.5), g.z).project(cam); const vis = q.g.visible && !q.f && phase !== 'end' && phase !== 'done' && Math.abs(v.x) < 1.1 && v.z < 1 && i < r.length; q.e.style.visibility = vis ? 'visible' : 'hidden'; if (vis) q.e.style.transform = `translate(${(v.x * .5 + .5) * W}px,${(-v.y * .5 + .5) * H}px) translate(-50%,-100%)`; }); }

  /* ---------- panel ---------- */
  $('dhost').onclick = open; $('djoin').onclick = () => join($('din').value); $('din').onkeydown = e => { if (e.key === 'Enter') join($('din').value); }; $('dadd').onclick = addBot; $('drem').onclick = () => { const i = room.map(p => p.bot).lastIndexOf(true); if (i >= 0) room.splice(i, 1); lobby(); }; $('dstart').onclick = match; $('dre').onclick = () => { if (host()) { if (room.length < 2) return gone('Everyone left'); match(); } }; $('dq').onclick = $('dquit').onclick = leave;
  $('dlocal').onclick = () => { closeNet(); kind = 'local'; room = []; join1({ name: 'P1', b: api.bike(), me: true }); join1({ name: 'P2', b: K.isCar(api.bike()) ? K.BIKES.length + 1 : 2 }); match(); };
  $('dbot').onclick = () => { closeNet(); kind = 'bot'; room = []; join1({ name: clean($('dname').value) || 'You', b: api.bike(), me: true }); for (let i = 0; i < 3; i++) addBot(); match(); };
  $('dback').onclick = () => { const was = !$('droom').hidden; closeNet(); room = []; phase = 'idle'; inRoom(false); status(''); if (!was) $('duelP').hidden = true; };
  $('dcopy').onclick = async () => { try { await navigator.clipboard.writeText($('dlink').value); $('dcopy').textContent = 'Copied'; } catch { $('dlink').select(); $('dcopy').textContent = 'Press Ctrl+C'; } setTimeout(() => $('dcopy').textContent = 'Copy link', 1600); };
  return { step, camera, open(c) { $('duelP').hidden = false; if (c) { $('din').value = c; join(c); } }, _: () => ({ r, phase, pl, room, round, seed, winner, me, kind, inp, down, shoveQ, t, foc }) };
}
