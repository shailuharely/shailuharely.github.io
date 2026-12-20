import * as THREE from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { toCreasedNormals, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { newGame, tap, isOpen, DIRS, DOCK, LEVELS, EMPTY } from './logic.js?v=sand';
import * as sfx from './sfx.js';

// Layout is in the same "reference pixels" as the Unity game, 100 px = 1 unit, so numbers port straight back.
// A 9:16 screen shows x 0..1024, y -142..1678.
const DOCK_X = [184, 348, 512, 676, 840], DOCK_Y = 940;
const BOX_X = [208, 512, 816], BOX_Y = [1123, 1325, 1527];
const CUBE = 0.48, HOUSE_SCALES = [1.12, 0.84]; // heart, star
const BOX_S = 1.07, DOCK_S = 0.56, TILT = -35.5 * Math.PI / 180, SCREW_S = 0.27;
const HOLE_Y = 785, HOLE_Z = 7.5, HOLE_WIDE = 1.3, HOLE_TALL = 0.42, HOLE_NEAR = (32 - HOLE_Z) / 32;
const NAMES = ['red', 'blue', 'green', 'orange', 'purple', 'yellow'];
const Px = (x, y, z = 0) => new THREE.Vector3((x - 512) / 100, (768 - y) / 100, z);
// a point at depth z that still shows at reference pixel (x, y)
const At = (x, y, z) => Px(x, y).multiplyScalar((32 - z) / 32).setZ(z);

// Candy Cream, matched to the user's mockup: background, sand ripples, button art and lighting
const skin = 'art/v6/';
const look = await fetch(skin + 'look.json').then(r => r.json());

const $ = id => document.getElementById(id);
const stage = $('stage');
stage.style.backgroundImage = `url(${skin}bg.png)`;
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = look.exposure;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(2 * Math.atan(9.1 / 32) * 180 / Math.PI, 9 / 16, 5, 80);
camera.position.z = 32;
new ResizeObserver(() => renderer.setSize(stage.clientWidth, stage.clientHeight, false)).observe(stage);

scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = look.envIntensity;
scene.add(new THREE.HemisphereLight(look.hemi.sky, look.hemi.ground, look.hemi.intensity));
const lamp = (color, intensity, x, y, z) => {
  const l = new THREE.DirectionalLight(color, intensity);
  l.position.set(x, y, z).normalize().multiplyScalar(25);
  scene.add(l);
  return l;
};
const key = lamp(look.key.color, look.key.intensity, look.key.x, look.key.y, look.key.z);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 60 });
key.shadow.radius = 5;
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.02;
lamp(look.fill.color, look.fill.intensity, 0.9, -0.1, 0.6);
lamp(look.rim.color, look.rim.intensity, 0.4, 0.7, -0.6);
// --- models and materials ---
const textures = new THREE.TextureLoader();
const tiled = url => {
  const t = textures.load(url);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
const grainMap = tiled('art/plastic.png'), sandMap = tiled(skin + 'sand.png');
const objs = new OBJLoader();
async function model(name) {
  const obj = await objs.loadAsync(`art/${name}.obj`);
  let geo;
  obj.traverse(o => { if (o.isMesh) geo = o.geometry; });
  geo = toCreasedNormals(geo, 0.7);
  const p = geo.attributes.position, uv = []; // the models have no UVs: project the texture from the front
  for (let i = 0; i < p.count; i++) uv.push((p.getX(i) + p.getZ(i) * 0.5) * 0.5, (p.getY(i) + p.getZ(i) * 0.5) * 0.5);
  return geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
}
const [headGeo, shaftGeo, crossGeo, trayGeo] =
  await Promise.all(['head', 'shaft', 'cross', 'tray'].map(model));
const discGeo = new THREE.CircleGeometry(0.27, 24);

// a rounded block with soft waves sculpted into it, so its shading and outline ripple like piled sand
function sculptedBlock() {
  const radius = 0.17, amp = 0.0025, waves = 1.7;
  const geo = new THREE.BoxGeometry(1, 1, 1, 14, 14, 14);
  const p = geo.attributes.position, v = new THREE.Vector3(), core = new THREE.Vector3(), edge = 0.5 - radius;
  const flatN = new Float32Array(p.count * 3);
  geo.setAttribute('flatNormal', new THREE.BufferAttribute(flatN, 3));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    core.copy(v).clampScalar(-edge, edge);
    v.sub(core).normalize();
    const up = Math.abs(v.y); // on the top face the waves run across it instead of down it
    const x = core.x + v.x * radius, y = core.y + v.y * radius, z = core.z + v.z * radius;
    const t = y * (1 - up) + z * up + 0.06 * Math.sin(6.6 * (x - z * (1 - up)) + 1);
    // flat in the middle of each face, so the cross pressed there stays crisp
    const middle = Math.hypot(...[x, y, z].map(Math.abs).sort((a, b) => a - b).slice(0, 2));
    const lift = amp * THREE.MathUtils.smoothstep(middle, 0.22, 0.34) * Math.sin(Math.PI * 2 * waves * t);
    flatN.set([v.x, v.y, v.z], i * 3);
    v.multiplyScalar(radius + lift).add(core);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  // each side of the box has its own vertices: average the normals along the joins so no seam shows
  const n = geo.attributes.normal, sum = new Map();
  const key = i => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
  for (let i = 0; i < p.count; i++) (sum.get(key(i)) ?? sum.set(key(i), new THREE.Vector3()).get(key(i))).add(v.fromBufferAttribute(n, i));
  for (let i = 0; i < p.count; i++) { v.copy(sum.get(key(i))).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return geo;
}
const blockGeo = sculptedBlock();

const plastic = (color, extra) => new THREE.MeshPhysicalMaterial({
  color, map: grainMap, roughness: look.toy.roughness, clearcoat: look.toy.clearcoat, clearcoatRoughness: 0.25, ...extra,
});
const colors = NAMES.map(n => new THREE.Color(look.colors[n]));
const toys = colors.map(c => plastic(c));
const recess = colors.map(c => plastic(c.clone().multiplyScalar(0.3), { clearcoat: 0 }));
// The cube and boxes are painted, not lit: their colours are the ones sampled from the mockup.
const tone = hex => ({ value: new THREE.Color(hex) });
const towards = (x, y, z) => ({ value: new THREE.Vector3(x, y, z).applyEuler(new THREE.Euler(0.42, 0.55, 0)).normalize() });
// Codex's toon sand, grey: the shader tints it each block colour
const grit = new THREE.TextureLoader().load('art/v7/sandface.png');
grit.wrapS = grit.wrapT = THREE.RepeatWrapping;
const sandy = NAMES.map(n => {
  const c = look.blocks[n];
  return new THREE.ShaderMaterial({
    uniforms: {
      front: tone(c.front), side: tone(c.side), top: tone(c.top), crest: tone(c.crest), trough: tone(c.trough),
      toFront: towards(0, 0, 1), toSide: towards(-1, 0, 0), toTop: towards(0, 1, 0), grit: { value: grit },
    },
    vertexShader: `
      attribute vec3 flatNormal;
      varying vec3 vN, vFlat, vP;
      varying vec2 vUv;
      void main() {
        vN = normalMatrix * normal;
        vFlat = normalMatrix * flatNormal;
        vP = position;
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 front, side, top, crest, trough, toFront, toSide, toTop;
      varying vec3 vN, vFlat, vP;
      varying vec2 vUv;
      uniform sampler2D grit;
      void main() {
        vec3 n = normalize(vN), f = normalize(vFlat);
        float a = pow(max(dot(f, toFront), 0.0), 5.0), b = pow(max(dot(f, toSide), 0.0), 5.0), c = pow(max(dot(f, toTop), 0.0), 5.0);
        vec3 col = (front * a + side * b + top * c) / max(a + b + c, 0.0001);
        if (a + b + c < 0.0001) col = side;
        float turn = dot(floor(abs(f) + 0.5), vec3(1.3, 4.1, 2.6)); // so neighbouring faces differ
        float clear = smoothstep(0.2, 0.33, length(vUv - 0.5)); // calmer behind the cross
        float wave = dot(n - f, normalize(vec3(-0.3, 0.9, 0.3))) * 0.8;
        col = wave > 0.0 ? mix(col, crest, min(wave, 0.5)) : mix(col, trough, min(-wave, 0.5));
        // matte sand: soft ripples and grain, lighter and darker than the block colour
        float g = (texture2D(grit, vUv * 0.72 + turn * vec2(0.37, 0.61)).r - 0.5) * (1.6 + 0.8 * clear);
        col = g > 0.0 ? mix(col, crest, min(g, 0.85)) : mix(col, trough, min(-g, 0.85));
        // rounded edges: a soft glint along the upper ones, and shade where neighbouring blocks meet
        vec3 q = abs(vP);
        float edge = q.x + q.y + q.z - max(q.x, max(q.y, q.z)) - min(q.x, min(q.y, q.z));
        float rim = smoothstep(0.33, 0.47, edge);
        col = mix(col, crest, rim * smoothstep(0.1, 0.8, n.y) * 0.3);
        col = mix(col, trough * 0.6, rim * (1.0 - smoothstep(-0.5, 0.45, n.y)) * 0.75);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
});
const boxMats = NAMES.map(n => {
  const c = look.boxes[n];
  return new THREE.ShaderMaterial({
    uniforms: { top: tone(c.top), dark: tone(c.dark), lit: tone(c.lit), wall: tone(c.wall) },
    vertexShader: `
      varying vec3 vN, vP;
      void main() {
        vN = normal;
        vP = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 top, dark, lit, wall;
      varying vec3 vN, vP;
      void main() {
        vec3 n = normalize(vN);
        // the six holes are worked out per pixel, so their rims are true circles at any size
        vec2 centre = vec2(clamp(floor(vP.x / 0.62 + 0.5), -1.0, 1.0) * 0.62, vP.y > 0.0 ? 0.34 : -0.34);
        vec2 off = (vP.xy - centre) / 0.28;
        float q = length(off), soft = fwidth(q), rise = off.y, face = step(-0.32, vP.z);
        float deep = face * (1.0 - smoothstep(0.97 - soft, 0.97 + soft, q));
        // the slab: flat colour on top, darker lip wall, a glint where the top rolls over
        vec3 col = mix(wall, top, smoothstep(0.15, 0.95, n.z));
        float roll = smoothstep(0.35, 0.75, n.z) * (1.0 - smoothstep(0.75, 0.97, n.z));
        col = mix(col, lit, roll * max(n.y * 0.9 - n.x * 0.5 + 0.25, 0.0) * 0.8);
        // lit from above, a hole is darkest under its upper lip and catches a thin light on its lower one
        vec3 bowl = mix(dark * 0.82, dark * 0.45, smoothstep(-0.3, 0.7, rise));
        // the rounded lip around each hole: lit below, shaded above
        float ring = face * smoothstep(0.95, 1.02, q) * (1.0 - smoothstep(1.02, 1.2, q));
        col = mix(col, lit, ring * smoothstep(-0.1, 0.9, -rise / max(q, 0.001)) * 0.65);
        col = mix(col, wall, ring * smoothstep(0.1, 0.9, rise / max(q, 0.001)) * 0.45);
        col = mix(col, bowl, deep);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
});
// a soft box with six round dimples pressed into its top, spaced as holeAt()
function dimpledBox() {
  const W = 1.1, H = 0.775, front = 0.07, back = -0.8, R = 0.42, edge = 0.25, dimple = 0.28, deep = 0.3;
  let geo = new THREE.BoxGeometry(2 * W, 2 * H, front - back, 120, 86, 30);
  geo.deleteAttribute('normal');
  geo.deleteAttribute('uv');
  geo = mergeVertices(geo);
  const p = geo.attributes.position, v = new THREE.Vector3(), core = new THREE.Vector3();
  const half = (front - back) / 2, clamp = THREE.MathUtils.clamp;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // first draw the square's corner vertices in to a circle, so the outline is one even curve
    const ox = Math.abs(v.x) - (W - R), oy = Math.abs(v.y) - (H - R);
    if (ox > 0 && oy > 0) {
      const pull = Math.max(ox, oy) / Math.hypot(ox, oy);
      v.x = Math.sign(v.x) * (W - R + ox * pull);
      v.y = Math.sign(v.y) * (H - R + oy * pull);
    }
    // nearest point of an inner block with rounded corners; the surface lies `edge` away from it
    core.set(clamp(v.x, edge - W, W - edge), clamp(v.y, edge - H, H - edge), clamp(v.z, edge - half, half - edge));
    const cx = W - R, cy = H - R, dx = Math.abs(v.x) - cx, dy = Math.abs(v.y) - cy, d = Math.hypot(dx, dy), r = R - edge;
    if (dx > 0 && dy > 0 && d > r) core.set(Math.sign(v.x) * (cx + dx * r / d), Math.sign(v.y) * (cy + dy * r / d), core.z);
    v.sub(core).normalize();
    const top = v.z > 0.5;
    v.multiplyScalar(edge).add(core);
    let dent = 0;
    if (top) for (let h = 0; h < 6; h++) {
      const at = holeAt(h), q = Math.hypot(v.x - at.x, v.y - at.y) / dimple;
      dent = Math.max(dent, THREE.MathUtils.smoothstep(1 - q, 0, 0.35)); // a rounded lip into a flat floor
    }
    p.setXYZ(i, v.x, v.y, v.z + (front + back) / 2 - dent * deep);
  }
  geo.computeVertexNormals();
  return geo;
}
const panelMat = plastic(look.panel, { roughness: 0.5 });
const darkMat = new THREE.MeshBasicMaterial({ color: 0x17102e });

function mesh(geo, mat, parent, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = m.receiveShadow = shadow;
  parent.add(m);
  return m;
}
function group(parent = scene, pos) {
  const g = new THREE.Group();
  if (pos) g.position.copy(pos);
  parent.add(g);
  return g;
}

// --- tweens ---
const tweens = new Set();
let now = 0;
const tween = (seconds, step) => new Promise(done => tweens.add({ start: now, seconds, step, done }));
const wait = s => tween(s, () => {});
const ease = k => k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
const back = k => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;

function canvasTexture(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// --- level ---
let level = 1;
try { level = ((+localStorage.getItem('level3d') || 1) - 1) % LEVELS + 1; } catch { /* storage may be blocked */ }
const game = newGame(level), stageSize = (level - 1) % LEVELS;
const [midX, midY, midZ] = game.mid;

// --- the shape: blocks in color clusters, one screw each ---
const house = group(scene, Px(512, 345, 3.2));
house.scale.setScalar(HOUSE_SCALES[stageSize]);
let yaw = 0.38, pitch = 0.32; // mostly from the front, so the shape reads
const turn = () => house.rotation.set(pitch, yaw, 0);
turn();
const dirV = d => new THREE.Vector3(...DIRS[d]);
const FRONT = new THREE.Vector3(0, 0, 1);
const PREFER = [4, 5, 0, 1, 2, 3];

function setFace(v, dir) {
  v.face = dir;
  v.head.position.copy(dirV(dir)).multiplyScalar(0.5);
  v.head.quaternion.setFromUnitVectors(FRONT, dirV(dir));
  v.head.visible = true;
}
const dentGeo = new THREE.PlaneGeometry(0.56, 0.56);
const drawDent = ({ cross, lip }) => g => {
  const plus = (dy, fill) => {
    g.fillStyle = fill;
    g.beginPath();
    g.roundRect(103, 52 + dy, 50, 152, 17);
    g.roundRect(52, 103 + dy, 152, 50, 17);
    g.fill();
  };
  const bowl = g.createLinearGradient(0, 16, 0, 240);
  bowl.addColorStop(0, 'rgba(0,0,0,0.20)');
  bowl.addColorStop(1, 'rgba(255,255,255,0.16)');
  g.fillStyle = bowl;
  g.beginPath();
  g.arc(128, 128, 112, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 9;
  for (const [from, to, color] of [[1.08, 1.92, 'rgba(0,0,0,0.22)'], [0.08, 0.92, 'rgba(255,255,255,0.14)']]) {
    g.strokeStyle = color;
    g.beginPath();
    g.arc(128, 128, 112, from * Math.PI, to * Math.PI);
    g.stroke();
  }
  plus(8, lip);
  plus(0, cross);
};
const dentMats = NAMES.map((_, i) => new THREE.MeshBasicMaterial({ map: canvasTexture(256, drawDent(look.blocks[NAMES[i]])), transparent: true, depthWrite: false, toneMapped: false }));
const cubes = game.cells.map(c => {
  const t = group(house, new THREE.Vector3(c.x - midX, c.y - midY, c.z - midZ).multiplyScalar(CUBE));
  t.scale.setScalar(CUBE);
  mesh(blockGeo, sandy[c.color], t);
  const head = group(t);
  mesh(dentGeo, dentMats[c.color], head, false).position.z = 0.003;
  const v = { t, head, face: 4, gone: false };
  const open = PREFER.find(d => c.nb[d] < 0);
  setFace(v, open ?? 4);
  head.visible = t.visible = open !== undefined; // buried blocks are not drawn until uncovered
  return v;
});

// how much a side of the cube points at the player, -1..1
const facing = d => dirV(d).applyQuaternion(house.quaternion).z;
function bestSide(c) {
  let best = 4, most = -Infinity;
  for (let d = 0; d < 6; d++) if (isOpen(game, c, d) && facing(d) > most) { most = facing(d); best = d; }
  return best;
}
// when a block leaves, neighbors move their screw to the new opening if the player sees it better
function uncover(cell) {
  game.cells[cell].nb.forEach((n, d) => {
    if (n < 0 || cubes[n].gone) return;
    const v = cubes[n];
    v.t.visible = true;
    if (game.cells[n].taken) return;
    const covering = game.cells[n].nb[v.face], opened = d ^ 1;
    const hidden = !v.head.visible || (covering >= 0 && !cubes[covering].gone);
    if (!hidden && facing(opened) <= facing(v.face)) return;
    setFace(v, opened);
    tween(0.22, k => { if (!v.gone) v.head.scale.setScalar(k < 0.6 ? 0.6 + 0.85 * k : 1.11 - 0.275 * (k - 0.6)); });
  });
}

// --- the dock: a panel with five wells, and the hole above it ---
const dockArt = group();
const panel = mesh(trayGeo, panelMat, dockArt, false); // its contact shadow is drawn below
panel.position.copy(At(512, DOCK_Y + 4, -0.75));
panel.scale.setScalar(32.75 / 32);
// the tray's front side: a darker copy peeking out below, so it reads as a thick slab
const side = mesh(trayGeo, plastic(new THREE.Color(look.panel).multiplyScalar(0.62), { roughness: 0.6 }), dockArt, false);
side.position.copy(At(512, DOCK_Y + 20, -1.05));
side.scale.setScalar(33.05 / 32);
const dockPose = slot => At(DOCK_X[slot], DOCK_Y - 20, 0.2);
// each well is a plain rounded slot: a shaded rim at the top and a thin lit lip below give it a little depth
trayGeo.computeBoundingBox();
const trayFace = panel.position.z + trayGeo.boundingBox.max.z * panel.scale.z; // the wells lie flat on it, behind the boxes
function slab(w, h, r, color) {
  const x = w / 2, y = h / 2, shape = new THREE.Shape().moveTo(r - x, -y)
    .lineTo(x - r, -y).quadraticCurveTo(x, -y, x, r - y).lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y)
    .lineTo(r - x, y).quadraticCurveTo(-x, y, -x, y - r).lineTo(-x, r - y).quadraticCurveTo(-x, -y, r - x, -y);
  return new THREE.Mesh(new THREE.ShapeGeometry(shape, 8), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
}
for (let slot = 0; slot < DOCK; slot++) {
  const well = group(dockArt, At(DOCK_X[slot], DOCK_Y - 8, trayFace + 0.01));
  [[1.06, -0.05, 0, '#fff2e2'], [1.06, 0, 0.005, '#d9a574'], [0.98, -0.04, 0.01, '#efc291']].forEach(([tall, y, z, color]) => {
    const m = slab(1.38, tall, 0.26, color);
    m.position.set(0, y, z);
    well.add(m);
  });
}

function flat(map, order, parent) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
  m.renderOrder = order;
  parent.add(m);
  return m;
}

// soft blurred shadows that sit just behind things, so nothing casts a hard shape on the wall
const blur = canvasTexture(128, (g, n) => {
  g.filter = 'blur(12px)';
  g.fillStyle = look.shadow;
  g.beginPath();
  g.roundRect(24, 30, n - 48, n - 60, 22);
  g.fill();
});
function shadow(parent, x, y, z, w, h, opacity) {
  const m = flat(blur, -1, parent);
  m.material.opacity = opacity;
  m.position.set(x, y, z);
  m.scale.set(w, h, 1);
  return m;
}
const under = At(512, DOCK_Y + 30, -1.2), ground = At(512, 612, -1);
shadow(dockArt, under.x, under.y, under.z, 11.4, 2.7, 0.35);
const cast = textures.load(skin + 'shadow.png');
cast.colorSpace = THREE.SRGBColorSpace;
const wide = 1 + stageSize * 0.3;
const pool = flat(cast, -1, scene);
pool.position.copy(ground);
pool.scale.set(6.07 * wide, 1.71 * wide, 1);
const lip = At(512, 1030, -1.2), rimShade = At(512, HOLE_Y + 16, HOLE_Z - 0.3);
shadow(dockArt, lip.x, lip.y, lip.z, 11.6, 0.55, 0.9); // tight, where it rests
shadow(scene, rimShade.x, rimShade.y, rimShade.z, 4 * HOLE_NEAR, 1.35 * HOLE_NEAR, 0.4);

const hole = group(scene, At(512, HOLE_Y, HOLE_Z));
hole.scale.setScalar(HOLE_NEAR);
// the rim in two halves: the far one behind the falling sand, the near lip in front of it
const rimMat = plastic(look.holeRim, { roughness: 0.3 });
for (const [from, z] of [[0, 0], [Math.PI, 0.42]]) {
  const half = new THREE.CatmullRomCurve3([...Array(33).keys()].map(i =>
    new THREE.Vector3(HOLE_WIDE * Math.cos(from + i * Math.PI / 32), HOLE_TALL * Math.sin(from + i * Math.PI / 32), 0)));
  mesh(new THREE.TubeGeometry(half, 64, 0.13, 24), rimMat, hole, false).position.z = z;
}
// the inside: black low down, with the far wall showing at the top
const inside = flat(canvasTexture(128, (g, n) => {
  const grad = g.createRadialGradient(n / 2, n * 0.66, n * 0.18, n / 2, n * 0.66, n * 0.62);
  grad.addColorStop(0, '#02030a');
  grad.addColorStop(1, look.holeInside);
  g.fillStyle = grad;
  g.beginPath();
  g.arc(n / 2, n / 2, n / 2, 0, Math.PI * 2);
  g.fill();
}), 1, hole);
inside.scale.set(HOLE_WIDE * 2, HOLE_TALL * 2, 1);
inside.position.z = -0.08;

// --- boxes ---
const holeAt = i => new THREE.Vector3((i % 3 - 1) * 0.62, i < 3 ? 0.34 : -0.34, 0);
const gridPos = i => Px(BOX_X[i % 3], BOX_Y[Math.floor(i / 3)]);
const boxGeo = dimpledBox();
function makeBox(i, color) {
  const t = group(scene, gridPos(i));
  t.rotation.x = TILT;
  t.scale.setScalar(BOX_S);
  mesh(boxGeo, boxMats[color], t);
  shadow(t, 0, -0.25, -0.85, 3.3, 2.8, 0.4); // travels with the box
  shadow(t, 0.04, -0.66, -0.82, 3.0, 0.56, 0.75); // and the tight one where it rests
  t.visible = i < 6; // the third row is what comes next
  return t;
}
const grid = game.grid.map((c, i) => c === EMPTY ? null : makeBox(i, c));
const docked = new Map(), inSlot = Array(DOCK).fill(null);

async function sendToDock({ pos, slot, id, color }) {
  const t = grid[pos];
  grid[pos] = null;
  const box = inSlot[slot] = { t, color, expected: 0, landed: 0, ready: false, gone: false };
  docked.set(id, box);
  const from = t.position.clone().add(new THREE.Vector3(0, 0, 1.2)), to = dockPose(slot);
  await tween(0.3, k => {
    const e = 1 - (1 - k) ** 3;
    t.position.lerpVectors(from, to, e).z += Math.sin(Math.PI * k) * 1.2;
    t.scale.setScalar(BOX_S + (DOCK_S - BOX_S) * e);
  });
  box.ready = true;
}
async function slide(pos) {
  const t = grid[pos] = grid[pos + 3];
  grid[pos + 3] = null;
  if (!t) return;
  const from = t.position.clone();
  await wait(0.14); // let the box above get out of the way first
  t.visible = pos < 6;
  tween(0.2, k => { if (grid[pos] === t) t.position.lerpVectors(from, gridPos(pos), ease(k)); });
}
async function refill({ pos, color }) {
  if (color === EMPTY) return;
  const t = grid[pos] = makeBox(pos, color);
  if (pos >= 6) return;
  t.visible = false;
  await wait(0.32);
  t.visible = true;
  tween(0.3, k => { if (grid.includes(t)) t.scale.setScalar(BOX_S * Math.max(0.01, back(k))); });
}

// --- falling sand: little 3D chips in one instanced pool ---
const MAX = 9000, PER_BLOCK = 620, POUR = 0.55;
const sand = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1),
  new THREE.MeshStandardMaterial({ map: sandMap, roughness: 0.75 }), MAX);
sand.frustumCulled = false;
sand.count = 0;
scene.add(sand);
const grains = [];
const dummy = new THREE.Object3D(), tint = new THREE.Color();
let swell = 0, pouring = false;

// sand leaves the block the way its screw came out, then arcs over and drops into the hole
function pour(center, outward, size, color) {
  const land = At(512, HOLE_Y, HOLE_Z).add(new THREE.Vector3(0, -HOLE_TALL * 0.9, 0.17).multiplyScalar(HOLE_NEAR)); // over the far rim, behind the front lip
  const bend = new THREE.Vector3(center.x + (land.x - center.x) * 0.95 + outward.x * 0.3, center.y + 0.45, center.z);
  const front = land.z + 0.05; // swing out in front of the cube and over the far rim
  bend.multiplyScalar((32 - front) / (32 - center.z)).setZ(front);
  const flight = 0.45 + 0.07 * Math.max(0, center.y - land.y);
  const r = () => Math.random() - 0.5;
  for (let i = 0; i < PER_BLOCK && grains.length < MAX; i++) {
    grains.push({
      from: center.clone().add(new THREE.Vector3(r(), r(), r()).multiplyScalar(size * 0.8)),
      bend: bend.clone().add(new THREE.Vector3(r(), r(), r()).multiplyScalar(0.14)),
      to: land.clone().add(new THREE.Vector3(r() * 0.8, r() * 0.14, 0).multiplyScalar(HOLE_NEAR)),
      age: -POUR * (i + Math.random()) / PER_BLOCK,
      flight: flight * (0.98 + Math.random() * 0.04),
      size: Math.max(size * (0.05 + Math.random() * 0.03), 0.035 + Math.random() * 0.025),
      color, shade: 0.82 + 0.12 * (i % 4), spin: Math.random() * 6,
    });
  }
}
function bezier(out, a, b, c, u) {
  const v = 1 - u;
  return out.set(0, 0, 0).addScaledVector(a, v * v).addScaledVector(b, 2 * v * u).addScaledVector(c, u * u);
}
function show(n) {
  sand.count = n;
  sand.instanceMatrix.needsUpdate = true;
  if (sand.instanceColor) sand.instanceColor.needsUpdate = true;
}
function flow(dt) {
  let n = 0, kept = 0, arriving = false;
  for (const g of grains) {
    g.age += dt;
    const t = g.age / g.flight;
    if (t >= 1) continue;
    grains[kept++] = g;
    if (g.age < 0) continue;
    if (t > 0.6) arriving = true;
    bezier(dummy.position, g.from, g.bend, g.to, t * (0.45 + 0.55 * t));
    dummy.rotation.set(g.spin + t * 5, g.spin * 2 + t * 3, g.spin * 3);
    dummy.scale.setScalar(g.size); // full size until the front lip hides it
    dummy.updateMatrix();
    sand.setMatrixAt(n, dummy.matrix);
    sand.setColorAt(n++, tint.copy(colors[g.color]).multiplyScalar(g.shade));
  }
  grains.length = kept;
  show(n);
  // the hole widens gently while sand goes through it
  swell = Math.max(0, Math.min(1, swell + (arriving || pouring ? 2.5 : -2.5) * dt));
  hole.scale.setScalar(HOLE_NEAR * (1 + 0.12 * ease(swell)));
}

// --- collecting: the screw backs out, the block turns to sand, the screw drills into its box ---
async function collect({ id, cell, hole: h }, delay) {
  const box = docked.get(id), v = cubes[cell], c = game.cells[cell];
  await wait(delay);
  v.t.visible = true;
  const dir = isOpen(game, c, v.face) ? v.face : bestSide(c);
  v.head.visible = false;
  sfx.unscrew();
  house.updateMatrixWorld(true);
  const q = v.t.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromUnitVectors(FRONT, dirV(dir)));
  const outward = FRONT.clone().applyQuaternion(q);
  const start = v.t.localToWorld(dirV(dir).multiplyScalar(0.5));
  const screw = group(scene, start), color = box.color;
  mesh(headGeo, toys[color], screw);
  mesh(shaftGeo, toys[color], screw);
  const cross = mesh(crossGeo, recess[color], screw, false);
  cross.position.z = 0.44;
  cross.scale.set(1.3, 1.3, 2);
  const size = CUBE * house.scale.x;
  screw.scale.setScalar(size * 0.34);
  const dark = mesh(discGeo, darkMat, v.t, false);
  dark.position.copy(dirV(dir)).multiplyScalar(0.502);
  dark.quaternion.setFromUnitVectors(FRONT, dirV(dir));
  const spin = new THREE.Quaternion();
  await tween(0.26, k => {
    screw.position.copy(start).addScaledVector(outward, 0.7 * k);
    screw.quaternion.copy(q).multiply(spin.setFromAxisAngle(FRONT, k * Math.PI * 4));
  });
  sfx.sift();
  v.gone = true;
  pour(v.t.getWorldPosition(new THREE.Vector3()), outward, size, color);
  v.t.visible = false;
  uncover(cell);

  while (!box.ready) await wait(0.05);
  box.t.updateMatrixWorld(true);
  const from = screw.position.clone(), to = box.t.localToWorld(holeAt(h).setZ(1.15));
  const q0 = screw.quaternion.clone(), s0 = screw.scale.x;
  await tween(0.42, k => {
    const s = ease(k);
    screw.position.lerpVectors(from, to, s).z += Math.sin(Math.PI * k) * 1.6;
    screw.quaternion.slerpQuaternions(q0, box.t.quaternion, s);
    // the hole stands far forward: bring the screw in front of it while it crosses, looking the same size
    const z = screw.position.z, near = z + Math.max(0, HOLE_Z + 1 - z) * Math.min(1, Math.sin(Math.PI * k) * 3);
    const same = (32 - near) / (32 - z);
    screw.position.set(screw.position.x * same, screw.position.y * same, near);
    screw.scale.setScalar((s0 + (SCREW_S * DOCK_S - s0) * s) * same);
  });
  box.t.add(screw);
  screw.scale.setScalar(SCREW_S);
  sfx.drill();
  await tween(0.3, k => {
    screw.position.copy(holeAt(h)).setZ(1.15 - 1.19 * k);
    screw.quaternion.setFromAxisAngle(FRONT, k * Math.PI * 4);
  });
  sfx.seat();
  box.landed++;
}
async function leave(id) {
  const box = docked.get(id);
  while (!box.ready || box.landed < box.expected) await wait(0.05);
  sfx.chime();
  const from = box.t.position.clone();
  await tween(0.36, k => {
    box.t.position.copy(from).y += 0.9 * k;
    box.t.scale.setScalar(DOCK_S * (k < 0.4 ? 1 + 0.45 * k : 1.18 * (1 - (k - 0.4) / 0.6) + 0.001));
  });
  scene.remove(box.t);
  box.gone = true;
}

// --- level end: the sand pours back out of the hole into a picture ---
let stream = null;
function showEnd(kind, message, button, then) {
  const end = $('end');
  end.className = kind;
  end.style.display = 'flex';
  $('msg').textContent = message;
  $('go').textContent = button;
  $('go').onclick = then;
}
function reload(next) {
  try { localStorage.setItem('level3d', next); } catch { /* storage may be blocked */ }
  location.reload();
}
async function finish() {
  while (inSlot.some(b => b && !b.gone)) await wait(0.2);
  await wait(0.8);
  const image = await new THREE.ImageLoader().loadAsync(`art/art${(level - 1) % 3 + 1}.png`);
  for (const t of grid) if (t) t.visible = false;
  dockArt.visible = false;
  const start = hole.position.clone(), to = At(512, 330, HOLE_Z);
  await tween(0.5, k => hole.position.lerpVectors(start, to, ease(k)));

  const n = image.width, source = document.createElement('canvas');
  source.width = source.height = n;
  source.getContext('2d').drawImage(image, 0, 0);
  const pixels = source.getContext('2d').getImageData(0, 0, n, n);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const g = canvas.getContext('2d'), shown = g.createImageData(n, n);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.NearestFilter;
  const depth = 2, size = 5.8 * (32 - depth) / 32;
  const frame = group(scene, At(512, 800, depth));
  const plate = (color, s, order) => flat(canvasTexture(4, c => { c.fillStyle = color; c.fillRect(0, 0, 4, 4); }), order, frame).scale.set(s, s, 1);
  plate('#fff6e8', size + 0.36, 2);
  plate(['#4a1578', '#0352be'][level - 1], size, 3) // the empty picture is already in the level's colour;
  flat(map, 4, frame).scale.set(size, size, 1);
  await tween(0.35, k => frame.scale.setScalar(Math.max(0.01, back(k))));

  // bottom rows first, heaped toward the middle like poured sand. Image rows run top to bottom.
  const heap = i => (n - 1 - Math.floor(i / n)) + Math.abs(i % n - n / 2) * 0.16;
  const order = [...Array(n * n).keys()].map(i => [heap(i) + Math.random() * 2, i]).sort((a, b) => a[0] - b[0]).map(a => a[1]);
  // deep inside the hole, hidden by its front lip until a grain climbs out
  const mouth = hole.position.clone().add(new THREE.Vector3(0, -0.22, 0.17).multiplyScalar(HOLE_NEAR));
  const falling = [...Array(2600)].map(() => ({ t: -Math.random(), from: new THREE.Vector3(), bend: new THREE.Vector3(), to: new THREE.Vector3(), color: new THREE.Color() }));
  pouring = true;
  let filled = 0, time = 0, sound = 0;
  const seconds = 3.2, flight = 1.05;
  await new Promise(done => {
    stream = dt => {
      time += dt;
      const goal = Math.min(order.length, Math.ceil(Math.max(0, Math.min(1, (time - flight) / seconds)) * order.length));
      for (; filled < goal; filled++) {
        const i = order[filled] * 4;
        shown.data.set(pixels.data.subarray(i, i + 4), i);
      }
      g.putImageData(shown, 0, 0);
      map.needsUpdate = true;
      const peak = Math.min(1, heap(order[Math.min(order.length - 1, filled)]) / n);
      let count = 0;
      for (const f of falling) {
        const before = f.t;
        f.t += dt / flight;
        if (f.t >= 1 || (before < 0 && f.t >= 0)) {
          f.t = filled < order.length ? f.t % 1 : -100; // the last grains finish, no new ones
          const p = order[Math.min(order.length - 1, filled + Math.floor(Math.random() * n * 3))] * 4;
          const x = Math.random() - 0.5, y = Math.random() - 0.5;
          f.from.copy(mouth).x += x * 0.7;
          // up high and out to one side, well in front, then down: a fountain over the rim
          f.bend.copy(At(512 + Math.sign(y) * (170 + Math.abs(x) * 420), -170 + Math.abs(y) * 160, 13));
          f.to.set(y * 0.8 * size, frame.position.y + (peak - 0.5) * size + x * 0.2, depth + 0.1);
          f.color.setRGB(pixels.data[p] / 255, pixels.data[p + 1] / 255, pixels.data[p + 2] / 255, THREE.SRGBColorSpace);
        }
        if (f.t < 0) continue;
        bezier(dummy.position, f.from, f.bend, f.to, f.t);
        dummy.rotation.set(count + time * 3, count * 2, count * 3);
        dummy.scale.setScalar(0.045 + 0.012 * (count % 4));
        dummy.updateMatrix();
        sand.setMatrixAt(count, dummy.matrix);
        sand.setColorAt(count++, f.color);
      }
      show(count);
      if (time >= sound && filled < order.length) { sfx.sift(); sound = time + 0.3; }
      if (filled >= order.length && time >= seconds + flight + 0.2) done();
    };
  });
  stream = null;
  pouring = false;
  show(0);
  hole.visible = false;
  sfx.chime();
  showEnd('win', `Level ${level} Complete!`, level < LEVELS ? 'Next level' : 'Play again', () => reload(level % LEVELS + 1));
}

// --- play ---
function play(pos) {
  // taken in order so you can watch: the side facing you, row by row from the top, left to right
  const events = tap(game, pos, c => {
    const p = new THREE.Vector3(c.x - midX, c.y - midY, c.z - midZ).applyQuaternion(house.quaternion);
    return Math.round(facing(bestSide(c)) * 4) * 1e6 + c.y * 1000 - p.x * 48;
  }, s => !inSlot[s] || inSlot[s].gone);
  if (events.length) $('ftue')?.remove();
  if (!events.length && !game.over) { // dock full: the box stays where it is
    const t = grid[pos];
    tween(0.25, k => { if (grid[pos] === t) t.position.copy(gridPos(pos)).x += Math.sin(k * Math.PI * 4) * 0.12 * (1 - k); });
  }
  let n = 0;
  for (const e of events) {
    if (e.type === 'dock') sendToDock(e);
    else if (e.type === 'slide') slide(e.pos);
    else if (e.type === 'refill') refill(e);
    else if (e.type === 'screw') { docked.get(e.id).expected++; collect(e, 0.25 + n++ * 0.24); }
    else if (e.type === 'leave') leave(e.id);
    else if (e.type === 'win') finish();
    else wait(1.4).then(() => showEnd('lose', 'Dock is full!', 'Play again', () => location.reload()));
  }
}

// drag to turn the cube, tap a box to send it up
const ray = new THREE.Raycaster(), pointer = new THREE.Vector2();
let press = null;
const dom = renderer.domElement;
dom.addEventListener('pointerdown', e => {
  sfx.unlock();
  press = { x: e.clientX, y: e.clientY, yaw, pitch, dragged: false };
  dom.setPointerCapture(e.pointerId);
});
dom.addEventListener('pointermove', e => {
  if (!press) return;
  const dx = e.clientX - press.x, dy = e.clientY - press.y, w = stage.clientWidth;
  press.dragged ||= Math.hypot(dx, dy) > w * 0.02;
  if (!press.dragged) return;
  yaw = press.yaw + dx / w * 5;
  pitch = Math.max(-0.3, Math.min(0.9, press.pitch + dy / w * 3));
  turn();
});
dom.addEventListener('pointercancel', () => { press = null; });
dom.addEventListener('pointerup', e => {
  const tapped = press && !press.dragged;
  press = null;
  if (!tapped) return;
  const r = dom.getBoundingClientRect();
  pointer.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
  ray.setFromCamera(pointer, camera);
  const i = grid.findIndex(t => t?.visible && ray.intersectObject(t.children[0]).length); // the box itself, not its soft shadows
  if (i >= 0 && i < 3) play(i); // back rows do nothing at all
});

// --- top and bottom bars, placed as in the Unity HUD (1024 x 1820 space); the power-ups are all locked ---
function art(name, x, y, w, label = '') {
  const d = document.createElement('div');
  d.className = 'hud';
  d.style.cssText = `left:${x / 10.24}%;top:${y / 18.2}%;width:${w / 10.24}%`;
  d.innerHTML = `<img src="art/v9/${name}.png" alt="${name}"><span>${label}</span>`;
  $('hud').append(d);
  return d;
}
if (level > 1) $('ftue').remove(); // the one-line tutorial is for the first level only
art('level', 372, 34, 280, `Level ${level}`);
[[-1, 'Previous level', 290, 'M15 4 7 12l8 8'], [1, 'Next level', 662, 'm9 4 8 8-8 8']].forEach(([step, label, x, path]) => {
  const b = document.createElement('button');
  b.className = 'nav';
  b.ariaLabel = label;
  b.style.cssText = `left:${x / 10.24}%;top:${34 / 18.2}%`;
  b.innerHTML = `<svg viewBox="0 0 24 24"><path d="${path}"/></svg>`;
  b.disabled = level + step < 1 || level + step > LEVELS;
  b.onclick = () => reload(level + step);
  $('hud').append(b);
});
art('coin', 28, 40, 256, '0');
art('pause', 902, 28, 92);
['hammer', 'swap', 'magnet', 'bomb'].forEach((b, i) => art(b, 88 + 182 * i, 1600, 160));
const gear = art('gear', 816, 1620, 120); // for now the gear is the sound switch
gear.style.cssText += 'pointer-events:auto;cursor:pointer';
gear.onclick = () => { sfx.unlock(); gear.style.opacity = sfx.toggleMute() ? 0.5 : 1; };

let last = 0;
renderer.setAnimationLoop(ms => {
  const dt = Math.min(0.05, (ms - last) / 1000);
  last = ms;
  now += dt;
  for (const t of tweens) {
    const k = Math.min(1, (now - t.start) / t.seconds);
    t.step(k);
    if (k >= 1) { tweens.delete(t); t.done(); }
  }
  if (stream) stream(dt);
  else flow(dt);
  renderer.render(scene, camera);
});
window.peek = { game, play }; // for testing from the console
