// Pure game rules: level shapes, cube exposure and ball queues. No Three.js here.
import { LOOK } from './look.js';

export const COLORS = LOOK.colors;

export const SLOTS = 5;
export const COLUMNS = 4;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const key = (x, y, z) => `${x},${y},${z}`;
const blob = (x, z, cx, cz, r) => Math.abs(x - cx) + Math.abs(z - cz) <= r;

// ---- shapes ---------------------------------------------------------------

/**
 * A puffy heart that teaches waiting: 20 red cubes show on it (a little heart on the
 * front and one on the back) and 20 more are sealed in the middle.
 */
function heart() {
  const flat = (x, y) => {
    const u = x / 5.7, v = y / 5 + 0.12;
    return (u * u + v * v - 1) ** 3 - u * u * v ** 3 <= 0;
  };
  // how many cubes deep into the outline a spot is: the middle puffs out further
  const inset = (x, y) => {
    for (let r = 1; r < 3; r++) {
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) if (!flat(x + i, y + j)) return r;
    }
    return 3;
  };
  const cells = new Map();
  for (let x = -7; x <= 7; x++) for (let y = -7; y <= 7; y++) {
    if (!flat(x, y)) continue;
    const half = inset(x, y);
    for (let z = -half; z <= half; z++) cells.set(key(x, y, z), { x, y, z });
  }
  const sides = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const beside = c => sides.map(([i, j, k]) => cells.get(key(c.x + i, c.y + j, c.z + k)));
  const onSurface = c => beside(c).some(n => !n);
  // cubes glimpsed through a corner gap take the skin colour too, so layers never peek out
  const glimpsed = c => [-1, 1].some(i => [-1, 0, 1].some(j => [-1, 1].some(k =>
    !cells.has(key(c.x + i, c.y + j, c.z + k)) || !cells.has(key(c.x + i, c.y + k, c.z + j)) || !cells.has(key(c.x + j, c.y + i, c.z + k)))));
  const badge = (x, y) => (y === 2 && Math.abs(x) === 1) || (y === 1 && Math.abs(x) <= 2) || (y === 0 && Math.abs(x) <= 1);
  return [...cells.values()].map(at => {
    const { x, y, z } = at;
    let c;
    if (onSurface(at) || (glimpsed(at) && !(Math.abs(x) <= 2 && (y === 0 || y === 1) && (z === -1 || z === 0)))) {
      const front = !cells.has(key(x, y, z + 1)) || !cells.has(key(x, y, z - 1));
      if (front && badge(x, y)) c = 'red';
      else c = inset(x, y) === 1 ? 'pink' : 'white';
    } else if (Math.abs(x) <= 2 && (y === 0 || y === 1) && (z === -1 || z === 0)) c = 'red'; // the secret
    else c = beside(at).some(onSurface) ? (y > 0 ? 'yellow' : 'cyan') : 'purple';
    return { x, y, z, c };
  });
}

function donut() {
  const out = [];
  const R = 8.2, r = 3.4, H = 3;
  for (let x = -9; x <= 9; x++) for (let z = -9; z <= 9; z++) {
    const d = Math.hypot(x, z);
    if (d > R || d < r) continue;
    for (let y = 0; y < H; y++) {
      let c = 'orange';
      if (y === H - 1) {
        const a = Math.atan2(z, x);
        const wave = Math.sin(a * 3) * 1.4 + 5.7;
        c = 'pink';
        if (Math.abs(d - wave) < 0.75) c = 'white';
        else if (Math.abs(d - wave + 1.4) < 0.7 && Math.sin(a * 2) > -0.3) c = 'cyan';
        if (blob(x, z, 0, -6, 2) || blob(x, z, 6, 2, 2) || blob(x, z, -6, 3, 2)) c = 'yellow';
        if (blob(x, z, 5, -4, 2) || blob(x, z, -5, -2, 1) || blob(x, z, 1, 6, 1)) c = 'purple';
      } else if (y === H - 2) {
        c = d > 5.8 ? 'pink' : 'yellow';
        // red is sealed inside the ring: covered above, below and on every side
        const buried = [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([i, j]) => {
          const n = Math.hypot(x + i, z + j);
          return n <= R && n >= r;
        });
        if (buried) c = 'red';
      }
      out.push({ x, y: y - 1, z, c });
    }
  }
  return out;
}

function pagoda() {
  const out = new Map();
  const put = (x, y, z, c) => out.set(key(x, y, z), { x, y, z, c });
  const wheel = ['red', 'yellow', 'green', 'blue'];
  for (let y = -7; y <= 7; y++) for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) put(x, y, z, 'white');
  [[-6, 6, 0], [-1, 5, 1], [4, 4, 2]].forEach(([y0, rad, off]) => {
    for (let y = y0; y < y0 + 2; y++) for (let x = -rad; x <= rad; x++) for (let z = -rad; z <= rad; z++) {
      const d = Math.hypot(x, z);
      if (d > rad + 0.2 || (Math.abs(x) <= 1 && Math.abs(z) <= 1)) continue;
      const sector = Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 8);
      let c = wheel[(sector + off) % 4];
      if (d < 3) c = 'purple';
      put(x, y, z, c);
    }
  });
  return [...out.values()];
}

function pearl() {
  const out = [];
  const R = 5.4;
  for (let x = -6; x <= 6; x++) for (let y = -6; y <= 6; y++) for (let z = -6; z <= 6; z++) {
    const d = Math.hypot(x, y, z);
    if (d > R) continue;
    // onion layers: each shell hides the colours of the next one
    const swirl = Math.sin(Math.atan2(z, x) * 4 + y * 0.8) > 0.2;
    let c;
    if (d > 4.3) c = swirl ? 'white' : 'red';
    else if (d > 3.1) c = y > 0 ? 'yellow' : 'blue';
    else if (d > 1.8) c = swirl ? 'green' : 'purple';
    else c = y > 0 ? 'pink' : 'cyan';
    out.push({ x, y, z, c });
  }
  return out;
}

export const SHAPES = [
  { name: 'Heart', build: heart, tilt: 0.22 },
  { name: 'Donut', build: donut, cell: 0.53, tilt: 0.92 },
  { name: 'Lucky Tower', build: pagoda, cell: 0.56, tilt: 0.42 },
  { name: 'Sea Pearl', build: pearl, cell: 0.72, tilt: 0.38 },
];

// ---- grid ------------------------------------------------------------------

// the six faces of a cube: top, bottom and the four sides (diagonals never count)
const DIRS = [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];

export class Grid {
  static SIDES = DIRS;

  constructor(cubes) {
    this.cubes = cubes.map((c, i) => ({ ...c, id: i, alive: true, reserved: false }));
    this.map = new Map(this.cubes.map(c => [key(c.x, c.y, c.z), c]));
    this.reach = 2 * Math.max(...cubes.map(c => Math.max(Math.abs(c.x), Math.abs(c.y), Math.abs(c.z)))) + 1;
    this.left = this.cubes.length;
  }

  /** Is a cube sitting right against this face? */
  covered(c, d) {
    return Boolean(this.map.get(key(c.x + d[0], c.y + d[1], c.z + d[2]))?.alive);
  }

  /** Is there any cube further out, going straight along d? */
  blocked(c, d) {
    for (let k = 1; k <= this.reach; k++) {
      const n = this.map.get(key(c.x + d[0] * k, c.y + d[1] * k, c.z + d[2] * k));
      if (n && n.alive) return true;
    }
    return false;
  }

  /** Outward direction of the open faces, or null when all six faces are covered. */
  openNormal(c) {
    let nx = 0, ny = 0, nz = 0, first = null;
    for (const d of DIRS) {
      if (this.covered(c, d)) continue;
      first ||= d;
      nx += d[0]; ny += d[1]; nz += d[2];
    }
    if (!first) return null;
    return nx || ny || nz ? [nx, ny, nz] : first;
  }

  exposed(color) {
    return this.cubes.filter(c => c.alive && !c.reserved && c.c === color && this.openNormal(c));
  }

  hasExposed(color) {
    return this.cubes.some(c => c.alive && !c.reserved && c.c === color && this.openNormal(c));
  }

  remove(c) {
    if (!c.alive) return;
    c.alive = false;
    this.left--;
  }

  /** Instantly eat up to n cubes of a colour, peeling as new ones open up. */
  eat(color, n) {
    let eaten = 0;
    while (eaten < n) {
      const open = this.exposed(color);
      if (!open.length) break;
      for (const c of open) {
        if (eaten >= n) break;
        this.remove(c);
        eaten++;
      }
    }
    return eaten;
  }
}

// ---- ball queues -------------------------------------------------------------

/** Peel the shape in a valid order; every chunk becomes one ball. */
function peel(cubes, random) {
  const g = new Grid(cubes);
  const chunks = [];
  while (g.left) {
    const options = Object.keys(COLORS)
      .map(color => ({ color, open: g.exposed(color).length }))
      .filter(o => o.open)
      .sort((a, b) => b.open - a.open);
    const pick = options[Math.floor(random() * Math.min(3, options.length))];
    const want = 14 + Math.floor(random() * 27);
    let count = g.eat(pick.color, want);
    // never leave a tiny remainder of a colour behind
    const rest = g.cubes.filter(c => c.alive && c.c === pick.color).length;
    if (rest && rest < 8) count += g.eat(pick.color, rest);
    chunks.push({ color: pick.color, count });
  }
  return chunks;
}

/** A simple player: used to reject queues that cannot be cleared. */
export function botSolves(cubes, columns, tapFirst = []) {
  const g = new Grid(cubes);
  const cols = columns.map(c => c.slice());
  let slots = tapFirst.map(i => ({ ...cols[i].shift() }));
  const settle = () => {
    let moved = true;
    while (moved) {
      moved = false;
      for (const s of slots) {
        const n = g.eat(s.color, s.count);
        if (n) { s.count -= n; moved = true; }
      }
      slots = slots.filter(s => s.count > 0);
    }
  };
  while (g.left) {
    if (slots.length >= SLOTS) return false;
    let best = -1, score = -1;
    cols.forEach((col, i) => {
      if (!col.length) return;
      const open = g.exposed(col[0].color).length;
      const s = Math.min(1, open / col[0].count) + (open ? 1 : 0) + col.length * 0.001;
      if (s > score) { score = s; best = i; }
    });
    if (best < 0) return false;
    slots.push({ ...cols[best].shift() });
    settle();
  }
  return true;
}

// Opening balls. Level 1: one red dragon with 40, but only 20 red cubes are open, so it
// burns those, ties to its stick and returns later. Level 2: two red balls, all hidden.
const OPENERS = { 1: { color: 'red', balls: 1 }, 2: { color: 'red', balls: 2 } };

export function buildLevel(level) {
  const shape = SHAPES[(level - 1) % SHAPES.length];
  const cubes = shape.build();
  // later levels bury balls deeper behind ones that must wait
  const shuffle = Math.min(0.65, 0.1 + level * 0.12);
  const reach = Math.min(4, 1 + Math.floor(level / 2));
  for (let attempt = 0; ; attempt++) {
    const random = rng(level * 7919 + attempt * 101);
    const columns = Array.from({ length: COLUMNS }, () => []);
    const opener = OPENERS[level];
    for (const chunk of peel(cubes, random).filter(c => c.color !== opener?.color)) {
      const shortest = Math.min(...columns.map(c => c.length));
      const open = columns.filter(c => c.length <= shortest + 1);
      open[Math.floor(random() * open.length)].push(chunk);
    }
    if (attempt < 18) {
      for (const col of columns) for (let i = 0; i + 1 < col.length; i++) {
        if (random() >= shuffle) continue;
        const j = Math.min(col.length - 1, i + 1 + Math.floor(random() * reach));
        [col[i], col[j]] = [col[j], col[i]];
        i++;
      }
    }
    let tapFirst = [];
    if (opener) {
      let rest = cubes.filter(c => c.c === opener.color).length;
      for (let i = 0; i < opener.balls; i++) {
        const count = Math.ceil(rest / (opener.balls - i));
        columns[i].unshift({ color: opener.color, count });
        tapFirst.push(i);
        rest -= count;
      }
    }
    if (botSolves(cubes, columns, tapFirst) || attempt > 20) return { shape, cubes, columns };
  }
}
