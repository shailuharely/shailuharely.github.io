// One thread: it runs from the knit to the spool and winds on turn by turn.
import * as THREE from 'three';

const THICK = 3.2; // thread radius, the same on the spool and in the air
const flangeGeo = new THREE.CylinderGeometry(21, 21, 6, 48), coreGeo = new THREE.CylinderGeometry(7, 7, 40, 32);
const PER_LAYER = 7, layers = [10.5, 15.5].map(r => new THREE.TorusGeometry(r, THICK, 10, 48));

export function createThread({ spoolMats, threadMats, wood }) {
  const mesh = (geo, material, parent) => {
    const m = new THREE.Mesh(geo, material);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  return {
    // an empty spool; userData.fill(f) winds 0..1 of it and returns where the thread is going on
    spool(color) {
      const g = new THREE.Group();
      mesh(coreGeo, wood, g);
      for (const y of [-20, 20]) mesh(flangeGeo, spoolMats[color], g).position.y = y;
      const turns = layers.flatMap(geo => Array.from({ length: PER_LAYER }, (_, i) => {
        const turn = mesh(geo, threadMats[color], g);
        turn.position.y = -13.8 + i * 4.6;
        turn.rotation.x = Math.PI / 2;
        turn.visible = false;
        return turn;
      }));
      g.userData.fill = f => {
        const count = Math.ceil(f * turns.length);
        turns.forEach((turn, i) => turn.visible = i < count);
        const at = turns[Math.max(0, count - 1)];
        return new THREE.Vector3(0, at.position.y, at.geometry.parameters.radius);
      };
      g.rotation.x = 0.45;
      return g;
    },
    strand(group, from, to, color, age) {
      const side = new THREE.Vector3(from.y - to.y, to.x - from.x, 0).normalize();
      const points = Array.from({ length: 13 }, (_, i) => {
        const t = i / 12, arch = Math.sin(t * Math.PI);
        const p = from.clone().lerp(to, t).addScaledVector(side, arch * (6 + 3 * Math.sin(age * 8 - t * 5)));
        p.z += arch * 8;
        return p;
      });
      mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 32, THICK, 8), threadMats[color], group);
    }
  };
}
