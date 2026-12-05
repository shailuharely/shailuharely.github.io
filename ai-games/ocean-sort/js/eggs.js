// Smooth candy balls, with the same shell cut into three hatching pieces.
import * as THREE from 'three';

const RADIUS = 0.8;

/** The shell is a true ball. */
export const eggGeometry = new THREE.SphereGeometry(RADIUS, 64, 48);
const coreGeometry = new THREE.SphereGeometry(RADIUS * 0.93, 24, 18);

const textures = new Map();

/** A very subtle vertical tint gives the underside depth and a blue bounce. */
function candyMap(color) {
  if (textures.has(color)) return textures.get(color);
  const base = new THREE.Color(color);
  const bounce = new THREE.Color(0x8acaff);
  const pixels = new Uint8Array(4 * 128 * 4);
  for (let y = 0; y < 128; y++) {
    const v = y / 127; // Three.js sphere UV: bottom to top
    const tint = base.clone().multiplyScalar(0.78 + 0.22 * v);
    if (v < 0.3) tint.lerp(bounce, (0.3 - v) * 0.12);
    tint.convertLinearToSRGB();
    for (let x = 0; x < 4; x++) {
      const i = (y * 4 + x) * 4;
      pixels[i] = Math.round(THREE.MathUtils.clamp(tint.r, 0, 1) * 255);
      pixels[i + 1] = Math.round(THREE.MathUtils.clamp(tint.g, 0, 1) * 255);
      pixels[i + 2] = Math.round(THREE.MathUtils.clamp(tint.b, 0, 1) * 255);
      pixels[i + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(pixels, 4, 128, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  textures.set(color, map);
  return map;
}

export function eggMaterial(color) {
  return new THREE.MeshPhysicalMaterial({
    map: candyMap(color), roughness: 0.23, metalness: 0,
    clearcoat: 1, clearcoatRoughness: 0.11,
    emissive: color, emissiveIntensity: 0.08,
    specularIntensity: 0.85,
  });
}

// ---- the opened shell: three clean pieces --------------------------------

/** A zigzag between -1 and 1 that repeats every whole number. */
const zig = x => Math.abs(((x % 1) + 1) % 1 - 0.5) * 4 - 1;
const capEdge = phi => 0.98 + 0.11 * zig((phi / (Math.PI * 2)) * 9);      // where the cap parts
const seam = (at, theta) => at + 0.13 * zig(theta * 1.9) * Math.sin(theta); // where the halves part

/** A patch of the shell; `place(u, v)` gives its angles round (phi) and down (theta). */
function patch(place, around, down) {
  const position = [], normal = [], uv = [], index = [];
  for (let j = 0; j <= down; j++) for (let i = 0; i <= around; i++) {
    const [phi, theta] = place(i / around, j / down);
    const n = [-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta)];
    normal.push(...n);
    position.push(...n.map(k => k * RADIUS));
    uv.push(phi / (Math.PI * 2), 1 - theta / Math.PI);
  }
  const row = around + 1;
  for (let j = 0; j < down; j++) for (let i = 0; i < around; i++) {
    const b = j * row + i, a = b + 1, c = b + row, d = c + 1;
    index.push(a, b, d, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

const cap = patch((u, v) => {
  const phi = u * Math.PI * 2;
  return [phi, v * capEdge(phi)];
}, 108, 14);

/** One lower half, between the seam at `from` and the seam at `to`. */
const half = (from, to) => patch((u, v) => {
  let theta = 1 + v * (Math.PI - 1), phi = 0;
  for (let k = 0; k < 4; k++) { // the two crack lines depend on each other: settle them
    phi = THREE.MathUtils.lerp(seam(from, theta), seam(to, theta), u);
    theta = capEdge(phi) + v * (Math.PI - capEdge(phi));
  }
  return [phi, theta];
}, 54, 30);

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const FRONT = Math.PI / 2;

// each piece turns about its pivot and travels along `travel` as the ball opens
const PARTS = [
  { geometry: cap, pivot: V(0, RADIUS * 0.8, 0), away: V(0, 1, 0), travel: V(0.55, 1.15, 0.35), spin: V(-0.5, 0.3, -0.85) },
  { geometry: half(-FRONT, FRONT), pivot: V(-0.2, -RADIUS * 0.85, 0), away: V(-1, 0, 0), travel: V(-0.62, -0.05, 0.25), spin: V(0.22, -0.35, 1.05) },
  { geometry: half(FRONT, FRONT * 3), pivot: V(0.2, -RADIUS * 0.85, 0), away: V(1, 0, 0), travel: V(0.62, -0.05, 0.25), spin: V(0.22, 0.35, -1.05) },
];
for (const part of PARTS) part.geometry.translate(-part.pivot.x, -part.pivot.y, -part.pivot.z);

/** The ball ready to open, with a warm light inside showing through the cracks. */
export function crackedEgg(color) {
  const outer = eggMaterial(color);
  const inner = new THREE.MeshStandardMaterial({ color: 0xfff0d2, emissive: 0x8a6c48, roughness: 0.6, side: THREE.BackSide });
  for (const m of [outer, inner]) m.transparent = true;
  const group = new THREE.Group();
  const pieces = PARTS.map(part => {
    const piece = new THREE.Group();
    piece.add(new THREE.Mesh(part.geometry, inner), new THREE.Mesh(part.geometry, outer));
    piece.position.copy(part.pivot);
    Object.assign(piece.userData, part);
    group.add(piece);
    return piece;
  });
  const light = new THREE.Mesh(coreGeometry, new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).lerp(new THREE.Color(0xfff6c0), 0.75), transparent: true, depthWrite: false,
  }));
  group.add(light);
  return { group, pieces, light, materials: [outer, inner] };
}
