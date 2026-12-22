import * as T from 'three';
import * as A from './art.js';
import { createDuel } from './duel.js';
const { U, M } = A, $ = id => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0], ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const coarse = matchMedia('(pointer:coarse)').matches, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ---------- saved progress ---------- */
const KEY = 'splitlane-1'; let save = { bank: 0, best: 0, own: [0], bike: 0, two: false, mute: false };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { } };

/* ---------- renderer ---------- */
const canvas = $('c'); let R;
try { R = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch (e) { $('load').innerHTML = '<p>This game needs WebGL 2. Turn on hardware acceleration in your browser settings, then reload.</p>'; throw e; }
R.autoClear = false; R.outputColorSpace = T.LinearSRGBColorSpace; R.info.autoReset = false; R.setClearColor(0, 0);
const scene = new T.Scene(), cam = new T.PerspectiveCamera(60, 1, .15, 900); cam.layers.enable(1);
const sun = new T.OrthographicCamera(-62, 62, 62, -62, 1, 260); sun.layers.set(0);
const SH = coarse ? 1536 : 2560, shRT = new T.WebGLRenderTarget(SH, SH, { minFilter: T.NearestFilter, magFilter: T.NearestFilter }); shRT.depthTexture = new T.DepthTexture(SH, SH, T.UnsignedIntType);
U.uShadow.value = shRT.depthTexture; U.uNoise.value = A.noiseTexture(); U.uMark.value = markTex();
function markTex() { return A.markingTexture(); }
const rt = new T.WebGLRenderTarget(4, 4, { count: 2, samples: 4, minFilter: T.LinearFilter, magFilter: T.LinearFilter }); rt.textures[1].type = T.HalfFloatType; rt.textures[1].minFilter = rt.textures[1].magFilter = T.NearestFilter;
const post = new T.Mesh(new T.PlaneGeometry(2, 2), A.inkMat()), postS = new T.Scene(), pcam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); post.frustumCulled = false; postS.add(post); post.material.uniforms.tC.value = rt.textures[0]; post.material.uniforms.tG.value = rt.textures[1];
const depthM = A.depthMat(); let q = 1, W = 1, H = 1;
function size() { W = innerWidth; H = innerHeight; const pr = clamp(devicePixelRatio || 1, 1.3, coarse ? 1.75 : 2) * q; R.setPixelRatio(pr); R.setSize(W, H, false); const x = Math.round(W * pr), y = Math.round(H * pr); rt.setSize(x, y); U.uRes.value.set(x, y); post.material.uniforms.uThick.value = clamp(y / 900, .75, 2.2); cam.aspect = W / H; cam.updateProjectionMatrix(); }
addEventListener('resize', size);
const L1 = o => (o.layers.set(1), o.frustumCulled = false, scene.add(o), o);
const sky = L1(new T.Mesh(new T.PlaneGeometry(2, 2), A.skyMat())); sky.renderOrder = -10;

/* ---------- ground ---------- */
const plane = (w, l, sx, sz) => new T.PlaneGeometry(w, l, sx, sz).rotateX(-Math.PI / 2);
const road = L1(new T.Mesh(plane(15.6, 420, 6, 90), A.groundMat('ROAD'))); road.position.set(0, .02, -130);
const land = L1(new T.Mesh(plane(520, 432, 74, 72), A.groundMat('LAND'))); 
const pave = new T.Group(); { const m = A.groundMat('PAVE'); for (const x of [-1, 1]) { const a = L1(new T.Mesh(plane(5.8, 420, 2, 90), m)); a.position.set(x * 10.7, .17, -130); const k = L1(new T.Mesh(new T.PlaneGeometry(420, .17, 90, 1).rotateY(x < 0 ? Math.PI / 2 : -Math.PI / 2), m)); k.position.set(x * 7.8, .085, -130); } }
const water = L1(new T.Mesh(plane(1400, 700, 20, 40), A.groundMat('WATER'))); water.position.set(0, -9.4, -260);

/* ---------- zones ---------- */
let hell = false, duel = null; const ZL = 1200, ORDER = [0, 1, 2, 3, 4, 2], ZN = ['Old Town', 'Blossom Woods', 'Red Bridge', 'Copper Desert', 'Maple Pass'];
const h = A.hex, Z = [
  { g: 0x86a83c, g2: 0x769a34, sky: 0x4f9fd0, fog: 0xc5e1e8, hill: 0x7ba06a, sun: [1.07, 1.03, .95], sh: [.46, .46, .67], amp: 0, fl: 0xf7b9c4, fa: .35 },
  { g: 0x8fb53a, g2: 0x79a135, sky: 0x49a5cf, fog: 0xcfe9e4, hill: 0x5f9c62, sun: [1.08, 1.05, .93], sh: [.43, .5, .64], amp: 5, fl: 0xffb3c6, fa: 1 },
  { g: 0x8fb53a, g2: 0x79a135, sky: 0x2f8fc4, fog: 0xd2eef0, hill: 0x5c9a9e, sun: [1.08, 1.05, .97], sh: [.45, .5, .7], amp: 0, fl: 0xffffff, fa: .3 },
  { g: 0xe0a765, g2: 0xd3955a, sky: 0x58b0c4, fog: 0xf6dcb4, hill: 0xc97f58, sun: [1.1, 1.02, .88], sh: [.52, .42, .62], amp: 4, fl: 0xe9c48c, fa: .8 },
  { g: 0xb79a3e, g2: 0x9d8c38, sky: 0xe59a6c, fog: 0xffdcae, hill: 0xb8705a, sun: [1.13, 1.0, .82], sh: [.5, .4, .62], amp: 6, fl: 0xf0702c, fa: 1 },
  { g: 0x3a2430, g2: 0x3a2430, sky: 0x3a1226, fog: 0xd2583a, hill: 0x4a1a2c, sun: [1.14, .95, .82], sh: [.56, .34, .46], amp: 0, fl: 0xffb038, fa: 1 }];
const typeAt = a => hell ? 5 : ORDER[Math.max(0, Math.floor(a / ZL)) % ORDER.length], sv = (u, a, b, t) => u.value.set(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
const flecks = (() => { const g = new T.PlaneGeometry(1.6, 1), n = 170, im = new T.InstancedMesh(g, A.fleckMat(), n), d = new Float32Array(n * 4).map(() => Math.random()); g.setAttribute('isd', new T.InstancedBufferAttribute(d, 4)); return L1(im); })();
function zoneUniforms(s) {
  const k = Math.floor((s - 75) / ZL) + 1, za = k < 1 ? 0 : typeAt((k - 1) * ZL), zb = typeAt(k * ZL), a = Z[za], b = Z[zb], t = ss(-160, 90, s - k * ZL);
  U.uEdge.value = s - k * ZL; U.uZA.value = za; U.uZB.value = zb; U.uAmpA.value = a.amp; U.uAmpB.value = b.amp; U.uGA.value.set(...h(a.g)); U.uGA2.value.set(...h(a.g2)); U.uGB.value.set(...h(b.g)); U.uGB2.value.set(...h(b.g2));
  if (k < 1) U.uEdge.value = 9999;
  sv(U.uFog, h(a.fog), h(b.fog), t); sv(U.uSkyT, h(a.sky), h(b.sky), t); sv(U.uHill, h(a.hill), h(b.hill), t); sv(U.uSunC, a.sun, b.sun, t); sv(U.uShadeC, a.sh, b.sh, t); const f = t > .5 ? b : a; flecks.material.uniforms.uFl.value.set(...h(f.fl)); flecks.material.uniforms.uFlA.value = f.fa;
}
function groundY(x, a) { const z = Z[typeAt(a)], d = ((a % ZL) + ZL) % ZL, e = a < ZL ? Math.max(0, ZL - a) : Math.min(d, ZL - d), w = (((a % 2000) + 2000) % 2000) * .0031415927; return z.amp * ss(0, 60, e) * ss(13, 60, Math.abs(x)) * (1 + .55 * Math.sin(w * 17 + x * .05) + .45 * Math.sin(w * 41 - x * .09)); }

/* ---------- instanced scenery ---------- */
const pools = {}, world = new T.Group(); scene.add(world); const _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _p = new T.Vector3(), _s = new T.Vector3();
function pool(name, geo, cap) { const g = geo.clone(); g.setAttribute('itint', new T.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3)); const im = new T.InstancedMesh(g, A.objMat(), cap); im.frustumCulled = false; for (let i = 0; i < cap; i++) im.setMatrixAt(i, _m.makeScale(0, 0, 0)); world.add(im); pools[name] = { im, cap, n: 0, tint: g.attributes.itint }; }
function put(name, a, x, y = 0, ry = 0, s = 1, tint) { const p = pools[name], i = p.n++ % p.cap; p.last = a; const sc = Array.isArray(s) ? s : [s, s, s]; _m.compose(_p.set(x, y, -a), _q.setFromEuler(_e.set(0, ry, 0)), _s.set(...sc)); p.im.setMatrixAt(i, _m); p.im.instanceMatrix.needsUpdate = true; if (tint !== undefined) { p.tint.setXYZ(i, ...h(tint)); p.tint.needsUpdate = true; } }
const WALLS = [0xc65a3c, 0xefe6d6, 0x7fb0c4, 0xb84a34, 0xd98a4a, 0xe8d9a8, 0x9c4a40, 0x8fb7a0], GREEN = [0x9fca2e, 0x86bb34, 0xb6d43a], PINK = [0xffb0a0, 0xffc0b8, 0xffd59a, 0xf79aae], FALL = [0xf0702c, 0xe04a2e, 0xf5a623, 0xd9b02c], PINE = [0x4f9a4a, 0x3f8a55, 0x6aa83e];
const cur = { step: 0, l: 0, r: 0, bl: 0, br: 0 }, SHOPW = [9, 8, 10, 8.5, 9.5, 8];
function scenery(to) {
  for (const [k, sg] of [['l', -1], ['r', 1]]) while (cur[k] < to) { const v = Math.random() * 6 | 0, w = SHOPW[v], a = cur[k] + w / 2; if (typeAt(a + w) === 0 && typeAt(a) === 0) { if (Math.random() < .13) { for (let i = 0; i < 2; i++) put('tree' + (i + 1), a - 2 + i * 4, sg * rnd(17, 21), 0, rnd(6), rnd(1, 1.35), pick(GREEN)); } else put('shop' + v, a, sg * 14.1, .05, sg < 0 ? Math.PI / 2 : -Math.PI / 2, 1, pick(WALLS)); } cur[k] += w + (Math.random() < .3 ? 2.2 : .15); }
  for (const [k, sg] of [['bl', -1], ['br', 1]]) while (cur[k] < to) { const a = cur[k]; if (typeAt(a) === 0) put(pick(['prewar', 'postwar', 'office', 'brown', 'deco']), a, sg * rnd(38, 74), -.1, sg < 0 ? Math.PI / 2 : -Math.PI / 2, rnd(.8, 1)); cur[k] += rnd(26, 48); }
  for (; cur.step < to; cur.step += 4) {
    const a = cur.step, z = typeAt(a), i = Math.round(a / 4), at = (n, x, dy = 0, ry = rnd(6.28), s = 1, t) => put(n, a + rnd(3), x, groundY(x, a) + dy, ry, s, t);
    if (a > 0 && a % ZL === 0) { const p = typeAt(a - 1); if (z === 2) put('cliff', a - 3.4, 0, -5.15, 0, [3.6, 1, 1]); if (p === 2) put('cliff', a + 3.4, 0, -5.15, 0, [3.6, 1, 1]); }
    if (z === 0) { if (i % 4 === 0) for (const sg of [-1, 1]) put('ptree' + (1 + (Math.random() * 2 | 0)), a + (sg > 0 ? 8 : 0), sg * 10.1, .05, rnd(6), rnd(.8, 1), Math.random() < .2 ? pick(PINK) : pick(GREEN)); if (i % 8 === 2) for (const sg of [-1, 1]) put('lamp', a, sg * 8.7, .15, sg < 0 ? Math.PI / 2 : -Math.PI / 2); if (Math.random() < .07) put('cone', a, pick([-1, 1]) * 8.5, .16); }
    else if (z === 5) { for (const sg of [-1, 1]) if (Math.random() < .13) put('spike' + (1 + (Math.random() * 2 | 0)), a, sg * rnd(20, 100), -10, rnd(6), rnd(.7, 1.9)); if (a > 60 && a % 180 === 0) put('gate', a, 0, 0); if (a % 24 === 0) put('pier', a, 0, -.6); }
    else if (z === 2) { for (const sg of [-1, 1]) if (i % 1 === 0) put('fence', a + 2, sg * 8.6, .1, 0, [1, 1, .81]); if (a % 120 === 60) put('pylon', a, 0, 0); if (Math.random() < .07) put(pick(['boat', 'caique']), a, pick([-1, 1]) * rnd(26, 90), -9.4, rnd(6), rnd(1.6, 2.4)); if (Math.random() < .03) put('outcrop', a, pick([-1, 1]) * rnd(60, 140), -10, rnd(6), rnd(5, 9)); }
    else if (z === 3) { for (const sg of [-1, 1]) { if (Math.random() < .3) at('saguaro', sg * rnd(12, 60), 0, rnd(6), rnd(.8, 1.5)); if (Math.random() < .16) at(pick(['boulder', 'outcrop', 'spire']), sg * rnd(14, 70), -.2, rnd(6), rnd(1, 2.6)); if (Math.random() < .03) at('mesa', sg * rnd(90, 170), 2, rnd(6), rnd(.8, 2)); if (Math.random() < .03) at('deadtree', sg * rnd(12, 30)); } if (Math.random() < .035) { const sg = pick([-1, 1]); put(pick(['motel', 'diner', 'motel']), a, sg * 11.5, 0, 0, 1.7); } if (Math.random() < .018) at(pick(['windpump', 'watertower']), pick([-1, 1]) * rnd(18, 34)); if (Math.random() < .02) put('billboard', a, pick([-1, 1]) * 17, -.2, 0, 1.25); }
    else { const fall = z === 4; for (const sg of [-1, 1]) { if (Math.random() < .62) at('tree' + (1 + (Math.random() * 3 | 0)), sg * rnd(11.5, 24), -.1, rnd(6), rnd(1, 1.6), fall ? pick(FALL) : Math.random() < .5 ? pick(PINK) : pick(GREEN)); if (Math.random() < .8) at('pine', sg * rnd(24, 80), -.2, rnd(6), rnd(1.1, 2.3), pick(PINE)); if (Math.random() < .12) at(pick(['boulder', 'outcrop']), sg * rnd(11, 26), -.1, rnd(6), rnd(.7, 1.7)); put('rail', a + 2, sg * 8.5, 0, Math.PI / 2); } if (Math.random() < .012) put('billboard', a, pick([-1, 1]) * 18, 0, 0, 1.2); }
  }
}

/* ---------- traffic ---------- */
const PAINT = [0xe2342d, 0xf6f1e6, 0x2563b8, 0xffc21a, 0x1f8f86, 0xee7a2b, 0x3a3846, 0xf29ab0, 0x7fc0d8, 0x7a4bb0, 0x9ac23a], KINDS = [['sedan', 5], ['muscle', 5], ['taxi', 3], ['limo', 1.5], ['police', 1.5], ['suv', 5], ['minivan', 4], ['camper', 3], ['kei', 4], ['pickup', 4], ['ranger', 2], ['ute', 3], ['truck', 3], ['boxvan', 2.5], ['mixer', 1.2], ['garbage', 1.2], ['bus', 1.8], ['school', 1.5], ['ambulance', 1], ['food', 1.5]], KW = KINDS.reduce((a, k) => a + k[1], 0);
let geos = {}; const cars = [], free = [], LANE = [-5.25, -1.75, 1.75, 5.25];
function lampsFor(bb, geo) { const pa = geo.attributes.position; let mx = .5; for (let i = 0; i < pa.count; i++) if (pa.getZ(i) < bb[2] + .35 && pa.getY(i) > .5 && pa.getY(i) < 1.5) mx = Math.max(mx, Math.abs(pa.getX(i))); const b = new A.Build(), wx = Math.min(1.25, mx) - .19, y = clamp(bb[4] * .42, .62, 1.05), z = bb[2] - .02; for (const s of [-1, 1]) { b.box(.3, .17, .1, s * wx, y, z, 0xffa020, s > 0 ? M.blinkL : M.blinkR); b.box(.3, .12, .1, s * wx, y - .17, z, 0xff3030, M.brake); b.box(.26, .16, .1, s * wx, y, bb[5] + .02, 0xfff6cf, M.glow); } return b.geo(); }
function newCar(lane, z, opp) {
  let r = rnd(KW), k = 0; while ((r -= KINDS[k][1]) > 0) k++; const kind = KINDS[k][0], c = free.pop() || (() => { const g = new T.Group(), m = new T.Mesh(geos.sedan, A.objMat()), ch = new T.Mesh(geos.chev, A.objMat()); g.add(m, ch); m.frustumCulled = false; ch.layers.set(1); return { g, m, ch, u: m.material.uniforms }; })();
  c.m.geometry = geos[kind]; const bb = geos[kind].userData.bb; Object.assign(c, { kind, lane, tl: lane, x: LANE[lane], z, opp, hl: (bb[5] - bb[2]) / 2, hw: Math.min(1.3, bb[3]), ht: bb[4], v: 0, big: bb[4] > 2.4, blink: 0, wait: rnd(1.5, 6), pass: false, honk: false, roll: 0 });
  c.v0 = c.big ? rnd(14, 18) : rnd(16, 23); if (opp) c.v0 *= -1; c.v = c.v0; c.u.uTint.value.set(...h(pick(PAINT))); c.m.rotation.y = opp ? 0 : Math.PI; c.ch.visible = false; scene.add(c.g); cars.push(c); return c;
}
const drop = i => { const c = cars[i]; scene.remove(c.g); free.push(c); cars.splice(i, 1); };
function traffic(dt, s) {
  for (let i = cars.length - 1; i >= 0; i--) {
    const c = cars[i]; let tv = c.v0; const dir = c.opp ? 1 : -1;
    for (const o of cars) if (o !== c && o.opp === c.opp && Math.abs(o.x - c.x) < 2) { const gap = (o.z - c.z) * dir - o.hl - c.hl; if (gap > -1 && gap < 11) tv = c.opp ? Math.max(tv, o.v + (gap < 5 ? 2 : 0)) : Math.min(tv, o.v - (gap < 5 ? 2 : 0)); }
    if (!c.opp && st === 'ride' && c.z > 1 && c.z < 34 && Math.abs(c.x - P.x) < 1.7) tv = Math.min(tv, P.v - 1);
    c.v += clamp(tv - c.v, -14 * dt, 5 * dt); c.u.uBrake.value = tv < c.v - .5 ? 1 : .0;
    c.z += (P.v - c.v) * dt; c.roll += c.v0 * dt / .34 * (c.opp ? -1 : 1);
    c.wait -= dt; if (c.wait < 0 && c.tl === c.lane && c.z < -25) { c.wait = rnd(4, 11); const d = pick([-1, 1]), t = c.lane + d, lo = save.two ? (c.opp ? 2 : 0) : 0, hi = save.two ? (c.opp ? 3 : 1) : 3; if (t >= lo && t <= hi && Math.random() < .35 + diff() * .5 && !cars.some(o => o !== c && (o.lane === t || o.tl === t) && Math.abs(o.z - c.z) < o.hl + c.hl + 7)) { c.tl = t; c.blink = 1.25; } }
    let yaw = 0; if (c.tl !== c.lane) { if ((c.blink -= dt) < 0) { const d = LANE[c.tl] - c.x, m = clamp(d, -2.6 * dt, 2.6 * dt); c.x += m; yaw = Math.sign(d) * -.07 * Math.min(1, Math.abs(d)); if (Math.abs(d) < .03) { c.lane = c.tl; } } }
    const left = c.tl !== c.lane && LANE[c.tl] < LANE[c.lane], right = c.tl !== c.lane && !left; c.u.uBL.value = (c.opp ? right : left) ? 1 : 0; c.u.uBR.value = (c.opp ? left : right) ? 1 : 0;
    c.ch.visible = (left || right) && U.uBlink.value > .5 && c.z < 2; c.ch.position.set((left ? -1 : 1) * .2, c.ht + .85, 0); c.ch.rotation.y = left ? 0 : Math.PI; c.ch.scale.setScalar(clamp(-c.z / 45, .85, 1.7));
    c.g.position.set(c.x, .02, c.z); c.g.rotation.y = c.opp ? -yaw : yaw; c.u.uRoll.value = c.roll; if (c.z > 60 || c.z < -330) drop(i);
  }
}
let gapAcc = 0; const diff = () => clamp((P.s - s0) / 6000, 0, 1);
function spawner(dt) {
  gapAcc += Math.max(2, P.v - 19) * dt; const need = lerp(46, 23, diff()) * (save.two ? 1.15 : 1);
  if (gapAcc > need) { gapAcc = rnd(-6, 6); const lanes = save.two ? [0, 1] : [0, 1, 2, 3], n = Math.random() < .25 + diff() * .35 ? 2 : 1; for (let i = 0; i < n; i++) { const l = lanes.splice(Math.random() * lanes.length | 0, 1)[0]; const z = -rnd(255, 275); if (!cars.some(c => (c.lane === l || c.tl === l) && Math.abs(c.z - z) < 17)) newCar(l, z, false); } }
  if (save.two && (opAcc += (P.v + 19) * dt) > lerp(95, 48, diff())) { opAcc = rnd(-15, 10); const l = pick([2, 3]); if (!cars.some(c => c.lane === l && Math.abs(c.z + 285) < 20)) newCar(l, -285, true); }
}
let opAcc = 0;

/* ---------- smoke ---------- */
const SN = 150, smG = new T.IcosahedronGeometry(1, 4), smA = new T.InstancedBufferAttribute(new Float32Array(SN * 4), 4); smG.setAttribute('isd', smA); const smM = L1(new T.InstancedMesh(smG, A.smokeMat(), SN)), puffs = []; let pi = 0;
function puff(x, y, z, r, o = {}) { puffs[pi++ % SN] = { x, y, z, r, t: 0, life: o.life || 1.5, vx: o.vx || rnd(-.8, .8), vy: o.vy ?? rnd(.4, 1.5), vz: o.vz || 0, grow: o.grow ?? 2.4, sd: rnd(9), dust: o.dust || 0, fire: o.fire || 0 }; }
function smoke(dt) { for (let i = 0; i < SN; i++) { const p = puffs[i]; if (!p || p.t >= 1) { smM.setMatrixAt(i, _m.makeScale(0, 0, 0)); continue; } p.t += dt / p.life * (p.z > 3 ? 4.5 : 1); p.x += p.vx * dt; p.y += p.vy * dt; p.z += (P.v + p.vz) * dt; const r = p.r * (1 + p.grow * (1 - (1 - p.t) ** 2)); _m.compose(_p.set(p.x, Math.max(p.y, r * .5), p.z), _q.setFromEuler(_e.set(p.sd, p.sd * 2 + p.t, 0)), _s.set(r, r, r)); smM.setMatrixAt(i, _m); smA.setXYZW(i, p.sd, p.t < .35 ? .1 : lerp(.1, 1.02, (p.t - .35) / .65), p.dust, p.fire); } smM.instanceMatrix.needsUpdate = smA.needsUpdate = true; }

/* ---------- bike ---------- */
const bikeG = new T.Group(), leanG = new T.Group(), SC = 1.16; bikeG.add(leanG); scene.add(bikeG); const bikeM = new T.Mesh(new T.BufferGeometry(), A.objMat()), riderM = new T.Mesh(new T.BufferGeometry(), A.objMat()); bikeM.frustumCulled = riderM.frustumCulled = false; leanG.add(bikeM, riderM); leanG.scale.setScalar(SC); const bc = {}; let shown = save.bike;
function showBike(i) { shown = i; const b = A.BIKES[i]; bc[i] ??= [A.bikeGeo(b), A.riderGeo(b)]; bikeM.geometry = bc[i][0]; riderM.geometry = bc[i][1]; }

/* ---------- state ---------- */
let st = 'load', s0 = 40; const P = { s: 40, x: 1.75, v: 0, vx: 0, lean: 0, pitch: 0, roll: 0 }; let score = 0, mult = 1, combo = 0, comboT = 0, near = 0, thr = 0, tm = 0, crashT = 0, topV = 0, camMode = 0, shake = 0, zoneSeen = -1, bend = 0, bendT = 0, hill = 0, slow = 1, offT = 0, scr = 0; const fly = { b: {}, r: {} };
const keys = {}, ptr = { on: false, x0: 0, bx: 0, dx: 0 };
const KM = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', Space: 'u', ArrowDown: 'd', KeyS: 'd' };
addEventListener('keydown', e => { if (st === 'duel' || !$('duelP').hidden || e.target.closest?.('input')) { if (e.code === 'KeyM' && !e.target.closest?.('input')) mute(); if (e.target.closest?.('input')) return; if (st === 'duel' && /^(Arrow|Space)/.test(e.code) && !e.target.closest?.('button')) e.preventDefault(); return; } if (e.target.closest?.('button') && (e.code === 'Space' || e.code === 'Enter')) return; const k = KM[e.code]; if (k) { keys[k] = 1; e.preventDefault(); } if (e.repeat) return; audio();
  if (st === 'menu') { if (k === 'l') cycle(-1); if (k === 'r') cycle(1); if (e.code === 'Enter' || e.code === 'Space') go(); } else if (st === 'over' && tm - offT > .5 && (e.code === 'Enter' || e.code === 'Space')) go();
  if (e.code === 'KeyC') camMode = (camMode + 1) % 3; if (e.code === 'KeyP' || e.code === 'Escape') pause(); if (e.code === 'KeyM') mute(); });
addEventListener('keyup', e => { const k = KM[e.code]; if (k) keys[k] = 0; });
canvas.addEventListener('pointerdown', e => { audio(); if (st !== 'ride') return; ptr.on = true; ptr.x0 = e.clientX; ptr.bx = P.x; ptr.dx = 0; try { canvas.setPointerCapture(e.pointerId); } catch { } }); canvas.addEventListener('pointermove', e => { if (ptr.on) ptr.dx = e.clientX - ptr.x0; }); for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => ptr.on = false);
addEventListener('blur', () => { for (const k in keys) keys[k] = 0; ptr.on = false; }); document.addEventListener('visibilitychange', () => { if (document.hidden && st === 'ride') pause(); });

/* ---------- sound (all synthesised) ---------- */
let ac, S; function audio() { if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => { }); return; } try { ac = new (window.AudioContext || webkitAudioContext)(); } catch { return; } const out = ac.createGain(); out.gain.value = save.mute ? 0 : .5; out.connect(ac.destination); const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; const eg = ac.createGain(); eg.gain.value = 0; lp.connect(eg).connect(out); const os = [['sawtooth', 1, .32], ['square', .5, .2], ['sawtooth', 1.5, .1]].map(([t, r, g]) => { const o = ac.createOscillator(), a = ac.createGain(); o.type = t; a.gain.value = g; o.connect(a).connect(lp); o.start(); return [o, r]; });
  const nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const ns = ac.createBufferSource(); ns.buffer = nb; ns.loop = true; const nf = ac.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 700; nf.Q.value = .5; const ng = ac.createGain(); ng.gain.value = 0; ns.connect(nf).connect(ng).connect(out); ns.start(); S = { out, lp, eg, os, nb, nf, ng }; }
function engine() { if (!S) return; const t = ac.currentTime, on = st === 'ride' || st === 'menu' || st === 'duel', top = A.BIKES[shown].top, g = Math.min(4.999, P.v / top * 5.2), fr = g % 1, r = st === 'menu' ? .12 : .3 + .7 * fr * (g < 1 ? 1 : .75) + (g >= 1 ? .1 : 0), f = 45 + r * 135 + shown * 5; for (const [o, k] of S.os) o.frequency.setTargetAtTime(f * k, t, .04); S.lp.frequency.setTargetAtTime(260 + r * 900 + thr * 900, t, .06); S.eg.gain.setTargetAtTime(on ? (st === 'menu' ? .05 : .13 + thr * .12) : 0, t, .08); S.ng.gain.setTargetAtTime(st === 'ride' || st === 'duel' ? (P.v / 80) ** 2 * .35 : 0, t, .1); S.nf.frequency.setTargetAtTime(400 + P.v * 14, t, .1); }
function nz(dur, f0, f1, vol, type = 'bandpass', pan = 0) { if (!S) return; const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner(); s.buffer = S.nb; f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); p.pan.value = pan; s.connect(f).connect(g).connect(p).connect(S.out); s.start(t, Math.random()); s.stop(t + dur); }
function tone(fs, dur, vol, type = 'square') { if (!S) return; const t = ac.currentTime; fs.forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; const a = t + i * .07; g.gain.setValueAtTime(vol, a); g.gain.exponentialRampToValueAtTime(.001, a + dur); o.connect(g).connect(S.out); o.start(a); o.stop(a + dur); }); }
function mute() { save.mute = !save.mute; store(); audio(); if (S) S.out.gain.value = save.mute ? 0 : .5; label(); }

/* ---------- interface ---------- */
const nf = n => Math.floor(n).toLocaleString('en-IN'), show = (id, on) => $(id).hidden = !on;
function label() { $('snd').textContent = save.mute ? 'Sound off' : 'Sound on'; $('snd').setAttribute('aria-pressed', !save.mute); }
function menuUI() { const b = A.BIKES[shown], own = save.own.includes(shown); $('bn').textContent = b.name; $('bs').textContent = b.sub; $('bars').innerHTML = [['Top speed', Math.round(b.top * 3.6) + ' km/h', b.top / 82], ['Pull', '', b.acc / 16], ['Turn-in', '', (b.turn - .7) / .6]].map(([a, v, w]) => `<div><span>${a}</span><i><b style="width:${w * 100}%"></b></i><em>${v}</em></div>`).join(''); $('bank').textContent = nf(save.bank); $('mbest').textContent = nf(save.best); $('go').textContent = own ? 'Ride' : save.bank >= b.cost ? `Buy for ${nf(b.cost)}` : `Needs ${nf(b.cost)}`; $('go').disabled = !own && save.bank < b.cost; for (const [i, t] of [[0, 'one'], [1, 'two']]) $(t).setAttribute('aria-pressed', save.two === !!i); $('dots').innerHTML = A.BIKES.map((_, i) => `<i class="${i === shown ? 'on' : ''}"></i>`).join(''); }
function cycle(d) { showBike((shown + d + A.BIKES.length) % A.BIKES.length); if (save.own.includes(shown)) { save.bike = shown; store(); } menuUI(); for (let i = 0; i < 9; i++) puff(P.x + rnd(-.3, .3), .2, rnd(.4, 1.1), .16, { life: 1, vx: rnd(-1.4, 1.4), vz: rnd(.5, 2) }); nz(.2, 900, 300, .25); }
function toMenu() { st = 'menu'; camInit = false; reset(); showBike(save.bike); show('menu', 1); show('hud', 0); show('over', 0); show('pauseP', 0); menuUI(); }
function reset(keep) { while (cars.length) drop(0); Object.assign(P, { s: s0, x: 1.75, v: 0, vx: 0, lean: 0, pitch: 0, roll: 0 }); score = 0; mult = 1; combo = 0; near = 0; topV = 0; slow = 1; zoneSeen = -1; bend = bendT = hill = 0; gapAcc = 0; puffs.length = 0; leanG.position.set(0, 0, 0); leanG.rotation.set(0, 0, 0); bikeM.position.set(0, 0, 0); bikeM.rotation.set(0, 0, 0); riderM.position.set(0, 0, 0); riderM.rotation.set(0, 0, 0); for (const k in pools) { const p = pools[k]; p.last = -1e4; for (let i = 0; i < p.cap; i++) p.im.setMatrixAt(i, _m.makeScale(0, 0, 0)); p.n = 0; p.im.instanceMatrix.needsUpdate = true; } Object.assign(cur, { step: -40, l: -40, r: -40, bl: -40, br: -40 }); scenery(P.s + 310); }
function go() { audio(); const b = A.BIKES[shown]; if (st === 'menu') { if (!save.own.includes(shown)) { if (save.bank < b.cost) return; save.bank -= b.cost; save.own.push(shown); save.bike = shown; store(); menuUI(); tone([523, 659, 784, 1046], .25, .12); return; } save.bike = shown; store(); } reset(); showBike(save.bike); U.uTwoWay.value = save.two ? 1 : 0; if (save.two) P.x = -1.75; st = 'ride'; camInit = false; P.v = 8; ptr.on = false; for (const i of [70, 110, 150, 190, 235]) newCar(pick(save.two ? [0, 1] : [0, 1, 2, 3]), -i, false); show('menu', 0); show('over', 0); show('hud', 1); show('pauseP', 0); $('hint').textContent = coarse ? 'Hold to go. Slide to steer.' : 'Hold ↑ to go, ← → to steer'; $('hint').hidden = false; document.activeElement?.blur?.(); tone([440, 660], .2, .1); }
function pause() { if (st === 'ride') { st = 'pause'; show('pauseP', 1); $('res').focus(); } else if (st === 'pause') { st = 'ride'; show('pauseP', 0); last = 0; } engine(); }
function pop(t, big, x, y) { const e = document.createElement('div'); e.className = 'pop' + (big ? ' big' : ''); e.textContent = t; e.style.left = x + 'px'; e.style.top = y + 'px'; $('pops').append(e); setTimeout(() => e.remove(), 950); }
const scrPos = (x, y, z) => { _p.set(x, y, z).project(cam); return [clamp((_p.x * .5 + .5) * W, 70, W - 90), clamp((-_p.y * .5 + .5) * H, 60, H - 120)]; };
function crash(c) { st = 'crash'; crashT = 0; shake = 1; post.material.uniforms.uFlash.value = calm ? .15 : .7; const v = P.v; $('hint').hidden = true; nz(.9, 1800, 90, 1.1, 'lowpass'); nz(.35, 3500, 600, .6); tone([90, 60], .5, .3, 'sawtooth');
  const sd = Math.sign(P.x - c.x) || 1; fly.b = { x: 0, y: 0, z: 0, vx: sd * rnd(1, 3), vy: 2.4, vz: -Math.min(6, v * .12), rx: rnd(-3, 3), ry: rnd(-5, 5), rz: sd * -7 }; fly.r = { x: 0, y: 0, z: 0, vx: sd * rnd(.5, 2), vy: 5.2, vz: -Math.min(15, 4 + v * .2), rx: -rnd(5, 8), ry: rnd(-2, 2), rz: rnd(-3, 3) }; P.v = Math.max(4, c.v * .8) * (c.opp ? 0 : 1); if (c.opp) c.v = 0; c.v0 = c.opp ? 0 : c.v0 * .7; for (let i = 0; i < 34; i++) puff(P.x + rnd(-1, 1), rnd(.2, 1.2), rnd(-3, .4), rnd(.18, .42), { life: rnd(1.3, 2.6), vx: rnd(-3.5, 3.5), vy: rnd(.5, 3.5), vz: -P.v - v * rnd(.0, .16), fire: i < 9 ? 1 : 0, grow: i < 9 ? 1.2 : 2.6 }); }
function over() { st = 'over'; offT = tm; const pts = Math.floor(score), rec = pts > save.best; save.best = Math.max(save.best, pts); save.bank += pts; store(); $('ot').textContent = rec && pts ? 'New best run' : pick(['That was a bumper', 'Gravity wins', 'Mirrors exist', 'Down you go']); $('os').textContent = nf(pts); $('oi').innerHTML = [['Distance', ((P.s - s0) / 1000).toFixed(2) + ' km'], ['Top speed', Math.round(topV * 3.6) + ' km/h'], ['Close passes', near], ['Best run', nf(save.best)], ['Points banked', nf(save.bank)]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join(''); const nx = A.BIKES.findIndex((b, i) => !save.own.includes(i)); $('on').textContent = nx < 0 ? 'Every bike unlocked.' : save.bank >= A.BIKES[nx].cost ? `You can afford the ${A.BIKES[nx].name}. It is in the garage.` : `${nf(A.BIKES[nx].cost - save.bank)} more for the ${A.BIKES[nx].name}.`; show('over', 1); show('hud', 0); }

/* ---------- riding ---------- */
function ride(dt) {
  const b = A.BIKES[shown]; const gas = keys.u || ptr.on; thr = lerp(thr, gas ? 1 : 0, 1 - Math.exp(-dt * 8)); const cruise = 21;
  if (keys.d) { P.v = Math.max(9, P.v - 27 * dt); if (P.v > 14 && Math.random() < dt * 34) puff(P.x + rnd(-.1, .1), .12, .95, .14, { life: 1.1 }); }
  else if (gas) P.v += b.acc * Math.pow(Math.max(0, 1 - P.v / b.top), .62) * 1.35 * dt; else P.v += clamp(cruise - P.v, -7 * dt, 7 * dt);
  topV = Math.max(topV, P.v);
  let tv = 0; if (ptr.on) { const tx = clamp(ptr.bx + ptr.dx / Math.min(W, 620) * 13, -6.95, 6.95); tv = clamp((tx - P.x) * 7, -13, 13) * b.turn; } else tv = ((keys.r || 0) - (keys.l || 0)) * (5.6 + P.v * .075) * b.turn;
  P.vx += (tv - P.vx) * (1 - Math.exp(-dt * 9)); P.x += P.vx * dt; if (Math.abs(P.x) > 6.95) { P.x = Math.sign(P.x) * 6.95; P.vx *= -.25; if (P.v > 24) { P.v -= 16 * dt; shake = Math.max(shake, .22); if (Math.random() < dt * 30) puff(P.x, .15, .6, .12, { life: .8, dust: .7 }); if ((scr -= dt) < 0) { nz(.18, 2400, 1200, .3); scr = .15; } } }
  // boost multiplier
  if (gas && P.v > 26) mult = Math.min(10, mult + dt * .17); else mult = Math.max(1, mult - dt * (keys.d ? 2.4 : 1.5)); comboT -= dt; if (comboT < 0) combo = 0;
  score += P.v * dt * mult * .9 * (save.two ? 1.4 : 1);
  if (gas && P.v < 24 && Math.random() < dt * 60) puff(P.x + rnd(-.12, .12), .14, 1.0, .17, { life: rnd(1.1, 1.8), vx: rnd(-.7, .7) }); if (mult > 5 && gas && Math.random() < dt * 22) puff(P.x + .26, .74, 1.15, .07, { life: .28, vz: -P.v * .75, vy: .2, vx: .1, grow: .7, fire: 1 });
  if (typeAt(P.s) === 3 && P.v > 30 && Math.random() < dt * 9) puff(P.x + rnd(-.3, .3), .1, 1.2, .13, { life: 1.1, dust: 1 });
  for (const c of cars) { const dx = Math.abs(P.x - c.x), side = dx - c.hw - .32; if (Math.abs(c.z) < c.hl + 1.0 && side < 0) { crash(c); return; }
    if (!c.pass && c.z > .4) { c.pass = true; const rel = P.v - c.v; if (side < 1.15 && rel > 7) { near++; combo++; comboT = 2.6; const g = Math.round((60 + rel * 2.2) * combo * (side < .5 ? 2 : 1) * (c.opp ? 2 : 1)); score += g; mult = Math.min(10, mult + .35); const [px, py] = scrPos(P.x + Math.sign(c.x - P.x) * 1.4, 2.3, -.5); pop('+' + nf(g), combo > 3, px, py); if (combo > 1) pop('x' + combo, 0, px, py - 34); nz(.32, 700, 2200, .5, 'bandpass', Math.sign(c.x - P.x) * .8); shake = Math.max(shake, .14); if (Math.random() < .3 || c.opp) tone([c.big ? 262 : 392], .38, .09, 'sawtooth'); } else if (rel > 14) nz(.25, 500, 900, .16, 'bandpass', Math.sign(c.x - P.x) * .7); } }
  const z = Math.floor(P.s / ZL); if (z !== zoneSeen) { zoneSeen = z; $('zone').textContent = ZN[typeAt(P.s)]; $('zone').classList.remove('in'); void $('zone').offsetWidth; $('zone').classList.add('in'); }
  if (P.s - s0 > 90) $('hint').hidden = true;
  $('sc').textContent = nf(score); $('hb').textContent = 'best ' + nf(Math.max(save.best, score)); $('sp').textContent = Math.round(P.v * 3.6); $('km').textContent = ((P.s - s0) / 1000).toFixed(1) + ' km'; $('mx').textContent = 'x' + mult.toFixed(mult < 10 ? 1 : 0); $('mr').style.setProperty('--p', (mult - 1) / 9 * 100); $('mr').classList.toggle('hot', mult > 5);
}
const camP = new T.Vector3(), camL = new T.Vector3(), tP = new T.Vector3(), tL = new T.Vector3(); let camInit = false;
function pose(dt) { if (st === 'duel') { duel.camera(dt, cam, W, H, calm); camInit = false; return; }
  const tl = clamp(-P.vx * .062, -.62, .62); P.lean = lerp(P.lean, tl, 1 - Math.exp(-dt * 10)); const acc = st === 'ride' && keys.u | ptr.on && P.v < 30 ? 1 : 0; P.pitch = lerp(P.pitch, st === 'ride' ? (keys.d ? -.05 : acc * .1 * (1 - P.v / 34)) : 0, 1 - Math.exp(-dt * 6));
  bikeG.position.set(P.x, .02, 0); if (st !== 'crash' && st !== 'over') { leanG.rotation.set(0, -P.vx * .012, P.lean); leanG.position.z = 0; bikeM.rotation.x = riderM.rotation.x = P.pitch; const o = P.pitch * .85; bikeM.position.y = riderM.position.y = Math.max(0, o * .8) * 0 + Math.sin(tm * 41) * .002 * Math.min(1, P.v / 30); bikeM.position.y += P.pitch > 0 ? P.pitch * .74 : 0; riderM.position.y += P.pitch > 0 ? P.pitch * .74 : 0; const tuck = ss(35, 60, P.v); riderM.position.y -= tuck * .03; riderM.position.z = -tuck * .02; riderM.rotation.z = P.lean * .16; riderM.position.x = -P.lean * .16; P.roll -= P.v * dt / .38; bikeM.material.uniforms.uRoll.value = P.roll; bikeM.material.uniforms.uBrake.value = keys.d && st === 'ride' ? 1 : .15; }
  else for (const [o, f, r] of [[bikeM, fly.b, .28], [riderM, fly.r, .2]]) { f.vy -= 14 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; const fl = o === bikeM ? 0 : -.75; if (f.y < fl) { f.y = fl; if (f.vy < -1.5) { puff(P.x + f.x, .2, f.z, .25, { life: 1.4 }); nz(.2, 500, 120, .4, 'lowpass'); } f.vy *= -.35; f.vx *= .7; f.vz *= .72; f.rx *= .55; f.ry *= .55; f.rz *= .55; } const c = Math.exp(-dt * .35); f.rx *= c; f.rz *= c; f.ax = (f.ax || 0) + f.rx * dt; f.ay = (f.ay || 0) + f.ry * dt; f.az = (f.az || 0) + f.rz * dt; const piv = _p.set(0, o === bikeM ? .5 : .95, 0).applyEuler(_e.set(f.ax, f.ay, f.az)); o.rotation.set(f.ax, f.ay, f.az); o.position.set(f.x - piv.x, f.y + (o === bikeM ? .5 : .95) - piv.y, f.z - piv.z); }
  const port = H > W, k = P.v / 80; let fov;
  if (st === 'menu') { const a = calm ? .0 : Math.sin(tm * .25) * .12; const d = port ? 6.4 : 5.1; tP.set(P.x - Math.sin(.72 + a) * d, 1.55, -Math.cos(.72 + a) * d); tL.set(P.x, port ? .05 : .95, 0); fov = port ? 46 : 40; }
  else if (st === 'crash' || st === 'over') { const a = crashT * .22; tP.set(P.x * .8 + Math.sin(a) * 7.5, 3.6, Math.cos(a) * 7.8); tL.set(P.x * .9 + (fly.r.x || 0) * .5, .7, (fly.r.z || 0) * .55 - 1); fov = 56; }
  else { const c = [[4.15, 6.3, 1.2, -11], [8.6, 8.8, .4, -10], [2.05, 3.9, 1.35, -13]][camMode]; tP.set(P.x * .78, c[0] - k * .5, c[1] - k * .9 + (port ? 1.6 : 0)); tL.set(P.x * .86, c[2], c[3]); fov = lerp(57, 80, ss(.1, 1, k)) + (port ? 9 : 0); }
  const f = !camInit ? 1 : 1 - Math.exp(-dt * (st === 'ride' ? 9 : 3.2)); camInit = true; camP.lerp(tP, f); camL.lerp(tL, f); shake *= Math.exp(-dt * 4); const sh = calm ? 0 : shake * .35 + (st === 'ride' ? k * k * .025 : 0); cam.position.set(camP.x + rnd(-sh, sh), camP.y + rnd(-sh, sh), camP.z); cam.up.set(st === 'ride' ? -P.lean * .16 : 0, 1, 0).normalize(); cam.lookAt(camL); if (Math.abs(cam.fov - fov) > .05) cam.fov = lerp(cam.fov, fov, f * .6); if (st === 'menu' && !port && W > 700) cam.setViewOffset(W, H, -W * .17, 0, W, H); else if (st === 'over' && !port && W > 700) cam.setViewOffset(W, H, W * .2, 0, W, H); else cam.clearViewOffset(); cam.updateProjectionMatrix();
}
function step(dt) {
  tm += dt; U.uTime.value = tm; U.uBlink.value = tm * 3.4 % 1 < .55 ? 1 : 0;
  if (st === 'ride') ride(dt); if (st === 'crash') { crashT += dt; slow = crashT < .5 ? .3 : lerp(slow, 1, dt * 3); if (crashT > 2.1) over(); } else slow = 1; if (st === 'crash' || st === 'over') { P.v = Math.max(0, P.v - 16 * dt); if (st === 'over') crashT += dt; }
  if (st === 'duel') { bend = hill = 0; duel.step(dt); } else P.s += P.v * dt; if (st !== 'menu' && st !== 'duel') { if (st === 'ride') spawner(dt); traffic(dt, P.s); }
  if (st === 'menu' && Math.random() < dt * 5) puff(P.x + .28, .72, 1.2, .05, { life: .9, vx: .2, vz: 1.3, vy: .3 });
  if (st === 'ride') { if ((bendT -= dt) < 0) { bendT = rnd(4, 8); bend = P.s - s0 < 160 ? 0 : pick([-1, 0, 1, .6, -.6]) * rnd(.0003, .0009); hill = P.s - s0 < 160 ? 0 : rnd(-.00028, .00012); } } else if (st === 'menu') bend = hill = 0; const bv = U.uBend.value, bk = 1 - Math.exp(-dt * .55); bv.x += (bend - bv.x) * bk; bv.y += (hill - bv.y) * bk; if (typeAt(P.s + 150) === 2) bv.y *= 1 - bk;
  scenery(P.s + 310); world.position.z = P.s; for (const k in pools) pools[k].im.visible = pools[k].last > P.s - (k === 'cliff' || k === 'pylon' ? 130 : 45); smoke(dt); pose(dt); const fl = post.material.uniforms.uFlash; fl.value *= Math.exp(-dt * 7); const su = post.material.uniforms.uSpeed; su.value = lerp(su.value, st === 'ride' && !calm ? ss(30, 78, P.v) : 0, dt * 4); post.material.uniforms.uDim.value = lerp(post.material.uniforms.uDim.value, st === 'over' ? .28 : 0, dt * 5);
}
function render() {
  const s = P.s; U.uS.value = s % 2000; zoneUniforms(s); land.position.set(0, -.02, -146 + s % 6);
  // sun camera: snap to the scrolling world so shadows do not crawl
  const L = U.uSun.value; sun.up.set(0, 0, -1); const tx = 124 / SH, ky = Math.sqrt(1 - L.z * L.z), g = tx / ky, cz = -46 + (s % g); sun.position.set(L.x * 120, L.y * 120, L.z * 120 + cz); sun.lookAt(0, 0, cz); sun.updateMatrixWorld(); sun.matrixWorldInverse.copy(sun.matrixWorld).invert(); U.uShadowM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(sun.projectionMatrix).multiply(sun.matrixWorldInverse);
  R.info.reset(); scene.overrideMaterial = depthM; R.setRenderTarget(shRT); R.clear(); R.render(scene, sun); scene.overrideMaterial = null;
  cam.updateMatrixWorld(); sky.material.uniforms.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); R.setRenderTarget(rt); R.clear(); R.render(scene, cam); R.setRenderTarget(null); R.clear(); R.render(postS, pcam);
}
/* ---------- loop with automatic resolution ---------- */
let last = 0, acc = 0, fr = 0, okT = 0; function loop(t) { requestAnimationFrame(loop); if (window.__manual) return; if (!last) last = t; const raw = (t - last) / 1000; last = t; if (st === 'pause' || document.hidden) return; const dt = Math.min(raw, .05); step(dt * slow); engine(); render(); if (raw < .2) { acc += raw; fr++; } if (acc > 1) { const f = fr / acc; acc = fr = 0; if (f < 47 && q > .45) { q = Math.max(.45, q * (f < 30 ? .75 : .87)); okT = 0; size(); } else if (f > 57 && q < 1 && ++okT > 7) { q = Math.min(1, q * 1.12); okT = 0; size(); } } }

/* ---------- boot ---------- */
(async () => {
  const res = await fetch('./models.json'); if (!res.ok) throw Error('models ' + res.status); const total = 4468000; let got = 0; const parts = [], rd = res.body.getReader(); for (; ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; $('lb').style.width = Math.min(100, got / total * 100) + '%'; } const data = JSON.parse(await new Blob(parts).text());
  for (const k in data) { geos[k] = A.decode(data[k]); if (KINDS.some(v => v[0] === k)) geos[k] = A.join(geos[k], lampsFor(data[k].bb, geos[k])); } geos.chev = A.chevGeo();
  const pp = (n, c, g) => pool(n, g || geos[n], c); for (let i = 0; i < 6; i++) pp('shop' + i, 20, A.shopGeo(i)); for (let i = 1; i < 4; i++) pp('tree' + i, 44, A.treeGeo(i * 3 + 1, false, 1.9 + i * .3)); for (let i = 1; i < 3; i++) pp('ptree' + i, 32, A.treeGeo(i * 5 + 2, true, 1.7)); pp('pine', 150, A.pineGeo()); pp('lamp', 28, A.lampGeo()); pp('fence', 200, A.fenceGeo()); pp('pylon', 5, A.pylonGeo()); pp('cliff', 4, A.cliffGeo()); pp('mesa', 16, A.mesaGeo());
  for (const [n, c] of [['saguaro', 60], ['spire', 14], ['boulder', 20], ['outcrop', 22], ['motel', 5], ['diner', 5], ['billboard', 6], ['windpump', 4], ['watertower', 4], ['rail', 190], ['cone', 10], ['caique', 7], ['boat', 7], ['prewar', 6], ['postwar', 6], ['deco', 6], ['office', 6], ['brown', 6], ['deadtree', 8]]) pp(n, c); pp('spike1', 26, A.hellSpikeGeo(1)); pp('spike2', 26, A.hellSpikeGeo(5)); pp('gate', 4, A.hellGateGeo()); pp('pier', 18, A.hellPierGeo());
  duel = createDuel({ scene, puff, nz, tone, U, P, canvas, coarse, models: geos, bike: () => save.bike, geos: i => bc[i] ??= [A.bikeGeo(A.BIKES[i]), A.riderGeo(A.BIKES[i])], reset, pop: (t, x, y, z) => { const [a, b] = scrPos(x, y, z); pop(t, 1, a, b); }, enter() { audio(); hell = true; U.uHell.value = 1; U.uTwoWay.value = 0; st = 'duel'; bikeG.visible = false; show('menu', 0); show('hud', 1); $('hud').classList.add('duel'); }, exit() { hell = false; U.uHell.value = 0; bikeG.visible = true; $('hud').classList.remove('duel'); U.uTwoWay.value = save.two ? 1 : 0; toMenu(); } });
  $('dopen').onclick = () => { audio(); duel.open(); };
  $('prev').onclick = () => cycle(-1); $('next').onclick = () => cycle(1); $('go').onclick = go; $('again').onclick = () => { st = 'over'; go(); }; $('gar').onclick = toMenu; $('quit').onclick = toMenu; $('res').onclick = pause; $('pb').onclick = pause; $('cb').onclick = () => camMode = (camMode + 1) % 3; $('snd').onclick = mute; $('one').onclick = () => { save.two = false; store(); menuUI(); U.uTwoWay.value = 0; }; $('two').onclick = () => { save.two = true; store(); menuUI(); U.uTwoWay.value = 1; }; $('cred').onclick = () => $('creds').showModal(); 
  U.uTwoWay.value = save.two ? 1 : 0; label(); size(); toMenu(); step(.016); render(); $('load').remove(); window.__g = { step, render, P, save, cars, keys, U, go, newCar, crash, reset, scenery, cur, st: () => st, R, set: (k, v) => { if (k === 'mult') mult = v; if (k === 'cam') camMode = v; if (k === 'q') { q = v; size(); } }, showBike, cam, toMenu, duel }; requestAnimationFrame(loop); { const c = new URLSearchParams(location.search).get('duel'); if (c) duel.open(c); }
})().catch(e => { console.error(e); const l = $('load'); if (l) l.innerHTML = '<p>The game files did not load. Reload the page to try again.</p>'; });
