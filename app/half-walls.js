/* SPDX-License-Identifier: Apache-2.0 */
/**
 * half-walls.js — half walls, drawn with the "Rail or half wall" tool (0.12.1 DOME.21). No DOM: bin/test-bimcraft.mjs
 * --dome21. Plan millimetres.
 *
 * A half wall is a REAL WALL (IfcWall, model-walls.js: joins, wall schedule, quantities, IFC, doors if one fits) of a typed
 * height and thickness, one wall per stretch of the path, with the property set CadCraft_HalfWall: Run (one id for the
 * stretches drawn together), RoomBounding (no unless the person says so: rooms are found as if it were not there), Cap,
 * CapThickness, CapOverhang (each side). Its optional cap is an IfcCovering (.MOLDING.) with CadCraft_HalfWallCap Wall = the
 * wall's GlobalId, kept on top of the wall by syncHalfWalls after every change (spaces-sync.js) and removed with it.
 *
 *   HALF_DEFAULTS (our own starting figures, not from a standard) · halfTypeKey(mm) → wall type key at that thickness
 *   placeHalfWall({ level, points, height, thickness, base, cap, bounds }) → op
 *   changeHalfWall(guid, { cap, bounds, capThickness, capOverhang }) → op (every stretch of the run)
 *   readCaps(w) · syncHalfWalls(w)
 */
import { op, settleFor } from './model-ops.js';
import { addWall, readWalls, typeAt, wallOutlines, HALF_PSET } from './model-walls.js';
import { ids, val } from './ifc-util.js';
import { round } from './model-write.js';
import { t as tr } from './i18n.js';

export { HALF_PSET };
export const CAP_PSET = 'CadCraft_HalfWallCap';
const IN = 25.4;
export const HALF_DEFAULTS = { height: 36 * IN, thickness: 4.5 * IN, base: 0, cap: true, capThickness: 1.5 * IN, capOverhang: 0.75 * IN, bounds: false };
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + s.length.toString(36); };

/** An interior stud wall at this thickness; thinner than its linings allow, a single generic layer. */
export function halfTypeKey(mm) { return typeAt('int-2x4', mm) || typeAt('generic-100', mm); }

function rows(w, h) {
  return [['Run', 'IFCIDENTIFIER', h.run], ['RoomBounding', 'IFCBOOLEAN', !!h.bounds], ['Cap', 'IFCBOOLEAN', !!h.cap],
    ['CapThickness', 'IFCPOSITIVELENGTHMEASURE', round(w.u(h.capThickness))], ['CapOverhang', 'IFCLENGTHMEASURE', round(w.u(h.capOverhang))]];
}

/** MW.244: a half wall's own set on a copy of it, inside a writer (copy-to-levels.js); `run` keeps the copies of one run together. */
export function writeHalf(w, id, half) { w.upsertPset(id, HALF_PSET, rows(w, half)); }

export function placeHalfWall(spec) {
  const s = { ...HALF_DEFAULTS, ...spec, points: spec.points.map((p) => [p[0], p[1]]) };
  return op((w) => {
    const pts = s.points.filter((p, i) => i === 0 || Math.hypot(p[0] - s.points[i - 1][0], p[1] - s.points[i - 1][1]) > 1);
    if (pts.length < 2) refuse('res.err.rail');
    if (!(s.height >= 100)) refuse('model.err.length');
    const typeKey = halfTypeKey(s.thickness);
    if (!typeKey) refuse('model.err.thin');
    const storey = w.byGuid(s.level);
    if (!storey) refuse('model.err.nolevel');
    const run = val(w.guid()), made = new Map(), list = [];
    const full = readWalls(w, storey).filter((x) => !x.half);
    // where an end of the path meets the end of a full-height wall, that end is left square: a mitre would cut the tall wall's corner away above the half wall
    const onEnd = (p) => full.some((x) => [x.a, x.b].some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < x.t / 2 + 1));
    const closed = pts.length > 3 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1;
    for (let i = 0; i + 1 < pts.length; i++) {
      const r = addWall(w, { storey, a: pts[i], b: pts[i + 1], typeKey, baseOffset: s.base, height: s.height, topLevel: '',
        joinOff: !closed && ((i === 0 && onEnd(pts[0])) || (i + 2 === pts.length && onEnd(pts[i + 1]))) ? { a: i === 0 && onEnd(pts[0]), b: i + 2 === pts.length && onEnd(pts[i + 1]) } : null });
      w.upsertPset(r.id, HALF_PSET, rows(w, { run, ...s }));
      const l = w.touch(r.id); l.Name = w.L(tr('model.hw')); w.write(l);
      made.set(r.guid, r.id); list.push(r.id);
    }
    settleFor(w, new Set([storey]));
    return { id: list[0], ids: list, made };
  });
}

export function changeHalfWall(guid, ch) {
  const c = { ...ch };
  return op((w) => {
    const all = readWalls(w), me = all.find((x) => x.guid === guid);
    if (!me?.half) refuse('model.err.nowall');
    const run = all.filter((x) => x.half && x.half.run === me.half.run);
    for (const x of run) {
      const h = { ...x.half };
      for (const k of ['cap', 'bounds']) if (typeof c[k] === 'boolean') h[k] = c[k];
      if (c.capThickness !== undefined) { if (!(c.capThickness >= 5)) refuse('model.err.length'); h.capThickness = c.capThickness; }
      if (c.capOverhang !== undefined) { if (!(c.capOverhang >= 0)) refuse('model.err.length'); h.capOverhang = c.capOverhang; }
      w.upsertPset(x.id, HALF_PSET, rows(w, h));
    }
    settleFor(w, new Set(run.map((x) => x.storey)));   // rooms are found again when what bounds them changed
    return { id: me.id, ids: run.map((x) => x.id) };
  });
}

export function readCaps(w) {
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCCOVERING'); } catch (e) { return []; }
  const out = [], so = w.storeyOf();
  for (const id of list) { const p = w.readPset(id, CAP_PSET); if (p) out.push({ id, guid: val(w.api.GetLine(w.mid, id, false).GlobalId), wall: String(p.Wall || ''), key: String(p.ShapeKey || ''), storey: so.get(id) ?? null }); }
  return out;
}

/** Every cap the half walls should have, and no other. */
export function syncHalfWalls(w) {
  const caps = readCaps(w);
  // reading every wall is dear: only when the model has a half wall or a cap
  let any = caps.length > 0;
  if (!any) { let list = []; try { list = ids(w.api, w.mid, 'IFCWALL'); } catch (e) { list = []; } any = list.some((id) => w.readPset(id, HALF_PSET)); }
  if (!any) return 0;
  const walls = readWalls(w).filter((x) => x.half);
  const gone = [], have = new Map();
  let n = 0;
  for (const c of caps) { if (have.has(c.wall) || !walls.some((x) => x.guid === c.wall && x.half.cap && x.storey === c.storey)) gone.push(c.id); else have.set(c.wall, c); }
  for (const x of walls) {
    if (!x.half.cap) continue;
    const t = x.t + 2 * x.half.capOverhang, z = x.baseOffset + x.height, th = x.half.capThickness;
    const poly = wallOutlines([{ key: 'cap', a: x.a, b: x.b, t, bulge: x.bulge }]).get('cap');
    if (!poly) continue;
    const pts = poly.map((q) => [q[0], q[1]]);
    const key = hash(JSON.stringify([pts, z, th], (k, v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v)));
    const old = have.get(x.guid);
    if (old && old.key === key) continue;
    let id = old?.id;
    if (!id) {
      const st = w.api.GetLine(w.mid, x.storey, false), nm = w.L(tr('model.hw.cap'));
      id = w.make('IFCCOVERING', w.guid(), w.ownerHistory(), nm, null, nm, w.H(w.placeAt(st.ObjectPlacement.value, 0, 0, 0, 0)), null, null, 'MOLDING');
      w.contain(id, x.storey);
      w.associateMaterial(id, w.material(tr('model.mat.gypsum')));
    }
    w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', [w.extrude(w.profile(pts), z, th)])]);
    w.upsertPset(id, CAP_PSET, [['Wall', 'IFCIDENTIFIER', x.guid], ['ShapeKey', 'IFCIDENTIFIER', key]]);
    w.upsertQto(id, 'Qto_CoveringBaseQuantities', [['Width', 'length', th]]);
    n++;
  }
  if (gone.length) w.dropProduct(gone);
  return n + gone.length;
}
