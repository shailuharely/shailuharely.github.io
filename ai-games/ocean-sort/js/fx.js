// Pooled visual effects: soft particles, cube shards, flashes and shock rings.
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/addons/RoundedBoxGeometry.js';

const rand = (a, b) => a + Math.random() * (b - a);

/** One draw call of round soft dots. */
class Dots {
  constructor(scene, max, additive) {
    this.max = max;
    this.list = [];
    const g = new THREE.BufferGeometry();
    const attr = (name, size) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(max * size), size).setUsage(THREE.DynamicDrawUsage));
    attr('position', 3); attr('tint', 3); attr('size', 1); attr('alpha', 1);
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { scale: { value: 1000 } },
      vertexShader: `
        attribute vec3 tint; attribute float size; attribute float alpha;
        uniform float scale; varying vec3 vTint; varying float vAlpha;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = size * scale / -mv.z;
          vTint = tint; vAlpha = alpha;
        }`,
      fragmentShader: `
        varying vec3 vTint; varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = (1.0 - smoothstep(0.35, 1.0, d)) * vAlpha;
          if (a < 0.01) discard;
          float core = 1.0 - smoothstep(0.0, 0.65, d);
          gl_FragColor = vec4(mix(vTint, vec3(1.0), core * 0.35), a);
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(g, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 6 : 5;
    scene.add(this.points);
  }

  add(p) {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push(p);
  }

  update(dt) {
    const a = this.points.geometry.attributes;
    let n = 0;
    this.list = this.list.filter(p => (p.age += dt) < p.life);
    for (const p of this.list) {
      const t = p.age / p.life;
      p.v.multiplyScalar(Math.exp(-p.drag * dt));
      p.v.y += p.lift * dt;
      p.p.addScaledVector(p.v, dt);
      a.position.setXYZ(n, p.p.x, p.p.y, p.p.z);
      a.tint.setXYZ(n, p.c.r, p.c.g, p.c.b);
      a.size.setX(n, p.size * (1 + (p.grow - 1) * t));
      a.alpha.setX(n, p.alpha * Math.min(1, t * 12 + 0.35) * (1 - t * t));
      n++;
    }
    this.points.geometry.setDrawRange(0, n);
    a.position.needsUpdate = a.tint.needsUpdate = a.size.needsUpdate = a.alpha.needsUpdate = true;
  }
}

function ringTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const fill = g.createRadialGradient(64, 64, 30, 64, 64, 63);
  fill.addColorStop(0, 'rgba(255,255,255,0)');
  fill.addColorStop(0.72, 'rgba(255,255,255,.95)');
  fill.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = fill;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function starTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const glow = g.createRadialGradient(64, 64, 0, 64, 64, 62);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(0.25, 'rgba(255,255,255,.65)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#fff';
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, r = i % 2 ? 9 : 62;
    g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
  }
  g.fill();
  return new THREE.CanvasTexture(c);
}

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.soft = new Dots(scene, 1600, false);
    this.glow = new Dots(scene, 900, true);

    this.shardMax = 420;
    this.shards = [];
    this.shardMesh = new THREE.InstancedMesh(
      new RoundedBoxGeometry(1, 1, 1, 2, 0.22),
      new THREE.MeshPhysicalMaterial({ roughness: 0.35, clearcoat: 0.5, emissive: 0x222222 }),
      this.shardMax,
    );
    this.shardMesh.frustumCulled = false;
    this.shardMesh.castShadow = true;
    this.shardMesh.count = 0;
    this.shardMesh.setColorAt(0, new THREE.Color());
    scene.add(this.shardMesh);
    this.dummy = new THREE.Object3D();

    this.textures = { ring: ringTexture(), star: starTexture() };
    this.billboards = [];
    this.ghosts = [];
    this.ghostGeo = new RoundedBoxGeometry(1, 1, 1, 2, 0.2);
  }

  setScale(pixels) {
    this.soft.material.uniforms.scale.value = pixels;
    this.glow.material.uniforms.scale.value = pixels;
  }

  dot(pos, color, { v, size = 0.3, life = 0.4, drag = 2, lift = 0, grow = 0.4, alpha = 1, glow = false } = {}) {
    (glow ? this.glow : this.soft).add({
      p: pos.clone(), v: v ? v.clone() : new THREE.Vector3(), c: new THREE.Color(color),
      size, life, drag, lift, grow, alpha, age: 0,
    });
  }

  spray(pos, color, n, { speed = 3, spread = 0.1, ...opts } = {}) {
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(speed * rand(0.35, 1));
      const p = pos.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(spread));
      this.dot(p, color, { ...opts, v, size: (opts.size || 0.25) * rand(0.6, 1.3), life: (opts.life || 0.45) * rand(0.7, 1.3) });
    }
  }

  billboard(kind, pos, color, from, to, life, { additive = true, spin = 0 } = {}) {
    const material = new THREE.SpriteMaterial({
      map: this.textures[kind], color, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const s = new THREE.Sprite(material);
    s.position.copy(pos);
    s.scale.setScalar(from);
    s.renderOrder = 7;
    this.scene.add(s);
    this.billboards.push({ s, from, to, life, age: 0, spin });
  }

  /** A cube heats up, swells and blows apart into glossy crumbs. */
  destroy(pos, quat, cell, color, normal, fire) {
    const hot = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.55);
    const ghost = new THREE.Mesh(this.ghostGeo, new THREE.MeshBasicMaterial({ color: hot, transparent: true }));
    ghost.position.copy(pos);
    ghost.quaternion.copy(quat);
    this.scene.add(ghost);
    this.ghosts.push({ m: ghost, size: cell, age: 0, life: 0.13 });

    const base = new THREE.Color(color);
    for (let i = 0; i < 8; i++) {
      const off = new THREE.Vector3(i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1).multiplyScalar(cell * 0.24).applyQuaternion(quat);
      const v = off.clone().normalize().multiplyScalar(rand(1.6, 3.4)).addScaledVector(normal, rand(1.2, 2.8));
      v.y += rand(0.8, 2.6);
      if (this.shards.length >= this.shardMax) this.shards.shift();
      this.shards.push({
        p: pos.clone().add(off), v, size: cell * rand(0.3, 0.47), age: -0.05, life: rand(0.5, 0.8), color: base,
        r: new THREE.Euler(rand(0, 6), rand(0, 6), 0), w: new THREE.Vector3(rand(-12, 12), rand(-12, 12), rand(-12, 12)),
      });
    }
    this.billboard('star', pos.clone().addScaledVector(normal, cell * 0.6), hot, cell, cell * 3.6, 0.2, { spin: 4 });
    this.billboard('ring', pos.clone().addScaledVector(normal, cell * 0.7), fire, cell * 0.8, cell * 4.2, 0.28, { additive: false });
    this.spray(pos, fire, 7, { speed: 3.4, size: 0.2, life: 0.45, lift: 1.5, drag: 3.5 });
    this.spray(pos, hot, 4, { speed: 4.5, size: 0.13, life: 0.35, drag: 3, glow: true });
    this.dot(pos.clone().addScaledVector(normal, cell), 0xffffff, { size: 0.55, life: 0.5, lift: 1.2, grow: 2.6, alpha: 0.3 });
  }

  update(dt) {
    this.soft.update(dt);
    this.glow.update(dt);

    this.shards = this.shards.filter(s => (s.age += dt) < s.life);
    this.shards.forEach((s, i) => {
      const t = Math.max(0, s.age / s.life);
      s.v.y -= 13 * dt;
      s.v.multiplyScalar(Math.exp(-1.3 * dt));
      s.p.addScaledVector(s.v, dt);
      s.r.x += s.w.x * dt; s.r.y += s.w.y * dt; s.r.z += s.w.z * dt;
      this.dummy.position.copy(s.p);
      this.dummy.rotation.copy(s.r);
      this.dummy.scale.setScalar(Math.max(0.001, s.size * (1 - t * t * t)));
      this.dummy.updateMatrix();
      this.shardMesh.setMatrixAt(i, this.dummy.matrix);
      this.shardMesh.setColorAt(i, s.color);
    });
    this.shardMesh.count = this.shards.length;
    this.shardMesh.instanceMatrix.needsUpdate = true;
    this.shardMesh.instanceColor.needsUpdate = true;

    this.billboards = this.billboards.filter(b => {
      b.age += dt;
      const t = Math.min(1, b.age / b.life);
      b.s.scale.setScalar(b.from + (b.to - b.from) * (1 - (1 - t) ** 3));
      b.s.material.opacity = 1 - t * t;
      b.s.material.rotation += b.spin * dt;
      if (t < 1) return true;
      b.s.removeFromParent();
      b.s.material.dispose();
      return false;
    });

    this.ghosts = this.ghosts.filter(g => {
      g.age += dt;
      const t = Math.min(1, g.age / g.life);
      g.m.scale.setScalar(g.size * (1 + Math.sin(t * Math.PI * 0.7) * 0.4));
      g.m.material.opacity = 1 - t ** 3;
      if (t < 1) return true;
      g.m.removeFromParent();
      g.m.material.dispose();
      return false;
    });
  }

  clear() {
    this.soft.list = [];
    this.glow.list = [];
    this.shards = [];
    this.billboards.forEach(b => (b.age = b.life));
    this.ghosts.forEach(g => (g.age = g.life));
    this.update(0.001);
  }
}
