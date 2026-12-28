/* SPDX-License-Identifier: Apache-2.0 */
/**
 * relevel-branch.js — MW.1279: an item moved to another level together with its pipe or duct branch. No DOM; model-relevel.js calls
 * it, node bin/test-bimcraft.mjs --branch runs it.
 *
 *   branchOf(w, item) → null (no run is connected to the item) | { runs, parts, junctions: [{ point, run, end, host, kind }] }
 *       item: { id, storey } (express ids). From each connector of the item: along the run ending there, on through runs that meet
 *       it end to end, up to the first junction (a run it ends on = a tee, or three or more ends meeting) or a piece of equipment.
 *       Refused in words (an Error with .key): branch.err.open (ends at nothing) · .joined (another run or item joins the branch
 *       on the way) · .level (the branch already leaves the item's level) · .long (more than 200 parts).
 *   moveBranch(w, branch, fromStorey, toStorey) → { parts, openAt: [{ name, junction }] }
 *       The runs are written on the other level at the same plan points and heights above it (same GlobalIds). At a tee on the old
 *       level a short stub of the branch's size stays, its end open, so the tee stays.
 */
import { readRuns, readFixturePorts, regenMep, addRunIn, planLayout, runVertices, sectionOf } from './mep-model.js';
import { readLevels } from './model-levels.js';
import { val, ids } from './ifc-util.js';

export const BRANCH_MAX = 200;
const NEAR = 2, PORT = 0.6;
const fail = (key, fill) => { throw Object.assign(new Error(key), { key, fill }); };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** How far p is from the run's centre line (mm), and the segment it is nearest. */
function onLine(p, v) {
  let best = { d: Infinity, i: 0 };
  for (let i = 1; i < v.length; i++) {
    const a = v[i - 1], b = v[i], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L2 = u[0] * u[0] + u[1] * u[1] + u[2] * u[2];
    const t = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1] + (p[2] - a[2]) * u[2]) / L2)) : 0;
    const d = dist(p, [a[0] + u[0] * t, a[1] + u[1] * t, a[2] + u[2] * t]);
    if (d < best.d) best = { d, i };
  }
  return best;
}

export function branchOf(w, item) {
  const ports = readFixturePorts(w), all = readRuns(w), runs = all.filter((r) => r.storey === item.storey);
  const V = new Map(runs.map((r) => [r, runVertices(r)]));
  const endOf = (r, k) => V.get(r)[k ? V.get(r).length - 1 : 0];
  const branch = [], junctions = [], seen = new Set();
  for (const port of ports.filter((p) => p.owner === item.id)) {
    let cur = null;
    for (const r of runs) for (const k of [0, 1]) if (!cur && !seen.has(r) && r.kind === port.domain && dist(endOf(r, k), port.p) <= PORT) cur = { r, k };
    while (cur) {
      const { r, k } = cur;
      seen.add(r); branch.push(r);
      const far = 1 - k, q = endOf(r, far);
      cur = null;
      if (r.ends[far]) { junctions.push({ kind: 'equipment', run: r, end: far, point: q }); break; }
      const ending = [], through = [];
      for (const o of runs) {
        if (o === r || o.kind !== r.kind) continue;
        const e = [0, 1].find((j) => dist(endOf(o, j), q) <= NEAR);
        if (e !== undefined) ending.push({ o, e });
        else if (onLine(q, V.get(o)).d <= NEAR) through.push(o);
      }
      if (through.length) junctions.push({ kind: 'tee', run: r, end: far, point: q, host: through[0] });
      else if (ending.length === 1 && !seen.has(ending[0].o) && !ports.some((p) => p.owner !== item.id && dist(p.p, q) <= PORT)) cur = { r: ending[0].o, k: ending[0].e };
      else if (ending.length >= 2) junctions.push({ kind: 'ends', run: r, end: far, point: q, host: ending[0].o });
      else if (ports.some((p) => dist(p.p, q) <= PORT)) fail('branch.err.joined');
      else fail('branch.err.open');
    }
  }
  if (!branch.length) return null;
  // nothing may join the branch on the way, and it stays on the item's level
  const levels = readLevels(w).slice().sort((a, b) => a.elevation - b.elevation), i = levels.findIndex((l) => l.id === item.storey);
  const up = levels[i + 1] ? levels[i + 1].elevation - levels[i].elevation : Infinity, down = i > 0 ? levels[i].elevation - levels[i - 1].elevation : Infinity;
  for (const r of branch) {
    if (V.get(r).some((p) => p[2] >= up - 1 || p[2] <= -down + 1)) fail('branch.err.level');
    for (const o of runs) {
      if (branch.includes(o) || o.kind !== r.kind || junctions.some((j) => j.host === o)) continue;
      for (const j of [0, 1]) {
        const e = endOf(o, j);
        if (onLine(e, V.get(r)).d <= NEAR && !junctions.some((x) => dist(x.point, e) <= NEAR)) fail('branch.err.joined');
      }
    }
    if (all.some((o) => o.storey !== item.storey && o.kind === r.kind && [0, 1].some((j) => r.ends[j] && o.ends[j] && o.ends[j].eq === r.ends[j].eq && o.ends[j].port === r.ends[j].port))) fail('branch.err.level');
  }
  const parts = branch.reduce((n, r) => n + r.parts.length, 0);
  if (parts > BRANCH_MAX) fail('branch.err.long', { n: BRANCH_MAX });
  return { runs: branch, parts, junctions };
}

const portsOfParts = (w, parts) => {
  const set = new Set(parts), out = [];
  for (const rid of ids(w.api, w.mid, 'IFCRELNESTS')) { const r = w.api.GetLine(w.mid, rid, false); if (set.has(r.RelatingObject?.value)) out.push(...(r.RelatedObjects || []).map((h) => h.value)); }
  try { for (const rid of ids(w.api, w.mid, 'IFCRELCONNECTSPORTTOELEMENT')) { const r = w.api.GetLine(w.mid, rid, false); if (set.has(r.RelatedElement?.value)) out.push(r.RelatingPort.value); } } catch (e) { /* none */ }
  return out;
};
const plain = (r) => { const { id, parts, ...def } = r; return { ...def, points: def.points.map((p) => p.slice()), valves: (def.valves || []).map((v) => ({ ...v })), fieldWelds: (def.fieldWelds || []).slice(), instruments: (def.instruments || []).slice(), ends: [null, null] }; };

/** The stub left in a tee: from a point back along the branch to the junction, same size, system and fall. */
function stubFor(j, len) {
  const r = j.run, v = runVertices(r), q = v[j.end ? v.length - 1 : 0], prev = v[j.end ? v.length - 2 : 1];
  const d = [prev[0] - q[0], prev[1] - q[1], prev[2] - q[2]], L = Math.hypot(...d), h = Math.hypot(d[0], d[1]);
  const n = Math.min(len, L * 0.8), p = q.map((x, k) => x + d[k] / L * n);
  const fall = (r.slope || 0) * Math.hypot(p[0] - q[0], p[1] - q[1]);
  // points are stored before the fall: a run falls from its first point
  const points = h < 1 ? (j.end ? [p, q] : [q, p]) : j.end ? [[p[0], p[1], q[2] + fall], [q[0], q[1], q[2] + fall]] : [[q[0], q[1], q[2]], [p[0], p[1], q[2]]];
  return { ...plain(r), guid: undefined, points, valves: [], fieldWelds: [], instruments: [], instrumentsSet: false, line: '', openWhy: '' };
}

export function moveBranch(w, branch, fromStorey, toStorey) {
  const { runs, junctions } = branch;
  const tees = junctions.filter((j) => j.kind !== 'equipment');
  const stay = readRuns(w).filter((r) => r.storey === fromStorey && !runs.some((b) => b.guid === r.guid)).map((r) => ({ ...r }));
  const there = readRuns(w).filter((r) => r.storey === toStorey).map((r) => ({ ...r }));
  const moved = runs.map((r) => ({ ...plain(r), storey: toStorey, ends: [null, null] }));
  const check = (list) => { try { planLayout(list.map((r, i) => ({ ...r, guid: r.guid || 'stub' + i }))); return null; } catch (e) { return e; } };
  const bad = check([...there, ...moved.map((m) => ({ ...m }))]);
  if (bad) fail('branch.err.layout', { level: readLevels(w).find((l) => l.id === toStorey)?.name || '' });
  // the shortest stub the layout takes
  let stubs = [], refused = null;
  for (const k of [3, 5, 8, 12]) {
    stubs = tees.map((j) => stubFor(j, Math.max(150, k * (sectionOf(j.run)?.w || 50))));
    refused = tees.length ? check([...stay, ...stubs.map((s) => ({ ...s }))]) : null;
    if (!refused) break;
  }
  if (refused) fail('branch.err.stub');
  const oldParts = runs.flatMap((r) => r.parts);
  w.dropProduct([...runs.map((r) => r.id), ...oldParts, ...portsOfParts(w, oldParts)]);
  w._guids = null;
  for (const s of stubs) { delete s.guid; addRunIn(w, fromStorey, s); }
  regenMep(w, fromStorey);
  for (const c of moved) addRunIn(w, toStorey, c);
  regenMep(w, toStorey);
  // the tees that stayed, by name
  const openAt = [];
  const after = readRuns(w);
  for (const j of junctions) {
    if (j.kind === 'equipment') continue;
    const host = after.find((r) => r.guid === j.host.guid);
    let best = null;
    for (const id of host?.parts || []) {
      const l = w.api.GetLine(w.mid, id, false);
      if (!/Fitting/i.test(l?.constructor?.name || '') || String(val(l.PredefinedType) || 'JUNCTION') !== 'JUNCTION') continue;
      const m = w.api.GetWorldTransformMatrix(w.mid, l.ObjectPlacement.value), sw = w.storeyWorld(fromStorey);
      const d = Math.hypot(m[12] * w.unitMm - (sw[12] + sw[0] * j.point[0] + sw[4] * j.point[1]), m[13] * w.unitMm - (sw[13] + sw[1] * j.point[0] + sw[5] * j.point[1]));
      if (!best || d < best.d) best = { d, id, name: val(l.Name) || '' };
    }
    openAt.push({ id: best?.id ?? null, name: best?.name || '' });
  }
  return { parts: branch.parts, openAt };
}
