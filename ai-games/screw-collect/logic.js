// Game rules and level layout, no rendering. Same rules as the Unity Rules.cs.
export const HOLES = 6, DOCK = 5, EMPTY = -1;
// each level is a picture (top row first) built in layers, one colour each, listed back to front (palette indexes)
const SHAPES = [
  { colors: [4, 5, 0], rows: [ // small: a red heart
    '.XX.XX.',
    'XXXXXXX',
    'XXXXXXX',
    '.XXXXX.',
    '..XXX..',
    '...X...',
  ] },
  // hard: a yellow front over buried patches of every other colour, and a box order (`seed`)
  // that offers buried colours early, so careless taps fill the dock
  { colors: [4, 1, 3, 5], inside: [0, 4, 2, 1], late: 0.8, seed: 76, rows: [ // big: a yellow star
    '.....X.....',
    '....XXX....',
    '....XXX....',
    'XXXXXXXXXXX',
    '.XXXXXXXXX.',
    '..XXXXXXX..',
    '...XXXXX...',
    '..XXXXXXX..',
    '..XXX.XXX..',
    '.XXX...XXX.',
    '.XX.....XX.',
  ] },
];
export const LEVELS = SHAPES.length;
export const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

export function newGame(level, trySeed, tryLate) {
  const { rows, colors, inside, late: boxLate, seed: boxSeed } = SHAPES[(level - 1) % LEVELS], depth = colors.length;
  const at = new Map(), cells = [];
  rows.forEach((row, r) => [...row].forEach((ch, x) => {
    if (ch !== 'X') return;
    const y = rows.length - 1 - r;
    for (let z = 0; z < depth; z++) {
      const color = colors[z];
      at.set(`${x},${y},${z}`, cells.length);
      cells.push({ x, y, z, color, taken: false });
    }
  }));
  for (const c of cells) c.nb = DIRS.map(([dx, dy, dz]) => at.get(`${c.x + dx},${c.y + dy},${c.z + dz}`) ?? -1);
  // a hard level: any cube showing a face keeps the two skin colours, the covered ones get the others
  if (inside) for (const c of cells) {
    c.color = c.nb.includes(-1) ? (c.z >= depth / 2 ? 5 : 3) : inside[(Math.floor(c.x / 2) + 2 * Math.floor(c.y / 2) + c.z) % inside.length];
  }
  const mid = [(rows[0].length - 1) / 2, (rows.length - 1) / 2, (depth - 1) / 2];
  const grid = inside ? [] : [...Array(9).keys()].map(i => colors[depth - 1 - i % depth]);
  // exactly enough boxes for every screw
  const queue = [];
  for (const color of new Set(cells.map(c => c.color))) {
    const need = Math.ceil(cells.filter(c => c.color === color).length / HOLES) - grid.filter(c => c === color).length;
    for (let i = 0; i < need; i++) queue.push(color);
  }
  for (let i = queue.length - 1, seed = trySeed ?? boxSeed ?? 7; i > 0; i--) { // fixed seed, so a level is the same every time
    seed = seed * 48271 % 2147483647;
    const j = seed % (i + 1);
    [queue[i], queue[j]] = [queue[j], queue[i]];
  }
  if (inside) { // boxes for covered colours come first: skin colours are pushed `late` of the way back
    const late = tryLate ?? boxLate;
    const sorted = queue.map((c, i) => [i / queue.length + (c === 5 || c === 3 ? late : 0), c]).sort((a, b) => a[0] - b[0]);
    queue.splice(0, queue.length, ...sorted.map(x => x[1]));
    grid.push(...queue.splice(0, 9));
  }
  return { mid, cells, grid, queue, dock: Array(DOCK).fill(null), free: [...Array(DOCK).keys()], nextId: 0, over: false };
}

export const isOpen = (g, c, d) => c.nb[d] < 0 || g.cells[c.nb[d]].taken;
export const exposed = (g, c) => !c.taken && DIRS.some((_, d) => isOpen(g, c, d));

// Tap the box at grid position `pos`. `rank` picks which exposed screws go first (higher wins).
// `usable` lets the view refuse a slot whose old box is still on screen.
export function tap(g, pos, rank = () => 0, usable = () => true) {
  const color = g.grid[pos], next = g.free.findIndex(usable);
  if (pos >= 3 || g.over || color === EMPTY || next < 0) return []; // only the top row can be taken
  const [slot] = g.free.splice(next, 1);
  const box = { color, n: 0, id: g.nextId++ };
  g.dock[slot] = box;
  const events = [{ type: 'dock', pos, slot, id: box.id, color }];
  // the boxes below slide up a row, and the new one joins at the bottom of the column
  for (; pos + 3 < g.grid.length; pos += 3) {
    g.grid[pos] = g.grid[pos + 3];
    events.push({ type: 'slide', pos });
  }
  g.grid[pos] = g.queue.shift() ?? EMPTY;
  events.push({ type: 'refill', pos, color: g.grid[pos] });

  // every docked box takes what it can reach; taking a screw can uncover more
  for (let again = true; again;) {
    again = false;
    g.dock.forEach((b, s) => {
      if (!b) return;
      const open = g.cells.map((c, i) => i).filter(i => g.cells[i].color === b.color && exposed(g, g.cells[i]))
        .map(i => [rank(g.cells[i]), i]).sort((a, z) => z[0] - a[0]).slice(0, HOLES - b.n);
      for (const [, i] of open) {
        g.cells[i].taken = true;
        events.push({ type: 'screw', id: b.id, cell: i, hole: b.n++ });
        again = true;
      }
      if (b.n === HOLES || !g.cells.some(c => c.color === b.color && !c.taken)) {
        g.dock[s] = null;
        g.free.push(s);
        events.push({ type: 'leave', slot: s, id: b.id });
        again = true;
      }
    });
  }
  if (g.cells.every(c => c.taken)) { g.over = true; events.push({ type: 'win' }); }
  else if (!g.dock.includes(null)) { g.over = true; events.push({ type: 'lose' }); }
  return events;
}
