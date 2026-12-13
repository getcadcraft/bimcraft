/* SPDX-License-Identifier: Apache-2.0 */
/**
 * res-gutters.js — gutters and downpipes along a roof's eaves (0.15 MW.613). No DOM: bin/test-bimcraft.mjs --gutters runs it. They belong to the roof: they are
 * made with its parts (writeRoofParts in res-roof.js), so they move and change with it, and they go to IFC as IfcPipeSegment GUTTER (a plain
 * IfcFlowSegment in IFC2X3) and IfcPipeSegment RIGIDSEGMENT for the downpipes, aggregated by the roof.
 *
 * The setting (CadCraft_Roof.Gutters, JSON; cleanGutters keeps it in range):
 *   { on, profile: 'half' | 'box', width (mm), fall (rise per run, 0 .. 0.05), pipe: 'round' | 'square', pipeSize (mm), to: 'ground' | <level GlobalId>, edges: 'all' | [outline edge indexes] }
 * A gutter runs along an eave edge, on the face of the fascia board (or the roof's edge when it has none), falling toward the END of the edge, where its
 * outlet is; a downpipe drops from that outlet to the ground (the lowest level) or to the level chosen. A run that is a rake (not level) has no gutter.
 *
 *   cleanGutters(raw) → the setting | null (off or unreadable)        DEFAULTS · PROFILES · PIPES
 *   gutterRuns(plan, set) → [{ edge, a, b, len, out, u, outlet: [x, y, z], fallMm }]   the eave runs of a roof plan the gutters follow (walls-level axes, mm)
 *   writeGutters(w, plan, set, ctx) → { parts, lengths: { gutter, downpipe, outlets, pipes } }   ctx = { P, D, place, fasciaT, fascia, groundZ, levels, wallsLv }
 */
import { round } from './model-write.js';
import { t as tr } from './i18n.js';
import { cross3 as X3 } from './geom-vec.js';

import { PROFILES, PIPES, DEFAULTS, cleanGutters, typeGutters } from './res-gutters-set.js';
export { PROFILES, PIPES, DEFAULTS, cleanGutters, typeGutters };
const WALL = 3;   // mm: the thickness of the gutter's channel

/** The eave runs the gutters follow. plan = roofGeometry's answer; fascia entries with kind 'eave' (level) are the runs; `out` is their outward unit direction. */
export function gutterRuns(plan, set) {
  const runs = [];
  for (const f of plan.fascia || []) {
    if (f.kind !== 'eave') continue;
    if (set.edges !== 'all' && !set.edges.includes(f.edge)) continue;
    const dx = f.b[0] - f.a[0], dy = f.b[1] - f.a[1], len = Math.hypot(dx, dy);
    if (len < 300) continue;
    const u = [dx / len, dy / len], out = [-f.n[0], -f.n[1]];
    runs.push({ edge: f.edge, a: f.a, b: f.b, len, out, u, fallMm: set.fall * len });
  }
  return runs;
}

/**
 * Where a run's water goes: its outlets (distances s from its start, mm) and the pieces of gutter between them, each falling toward its outlet.
 * No outlets listed on the roof = one at the far end of every run. Outlets listed = only those; a run with none of its own is level and has no downpipe.
 * → { outlets: [s], pieces: [{ s0, s1, high, outlet: s | null }] }   high = the s of the piece's high end; the piece falls to its outlet end
 */
export function runDrainage(run, set) {
  const listed = (set.outlets || []).length > 0;
  const outs = (listed ? set.outlets.filter((o) => o.edge === run.edge).map((o) => o.t * run.len) : [run.len]).sort((a, b) => a - b);
  const dedup = outs.filter((s, i) => i === 0 || s - outs[i - 1] > 50);
  if (!dedup.length) return { outlets: [], pieces: [{ s0: 0, s1: run.len, high: 0, outlet: null }] };
  const pieces = [];
  const cuts = [0];
  for (let i = 0; i + 1 < dedup.length; i++) cuts.push((dedup[i] + dedup[i + 1]) / 2);
  cuts.push(run.len);
  dedup.forEach((s, i) => {
    const lo = cuts[i], hi = cuts[i + 1];
    if (s - lo > 20) pieces.push({ s0: lo, s1: s, high: lo, outlet: s });
    if (hi - s > 20) pieces.push({ s0: s, s1: hi, high: hi, outlet: s });
  });
  return { outlets: dedup, pieces };
}

/** The place of each downpipe in plan: the outlet pulled in from the ends of its run so the pipe stands inside the gutter. → [{ edge, s, c: [x, y], run }] */
export function outletPoints(plan, set) {
  const out = [], inset = set.pipeSize / 2 + 10;
  for (const r of gutterRuns(plan, set)) {
    for (const s of runDrainage(r, set).outlets) {
      const sc = Math.min(Math.max(s, inset), r.len - inset), k = sc / r.len, off = ROOF_FASCIA_T + set.width / 2;
      out.push({ edge: r.edge, s, c: [r.a[0] + (r.b[0] - r.a[0]) * k + r.out[0] * off, r.a[1] + (r.b[1] - r.a[1]) * k + r.out[1] * off], run: r });
    }
  }
  return out;
}
const ROOF_FASCIA_T = 38.1;   // mm: the fascia board's thickness (res-roofplan.js ROOF_DEFAULTS.fasciaT, 1.5 in); the gutter hangs outside it

/** The channel as a closed outline in (x outward from the face it hangs on, v up from the rim), mm. */
export function channel(set) {
  const W = set.width, T = WALL;
  if (set.profile === 'box') { const H = W * 0.8; return [[0, 0], [0, -H], [W, -H], [W, 0], [W - T, 0], [W - T, -H + T], [T, -H + T], [T, 0]]; }
  const R = W / 2, ri = R - T, c = [R, 0], n = 12, outer = [], inner = [];
  for (let k = 0; k <= n; k++) { const a = Math.PI * k / n; outer.push([c[0] - R * Math.cos(a), -R * Math.sin(a)]); inner.push([c[0] - ri * Math.cos(a), -ri * Math.sin(a)]); }
  return [...outer, ...inner.reverse()];   // out along the outside from the near rim round to the far rim, back along the inside
}

export function writeGutters(w, plan, set, { P, D, place, fasciaT, fascia, groundZ, levels, wallsLv }) {
  const parts = [], lengths = { gutter: 0, downpipe: 0, outlets: 0, pipes: 0 };
  const runs = gutterRuns(plan, set);
  if (!runs.length) return { parts, lengths };
  const metal = w.surfaceStyle(tr('res.style.metal'), [0.55, 0.57, 0.6], 0);
  const H = set.profile === 'box' ? set.width * 0.8 : set.width / 2;
  const target = set.to === 'ground' ? groundZ : (() => { const lv = levels.find((l) => l.guid === set.to); return lv ? lv.elevation - wallsLv.elevation : groundZ; })();
  const objType = w.L('Gutter');   // i18n-ignore: IFC ObjectType
  const cls = w.v4 ? 'IFCPIPESEGMENT' : 'IFCFLOWSEGMENT';
  const make = (name, type, predefined) => w.make(cls, w.guid(), w.ownerHistory(), name, null, type, w.H(place()), null, null, ...(w.v4 ? [predefined] : []));
  for (const r of runs) {
    const top = r.a[2] - (fascia > 0 ? Math.min(40, fascia * 0.25) : 15);   // the rim a little below the roof's top at the board
    const dr = runDrainage(r, set), low = new Map();   // low: outlet s → the lowest underside of the pieces that end there
    const P0 = (s, z, off) => P(r.a[0] + r.u[0] * s + r.out[0] * off, r.a[1] + r.u[1] * s + r.out[1] * off, z);
    for (const pc of dr.pieces) {
      const L = pc.s1 - pc.s0;
      if (L < 20) continue;
      const fall = pc.outlet === null ? 0 : set.fall, sign = pc.high === pc.s0 ? 1 : -1, n = Math.sqrt(1 + fall * fall);
      const o = P0(pc.high, top, fasciaT);
      const uu = [r.u[0] * sign, r.u[1] * sign];
      const Xd = D(r.out[0], r.out[1], 0), Zd = D(uu[0], uu[1], 0), Yd = X3(Zd, Xd), flip = Yd[2] < 0;   // the frame's Y runs down when flip: the profile goes the other way
      const pts = channel(set).map(([x, v]) => [x, flip ? -v : v]);
      const dy = (flip ? 1 : -1) * fall / n;
      const solid = w.extrudeAt(w.profile(flip ? pts.slice().reverse() : pts), w.axisFrame(o, Zd, Xd), L * n, [0, dy, 1 / n]);
      w.styleItem(solid, metal);
      const gid = make(w.L(tr('res.gutter')), objType, 'GUTTER');
      w.setShape(gid, [w.rep('body', 'Body', 'SweptSolid', [solid])]);
      w.upsertQto(gid, 'Qto_PipeSegmentBaseQuantities', [['Length', 'length', L * n]]);
      w.upsertPset(gid, 'CadCraft_Gutter', [['Profile', 'IFCLABEL', set.profile], ['Width', 'IFCPOSITIVELENGTHMEASURE', round(w.u(set.width))], ['Fall', 'IFCREAL', round(fall, 6)], ['Edge', 'IFCINTEGER', r.edge], ['OutletZ', 'IFCLENGTHMEASURE', round(w.u(top - fall * L - H))]]);
      parts.push(gid);
      lengths.gutter += L * n;
      if (pc.outlet !== null) low.set(pc.outlet, Math.min(low.has(pc.outlet) ? low.get(pc.outlet) : Infinity, top - fall * L - H));
    }
    // the downpipe of each outlet: from the low end of its gutter down to the ground (or the level chosen), just inside the run's ends
    const inset = set.pipeSize / 2 + 10;
    for (const s of dr.outlets) {
      lengths.outlets++;
      const sc = Math.min(Math.max(s, inset), r.len - inset), cx = r.a[0] + r.u[0] * sc + r.out[0] * (fasciaT + set.width / 2), cy = r.a[1] + r.u[1] * sc + r.out[1] * (fasciaT + set.width / 2);
      const zFrom = low.get(s) ?? (top - H), drop = zFrom - target;
      if (drop < 100) continue;
      const prof = set.pipe === 'round'
        ? w.make('IFCCIRCLEPROFILEDEF', 'AREA', null, w.H(w.make('IFCAXIS2PLACEMENT2D', w.H(w.point2(0, 0)), null)), round(w.u(set.pipeSize / 2)))
        : w.profile([[-set.pipeSize / 2, -set.pipeSize / 2], [set.pipeSize / 2, -set.pipeSize / 2], [set.pipeSize / 2, set.pipeSize / 2], [-set.pipeSize / 2, set.pipeSize / 2]]);
      const pipeSolid = w.extrudeAt(prof, w.axisFrame(P(cx, cy, zFrom), D(0, 0, -1), D(1, 0, 0)), drop);
      w.styleItem(pipeSolid, metal);
      const pid = make(w.L(tr('res.downpipe')), w.L('Downpipe'), 'RIGIDSEGMENT');   // i18n-ignore: IFC ObjectType
      w.setShape(pid, [w.rep('body', 'Body', 'SweptSolid', [pipeSolid])]);
      w.upsertQto(pid, 'Qto_PipeSegmentBaseQuantities', [['Length', 'length', drop]]);
      w.upsertPset(pid, 'CadCraft_Downpipe', [['Shape', 'IFCLABEL', set.pipe], ['Size', 'IFCPOSITIVELENGTHMEASURE', round(w.u(set.pipeSize))], ['Edge', 'IFCINTEGER', r.edge], ['EndsAt', 'IFCLABEL', set.to]]);
      parts.push(pid);
      lengths.downpipe += drop; lengths.pipes++;
    }
  }
  return { parts, lengths };
}
