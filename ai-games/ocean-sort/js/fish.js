// The number on an egg is the number of fish in its shoal. One fish leaves for
// each cube, carries it to the treasure chest and stays there.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const eyeGeo = new THREE.SphereGeometry(1, 12, 8);
const palettes = new Map();
const shoalBody = new THREE.Object3D();
const shoalShapes = [[1, 0.85], [0.85, 1.15], [0.93, 1.04]];

// A beveled side silhouette keeps the tiny fish readable even when 40 hatch.
const profile = new THREE.Shape();
profile.moveTo(-0.45, 0);
profile.bezierCurveTo(-0.42, 0.20, -0.20, 0.29, 0.04, 0.28);
profile.bezierCurveTo(0.29, 0.27, 0.48, 0.10, 0.53, 0);
profile.bezierCurveTo(0.49, -0.17, 0.24, -0.28, -0.04, -0.27);
profile.bezierCurveTo(-0.30, -0.26, -0.44, -0.13, -0.45, 0);
const fishBodyGeo = new THREE.ExtrudeGeometry(profile, {
  depth: 0.12, bevelEnabled: true, bevelThickness: 0.045,
  bevelSize: 0.045, bevelSegments: 2, curveSegments: 6,
});
fishBodyGeo.translate(0, 0, -0.06);

function flatShape(points, z) {
  const shape = new THREE.Shape();
  shape.moveTo(...points[0]);
  for (const point of points.slice(1)) shape.lineTo(...point);
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape);
  geo.translate(0, 0, z);
  return geo;
}
const bellyGeo = flatShape([[-0.31,-0.08],[-0.1,-0.21],[0.17,-0.21],[0.39,-0.1],[0.34,-0.01],[0.02,-0.07]], 0.113);
const tailGeo = flatShape([[-0.42,0],[-0.78,0.23],[-0.68,0],[-0.78,-0.23]], 0.04);
const finGeo = flatShape([[-0.18,0.22],[-0.27,0.39],[0.12,0.25]], 0.045);
const sideFinGeo = flatShape([[-0.11,-0.04],[-0.27,-0.18],[0.02,-0.13]], 0.125);
const eyeWhiteGeo = eyeGeo.clone();
eyeWhiteGeo.scale(0.125, 0.13, 0.045);
eyeWhiteGeo.translate(0.28, 0.105, 0.15);
const eyePupilGeo = eyeGeo.clone();
eyePupilGeo.scale(0.077, 0.084, 0.028);
eyePupilGeo.translate(0.305, 0.105, 0.19);

function palette(color) {
  if (palettes.has(color)) return palettes.get(color);
  const base = new THREE.Color(color);
  const mats = {
    skin: new THREE.MeshPhysicalMaterial({ color: base, roughness: 0.25, clearcoat: 0.85, emissive: base, emissiveIntensity: 0.12 }),
    light: new THREE.MeshPhysicalMaterial({ color: base.clone().lerp(new THREE.Color(0xffffff), 0.55), roughness: 0.28, clearcoat: 0.7 }),
    fin: new THREE.MeshPhysicalMaterial({ color: base.clone().multiplyScalar(0.68), roughness: 0.3, clearcoat: 0.7, side: THREE.DoubleSide }),
    stripe: new THREE.MeshPhysicalMaterial({ color: 0xf5ffff, roughness: 0.3, clearcoat: 0.8 }),
    white: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    pupil: new THREE.MeshBasicMaterial({ color: 0x12364d }),
  };
  palettes.set(color, mats);
  return mats;
}

function piece(group, geometry, material, at, scale, rotation) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...at);
  mesh.scale.set(...scale);
  if (rotation) mesh.rotation.set(...rotation);
  mesh.castShadow = true;
  group.add(mesh);
  return mesh;
}

/** Camera-facing side profile. Kinds vary the fish's proportions. */
export function createFish(color, size = 1, kind = 0) {
  const p = palette(color);
  const fish = new THREE.Group();
  kind %= 3;
  const shape = shoalShapes[kind];
  fish.userData.proportions = shape;
  sizeFish(fish, size);
  piece(fish, fishBodyGeo, p.skin, [0, 0, 0], [1, 1, 1]);
  piece(fish, bellyGeo, p.light, [0, 0, 0], [1, 1, 1]);
  const tail = new THREE.Group();
  tail.position.x = -0.42;
  piece(tail, tailGeo, p.fin, [0.42, 0, 0], [1, 1, 1]);
  fish.add(tail);
  piece(fish, finGeo, p.fin, [0, 0, 0], [1, 1, 1]);
  piece(fish, sideFinGeo, p.fin, [0, 0, 0], [1, 1, 1]);
  piece(fish, eyeWhiteGeo, p.white, [0, 0, 0], [1, 1, 1]);
  piece(fish, eyePupilGeo, p.pupil, [0, 0, 0], [1, 1, 1]);
  fish.userData.tail = tail;
  fish.userData.kind = kind;
  return fish;
}

export function sizeFish(fish, size) {
  const [width, height] = fish.userData.proportions;
  fish.scale.set(size * width, size * height, size);
}

export function orientFish(fish, direction, phase = 0) {
  if (direction.x * direction.x + direction.y * direction.y > 0.001)
    fish.rotation.z = Math.atan2(direction.y, direction.x);
  fish.userData.tail.rotation.y = Math.sin(phase) * 0.45;
}

function numberSprite() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const texture = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, toneMapped: false }));
  sprite.renderOrder = 10;
  sprite.userData.draw = (count, color) => {
    const g = canvas.getContext('2d');
    g.clearRect(0, 0, 128, 128);
    g.beginPath(); g.arc(64, 64, 49, 0, Math.PI * 2);
    g.fillStyle = color; g.fill();
    g.lineWidth = 7; g.strokeStyle = '#d4fcff'; g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 62px Arial Rounded MT Bold, Arial';
    g.lineWidth = 10; g.strokeStyle = '#094163'; g.strokeText(count, 64, 67);
    g.fillStyle = '#fff'; g.fillText(count, 64, 67);
    texture.needsUpdate = true;
  };
  return sprite;
}

export class FishSchool {
  constructor(color, count, start) {
    this.color = color;
    this.css = '#' + new THREE.Color(color).getHexString();
    this.start = start.clone();
    this.points = [start.clone(), start.clone(), start.clone()];
    this.group = new THREE.Group();
    this.available = count;
    this.fishSize = count <= 5 ? 0.55 : count <= 15 ? 0.45 : 0.36;
    const p = palette(color);
    this.shoalMeshes = [
      [fishBodyGeo, p.skin], [bellyGeo, p.light], [tailGeo, p.fin],
      [finGeo, p.fin], [sideFinGeo, p.fin],
      [eyeWhiteGeo, p.white], [eyePupilGeo, p.pupil],
    ].map(([geo, material]) => new THREE.InstancedMesh(geo, material, count));
    for (const mesh of this.shoalMeshes) {
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
    this.badge = numberSprite();
    this.group.add(this.badge);
    this.setCount(count);
    this.vel = V();
    this.heading = V(0, 1, 0.3);
    this.time = Math.random() * 8;
    this.born = 0;
    this.coilT = 0;
    this.shrink = null;
    this.lookAt = null;
  }

  get pos() { return this.points[0]; }
  get tailPos() { return this.points[2]; }
  get numberShown() { return THREE.MathUtils.smoothstep(this.born, 0.2, 0.5); }

  setCount(count) {
    this.count = count;
    this.badge.userData.draw(count, this.css);
  }

  releaseFish() {
    if (this.available <= 0) return null;
    const kind = (this.available - 1) % 3;
    this.available--;
    return createFish(this.color, 0.32, kind);
  }

  removeFish() {
    if (this.available > 0) this.available--;
  }

  steer(target, speed, dt) {
    const delta = target.clone().sub(this.pos);
    this.vel.addScaledVector(delta, 55 * dt);
    this.vel.multiplyScalar(Math.max(0, 1 - 11 * dt));
    if (this.vel.length() > speed) this.vel.setLength(speed);
    this.pos.addScaledVector(this.vel, dt);
    return this.pos.distanceTo(target);
  }

  mouth(out) { return out.copy(this.pos).addScaledVector(this.heading, 0.31); }

  recoil(from) {
    this.vel.addScaledVector(this.pos.clone().sub(from).normalize(), 0.35);
  }

  follow() {
    this.coilT = 0;
    for (let i = 1; i < this.points.length; i++) {
      const toPrev = this.points[i - 1].clone().sub(this.points[i]);
      const gap = i === 1 ? 0.53 : 0.48;
      if (toPrev.length() > gap) this.points[i].addScaledVector(toPrev, Math.min(1, (toPrev.length() - gap) / toPrev.length()));
    }
  }

  coil(base, dt) {
    this.coilT = Math.min(1, this.coilT + dt * 1.8);
    for (let i = 0; i < this.points.length; i++) {
      const angle = this.time * 2.2 + i * 2.1;
      const target = V(base.x + Math.cos(angle) * 0.38, base.y + 1.12 + Math.sin(angle * 1.3) * 0.16, base.z + 0.75 + Math.sin(angle) * 0.2);
      this.points[i].lerp(target, Math.min(1, dt * 8));
    }
  }

  fit(point) {
    const grown = THREE.MathUtils.smoothstep(this.born, 0.15, 0.55);
    if (!this.shrink) return grown;
    return grown * THREE.MathUtils.clamp((point.z - this.shrink.z + 0.2) / 1.15, 0, 1);
  }

  render(dt, parkedAt) {
    this.time += dt;
    this.born += dt;
    const heading = this.lookAt ? this.lookAt.clone().sub(this.pos) : this.vel.clone();
    if (heading.lengthSq() > 0.01) this.heading.lerp(heading.normalize(), Math.min(1, dt * 8)).normalize();
    const size = this.fishSize;
    for (let i = 0; i < this.available; i++) {
      const angle = i * 2.399 + this.time * (parkedAt ? 0.7 : 0.4);
      const radius = 0.12 + Math.sqrt(i) * 0.17;
      const point = this.points[i % 3];
      shoalBody.position.set(
        point.x + Math.cos(angle) * radius,
        point.y + Math.sin(angle) * radius * 0.65 + Math.sin(this.time * 5 + i) * 0.04,
        point.z + Math.sin(angle * 1.7) * 0.1,
      );
      const fit = Math.max(0.001, this.fit(shoalBody.position));
      const s = size * fit;
      const shape = shoalShapes[i % 3];
      shoalBody.rotation.z = Math.atan2(this.heading.y, this.heading.x) + Math.sin(this.time * 6 + i * 2) * 0.13;
      shoalBody.scale.set(shape[0] * s, shape[1] * s, s);
      shoalBody.updateMatrix();
      for (const mesh of this.shoalMeshes) mesh.setMatrixAt(i, shoalBody.matrix);
    }
    for (const mesh of this.shoalMeshes) {
      mesh.count = this.available;
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.badge.position.copy(parkedAt || this.points[1]).add(V(0, 0.52, 0.45));
    this.badge.scale.setScalar(parkedAt ? 0.7 : 0.55);
    this.badge.material.opacity = this.numberShown;
    this.badge.visible = this.count > 0;
  }

  dispose() {
    this.group.removeFromParent();
    for (const mesh of this.shoalMeshes) mesh.dispose();
    this.badge.material.map.dispose();
    this.badge.material.dispose();
  }
}
