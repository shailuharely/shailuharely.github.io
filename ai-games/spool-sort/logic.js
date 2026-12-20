// Rules ported from Baggage Flow (Flow.cs): bags -> spools, bays -> yarn blocks.
export const CAP = 30, LOOP = 36, SPACING = 1.2, SPEED = 7, WIND = 0.25;
// seconds between spools leaving a tray, and from leaving to being ready to board
export const GAP = 0.15, LANDED = 0.6;
// Cells along a branch: 0 is on the main loop, 1 the first floor cell. Spools only stop from 1 on.
export const stopAt = path => Math.max(1, path.length - 2.2); // front of the line, short of the block
export const PITCH = 0.8; // between spools in line
export const lineRoom = path => Math.floor((stopAt(path) - 1) / PITCH) + 1;

// Belt cells of the 9x11 grid, clockwise from bottom centre: left, up, right, down.
export function track(d) {
  const t = ((d % LOOP) + LOOP) % LOOP;
  if (t < 4) return [4 - t, 0];
  if (t < 14) return [0, t - 4];
  if (t < 22) return [t - 14, 10];
  if (t < 32) return [8, 10 - (t - 22)];
  return [8 - (t - 32), 0];
}
const distanceOf = ([x, y]) =>
  x === 0 ? 4 + y : y === 10 ? 14 + x : x === 8 ? 22 + 10 - y : x <= 4 ? 4 - x : 32 + 8 - x;

export function create(level) {
  const s = {
    lanes: level.lanes.map(l => l.map(([color, count]) => ({ color, count }))),
    blocks: level.blocks.map(([x, y, w, h, color, count, rail], id) => ({ id, x, y, w, h, color, total: count, left: count, claimed: 0, route: null, ...rail })),
    walls: level.walls,
    slots: Array(CAP).fill(null), // one spool per slot
    feed: [], jobs: [], events: [], phase: 0, time: 0, nextId: 1, status: 'play'
  };
  routes(s);
  return s;
}

// Flood open floor from the belt. A finished block exposes its neighbours.
export function routes(s) {
  const map = new Map(), parent = new Map(), seen = new Set(), queue = [];
  const key = (x, y) => y * 9 + x;
  for (const [x, y] of s.walls) map.set(key(x + 1, y + 1), 'wall');
  for (const b of s.blocks) {
    // a designed level fixes the conveyor branch (path) and which block must go first (after)
    b.route = b.path && b.left && !s.blocks[b.after]?.left ? b.path : null;
    if (b.left) for (let i = 0; i < b.w; i++) for (let j = 0; j < b.h; j++) map.set(key(b.x + i + 1, b.y + j + 1), b);
  }
  for (let x = 0; x <= 8; x++) for (let y = 0; y <= 10; y++) if (!x || !y || x === 8 || y === 10) queue.push([x, y]);
  while (queue.length) {
    let [x, y] = queue.shift();
    const k = key(x, y);
    if (seen.has(k)) continue;
    seen.add(k);
    const cell = map.get(k);
    if (cell === 'wall') continue;
    if (cell) {
      if (!cell.route && !cell.path) {
        const path = [[x, y]];
        for (let p = parent.get(k); p; p = parent.get(key(...p))) path.unshift(p);
        cell.route = path; // belt cell ... floor cells ... block cell
      }
      continue;
    }
    for (const [u, v] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      if (u <= 0 || u >= 8 || v <= 0 || v >= 10 || parent.has(key(u, v))) continue;
      parent.set(key(u, v), [x, y]);
      queue.push([u, v]);
    }
  }
}

export const load = s => s.feed.length + s.slots.filter(Boolean).length;

export function launch(s, lane) {
  const group = s.lanes[lane]?.[0];
  if (s.status !== 'play' || !group || load(s) + group.count > CAP) return false;
  s.lanes[lane].shift();
  // strictly one by one: a second tap on the lane queues behind the spools still in its tray
  const waiting = s.feed.filter(p => p.lane === lane && p.born > s.time);
  const first = Math.max(s.time, ...waiting.map(p => p.born + GAP)), top = Math.max(0, ...waiting.map(p => p.row + 1));
  for (let i = 0; i < group.count; i++) s.feed.push({ id: s.nextId++, color: group.color, lane, born: first + i * GAP, seat: i, row: top + Math.floor(i / 3) });
  s.feed.sort((a, b) => a.born - b.born);
  s.events.push('tap');
  return true;
}

const wants = (b, color) => b.route && b.color === color && b.left > b.claimed;

export function step(s, dt) {
  if (s.status !== 'play') return;
  s.time += dt;
  const move = SPEED * dt, old = s.phase;
  s.phase = (old + move) % LOOP;

  for (let i = 0; i < CAP; i++) {
    const before = (old + i * SPACING) % LOOP;
    const passed = d => (d - before + LOOP) % LOOP < move;
    const spool = s.slots[i];
    if (!spool) {
      // The flight from the tray takes 0.25s; then board the next empty slot at the entry.
      if (s.feed.length && s.time - s.feed[0].born > LANDED && passed(0)) { // track(0) = bottom centre
        const next = s.feed.shift();
        s.slots[i] = { ...next, boarded: s.time };
      }
      continue;
    }
    // a spool turns off only if the line will have room when it gets there; otherwise it rides on
    const block = s.blocks.find(b => wants(b, spool.color) && passed(distanceOf(b.route[0]))
      && s.jobs.filter(j => j.block === b && j.windAt + WIND > s.time + stopAt(b.route) / SPEED).length < lineRoom(b.route));
    if (!block) continue;
    block.claimed++;
    s.slots[i] = null;
    const travel = stopAt(block.route) / SPEED;
    // spools line up on the branch and fill one after another
    const windAt = Math.max(s.time + travel, block.free || 0);
    block.free = windAt + WIND;
    s.jobs.push({ ...spool, block, path: block.route, start: s.time, windAt });
  }

  let changed = false;
  s.jobs = s.jobs.filter(j => {
    if (s.time < j.windAt + WIND) return true;
    j.block.left--;
    j.block.claimed--;
    s.events.push('pop');
    s.events.push({ done: j });
    if (!j.block.left) { changed = true; s.events.push('unlock'); }
    return false;
  });
  if (changed) routes(s);

  if (s.blocks.every(b => !b.left)) { s.status = 'won'; s.events.push('win'); return; }
  const stuck = !s.jobs.length && !s.feed.length
    && !s.slots.some(p => p && s.blocks.some(b => wants(b, p.color)))
    && !s.lanes.some(l => l.length && l[0].count + load(s) <= CAP);
  if (stuck) { s.status = 'lost'; s.events.push('fail'); }
}
