/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tempdims-elev.js — MW.276: the click-and-type figures of what is picked in an elevation, a section or the 3D view. Pure: no DOM.
 * `node tools/bimcraft-test/tempdims-elev-test.mjs`. Drawn and typed by tempdims-views-ui.js.
 *
 * elevFigures(sel, view, model, ctx) → [{ id, a, b, off, text, value, min, apply(mm) | null }]
 *   sel    one of { wall } { cross } (a wall seen end-on: its heights) { opening } (door or window) { hole } (a wall opening with
 *          neither) { floor } { level } { column } { beam }: GlobalIds (MW.515: a floor's offset from its level, a column's height, a beam's top above its level)
 *   view   a frame as elev-edit.js frameOf gives (right, dir, base); `levelX` is where a level line's figures stand
 *   model  the snapshot (levels, walls, openings; walls[].holes) plus floors [{ guid, storey, thickness, offset, x0, x1 }]
 *   ctx    { fmt(mm), t(key, vars), run(op, what), from, grow (the Properties choices "Measured from" and "Which side moves"),
 *            sizeName({ Width, Height }), refuse(errKey) (a typed distance that would not fit), ops (the model operations; the app's own by default) }
 * a, b are in the view's own axes (x along the view, y above the view's base), mm. `off` is how many label rows the line stands
 * off a-b, along the left of a to b (the drawing turns rows into pixels). apply is null for a figure that only reads (a level's name).
 *
 * The distances along a wall (to its ends, to the next door or window, and MW.1784 to a wall that crosses or butts into it) are
 * alongWall(), which the plan's figures use too (tempdims-ui.js).
 *
 * Nothing here edits by itself: every apply sends the operation the Properties field of that value sends, so pins, locks and limits
 * refuse with their own messages. Lengths along a wall are given only while the wall is parallel to the view within a degree.
 */
import { changeWall, changeWallsBy, changeOpening, changeLevel, changeDerived } from './model-ops.js';
import { changeWallOpening } from './wall-shape.js';
import { changeColumn } from './model-columns.js';   // MW.515
import { changeBeam } from './model-beams.js';
import { setLengthGrow, lengthFrom, MEASURE_FROM, GROW } from './wall-square.js';
import { wallOutlines } from './model-walls.js';
import { wallGeom } from './model-arcs.js';

export const OPS = { changeWall, changeWallsBy, changeOpening, changeLevel, changeDerived, changeWallOpening, setLengthGrow, changeColumn, changeBeam };
export const PARALLEL_SIN = Math.sin(1 * Math.PI / 180);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];

/** Where a straight wall's face starts and ends along it (its joined outline), mm from the wall's start: what "From the start" counts from. */
export function faceEndsFrom(walls, wall, face) {
  const here = walls.filter((w) => w.storey === wall.storey);
  const poly = wallOutlines(here.map((w) => ({ key: w.guid, a: w.a, b: w.b, t: w.t, bulge: w.bulge, off: w.joinOff, ts: w.ts, te: w.te, fix: w.fix }))).get(wall.guid);
  const G = wallGeom(wall);   // MW.1784: a curved wall's ends are measured along its curve
  if (!poly) return [0, G.L];
  const sgn = face === 'right' ? -1 : 1;
  const xs = poly.map((p) => G.param(p)).filter((q) => Math.abs(q.off - sgn * wall.t / 2) < 0.5).map((q) => q.s);
  return xs.length >= 2 ? [Math.min(...xs), Math.max(...xs)] : [0, G.L];
}

// ------------------------------------------------------------------------------------------------ MW.1784: along the wall
const CROSSING = Math.sin(5 * Math.PI / 180), STEP = 200;
/** The part of a polygon of [s, off] points with sign * off <= h. */
function clipOff(poly, h, sign) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], a = sign * p[1] - h, b = sign * q[1] - h;
    if (a <= 0) out.push(p);
    if ((a < 0 && b > 0) || (a > 0 && b < 0)) { const k = a / (a - b); out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]); }
  }
  return out;
}
/** The levels a wall stands through, as heights: [bottom, top]. */
function heightsOf(model, w) {
  const lv = model.levels.find((l) => l.id === w.storey), y = (lv?.elevation || 0) + (w.baseOffset || 0);
  return [y, y + (w.height || lv?.height || 3000)];
}
/**
 * Where other walls cross or butt into `host` between its ends, as spans [s0, s1] along it (their joined footprint between the host's
 * two faces), mm from its start. y0 / y1: only walls standing at these heights. A wall at a corner (over an end) or running beside
 * the host is not one.
 */
export function crossingSpans(model, host, y0 = -Infinity, y1 = Infinity) {
  const G = wallGeom(host), h = host.t / 2 + 1, out = [], outlines = new Map();
  for (const x of model.walls) {
    if (x.guid === host.guid) continue;
    const [b, t] = heightsOf(model, x);
    if (!(b < y1 - 1 && t > y0 + 1)) continue;
    if (!outlines.has(x.storey)) outlines.set(x.storey, wallOutlines(model.walls.filter((w) => w.storey === x.storey).map((w) => ({ key: w.guid, a: w.a, b: w.b, t: w.t, bulge: w.bulge, off: w.joinOff, ts: w.ts, te: w.te, fix: w.fix }))));
    const poly = outlines.get(x.storey).get(x.guid);
    if (!poly?.length) continue;
    // short steps first: along a curved host, a long straight edge is not straight in [s, off]
    const pts = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length], n = host.bulge ? Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / STEP)) : 1;
      for (let k = 0; k < n; k++) { const c = G.param([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]); pts.push([c.s, c.off]); }
    }
    const inside = clipOff(clipOff(pts, h, 1), h, -1);
    if (inside.length < 2) continue;
    const xs = inside.map((c) => c[0]), s0 = Math.min(...xs), s1 = Math.max(...xs);
    if (s0 < 1 || s1 > G.L - 1) continue;
    const g = wallGeom(x), u = g.tan(g.L / 2), v = G.tan((s0 + s1) / 2);
    if (Math.abs(u[0] * v[1] - u[1] * v[0]) < CROSSING) continue;
    out.push({ guid: x.guid, s0, s1 });
  }
  return out;
}

/**
 * The distances along its wall from a door, window or wall opening `o`: [{ id, s0, s1, value, offset(mm) → the offset that gives that
 * distance, fits(offset) }], s0 and s1 mm along the wall. On each side the figure runs to the wall's end and to the next opening; a
 * wall that crosses or butts in nearer than both takes their place (id 'prevwall' / 'nextwall').
 */
export function alongWall(model, w, o, hole = false) {
  // a door or window: from its face's ends, as "From the start" / "From the end" count; a wall opening: its own axis
  const [e0, e1] = hole ? [0, wallGeom(w).L] : faceEndsFrom(model.walls, w, o.face);
  const others = [...model.openings.filter((x) => x.wall === w.id && x.guid !== o.guid), ...(w.holes || []).filter((x) => x.guid !== o.guid)];
  const end = o.offset + o.width;
  const prev = others.filter((x) => x.offset + x.width <= o.offset + 0.5).sort((p, q) => (q.offset + q.width) - (p.offset + p.width))[0] || null;
  const next = others.filter((x) => x.offset >= end - 0.5).sort((p, q) => p.offset - q.offset)[0] || null;
  const lv = model.levels.find((l) => l.id === w.storey), y0 = (lv?.elevation || 0) + (o.sill || 0);
  const spans = crossingSpans(model, w, y0, y0 + o.height);
  const before = spans.filter((c) => c.s1 <= o.offset + 0.5).sort((p, q) => q.s1 - p.s1)[0] || null;
  const after = spans.filter((c) => c.s0 >= end - 0.5).sort((p, q) => p.s0 - q.s0)[0] || null;
  const near0 = before && before.s1 > Math.max(e0, prev ? prev.offset + prev.width : -Infinity) + 0.5;
  const near1 = after && after.s0 < Math.min(e1, next ? next.offset : Infinity) - 0.5;
  // a typed distance may not push it past an end of the wall or into another opening at its height (where it already is, is left)
  const sill = (x) => x.sill || 0, level = others.filter((x) => sill(x) < sill(o) + o.height - 1 && sill(x) + x.height > sill(o) + 1);
  const over = (x, at) => Math.min(at + o.width, x.offset + x.width) - Math.max(at, x.offset);
  const fits = (at) => at >= Math.min(e0, o.offset) - 0.5 && at + o.width <= Math.max(e1, end) + 0.5 && level.every((x) => over(x, at) <= Math.max(0, over(x, o.offset)) + 0.5);
  const out = [];
  const add = (id, s0, s1, offset) => { if (s1 - s0 >= -0.5) out.push({ id, s0, s1, value: Math.max(0, s1 - s0), offset, fits }); };
  if (near0) add('prevwall', before.s1, o.offset, (mm) => before.s1 + mm);
  else {
    add('fromstart', e0, o.offset, (mm) => e0 + mm);
    if (prev) add('prev', prev.offset + prev.width, o.offset, (mm) => prev.offset + prev.width + mm);
  }
  if (near1) add('nextwall', end, after.s0, (mm) => after.s0 - mm - o.width);
  else {
    add('fromend', end, e1, (mm) => e1 - mm - o.width);
    if (next) add('next', end, next.offset, (mm) => next.offset - mm - o.width);
  }
  return out;
}

/** A wall in the view: its ends' x, which way it runs, its level, and whether lengths along it are true to scale. null: curved or no length. */
export function wallInFrame(view, model, w) {
  const dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1], len = Math.hypot(dx, dy);
  if (!(len > 1)) return null;
  const u = [dx / len, dy / len], lv = model.levels.find((l) => l.id === w.storey);
  const along = Math.sign(dot(u, view.right)) || 1, xa = dot(w.a, view.right), xb = dot(w.b, view.right);
  return { w, lv, u, len, along, xa, x0: Math.min(xa, xb), x1: Math.max(xa, xb), floor: (lv?.elevation || 0) - view.base,
    parallel: !w.bulge && Math.abs(dot(u, view.dir)) <= PARALLEL_SIN, at: (s) => xa + along * s };
}

export function elevFigures(sel, view, model, ctx) {
  const out = [];
  if (!sel || !view || !model) return out;
  const ops = ctx.ops || OPS;
  const fig = (id, a, b, off, value, apply, min = 0, text) => out.push({ id, a, b, off, value, text: text ?? ctx.fmt(value), min, apply });
  const tag = (id, at, off, text) => out.push({ id, a: at, b: at, off, value: NaN, text, min: 0, apply: null });
  const run = (what) => (op) => ctx.run(op, what);

  if (sel.wall || sel.cross) {
    const w = model.walls.find((x) => x.guid === (sel.wall || sel.cross));
    const V = w && wallInFrame(view, model, w);
    if (!V) return out;
    const go = run('wall');
    // a wall seen end-on: its two faces' x (its thickness), else its two ends
    const x0 = sel.cross ? V.xa - w.t / 2 : V.x0, x1 = sel.cross ? V.xa + w.t / 2 : V.x1;
    const base = V.floor + (w.baseOffset || 0), height = w.height || V.lv?.height || 3000, top = base + height;
    const topLv = w.topLevel ? model.levels.find((l) => l.guid === w.topLevel) || null : null;
    // the Properties Height field: a wall that runs to a level keeps it and takes the difference as an offset from it
    fig('height', [x0, base], [x0, top], 2, height, (mm) => go(topLv ? ops.changeWall(w.guid, { topOffset: (w.topOffset || 0) + (mm - height) }) : ops.changeWall(w.guid, { height: mm })), 100);
    fig('baseoffset', [x1, V.floor], [x1, base], -2, w.baseOffset || 0, (mm) => go(ops.changeWall(w.guid, { baseOffset: mm })), 0);
    tag('baselevel', [x1, V.floor], -2, ctx.t('tag.base', { name: V.lv?.name || '' }));
    tag('toplevel', [x1, top], -2, topLv ? ctx.t('tag.top', { name: topLv.name }) : ctx.t('tag.topfixed'));
    if (!sel.cross && V.parallel) {
      const from = MEASURE_FROM.includes(ctx.from) ? ctx.from : 'center', grow = GROW.includes(ctx.grow) ? ctx.grow : 'start';
      fig('length', [x0, base], [x1, base], -2, lengthFrom(model.walls, w, from), (mm) => go(ops.changeWallsBy(w.guid, (ws) => ops.setLengthGrow(ws, w.guid, mm, from, grow))), 10);
    }
    return out;
  }

  if (sel.opening || sel.hole) {
    const hole = !!sel.hole;
    let o = null, w = null;
    if (hole) for (const q of model.walls) { const h = (q.holes || []).find((x) => x.guid === sel.hole); if (h) { o = h; w = q; break; } }
    else { o = model.openings.find((x) => x.guid === sel.opening) || null; w = o ? model.walls.find((x) => x.id === o.wall) : null; }
    const V = w && wallInFrame(view, model, w);
    if (!V) return out;
    const go = run('opening');
    const change = (c) => go(hole ? ops.changeWallOpening(o.guid, c) : ops.changeOpening(o.guid, c));
    const door = !hole && o.kind === 'door';
    const sill = o.sill || 0, y0 = V.floor + sill, y1 = y0 + o.height;
    const xs = V.at(o.offset), xe = V.at(o.offset + o.width), x0 = Math.min(xs, xe), x1 = Math.max(xs, xe), xm = (x0 + x1) / 2;
    // sill and head are heights above the wall's level, as the Properties "Sill" field counts. A door's sill and head follow its height.
    if (!door) {
      fig('sill', [xm, V.floor], [xm, y0], 0, sill, (mm) => change({ sill: mm }), 0);
      fig('head', [x0, V.floor], [x0, y1], 2, sill + o.height, (mm) => change({ sill: mm - o.height }), o.height);
    } else fig('head', [x0, V.floor], [x0, y1], 2, sill + o.height, null);
    // width and height: the Properties fields (a door or window also takes the size's name with them)
    const sized = (c) => change(hole ? c : { ...c, sizeName: ctx.sizeName({ Width: c.width ?? o.width, Height: c.height ?? o.height }) });
    fig('height', [x1, y0], [x1, y1], -2, o.height, (mm) => sized({ height: mm }), hole ? 50 : 100);
    if (!V.parallel) return out;
    fig('width', [x0, y1], [x1, y1], 1, o.width, (mm) => sized({ width: mm }), hole ? 50 : 100);

    // along the wall: to each end, the next opening, or a wall that stands nearer
    const list = alongWall(model, w, o, hole), has = (id) => list.some((d) => d.id === id);
    for (const d of list) {   // drawn left to right on the page
      const end = d.id === 'fromstart' || d.id === 'fromend', k = end ? (has(d.id === 'fromstart' ? 'prev' : 'next') ? 0.3 : 0.7) : 0.75;
      const p = V.at(d.s0), q = V.at(d.s1), y = y0 + o.height * k;
      fig(d.id, [Math.min(p, q), y], [Math.max(p, q), y], 0, d.value, (mm) => { const at = d.offset(mm); if (!d.fits(at)) ctx.refuse?.('model.err.nofit'); else change({ offset: at }); }, 0);
    }
    return out;
  }

  if (sel.floor) {
    const f = (model.floors || []).find((x) => x.guid === sel.floor);
    if (!f) return out;
    const go = run('floor');
    const elevOf = (x) => (model.levels.find((l) => l.id === x.storey)?.elevation || 0) + (x.offset || 0);
    const top = elevOf(f) - view.base, w = f.x1 - f.x0;
    // MW.515: the Offset field: how far the floor's top stands above its level (a drag in the view says the same figure)
    const own = model.levels.find((l) => l.id === f.storey);
    if (own) fig('offset', [f.x0 + w * 0.6, own.elevation - view.base], [f.x0 + w * 0.6, top], -2, f.offset || 0, (mm) => go(ops.changeDerived([f.guid], { offset: mm })), -1e7);
    fig('thickness', [f.x0 + w * 0.2, top - f.thickness], [f.x0 + w * 0.2, top], 2, f.thickness, (mm) => go(ops.changeDerived([f.guid], { thickness: mm })), 10);
    // to the floor above: top face to top face; typing moves the floor above (its Offset field)
    const above = (model.floors || []).filter((x) => elevOf(x) > elevOf(f) + 1 && x.x1 > f.x0 && x.x0 < f.x1).sort((p, q) => elevOf(p) - elevOf(q))[0];
    if (above) {
      const gap = elevOf(above) - elevOf(f);
      fig('toabove', [f.x0 + w * 0.4, top], [f.x0 + w * 0.4, top + gap], 0, gap, (mm) => go(ops.changeDerived([above.guid], { offset: (above.offset || 0) + (mm - gap) })), 10);
    }
    return out;
  }

  if (sel.column) {   // MW.515: the Height field: base to top (a column that runs to a level keeps it and takes the difference as an offset from it)
    const c = (model.columns || []).find((x) => x.guid === sel.column), lv = c && model.levels.find((l) => l.id === c.storey);
    if (!c || !lv) return out;
    const go = run('column'), y0 = lv.elevation + (c.baseOffset || 0) - view.base, len = c.h - (c.baseOffset || 0), x = dot(c.at, view.right) + (c.width || 0) / 2;
    const topLv = c.topLevel ? model.levels.find((l) => l.guid === c.topLevel) || null : null;
    fig('height', [x, y0], [x, y0 + len], 2, len, (mm) => go(topLv ? ops.changeColumn(c.guid, { topOffset: (c.topOffset || 0) + (mm - len) }) : ops.changeColumn(c.guid, { height: mm + (c.baseOffset || 0) })), 100);
    return out;
  }

  if (sel.beam) {   // MW.515: a beam's top above its level (its Top offset moves, as in Properties)
    const b = (model.beams || []).find((x) => x.guid === sel.beam), lv = b && model.levels.find((l) => l.id === b.storey);
    if (!b || !lv) return out;
    const go = run('beam'), x = Math.max(dot(b.a, view.right), dot(b.b, view.right)) + (b.width || 0) / 2;
    fig('beamtop', [x, lv.elevation - view.base], [x, lv.elevation + b.top - view.base], 2, b.top, (mm) => go(ops.changeBeam(b.guid, { topOffset: (b.topOffset || 0) + (mm - b.top) })), 100);
    return out;
  }

  if (sel.level) {
    const levels = model.levels.slice().sort((a, b) => a.elevation - b.elevation), i = levels.findIndex((l) => l.guid === sel.level);
    if (i < 0) return out;
    const L = levels[i], below = levels[i - 1], above = levels[i + 1], x = view.levelX || 0;
    const go = run('level');
    // the Levels panel's Elevation field (levels above go along); of each pair the upper level is the one that moves
    if (below) fig('below', [x, below.elevation - view.base], [x, L.elevation - view.base], 0, L.elevation - below.elevation, (mm) => go(ops.changeLevel(L.guid, { elevation: below.elevation + mm, shiftAbove: true })), 10);
    if (above) fig('above', [x, L.elevation - view.base], [x, above.elevation - view.base], 0, above.elevation - L.elevation, (mm) => go(ops.changeLevel(above.guid, { elevation: L.elevation + mm, shiftAbove: true })), 10);
    return out;
  }
  return out;
}
