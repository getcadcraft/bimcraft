/* SPDX-License-Identifier: Apache-2.0 */
/**
 * off-drawing-read.js — the open model as the plain data off-drawing.js measures, and the project's typed figures. No DOM.
 * The figures are kept in the file, on the project (CadCraft_OffDrawing: Tolerance, Share (%), SearchDistance), so they travel
 * with it; 0 or absent = the starting figure.
 *
 *   readOffDrawingInput(w, { walls?, cache?, shown?, levelName?, toWorld? }) → { walls, columns, drawings, raw (the typed figures, mm), underlays: [{ id, guid }] }
 *   readOffDrawingFigures(w) → { tol?, share?, search? }
 *   setOffDrawingFigures({ …any of those }) → op (one undo step); 0 for a figure = back to the starting one
 *
 * With no drawing under any level, no wall or column is read at all.
 */
import { op } from './model-ops.js';
import { ids } from './ifc-util.js';
import { round } from './model-write.js';
import { readUnderlays } from './model-trace.js';
import { readWalls } from './model-walls.js';
import { readColumns } from './model-columns.js';

export const OFF_PSET = 'CadCraft_OffDrawing';
const PROPS = { tol: ['Tolerance', true], share: ['Share', false], search: ['SearchDistance', true] };
const projectId = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];

export function readOffDrawingFigures(w) {
  const p = projectId(w), ps = p ? w.readPset(p, OFF_PSET) : null, out = {};
  if (!ps) return out;
  for (const [k, [name, isLen]] of Object.entries(PROPS)) {
    const n = Number(ps[name]);
    if (ps[name] !== undefined && n !== 0) out[k] = isLen ? n * w.unitMm : n;
  }
  return out;
}
export function setOffDrawingFigures(changes) {
  const c = { ...changes };
  return op((w) => {
    const rows = [];
    for (const [k, [name, isLen]] of Object.entries(PROPS)) {
      if (c[k] === undefined) continue;
      const v = Number(c[k]) || 0;
      rows.push([name, isLen ? 'IFCLENGTHMEASURE' : 'IFCREAL', isLen ? round(w.u(v), 9) : v]);
    }
    if (rows.length) w.upsertPset(projectId(w), OFF_PSET, rows);
    return { id: null, ids: [] };
  });
}

/** `cache`: a Map the caller keeps, so a drawing's points are read once. `shown(underlay)`: false leaves a hidden drawing out. */
export function readOffDrawingInput(w, { walls = null, cache = null, shown = () => true, levelName = () => '', toWorld = null } = {}) {
  const raw = readOffDrawingFigures(w);
  const all = readUnderlays(w, cache);
  if (cache) { const live = new Set(all.map((u) => u.key)); for (const k of cache.keys()) if (!live.has(k)) cache.delete(k); }   // a moved drawing's old reading
  const drawings = all.filter((u) => shown(u)).map((u) => ({ storey: u.storey, lines: u.lines, straight: u.straight, points: u.points }));
  const out = { walls: [], columns: [], drawings, raw, underlays: all.map((u) => ({ id: u.id, guid: u.guid })) };
  if (!all.length) return out;
  const zoom = (storey, p) => (toWorld ? { zoomAt: toWorld(storey, p, 0) } : {});
  const named = (name, storey) => { const l = levelName(storey); return l ? name + ' (' + l + ')' : name; };
  const stacks = new Set();
  for (const x of walls || readWalls(w)) {
    if (x.storey === null || x.storey === undefined) continue;
    if (x.stack) { if (stacks.has(x.stack.id)) continue; stacks.add(x.stack.id); }   // a stacked wall is one wall on the plan
    out.walls.push({ guid: x.guid, storey: x.storey, name: named(x.mark || x.typeName || x.name, x.storey), a: x.a, b: x.b, t: x.t, bulge: x.bulge });   // no zoomAt: Show frames the whole wall
  }
  for (const c of readColumns(w)) {
    if (c.storey === null || c.storey === undefined) continue;
    out.columns.push({ guid: c.guid, storey: c.storey, name: named(c.typeName || c.section || '', c.storey), at: c.at, ...zoom(c.storey, c.at) });
  }
  return out;
}
