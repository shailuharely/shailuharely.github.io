import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import levels from './levels.js';
import { create, step, launch, load, track, CAP, LOOP, SPACING, SPEED, WIND, PITCH, stopAt } from './logic.js';
import { woundTexture, plyTexture } from './textures.js';
import { createThread } from './styles.js';
import { hop, FLIGHT, smooth } from './jumps.js';

const W = 941, H = 1672;
const COLORS = [0x14c8f0, 0x0a55f5, 0xf01838, 0xffc414, 0xff86d4, 0x9430ee, 0xff8200, 0x48d40c];
const $ = id => document.getElementById(id);
// 9x11 logic grid -> screen pixels
const cellX = x => 470 + (x - 4) * 72, cellY = y => 595 - (y - 5) * 62;
const loopX = x => 470 + (x - 4) * 72.9, loopY = y => 595 - (y - 5) * 63.1; // centre line of the belt
const pixel = ([x, y]) => x === 0 || x === 8 || y === 0 || y === 10 ? [loopX(x), loopY(y)] : [cellX(x), cellY(y)];
const laneX = (i, n) => 470 + (i - (n - 1) / 2) * 192;
const QUEUE_HEAD = 520, QUEUE_PITCH = 46;
const SPOOL_SIZE = 0.9; // on the belts, travelling or filling // spools wait on the feeder, ending here, before hopping to the belt

// ---------- renderer and light ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true });
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.NoToneMapping;
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.35;
const camera = new THREE.OrthographicCamera(0, W, H, 0, 1, 2500);
camera.position.z = 1000;
scene.add(new THREE.HemisphereLight(0xffffff, 0x5d5f86, 1.35));
const sun = new THREE.DirectionalLight(0xfff4e6, 2.3);
sun.position.set(W / 2 - 260, H / 2 + 760, 720);
sun.target.position.set(W / 2, H / 2, 0);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.radius = 5;
sun.shadow.bias = -0.0008;
sun.shadow.normalBias = 1.5;
Object.assign(sun.shadow.camera, { left: -720, right: 720, top: 1000, bottom: -1000, near: 1, far: 2600 });
scene.add(sun, sun.target);
const back = new THREE.DirectionalLight(0xb9c8ff, 0.7); // cool back light on glossy edges
back.position.set(1, -0.4, 0.6);
scene.add(back);

function fit() {
  const s = Math.min(innerWidth / W, innerHeight / H);
  $('stage').style.transform = `translate(${(innerWidth - W * s) / 2}px,${(innerHeight - H * s) / 2}px) scale(${s})`;
  renderer.setPixelRatio(Math.min(1.5, Math.max(1, s * devicePixelRatio * 1.3)));
  renderer.setSize(W, H, false);
}
addEventListener('resize', fit);
fit();

const loader = new THREE.TextureLoader();
const [bg, knit] = await Promise.all(['art/bg.png', 'art/knit.png'].map(u => loader.loadAsync(u)));
bg.colorSpace = knit.colorSpace = THREE.SRGBColorSpace;
knit.wrapS = knit.wrapT = THREE.RepeatWrapping;
// the knit art is mid grey, which muddies every colour; lift it into a light range
const canvas = Object.assign(document.createElement('canvas'), { width: 512, height: 512 });
const g2d = canvas.getContext('2d');
g2d.filter = 'blur(0.6px)';
g2d.drawImage(knit.image, 0, 0, 512, 512);
const pixels = g2d.getImageData(0, 0, 512, 512), px8 = pixels.data;
let low = 255, high = 0;
for (let i = 0; i < px8.length; i += 4) { low = Math.min(low, px8[i]); high = Math.max(high, px8[i]); }
for (let i = 0; i < px8.length; i++) if (i % 4 !== 3) px8[i] = 150 + 105 * (px8[i] - low) / (high - low || 1);
g2d.putImageData(pixels, 0, 0);
knit.image = canvas;
knit.anisotropy = 8;
const wound = woundTexture(), ply = plyTexture();

// ---------- helpers ----------
const place = (mesh, px, py, z = 0) => (mesh.position.set(px, H - py, z), mesh);
const vec = (px, py, z) => new THREE.Vector3(px, H - py, z);
const plastic = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0, ...extra });
const cloth = (color, map, bump) => new THREE.MeshStandardMaterial({
  color, map, bumpMap: map, bumpScale: bump, roughness: 0.7, envMapIntensity: 0.4,
  emissive: color, emissiveMap: map, emissiveIntensity: 0.12
});
const shaded = mesh => (mesh.castShadow = mesh.receiveShadow = true, mesh);
const box = (w, h, d, r, material, parent = scene) => {
  const m = shaded(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, Math.min(r * 1.25, w / 2, h / 2, d / 2) - 0.1), material));
  parent.add(m);
  return m;
};
const roundRect = (path, w, h, r) => {
  const x = -w / 2, y = -h / 2;
  path.moveTo(x + r, y); path.lineTo(x + w - r, y); path.quadraticCurveTo(x + w, y, x + w, y + r);
  path.lineTo(x + w, y + h - r); path.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  path.lineTo(x + r, y + h); path.quadraticCurveTo(x, y + h, x, y + h - r);
  path.lineTo(x, y + r); path.quadraticCurveTo(x, y, x + r, y);
  return path;
};
// a bevelled plate, or a ring when a hole is given; top is its front face
function plate(px, py, w, h, r, top, depth, material, { hole, parent = scene, bevel = 5 } = {}) {
  const shape = roundRect(new THREE.Shape(), w - bevel * 2, h - bevel * 2, r);
  if (hole) shape.holes.push(roundRect(new THREE.Path(), hole[0] + bevel * 2, hole[1] + bevel * 2, hole[2]));
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 5, curveSegments: 16 });
  const m = place(shaded(new THREE.Mesh(geo, material)), px, py, top - depth - bevel);
  parent.add(m);
  return m;
}

// ---------- static board ----------
const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: bg, toneMapped: false }));
scene.add(place(backdrop, W / 2, H / 2, -300));
const WOOD = plastic(0xbcc0ee, { roughness: 0.28 }), BELT = plastic(0x465470, { roughness: 0.6 }), SLAT = plastic(0x6a7897);
const RAIL_EDGE = plastic(0x8794b0), RAIL_BED = plastic(0x465470, { roughness: 0.6 });
plate(470, 595, 690, 732, 62, -88, 34, WOOD, { hole: [636, 678, 46], bevel: 8 });
plate(470, 595, 646, 688, 48, -104, 10, plastic(0x58657f, { roughness: 0.6 }));
plate(470, 595, 530, 584, 18, -82, 14, WOOD, { hole: [506, 560, 10] });
plate(470, 595, 514, 568, 12, -96, 6, plastic(0x57547e, { roughness: 0.85 }), { bevel: 2 });
plate(330, 1095, 828, 94, 24, -94, 24, WOOD, { bevel: 7 });
plate(326, 1095, 806, 62, 14, -86, 6, BELT, { bevel: 3 });
// direction arrows at the far end of the feeder belt
const arrowMat = new THREE.MeshBasicMaterial({ color: 0xc5cde6, toneMapped: false });
for (const x of [646, 674, 702]) for (const side of [-1, 1]) {
  const bar = place(new THREE.Mesh(new RoundedBoxGeometry(24, 8, 4, 2, 1.9), arrowMat), x, 1095 + side * 7, -83);
  bar.rotation.z = side * 0.75; // screen y is flipped, so this points the pair to the right
  scene.add(bar);
}

// arrows that scroll round the loop: a texture on one flat strip per side, faded out before each corner
const ARROW_EVERY = LOOP / 20; // cells; a whole number of arrows, so there is no seam
const beltArt = document.createElement('canvas');
beltArt.width = 352; beltArt.height = 128; // the same shape as one arrow's stretch of belt
const ink = beltArt.getContext('2d');
ink.strokeStyle = '#aab6d3';
ink.lineWidth = 15;
ink.lineCap = ink.lineJoin = 'round';
ink.beginPath();
ink.moveTo(160, 30); ink.lineTo(194, 64); ink.lineTo(160, 98);
ink.stroke();
const beltMap = new THREE.CanvasTexture(beltArt);
beltMap.colorSpace = THREE.SRGBColorSpace;
beltMap.wrapS = THREE.RepeatWrapping;
beltMap.anisotropy = 8;

function arrowStrips(width, fade) {
  const position = [], uv = [], color = [], index = [];
  // corner to corner: left, top, right, bottom (the bottom one runs past the loop's start)
  [[4, 14], [14, 22], [22, 32], [32, LOOP + 4]].forEach(([from, to]) => {
    const [ax, ay] = track(from), [bx, by] = track(to);
    const x = loopX(ax), y = loopY(ay), length = Math.hypot(loopX(bx) - x, loopY(by) - y);
    const dx = (loopX(bx) - x) / length, dy = (loopY(by) - y) / length;
    const n = position.length / 3;
    [[width / 2, 0], [width / 2 + fade, 1], [length - width / 2 - fade, 1], [length - width / 2, 0]].forEach(([at, alpha], i) => {
      for (const side of [1, -1]) {
        position.push(x + dx * at + side * dy * width / 2, H - (y + dy * at - side * dx * width / 2), -100);
        uv.push((from + at / length * (to - from)) / ARROW_EVERY, side > 0 ? 1 : 0);
        color.push(1, 1, 1, alpha);
      }
      if (i) index.push(n + 2 * i - 2, n + 2 * i - 1, n + 2 * i, n + 2 * i - 1, n + 2 * i + 1, n + 2 * i);
    });
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 4));
  geo.setIndex(index);
  return geo;
}
scene.add(new THREE.Mesh(arrowStrips(44, 30), new THREE.MeshBasicMaterial({ map: beltMap, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })));

// ---------- spools ----------
const profile = [[0, -23], [16, -23], [19, -21], [19, -17], [16, -15], [9, -12], [9, 12], [16, 15], [19, 17], [19, 21], [16, 23], [8, 23], [6, 19], [0, 19]]
  .map(p => new THREE.Vector2(...p));
const spoolGeo = new THREE.LatheGeometry(new THREE.SplineCurve(profile).getPoints(26), 24);
const spoolMats = COLORS.map(c => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.34, clearcoat: 0.8, clearcoatRoughness: 0.2, side: THREE.DoubleSide }));
const coilMats = COLORS.map(c => cloth(c, wound.clone(), 2.5));
const spools = new Map();

// a flat contact shadow right under each spool on the conveyor, so it sits on the belt
const blobs = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ color: 0x0a0c1c, transparent: true, opacity: 0.35, depthWrite: false }), 120);
blobs.frustumCulled = false;
scene.add(blobs);
const blobAt = new THREE.Object3D();
function blob(px, py, z) {
  if (blobs.count >= 120) return;
  blobAt.position.set(px + 2, H - py - 14, z);
  blobAt.scale.set(22, 12, 1);
  blobAt.updateMatrix();
  blobs.setMatrixAt(blobs.count++, blobAt.matrix);
}

function spool(key, color, px, py, z, { scale = 1, spin = 0, ease = 0, squash = 0 } = {}) {
  let v = spools.get(key);
  if (!v) {
    v = new THREE.Group();
    v.add(new THREE.Mesh(spoolGeo, spoolMats[color]));
    scene.add(v);
    spools.set(key, v);
  }
  v.children[0].material = spoolMats[color];
  v.rotation.y = spin;
  v.rotation.x = 0.5;
  v.scale.set(scale * (1 + squash), scale * (1 - squash), scale * (1 + squash));
  const at = v.userData.at;
  if (at && ease) { // glide towards the spot instead of snapping there
    const k = 1 - Math.exp(-ease);
    px = at.px + (px - at.px) * k;
    py = at.py + (py - at.py) * k;
  }
  v.userData.at = { px, py };
  place(v, px, py, z);
  v.seen = true;
  return v;
}

// ---------- idle hint: a down arrow above each tray once the player has not tapped for a while ----------
const IDLE = 6;
const markMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
const marks = [0, 1, 2].map(() => {
  const arrow = new THREE.Group();
  for (const side of [-1, 1]) {
    const half = new THREE.Mesh(new RoundedBoxGeometry(28, 10, 4, 2, 1.9), markMat);
    half.position.x = side * 9;
    half.rotation.z = side * 0.7;
    arrow.add(half);
  }
  scene.add(arrow);
  return arrow;
});

// ---------- level ----------
let level = 0, coins = 0, muted = false, paused = false, s;
try {
  level = (+localStorage.getItem('tcs.level') || 0) % levels.length;
  coins = +localStorage.getItem('tcs.coins') || 0;
} catch { /* private mode: progress is not kept */ }
const save = (n = level) => { try { localStorage.setItem('tcs.level', n); localStorage.setItem('tcs.coins', coins); } catch { } };
const board = new THREE.Group(), rails = new THREE.Group(), tray = new THREE.Group();
scene.add(board, rails, tray);
let blockViews = [], railSlats = [], effects = [];
const clear = group => {
  group.traverse(o => o.geometry?.dispose());
  group.clear();
};

// rewriting text every frame forces a layout; only write when it changes
const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };

// pixel position t cells along a branch
function along(path, t) {
  const i = Math.max(0, Math.min(Math.floor(t), path.length - 2)), f = t - i, [a, b] = [path[i], path[i + 1]];
  const [ax, ay] = pixel(a), [bx, by] = pixel(b);
  return [ax + (bx - ax) * f, ay + (by - ay) * f];
}

// branch dots, in cells
const DOT_FROM = 0.75, DOT_GAP = 0.25;

// the conveyor reaches out from the belt to every block that can be collected
function buildRails() {
  clear(rails);
  railSlats = [];
  const segment = ([ax, ay], [bx, by], width, z, material) =>
    place(box(Math.abs(ax - bx) + width, Math.abs(ay - by) + width, 10, 9, material, rails), (ax + bx) / 2, (ay + by) / 2, z);
  for (const b of s.blocks) {
    if (!b.route) continue;
    const steps = b.route.length - 1.5;
    const mouth = b.route[0][1] === b.route[1][1] ? 0.67 : 0.69; // cells from the loop's centre to its edge plus half a branch
    const points = [along(b.route, mouth)];
    for (let i = 1; i < steps; i++) points.push(along(b.route, i));
    points.push(along(b.route, steps));
    points.slice(1).forEach((p, i) => {
      segment(points[i], p, 50, -85, RAIL_EDGE);
      segment(points[i], p, 36, -81.5, RAIL_BED);
    });
    for (let t = DOT_FROM; t < steps; t += DOT_GAP) {
      const mesh = box(10, 10, 8, 3, SLAT, rails);
      mesh.castShadow = false;
      railSlats.push({ path: b.route, t, steps, mesh });
    }
  }
}

function start(n) {
  level = (n + levels.length) % levels.length;
  save();
  s = create(levels[level]);
  paused = false;
  $('modal').hidden = true;
  $('level').textContent = `Level ${level + 1}`;
  blockViews.forEach(v => v.map.dispose());
  clear(board);
  clear(tray);
  effects.forEach(e => scene.remove(e.mesh));
  effects = [];
  spools.forEach(v => scene.remove(v));
  spools.clear();
  $('numbers').replaceChildren();

  const stone = plastic(0x8592b8, { roughness: 0.5 });
  for (const [x, y] of s.walls) plate(cellX(x + 1), cellY(y + 1), 68, 58, 5, -52, 30, stone, { parent: board, bevel: 4 });

  blockViews = s.blocks.map(b => {
    const px = cellX(b.x + (b.w + 1) / 2), py = cellY(b.y + (b.h + 1) / 2);
    const w = b.w * 72 - 6, h = b.h * 62 - 6;
    const map = knit.clone();
    const mesh = place(box(w, h, 44, 8, cloth(COLORS[b.color], map, 2.5), board), px, py, -60);
    const num = document.createElement('div');
    num.className = 'abs num';
    $('numbers').append(num);
    return { b, mesh, map, num, px, py, w, h, size: 1, dir: [0, 1] };
  });
  buildRails();

  $('lanes').replaceChildren(...s.lanes.map((_, i) => {
    const px = laneX(i, s.lanes.length);
    plate(px, 1350, 182, 380, 28, -82, 22, plastic(0x7d86ab), { hole: [140, 338, 20], parent: tray, bevel: 7 });
    plate(px, 1350, 164, 362, 22, -92, 6, plastic(0x2f3558, { roughness: 0.8 }), { parent: tray, bevel: 3 });
    const hit = document.createElement('button');
    hit.className = 'abs lane';
    hit.setAttribute('aria-label', `Send spools from lane ${i + 1}`);
    hit.style.cssText = `left:${px - 90}px;top:1164px;width:180px;height:350px`;
    hit.onclick = () => { if (paused) return; s.tapped = s.time; if (!launch(s, i)) play('fail'); };
    return hit;
  }));
}

// ---------- sound ----------
const sounds = Object.fromEntries(['tap', 'pop', 'win', 'fail', 'unlock'].map(n => [n, new Audio(`art/${n}.wav`)]));
function play(name) {
  if (muted) return;
  const a = sounds[name].cloneNode();
  a.volume = 0.3;
  a.play().catch(() => { }); // blocked until the first tap
}

// ---------- modal ----------
function modal(title, buttons, levelRow) {
  const make = (label, action, cls = 'pill') => {
    const b = document.createElement('button');
    b.className = cls;
    b.textContent = label;
    b.onclick = action;
    return b;
  };
  const h = document.createElement('h1');
  h.textContent = title;
  $('modal').replaceChildren(h, ...buttons.map(([l, a]) => make(l, a)));
  if (levelRow) {
    const row = document.createElement('div');
    row.className = 'row';
    row.append(...levels.map((_, i) => make(i + 1, () => start(i))));
    $('modal').append(row);
  }
  $('modal').hidden = false;
}
function openSettings() {
  if (s.status !== 'play') return;
  paused = true;
  modal('Paused', [
    ['Resume', () => { paused = false; $('modal').hidden = true; }],
    ['Restart level', () => start(level)],
    [muted ? 'Sound: off' : 'Sound: on', () => { muted = !muted; openSettings(); }]
  ], true);
}
$('settings').onclick = openSettings;
addEventListener('keydown', e => {
  if (e.key === 'Escape') paused ? $('modal').querySelector('button').click() : openSettings();
  if (!paused && s.status === 'play' && ['1', '2', '3'].includes(e.key)) { s.tapped = s.time; launch(s, e.key - 1); }
});
$('boosters').replaceChildren(...[10, 25, 40].map((lvl, i) => {
  const b = document.createElement('div');
  b.className = 'abs art booster';
  b.setAttribute('aria-label', `Booster unlocks at level ${lvl}`);
  b.style.cssText = `left:${258 + i * 150}px;top:1506px;width:124px;height:124px`;
  b.innerHTML = `<small>Level ${lvl}</small>`;
  return b;
}));

// ---------- thread ----------
const threads = new THREE.Group();
scene.add(threads);
const threadMats = COLORS.map(c => cloth(c, ply.clone(), 1));
threadMats.forEach(m => m.map.repeat.set(10, 1));
const thread = createThread({ spoolMats, threadMats, wood: plastic(0xfff1d6, { roughness: 0.7 }) });
const remember = (key, value) => { try { localStorage.setItem(key, value); } catch { } };

function collector(key, color, px, py) {
  let v = spools.get(key);
  if (!v) {
    v = thread.spool(color);
    v.scale.setScalar(SPOOL_SIZE);
    v.traverse(o => o.castShadow = false);
    scene.add(v);
    spools.set(key, v);
  }
  place(v, px, py, -62); // resting on the conveyor
  v.seen = true;
  return v;
}

// ---------- frame ----------
// the belt idles at a quarter speed while empty; with spools on it the slats run at their speed
let beltAt = 0, branchAt = 0, pace = 0.25;
function draw(dt) {
  pace += ((load(s) || s.jobs.length ? 1 : 0.25) - pace) * Math.min(1, dt * 6);
  beltAt += dt * SPEED * pace;
  branchAt += dt * 1.6 * pace;
  beltMap.offset.x = -(beltAt / ARROW_EVERY) % 1;
  // every dot slides one gap and starts over; being identical, the restart cannot be seen
  const slide = branchAt % DOT_GAP;
  for (const r of railSlats) {
    const at = r.t + slide;
    const [x, y] = along(r.path, Math.min(at, r.steps));
    place(r.mesh, x, y, -79);
    r.mesh.scale.setScalar(Math.max(0, Math.min(1, (at - DOT_FROM) / DOT_GAP, (r.steps - at) / DOT_GAP))); // grow in, shrink out
  }

  blobs.count = 0;
  const glide = dt * 16;
  s.slots.forEach((p, i) => {
    if (!p) return;
    const [x, y] = track(s.phase + i * SPACING);
    const t = smooth((s.time - p.boarded) / 0.3), hop = Math.sin(t * Math.PI);
    const from = p.from ??= spools.get(p.id)?.userData.at ?? { px: QUEUE_HEAD, py: 1090 };
    const tx = loopX(x), ty = loopY(y); // hop from the feeder up onto the belt
    const px = from.px + (tx - from.px) * t, py = from.py + (ty - from.py) * t;
    spool(p.id, p.color, px, py - 40 * hop, -66 + 80 * hop, { scale: SPOOL_SIZE });
    if (t === 1) blob(px, py, -96);
  });

  // each spool leaves its own place in the tray, one after another, and queues at the feeder
  let inLine = 0;
  s.feed.forEach(p => {
    const from = { px: laneX(p.lane, s.lanes.length) + (p.seat % 3 - 1) * 48, py: 1206 + Math.min(5, p.row) * 56 };
    const age = s.time - p.born;
    if (age <= 0) return void spool(p.id, p.color, from.px, from.py, -60 + p.row * 3, { scale: 1.08 });
    const target = QUEUE_HEAD - inLine++ * QUEUE_PITCH, t = Math.min(1, age / FLIGHT), landed = t === 1;
    p.to = p.to === undefined ? target : p.to + (target - p.to) * (1 - Math.exp(-glide));
    const at = hop(t, age - FLIGHT, from, { px: p.to, py: 1090 });
    spool(p.id, p.color, at.px, at.py, landed ? -52 + inLine * 0.1 : -20,
      { scale: 1.08 - (1.08 - SPOOL_SIZE) * t, squash: at.squash });
  });

  s.lanes.forEach((groups, l) => {
    // the rest of the tray stays put until the last spool has jumped
    let row = Math.max(0, ...s.feed.filter(p => p.lane === l && p.born > s.time).map(p => p.row + 1));
    groups.forEach((group, g) => {
      for (let k = 0; k < group.count; k++) {
        const r = row + Math.floor(k / 3);
        if (r >= 6) break;
        spool(`t${l}:${groups.length - g}:${k}`, group.color, laneX(l, s.lanes.length) + (k % 3 - 1) * 48, 1206 + r * 56, -62 + r * 3,
          { scale: 1.08, ease: glide * 0.6 });
      }
      row += Math.ceil(group.count / 3);
    });
    const held = s.feed.some(p => p.lane === l && p.born > s.time); // wait until the tray has settled
    marks[l].visible = !held && groups.length > 0 && s.status === 'play' && s.time - (s.tapped ?? 0) > IDLE;
    place(marks[l], laneX(l, s.lanes.length), 1154 + Math.sin(s.time * 6) * 6, 40);
  });

  clear(threads);
  for (const v of blockViews) {
    const { b, mesh, map, num, w, h, px, py } = v;
    // the knit unravels away from the side the conveyor arrives on
    if (b.route) {
      const last = b.route.at(-1), prev = b.route.at(-2);
      v.dir = [last[0] - prev[0], last[1] - prev[1]];
    }
    const [dx, dy] = v.dir;
    v.size += (b.left / b.total - v.size) * Math.min(1, dt * 10);
    const size = 0.3 + 0.7 * v.size;
    const sx = dx ? size : 1, sy = dx ? 1 : size;
    mesh.visible = b.left > 0;
    num.hidden = !mesh.visible;
    mesh.scale.set(sx, sy, 1);
    map.repeat.set(b.w * sx, b.h * sy);
    const cx = px + dx * w * (1 - sx) / 2, cy = py - dy * h * (1 - sy) / 2;
    const halfW = w * sx / 2, halfH = h * sy / 2;
    Object.assign(v, { cx, cy, halfW, halfH });
    place(mesh, cx, cy, -60);
    num.style.left = `${cx}px`;
    num.style.top = `${cy}px`;
    setText(num, `${b.left}`);
  }

  const waiting = {}; // place in line on each block's branch
  for (const j of s.jobs) {
    const v = blockViews[j.block.id];
    const last = j.path.at(-1), prev = j.path.at(-2), vertical = last[0] === prev[0];
    const n = waiting[j.block.id] = (waiting[j.block.id] ?? -1) + 1;
    const target = Math.max(1, stopAt(j.path) - n * PITCH); // never stop on the main loop
    j.at = Math.min(target, (j.at ?? 0) + SPEED * dt);
    const [x, y] = along(j.path, j.at);
    const reel = collector(`c${j.id}`, j.color, x, y);
    blob(x, y + 6, -75);
    const fill = Math.max(0, Math.min(1, (s.time - j.windAt) / WIND));
    const lands = reel.userData.fill(fill).multiply(reel.scale).applyEuler(reel.rotation).add(reel.position);
    if (s.time < j.windAt) continue;
    // the pull point runs along the unravelling edge facing the spool
    const sweep = Math.sin((s.time - j.windAt) * 9);
    const from = vertical
      ? vec(v.cx + sweep * (v.halfW - 12), v.cy + Math.sign(y - v.cy) * (v.halfH - 8), -36)
      : vec(v.cx + Math.sign(x - v.cx) * (v.halfW - 8), v.cy + sweep * (v.halfH - 12), -36);
    thread.strand(threads, from, lands, j.color, s.time);
  }

  spools.forEach((v, key) => {
    if (!v.seen) { scene.remove(v); spools.delete(key); }
    v.seen = false;
  });

  // a full spool shrinks away where it stands
  effects = effects.filter(e => {
    e.life -= dt;
    e.mesh.scale.setScalar(Math.max(0.01, SPOOL_SIZE * e.life / 0.18));
    if (e.life > 0) return true;
    scene.remove(e.mesh);
    return false;
  });

  blobs.instanceMatrix.needsUpdate = true;
  setText($('count'), `${load(s)}/${CAP}`);
  renderer.render(scene, camera);
}

function handleEvents() {
  for (const e of s.events.splice(0)) {
    if (e.done) {
      const key = `c${e.done.id}`, v = spools.get(key);
      if (!v) continue;
      spools.delete(key);
      effects.push({ mesh: v, life: 0.18 });
    } else {
      play(e);
      if (e === 'unlock') buildRails();
      if (e === 'win') {
        coins += 50;
        const next = level + 1, cleared = s;
        setTimeout(() => s === cleared && modal(next < levels.length ? 'Level cleared!' : 'All 5 levels cleared!',
          [[next < levels.length ? 'Next level' : 'Play again', () => start(next)]]), 800);
        save(next % levels.length); // reopening resumes at the next level
      }
      if (e === 'fail') modal('Belt jammed', [['Try again', () => start(level)]]);
    }
  }
}

let last = performance.now();
start(level);
renderer.setAnimationLoop(now => {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const rush = s.lanes.every(l => !l.length) ? 2 : 1; // nothing left to tap: finish at 2x
  if (!paused) for (let i = 0; i < rush; i++) step(s, dt);
  handleEvents();
  draw(paused ? 0 : dt * rush);
});
window.game = { get state() { return s; }, launch: i => launch(s, i), start, pause: p => paused = p };
