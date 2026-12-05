// Coral perches give resting fish a place to circle while they wait.
import * as THREE from 'three';

const satin = (color, extra = {}) => new THREE.MeshPhysicalMaterial({
  color, roughness: 0.27, clearcoat: 0.65, clearcoatRoughness: 0.16, ...extra,
});
const porcelain = satin(0xffa289, { emissive: 0xa63f63, emissiveIntensity: 0.13 });
const edge = satin(0xffe6b8, { emissive: 0x578b92, emissiveIntensity: 0.08 });

function add(parent, geometry, material, y = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.y = y;
  m.castShadow = true;
  parent.add(m);
  return m;
}

const elastic = t => (t >= 1 ? 1 : 1 - Math.exp(-6 * t) * Math.cos(t * 11));

export class Stand {
  constructor(base) {
    this.base = base;
    this.group = new THREE.Group();
    this.group.position.copy(base);
    this.dragon = null;
    this.shake = 0;
    this.rise = 0;   // 0 = empty post, 1 = raised for a dragon
    this.knot = 0;   // ring closing around a tied dragon
    this.colorMat = satin(0xffffff, { emissiveIntensity: 0.12 });

    const pad = new THREE.Group();
    pad.rotation.x = 0.16;
    this.group.add(pad);
    add(pad, new THREE.CylinderGeometry(0.57, 0.65, 0.13, 64), porcelain, 0.015);
    add(pad, new THREE.CylinderGeometry(0.43, 0.48, 0.025, 64), edge, 0.09);
    this.rim = add(pad, new THREE.TorusGeometry(0.43, 0.027, 12, 64), porcelain, 0.104);
    this.rim.rotation.x = Math.PI / 2;

    this.post = add(this.group, new THREE.CylinderGeometry(0.077, 0.082, 1, 32), porcelain);
    this.tip = add(this.group, new THREE.SphereGeometry(0.115, 32, 24), porcelain);
    for (const side of [-1, 1]) {
      const branch = add(this.group, new THREE.CylinderGeometry(0.045, 0.065, 0.42, 12), porcelain, 0.72);
      branch.position.x = side * 0.17;
      branch.rotation.z = -side * 0.72;
      const bud = add(this.group, new THREE.SphereGeometry(0.09, 16, 12), edge, 0.88);
      bud.position.x = side * 0.31;
    }

    this.ring = add(this.group, new THREE.TorusGeometry(0.46, 0.028, 10, 48), this.colorMat, 1.1);
    this.ring.rotation.x = Math.PI / 2 + 0.18;
    this.update(0, 0);
  }

  reserve(dragon, color) {
    this.dragon = dragon;
    this.colorMat.color.setHex(color);
  }

  update(dt, clock) {
    const d = this.dragon;
    const tied = d?.state === 'home' || d?.state === 'rest';
    this.rise = Math.max(0, Math.min(1, this.rise + (tied ? dt * 1.7 : -dt * 3)));
    this.knot = d?.state === 'rest' && d.body.coilT > 0.93 ? Math.min(1, this.knot + dt * 1.8) : 0;
    this.shake = Math.max(0, this.shake - dt);
    this.group.position.x = this.base.x + Math.sin(clock * 60) * this.shake * 0.3;

    const height = 1.3 + (tied ? elastic(this.rise) : this.rise) * 0.03;
    this.post.scale.y = height;
    this.post.position.y = 0.08 + height / 2;
    this.tip.position.y = 0.08 + height;

    this.ring.visible = this.knot > 0;
    this.ring.scale.setScalar(1 + (1 - elastic(this.knot)) * 0.7);

    if (!d) this.colorMat.color.setHex(0xffffff);
    this.colorMat.emissive.copy(this.colorMat.color).multiplyScalar(d ? 0.16 + Math.sin(clock * 6) * 0.06 : 0.06);
  }
}
