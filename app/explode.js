/* SPDX-License-Identifier: Apache-2.0 */
/**
 * explode.js — the exploded view (0.14 MW.346): the storeys of a building lifted apart in the 3D view. DOM-free: the Node test
 * (tools/bimcraft-test/explode-test.mjs) runs it. Nothing in the model moves: the viewer shifts what it DRAWS (viewer3d.js
 * setExplode), and picking, Properties and measuring read the moved element, so a click lands on what is seen.
 *
 *   storeySteps(storeys)           → Map(storeyId → integer step): the ground floor 0, each storey above one more, basements negative
 *   defaultGap(storeys)            → metres: one storey height (the median distance between storeys), else 3
 *   splitForExplode(batches, classOf, keyBase)  → batches where the roof and the outer walls (with their doors and windows) are
 *                                    their own batches, tagged `part`: 'roof' | 'x-' | 'x+' | 'z-' | 'z+' (viewer axes: the side of
 *                                    the building they stand on). A batch with none of these is returned as it was.
 *   explodeOffset(step, part, topStep, spec) → [dx, dy, dz] metres in viewer axes (Y up); spec = {pct, gap, walls, wallOut}.
 *                                    pct 0 gives exactly [0, 0, 0].
 *   normSpec(x)                    → a checked spec {pct 0..100, gap, walls, services, wallOut, by, dir, off} (untrusted: a saved view)
 *   encodeSpec(s) / decodeSpec(str) the text kept with a saved 3D view ("Explode: <name>" row, views-bim.js)
 *
 * What moves with what: every element goes with its storey (stairs, shafts, columns over several levels and curtain walls
 * with their base storey); the roof (IfcRoof, its parts, roof slabs)
 * one step above the top storey that holds anything else. Walls outwards moves a wall that stands on the outside
 * of the building's footprint (a thin element whose outer face is within 0.3 m of the footprint's edge), and the doors and
 * windows in that edge, away from the centre. A building turned in its site is judged on the model's axes (untested).
 */
import { instancedBatch, instRunBox } from './ifc-instances.js';
import { TRADES } from './explode-trade.js';   // 0.16 MW.1563: pulled apart by trade
export const MAX_PCT = 100;
const FLAT = 0.6, EDGE = 0.3;   // m: an outer wall is thinner than FLAT, and its outer face is within EDGE of the footprint
const WALLS = new Set(['IfcWall', 'IfcWallStandardCase', 'IfcCurtainWall']);
const OUTER = new Set([...WALLS, 'IfcDoor', 'IfcWindow']);
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : (Number.isFinite(Number(v)) && v !== '' && v !== null && typeof v !== 'object' ? Number(v) : d));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function storeySteps(storeys) {
  const s = (storeys || []).slice().sort((a, b) => (a.elevation ?? 0) - (b.elevation ?? 0));
  const m = new Map();
  if (!s.length) return m;
  let z = s.findIndex((x) => (x.elevation ?? 0) >= -0.01);
  if (z < 0) z = s.length - 1;
  s.forEach((x, i) => m.set(x.id, i - z));
  return m;
}

/** The elements that are the roof: IfcRoof, the parts it is made of, slabs typed as a roof, and what fills their openings. A Set of express ids. */
export function roofElements(api, WebIFC, modelID) {
  const out = new Set();
  const each = (type, fn) => {
    if (!type) return;
    try { const ids = api.GetLineIDsWithType(modelID, type); for (let i = 0; i < ids.size(); i++) fn(ids.get(i)); } catch (e) { /* a schema without the class */ }
  };
  const ref = (x) => (x && typeof x === 'object' ? x.value : x);
  each(WebIFC.IFCROOF, (id) => out.add(id));
  for (const type of [WebIFC.IFCSLAB, WebIFC.IFCSLABSTANDARDCASE, WebIFC.IFCSLABELEMENTEDCASE]) {
    each(type, (id) => { try { const v = api.GetLine(modelID, id, false)?.PredefinedType; if (String(ref(v) ?? '').replace(/\./g, '') === 'ROOF') out.add(id); } catch (e) { /* unreadable: stays with its storey */ } });
  }
  if (WebIFC.IFCRELAGGREGATES) {
    const parts = new Map();
    each(WebIFC.IFCRELAGGREGATES, (id) => { try { const r = api.GetLine(modelID, id, false), whole = ref(r.RelatingObject); parts.set(whole, (parts.get(whole) || []).concat((r.RelatedObjects || []).map(ref))); } catch (e) { /* skip */ } });
    const todo = [...out];
    while (todo.length) for (const p of parts.get(todo.pop()) || []) if (!out.has(p)) { out.add(p); todo.push(p); }
  }
  // what sits in the roof goes with it: a skylight or hatch fills an opening that voids a roof element
  if (out.size && WebIFC.IFCRELVOIDSELEMENT && WebIFC.IFCRELFILLSELEMENT) {
    const holes = new Set();
    each(WebIFC.IFCRELVOIDSELEMENT, (id) => { try { const r = api.GetLine(modelID, id, false); if (out.has(ref(r.RelatingBuildingElement))) holes.add(ref(r.RelatedOpeningElement)); } catch (e) { /* skip */ } });
    if (holes.size) each(WebIFC.IFCRELFILLSELEMENT, (id) => { try { const r = api.GetLine(modelID, id, false); if (holes.has(ref(r.RelatingOpeningElement))) out.add(ref(r.RelatedBuildingElement)); } catch (e) { /* skip */ } });
  }
  return out;
}

/** The highest step that holds something other than the roof (spaces do not count): the roof goes one step above it. */
export function topContentStep(steps, batches) {
  let top = null;
  for (const b of batches || []) {
    if (b.space || b.part === 'roof') continue;
    const k = steps.get(b.storey);
    if (k !== undefined && (top === null || k > top)) top = k;
  }
  return top === null ? Math.max(0, ...steps.values()) : top;
}

export function defaultGap(storeys) {
  const e = (storeys || []).map((x) => x.elevation).filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  const d = [];
  for (let i = 1; i < e.length; i++) if (e[i] - e[i - 1] > 0.5) d.push(e[i] - e[i - 1]);
  if (!d.length) return 3;
  d.sort((a, b) => a - b);
  const g = d[Math.floor(d.length / 2)];
  return Math.round(clamp(g, 1, 20) * 1000) / 1000;
}

export function normSpec(x) {
  const o = x && typeof x === 'object' ? x : {};
  const gap = num(o.gap, 3), out = num(o.wallOut, 1.5);
  return {
    pct: clamp(num(o.pct, 0), 0, MAX_PCT),
    gap: clamp(gap, 0.1, 100),
    walls: o.walls === true,
    services: o.services === true,
    wallOut: clamp(out, 0, 100),
    // 0.16 MW.1563: by trade instead of by storey
    by: o.by === 'trade' ? 'trade' : 'storey',
    dir: o.dir === 'side' ? 'side' : 'up',
    off: TRADES.filter((t) => Array.isArray(o.off) && o.off.includes(t)),
  };
}
/** A view pulled apart by trade keeps this beside the five numbers (which an older version reads as before): "trade up -". */
export const encodeBy = (s) => { const n = normSpec(s); return n.by === 'trade' ? ['trade', n.dir, n.off.join(',') || '-'].join(' ') : ''; };
export function decodeBy(str) {
  const a = String(str ?? '').trim().split(/\s+/);
  if (a.length !== 3 || a[0] !== 'trade' || (a[1] !== 'up' && a[1] !== 'side')) return null;
  const n = normSpec({ by: 'trade', dir: a[1], off: a[2].split(',') });
  return { by: n.by, dir: n.dir, off: n.off };
}

export const encodeSpec = (s) => { const n = normSpec(s); return [Math.round(n.pct * 100) / 100, Math.round(n.gap * 1000) / 1000, n.walls ? 1 : 0, n.services ? 1 : 0, Math.round(n.wallOut * 1000) / 1000].join(' '); };
export function decodeSpec(str) {
  const a = String(str ?? '').trim().split(/\s+/);
  if (a.length !== 5 || !a.every((v) => Number.isFinite(Number(v)))) return null;
  const n = a.map(Number);
  return normSpec({ pct: n[0], gap: n[1], walls: n[2] === 1, services: n[3] === 1, wallOut: n[4] });
}

export function explodeOffset(step, part, topStep, spec) {
  const s = normSpec(spec), f = s.pct / 100;
  if (f === 0) return [0, 0, 0];
  const k = part === 'roof' ? topStep + 1 : (Number.isFinite(step) ? step : 0);
  const dy = k * s.gap * f;
  let dx = 0, dz = 0;
  if (s.walls && part && part !== 'roof') {
    const d = s.wallOut * f;
    if (part === 'x-') dx = -d; else if (part === 'x+') dx = d; else if (part === 'z-') dz = -d; else if (part === 'z+') dz = d;
  }
  return [dx, dy, dz];
}

/** The first part a thin box [min, max] belongs to on the footprint, or ''. */
function sideOf(lo, hi, B) {
  const tx = hi[0] - lo[0], tz = hi[2] - lo[2];
  if (tx <= FLAT && lo[0] - B.min[0] < EDGE) return 'x-';
  if (tx <= FLAT && B.max[0] - hi[0] < EDGE) return 'x+';
  if (tz <= FLAT && lo[2] - B.min[2] < EDGE) return 'z-';
  if (tz <= FLAT && B.max[2] - hi[2] < EDGE) return 'z+';
  return '';
}

export function runBox(b, i) {
  if (b.inst) return instRunBox(b, i);
  const P = b.positions, e = b.elems, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let v = e.v0[i], n = e.v0[i] + e.vn[i]; v < n; v++) for (let k = 0; k < 3; k++) { const x = P[v * 3 + k]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; }
  return { lo, hi };
}

/** Cut a finished batch into one batch per part (runs of the same label together); one label = the batch itself, tagged. */
export function cut(b, labels) {
  const e = b.elems, groups = new Map();
  labels.forEach((l, i) => { if (!groups.has(l)) groups.set(l, []); groups.get(l).push(i); });
  // MW.962: a batch of copies is divided by its placements (spreading it would make its arrays)
  if (b.inst) {
    if (groups.size === 1 && !labels[0]) return [b];
    const I = b.inst;
    return [...groups].map(([label, runs]) => {
      const shape = [], ids = [], m = [];
      for (const r of runs) for (let i = e.i0[r]; i < e.i0[r] + e.in[r]; i++) { shape.push(I.shape[i]); ids.push(I.ids[i]); for (let k = 0; k < 16; k++) m.push(I.m[i * 16 + k]); }
      return instancedBatch({ storey: b.storey, space: b.space, color: b.color, shapes: I.shapes, shape, ids, m, part: label || undefined });
    });
  }
  if (groups.size === 1) { const l = labels[0]; return l ? [{ ...b, part: l }] : [b]; }
  const out = [];
  for (const [label, runs] of groups) {
    let nv = 0, nt = 0;
    for (const i of runs) { nv += e.vn[i]; nt += e.tn[i]; }
    const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), idx = new Uint32Array(nt * 3), tri = new Uint32Array(nt);
    const ids = [], t0 = [], tn = [], v0 = [], vn = [];
    let v = 0, t = 0;
    for (const i of runs) {
      pos.set(b.positions.subarray(e.v0[i] * 3, (e.v0[i] + e.vn[i]) * 3), v * 3);
      nrm.set(b.normals.subarray(e.v0[i] * 3, (e.v0[i] + e.vn[i]) * 3), v * 3);
      for (let k = 0; k < e.tn[i] * 3; k++) idx[t * 3 + k] = b.indices[e.t0[i] * 3 + k] - e.v0[i] + v;
      tri.set(b.triIds.subarray(e.t0[i], e.t0[i] + e.tn[i]), t);
      ids.push(e.ids[i]); t0.push(t); tn.push(e.tn[i]); v0.push(v); vn.push(e.vn[i]);
      v += e.vn[i]; t += e.tn[i];
    }
    const nb = { ...b, positions: pos, normals: nrm, indices: idx, triIds: tri, elems: { ids: Uint32Array.from(ids), t0: Uint32Array.from(t0), tn: Uint32Array.from(tn), v0: Uint32Array.from(v0), vn: Uint32Array.from(vn) } };
    if (label) nb.part = label; else delete nb.part;
    out.push(nb);
  }
  return out;
}

export function splitForExplode(batches, classOf, keyBase = 0, roofIds = null) {
  const cls = (key) => (roofIds?.has(key - keyBase) ? 'IfcRoof' : classOf.get(key - keyBase));
  const B = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  let any = false;
  for (const b of batches) {
    if (b.space || !b.elems) continue;
    for (let i = 0; i < b.elems.ids.length; i++) {
      const c = cls(b.elems.ids[i]);
      if (!WALLS.has(c)) continue;
      const r = runBox(b, i);
      for (let k = 0; k < 3; k++) { if (r.lo[k] < B.min[k]) B.min[k] = r.lo[k]; if (r.hi[k] > B.max[k]) B.max[k] = r.hi[k]; }
      any = true;
    }
  }
  const out = [];
  for (const b of batches) {
    if (b.space || !b.elems) { out.push(b); continue; }
    const labels = [];
    let some = false;
    for (let i = 0; i < b.elems.ids.length; i++) {
      const c = cls(b.elems.ids[i]);
      let l = '';
      if (c === 'IfcRoof') l = 'roof';
      else if (any && OUTER.has(c)) { const r = runBox(b, i); l = sideOf(r.lo, r.hi, B); }
      if (l) some = true;
      labels.push(l);
    }
    if (!some) { out.push(b); continue; }
    out.push(...cut(b, labels));
  }
  return out;
}
