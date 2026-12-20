// Game rules, no rendering. Same rules as OrbitGame.cs / FleetMovement.cs.
export const DOCKS = 5;

export function createGame(level) {
  const [w, h, d] = level.size;
  const cubes = new Map(); // key -> {x,y,z,c}
  const key = (x, y, z) => x + ',' + y + ',' + z;
  let i = 0;
  for (let y = 0; y < h; y++) for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
    const c = level.cells[i++];
    if (c) cubes.set(key(x, y, z), { x, y, z, c, key: key(x, y, z), taken: false });
  }
  const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const near = a => DIRS.map(([x, y, z]) => key(a.x + x, a.y + y, a.z + z));
  const open = {}; // color -> exposed cubes
  const expose = a => (open[a.c] ??= new Set()).add(a);
  for (const a of cubes.values()) if (near(a).some(k => !cubes.has(k))) expose(a);

  const lanes = level.lanes.map(l => l.map(([c, n]) => ({ c, n, flying: 0, slot: -1 })));
  const slots = Array(DOCKS).fill(null);

  return {
    cubes, lanes, slots, total: cubes.size,
    deploy(lane) {
      const slot = slots.indexOf(null);
      if (slot < 0 || !lanes[lane]?.length) return null;
      const p = lanes[lane].shift();
      p.slot = slot;
      return (slots[slot] = p);
    },
    // Reserve the lowest-cost free exposed cube for this crew, or null.
    claim(p, cost) {
      if (p.flying >= p.n) return null;
      let best = null, score = Infinity;
      for (const a of open[p.c] ?? []) {
        if (a.taken) continue;
        const s = cost ? cost(a) : 0;
        if (s < score) { score = s; best = a; if (!cost) break; }
      }
      if (best) {
        best.taken = true;
        // Once every crew member is out, the saucer leaves and frees its dock.
        if (++p.flying >= p.n) { slots[p.slot] = null; p.slot = -1; }
      }
      return best;
    },
    // Contact: remove the cube. Returns true when this crew's last cube is mined.
    mine(p, a) {
      cubes.delete(a.key);
      open[a.c].delete(a);
      for (const k of near(a)) if (cubes.has(k)) expose(cubes.get(k));
      p.flying--;
      return --p.n === 0;
    },
    reachable: c => [...(open[c] ?? [])].some(a => !a.taken),
    blocked() {
      return slots.every(p => p && p.flying === 0 && !this.reachable(p.c));
    },
    // Send docked crews home and dock the reachable front group instead.
    rescue() {
      const back = slots.filter(p => p && p.flying === 0);
      for (const p of back) {
        slots[p.slot] = null;
        const lane = lanes.reduce((a, b) => (b.length < a.length ? b : a));
        lane.push(p);
      }
      // promote a reachable match to the front of its lane
      for (const lane of lanes) {
        const i = lane.findIndex(p => this.reachable(p.c));
        if (i >= 0) { lane.unshift(...lane.splice(i, 1)); return true; }
      }
      return false;
    },
  };
}
