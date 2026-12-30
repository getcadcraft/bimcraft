/* SPDX-License-Identifier: Apache-2.0 */
/**
 * elev-place.js — MW.1720: placed objects, families, equipment, devices, railings and pipe / duct / tray runs picked, moved and typed in an elevation or a
 * section (with elev-edit.js, which has walls, floors, roofs, beams, columns and stairs). No DOM: tools/bimcraft-test/elev-place-test.mjs.
 *
 *   readPlaced(w) → { objects, equipment, devices, railings, runs, levels }   what the model holds, in the model's plan axes (mm; z absolute)
 *   placedInView(F, snap, placed) → the same kinds as boxes of the view (x along it, y above its base); a run also has its drawn line (pts) and half-height
 *   distToRun(it, p) → mm from the view point p to the run's drawn line
 *   movePlacedInView(F, kind, guid, { dx, dz }) → op   objects, equipment, devices (dx along the view, dz up)
 *   railingInView(F, guid, { dx, base, top }) → op     base and top are heights on the levels' scale (mm)
 *   runInView(F, guid, grip 'mid' | 'a' | 'b', { dx, dz }) → op   mid: the whole run (joined runs come along); a / b: that end's height (the slope follows)
 *   removePlacedInView(kind, guid) → op
 *   placedFigures(sel, view, model, ctx) → the click-and-type figures (tempdims-elev.js)
 * Every op is one undo step. Pinned things refuse with the pin's message.
 */
import { ModelWriter } from './model-write.js';
import { productTriangles, inv4, val } from './ifc-util.js';
import { readLevels } from './model-levels.js';
import { readWalls } from './model-walls.js';
import { readColumns } from './model-columns.js';
import { readBeams } from './model-beams.js';
import { placedItems, moveItems } from './model-move.js';
import { readFamilyElements, moveFamilyElement, setElementPointsIn, removeFamilyElements } from './family-ops.js';
import { readEquipment, changeEquipment, removeEquipment } from './mep/equipment.js';
import { readDevices, moveDeviceIn, raiseDeviceIn, removeDevices } from './res-elec.js';
import { readRailings, changeRailing, removeRailings } from './res-railing.js';
import { readStairs, changeStair } from './res-stair.js';
import { readRuns, runVertices, sectionOf, moveRunBy, setRunSlope, removeRuns } from './mep-model.js';
import { pinGuard, pinGuardGuid } from './pin-core.js';

export const PLACED_KINDS = Object.freeze(['object', 'equipment', 'device', 'railing', 'run']);
export const LIST_OF = Object.freeze({ object: 'objects', equipment: 'equipment', device: 'devices', railing: 'railings', run: 'runs' });
const SIN10 = Math.sin(10 * Math.PI / 180);
const refuse = (key, fill) => { throw Object.assign(new Error(key), { key, fill }); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const op = (fn) => (ed) => fn(new ModelWriter(ed.W, ed.api, ed.mid), ed);

/** The drawn bounds of an element (and, for a whole, of its parts), model mm → { lo: [x, y, z], hi } | null. */
function boundsMm(w, list) {
  let Ci = null;
  try { const c = w.api.GetCoordinationMatrix(w.mid); Ci = c ? inv4(c) : null; } catch (e) { Ci = null; }
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const id of list) {
    let tri;
    try { tri = productTriangles(w.api, w.mid, id, w.unitMm, Ci); } catch (e) { continue; }
    const P = tri.positions;
    for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { const v = P[i + k] * w.unitMm; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  }
  return Number.isFinite(lo[0]) ? { lo, hi } : null;
}
const safe = (fn) => { try { return fn() || []; } catch (e) { console.error(e); return []; } };

export function readPlaced(w) {
  const levels = safe(() => readLevels(w)), lv = new Map(levels.map((l) => [l.id, l]));
  const out = { objects: [], equipment: [], devices: [], railings: [], runs: [], levels };
  const equipment = safe(() => readEquipment(w)), devices = safe(() => readDevices(w));
  const taken = new Set([...equipment, ...devices, ...safe(() => readColumns(w)), ...safe(() => readBeams(w))].map((x) => x.guid));
  const add = (list, row, box) => { if (box && lv.has(row.storey)) list.push({ ...row, box }); };
  const families = safe(() => readFamilyElements(w)), famGuids = new Set(families.map((e) => e.guid));
  for (const it of safe(() => placedItems(w))) {
    if (taken.has(it.guid) || famGuids.has(it.guid)) continue;
    const cls = String(w.api.GetLine(w.mid, it.id, false)?.constructor?.name || '');
    if (/^Ifc(Door|Window|Column|Beam|Wall|Slab|Stair|Roof|Railing|Ramp|CurtainWall|Footing|Pile|Covering)/i.test(cls)) continue;
    add(out.objects, { guid: it.guid, id: it.id, src: 'item', storey: it.storey }, boundsMm(w, [it.id]));
  }
  for (const e of families) {
    if (taken.has(e.guid)) continue;
    add(out.objects, { guid: e.guid, id: e.id, src: e.points ? 'points' : 'family', storey: e.storey }, boundsMm(w, [e.id]));
  }
  for (const e of equipment) add(out.equipment, { guid: e.guid, id: e.id, storey: e.storey, tag: e.tag }, boundsMm(w, [e.id]));
  for (const d of devices) add(out.devices, { guid: d.guid, id: d.id, storey: d.storey, height: d.height }, boundsMm(w, [d.id]));
  for (const r of safe(() => readRailings(w))) if (r.points.length > 1) out.railings.push({ guid: r.guid, id: r.id, storey: r.storey, points: r.points, base: r.base, height: r.height, stair: null });
  // the handrails a stair carries: they follow the stair; their height is the stair's Rail height
  for (const st of safe(() => readStairs(w))) {
    const rails = (st.parts || []).filter((id) => /IfcRailing/i.test(String(w.api.GetLine(w.mid, id, false)?.constructor?.name || '')));
    for (const id of rails) add(out.railings, { guid: val(w.api.GetLine(w.mid, id, false).GlobalId), id, storey: st.storey, stair: st.guid, height: st.railHeight }, boundsMm(w, [id]));
  }
  for (const r of safe(() => readRuns(w))) {
    const sec = sectionOf(r), l = lv.get(r.storey);
    if (!sec || !l) continue;
    const pipe = r.kind === 'pipe';
    out.runs.push({ guid: r.guid, id: r.id, storey: r.storey, kind: r.kind, tray: r.system === 'tray', pts3: runVertices(r).map((q) => [q[0], q[1], q[2] + l.elevation]),
      half: (pipe ? sec.od : sec.h || sec.w) / 2, halfW: (pipe ? sec.od : sec.w) / 2 });
  }
  return out;
}

/** The point half way along a line of 3D points. */
export function midPoint(pts) {
  const L = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(...pts[i].map((v, k) => v - pts[i - 1][k])));
  const half = L[L.length - 1] / 2;
  for (let i = 1; i < pts.length; i++) if (L[i] >= half && L[i] > L[i - 1]) { const t = (half - L[i - 1]) / (L[i] - L[i - 1]); return pts[i - 1].map((v, k) => v + (pts[i][k] - v) * t); }
  return pts[0].slice();
}
/** Is every level piece of a line side on or end on to the view (within 10°)? */
export function squareToView(F, pts) {
  return pts.every((p, i) => {
    if (!i) return true;
    const d = [p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]], L = Math.hypot(...d);
    return L < 1 || Math.abs(dot(d, F.dir)) / L <= SIN10 || Math.abs(dot(d, F.right)) / L <= SIN10;
  });
}

export function placedInView(F, snap, P) {
  const out = { objects: [], equipment: [], devices: [], railings: [], runs: [] };
  const elev = (id) => (P.levels || []).find((l) => l.id === id)?.elevation || 0;
  const seen = (lo, hi) => {   // is some of it behind the section line, up to its depth?
    if (F.kind !== 'section') return true;
    let a = Infinity, b = -Infinity;
    for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) { const d = dot([x - F.o[0], y - F.o[1]], F.dir); a = Math.min(a, d); b = Math.max(b, d); }
    return b >= -1 && !(F.depth > 0 && a > F.depth);
  };
  const boxed = (lo, hi) => {
    const xs = [];
    for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) xs.push(dot([x, y], F.right));
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: lo[2] - F.base, y1: hi[2] - F.base };
  };
  for (const key of ['objects', 'equipment', 'devices', 'railings', 'runs']) {
    for (const e of P[key] || []) {
      const levelY = elev(e.storey) - F.base;
      if (key === 'runs') {
        const zs = e.pts3.map((q) => q[2]), xy = (k) => e.pts3.map((q) => q[k]);
        const lo = [Math.min(...xy(0)), Math.min(...xy(1)), Math.min(...zs)], hi = [Math.max(...xy(0)), Math.max(...xy(1)), Math.max(...zs)];
        if (!seen(lo, hi)) continue;
        const pts = e.pts3.map((q) => [dot(q, F.right), q[2] - F.base]), mid = midPoint(e.pts3);
        const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
        out.runs.push({ guid: e.guid, id: e.id, storey: e.storey, run: e.kind, tray: e.tray, pts, half: e.half, halfW: e.halfW, level: levelY, mid: [dot(mid, F.right), mid[2] - F.base],
          x0: Math.min(...xs) - e.halfW, x1: Math.max(...xs) + e.halfW, y0: Math.min(...ys) - e.half, y1: Math.max(...ys) + e.half, square: squareToView(F, e.pts3) });
        continue;
      }
      if (key === 'railings' && !e.stair) {
        const z0 = elev(e.storey) + e.base, z1 = z0 + e.height;
        const lo = [Math.min(...e.points.map((q) => q[0])), Math.min(...e.points.map((q) => q[1])), z0], hi = [Math.max(...e.points.map((q) => q[0])), Math.max(...e.points.map((q) => q[1])), z1];
        if (seen(lo, hi)) out.railings.push({ guid: e.guid, id: e.id, storey: e.storey, stair: null, height: e.height, level: levelY, ...boxed(lo, hi) });
        continue;
      }
      if (!seen(e.box.lo, e.box.hi)) continue;
      out[key].push({ guid: e.guid, id: e.id, storey: e.storey, level: levelY, ...(e.src ? { src: e.src } : {}), ...(e.stair ? { stair: e.stair } : {}), ...(e.height !== undefined ? { height: e.height } : {}), ...boxed(e.box.lo, e.box.hi) });
    }
  }
  return out;
}

export function distToRun(it, p) {
  let best = Infinity;
  for (let i = 0; i < it.pts.length - 1; i++) {
    const a = it.pts[i], b = it.pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
    const t = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
    best = Math.min(best, Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t));
  }
  return best;
}

/** A thing on a wall moves along the view only while that wall lies in the view's plane within 10° (else the move would take it off the wall). */
function guardHostWall(w, F, wallGuid) {
  const wall = wallGuid && readWalls(w).find((x) => x.guid === wallGuid);
  if (!wall) return;
  const L = Math.hypot(wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]) || 1;
  if (Math.abs(((wall.b[0] - wall.a[0]) * F.dir[0] + (wall.b[1] - wall.a[1]) * F.dir[1]) / L) > SIN10) refuse('model.err.ev.hostplane');
}

export function movePlacedInView(F, kind, guid, { dx = 0, dz = 0 } = {}) {
  return op((w, ed) => {
    if (!Number.isFinite(dx) || !Number.isFinite(dz) || (!dx && !dz)) refuse('model.err.length');
    const mx = F.right[0] * dx, my = F.right[1] * dx;
    pinGuardGuid(w, guid);
    if (kind === 'equipment') {
      const e = readEquipment(w).find((x) => x.guid === guid);
      if (!e) refuse('model.err.gone');
      pinGuard(w, e.id);
      return changeEquipment(guid, { x: e.x + mx, y: e.y + my, z: (e.z || 0) + dz })(ed);
    }
    if (kind === 'device') {
      const d = readDevices(w).find((x) => x.guid === guid);
      if (!d) refuse('model.err.gone');
      pinGuard(w, d.id);
      if (dx && d.wall) guardHostWall(w, F, d.wall);
      return w.run((x) => {
        if (dz) raiseDeviceIn(x, guid, dz);
        if (dx) moveDeviceIn(x, guid, mx, my);
        return { id: d.id, ids: [d.id] };
      });
    }
    const it = safe(() => placedItems(w)).find((x) => x.guid === guid);
    const fam = safe(() => readFamilyElements(w)).find((x) => x.guid === guid);
    if (fam) {
      pinGuard(w, fam.id);
      if (dx) guardHostWall(w, F, fam.host?.hostGuid);
      if (fam.points) return w.run((x) => { setElementPointsIn(x, guid, fam.points.map((p) => [p[0] + mx, p[1] + my, p[2] + dz])); return { id: fam.id, ids: [fam.id] }; });
      return moveFamilyElement(guid, { x: fam.x + mx, y: fam.y + my, z: fam.z + dz })(ed);
    }
    if (!it) refuse('model.err.gone');
    return moveItems([{ guid, x: it.x + mx, y: it.y + my, z: it.z + dz }])(ed);
  });
}

export function railingInView(F, guid, { dx = 0, base = null, top = null } = {}) {
  return op((w, ed) => {
    const levels = readLevels(w), r = readRailings(w).find((x) => x.guid === guid);
    if (r) {
      const me = levels.find((l) => l.id === r.storey);
      if (!me) refuse('model.err.nolevel');
      pinGuard(w, r.id);
      const ch = {};
      if (Number.isFinite(base)) ch.base = base - me.elevation;
      if (Number.isFinite(top)) ch.height = top - (me.elevation + (ch.base ?? r.base));
      if (dx) ch.points = r.points.map((p) => [p[0] + F.right[0] * dx, p[1] + F.right[1] * dx]);
      if (!Object.keys(ch).length) refuse('model.err.length');
      return changeRailing(guid, ch)(ed);
    }
    // a stair's handrail
    const st = readStairs(w).find((x) => (x.parts || []).some((id) => val(w.api.GetLine(w.mid, id, false)?.GlobalId) === guid));
    if (!st) refuse('model.err.gone');
    if (dx || Number.isFinite(base) || !Number.isFinite(top)) refuse('model.err.ev.stairrail');
    const me = levels.find((l) => l.id === st.storey);
    const id = (st.parts || []).find((x) => val(w.api.GetLine(w.mid, x, false)?.GlobalId) === guid);
    const box = boundsMm(w, [id]);
    if (!me || !box) refuse('model.err.gone');
    return changeStair(st.guid, { railHeight: st.railHeight + (top - box.hi[2]) })(ed);
  });
}

export function runInView(F, guid, grip, { dx = 0, dz = 0 } = {}) {
  return op((w, ed) => {
    const r = readRuns(w).find((x) => x.guid === guid);
    if (!r) refuse('mep.err.none');
    if (grip === 'mid') {
      if (dx && !squareToView(F, runVertices(r))) refuse('model.err.ev.runplane');
      return moveRunBy(guid, [F.right[0] * dx, F.right[1] * dx, dz])(ed);
    }
    for (const id of [r.id, ...(r.parts || [])]) pinGuard(w, id);
    const v = runVertices(r), z = (grip === 'a' ? v[0][2] : v[v.length - 1][2]) + dz;
    return setRunSlope(guid, grip === 'a' ? { first: z } : { last: z })(ed);
  });
}

export function removePlacedInView(kind, guid) {
  return op((w, ed) => {
    pinGuardGuid(w, guid);
    if (kind === 'equipment') return removeEquipment([guid])(ed);
    if (kind === 'device') return removeDevices([guid])(ed);
    if (kind === 'run') return removeRuns([guid])(ed);
    if (kind === 'railing') {
      if (!readRailings(w).some((r) => r.guid === guid)) refuse('model.err.ev.stairrail');
      return removeRailings([guid])(ed);
    }
    const fam = safe(() => readFamilyElements(w)).find((x) => x.guid === guid);
    if (fam) { pinGuard(w, fam.id); return removeFamilyElements([guid])(ed); }
    const it = safe(() => placedItems(w)).find((x) => x.guid === guid);
    if (!it) refuse('model.err.gone');
    pinGuard(w, it.id);
    return w.run((x) => { x.dropProduct([it.id]); return { id: null, ids: [] }; });
  });
}

/** Click-and-type figures for a picked placed thing. `model.placed` = placedInView(…). Lengths are mm; see tempdims-elev.js for the shape. */
export function placedFigures(sel, view, model, ctx) {
  const out = [];
  const kind = PLACED_KINDS.find((k) => sel[k]);
  const it = kind && (model.placed?.[LIST_OF[kind]] || []).find((x) => x.guid === sel[kind]);
  if (!it) return out;
  const run = (op0) => ctx.run(op0, kind);
  const fig = (id, a, b, off, value, apply, min = -1e7) => out.push({ id, a, b, off, value, text: ctx.fmt(value), min, apply });
  const tag = (id, at, off, text) => out.push({ id, a: at, b: at, off, value: NaN, text, min: 0, apply: null });
  if (kind === 'run') {
    const n = it.pts.length - 1;
    const spot = [['ha', it.pts[0], 'a'], ['hmid', it.mid, 'mid'], ['hb', it.pts[n], 'b']];
    for (const [id, p, grip] of spot) {
      if (grip !== 'mid' && Math.hypot(p[0] - it.mid[0], p[1] - it.mid[1]) < 1) continue;   // seen end on: one figure
      const v = p[1] - it.level;
      fig(id, [p[0], it.level], [p[0], p[1]], grip === 'a' ? 2 : grip === 'b' ? -2 : 0, v, (mm) => run(runInView(view, it.guid, grip, { dz: mm - v })));
    }
    if (it.run === 'duct') fig('under', [it.mid[0] + it.halfW, it.level], [it.mid[0] + it.halfW, it.mid[1] - it.half], -2, it.mid[1] - it.half - it.level, (mm) => run(runInView(view, it.guid, 'mid', { dz: mm - (it.mid[1] - it.half - it.level) })));
    return out;
  }
  if (kind === 'railing') {
    const v = it.y0 - it.level, h = it.y1 - it.y0;
    if (it.stair) fig('height', [it.x1, it.y1 - it.height], [it.x1, it.y1], -2, it.height, (mm) => run(railingInView(view, it.guid, { top: it.y1 + view.base + (mm - it.height) })), 300);
    else {
      fig('base', [it.x0, it.level], [it.x0, it.y0], 2, v, (mm) => run(railingInView(view, it.guid, { base: it.level + view.base + mm, top: it.level + view.base + mm + h })));
      fig('height', [it.x1, it.y0], [it.x1, it.y1], -2, h, (mm) => run(railingInView(view, it.guid, { top: it.y0 + view.base + mm })), 300);
    }
    return out;
  }
  const v = it.y0 - it.level, x = it.x1;
  fig('base', [x, it.level], [x, it.y0], -2, v, (mm) => run(movePlacedInView(view, kind, it.guid, { dz: mm - v })));
  if (kind === 'device') tag('mount', [x, it.y1], -2, ctx.t('tag.mount', { v: ctx.fmt(it.height) }));
  return out;
}
