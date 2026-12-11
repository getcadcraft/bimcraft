/* SPDX-License-Identifier: Apache-2.0 */
/**
 * run-ends.js: the points Measure › Run ends snaps to, and the words about two of them (MW.302). No DOM, no IFC: Node runs it
 * (tools/bimcraft-test/run-ends-test.mjs). Reading the model is run-ends-model.js.
 *
 *   An end: { point: [x, y, z] (the file's world mm, Z up), kind: 'pipe' | 'duct' | 'tray' | 'conduit' | 'cable' | 'equipment' | 'other', system, name,
 *             owner (express id), run (GlobalId or null), shape: 'round' | 'rect' | 'oval' | null, w, h (mm), nominal, open, source: 'run' | 'port' | 'sweep' }
 *   endsFromPorts({ ports, runs, worldOf }) → ends     ports from mep/ports.js readPorts, runs from mep-model.js readRuns, worldOf(storey, [x, y, z]) → file mm
 *   sweepEnds(solid, matrix, unitMm) → [end, end] | null   a plain sweep: an extruded circle, rectangle or ellipse; anything else gives nothing
 *   nearestEnd(ends, cursor, project, px) → { end, d } | null   the end nearest the pointer on screen, within px
 *   sizeLabel(end, fmt) → '100 mm round' words are the caller's: { shape, a, b }
 *   compareEnds(a, b) → null when the two ends have the same kind, shape and size (within 1 mm), else { a, b, why: 'kind' | 'shape' | 'size' }
 *   heightDifference(a, b) → mm up from a to b (IFC Z)
 */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a); return l > 0 ? mul(a, 1 / l) : null; };
const fin3 = (p) => Array.isArray(p) && p.length >= 3 && p.every((v) => Number.isFinite(Number(v)));

export function endsFromPorts({ ports = [], runs = [], worldOf = (s, p) => p } = {}) {
  const byGuid = new Map(runs.map((r) => [r.guid, r]));
  const out = [];
  for (const p of ports) {
    if (!p || !fin3(p.at)) continue;
    const run = p.role === 'run' ? byGuid.get(p.run) || null : null;
    // an end is the open end of a run, a connection of a piece of equipment (open or not), or an open port another program wrote
    if (p.role === 'run' && p.connectedTo) continue;
    if (p.role === 'other' && p.connectedTo) continue;
    if (p.role !== 'run' && p.role !== 'equipment' && p.role !== 'other') continue;
    const kind = p.role === 'equipment' ? 'equipment' : p.role === 'other' ? (p.kind || 'other') : (run?.kind === 'duct' && (run.system === 'tray' || run.system === 'conduit') ? run.system : run?.kind || p.kind || 'pipe');
    out.push({
      point: worldOf(p.storey, [Number(p.at[0]), Number(p.at[1]), Number(p.at[2])]), kind, system: run?.system || p.system || '', name: p.name || '',
      owner: p.owner ?? null, ownerName: p.ownerName || '', run: run ? run.guid : null, shape: p.shape || null, w: Number(p.w) || null, h: Number(p.h) || Number(p.w) || null, nominal: p.nominal || null,
      open: !p.connectedTo, source: p.role === 'run' ? 'run' : 'port',
    });
  }
  return out;
}

/**
 * solid: { profile: { type: 'circle' | 'rect' | 'ellipse', r?, x?, y?, at: [px, py] }, position: { origin, axis, ref } (the solid's own frame in the element's axes, file units
 * already scaled to mm), dir: [dx, dy, dz] in that frame, depth (mm) }; matrix: the element's world matrix, column-major 4 x 4 in mm.
 * → the centres of the two end caps, or null when it is not a plain sweep.
 */
export function sweepEnds(solid, matrix, unitMm = 1) {
  void unitMm;
  if (!solid || !solid.profile || !(solid.depth > 0) || !fin3(solid.dir) || !Array.isArray(matrix) || matrix.length < 16) return null;
  const pr = solid.profile;
  if (!['circle', 'rect', 'ellipse'].includes(pr.type)) return null;
  const pos = solid.position || {};
  const z = unit(fin3(pos.axis) ? pos.axis : [0, 0, 1]), xr = unit(fin3(pos.ref) ? pos.ref : [1, 0, 0]);
  if (!z || !xr) return null;
  const y = unit(cross(z, xr));
  if (!y) return null;
  const x = cross(y, z);
  const frame = (p) => add(add(add(pos.origin && fin3(pos.origin) ? pos.origin.map(Number) : [0, 0, 0], mul(x, p[0])), mul(y, p[1])), mul(z, p[2]));
  const dl = unit(solid.dir);
  if (!dl) return null;
  const d = [dl[0], dl[1], dl[2]];
  const c0 = frame([(pr.at?.[0] || 0), (pr.at?.[1] || 0), 0]);
  const c1 = frame([(pr.at?.[0] || 0) + d[0] * solid.depth, (pr.at?.[1] || 0) + d[1] * solid.depth, d[2] * solid.depth]);
  const M = matrix;
  const w = (p) => [M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], M[2] * p[0] + M[6] * p[1] + M[10] * p[2] + M[14]];
  const shape = pr.type === 'circle' ? 'round' : pr.type === 'ellipse' ? 'oval' : 'rect';
  const sw = pr.type === 'circle' ? 2 * pr.r : pr.type === 'ellipse' ? 2 * Math.max(pr.a, pr.b) : pr.x, sh = pr.type === 'circle' ? 2 * pr.r : pr.type === 'ellipse' ? 2 * Math.min(pr.a, pr.b) : pr.y;
  if (!(sw > 0) || !(sh > 0)) return null;
  return [w(c0), w(c1)].map((point) => ({ point, shape, w: sw, h: sh, open: true, source: 'sweep' }));
}

/** The end nearest the pointer on screen. project(point in the view's own space) → [x, y] | null; ends carry `p` (that space) when `project` needs it. */
export function nearestEnd(ends, cursor, project, px = 16) {
  let best = null;
  for (const e of ends || []) {
    const s = project(e.p || e.point);
    if (!s) continue;
    const d = Math.hypot(s[0] - cursor[0], s[1] - cursor[1]);
    if (d <= px && (!best || d < best.d)) best = { end: e, d };
  }
  return best;
}

export function compareEnds(a, b) {
  const ka = a.kind === 'equipment' || a.kind === 'other' ? null : a.kind, kb = b.kind === 'equipment' || b.kind === 'other' ? null : b.kind;
  const sa = a.shape || null, sb = b.shape || null;
  if (ka && kb && ka !== kb) return { a, b, why: 'kind' };
  if (sa && sb && sa !== sb) return { a, b, why: 'shape' };
  if (a.w && b.w && (Math.abs(a.w - b.w) > 1 || Math.abs((a.h || a.w) - (b.h || b.w)) > 1)) return { a, b, why: 'size' };
  return null;
}
export const heightDifference = (a, b) => b.point[2] - a.point[2];
export const distanceMm = (a, b) => len(sub(b.point, a.point));
export { sub as _sub, dot as _dot };
