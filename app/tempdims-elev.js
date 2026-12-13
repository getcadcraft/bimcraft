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
 *            sizeName({ Width, Height }), ops (the model operations; the app's own by default) }
 * a, b are in the view's own axes (x along the view, y above the view's base), mm. `off` is how many label rows the line stands
 * off a-b, along the left of a to b (the drawing turns rows into pixels). apply is null for a figure that only reads (a level's name).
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

export const OPS = { changeWall, changeWallsBy, changeOpening, changeLevel, changeDerived, changeWallOpening, setLengthGrow, changeColumn, changeBeam };
export const PARALLEL_SIN = Math.sin(1 * Math.PI / 180);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];

/** Where a straight wall's face starts and ends along it (its joined outline), mm from the wall's start: what "From the start" counts from. */
export function faceEndsFrom(walls, wall, face) {
  const here = walls.filter((w) => w.storey === wall.storey);
  const poly = wallOutlines(here.map((w) => ({ key: w.guid, a: w.a, b: w.b, t: w.t, bulge: w.bulge, off: w.joinOff, ts: w.ts, te: w.te, fix: w.fix }))).get(wall.guid);
  const len = Math.hypot(wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]);
  if (!poly) return [0, len];
  const u = [(wall.b[0] - wall.a[0]) / len, (wall.b[1] - wall.a[1]) / len], sgn = face === 'right' ? -1 : 1;
  const xs = poly.map(([x, y]) => [(x - wall.a[0]) * u[0] + (y - wall.a[1]) * u[1], -(x - wall.a[0]) * u[1] + (y - wall.a[1]) * u[0]]).filter(([, y]) => Math.abs(y - sgn * wall.t / 2) < 0.5).map(([x]) => x);
  return xs.length >= 2 ? [Math.min(...xs), Math.max(...xs)] : [0, len];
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

    // along the wall: to each end (a door or window: "From the start" / "From the end", from its face's ends; a wall opening: its own axis)
    const [e0, e1] = hole ? [0, V.len] : faceEndsFrom(model.walls, w, o.face);
    const others = [...model.openings.filter((x) => x.wall === w.id && x.guid !== o.guid), ...(w.holes || []).filter((x) => x.guid !== o.guid)];
    const prev = others.filter((x) => x.offset + x.width <= o.offset + 0.5).sort((p, q) => (q.offset + q.width) - (p.offset + p.width))[0] || null;
    const next = others.filter((x) => x.offset >= o.offset + o.width - 0.5).sort((p, q) => p.offset - q.offset)[0] || null;
    const row = (k) => y0 + o.height * k;
    const along = (id, s0, s1, k, apply) => {   // s0 < s1 along the wall; drawn left to right on the page
      if (s1 - s0 < -0.5) return;
      const p = V.at(s0), q = V.at(s1);
      fig(id, [Math.min(p, q), row(k)], [Math.max(p, q), row(k)], 0, Math.max(0, s1 - s0), apply, 0);
    };
    along('fromstart', e0, o.offset, prev ? 0.3 : 0.7, (mm) => change({ offset: e0 + mm }));
    along('fromend', o.offset + o.width, e1, next ? 0.3 : 0.7, (mm) => change({ offset: e1 - mm - o.width }));
    if (prev) along('prev', prev.offset + prev.width, o.offset, 0.75, (mm) => change({ offset: prev.offset + prev.width + mm }));
    if (next) along('next', o.offset + o.width, next.offset, 0.75, (mm) => change({ offset: next.offset - mm - o.width }));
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
