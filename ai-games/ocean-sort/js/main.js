import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/addons/RoundedBoxGeometry.js';
import { RoomEnvironment } from '../vendor/addons/RoomEnvironment.js';
import { LOOK } from './look.js';
import { COLORS, SLOTS, COLUMNS, Grid, buildLevel } from './logic.js';
import { FishSchool, orientFish, sizeFish } from './fish.js';
import { eggGeometry, eggMaterial, crackedEgg } from './eggs.js';
import { Effects } from './fx.js';
import { Stand } from './stand.js';
import { sfx } from './sound.js';

const $ = id => document.getElementById(id);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---- stage ----------------------------------------------------------------
// The visible world at z = 0 is 20 units tall and 11.25 wide (9:16).
const renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(2 * Math.atan(10 / 40)), 9 / 16, 1, 100);
camera.position.set(0, 0, 40);

renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// soft studio reflections for the glossy toy look
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = LOOK.environmentIntensity;
pmrem.dispose();

scene.add(new THREE.HemisphereLight(LOOK.hemisphere.sky, LOOK.hemisphere.ground, LOOK.hemisphere.intensity));
const sun = new THREE.DirectionalLight(LOOK.sun.color, LOOK.sun.intensity); // warm key light, casts shadows
sun.position.set(...LOOK.sun.position);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 12, bottom: -9, near: 5, far: 45 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.035;
sun.shadow.radius = 4;
scene.add(sun);
const rim = new THREE.DirectionalLight(LOOK.rim.color, LOOK.rim.intensity); // cool edge light from behind
rim.position.set(...LOOK.rim.position);
scene.add(rim);
const fill = new THREE.DirectionalLight(LOOK.fill.color, LOOK.fill.intensity);
fill.position.set(...LOOK.fill.position);
scene.add(fill);
const chestLight = new THREE.PointLight(LOOK.chestLight.color, LOOK.chestLight.intensity, 7, 1.6);
chestLight.position.set(0, 8.1, 2.6);
scene.add(chestLight);

// painted soft contact shadow for things standing on the ground
const shadowTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const fade = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  fade.addColorStop(0, `rgba(${LOOK.shadow.rgb},${LOOK.shadow.strong})`);
  fade.addColorStop(0.55, `rgba(${LOOK.shadow.rgb},${LOOK.shadow.soft})`);
  fade.addColorStop(1, `rgba(${LOOK.shadow.rgb},0)`);
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const shadowMat = new THREE.SpriteMaterial({ map: shadowTex, depthWrite: false, toneMapped: false });
function contactShadow(parent, y, w, h) { // returns the sprite
  const m = new THREE.Sprite(shadowMat);
  m.position.set(0.08, y, -0.7);
  m.scale.set(w, h, 1);
  m.renderOrder = -1;
  parent.add(m);
  return m;
}

const fx = new Effects(scene);

function resize() {
  const w = Math.min(innerWidth, innerHeight * 9 / 16);
  const h = w * 16 / 9;
  const stage = $('stage');
  stage.style.width = w + 'px';
  stage.style.height = h + 'px';
  stage.style.fontSize = w / 22 + 'px';
  renderer.setSize(w, h, false);
  // pixel size of one world unit at distance 1, for the particle shader
  fx?.setScale(h * renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))));
}
addEventListener('resize', resize);
resize();

function add(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

// ---- treasure chest --------------------------------------------------------
// Fish deliver their cubes here, then both disappear behind the open chest.
const MOUTH = V(0, 8.35, 1.15);

/** A round soft-edged gradient, painted once. */
function radial(stops) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, color] of stops) fade.addColorStop(at, color);
  g.fillStyle = fade;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildChest() {
  const g = new THREE.Group();
  g.position.copy(MOUTH);
  add(g, new THREE.PlaneGeometry(3.7, 3.7), new THREE.MeshBasicMaterial({
    map: radial([[0, 'rgba(255,229,117,.25)'], [0.5, 'rgba(27,217,240,.13)'], [1, 'rgba(10,90,150,0)']]),
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }), 0, 0, -0.1);
  const texture = new THREE.TextureLoader().load('assets/treasure_chest.png');
  texture.colorSpace = THREE.SRGBColorSpace;
  add(g, new THREE.PlaneGeometry(2.9, 2.65),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, alphaTest: 0.03, depthWrite: false, toneMapped: false }),
    0, 0, 0.12);
  const glow = add(g, new THREE.CircleGeometry(0.62, 48),
    new THREE.MeshBasicMaterial({ color: 0xffeb9d, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
    0, 0.05, -0.03);
  scene.add(g);
  return { group: g, glow, pulse: 0, scale: 1 };
}
const chest = buildChest();

// ---- stands -----------------------------------------------------------------
const SLOT_Y = -0.85;
const slots = Array.from({ length: SLOTS }, (_, i) => {
  const stand = new Stand(V((i - (SLOTS - 1) / 2) * 1.86, SLOT_Y, 0));
  // The coral perch art is in the background layer; its slot still tracks fish.
  return stand;
});

// ---- dragon eggs ----------------------------------------------------------------
const ROW_Y = [-2.1, -3.84, -5.58];
const ROW_SCALE = [0.95, 0.95, 0.95];
const colX = i => (i - (COLUMNS - 1) / 2) * 2.45;

// look of a ball at each queue place; the fourth is out of sight, ready to pop in
const PLACE = {
  y: [...ROW_Y, -6.9],
  scale: [...ROW_SCALE, 0],
  shade: [0, 0, 0, 0.4],
  label: [1, 1, 1, 0],
};

/** Blend a queue value for a ball that is somewhere between two places. */
function between(list, at) {
  const i = Math.max(0, Math.min(list.length - 2, Math.floor(at)));
  return THREE.MathUtils.lerp(list[i], list[i + 1], THREE.MathUtils.clamp(at - i, 0, 1));
}

/** Height keeps going past either end, so balls can overshoot and arrive from below. */
const heightAt = at => at < 0 ? PLACE.y[0] + at * (PLACE.y[1] - PLACE.y[0])
  : at > 3 ? PLACE.y[3] - (at - 3) * 0.5 : between(PLACE.y, at);

const SHADE = new THREE.Color(0x7d7890); // queued balls sit a little in shade

/** Balls spring up the queue one after another, stretching as they go. */
function updateQueue(dt) {
  columns.forEach((col, i) => col.forEach((ball, row) => {
    if (ball.wait > 0) ball.wait -= dt;
    else {
      ball.speed += ((row - ball.at) * 150 - ball.speed * 17) * dt;
      ball.at += ball.speed * dt;
    }
    ball.shake = Math.max(0, ball.shake - dt);
    ball.side = (ball.side || 0) * Math.exp(-9 * dt); // left over from being swapped across
    ball.group.position.set(colX(i) + ball.side + Math.sin(clock * 55) * ball.shake * 0.35, heightAt(ball.at), 0);
    const breathe = row === 0 ? 1 + Math.sin(clock * 3 + i) * 0.018 : 1;
    const size = between(PLACE.scale, ball.at) * breathe;
    const stretch = THREE.MathUtils.clamp(-ball.speed * 0.028, -0.16, 0.16);
    ball.group.scale.set(size * (1 - stretch * 0.7), size * (1 + stretch), size);
    ball.material.color.copy(ball.base).lerp(SHADE, between(PLACE.shade, ball.at));
    const rock = row === 0 ? Math.max(0, Math.sin(clock * 1.9 + i * 1.7) - 0.82) * 0.6 : 0; // something stirs inside
    ball.sphere.rotation.set(0, Math.sin(clock * 0.7 + i) * 0.25, Math.sin(clock * 22) * rock);
    ball.label.material.opacity = between(PLACE.label, ball.at);
    ball.group.visible = ball.at < 2.96;
  }));
}

// ---- hatching: the tapped egg cracks, bursts, and its dragon climbs out -------------
const CRACK = 0.24, BIRTH = 0.9, SHELL = 0.85; // shell: how long the pieces take to leave

/** Move the new dragon's head up and out of the shell. */
function updateBirth(d, dt) {
  const b = d.body;
  const q = THREE.MathUtils.clamp((d.age - CRACK) / (BIRTH - CRACK), 0, 1);
  const lean = d.start.x > 0 ? -1 : 1;
  aim.set(
    d.start.x + Math.sin(q * Math.PI * 1.7) * 0.75 * lean,
    d.start.y + 2.7 * q ** 1.4,
    d.start.z + 1.2 * q + Math.sin(q * Math.PI) * 0.5,
  );
  if (dt > 0) b.vel.subVectors(aim, b.pos).divideScalar(dt).clampLength(0, 9.5);
  b.pos.copy(aim);
}

const smooth = t => { const q = THREE.MathUtils.clamp(t, 0, 1); return q * q * (3 - 2 * q); };
const easeOut = t => 1 - (1 - THREE.MathUtils.clamp(t, 0, 1)) ** 3;

/**
 * The ball left behind: it squashes, then parts cleanly into three. The cap lifts away
 * and the two halves fold open like petals, then all three drift down and fade.
 */
function updateHusk(d) {
  const husk = d.husk;
  if (!husk) return;
  const t = d.body.born;
  husk.label.material.opacity = 1 - d.body.numberShown; // the number hands over to the dragon
  if (!husk.shell) {
    husk.shell = crackedEgg(COLORS[husk.color]);
    husk.sphere.visible = false;
    husk.sphere.rotation.set(0, 0, 0);
    husk.group.add(husk.shell.group);
    husk.group.scale.setScalar(husk.size);
    husk.burst = false;
  }
  const { pieces, light, group, materials } = husk.shell;
  if (t < CRACK) { // gather: squash down, spring up, the seams just beginning to part
    const q = t / CRACK;
    const squash = Math.sin(q * Math.PI * 2) * 0.09 * (1 - q * 0.3);
    group.scale.set(1 + squash * 0.8, 1 - squash, 1 + squash * 0.8);
    group.rotation.z = Math.sin(q * Math.PI * 3) * 0.05 * q;
    const part = smooth((q - 0.45) / 0.55) * 0.035;
    for (const p of pieces) p.position.copy(p.userData.pivot).addScaledVector(p.userData.away, part);
    light.material.opacity = smooth(q * 1.6);
    return;
  }
  if (!husk.burst) {
    husk.burst = true;
    group.scale.set(1, 1, 1);
    group.rotation.z = 0;
    husk.shadow.visible = false;
    fx.billboard('ring', d.start, 0xffffff, 0.9, 3.1, 0.38, { additive: false });
    fx.spray(d.start, d.hex, 8, { speed: 3.2, size: 0.17, life: 0.45, drag: 4 });
    fx.spray(d.start, 0xfff6d0, 8, { speed: 3, size: 0.12, life: 0.4, drag: 4, glow: true });
    sfx.crack();
  }
  const age = t - CRACK;
  const open = easeOut(age / 0.42);          // quick to part, gentle to arrive
  const fall = Math.max(0, age - 0.2) ** 2;  // then gravity takes over softly
  for (const p of pieces) {
    const { pivot, away, spin, travel } = p.userData;
    p.position.copy(pivot).addScaledVector(away, 0.035).addScaledVector(travel, open);
    p.position.y -= fall * 4.2;
    p.rotation.set(spin.x * (open + fall), spin.y * open, spin.z * (open + fall * 0.8));
  }
  const fade = 1 - smooth((age - 0.4) / (SHELL - 0.4));
  for (const m of materials) m.opacity = fade;
  light.material.opacity = Math.max(0, 1 - age * 3.2);
  light.scale.setScalar(1 + easeOut(age * 3) * 0.35);
  light.visible = light.material.opacity > 0;
  if (age >= SHELL) {
    freeBall(husk);
    d.husk = null;
  }
}

/** The big count painted on a waiting ball. */
function drawNumber(canvas, count, color) {
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d');
  c.font = '900 66px "Arial Rounded MT Bold", Fredoka, Arial';
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineWidth = 15; c.lineJoin = 'round'; c.strokeStyle = LOOK.numberOutline[color];
  c.strokeText(count, 64, 68);
  c.fillStyle = '#fff'; c.fillText(count, 64, 68);
  return canvas;
}

function makeBall(data) {
  const g = new THREE.Group();
  const material = eggMaterial(COLORS[data.color]);
  const sphere = add(g, eggGeometry, material);
  sphere.castShadow = true;
  const shadow = contactShadow(g, -0.86, 1.75, 0.6);
  const tex = new THREE.CanvasTexture(drawNumber(document.createElement('canvas'), data.count, data.color));
  tex.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
  label.renderOrder = 3; // always painted over its own shell
  label.scale.set(1.6, 1.6, 1);
  label.position.set(0, -0.04, 1.05);
  g.add(label);
  scene.add(g);
  return { ...data, group: g, sphere, shadow, material, label, base: new THREE.Color(0xffffff), shake: 0, at: 0, speed: 0, wait: 0, size: 1, shell: null };
}

function freeBall(b) {
  b.group.removeFromParent();
  b.shell?.light.material.dispose();
  b.shell?.materials.forEach(m => m.dispose());
  b.material.dispose();
  b.label.material.map.dispose();
  b.label.material.dispose();
}

const halo = add(scene, new THREE.TorusGeometry(0.94, 0.055, 8, 56), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, toneMapped: false }));
add(halo, new THREE.RingGeometry(0.78, 1.2, 56), new THREE.MeshBasicMaterial({
  map: radial([[0, '#0000'], [0.64, '#0000'], [0.84, '#ffb020cc'], [1, '#0000']]), // soft gold glow round the ring
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
}), 0, 0, -0.02);

// ---- cube structure -------------------------------------------------------------
const tiltGroup = new THREE.Group();
const spinGroup = new THREE.Group();
tiltGroup.add(spinGroup);
scene.add(tiltGroup);

const demo = new URLSearchParams(location.search).get('demo') === 'tie';
let level = Number(new URLSearchParams(location.search).get('level')) || Number(localStorage.getItem('portfolio.oceansort.level')) || 1;
let grid, columns, dragons, mesh, cell, offset, total, speed = 1, over = false, stuckTime = 0, started = false;
let idleTime = 9, taps = 0, autoSpin = 0;
const fling = { yaw: 0, pitch: 0 };      // momentum left over from the player's drag
const AXIS_X = V(1, 0, 0), AXIS_Y = V(0, 1, 0);
const turn = new THREE.Quaternion();
const bounds = { far: 1 };               // distance to the farthest cube corner, in cubes
const MODEL_Y = 4.45, MODEL_ROOM = 3.9; // centre of the model and the furthest a corner may reach

/** Rotate the model about the screen's axes, so a drag feels the same from any angle. */
function rotateModel(yaw, pitch) {
  spinGroup.quaternion.premultiply(turn.setFromAxisAngle(AXIS_Y, yaw));
  spinGroup.quaternion.premultiply(turn.setFromAxisAngle(AXIS_X, pitch));
  spinGroup.quaternion.normalize();
}
const shots = [];
let press = null; // the pointer currently held on the canvas
const wobbles = new Map(); // neighbours that jiggle after a blast
const dummy = new THREE.Object3D();

function cubeLocal(c, out) {
  return out.set(c.x * cell, c.y * cell - offset, c.z * cell);
}

function loadLevel(n) {
  n = Math.max(1, Math.min(5, Math.trunc(n) || 1));
  level = n;
  if (!demo) localStorage.setItem('portfolio.oceansort.level', n);
  dragons?.forEach(d => { d.body.dispose(); if (d.husk) freeBall(d.husk); });
  columns?.flat().forEach(freeBall);
  shots.forEach(s => { s.fish.removeFromParent(); s.cargo.removeFromParent(); s.cargo.material.dispose(); });
  shots.length = 0;
  wobbles.clear();
  fx.clear();
  if (mesh) { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose(); }

  const data = buildLevel(n);
  grid = new Grid(data.cubes);
  total = grid.left;
  dragons = [];
  over = false;
  stuckTime = 0;
  taps = 0;
  slots.forEach(s => { s.dragon = null; s.rise = 0; });
  resetBoosters();

  // fit the shape into the sky, whatever way it is spun
  const t = data.shape.tilt;
  const ys = grid.cubes.map(c => c.y);
  const mid = (Math.max(...ys) + Math.min(...ys)) / 2;
  let hx = 0, hi = 0, lo = 0;
  for (const c of grid.cubes) {
    const r = Math.hypot(c.x, c.z) + 0.5, y = c.y - mid;
    hx = Math.max(hx, r);
    hi = Math.max(hi, (y + 0.5) * Math.cos(t) + r * Math.sin(t));
    lo = Math.min(lo, (y - 0.5) * Math.cos(t) - r * Math.sin(t));
  }
  // one size for good: small enough that no angle of turning reaches the chest or perches
  const farthest = Math.max(...grid.cubes.map(c => Math.hypot(c.x, c.y - mid, c.z))) + 0.7;
  cell = Math.min(9.2 / (2 * hx), 6.7 / (hi - lo), MODEL_ROOM / farthest);
  offset = mid * cell;
  tiltGroup.position.set(0, MODEL_Y - ((hi + lo) / 2) * cell, 0);
  spinGroup.quaternion.setFromAxisAngle(AXIS_X, t).multiply(turn.setFromAxisAngle(AXIS_Y, 0.95));
  bounds.far = farthest;
  fling.yaw = fling.pitch = autoSpin = 0;

  const geometry = new RoundedBoxGeometry(cell * 0.97, cell * 0.97, cell * 0.97, 2, cell * LOOK.cube.bevel);
  mesh = new THREE.InstancedMesh(geometry, new THREE.MeshPhysicalMaterial({ roughness: LOOK.cube.roughness, clearcoat: LOOK.cube.clearcoat, clearcoatRoughness: LOOK.cube.clearcoatRoughness }), grid.cubes.length);
  // each cube glows a little in its own colour, so the shaded sides stay candy bright
  mesh.material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
      // white gets far less glow, otherwise its faces clip and the cube edges vanish
      '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * ' + LOOK.cube.selfGlow.toFixed(3) +
      ' * (1.0 - 0.9 * smoothstep(0.6, 0.9, min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b))));');
  };
  mesh.castShadow = mesh.receiveShadow = true;
  const color = new THREE.Color();
  grid.cubes.forEach((c, i) => {
    dummy.position.copy(cubeLocal(c, dummy.position));
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    const shade = 0.94 + ((c.x * 7 + c.y * 13 + c.z * 5) & 3) * 0.025;
    mesh.setColorAt(i, color.setHex(COLORS[c.c]).multiplyScalar(shade));
  });
  mesh.frustumCulled = false;
  spinGroup.add(mesh);

  columns = data.columns.map((col, i) => col.map((b, row) => {
    const ball = makeBall(b);
    ball.at = row + 3.5; // the queue rolls in from below
    ball.wait = i * 0.06 + Math.min(row, 3) * 0.05;
    ball.group.position.set(colX(i), heightAt(ball.at), 0);
    return ball;
  }));

  $('level').querySelector('span').textContent = 'Level ' + n;
  $('end').classList.add('hidden');
  updateHud();
}

function updateHud() {
  const pct = Math.floor((1 - grid.left / total) * 100);
  $('pct').textContent = pct + '%';
  $('fill').style.width = pct + '%';
  const used = slots.filter(s => s.dragon).length;
  $('used').textContent = `${used}/${SLOTS}`;
  $('used').classList.toggle('full', used === SLOTS);
}

// ---- play -----------------------------------------------------------------------
function launch(column) {
  if (over || !columns[column]?.length) return false;
  const slot = slots.find(s => !s.dragon);
  const ball = columns[column][0];
  if (!slot) {
    slots.forEach(s => (s.shake = 0.4));
    ball.shake = 0.4;
    sfx.deny();
    toast('All coral perches are busy!');
    return false;
  }
  columns[column].shift();
  // the balls behind wait a beat for the dragon to leave, then follow in a chain
  columns[column].forEach((b, row) => { b.wait = 0.5 + Math.min(row, 3) * 0.06; });
  const start = ball.group.position.clone();
  ball.sphere.rotation.set(0, 0, 0);
  const color = COLORS[ball.color];
  const body = new FishSchool(color, ball.count, start);
  scene.add(body.group);
  ball.size = ball.group.scale.x;
  ball.shake = 0;
  const d = { body, husk: ball, color: ball.color, hex: color, slot, start, state: 'born', target: null, focus: new THREE.Vector3(), spot: new THREE.Vector3(), cooldown: 0, pending: 0, think: 0, blocked: 0, age: 0, drip: 0, hold: false, dodge: new THREE.Vector3(), step: new THREE.Vector3(), waited: 0 };
  slot.reserve(d, color);
  dragons.push(d);
  fx.billboard('ring', start, color, 1.2, 3, 0.3, { additive: false });
  fx.spray(start, 0xffffff, 8, { speed: 3.5, size: 0.14, life: 0.35, drag: 4, glow: true });
  taps++;
  sfx.launch();
  updateHud();
  return true;
}

const wp = new THREE.Vector3();
const wn = new THREE.Vector3();

function cubeWorld(c, out) {
  return spinGroup.localToWorld(cubeLocal(c, out));
}

function worldNormal(c, out) {
  const n = grid.openNormal(c) || [0, 1, 0];
  return out.set(...n).normalize().transformDirection(spinGroup.matrixWorld);
}

/** Closest reachable cube of the dragon's colour, favouring the side we can see. */
function findCube(d) {
  let best = null, score = Infinity;
  for (const c of grid.exposed(d.color)) {
    cubeWorld(c, wp);
    const away = worldNormal(c, wn).z < -0.2 ? 8 : 0;
    let s = wp.distanceTo(d.body.pos) - wp.z * 0.7 + away;
    for (const o of dragons) { // spread out instead of piling onto one spot
      if (o !== d && o.target) s += Math.max(0, 2.6 - wp.distanceTo(cubeWorld(o.target, wn))) * 1.1;
    }
    if (s < score) { score = s; best = c; }
  }
  return best;
}

function retarget(d) {
  if (d.hold || d.body.available <= 0 || d.body.count - d.pending <= 0) return false;
  const c = findCube(d);
  if (!c) return false;
  c.reserved = true;
  d.target = c;
  d.blocked = 0;
  if (turning()) d.spot.copy(d.body.pos);
  else firingSpot(c, d.spot);
  d.state = 'hunt';
  return true;
}

const BREATH = 0xa7f6f4;
const cargoGeometry = new RoundedBoxGeometry(1, 1, 1, 2, 0.07);

function shoot(d) {
  const c = d.target;
  const fish = d.body.releaseFish();
  if (!fish) { c.reserved = false; d.target = null; return; }
  d.target = null;
  d.pending++;
  d.cooldown = 0.12;
  const from = d.body.mouth(new THREE.Vector3());
  cubeWorld(c, d.focus);
  const dur = 0.24 + from.distanceTo(d.focus) * 0.075;
  const cargo = add(scene, cargoGeometry,
    new THREE.MeshPhysicalMaterial({ color: COLORS[c.c], roughness: LOOK.cube.roughness, clearcoat: LOOK.cube.clearcoat }));
  cargo.scale.setScalar(cell * 0.95);
  cargo.visible = false;
  scene.add(fish);
  shots.push({ d, c, from, fish, cargo, t: 0, dur, returning: false, at: null });
  d.body.recoil(d.focus);
  fx.spray(from, BREATH, 5, { speed: 1.5, size: 0.13, life: 0.3, lift: 1.4 });
  sfx.fire();
}

/** A spot just outside the cube along one of its open sides, preferring the side we can see. */
function firingSpot(c, out) {
  let best = null, score = -Infinity;
  for (const [x, y, z] of Grid.SIDES) {
    if (grid.covered(c, [x, y, z])) continue;
    wn.set(x, y, z).transformDirection(spinGroup.matrixWorld);
    const s = wn.z * 2 + wn.y - (grid.blocked(c, [x, y, z]) ? 10 : 0); // not down a pit
    if (s > score) { score = s; best = wn.clone(); }
  }
  return cubeWorld(c, out).addScaledVector(best || wn.set(0, 1, 0), Math.max(1.05, cell * 2.1));
}

const probe = new THREE.Vector3();

/** True when no cube stands between the dragon's mouth and its target: fire never passes through. */
function clearShot(from, c) {
  const a = spinGroup.worldToLocal(from.clone());
  const b = cubeLocal(c, new THREE.Vector3());
  const n = grid.openNormal(c) || [0, 1, 0];
  b.addScaledVector(probe.set(...n).normalize(), cell * 0.55); // aim at the open face
  const steps = Math.ceil(a.distanceTo(b) / (cell * 0.35));
  for (let i = 1; i <= steps; i++) {
    probe.lerpVectors(a, b, i / steps);
    const hitCube = grid.map.get(`${Math.round(probe.x / cell)},${Math.round((probe.y + offset) / cell)},${Math.round(probe.z / cell)}`);
    if (hitCube && hitCube !== c && hitCube.alive) return false;
  }
  return true;
}

const drift = new THREE.Vector3();
const carryOffset = V(0, -0.22, 0.25);

/** A fish takes one cube, carries it visibly to the chest, then disappears behind it. */
function updateShots(dt) {
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i];
    s.t = Math.min(1, s.t + dt / (s.returning ? 0.85 : s.dur));
    const goal = s.returning ? MOUTH : cubeWorld(s.c, wp);
    const start = s.returning ? s.at : s.from;
    s.fish.position.lerpVectors(start, goal, s.t);
    s.fish.position.y += Math.sin(s.t * Math.PI) * (s.returning ? 0.6 : 0.28);
    s.fish.position.z += Math.sin(s.t * Math.PI) * 0.25;
    orientFish(s.fish, goal.clone().sub(start), clock * 22 + i);
    const scale = s.returning ? 0.32 * (1 - 0.7 * s.t * s.t) : 0.32;
    sizeFish(s.fish, scale);
    if (s.returning) {
      s.cargo.position.copy(s.fish.position).add(carryOffset);
      s.cargo.rotation.y += dt * 2;
      s.cargo.scale.setScalar(cell * 0.95 * (1 - 0.45 * s.t * s.t));
    }
    if (Math.random() < 0.45) fx.dot(s.fish.position, BREATH, { size: 0.13, life: 0.35, lift: 0.7, alpha: 0.55 });
    if (s.t < 1) continue;
    if (!s.returning) {
      s.at = s.fish.position.clone();
      s.returning = true;
      s.t = 0;
      s.cargo.visible = true;
      hit(s.d, s.c);
    } else {
      s.cargo.removeFromParent();
      s.cargo.material.dispose();
      s.fish.removeFromParent();
      shots.splice(i, 1);
      chest.pulse = 1;
      fx.billboard('ring', MOUTH, s.d.hex, 0.5, 2.3, 0.3, { additive: false });
      fx.spray(MOUTH, BREATH, 8, { speed: 2.5, size: 0.13, life: 0.4, lift: 1 });
    }
  }
}

const DIRECTIONS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const quat = new THREE.Quaternion();

function setCube(c, scale) {
  cubeLocal(c, dummy.position);
  dummy.rotation.set(0, 0, 0);
  dummy.scale.setScalar(scale);
  dummy.updateMatrix();
  mesh.setMatrixAt(c.id, dummy.matrix);
  mesh.instanceMatrix.needsUpdate = true;
}

function hit(d, c) {
  const at = cubeWorld(c, new THREE.Vector3());
  breakCube(c);
  fx.billboard('ring', at, BREATH, cell * 0.35, cell * 1.3, 0.2, { additive: false });
  d.pending--;
  d.body.setCount(d.body.count - 1);
  sfx.bite();
  if (d.body.count <= 0) retire(d);
  updateHud();
}

/** Take a cube out of the shape and set its neighbours jiggling. */
function breakCube(c) {
  grid.remove(c);
  setCube(c, 0);
  wobbles.delete(c);
  for (const [x, y, z] of DIRECTIONS) {
    const n = grid.map.get(`${c.x + x},${c.y + y},${c.z + z}`);
    if (n?.alive) wobbles.set(n, 0);
  }
}

/** Nothing left to collect: free the perch and head for the chest. */
function retire(d) {
  d.slot.dragon = null;
  d.state = 'chest';
  d.coiled = false;
  d.body.lookAt = null;
  d.age = 0;
}

const aim = new THREE.Vector3();
const hover = new THREE.Vector3();
const post = new THREE.Vector3();
const mouthAt = new THREE.Vector3();

// ---- keeping dragons apart ------------------------------------------------------
// Only flight and timing: which cubes may be burnt, and when the level is lost, are untouched.

/** Each stick has its own flying depth [towards the camera] and height, so paths pass by. */
const LANES = [[0, 0.25], [0.9, -0.25], [0.3, 0.35], [1.2, -0.35], [0.6, 0]];
const lane = d => LANES[slots.indexOf(d.slot) % LANES.length];

const ROOM = 1.4;       // personal space around a dragon's head
const FIRE_GAP = 0.42;  // how close to another dragon a jet may pass
const PATIENCE = 0.25;  // the longest a shot is held back for a dragon in the way
const solid = o => o.state !== 'born' && o.state !== 'enter' && o.state !== 'done';

const push = new THREE.Vector3();
const away = new THREE.Vector3();
const nearest = new THREE.Vector3();

/** Bend the flight target away from any other dragon's head or body. */
function keepApart(d, aim, dt, strength = 1) {
  push.set(0, 0, 0);
  for (const o of dragons) {
    if (o === d || !solid(o)) continue;
    let gap = ROOM;
    for (let i = 0; i < o.body.points.length; i += 2) {
      const p = o.body.points[i];
      // depth counts for less: one right behind another still looks like a collision
      const dist = Math.hypot(d.body.pos.x - p.x, d.body.pos.y - p.y, (d.body.pos.z - p.z) * 0.45);
      if (dist < gap) { gap = dist; nearest.copy(o.body.points[i]); }
    }
    if (gap >= ROOM) continue;
    away.subVectors(d.body.pos, nearest);
    away.z = Math.max(0, away.z * 0.45); // never dodge back into the shape
    if (away.lengthSq() < 0.04) away.x += slots.indexOf(d.slot) < slots.indexOf(o.slot) ? -0.3 : 0.3;
    push.addScaledVector(away.normalize(), (ROOM - gap) * 2.2);
  }
  d.dodge.lerp(push.clampLength(0, 2), Math.min(1, dt * 7));
  aim.addScaledVector(d.dodge, strength);
}

const jet = new THREE.Line3();
const onJet = new THREE.Vector3();

/**
 * True while another dragon sits in the line of fire: the shooter slides sideways
 * and holds its breath, but never for longer than a moment.
 */
function holdFire(d, dt) {
  jet.start.copy(d.body.mouth(mouthAt));
  cubeWorld(d.target, jet.end);
  const inWay = d.waited < PATIENCE && dragons.some(o => o !== d && solid(o) && o.body.points.some(p => {
    if (jet.closestPointToPoint(p, true, onJet).distanceTo(p) >= FIRE_GAP) return false;
    nearest.copy(p);
    return true;
  }));
  if (!inWay) { d.waited = 0; return false; }
  d.waited += dt;
  jet.delta(away);
  d.step.set(-away.y, away.x, 0).normalize();
  if (d.step.dot(nearest.sub(jet.start)) > 0) d.step.negate();
  d.step.multiplyScalar(1.1);
  return true;
}

/** True while the player is dragging the model, or it is still coasting from a flick. */
const turning = () => Boolean(press?.dragged) || Math.hypot(fling.yaw, fling.pitch) > 0.8;

/** How far towards the camera a dragon must stay so the turning model never sweeps through it. */
const frontDepth = () => Math.min(4.5, bounds.far * cell + 0.5);

const facing = c => worldNormal(c, wn).z > -0.2;

/** The best cube of the dragon's colour that it can hit cleanly from where its mouth is now. */
function clearCube(d, from) {
  const ranked = grid.exposed(d.color)
    .map(c => {
      cubeWorld(c, wp);
      return { c, score: wp.distanceTo(from) - wp.z * 0.7 + (facing(c) ? 0 : 8) };
    })
    .sort((a, b) => a.score - b.score);
  return ranked.slice(0, 40).find(r => clearShot(from, r.c))?.c;
}

/**
 * While the model turns the dragon keeps burning without a pause. It stays in front
 * of the model, picks whatever it can see from there, and only slides across when
 * nothing of its colour is in view.
 */
function holdSteady(d, dt) {
  const b = d.body;
  const wanted = !d.hold && d.body.count - d.pending > 0;
  b.mouth(mouthAt);
  let clear = Boolean(d.target) && clearShot(mouthAt, d.target);
  if (wanted && !clear && d.think <= 0) {
    d.think = 0.1;
    const next = clearCube(d, mouthAt);
    if (next) {
      if (d.target) d.target.reserved = false;
      next.reserved = true;
      d.target = next;
      clear = true;
    }
  }
  if (d.target) {
    cubeWorld(d.target, d.focus);
    d.blocked = clear ? 0 : d.blocked + dt;
    if (d.blocked > 0.15) { // out of sight: drift round toward its open side
      firingSpot(d.target, hover);
      d.spot.x += (hover.x - d.spot.x) * Math.min(1, dt * 4);
      d.spot.y += (hover.y - d.spot.y) * Math.min(1, dt * 4);
    }
  }
  const ease = Math.min(1, dt * 8);
  d.spot.x += (THREE.MathUtils.clamp(d.spot.x, -3.5, 3.5) - d.spot.x) * ease;
  d.spot.y += (THREE.MathUtils.clamp(d.spot.y, MODEL_Y - 2.8, MODEL_Y + 2.2) - d.spot.y) * ease;
  d.spot.z += (Math.max(d.spot.z, frontDepth()) - d.spot.z) * ease;
  aim.copy(d.spot);
  aim.x += Math.cos(b.time * 2.3) * 0.22;
  aim.y += Math.sin(b.time * 3.1) * 0.18 + lane(d)[1];
  aim.z += lane(d)[0];
  aim.add(d.step);
  keepApart(d, aim, dt);
  b.steer(aim, 9.5, dt);
  b.lookAt = d.target ? d.focus : null;
  // a clean line fires at once; otherwise never wait more than a moment
  if (d.target && d.cooldown <= 0 && (clear || d.blocked > 0.5) && !holdFire(d, dt)) {
    d.blocked = 0;
    shoot(d);
  }
}

function updateDragon(d, dt) {
  const b = d.body;
  d.age += dt;
  d.think -= dt;
  d.cooldown -= dt;
  d.step.multiplyScalar(Math.exp(-3 * dt));
  let parked = null;

  if (d.state === 'born') { // climbing up out of the shell
    updateBirth(d, dt);
    if (d.age >= BIRTH) {
      if (d.body.count <= 0) retire(d); // a booster did its work for it
      else { d.state = 'seek'; d.age = 0; }
    }
  }

  if (d.state === 'seek' && !retarget(d)) d.state = 'home';

  if (d.state === 'hunt') {
    if (!d.target && !retarget(d)) {
      if (!d.pending) { d.state = 'home'; b.lookAt = null; }
    }
    if (d.state === 'hunt' && turning()) holdSteady(d, dt);
    else if (d.state === 'hunt') {
      if (d.target) cubeWorld(d.target, d.focus);
      // hover outside an open side of the cube, weaving gently while breathing fire
      if (d.target) d.spot.lerp(firingSpot(d.target, hover), Math.min(1, dt * 6));
      const [depth, height] = lane(d);
      post.copy(d.spot);
      post.y += height;
      post.z += depth;
      aim.copy(post);
      aim.x += Math.cos(b.time * 2.3) * 0.22;
      aim.y += Math.sin(b.time * 3.1) * 0.18;
      aim.z += 0.15;
      const far = aim.distanceTo(b.pos);
      if (far > 1.4) { // swoop in on a curve instead of a straight line
        aim.z += Math.min(far * 0.3, 1.6);
        wn.set(b.pos.y - aim.y, aim.x - b.pos.x, 0).normalize();
        aim.addScaledVector(wn, Math.sin(b.time * 4) * Math.min((far - 1.4) * 0.35, 0.8));
      }
      aim.add(d.step);
      keepApart(d, aim, dt);
      b.steer(aim, 9.5, dt);
      const reach = b.pos.distanceTo(d.focus);
      b.lookAt = reach < 3.2 ? d.focus : null;
      if (d.target && d.cooldown <= 0 && reach < 3.3) {
        // fire only down a clear line, or from the open side itself
        d.blocked += dt;
        const ready = b.pos.distanceTo(post) < 0.75 || clearShot(b.mouth(wp), d.target) || d.blocked > 2;
        if (ready && !holdFire(d, dt)) {
          d.blocked = 0;
          shoot(d);
        }
      }
    }
  } else if (d.state === 'home' || d.state === 'rest') {
    b.lookAt = null;
    if (d.think <= 0) {
      d.think = 0.22;
      if (retarget(d)) {
        if (d.coiled) { // spring off the stick
          b.vel.set(0, 6, 4);
          fx.spray(b.pos, d.hex, 16, { speed: 4, size: 0.24, life: 0.45, drag: 3 });
          sfx.wake();
        }
        d.coiled = false;
        return b.render(dt, null);
      }
    }
    const base = d.slot.base;
    if (d.state === 'home') {
      aim.set(base.x + Math.sin(b.time * 6) * 0.35, base.y + 1.2, 0.9);
      const way = Math.min(1, b.pos.distanceTo(aim) / 3); // settle onto its own stick at the end
      aim.z += lane(d)[0] * way;
      keepApart(d, aim, dt, way);
      const left = b.steer(aim, 8.5, dt);
      if (left < 0.65) { d.state = 'rest'; d.tiedFx = false; d.coiled = true; sfx.tie(); }
    } else {
      b.coil(base, dt);
      b.vel.set(0, 1, 0);
      parked = wp.set(base.x, base.y + 0.38, base.z);
      if (!d.tiedFx && b.coilT >= 0.95) { // the knot snaps tight
        d.tiedFx = true;
        const knot = new THREE.Vector3(base.x, base.y + 1.1, 0.6);
        fx.billboard('ring', knot, 0xffd34d, 0.5, 2.6, 0.4, { additive: false });
        fx.spray(knot, 0xffd34d, 14, { speed: 3, size: 0.17, life: 0.5, drag: 3, glow: true });
        sfx.tie();
      }
    }
  } else if (d.state === 'chest') {
    // one happy loop on the way home
    const swirl = Math.max(0, 1 - d.age / 0.9);
    aim.set(Math.sin(d.age * 9) * 1.5 * swirl, MOUTH.y - 0.25 - Math.cos(d.age * 9) * 0.9 * swirl, 3.3);
    keepApart(d, aim, dt, swirl);
    if (b.steer(aim, 9.5, dt) < 0.55 && swirl < 0.3) { d.state = 'enter'; b.shrink = MOUTH; d.age = 0; }
  } else if (d.state === 'enter') {
    aim.set(0, MOUTH.y, -5);
    b.vel.lerp(wn.subVectors(aim, b.pos).setLength(6.5), Math.min(1, dt * 14));
    if (b.pos.z > -4.8) b.pos.addScaledVector(b.vel, dt);
    if (b.pos.z <= -4.5 || d.age > 2.3) {
      d.state = 'done';
      chest.pulse = 1;
      fx.billboard('star', MOUTH, 0xa8fff4, 1, 5.5, 0.45, { spin: 2 });
      fx.billboard('ring', MOUTH, d.hex, 1, 5, 0.5, { additive: false });
      fx.spray(MOUTH, d.hex, 22, { speed: 6, size: 0.3, life: 0.7, drag: 3, lift: -3 });
      fx.spray(MOUTH, 0x85fff3, 18, { speed: 5, size: 0.18, life: 0.6, drag: 3, glow: true });
      sfx.chest();
    }
  }

  if (d.state !== 'rest') b.follow();
  updateHusk(d);
  b.render(dt, d.state === 'rest' ? parked : null);

  // juicy droplets and sparkles shed by a flying dragon
  if (d.state !== 'rest' && d.state !== 'done' && b.available > 0 && b.vel.length() > 2.2) {
    d.drip -= dt;
    if (d.drip <= 0 && b.fit(b.tailPos) > 0.5) {
      d.drip = 0.045;
      drift.randomDirection().multiplyScalar(0.7);
      fx.dot(b.tailPos, d.hex, { v: drift, size: 0.1 + Math.random() * 0.16, life: 0.55, lift: -2.2, drag: 1.5, grow: 0.2 });
      if (Math.random() < 0.35) fx.dot(b.tailPos, 0xffffff, { v: drift.multiplyScalar(1.6), size: 0.13, life: 0.35, glow: true });
    }
  }
}

// ---- boosters -----------------------------------------------------------------------
// Smashing cubes also takes the same number off a waiting ball or dragon of that colour,
// so what is left to burn always matches what is left to burn it with.
const boosters = { hammer: 0, swap: 0, bomb: 0 };
let armed = null; // a booster waiting for the player to pick a cube

function resetBoosters() {
  for (const k in boosters) boosters[k] = 3;
  armed = null;
  showBoosters();
}

function showBoosters() {
  for (const button of document.querySelectorAll('#boosters button')) {
    const k = button.dataset.boost;
    button.querySelector('b').textContent = boosters[k];
    button.classList.toggle('on', armed === k);
    button.classList.toggle('spent', !boosters[k]);
  }
}

function spend(kind) {
  boosters[kind]--;
  armed = null;
  stuckTime = 0;
  showBoosters();
  updateHud();
}

function useBooster(kind) {
  sfx.unlock();
  if (!started || over) return;
  if (!boosters[kind]) { sfx.deny(); return toast('None left this level'); }
  if (kind === 'swap') return swapBalls();
  armed = armed === kind ? null : kind;
  showBoosters();
  if (armed) toast(kind === 'hammer' ? 'Tap a cube to clear it' : 'Tap the reef to start a whirlpool');
}

/** Deal the waiting balls out again, with something useful at the front. */
function swapBalls() {
  const all = columns.flat();
  if (all.length < 2) return toast('No eggs to shuffle');
  const from = new Map(columns.flatMap((col, i) => col.map(b => [b, colX(i)])));
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  const useful = all.findIndex(b => grid.hasExposed(b.color));
  if (useful > 0) all.unshift(...all.splice(useful, 1));
  const sizes = columns.map(c => c.length);
  columns = columns.map(() => []);
  for (let row = 0, n = 0; n < all.length; row++) {
    columns.forEach((col, i) => {
      if (row >= sizes[i]) return;
      const b = all[n++];
      b.side = from.get(b) - colX(i);
      b.at = row + 0.35;
      b.speed = b.wait = 0;
      col.push(b);
    });
  }
  sfx.launch();
  spend('swap');
}

/** Take one off whoever was going to burn a cube of this colour: the deepest ball first. */
function takeCount(color) {
  let ball = null, col = null, depth = -1;
  for (const c of columns) c.forEach((b, row) => { if (b.color === color && row > depth) { ball = b; col = c; depth = row; } });
  if (ball) {
    if (--ball.count > 0) {
      drawNumber(ball.label.material.map.image, ball.count, color);
      ball.label.material.map.needsUpdate = true;
    } else {
      fx.spray(ball.group.position, COLORS[color], 10, { speed: 3, size: 0.18, life: 0.4, drag: 3 });
      col.splice(col.indexOf(ball), 1);
      freeBall(ball);
    }
    return;
  }
  const d = dragons.filter(o => o.color === color && o.body.count - o.pending > 0)
    .sort((a, b) => (a.state === 'born') - (b.state === 'born'))[0];
  if (!d) return;
  d.body.removeFish();
  d.body.setCount(d.body.count - 1);
  if (d.body.count - d.pending <= 0 && d.target) { d.target.reserved = false; d.target = null; }
  if (d.body.count <= 0 && d.state !== 'born') retire(d);
}

function smash(c) {
  const holder = dragons.find(d => d.target === c);
  if (holder) { holder.target = null; c.reserved = false; }
  if (!c.alive || c.reserved) return false; // a fireball is already on its way
  const at = cubeWorld(c, new THREE.Vector3());
  const normal = worldNormal(c, new THREE.Vector3());
  breakCube(c);
  fx.destroy(at, spinGroup.getWorldQuaternion(quat), cell, COLORS[c.c], normal, COLORS[c.c]);
  takeCount(c.c);
  return true;
}

/** Use the armed booster on whatever cube is under the pointer. */
function strike(ray) {
  const found = ray.intersectObject(mesh).find(h => grid.cubes[h.instanceId]?.alive);
  if (!found) return false;
  const centre = grid.cubes[found.instanceId];
  const reach = armed === 'bomb' ? 1.8 : 0;
  const struck = grid.cubes.filter(c => c.alive && Math.hypot(c.x - centre.x, c.y - centre.y, c.z - centre.z) <= reach);
  const at = cubeWorld(centre, new THREE.Vector3());
  if (!struck.filter(smash).length) return false;
  fx.billboard('star', at, 0xffe27a, 0.6, armed === 'bomb' ? 5 : 2.4, 0.35, { spin: 4 });
  fx.billboard('ring', at, 0xffffff, 0.5, armed === 'bomb' ? 4.5 : 2, 0.4, { additive: false });
  sfx.crack();
  spend(armed);
  return true;
}

for (const button of document.querySelectorAll('#boosters button')) button.onclick = () => useBooster(button.dataset.boost);

// ---- messages -----------------------------------------------------------------------
let toastTimer;
function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 1300);
}

// ---- loop ----------------------------------------------------------------------------
let clock = 0;

function update(dt) {
  clock += dt;
  idleTime = press?.dragged ? 0 : idleTime + dt;
  if (!press?.dragged) { // coast after a flick
    rotateModel(fling.yaw * dt, fling.pitch * dt);
    const keep = Math.pow(0.02, dt);
    fling.yaw *= keep;
    fling.pitch *= keep;
  }
  // left alone, the model slowly turns about its own axis, whichever way up it is
  autoSpin += ((idleTime > 1.2 ? 0.2 : 0) - autoSpin) * Math.min(1, dt * 1.5);
  spinGroup.quaternion.multiply(turn.setFromAxisAngle(AXIS_Y, autoSpin * dt));
  tiltGroup.updateMatrixWorld(true);

  dragons.forEach(d => updateDragon(d, dt));
  updateShots(dt);
  for (let i = dragons.length - 1; i >= 0; i--) {
    if (dragons[i].state === 'done') {
      dragons[i].body.dispose();
      dragons.splice(i, 1);
    }
  }

  for (const [c, age] of wobbles) {
    const t = age + dt;
    if (!c.alive) { wobbles.delete(c); continue; }
    if (t > 0.34) { setCube(c, 1); wobbles.delete(c); continue; }
    setCube(c, 1 + Math.sin(t * 30) * 0.17 * (1 - t / 0.34));
    wobbles.set(c, t);
  }
  fx.update(dt);

  updateQueue(dt);

  slots.forEach(s => s.update(dt, clock));

  chest.pulse = Math.max(0, chest.pulse - dt * 2.2);
  chest.group.scale.setScalar(chest.scale * (1 + Math.sin(chest.pulse * Math.PI) * 0.08));
  chest.group.rotation.z = Math.sin(clock * 1.3) * 0.02;
  chest.glow.material.opacity = 0.08 + Math.sin(clock * 4) * 0.04 + chest.pulse * 0.5;

  updateHint();
  checkEnd(dt);
}

/** On the first taps of level 1, point at a ball that can eat something. */
function updateHint() {
  let column = -1;
  if (started && !over && level === 1 && taps < 3 && !dragons.some(d => d.state !== 'rest')) {
    column = columns.findIndex(c => c.length && grid.hasExposed(c[0].color));
  }
  halo.visible = column >= 0;
  $('hand').classList.toggle('hidden', column < 0);
  if (column < 0) return;
  halo.position.set(colX(column), ROW_Y[0], 0.2);
  halo.scale.setScalar(1 + Math.sin(clock * 6) * 0.05);
  const p = V(colX(column) - 0.3, ROW_Y[0] - 0.46, 1).project(camera);
  $('hand').style.left = (p.x + 1) * 50 + '%';
  $('hand').style.top = (1 - p.y) * 50 + '%';
}

function checkEnd(dt) {
  if (over) return;
  if (!grid.left && !dragons.length && !shots.length) return finish(true);
  const stuck = slots.every(s => s.dragon?.state === 'rest' && !grid.hasExposed(s.dragon.color));
  stuckTime = stuck && !shots.length ? stuckTime + dt : 0;
  const rescue = boosters.hammer + boosters.bomb > 0;
  if (rescue && stuckTime > 1.2 && stuckTime - dt <= 1.2) toast('Stuck! Use a shell or whirlpool');
  if (stuckTime > (rescue ? 9 : 1.2) && !demo) finish(false);
}

function finish(won) {
  over = true;
  $('endTitle').textContent = won ? (level === 5 ? 'Five reefs restored!' : 'Reef Restored!') : 'No Room Left!';
  $('endText').textContent = won ? 'Every fish brought its treasure to the chest.' : 'All five coral perches are full and no fish can reach a cube.';
  $('endBtn').textContent = won ? (level === 5 ? 'Play again' : 'Next Level') : 'Try Again';
  $('endArt').classList.toggle('hidden', !won);
  $('end').classList.remove('hidden');
  $('end').dataset.won = won ? '1' : '';
  if (won) sfx.win(); else sfx.lose();
}

// ---- input -----------------------------------------------------------------------------
const canvas = $('gl');

canvas.addEventListener('pointerdown', e => {
  sfx.unlock();
  press = { x: e.clientX, y: e.clientY, last: e.clientX, lastY: e.clientY, time: performance.now(), dragged: false };
  fling.yaw = fling.pitch = 0; // a touch stops a coasting model
  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener('pointermove', e => {
  if (!press) return;
  if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 12) press.dragged = true;
  const r = canvas.getBoundingClientRect();
  if (press.dragged && (press.y - r.top) / r.height < 0.62) {
    const dx = (e.clientX - press.last) / r.width;
    const dy = (e.clientY - press.lastY) / r.width;
    rotateModel(dx * 4.5, dy * 4.5);
    fling.yaw = dx * 40;
    fling.pitch = dy * 40;
    press.time = performance.now();
    idleTime = 0;
  }
  press.last = e.clientX;
  press.lastY = e.clientY;
});

canvas.addEventListener('pointerup', e => {
  const p = press;
  press = null;
  if (p?.dragged && performance.now() - p.time > 90) fling.yaw = fling.pitch = 0; // held still, then let go
  if (!p || p.dragged) return;
  const r = canvas.getBoundingClientRect();
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  if (armed && (e.clientY - r.top) / r.height < 0.54) {
    if (!strike(ray)) toast('Tap right on a cube');
    return;
  }
  columns.forEach((col, i) => {
    // the front place counts too, so a quick second tap lands while the next ball slides in
    const near = col.length && Math.min(ray.ray.distanceSqToPoint(col[0].group.position), ray.ray.distanceSqToPoint(V(colX(i), ROW_Y[0], 0)));
    if (col.length && near < 1.15) launch(i);
    else if (col.slice(1, 3).some(b => ray.ray.distanceSqToPoint(b.group.position) < 0.6)) col[0].shake = 0.3;
  });
});
canvas.addEventListener('pointercancel', () => { press = null; fling.yaw = fling.pitch = 0; });

addEventListener('keydown', e => {
  const i = Number(e.key) - 1;
  if (started && i >= 0 && i < COLUMNS) launch(i);
});

$('speed').onclick = () => {
  speed = speed === 1 ? 2 : 1;
  $('speed').querySelector('span').textContent = speed + 'x';
  $('speed').classList.toggle('on', speed === 2);
};
$('retry').onclick = () => (demo ? tieDemo() : loadLevel(level));
$('mute').onclick = () => {
  sfx.unlock();
  $('mute').classList.toggle('off', sfx.toggle());
};
$('endBtn').onclick = () => loadLevel($('end').dataset.won ? (level === 5 ? 1 : level + 1) : level);
$('play').onclick = () => {
  sfx.unlock();
  started = true;
  $('start').classList.add('hidden');
};

loadLevel(level);

/** ?demo=tie : send dragons straight to the stands to watch them wind up. */
function tieDemo() {
  loadLevel(1);
  [0, 1, 2, 3, 0].forEach((column, i) => setTimeout(() => {
    if (!launch(column)) return;
    dragons[dragons.length - 1].hold = true;
  }, 400 + i * 650));
  toast('Coral perch demo: press restart to watch again');
}
if (demo) {
  started = true;
  $('start').classList.add('hidden');
  tieDemo();
}

let last = performance.now();
renderer.setAnimationLoop(now => {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  for (let i = 0; i < speed; i++) update(dt);
  renderer.render(scene, camera);
});

// handle for automated playtests
window.__game = {
  launch,
  tick: () => update(1 / 60), // one frame without drawing it
  flock: () => ({ dragons, shots }),
  boost: useBooster,
  boosters,
  load: loadLevel,
  hold() { dragons.forEach(d => (d.hold = true)); },
  advance(seconds) {
    for (let t = 0; t < seconds; t += 1 / 60) update(1 / 60);
    renderer.render(scene, camera);
  },
  state: () => ({
    level, left: grid.left, total, over,
    title: over ? $('endTitle').textContent : null,
    fronts: columns.map(c => c[0] && { color: c[0].color, count: c[0].count, open: grid.exposed(c[0].color).length }),
    balls: columns.flat().length,
    dragons: dragons.map(d => ({ color: d.color, count: d.body.count, state: d.state })),
  }),
};
