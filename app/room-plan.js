/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: developer errors (keys the page translates). */
/**
 * room-plan.js: a one-floor plan inside a rectangle, from a list of rooms with sizes. Pure: no DOM, no model
 * (tools/bimcraft-test/room-plan-test.mjs runs it in Node). Lengths in metres, areas in square metres. No randomness: the same input gives the same plan.
 *
 *   planRooms({ rooms: [{ name, count?, area? | width, depth }], outline?: { width, depth }, wall: { outer, inner }, door: { width }, entrance? })
 *     → { outline { width, depth, auto }, wall, door, entrance (room index), rooms [{ name, asked, given { width, depth, area }, rect { x, y, width, depth }
 *         (the clear inside), ratio, areaOff, shapeOff, within, reached }], walls { outer [{ a, b }], inner [{ a, b }] } (centre lines),
 *         doors [{ room, from (-1: outside), axis 'x'|'y' (the way the wall runs), at (the wall line), s0, width }], outside [names], unreached [names],
 *         tolerance { area, proportion, side } }
 *
 * How: the list is cut into a slicing tree (every cut runs right across the part it divides), so the rooms tile the outline with no gap.
 * Every cut's position follows from the areas; which rooms sit together and which way each cut runs is then searched (swaps, turns,
 * regroupings) for near-square rooms, typed proportions, a door into every room and an entrance on an outer wall.
 */
export const TOLERANCE = { area: 0.05, proportion: 0.10, side: 2.5 };
export const OUTLINE_BIG = 1.15;   // a typed outline more than this times the needed one is refused
export const LIMITS = { rooms: 60, area: 10000, side: 200 };
export const DOOR_CORNER = 0.1;    // a door stands this far from the corner of its stretch
const DOOR_SPARE = 0.2;            // a shared wall must be the door's width plus this
const ENTRANCE_NAMES = ['hall', 'entry', 'lobby', 'corridor'];
const PRIVATE = /bath|toilet|\bwc\b|shower|bed|closet|store|pantry/i;   // a way through these is taken last
const ASPECT_AUTO = 1.5;

const refuse = (key, fill) => { throw Object.assign(new Error(key), { key, fill }); };
const fin = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;
const round2 = (v) => Math.round(v * 100) / 100;

/** The rows of the list as single rooms: count makes "Bedroom 1", "Bedroom 2"… */
export function expandRooms(list) {
  const out = [];
  for (const r of list || []) {
    const name = String(r?.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!name) refuse('roomplan.err.name');
    const count = r.count === undefined || r.count === null || r.count === '' ? 1 : Number(r.count);
    if (!Number.isInteger(count) || count < 1 || count > LIMITS.rooms) refuse('roomplan.err.count', { name, max: LIMITS.rooms });
    const hasW = r.width !== undefined && r.width !== null && r.width !== '', hasD = r.depth !== undefined && r.depth !== null && r.depth !== '';
    let area, width = 0, depth = 0;
    if (hasW || hasD) {
      width = Number(r.width); depth = Number(r.depth);
      if (!fin(width) || !fin(depth) || width < 0.5 || depth < 0.5 || width > LIMITS.side || depth > LIMITS.side) refuse('roomplan.err.sides', { name });
      area = width * depth;
    } else area = Number(r.area);
    if (!fin(area) || area < 0.5 || area > LIMITS.area) refuse('roomplan.err.area', { name });
    for (let i = 1; i <= count; i++) out.push({ name: count > 1 ? name + ' ' + i : name, area, width, depth });
    if (out.length > LIMITS.rooms) refuse('roomplan.err.many', { max: LIMITS.rooms });
  }
  if (!out.length) refuse('roomplan.err.none');
  return out;
}

export function entranceIndex(rooms, named) {
  const lc = (s) => String(s).toLocaleLowerCase('en').trim();
  const bare = (s) => lc(s).replace(/\s+\d+$/, '');
  if (named && lc(named)) {
    const i = rooms.findIndex((r) => lc(r.name) === lc(named));
    const j = i >= 0 ? i : rooms.findIndex((r) => bare(r.name) === lc(named));
    if (j < 0) refuse('roomplan.err.entrance', { name: String(named).slice(0, 80) });
    return j;
  }
  for (const word of ENTRANCE_NAMES) {
    const i = rooms.findIndex((r) => bare(r.name) === word || lc(r.name).split(/[^\p{L}]+/u).includes(word));
    if (i >= 0) return i;
  }
  return rooms.reduce((best, r, i) => (r.area > rooms[best].area ? i : best), 0);
}

// ---- the slicing tree: a leaf is a room number; a node { v: true (the cut runs along y: a left of b) | false (a below b), a, b } --------
const isLeaf = (n) => typeof n === 'number';
const copyTree = (n) => (isLeaf(n) ? n : { v: n.v, a: copyTree(n.a), b: copyTree(n.b) });
const innerNodes = (n, out = []) => { if (!isLeaf(n)) { out.push(n); innerNodes(n.a, out); innerNodes(n.b, out); } return out; };
const leafSlots = (n, out = []) => { if (!isLeaf(n)) for (const k of ['a', 'b']) { if (isLeaf(n[k])) out.push([n, k]); else leafSlots(n[k], out); } return out; };

/** Cells (centre-line rectangles) of every room, and the cut lines, with demand[i] giving each room's share of the area. */
function cut(tree, demand, x0, y0, x1, y1, cells, cuts) {
  if (isLeaf(tree)) { cells[tree] = [x0, y0, x1, y1]; return; }
  const sum = (n) => (isLeaf(n) ? demand[n] : sum(n.a) + sum(n.b));
  const sa = sum(tree.a), f = sa / (sa + sum(tree.b));
  if (tree.v) {
    const x = x0 + (x1 - x0) * f;
    cuts?.push({ v: true, at: x, s0: y0, s1: y1 });
    cut(tree.a, demand, x0, y0, x, y1, cells, cuts); cut(tree.b, demand, x, y0, x1, y1, cells, cuts);
  } else {
    const y = y0 + (y1 - y0) * f;
    cuts?.push({ v: false, at: y, s0: x0, s1: x1 });
    cut(tree.a, demand, x0, y0, x1, y, cells, cuts); cut(tree.b, demand, x0, y, x1, y1, cells, cuts);
  }
}

/** The clear inside of a cell: half a wall off every side (the outer wall's on the outline). */
function clearOf(c, dom, to, ti) {
  const h = (edge, limit) => (Math.abs(edge - limit) < 1e-7 ? to / 2 : ti / 2);
  return [c[0] + h(c[0], dom[0]), c[1] + h(c[1], dom[1]), c[2] - h(c[2], dom[2]), c[3] - h(c[3], dom[3])];
}
const areaOf = (r) => Math.max(0, r[2] - r[0]) * Math.max(0, r[3] - r[1]);

/**
 * The cuts placed so that each room's clear area is its wanted one, inside an outline given (W, D) or, with W = 0, sized here at width / depth = aspect.
 * Rooms typed as width × depth keep their area when a typed outline is a little bigger or smaller; the rooms given by area take the difference.
 */
function fit(tree, ctx, aspect) {
  const { rooms, to, ti, outline } = ctx;
  const n = rooms.length, demand = rooms.map((r) => r.area), want = rooms.map((r) => r.area);
  const total = want.reduce((s, a) => s + a, 0);
  let W = outline ? outline.width : 0, D = outline ? outline.depth : 0;
  let box = total + ti * Math.sqrt(total) * n * 0.6 + to * 4 * Math.sqrt(total);
  const elastic = outline ? rooms.map((r, i) => (r.width ? -1 : i)).filter((i) => i >= 0) : [];
  const cells = new Array(n), clear = new Array(n);
  let dom;
  for (let it = 0; it < 40; it++) {
    if (!outline) { W = Math.sqrt(box * aspect); D = box / W; }
    dom = [to / 2, to / 2, W - to / 2, D - to / 2];
    cut(tree, demand, dom[0], dom[1], dom[2], dom[3], cells);
    let got = 0;
    for (let i = 0; i < n; i++) { clear[i] = clearOf(cells[i], dom, to, ti); got += areaOf(clear[i]); }
    let worst = 0;
    if (!outline) {
      box = Math.max(box * 0.5, box - (got - total));
      worst = Math.abs(got - total) / total;
    }
    let scale = got / total;   // the same share of its wanted area for every room
    let fixed = null;
    if (elastic.length) {
      const stiff = rooms.reduce((s, r) => s + (r.width ? r.area : 0), 0), soft = total - stiff;
      const s = (got - stiff) / soft;
      if (s > 0.5) fixed = s;
    }
    for (let i = 0; i < n; i++) {
      const target = fixed === null ? want[i] * scale : want[i] * (rooms[i].width ? 1 : fixed);
      const have = areaOf(clear[i]);
      const f = have > 1e-6 ? target / have : 2;
      demand[i] *= Math.min(3, Math.max(0.33, f));
      worst = Math.max(worst, Math.abs(f - 1));
    }
    if (worst < 1e-6 && it > 2) break;
  }
  return { W, D, dom, cells, clear, demand };
}

/** The walls two rooms share, with the clear stretch both look onto. */
function sharedWalls(fitted, door) {
  const { cells, clear } = fitted, n = cells.length, out = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const a = cells[i], b = cells[j];
    let axis, at, lo, hi;
    if (Math.abs(a[2] - b[0]) < 1e-7 || Math.abs(b[2] - a[0]) < 1e-7) { axis = 'y'; at = Math.abs(a[2] - b[0]) < 1e-7 ? a[2] : a[0]; lo = Math.max(clear[i][1], clear[j][1]); hi = Math.min(clear[i][3], clear[j][3]); }
    else if (Math.abs(a[3] - b[1]) < 1e-7 || Math.abs(b[3] - a[1]) < 1e-7) { axis = 'x'; at = Math.abs(a[3] - b[1]) < 1e-7 ? a[3] : a[1]; lo = Math.max(clear[i][0], clear[j][0]); hi = Math.min(clear[i][2], clear[j][2]); }
    else continue;
    if (hi - lo < door + DOOR_SPARE - 1e-7) continue;
    out[i].push({ to: j, axis, at, lo, hi }); out[j].push({ to: i, axis, at, lo, hi });
  }
  return out;
}

/** One door into every room, walking outward from the entrance (hall and ordinary rooms are passed before bathrooms and bedrooms). */
function doorTree(shared, rooms, entrance) {
  const n = rooms.length, cost = new Array(n).fill(Infinity), via = new Array(n).fill(null), done = new Array(n).fill(false);
  cost[entrance] = 0;
  const hop = rooms.map((r, i) => (i === entrance ? 1 : PRIVATE.test(r.name) ? 10 : 3));
  for (;;) {
    let best = -1;
    for (let i = 0; i < n; i++) if (!done[i] && cost[i] < Infinity && (best < 0 || cost[i] < cost[best])) best = i;
    if (best < 0) break;
    done[best] = true;
    for (const e of shared[best]) {
      const c = cost[best] + hop[best];
      const longer = c === cost[e.to] && via[e.to] && e.hi - e.lo > via[e.to].edge.hi - via[e.to].edge.lo + 1e-9;
      if (!done[e.to] && (c < cost[e.to] || longer)) { cost[e.to] = c; via[e.to] = { from: best, edge: e }; }
    }
  }
  return { cost, via };
}

/** The entrance room's longest clear side on the outline, long enough for a door. */
function outerSide(fitted, i, door) {
  const { cells, clear, dom } = fitted, c = cells[i], r = clear[i];
  // bottom, top (walls running along x); left, right (along y)
  const edges = [[c[1], dom[1], 'x', r[0], r[2]], [c[3], dom[3], 'x', r[0], r[2]], [c[0], dom[0], 'y', r[1], r[3]], [c[2], dom[2], 'y', r[1], r[3]]];
  let best = null;
  for (const [edge, limit, axis, lo, hi] of edges) {
    if (Math.abs(edge - limit) > 1e-7 || hi - lo < door + DOOR_SPARE - 1e-7) continue;
    if (!best || hi - lo > best.hi - best.lo + 1e-9) best = { axis, at: limit, lo, hi };
  }
  return best;
}

const shapeOff = (room, r) => {
  const w = r[2] - r[0], d = r[3] - r[1];
  if (!(w > 0) || !(d > 0)) return { ratio: 1000, off: 1000 };
  const ratio = Math.max(w, d) / Math.min(w, d);
  if (!room.width) return { ratio, off: Math.max(0, ratio - TOLERANCE.side) };
  const want = Math.max(room.width, room.depth) / Math.min(room.width, room.depth);
  return { ratio, off: Math.max(0, Math.max(ratio / want, want / ratio) - 1 - TOLERANCE.proportion) };   // it may be turned a quarter turn
};

function score(tree, ctx, aspect) {
  ctx.evals++;
  const f = fit(tree, ctx, aspect);
  const { rooms, entrance, door } = ctx, n = rooms.length;
  let s = 0;
  for (let i = 0; i < n; i++) {
    const { ratio, off } = shapeOff(rooms[i], f.clear[i]);
    if (off > 1e-9) s += 100 + 100 * Math.min(off, 20);
    const want = rooms[i].width ? Math.max(rooms[i].width, rooms[i].depth) / Math.min(rooms[i].width, rooms[i].depth) : 1;
    s += 2 * Math.min(Math.abs(ratio / want - 1), 5) / n;
    const aoff = Math.abs(areaOf(f.clear[i]) / rooms[i].area - 1);
    if (aoff > TOLERANCE.area) s += 50 + 100 * aoff;
  }
  const tr = doorTree(sharedWalls(f, door), rooms, entrance);
  for (let i = 0; i < n; i++) s += tr.cost[i] === Infinity ? 1000 : 0.05 * tr.cost[i] / n;
  if (!outerSide(f, entrance, door)) s += 1000;
  if (!ctx.outline) s += Math.abs(aspect - ASPECT_AUTO) * 1.5;
  return s;
}

/** A first tree: the list halved by area, the longer side cut. */
function halve(order, ctx, w, h) {
  if (order.length === 1) return order[0];
  const a = ctx.rooms, total = order.reduce((s, i) => s + a[i].area, 0);
  let run = 0, k = 1, best = Infinity;
  for (let j = 1; j < order.length; j++) {
    run += a[order[j - 1]].area;
    const d = Math.abs(run - total / 2);
    if (d < best) { best = d; k = j; }
  }
  const A = order.slice(0, k), f = A.reduce((s, i) => s + a[i].area, 0) / total, v = w >= h;
  return { v, a: halve(A, ctx, v ? w * f : w, v ? h : h * f), b: halve(order.slice(k), ctx, v ? w * (1 - f) : w, v ? h : h * (1 - f)) };
}
/** A strip tree: rooms taken one after another off the longer side (the hall-first shape). */
function strip(order, ctx, w, h) {
  if (order.length === 1) return order[0];
  const a = ctx.rooms, total = order.reduce((s, i) => s + a[i].area, 0), f = a[order[0]].area / total, v = w >= h;
  return { v, a: order[0], b: strip(order.slice(1), ctx, v ? w * (1 - f) : w, v ? h : h * (1 - f)) };
}

/** Every one-step change of a tree, as [apply, undo] pairs made when asked. */
function moves(tree) {
  const out = [];
  const nodes = innerNodes(tree), slots = leafSlots(tree);
  for (const nd of nodes) {
    out.push(() => { nd.v = !nd.v; return () => { nd.v = !nd.v; }; });
    out.push(() => { const { a, b } = nd; nd.a = b; nd.b = a; return () => { nd.a = a; nd.b = b; }; });
  }
  for (let i = 0; i < slots.length; i++) for (let j = i + 1; j < slots.length; j++) {
    out.push(() => { const [p, k] = slots[i], [q, m] = slots[j], x = p[k], y = q[m]; p[k] = y; q[m] = x; return () => { p[k] = x; q[m] = y; }; });
  }
  // regroup: ((x y) z) ↔ (x (y z)), and swap a child with a grandchild
  for (const nd of nodes) for (const [deep, other] of [['a', 'b'], ['b', 'a']]) {
    for (const g of ['a', 'b']) out.push(() => {
      const c = nd[deep];
      if (isLeaf(c)) return null;
      const o = nd[other], x = c[g], v = nd.v, cv = c.v;
      nd[other] = x; c[g] = o;
      return () => { nd[other] = o; c[g] = x; nd.v = v; c.v = cv; };
    });
  }
  return out;
}

function climb(tree, ctx, aspect, budget) {
  let best = score(tree, ctx, aspect), again = true;
  while (again && ctx.evals < budget) {
    again = false;
    const list = moves(tree);
    for (let m = 0; m < list.length && ctx.evals < budget; m++) {
      // moves refer to the tree as it was listed: after an accepted change the list is made again
      const undo = list[m]();
      if (!undo) continue;
      const s = score(tree, ctx, aspect);
      if (s < best - 1e-7) { best = s; again = true; break; }
      undo();
    }
  }
  return best;
}

function search(ctx) {
  const { rooms, entrance, outline } = ctx, n = rooms.length;
  if (n === 1) {
    const r = rooms[0];
    const aspects = outline ? [outline.width / outline.depth] : [r.width ? (r.width + ctx.to * 2) / (r.depth + ctx.to * 2) : ASPECT_AUTO];
    return { tree: 0, aspect: aspects[0] };
  }
  const bySize = rooms.map((_, i) => i).sort((a, b) => rooms[b].area - rooms[a].area || a - b);
  const rest = bySize.filter((i) => i !== entrance);
  const orders = [bySize, [entrance, ...rest], rooms.map((_, i) => i)];
  const aspects = outline ? [outline.width / outline.depth] : [1.5, 1.35, 1.65, 1.2, 1.8];
  const starts = [];
  for (const aspect of aspects) for (const order of orders) for (const make of [halve, strip]) {
    if (make === strip && n > 14) continue;
    const tree = make(order, ctx, aspect, 1);
    starts.push({ tree, aspect, s: score(tree, ctx, aspect) });
  }
  starts.sort((a, b) => a.s - b.s);
  // a fixed budget of trials, smaller for each when the list is long (the cost of one grows with the list)
  const budget = Math.round(Math.max(2500, Math.min(30000, 600000 / n)));
  const take = n > 20 ? 2 : 6;
  let best = null;
  for (let k = 0; k < Math.min(take, starts.length); k++) {
    const t = copyTree(starts[k].tree);
    const s = climb(t, ctx, starts[k].aspect, ctx.evals + Math.round(budget / take));
    if (!best || s < best.s) best = { tree: t, aspect: starts[k].aspect, s };
  }
  // shake the best one while something is still wrong (a fixed sequence, so the plan is the same every time)
  let seed = 12345;
  const rand = (m) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % m; };
  const stop = ctx.evals + budget;
  while (best.s > 20 && ctx.evals < stop) {
    const t = copyTree(best.tree);
    for (let k = 0; k < 3; k++) { const list = moves(t); list[rand(list.length)](); }
    const aspect = outline ? best.aspect : [1.5, 1.35, 1.65, 1.2, 1.8, 1.05, 2.1][rand(7)];
    const s = climb(t, ctx, aspect, Math.min(stop, ctx.evals + 400));
    if (s < best.s) best = { tree: t, aspect, s };
  }
  return best;
}

/** Cut lines on one line, touching or overlapping, as single runs. */
export function mergeRuns(cuts) {
  const out = [];
  for (const v of [true, false]) {
    const list = cuts.filter((c) => c.v === v).sort((a, b) => a.at - b.at || a.s0 - b.s0);
    let run = null;
    for (const c of list) {
      if (run && Math.abs(c.at - run.at) < 1e-6 && c.s0 <= run.s1 + 1e-6) { run.s1 = Math.max(run.s1, c.s1); continue; }
      run = { v, at: c.at, s0: c.s0, s1: c.s1 };
      out.push(run);
    }
  }
  return out;
}

export function planRooms({ rooms: list, outline = null, wall = {}, door = {}, entrance = '' } = {}) {
  const rooms = expandRooms(list);
  const to = wall.outer > 0 ? wall.outer : 0.184, ti = wall.inner > 0 ? wall.inner : 0.114, dw = door.width > 0 ? door.width : 0.914;
  let out = null;
  if (outline && (outline.width || outline.depth)) {
    const w = Number(outline.width), d = Number(outline.depth);
    if (!fin(w) || !fin(d) || w > 1000 || d > 1000) refuse('roomplan.err.outline');
    out = { width: w, depth: d };
  }
  const ent = entranceIndex(rooms, entrance);
  const total = rooms.reduce((s, r) => s + r.area, 0);
  const base = { rooms, to, ti, door: dw, entrance: ent, evals: 0 };
  if (out) {
    // what the list needs, from an outline sized here; then the typed one against it
    const free = { ...base, outline: null };
    const first = search(free), need = fit(first.tree, free, first.aspect);
    const needArea = need.W * need.D, have = out.width * out.depth;
    const inside = Math.max(0, out.width - 2 * to) * Math.max(0, out.depth - 2 * to);
    const walls = need.W * need.D - total;   // what the walls take in the sized plan
    const fill = { need: round2(needArea), have: round2(have), rooms: round2(total) };
    if (inside <= 0 || have - walls < total * (1 - TOLERANCE.area)) refuse('roomplan.err.small', fill);
    if (have > needArea * OUTLINE_BIG) refuse('roomplan.err.big', fill);
  }
  const ctx = { ...base, outline: out, evals: 0 };
  const found = search(ctx);
  const f = fit(found.tree, ctx, found.aspect);
  if (f.clear.some((c) => c[2] - c[0] < 0.3 || c[3] - c[1] < 0.3)) refuse(out ? 'roomplan.err.small' : 'roomplan.err.thin', { need: round2(total), have: round2(f.W * f.D), rooms: round2(total) });
  const cuts = [], cells = [];
  cut(found.tree, f.demand, f.dom[0], f.dom[1], f.dom[2], f.dom[3], cells, cuts);
  const shared = sharedWalls(f, dw), tr = doorTree(shared, rooms, ent);
  const doors = [];
  const front = outerSide(f, ent, dw);
  if (front) doors.push({ room: ent, from: -1, axis: front.axis, at: front.at, s0: (front.lo + front.hi - dw) / 2, width: dw });
  const order = rooms.map((_, i) => i).filter((i) => tr.via[i]).sort((a, b) => tr.cost[a] - tr.cost[b] || a - b);
  for (const i of order) { const { from, edge } = tr.via[i]; doors.push({ room: i, from, axis: edge.axis, at: edge.at, s0: edge.lo + DOOR_CORNER, width: dw }); }
  const result = rooms.map((r, i) => {
    const c = f.clear[i], w = c[2] - c[0], d = c[3] - c[1], sh = shapeOff(r, c);
    const areaOff = w * d / r.area - 1;
    const reached = tr.cost[i] < Infinity;
    return {
      name: r.name,
      asked: r.width ? { width: r.width, depth: r.depth, area: r.area } : { area: r.area },
      given: { width: w, depth: d, area: w * d },
      rect: { x: c[0], y: c[1], width: w, depth: d },
      ratio: sh.ratio, areaOff, shapeOff: sh.off, reached,
      within: Math.abs(areaOff) <= TOLERANCE.area + 1e-6 && sh.off <= 1e-6,
    };
  });
  const [x0, y0, x1, y1] = f.dom;
  const outer = [[[x0, y0], [x1, y0]], [[x1, y0], [x1, y1]], [[x1, y1], [x0, y1]], [[x0, y1], [x0, y0]]].map(([a, b]) => ({ a, b }));
  const inner = mergeRuns(cuts).map((r) => (r.v ? { a: [r.at, r.s0], b: [r.at, r.s1] } : { a: [r.s0, r.at], b: [r.s1, r.at] }));
  return {
    outline: { width: f.W, depth: f.D, auto: !out },
    wall: { outer: to, inner: ti }, door: { width: dw }, entrance: ent,
    rooms: result, walls: { outer, inner }, doors,
    outside: result.filter((r) => !r.within).map((r) => r.name),
    unreached: [...result.filter((r) => !r.reached).map((r) => r.name), ...(front ? [] : [rooms[ent].name])],
    tolerance: { ...TOLERANCE },
  };
}

/** 'name; count; area', 'name; area' or 'name; width x depth' lines (tab or ; between). `num` turns one typed size into a number. */
export function parseRoomLines(text, { area = (s) => Number(String(s).replace(/\s*(m2|m²|sqm|ft2|ft²|sqft)$/i, '').replace(',', '.')), length = (s) => Number(String(s).replace(/\s*m$/i, '').replace(',', '.')) } = {}) {
  const rooms = [], skipped = [];
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/\t|;/).map((x) => x.trim()).filter((x) => x !== '');
    const name = parts[0];
    const size = parts[parts.length - 1];
    let count = 1;
    if (parts.length === 3) count = Number(parts[1]);
    const sides = parts.length >= 2 ? size.split(/\s*[x×*]\s*/i) : [];
    let row = null;
    if (parts.length >= 2 && parts.length <= 3 && Number.isInteger(count) && count >= 1) {
      if (sides.length === 2) { const w = length(sides[0]), d = length(sides[1]); if (w > 0 && d > 0) row = { name, count, width: w, depth: d }; }
      else { const a = area(size); if (a > 0) row = { name, count, area: a }; }
    }
    if (row) rooms.push(row); else skipped.push(line.slice(0, 80));
  }
  return { rooms, skipped };
}
