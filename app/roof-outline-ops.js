/* SPDX-License-Identifier: Apache-2.0 */
/**
 * roof-outline-ops.js — MW.1654: give a roof from walls its own outline, reshape it, or have it follow the walls again (one undo step each).
 *   changeRoofOutline(guid, points, how)  how = 'corners' (a grip: a corner moved, added or removed) | 'redraw' (a whole new outline)
 *   followWalls(guid)
 *   roofOutlineProblem(r, walls, prev, next, how) → lang key | null     asked before anything is written
 *   offRoof(w, guid) → { dormers: [number], windows: [name] }           those that no longer stand on a face of this roof
 */
import { op } from './model-ops.js';
import { round } from './model-write.js';
import { readLevels } from './model-levels.js';
import { readDerived, storeyLoops, syncDerived, ROOF_PSET } from './model-slabs.js';
import { pinGuardGuid } from './pin-core.js';
import { regenAttached } from './model-walls.js';
import { roofGeometry, edgeKinds, readShape } from './res-roof.js';
import { ringProblem } from './outline-reshape.js';
import { roofOutline, wallsOutline, isOwn, cornerMap, lineMap, reshape, backToWalls } from './roof-outline.js';
import { roofPlans, faceAt, dormerGeometry, readDormers } from './res-dormer.js';
import { roofWindowGeometry, readRoofWindows } from './roof-window.js';

const fail = (key) => { throw Object.assign(new Error(key), { key }); };
const mapFor = (how, prev, next) => (how === 'redraw' ? lineMap(prev, next) : cornerMap(prev, next));

export function roofOutlineProblem(r, walls, prev, next, how = 'corners') {
  const ring = ringProblem(next, prev);
  if (ring) return ring;
  const got = reshape(r, walls, prev, next, mapFor(how, prev, next));
  const nx = { ...r, points: got.points, edges: got.edges, gables: [] };
  const plan = roofGeometry(got.points, edgeKinds(got.points, walls, nx), { thickness: r.thickness, fascia: r.fascia, soffit: r.soffit });
  return plan.error || null;
}

const ptsRow = (w, points) => ['Points', 'IFCTEXT', points ? points.map((p) => `${round(w.u(p[0]), 4)},${round(w.u(p[1]), 4)}`).join(';') : ' '];
const json = (v) => (v ? JSON.stringify(v) : ' ');
function load(w, guid) {
  pinGuardGuid(w, guid);
  const r = readDerived(w).roofs.find((x) => x.guid === guid);
  const lv = r && readLevels(w).find((l) => l.guid === r.walls);
  if (!lv) fail('model.err.gone');
  const L = storeyLoops(w, lv.id);
  return { r, lv, L };
}
function write(w, r, lv, rows) {
  w.upsertPset(r.id, ROOF_PSET, rows);
  syncDerived(w, lv.id);
  regenAttached(w);
  return { id: r.id, ids: [r.id] };
}

export function changeRoofOutline(guid, points, how = 'corners') {
  const want = points.map((p) => [p[0], p[1]]);
  return op((w) => {
    const { r, lv, L } = load(w, guid);
    const prev = roofOutline(r, L)?.poly;
    if (!prev) fail('model.err.nobuilding2');
    const no = roofOutlineProblem(r, L.walls, prev, want, how);
    if (no) fail(no);
    const got = reshape(r, L.walls, prev, want, mapFor(how, prev, want));
    const rows = [ptsRow(w, got.points), ['Edges', 'IFCTEXT', got.edges || ' '], ['Gables', 'IFCLABEL', '']];
    if (r.gutters) rows.push(['Gutters', 'IFCTEXT', json(got.gutters)]);
    if (r.glazing) rows.push(['Glazing', 'IFCTEXT', json(got.glazing)]);
    return write(w, r, lv, rows);
  });
}

/** What going back to the walls would lose: the number of edges whose own settings have no wall to go to. */
export function followLoss(r, L) {
  const o = isOwn(r) ? wallsOutline(r, L) : null;
  return o ? backToWalls(r, L.walls, o).lost : 0;
}
export function followWalls(guid) {
  return op((w) => {
    const { r, lv, L } = load(w, guid);
    if (!isOwn(r)) return { id: r.id, ids: [r.id] };
    const o = wallsOutline(r, L);
    if (!o) fail('model.err.nobuilding2');
    const got = backToWalls(r, L.walls, o);
    const nx = { ...r, points: null, edges: got.edges, gables: [], shape: readShape(r.shape) ? r.shape : null };
    const plan = roofGeometry(o.poly, edgeKinds(o.poly, L.walls, nx), { thickness: r.thickness, fascia: r.fascia, soffit: r.soffit });
    if (plan.error) fail(plan.error);
    const rows = [ptsRow(w, null), ['Edges', 'IFCTEXT', got.edges || ' '], ['Gables', 'IFCLABEL', '']];
    if (r.gutters) rows.push(['Gutters', 'IFCTEXT', json(got.gutters)]);
    if (r.glazing) rows.push(['Glazing', 'IFCTEXT', json(got.glazing)]);
    return write(w, r, lv, rows);
  });
}

export function offRoof(w, guid) {
  const out = { dormers: [], windows: [] };
  const rp = roofPlans(w).find((x) => x.roof.guid === guid);
  readDormers(w).forEach((d, i) => {
    if (d.roof !== guid) return;
    const f = rp && faceAt(rp.plan, d.at);
    if (!f || dormerGeometry(rp.plan, f, d).error) out.dormers.push(i + 1);
  });
  readRoofWindows(w).forEach((x, i) => {
    if (x.roof !== guid) return;
    if (!rp || roofWindowGeometry(rp.plan, rp.roof.thickness, x).error) out.windows.push(x.mark || String(i + 1));
  });
  return out;
}
