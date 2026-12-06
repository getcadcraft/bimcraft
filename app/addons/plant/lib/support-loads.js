/* SPDX-License-Identifier: Apache-2.0 */
/**
 * support-loads.js — the pipe reactions as node loads on the steel (0.13 FX.746, P6b). DOM-free (tested in Node).
 *
 *   CASES = { weight: 'PIPE-W', thermal: 'PIPE-T' }
 *   loadsFor(supports, { steel, world(support) → world point (mm), rot (3x3 rows of the storey) }) → { cases: [{ id, name, kind, selfWeight, loads }], placed, skipped: [{ guid, why }] }
 *
 * A support that bears on steel (its `on` is the beam's GlobalId) and has reactions (from the pipe stress check) hands the opposite of the pipe's
 * reaction to the steel, as one node load at the point of that beam's analysis axis under the support (the analysis then splits the member there).
 * Weight goes to PIPE-W (kind dead), thermal expansion and friction to PIPE-T (kind live, so EN 1990 combines it; the owner's default, editable by the
 * engineer in the analysis). The add-on owns both cases and replaces them on every push. The eccentricity between the pipe and the beam's axis is
 * NOT modelled (no moment from the shoe height): said in the panel.
 */
import { t } from './core.js';

export const CASES = { weight: 'PIPE-W', thermal: 'PIPE-T' };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (v) => Math.hypot(v[0], v[1], v[2]);
const apply = (R, v) => [R[0][0] * v[0] + R[0][1] * v[1] + R[0][2] * v[2], R[1][0] * v[0] + R[1][1] * v[1] + R[1][2] * v[2], R[2][0] * v[0] + R[2][1] * v[1] + R[2][2] * v[2]];
const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

export function loadsFor(supports, { steel = [], world = (s) => s.point, rot = I3 } = {}) {
  const byGid = new Map(steel.map((m) => [m.gid, m]));
  const acc = { weight: [], thermal: [] }, skipped = [];
  let placed = 0;
  for (const sp of supports) {
    if (!sp.on) { skipped.push({ guid: sp.guid, why: 'nosteel' }); continue; }
    if (!sp.reactions) { skipped.push({ guid: sp.guid, why: 'noreactions' }); continue; }
    const m = byGid.get(sp.on);
    if (!m) { skipped.push({ guid: sp.guid, why: 'steelgone' }); continue; }
    const P = world(sp), ax = sub(m.b, m.a), L2 = ax[0] * ax[0] + ax[1] * ax[1] + ax[2] * ax[2] || 1;
    const t = Math.max(0, Math.min(1, (sub(P, m.a)[0] * ax[0] + sub(P, m.a)[1] * ax[1] + sub(P, m.a)[2] * ax[2]) / L2));
    const at = [m.a[0] + t * ax[0], m.a[1] + t * ax[1], m.a[2] + t * ax[2]];
    if (Math.hypot(P[0] - at[0], P[1] - at[1]) > Math.max(m.size, 300)) { skipped.push({ guid: sp.guid, why: 'far' }); continue; }
    let any = false;
    for (const k of ['weight', 'thermal']) {
      const r = sp.reactions[k];
      if (!Array.isArray(r) || r.length < 6 || r.every((v) => Math.abs(v) < 1e-6)) continue;
      const F = [...apply(rot, [-r[0], -r[1], -r[2]]), ...apply(rot, [-r[3], -r[4], -r[5]])];   // on the steel: the opposite of what the pipe gets
      const hit = acc[k].find((x) => len(sub(x.at, at)) < 1);
      if (hit) hit.F = hit.F.map((v, i) => v + F[i]); else acc[k].push({ type: 'node', at: at.map((v) => Math.round(v * 1000) / 1000), F });
      any = true;
    }
    if (any) placed++; else skipped.push({ guid: sp.guid, why: 'zero' });
  }
  return { cases: [
    { id: CASES.weight, name: t('sup.load.weight'), kind: 'dead', selfWeight: 0, loads: acc.weight },
    { id: CASES.thermal, name: t('sup.load.thermal'), kind: 'live', selfWeight: 0, loads: acc.thermal },
  ], placed, skipped };
}
