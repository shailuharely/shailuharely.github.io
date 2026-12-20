import * as THREE from 'three';
import * as art from './assets.js';
import { makeBackdrop } from './backdrop.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { LEVELS, PALETTE } from './levels.js';
import { createGame } from './logic.js';

// Screen layout as fractions of the portrait frame, measured from the reference video.
const W = 9.41, H = 16.72;
const fx = f => (f - 0.5) * W, fy = f => (0.5 - f) * H;
const BOARD = new THREE.Vector3(0, fy(0.35), 0);
const DOCK_X = [0.17, 0.335, 0.5, 0.665, 0.83].map(fx), DOCK_Y = fy(0.665);
const ROW_Y = [0.755, 0.825, 0.895, 0.965].map(fy), ROW_FADE = [1, 0.48, 0.32, 0.2];
const TOKEN = 0.135 * W, PITCH = 0.165 * W;
const $ = id => document.getElementById(id);
// Push saturation so colours pop like the reference art.
const color = c => new THREE.Color().setStyle(PALETTE[c]).offsetHSL(0, 0.12, 0);

const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true });
renderer.setPixelRatio(2); // supersample for crisp cube edges
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 0.1, 300);
camera.position.z = 60;
// Clay look: filmic tone mapping plus a soft studio environment for the clearcoat shine.
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.05;
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45; // reflections on every face, so turned cubes stay shiny
// Strong warm key from above so top faces glow and sides fall darker; cool cyan rim; violet bounce.
const key = new THREE.DirectionalLight(0xfff4e6, 2.4);
key.position.set(-3, 10, 5);
const rim = new THREE.DirectionalLight(0x5fd8ff, 1.6);
rim.position.set(7, 4, -6);
const bounce = new THREE.DirectionalLight(0xd36bff, 0.45);
bounce.position.set(3, -8, 6);
const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x4a2fa8, 0.55);
// Fill from the camera: whatever side of the model you turn toward you stays bright.
const front = new THREE.DirectionalLight(0xffffff, 0.9);
front.position.set(0, 1.5, 10);
scene.add(key, rim, bounce, hemi, front);
const sky = makeBackdrop(W, H);
scene.add(sky);
for (const x of DOCK_X) {
  const slot = art.makeDockRing();
  slot.position.set(x, DOCK_Y, -0.5);
  slot.scale.setScalar(TOKEN / sizeOf(slot));
  scene.add(slot);
}
new ResizeObserver(() => renderer.setSize($('c').clientWidth, $('c').clientHeight, false)).observe($('stage'));
function sizeOf(o) { return new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).x || 1; }

// Sounds: WebAudio so each hit can vary its pitch.
const audio = new AudioContext();
const buffers = {};
for (const n of ['tap', 'bite', 'win'])
  fetch(n + '.wav').then(r => r.arrayBuffer()).then(b => audio.decodeAudioData(b)).then(b => (buffers[n] = b)).catch(() => {});
const music = new Audio('music.wav');
music.loop = true; music.volume = 0.15;
// Storage can be missing or throw (sandboxed frames, private mode): the game must still run.
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
let UFO = Math.min(art.UFO_STYLES.length - 1, +store.get('orbit.ufo') || 0); // saucer style (temporary picker)
let CREW = Math.min(art.CREW_STYLES.length - 1, +store.get('orbit.crew') || 0); // crew character (temporary picker)
let muted = store.get('orbit.mute') === '1', lastBite = 0, biteStep = 0;
function play(name, volume = 0.35, rate = 1) {
  if (muted || !buffers[name]) return;
  const src = audio.createBufferSource(), gain = audio.createGain();
  src.buffer = buffers[name]; src.playbackRate.value = rate; gain.gain.value = volume;
  src.connect(gain).connect(audio.destination); src.start();
}

let level = 0, game, board, mesh, scale, center, clock = 0, yaw, speed = 1, paused = false, state, clearedAt;
let flights = [], carriers = [], effects = [], leaving = [], popping = [], ufos = new Map(), astronautPool = {};
let kick = 0, colorLeft = {}, colorStart = {};
const buzz = ms => navigator.vibrate?.(ms);
const dummy = new THREE.Object3D();
const MAX_CREW = 220;
// Pace: flight seconds, drift speed (world units/s). Calm.
const FLY = [1.8, 2.0], DRIFT = 2.2;
let SIZE = 1.2; // astronaut scale, set per level so crew stand ~1.6 cubes tall
const BEAT = 0.1, LANES = [0, -1, 1, -2, 2], LADDER = [0, 2, 4, 7, 9, 7, 4, 2];
const S = u => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
// Piecewise-linear keyframes: keys(t, [t0, t1...], [v0, v1...]).
const keys = (t, ts, vs) => { let i = 1; while (i < ts.length - 1 && t > ts[i]) i++; const u = Math.min(1, Math.max(0, (t - ts[i - 1]) / (ts[i] - ts[i - 1]))); return vs[i - 1] + (vs[i] - vs[i - 1]) * u; };
// Launch kick, long even cruise, soft brake: distance fraction for time fraction t (continuous speed).
const glide = t => (t < 0.1 ? 0.55 * t + 2.25 * t * t : t < 0.795 ? t - 0.0225 : 0.875 - (1 - t) ** 2 / 0.41) / 0.875;

// Crumbs from mined blocks: one instanced mesh, fixed-size ring buffer.
const CRUMBS = 2400;
const crumbMesh = new THREE.InstancedMesh(art.debrisGeometry?.() ?? new THREE.BoxGeometry(0.25, 0.25, 0.25), art.blockMaterial(), CRUMBS);
crumbMesh.frustumCulled = false;
crumbMesh.position.z = 3;
const crumbs = Array.from({ length: CRUMBS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), born: -9, life: 1, size: 0, spin: 0 }));
let nextCrumb = 0;
dummy.scale.setScalar(0); dummy.updateMatrix(); dummy.scale.setScalar(1);
for (let i = 0; i < CRUMBS; i++) { crumbMesh.setColorAt(i, new THREE.Color()); crumbMesh.setMatrixAt(i, dummy.matrix); }
scene.add(crumbMesh);

// Ring colour: the saucer's own colour, bright; dark colours lift toward white so they still read.
const glowOf = c => { const k = color(c), l = k.getHSL({}).l; return k.lerp(new THREE.Color(0xffffff), Math.max(0, 0.5 - l)).multiplyScalar(1.25); };
function makeSaucer(p, x, y) {
  // 2D painted saucer; its ready ring (shown while it can be tapped) is drawn to match the shape.
  const g = art.makeUFOSprite(color(p.c).getHex(), UFO);
  g.traverse(m => { if (m.material) m.material = m.material.clone(); });
  const ring = g.userData.ring;
  const base = 1.15 / sizeOf(g); // painted saucer fills ~90% of its sprite: enlarge to nearly fill its column
  g.position.set(x, y, 1);
  g.scale.setScalar(base * TOKEN);
  scene.add(g);
  const el = document.createElement('button');
  el.className = 'ufo';
  el.innerHTML = '<span></span>';
  el.style.width = el.style.height = (TOKEN / W * 100) + 'cqw';
  $('labels').append(el);
  return { p, g, el, base, ring, from: g.position.clone(), to: g.position.clone(), moved: -9, fade: 1 };
}
const percent = (el, x, y) => {
  el.style.left = (x / W + 0.5) * 100 + '%';
  el.style.top = (0.5 - y / H) * 100 + '%';
};
function setFade(u, a) {
  if (u.fade === a) return;
  u.fade = a;
  u.g.traverse(m => { if (m.material) m.material.opacity = a * (m.material.userData.o ??= m.material.opacity); });
  u.el.style.opacity = a;
}
function drop(u) {
  scene.remove(u.g); u.el.remove();
  u.g.traverse(m => m.material?.dispose());
}

// One saucer per crew that is docked or in the four visible queue rows.
function arrange(instant) {
  const n = game.lanes.length, wanted = new Map();
  game.lanes.forEach((lane, i) => lane.slice(0, 4).forEach((p, row) =>
    wanted.set(p, { x: (i - (n - 1) / 2) * PITCH, y: ROW_Y[row], lane: i, row })));
  for (const p of game.slots) if (p) wanted.set(p, { x: DOCK_X[p.slot], y: DOCK_Y, lane: -1, row: -1 });
  for (const [p, u] of ufos) if (!wanted.has(p)) {
    ufos.delete(p);
    if (u.docked) { u.leaving = clock; leaving.push(u); play('tap', 0.18, 1.1); buzz(10); hopAway(u.to, p.c); } else drop(u);
  }
  for (const [p, t] of wanted) {
    let u = ufos.get(p);
    if (!u) ufos.set(p, u = makeSaucer(p, t.x, instant ? t.y : t.y - 0.9));
    if (!u.to.equals(new THREE.Vector3(t.x, t.y, 1))) {
      u.from.copy(u.g.position);
      u.to.set(t.x, t.y, 1);
      u.moved = clock;
      u.landed = false; u.beat = undefined;
    }
    u.docked = t.row < 0;
    setFade(u, t.row < 0 ? 1 : ROW_FADE[t.row]);
    u.el.disabled = t.row !== 0;
    u.ready = t.row === 0; // the saucers you can tap glow
    u.el.tabIndex = t.row === 0 ? 0 : -1;
    u.el.onclick = t.row === 0 ? () => deploy(t.lane, u) : null;
  }
}

function deploy(lane, u) {
  if (state !== 'play' || paused) return;
  audio.resume();
  const p = game.deploy(lane);
  if (!p) { u.shake = clock; play('tap', 0.22, 0.65); buzz([18, 35, 18]); return; }
  if (!muted && music.paused) music.play().catch(() => {});
  play('tap', 0.36, 1);
  buzz(8);
  u.tapped = clock;
  tapFx(u.g.position, p.c);
  $('tip').textContent = '';
  arrange();
}

function load(n) {
  level = n;
  store.set('orbit.level', n);
  if (board) scene.remove(board);
  for (const [, u] of ufos) drop(u);
  for (const u of leaving) drop(u);
  for (const f of [...flights, ...carriers]) if (f.man) scene.remove(f.man);
  for (const e of effects) scene.remove(e.o);
  for (const c of crumbs) c.born = -9;
  for (const p of fire) p.born = -9;
  ufos.clear(); flights = []; carriers = []; resetCarry(); effects = []; leaving = []; popping = []; kick = 0;
  const data = LEVELS[n];
  game = createGame(data);
  $('progress').style.transform = 'scaleX(0)';
  const [w, h, d] = data.size;
  center = new THREE.Vector3(w - 1, h - 1, d - 1).multiplyScalar(0.5);
  board = new THREE.Group();
  board.position.copy(BOARD);
  mesh = new THREE.InstancedMesh(art.blockGeometry(), art.blockMaterial(), game.total);
  let i = 0, rx = 0, ry = 0; reach = 1;
  [GW, GH, GD] = data.size; occ = new Uint8Array(GW * GH * GD);
  colorLeft = {};
  for (const a of game.cubes.values()) colorLeft[a.c] = (colorLeft[a.c] ?? 0) + 1;
  colorStart = { ...colorLeft };
  for (const a of game.cubes.values()) {
    a.local = new THREE.Vector3(a.x - center.x, a.y - center.y, center.z - a.z);
    a.index = i++;
    occ[a.x + GW * (a.y + GH * a.z)] = 1;
    rx = Math.max(rx, Math.hypot(a.local.x, a.local.z) + 0.5);
    reach = Math.max(reach, a.local.length());
    ry = Math.max(ry, Math.abs(a.local.y) + 0.5);
    dummy.position.copy(a.local); dummy.scale.setScalar(0); dummy.updateMatrix(); dummy.scale.setScalar(1);
    mesh.setMatrixAt(a.index, dummy.matrix); // hidden until the build-in reaches its layer
    mesh.setColorAt(a.index, color(a.c));
  }
  scale = Math.min(0.42 * W / rx, 0.19 * H / ry);
  SIZE = Math.min(1.3, Math.max(1.05, 3.2 * scale));
  board.scale.setScalar(scale);
  mesh.frustumCulled = false;
  board.add(mesh);
  scene.add(board);
  clock = 0; yaw = -25; pitch = 24; handled = -9; drag = null; paused = false; state = 'intro';
  build.step = Math.min(0.08, 1 / data.size[1]); build.layers = data.size[1]; build.last = -1;
  turn(0);
  arrange(true);
  $('title').textContent = `Sector ${n + 1}`;
  $('tip').textContent = n === 0 ? 'Tap a saucer. Its crew mines blocks of the same colour.' : '';
  $('panel').hidden = true;
  $('stage').classList.remove('won', 'danger');
}

// Level start: the model builds up layer by layer on a beat, each layer dropping in with a pop and a rising note.
function build() {
  const POP = 0.28;
  for (const a of game.cubes.values()) {
    const u = (clock - 0.15 - a.y * build.step) / POP;
    if (u < 0 || u > 1.2) continue;
    const e = Math.min(1, u);
    dummy.position.copy(a.local); dummy.position.y += 2.5 * (1 - e) ** 3;
    dummy.scale.setScalar(keys(e, [0, 0.6, 1], [0.2, 1.15, 1]));
    dummy.updateMatrix();
    mesh.setMatrixAt(a.index, dummy.matrix);
  }
  dummy.scale.setScalar(1);
  mesh.instanceMatrix.needsUpdate = true;
  const layer = Math.floor((clock - 0.15) / build.step);
  if (layer > build.last && layer < build.layers) {
    build.last = layer;
    if (layer % 2 === 0) play('bite', 0.12, 2 ** (LADDER[(layer / 2) % 8] / 12));
  }
  if (clock > 0.15 + build.layers * build.step + POP) { state = 'play'; play('tap', 0.2, 1.3); }
}

// Slow turntable with a gentle top-down tilt, like the reference.
// Drag (or arrow keys) to turn the model any way. It keeps spinning slowly on its own once you let go.
let drag = null, pitch = 24, handled = -9;
const spin = (dx, dy) => { yaw += dx; pitch = Math.max(-80, Math.min(80, pitch + dy)); handled = clock; };
$('c').addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; $('c').setPointerCapture(e.pointerId); });
$('c').addEventListener('pointermove', e => {
  if (!drag) return;
  const k = 360 / $('c').clientWidth; // a full-width drag is one full turn
  spin((e.clientX - drag.x) * k, (e.clientY - drag.y) * k);
  drag.x = e.clientX; drag.y = e.clientY;
});
for (const ev of ['pointerup', 'pointercancel']) $('c').addEventListener(ev, () => { drag = null; });
addEventListener('keydown', e => {
  const d = { ArrowLeft: [-15, 0], ArrowRight: [15, 0], ArrowUp: [0, -15], ArrowDown: [0, 15] }[e.key];
  if (d && state !== 'won') { spin(...d); e.preventDefault(); }
});
function turn(dt) {
  if (!drag && clock - handled > 1.2) yaw += dt * 7; // slow turn, so targets stay on the visible side during a flight
  const deg = THREE.MathUtils.degToRad;
  board.rotation.set(deg(pitch + 4 * Math.sin(clock * 0.4)), deg(yaw), 0, 'XYZ');
  // Each bite gives the model a tiny squash, so mining feels physical.
  kick *= Math.exp(-dt * 14);
  board.scale.setScalar(scale * (1 + kick));
  board.updateMatrixWorld();
}

const worldOf = (a, out = new THREE.Vector3()) => out.copy(a.local).applyMatrix4(board.matrixWorld);

// Each docked saucer launches on a steady beat: up to five lanes while its crew is big,
// tapering to one lane at the end. Empty beats still advance, so launches never bunch up.
function dispatch(p) {
  const u = ufos.get(p);
  if (clock - u.moved < THRUST) return;
  u.beat ??= u.moved + THRUST;
  while (u.beat <= clock) { launch(p, u, u.beat); u.beat += BEAT; }
}
function launch(p, u, born) {
  const source = u.to.clone().add(new THREE.Vector3(0, TOKEN * 0.2, 0.5));
  const v = new THREE.Vector3(), lanes = Math.min(5, Math.ceil((p.n - p.flying) / 3));
  for (let j = 0; j < lanes; j++) {
    // Prefer cubes near the last grab, so the stream keeps one shared curve.
    const a = game.claim(p, a => {
      worldOf(a, v);
      // Prefer cubes on the camera side whose open face points at us; a little jitter spreads the crew along the edge.
      // Outer shell first: cubes with an open face toward the camera, many open faces, and far from the
      // model's centre. Cubes facing away are a last resort. A little jitter spreads the crew along the edge.
      const facing = openFace(a);
      return -v.z * 2 + v.y * 0.45 + Math.abs(v.x - source.x) * 0.4 + 3 * (1 - facing) + (facing < 0.25 ? 20 : 0)
        - 0.8 * openCount - 2.5 * a.local.length() / reach + Math.random() * 0.6;
    });
    if (!a) return;
    const nLocal = new THREE.Vector3(); openFace(a, nLocal);
    // Crew launching on the same beat leave from across the hull, not one point.
    const from = source.clone(); from.x += (j - (lanes - 1) / 2) * 0.18 * TOKEN;
    let man = null;
    if (flights.length + carriers.length < MAX_CREW) {
      man = (astronautPool[p.c] ??= []).pop() ?? art.makeAstronaut(color(p.c).getHex(), CREW);
      man.userData.base ??= 0.5 / new THREE.Box3().setFromObject(man).getSize(new THREE.Vector3()).y;
      man.scale.setScalar(man.userData.base * SIZE);
      man.position.copy(from);
      man.visible = false;
      scene.add(man);
    }
    const d = Math.hypot(v.x - source.x, v.y - source.y);
    flights.push({ p, a, man, source: from, born, nLocal, lane: LANES[j], duration: Math.min(FLY[1], Math.max(FLY[0], FLY[0] - 0.04 + 0.02 * d)) });
    if (p.slot < 0) { arrange(); return; } // last one out: the saucer leaves now
  }
}

const sparkGeo = new THREE.OctahedronGeometry(0.12, 0);
const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfff4c0 });
const crumbColor = new THREE.Color(), chipLight = new THREE.Color(0xfff1c2);
function contact(f, vel) {
  const at = worldOf(f.a);
  // A few crumbs chip off; without a visible astronaut the whole block bursts.
  crumbColor.setStyle(PALETTE[f.a.c]).lerp(chipLight, 0.2);
  for (let k = f.man ? 4 : 0; k < 7; k++) { // 3 chips when grabbed, 7 when it bursts
    const c = crumbs[nextCrumb];
    crumbMesh.setColorAt(nextCrumb, crumbColor);
    nextCrumb = (nextCrumb + 1) % CRUMBS;
    c.p.copy(at).add(new THREE.Vector3((Math.random() - 0.5) * scale, (Math.random() - 0.5) * scale, 0));
    c.v.set((Math.random() - 0.5) * 3, 0.5 + Math.random() * 1.3, 0);
    c.born = clock; c.life = 0.28 + Math.random() * 0.16; c.size = scale * (0.35 + Math.random() * 0.3); c.spin = Math.random() * 6;
  }
  crumbMesh.instanceColor.needsUpdate = true;
  kick = Math.min(0.008, kick + 0.002);
  if (--colorLeft[f.a.c] === 0 && colorStart[f.a.c] >= 40) praise();
  const slot = f.man ? freeCarry.pop() : undefined;
  if (slot === undefined) popping.push({ a: f.a, born: clock }); // swells and breaks in place
  else {
    // The astronaut grabs the block and jets off to the nearest side of the screen.
    dummy.position.set(0, 0, 0); dummy.scale.setScalar(0); dummy.updateMatrix(); dummy.scale.setScalar(1);
    mesh.setMatrixAt(f.a.index, dummy.matrix);
    mesh.instanceMatrix.needsUpdate = true;
    carryMesh.setColorAt(slot, color(f.a.c));
    carryMesh.instanceColor.needsUpdate = true;
    f.side = Math.abs(at.x - BOARD.x) > 0.05 ? Math.sign(at.x - BOARD.x) : (f.a.index % 2 ? 1 : -1);
    f.slot = slot;
    f.left = clock;
    art.setAstronautCarrying(f.man, true);
    f.P = at.clone(); f.dir = vel.setZ(0).normalize(); f.grip = f.man.position.clone(); f.B = scale; f.M = null;
    f.cubeQ = board.quaternion.clone();
    carriers.push(f);
  }
  occ[f.a.x + GW * (f.a.y + GH * f.a.z)] = 0;
  if (game.mine(f.p, f.a)) arrange();
  $('progress').style.transform = `scaleX(${1 - game.cubes.size / game.total})`;
  // Bites play on a beat and climb a pentatonic ladder; a pause starts the tune again.
  const now = performance.now();
  if (now - lastBite > 150) { if (now - lastBite > 640) biteStep = 0; lastBite = now; play('bite', 0.2, 2 ** (LADDER[biteStep++ % 8] / 12)); }
}

const lampHi = new THREE.Color(0xfff09a);
const ringGeo = new THREE.RingGeometry(0.42, 0.5, 40);
// Expanding flat ring, squashed into an ellipse so it reads as lying in the dock plane.
function ring(at, col, from, to, dur, squash = 0.45, z = 0.6) {
  const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, userData: { own: true } }));
  m.position.copy(at).z += z;
  scene.add(m);
  effects.push({ o: m, born: clock, dur, fn: (o, t) => { const r = TOKEN * (from + (to - from) * (1 - (1 - t) ** 3)); o.scale.set(r, r * squash, 1); o.material.opacity = (1 - t) ** 2; } });
}
function shockwave(at, c) { ring(at, color(c).lerp(new THREE.Color(0xffffff), 0.4), 0.8, 2.2, 0.4); }
// Little stars flying out of a point.
function sparks(at, n, speed, c, dur = 0.5, size = 1.6, lift = 0.6) {
  const mat = new THREE.MeshBasicMaterial({ color: color(c).lerp(new THREE.Color(0xffffff), 0.5), userData: { own: true } });
  for (let k = 0; k < n; k++) {
    const s = new THREE.Mesh(sparkGeo, k % 2 ? sparkMat : mat), a = (k / n) * Math.PI * 2 + Math.random() * 0.3;
    const v = new THREE.Vector3(Math.cos(a), Math.sin(a) * 0.8 + lift, 0).multiplyScalar(speed * (0.8 + 0.4 * Math.random()));
    s.position.copy(at).z += 1;
    scene.add(s);
    effects.push({ o: s, born: clock, dur, fn: (o, t) => { o.position.addScaledVector(v, 0.016 * (1 - t)); o.rotation.z += 0.2; o.scale.setScalar(size * (1 - t)); } });
  }
}
// Tap: a quick cyan ripple and a pinch of sparkles.
function tapFx(at, c) { ring(at, 0x80f6ff, 0.5, 1.5, 0.28, 0.5, 0.8); sparks(at, 6, 1.4, c, 0.32, 1.0, 0.3); }
// Landing: colour shockwave, a wider white echo, and low dust sparks.
function landFx(at, c) {
  shockwave(at, c);
  setTimeout(() => ring(at, 0xffffff, 1, 2.8, 0.45, 0.4, 0.5), 60);
  sparks(at, 8, 1.6, c, 0.36, 0.9, -0.2);
}
// Completion: a soft ring in the saucer's colour, then it flies off the nearer side.
const HOP = 0.85;
const THRUST = 0.42; // seconds for a tapped rocket to fly up to its dock
// Rocket flames: an ignition burst when lit, then a fast flicker; a trail of glowing embers while the rocket moves.
const emberGeo = new THREE.CircleGeometry(0.1, 12), exhaustAt = new THREE.Vector3();
function rocketFire(u, moving) {
  const f = u.g.userData.fire;
  f.visible = true;
  const ig = clock - (u.lit ??= clock), burst = keys(ig, [0, 0.07, 0.2], [0.2, 1.6, 1]);
  f.children.forEach((m, i) => {
    const w = 1 + 0.2 * Math.sin(clock * 37 + i * 1.9) + 0.12 * Math.sin(clock * 59 + i * 3.1) + (moving ? 0.35 : 0);
    m.scale.set(burst * (1 + 0.06 * Math.sin(clock * 43 + i)), burst * w, burst);
  });
  if (!moving || clock - (u.puffed ?? -9) < 0.016) return;
  u.puffed = clock;
  f.children[0].getWorldPosition(exhaustAt);
  const a = u.g.rotation.z, dir = new THREE.Vector3(Math.sin(a), -Math.cos(a), 0);
  const side = new THREE.Vector3(-dir.y, dir.x, 0).multiplyScalar((Math.random() - 0.5) * 0.12);
  // Embers in the rocket's own colour: white-hot, then the bright colour, then the colour.
  const hot = glowOf(u.p.c), EMBER = u.embers ??= [new THREE.Color(0xffffff), hot.clone().lerp(new THREE.Color(0xffffff), 0.4), hot, color(u.p.c)];
  const m = new THREE.Mesh(emberGeo, new THREE.MeshBasicMaterial({ color: EMBER[0].clone(), transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, toneMapped: false, userData: { own: true } }));
  m.position.copy(exhaustAt).addScaledVector(dir, 0.12).add(side); m.position.z += 0.3;
  scene.add(m);
  const v = dir.clone().multiplyScalar(1.6 + Math.random()).add(side.multiplyScalar(4)), size = 0.8 + Math.random() * 0.6;
  effects.push({ o: m, born: clock, dur: 0.38, fn: (o, t) => {
    o.position.addScaledVector(v, 0.016 * (1 - t * 0.6));
    const c = Math.min(2.999, t * 3);
    o.material.color.copy(EMBER[c | 0]).lerp(EMBER[(c | 0) + 1], c % 1);
    o.scale.setScalar(size * (0.6 + t) * (1 - t * t)); o.material.opacity = 1 - t * t;
  } });
}
function hopAway(at, c) { ring(at, color(c).lerp(new THREE.Color(0xffffff), 0.6), 0.5, 1.2, 0.4, 0.4, 0.4); }
// Praise only for a nice moment: a whole colour wiped off the model.
function praise() {
  const el = $('praise');
  el.textContent = ['Great!', 'Awesome!', 'Stellar!', 'Cosmic!'][Math.floor(Math.random() * 4)];
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  play('win', 0.18, 1.5);
}

// Carried blocks and jetpack fire, each one instanced mesh.
const carryMesh = new THREE.InstancedMesh(art.blockGeometry(), art.blockMaterial(), MAX_CREW);
carryMesh.frustumCulled = false;
const freeCarry = [];
for (let i = 0; i < MAX_CREW; i++) { freeCarry.push(i); carryMesh.setColorAt(i, new THREE.Color()); }
// Embers take the suit's fire colour: hot and pale at the nozzle, cooling to the pure colour.
const fireDefault = new THREE.Color(0xff7a2e), white = new THREE.Color(0xffffff), hold = new THREE.Vector3();
const FIRE = 2400, fire = Array.from({ length: FIRE }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), born: -9, life: 1, size: 0, c: new THREE.Color() }));
const fireMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.06, 1),
  new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }), FIRE);
fireMesh.frustumCulled = false;
for (let i = 0; i < FIRE; i++) fireMesh.setColorAt(i, new THREE.Color());
{
  dummy.scale.setScalar(0); dummy.updateMatrix(); dummy.scale.setScalar(1);
  for (let i = 0; i < MAX_CREW; i++) carryMesh.setMatrixAt(i, dummy.matrix);
  for (let i = 0; i < FIRE; i++) fireMesh.setMatrixAt(i, dummy.matrix);
}
scene.add(carryMesh, fireMesh);
let nextFire = 0;
// The visor faces the camera; the body leans up to ~50 degrees toward travel, and the flame
// turns the rest of the way so it always points straight back.
function face(m, dir, k, roll = 0) {
  const full = Math.atan2(-dir.x, dir.y), lean = Math.max(-0.9, Math.min(0.9, full));
  m.rotation.set(0, 0, m.rotation.z + (lean + roll - m.rotation.z) * k);
  const flame = m.getObjectByName('flame');
  if (flame) flame.rotation.z = full - m.rotation.z;
  (m.userData.dir ??= new THREE.Vector3()).copy(dir);
}
const tmpQ = new THREE.Quaternion(), spinAxis = new THREE.Vector3(1, 2, 1).normalize(), emberColor = new THREE.Color(), nozzle = new THREE.Vector3();
// Emit embers from behind the backpack; power scales the flame and the spray.
function jet(man, power, perSecond, dt) {
  const flame = man.getObjectByName('flame');
  if (flame) flame.scale.set(1.7, power * (1 + 0.07 * Math.sin(clock * 70 + man.id)), 1.7);
  if (Math.random() > perSecond * dt) return;
  nozzle.copy(man.userData.dir ?? up).negate(); // embers stream straight back from the travel direction
  const p = fire[nextFire];
  nextFire = (nextFire + 1) % FIRE;
  p.p.copy(man.position).addScaledVector(nozzle, 0.15 * man.scale.x / man.userData.base);
  p.p.z += 0.3;
  p.v.copy(nozzle).multiplyScalar(1.2 + power).add(new THREE.Vector3((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, 0));
  p.c.copy(man.userData.fireColor ?? fireDefault);
  p.born = clock; p.life = 0.22 + Math.random() * 0.15; p.size = 0.55 + power * 0.25;
}

// Glide: one shared bend per dock; lanes fan out mid-flight and meet again at the cube (side unused now).
const glideOff = (f, s, b, o) => o.set(-0.42 * Math.sign(f.source.x) + 0.44 * f.lane * S(s / 0.16) * (1 - S((s - 0.62) / 0.38)), 0.32 * b, 2.1 * b);
// Pluck, always outside the cube's open face (n = world normal, e = cube edge): stand just off the face,
// then lift the cube out along it while the astronaut moves in to hold it.
const PLUCK = { dur: 0.4, spin: 1,
  stand: (e, n, o) => o.copy(n).multiplyScalar(0.5 * e + 0.3).add(arc.set(0, 0.15, 0)),
  lift: (e, n, o) => o.copy(n).multiplyScalar(0.5 * e + 0.55).add(arc.set(0, 0.2, 0)) };
const FACES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], faceW = new THREE.Vector3();
// The open (uncovered) face of a cube that points most toward the camera, as a local normal in `out`.
// Returns how much it faces the camera (-1..1). Crews only ever approach and grab through this face.
let openCount = 0, reach = 1; // open faces of the last cube checked; model radius in cube units
let occ = new Uint8Array(1), GW = 1, GH = 1, GD = 1; // which grid cells still hold a cube
const inGrid = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < GW && y < GH && z < GD;
const filled = (x, y, z) => inGrid(x, y, z) && occ[x + GW * (y + GH * z)] === 1;
// Is the straight line from this face out of the model free of cubes? Only then can a crew reach it from outside.
function clearOut(a, dx, dy, dz) {
  for (let x = a.x + dx, y = a.y + dy, z = a.z + dz; inGrid(x, y, z); x += dx, y += dy, z += dz)
    if (occ[x + GW * (y + GH * z)]) return false;
  return true;
}
function openFace(a, out) {
  let best = -9;
  openCount = 0;
  for (const [dx, dy, dz] of FACES) {
    if (filled(a.x + dx, a.y + dy, a.z + dz)) continue;
    openCount++;
    faceW.set(dx, dy, -dz).applyQuaternion(board.quaternion);
    // A face with no clear way out (a pocket inside the model) is a last resort.
    const score = faceW.z - (clearOut(a, dx, dy, dz) ? 0 : 3);
    if (score > best) { best = score; out?.set(dx, dy, -dz); }
  }
  return best;
}
const standV = new THREE.Vector3(), liftV = new THREE.Vector3();
function pathAt(f, s, age, out) {
  out.copy(f.source).lerp(target, s).add(glideOff(f, s, Math.sin(Math.PI * s), arc));
  // Swing out along the open face before closing in, so the last stretch comes straight in from outside.
  return f.n ? out.addScaledVector(f.n, 1.1 * S(s / 0.5) * (1 - S((s - 0.55) / 0.45))) : out;
}
const up = new THREE.Vector3(0, 1, 0), target = new THREE.Vector3(), delta = new THREE.Vector3(), tangent = new THREE.Vector3(), arc = new THREE.Vector3();
function step(dt) {
  clock += dt;
  if (state !== 'won') turn(dt);
  if (state === 'intro') build();
  for (let i = flights.length - 1; i >= 0; i--) {
    const f = flights[i], age = clock - f.born, t = Math.max(0, age / f.duration);
    // Fly to the grab spot just outside the cube's open face; it turns with the model, so recompute every frame.
    f.n = (f.n ?? new THREE.Vector3()).copy(f.nLocal).applyQuaternion(board.quaternion);
    worldOf(f.a, target).add(PLUCK.stand(scale, f.n, standV));
    if (t >= 1) {
      if (f.man) pathAt(f, 1, age, f.man.position);
      flights.splice(i, 1); contact(f, (f.dir ?? new THREE.Vector3(0, 1, 0)).clone()); continue;
    }
    if (!f.man) continue;
    f.man.visible = true;
    const s = glide(t);
    pathAt(f, Math.min(1, s + 0.002), age, tangent);
    pathAt(f, Math.max(0, s - 0.002), age, delta);
    tangent.sub(delta).setZ(0);
    if (tangent.lengthSq() > 1e-8) f.dir = tangent.normalize().clone();
    pathAt(f, s, age, f.man.position);
    f.man.position.y += 0.035 * Math.sin(2 * Math.PI * age / 0.68) * Math.sin(Math.PI * s); // weightless bob
    face(f.man, f.dir, 1, 0.12 * Math.sin(2 * Math.PI * age / 0.84) * Math.sin(Math.PI * s)); // lazy roll
    jet(f.man, keys(t, [0, 0.1, 0.3, 0.795, 1], [1, 2.4, 1.2, 0.9, 0.32]), 0, dt); // flame only; sparks are for the trip out
  }
  // Carriers: the chosen grab brings the cube into the astronaut's hands, then they drift off to the side.
  for (let i = carriers.length - 1; i >= 0; i--) {
    const f = carriers[i], age = clock - f.left, m = f.man, small = Math.min(0.7 * f.B, 0.2 * SIZE);
    hold.copy(art.HOLD_POINT).multiplyScalar(m.scale.x).applyQuaternion(m.quaternion); // between the hands
    let size;
    const G = PLUCK;
    if (age < G.dur) {
      // Pluck: the cube is lifted out along its open face and the astronaut moves in to hold it.
      const u = age / G.dur;
      dummy.position.copy(f.P).lerp(delta.copy(f.P).add(G.lift(f.B, f.n, liftV)), S(u));
      m.position.copy(f.grip).lerp(delta.copy(f.P).add(G.lift(f.B, f.n, liftV)).sub(hold), S(u));
      f.cubeQ.multiply(tmpQ.setFromAxisAngle(spinAxis, f.side * G.spin * 6 * dt * Math.sin(Math.PI * u)));
      size = f.B + (small - f.B) * S(u);
      jet(m, 0.32, 0, dt);
    } else {
      if (!f.M) { f.M = m.position.clone(); f.R = Math.max(0.5, Math.abs(5.1 * f.side - f.M.x)); f.h = Math.min(0.3, f.R / DRIFT); }
      const e = age - G.dur;
      const q = Math.min(1, e < f.h ? DRIFT * e * e / (2 * f.h * f.R) : (e - f.h / 2) * DRIFT / f.R);
      if (q >= 1) {
        scene.remove(m); art.setAstronautCarrying(m, false); astronautPool[f.p.c].push(m); m.scale.setScalar(m.userData.base * SIZE);
        dummy.position.set(0, 0, 0); dummy.scale.setScalar(0); dummy.updateMatrix(); dummy.scale.setScalar(1);
        carryMesh.setMatrixAt(f.slot, dummy.matrix); freeCarry.push(f.slot);
        carriers.splice(i, 1); continue;
      }
      m.position.set(f.M.x + (5.1 * f.side - f.M.x) * q, f.M.y + 0.42 * q + 0.1 * Math.sin(Math.PI * q), f.M.z);
      face(m, tangent.set(f.side, 0.42 / f.R + 0.3 * Math.cos(Math.PI * q) / f.R, 0).normalize(), Math.min(1, dt * 6));
      // Shrink a little as they leave the screen edge instead of popping out.
      const shrink = 1 - 0.28 * S((Math.abs(m.position.x) - 4.15) / 0.7);
      m.scale.setScalar(m.userData.base * SIZE * shrink);
      size = small * shrink;
      dummy.position.copy(hold).add(m.position); // held in both hands
      f.cubeQ.multiply(tmpQ.setFromAxisAngle(spinAxis, f.side * 0.84 * dt));
      jet(m, keys(e, [0, 0.22, 0.4], [0.32, 1.45, 1]), e < 0.22 ? 16 : 9, dt); // flame and spark trail with the cube
    }
    dummy.quaternion.copy(f.cubeQ);
    dummy.scale.setScalar(size);
    dummy.updateMatrix();
    dummy.quaternion.identity(); dummy.scale.setScalar(1);
    carryMesh.setMatrixAt(f.slot, dummy.matrix);
  }
  carryMesh.instanceMatrix.needsUpdate = true;
  // Jetpack fire: additive embers that cool from yellow to red and shrink.
  for (let i = 0; i < FIRE; i++) {
    const p = fire[i], t = (clock - p.born) / p.life;
    if (t < 0 || t >= 1) { if (p.size) { p.size = 0; dummy.position.set(0, 0, 0); dummy.scale.setScalar(0); dummy.updateMatrix(); fireMesh.setMatrixAt(i, dummy.matrix); } continue; }
    p.p.addScaledVector(p.v, dt);
    dummy.position.copy(p.p);
    dummy.scale.setScalar(p.size * (1 - t * 0.8));
    dummy.updateMatrix();
    fireMesh.setMatrixAt(i, dummy.matrix);
    fireMesh.setColorAt(i, emberColor.copy(p.c).lerp(white, 0.45 * (1 - t) ** 2).multiplyScalar(0.6 * (1 - t)));
  }
  dummy.scale.setScalar(1);
  fireMesh.instanceMatrix.needsUpdate = true;
  fireMesh.instanceColor.needsUpdate = true;
  for (let i = effects.length - 1; i >= 0; i--) {
    const e = effects[i], t = (clock - e.born) / e.dur;
    if (t >= 1) { scene.remove(e.o); e.o.material?.userData.own && e.o.material.dispose(); effects.splice(i, 1); }
    else e.fn(e.o, t);
  }
  for (let i = popping.length - 1; i >= 0; i--) {
    const b = popping[i], t = Math.min(1, (clock - b.born) / 0.16);
    dummy.position.copy(b.a.local).addScaledVector(b.a.local.clone().normalize(), 0.5 * t);
    dummy.scale.setScalar((1 + 0.55 * t) * (1 - t * t * t));
    dummy.updateMatrix();
    mesh.setMatrixAt(b.a.index, dummy.matrix);
    if (t >= 1) popping.splice(i, 1);
  }
  dummy.scale.setScalar(1);
  if (popping.length || mesh.userData.dirty) mesh.instanceMatrix.needsUpdate = true;
  mesh.userData.dirty = popping.length > 0;
  for (let i = 0; i < CRUMBS; i++) {
    const c = crumbs[i], t = (clock - c.born) / c.life;
    if (t < 0 || t >= 1) { if (c.size) { c.size = 0; dummy.position.set(0, 0, 0); dummy.scale.setScalar(0); dummy.updateMatrix(); crumbMesh.setMatrixAt(i, dummy.matrix); } continue; }
    c.v.y -= 9 * dt;
    c.p.addScaledVector(c.v, dt);
    dummy.position.copy(c.p);
    dummy.rotation.set(c.spin * t, c.spin * t * 0.7, 0);
    dummy.scale.setScalar(c.size * (1 - t * t));
    dummy.updateMatrix();
    crumbMesh.setMatrixAt(i, dummy.matrix);
  }
  dummy.rotation.set(0, 0, 0);
  crumbMesh.instanceMatrix.needsUpdate = true;
  for (const [p, u] of ufos) {
    // Rockets fly straight to the dock: ease in like thrust, ease out to park, nose leaning toward the dock.
    // Queue shuffles just glide. No hop arc.
    const dur = u.docked ? THRUST : 0.19, t = Math.min(1, (clock - u.moved) / dur), k = t * t * (3 - 2 * t);
    u.g.position.lerpVectors(u.from, u.to, k);
    const dx = u.to.x - u.from.x, dy = u.to.y - u.from.y;
    u.g.rotation.z = u.docked && t < 1 ? -Math.atan2(dx, Math.max(0.3, dy)) * 0.7 * Math.sin(Math.PI * t) : 0;
    // Squash-and-pop as a saucer lands in its dock, with a shockwave ring.
    if (u.docked && t >= 1 && !u.landed) { u.landed = clock; landFx(u.to, p.c); play('tap', 0.16, 1.9); buzz(6); }
    // Press on tap, then a squash-settle on landing.
    const ta = u.tapped ? clock - u.tapped : 9, press = ta < 0.045 ? S(ta / 0.045) : 1 - S((ta - 0.045) / 0.075);
    const la = u.landed ? clock - u.landed : 9;
    const sx = 1 + 0.06 * press, sy = 1 - 0.06 * press; // a light press on tap, no landing squash
    u.g.scale.set(u.base * TOKEN * sx, u.base * TOKEN * sy, u.base * TOKEN);
    if (u.landed) {
      u.g.position.y += 0.045 * Math.sin(2 * Math.PI * la / 1.6); // idle hover while the crew works
      u.lamp ??= u.g.children.find(m => m.material?.color?.getHex() === 0xffe14a)?.material;
      u.lamp?.color.setHex(0xffc21a).lerp(lampHi, 0.5 + 0.5 * Math.sin(2 * Math.PI * la / 0.8));
    }
    u.ring.visible = !!u.ready; // steady glow, no pulsing
    if (u.docked) rocketFire(u, t < 1); else { u.g.userData.fire.visible = false; u.lit = undefined; } // flames light up once tapped
    if (u.shake && clock - u.shake < 0.24) { const k = (clock - u.shake) / 0.24; u.g.position.x += 0.075 * Math.sin(6 * Math.PI * k) * (1 - k); }
    percent(u.el, u.g.position.x, u.g.position.y - TOKEN * art.UFO_LABEL[UFO]); // number position depends on the design
    // The number pops each time a block is mined.
    // Counts crew still aboard, so it drops the moment each astronaut launches.
    const aboard = p.n - p.flying;
    if (u.shown !== aboard) { if (u.shown !== undefined) u.bumped = clock; u.shown = aboard; u.el.firstChild.textContent = aboard; }
    const bump = u.bumped ? keys(clock - u.bumped, [0, 0.032, 0.078], [0, 0.16, 0]) : 0;
    u.el.style.transform = `translate(-50%,-50%) scale(${sx + bump})`;
    u.el.setAttribute('aria-label', `${aboard} crew, colour ${p.c}`);
  }
  // A finished saucer hops and slides away to its side.
  for (let i = leaving.length - 1; i >= 0; i--) {
    const u = leaving[i], a = clock - u.leaving;
    if (a >= HOP) { drop(u); leaving.splice(i, 1); continue; }
    // Done: turn nose-first toward the nearer side and fly fully off screen, picking up speed.
    const t = a / HOP, side = u.to.x < BOARD.x ? -1 : 1;
    u.g.position.set(u.to.x + side * 8 * t * t, u.to.y + 0.25 * Math.sin(Math.PI * Math.min(1, t * 1.5)), u.to.z);
    u.g.rotation.set(0, 0, -side * (Math.PI / 2) * S(t / 0.35));
    rocketFire(u, true);
    u.el.firstChild.textContent = '0';
    percent(u.el, u.g.position.x, u.g.position.y);
    u.el.style.opacity = 1 - S(a / 0.2);
  }
  if (state === 'clearing' && clock - clearedAt > 1.4) return finish();
  if (state !== 'play') return;
  if (!game.cubes.size) { state = 'clearing'; clearedAt = clock; play('win', 0.5); return; }
  $('stage').classList.toggle('danger', game.slots.filter(Boolean).length >= 4);
  for (const p of game.slots) if (p) dispatch(p);
  if (!flights.length && game.blocked() && game.slots.every(p => clock - ufos.get(p).moved >= 0.19)) stuck();
}

function panel(title, buttons, extra = '') {
  $('panel').innerHTML = extra + `<h1>${title}</h1>`;
  for (const [text, fn, alt] of buttons) {
    const b = document.createElement('button');
    b.textContent = text; b.onclick = fn;
    if (alt) b.className = 'alt';
    $('panel').append(b);
  }
  $('panel').hidden = false;
  $('panel').querySelector('button').focus();
}
function confetti() {
  let s = '<div class="confetti" aria-hidden="true">';
  for (let i = 0; i < 70; i++)
    s += `<i style="left:${Math.random() * 100}%;background:${PALETTE[[17, 5, 20, 13, 11, 6, 14][i % 7]]};animation-delay:${-Math.random() * 3}s;animation-duration:${2.4 + Math.random() * 2}s;--r:${Math.random() * 720 - 360}deg"></i>`;
  return s + '</div>';
}
function finish() {
  state = 'won';
  $('stage').classList.add('won');
  const last = level === LEVELS.length - 1;
  panel(`<small>Sector ${level + 1}</small>${last ? 'All clear!' : 'Excellent!'}`, [
    [last ? 'Play again' : 'Next sector', () => load(last ? 0 : level + 1)],
    ['Replay', () => load(level), true]], confetti());
}
function stuck() {
  state = 'stuck';
  panel('Docks full', [
    ['Rescue', () => { game.rescue(); state = 'play'; $('panel').hidden = true; arrange(); }],
    ['Restart', () => load(level), true]]);
}
function pauseMenu() {
  if (state !== 'play') return;
  paused = true;
  const resume = () => { paused = false; $('panel').hidden = true; };
  panel('Paused', [
    ['Resume', resume],
    ['Restart', () => load(level), true],
    [muted ? 'Sound: off' : 'Sound: on', () => {
      muted = !muted; store.set('orbit.mute', muted ? '1' : '0');
      if (muted) music.pause(); else music.play().catch(() => {});
      pauseMenu();
    }, true],
    ...LEVELS.map((l, i) => [`Sector ${i + 1}`, () => load(i), true])]);
}
$('pause').onclick = pauseMenu;
$('speed').onclick = () => {
  speed = 3 - speed;
  $('speed').classList.toggle('on', speed === 2);
  $('speed').setAttribute('aria-pressed', speed === 2);
};
addEventListener('keydown', e => {
  if (e.key === 'Escape') paused ? (paused = false, $('panel').hidden = true) : pauseMenu();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { pauseMenu(); music.pause(); }
});

const wanted = +(new URLSearchParams(location.search).get('level') ?? NaN) - 1;
const saved = +store.get('orbit.level') || 0;
load(LEVELS[wanted] ? wanted : LEVELS[saved] ? saved : 0);

let last = performance.now();
renderer.setAnimationLoop(now => {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!paused) step(dt * speed);
  sky.userData.update?.(now / 1000);
  art.tickAstronauts?.(clock);
  renderer.render(scene, camera);
});
// Temporary picker: saucer style. Remove once confirmed.
function picker(id, names, get, set) {
  names.forEach((name, i) => {
    const b = document.createElement('button');
    b.textContent = name;
    b.setAttribute('aria-pressed', i === get());
    b.onclick = () => {
      set(i);
      for (const c of $(id).querySelectorAll('button')) c.setAttribute('aria-pressed', c === b);
      load(level); // rebuild the rockets in the new style
    };
    $(id).append(b);
  });
}
picker('saucers', art.UFO_STYLES, () => UFO, i => { UFO = i; store.set('orbit.ufo', i); });
picker('crews', art.CREW_STYLES, () => CREW, i => { CREW = i; store.set('orbit.crew', i); astronautPool = {}; });
window.__orbit = { get game() { return game; }, get crew() { return { flights, carriers }; }, get state() { return state; }, step, load, render: () => renderer.render(scene, camera) };
function resetCarry() {
  freeCarry.length = 0;
  dummy.scale.setScalar(0); dummy.updateMatrix(); dummy.scale.setScalar(1);
  for (let i = 0; i < MAX_CREW; i++) { freeCarry.push(i); carryMesh.setMatrixAt(i, dummy.matrix); }
  carryMesh.instanceMatrix.needsUpdate = true;
}
