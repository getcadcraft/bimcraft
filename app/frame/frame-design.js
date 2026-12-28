/* SPDX-License-Identifier: Apache-2.0 */
/**
 * frame-design.js — member checks on a solved frame (0.7 SU.878, session make-07): the code-neutral engine. DOM-free; imports
 * frame-solve.js (diagrams), frame-combos.js (the National Annex table) and the two code modules. An aid until an engineer has
 * reviewed it (owner, LC.4): the panel and the report say so first, then name every clause and every assumption.
 *
 * Two code families, chosen per project (`design.code`):
 *   'asce-aisc'  ASCE 7-16 combinations + ANSI/AISC 360-16 (LRFD)     frame-combos.js, frame-design-aisc.js
 *   'en'         EN 1990 combinations + EN 1993-1-1 (+ editable National Annex values)   frame-combos.js, frame-design-en.js
 *
 * What the model must carry: each section's `shape` { kind: 'I', d, bf, tw, tf, r, welded? } (mm; the section's A, Iy, Iz, J
 * stay the analysis's own); the steel grade and unbraced lengths come from the design settings. A member whose section has no
 * I shape, a welded shape, a class-4 / slender part, or whose steel is not known is reported "not checked" with the reason —
 * never a number. The steel is the one the member's own material names (memberSteel); the project's grade is for a material that names none.
 * `from.part` = the drawn member an analysed one is a piece of: a node that only a load made does not brace it (runOf), and the
 * deflection is the whole drawn member's (partDeflection).
 *
 *   design = { code: 'none' | 'asce-aisc' | 'en', grade, ky, kz, lbRatio, deflLimit, eq, torsionFree, na: { combos, steel },
 *              overrides: { <memberId>: { ky?, kz?, lb?, grade?, deflLimit? } } }       cleanDesign(untrusted) → design
 *   A member's own values (MW.1289) apply to it and, when it was split for the analysis, to its pieces `<memberId>.1`, `.2` …;
 *   ownValues(design, memberId) → that entry or null.
 *   GRADES[code] → { name: { fy, fu, fy40? } }            gradeProps(code, name, tmax) → { fy, fu } (EN: thickness > 40 mm lowers fy)
 *   memberSteel(model, member, design) → { grade, fy, fu } | { error }     jointsOf(model) → what meets at each node
 *   partDeflection(sol, key, list, joints, { n }) → { value, L, x } the worst deflection / length of one drawn member
 *   checkFrame(model, sol, design, { n }) → { ok, code, edition, members: [...], notes, clauses, max }
 *     member: { id, ref, section, status 'ok' | 'fail' | 'not-checked', util, set, check { id, clause, ratio }, why?,
 *               sets: [{ set, name, util, checks: [{ id, clause, demand, capacity, ratio, unit, x }] }], info }
 *   utilRamp(u) → [r, g, b] (0–1): the colour a member gets in the view for its utilisation
 *   designTables(result, t) → report tables (summary, clauses, assumptions, per-member checks of the governing set)
 */
import { diagram } from './frame-solve.js';
import { cleanNA } from './frame-combos.js';
import * as AISC from './frame-design-aisc.js';
import * as EN from './frame-design-en.js';
import * as HS from './frame-design-hollow.js';        // 0.10 SU.1811: rectangular and round hollow sections

export const GRADES = Object.freeze({
  'asce-aisc': Object.freeze({ A992: { fy: 345, fu: 450 }, A36: { fy: 250, fu: 400 }, 'A572 Gr 50': { fy: 345, fu: 450 }, 'A913 Gr 65': { fy: 450, fu: 550 } }),
  en: Object.freeze({ S235: { fy: 235, fu: 360, fy40: 215, fu40: 360 }, S275: { fy: 275, fu: 430, fy40: 255, fu40: 410 }, S355: { fy: 355, fu: 490, fy40: 335, fu40: 470 }, S450: { fy: 440, fu: 550, fy40: 410, fu40: 550 } }),
});
export const DEFAULT_GRADE = Object.freeze({ 'asce-aisc': 'A992', en: 'S355' });
// SI values as rounded in AISC 360 (A36 36 ksi → 250 MPa, 50 ksi grades → 345 MPa)

export function gradeProps(code, name, tmax = 0) {
  const g = GRADES[code]?.[name];
  if (!g) return null;
  return code === 'en' && tmax > 40 ? { fy: g.fy40, fu: g.fu40 } : { fy: g.fy, fu: g.fu };      // EN 10025-2 Table 7: 16–40 mm / 40–80 mm
}

export function cleanDesign(x) {
  const o = x && typeof x === 'object' ? x : {};
  const code = o.code === 'asce-aisc' || o.code === 'en' ? o.code : 'none';
  const n = (v, d, lo, hi) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : d);
  const grade = code !== 'none' && GRADES[code][o.grade] ? o.grade : DEFAULT_GRADE[code] || '';
  const overrides = {};
  if (o.overrides && typeof o.overrides === 'object') {
    for (const [id, v] of Object.entries(o.overrides).slice(0, 5000)) {
      if (!v || typeof v !== 'object') continue;
      const r = {};
      if (n(v.ky, null, 0.1, 10) !== null) r.ky = v.ky;
      if (n(v.kz, null, 0.1, 10) !== null) r.kz = v.kz;
      if (n(v.lb, null, 1, 1e7) !== null) r.lb = v.lb;
      if (code !== 'none' && GRADES[code][v.grade]) r.grade = v.grade;
      if (n(v.deflLimit, null, 10, 5000) !== null) r.deflLimit = v.deflLimit;
      if (Object.keys(r).length) overrides[String(id).slice(0, 80)] = r;
    }
  }
  return {
    code, grade, ky: n(o.ky, 1, 0.1, 10), kz: n(o.kz, 1, 0.1, 10), lbRatio: n(o.lbRatio, 1, 0.01, 1), deflLimit: n(o.deflLimit, 360, 10, 5000),
    eq: o.eq === '6.10ab' ? '6.10ab' : '6.10', torsionFree: o.torsionFree !== false,
    na: { combos: cleanNA(o.na?.combos), steel: EN.cleanSteelNA(o.na?.steel) }, overrides,
  };
}

/** The own design values of an analysed member: by its id, else by the id of the element it is a piece of (`X.2` → `X`). */
export function ownValues(design, id) {
  const o = design?.overrides;
  if (!o) return null;
  const has = (k) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : null);
  return has(id) || has(String(id).replace(/\.\d+$/, ''));
}

/** I-shape record of a section, or null (kind I only; a welded shape is refused later with its own reason). */
export function shapeOf(sec) {
  const s = sec?.shape;
  if (!s || s.kind !== 'I') return null;
  const ok = ['d', 'bf', 'tw', 'tf'].every((k) => Number.isFinite(s[k]) && s[k] > 0);
  return ok ? { d: s.d, bf: s.bf, tw: s.tw, tf: s.tf, r: Number.isFinite(s.r) && s.r >= 0 ? s.r : 0, welded: !!s.welded } : null;
}

/** The code's grade a material's name stands for ('S355J2' → 'S355'), '' when the name states no steel, null when it is not in the code's list. */
function gradeNamed(code, mat) {
  const name = String(mat?.name || '').trim(), flat = (s) => s.toUpperCase().replace(/[\s.]/g, '');
  if (!name || name === mat.id || /^steel$/i.test(name)) return '';
  const known = Object.keys(GRADES[code]).find((g) => flat(g) === flat(name));
  if (known) return known;
  const en = code === 'en' ? /^S\d{3}(?!\d)/.exec(flat(name))?.[0] : '';
  return en && GRADES.en[en] ? en : null;
}

/** The steel one member is checked with: its own override, else the grade its material names, else the project's grade. */
export function memberSteel(model, m, design) {
  const mat = (model.materials || []).find((q) => q.id === m.material), shape = (model.sections || []).find((s) => s.id === m.section)?.shape;
  if (mat && !(mat.E > 150000)) return { error: 'not-steel' };
  const grade = ownValues(design, m.id)?.grade || gradeNamed(design.code, mat);
  if (grade === null) return { error: 'grade-other' };
  const t = !shape ? 0 : shape.kind === 'I' ? Math.max(shape.tf, shape.tw) : shape.t;
  const g = gradeProps(design.code, grade || design.grade, t);
  return g ? { grade: grade || design.grade, ...g } : { error: 'no-grade' };
}

// ---------------------------------------------------------------------------------------------------------------- helpers

const at = (x, a, xq) => {                                   // linear interpolation of a series
  if (xq <= x[0]) return a[0];
  const n = x.length - 1;
  if (xq >= x[n]) return a[n];
  let k = 0;
  while (x[k + 1] < xq) k++;
  const f = (xq - x[k]) / (x[k + 1] - x[k] || 1);
  return a[k] + f * (a[k + 1] - a[k]);
};
/** The stations inside [x0, x1] plus both ends, for the named series. */
function segment(d, x0, x1, keys) {
  const idx = d.x.map((v, k) => k).filter((k) => d.x[k] > x0 + 1e-9 && d.x[k] < x1 - 1e-9);
  const xs = [x0, ...idx.map((k) => d.x[k]), x1];
  const out = { x: xs };
  for (const key of keys) out[key] = [at(d.x, d[key], x0), ...idx.map((k) => d[key][k]), at(d.x, d[key], x1)];
  return out;
}
const quart = (x, M) => {                                    // |M| at the quarter points of a segment, and its maximum
  const L = x[x.length - 1] - x[0];
  const q = (f) => Math.abs(at(x, M, x[0] + f * L));
  return { max: Math.max(...M.map(Math.abs)), a: q(0.25), b: q(0.5), c: q(0.75) };
};
const maxAbs = (a) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

// ---------------------------------------------------------------------------------------------------------------- the drawn member

/** The drawn member an analysed one is a piece of (itself when it was not split). */
export const partOf = (m) => m.from?.part || m.id;

/** What meets at each node: { parts: node → Set(drawn members), held: Set(nodes with a support, a floor or a slab), pieces: drawn member → its analysed ones in order }. */
export function jointsOf(model) {
  const parts = new Map(), pieces = new Map();
  model.members.forEach((m, k) => {
    const p = partOf(m);
    if (!pieces.has(p)) pieces.set(p, []);
    pieces.get(p).push(k);
    for (const nd of [m.i, m.j]) { if (!parts.has(nd)) parts.set(nd, new Set()); parts.get(nd).add(p); }
  });
  const held = new Set([...model.supports.filter((s) => s.fix.some(Boolean) || s.k?.some((v) => v > 0)).map((s) => s.node), ...[...(model.diaphragms || []), ...(model.plates || [])].flatMap((d) => d.nodes || [])]);
  return { parts, held, pieces, members: model.members };
}
/** Nothing but the member itself is at this node: a free end, or a point where only a load acts. */
const bare = (joints, node) => !joints.held.has(node) && joints.parts.get(node).size < 2;

/** The pieces of a drawn member round piece k with only bare nodes between them: { list, L, x0: where piece k starts in it, freeI, freeJ: its ends are bare too }. */
function runOf(joints, prep, k) {
  const M = joints.members, mine = joints.pieces.get(partOf(M[k])), len = (l) => l.reduce((s, q) => s + prep.mem[q].ax.L, 0);
  let a = mine.indexOf(k), b = a;
  const at = a;
  while (a > 0 && M[mine[a - 1]].j === M[mine[a]].i && bare(joints, M[mine[a]].i)) a--;
  while (b + 1 < mine.length && M[mine[b + 1]].i === M[mine[b]].j && bare(joints, M[mine[b]].j)) b++;
  const list = mine.slice(a, b + 1);
  return { list, L: len(list), x0: len(mine.slice(a, at)), freeI: bare(joints, M[mine[a]].i), freeJ: bare(joints, M[mine[b]].j) };
}

/** One moment and axial force diagram over several pieces, x from the start of the first. */
function joined(ds) {
  if (ds.length === 1) return ds[0];
  const out = { x: [], My: [], Mz: [], N: [] };
  let x0 = 0;
  for (const d of ds) { for (const key of ['My', 'Mz', 'N']) out[key].push(...d[key]); out.x.push(...d.x.map((v) => v + x0)); x0 += d.x[d.x.length - 1]; }
  return out;
}

/**
 * The deflection of one drawn member under one set; `list` = its analysed pieces in order (indices in the model). Of the straight lines between every
 * two of its nodes, the one with the largest deflection / length: a beam cut by secondary beams counts whole, a continuous beam span by span.
 * A free end is measured from the point the free part hangs from (the first one that takes off at least half of the shear; when nothing acts on the
 * free part, the nearest one if it moves less than half as much as the tip), over the free length. One shorter than a tenth of the member is not judged:
 * a beam that runs a little past its support is judged by its span.
 *   → { value (mm), L (mm, the length it is measured over), x (mm from the member's start) }
 */
export function partDeflection(sol, key, list, joints, { n = 24 } = {}) {
  const R = sol.results[key], prep = sol.prep, P = list.length, M = joints?.members;
  const ds = list.map((k) => diagram(prep, R, k, P === 1 ? n : Math.max(8, 2 * Math.ceil(n / P)))), s = [0];
  for (const k of list) s.push(s[s.length - 1] + prep.mem[k].ax.L);
  const last = (a) => a[a.length - 1], disp = (q) => (q < P ? [ds[q].dy[0], ds[q].dz[0]] : [last(ds[P - 1].dy), last(ds[P - 1].dz)]);
  let best = { value: 0, L: last(s), x: 0 };
  const take = (value, L, x) => { if (L > 0 && value / L > best.value / best.L) best = { value, L, x }; };
  let lo = 0, hi = P;
  for (const tip of [P, 0]) {
    if (!joints || !bare(joints, tip === P ? M[list[P - 1]].j : M[list[0]].i)) continue;
    let root = P - tip, quiet = null;            // quiet: the nearest joint with no shear beyond it
    for (let c = 1; c < P; c++) {
      const q = tip === P ? P - c : c, a = ds[q - 1], b = ds[q];
      if (bare(joints, M[list[q]].i)) continue;
      const V = [[last(a.Vy), last(a.Vz)], [b.Vy[0], b.Vz[0]]], [vin, vout] = tip === P ? V : [V[1], V[0]], v2 = vout[0] ** 2 + vout[1] ** 2;
      if (!(v2 > 1)) quiet ??= q;
      else if (vin[0] * vout[0] + vin[1] * vout[1] < 0.5 * v2) { root = q; break; }
    }
    const ut = disp(tip);
    if (quiet !== null && 2 * Math.hypot(...disp(quiet)) < Math.hypot(...ut)) root = quiet;
    const ur = disp(root), free = Math.abs(s[tip] - s[root]);
    if (free >= 0.1 * s[P]) take(Math.hypot(ut[0] - ur[0], ut[1] - ur[1]), free, s[tip]);
    if (tip === P) hi = quiet ?? root; else lo = quiet ?? root;
  }
  for (let a = lo; a < hi; a++) for (let b = a + 1; b <= hi; b++) {
    const ua = disp(a), ub = disp(b), L = s[b] - s[a];
    for (let c = a; c < b; c++) ds[c].x.forEach((x, q) => {
      const f = (s[c] + x - s[a]) / L;
      take(Math.hypot(ds[c].dy[q] - ua[0] - f * (ub[0] - ua[0]), ds[c].dz[q] - ua[1] - f * (ub[1] - ua[1])), L, s[c] + x);
    });
  }
  return best;
}

/** Drawn member → its largest utilisation. A piece that was not checked makes the member read as not checked (null), unless another piece fails. */
export function utilByPart(parts, members) {
  const out = new Map();
  for (const [id, list] of parts) {
    const us = list.map((q) => members[q.k]?.util ?? null), top = Math.max(-1, ...us.map((v) => v ?? -1));
    out.set(id, top > 1 || (top >= 0 && !us.includes(null)) ? top : null);
  }
  return out;
}

/** One row per drawn member that has a deflection (its pieces share one). */
export function deflRows(res) {
  const seen = new Set();
  return res.members.filter((m) => m.defl && !seen.has(m.defl.part) && seen.add(m.defl.part));
}

// ---------------------------------------------------------------------------------------------------------------- checks

/** Everything one member needs from its section, steel and bracing, before any load. */
function memberSetup(model, prep, k, design, joints) {
  const m = model.members[k];
  const sec = model.sections.find((s) => s.id === m.section);
  const own = ownValues(design, m.id);
  const ov = own || {};
  const base = { id: m.id, ref: m.from?.ref || '', section: sec?.name || m.section, ...(own ? { own: { ...own } } : {}) };
  const hollow = shapeOf(sec) ? null : HS.hollowShape(sec);
  const shape = shapeOf(sec) || hollow;
  if (!shape) return { ...base, skip: 'no-shape' };
  if (shape.welded) return { ...base, skip: 'welded' };
  const g = memberSteel(model, m, design), mat = model.materials.find((q) => q.id === m.material) || { E: 200000, G: 77000 };
  if (g.error) return { ...base, skip: g.error };
  // the capacity formulas use the code's own moduli: EN 1993-1-1 §3.2.6 E = 210 000, G = 81 000 MPa; AISC 360 uses the member's steel
  const E = design.code === 'en' ? 210000 : mat.E, G = design.code === 'en' ? 81000 : mat.G;
  const run = runOf(joints, prep, k), L = run.L;
  const lb = Math.min(L, ov.lb ?? design.lbRatio * L);
  const nseg = Math.max(1, Math.ceil(L / lb - 1e-9));
  const bounds = Array.from({ length: nseg + 1 }, (_, i) => Math.min(L, i * lb));
  const ky = ov.ky ?? design.ky, kz = ov.kz ?? design.kz;
  // the segment at a free end: its moment diagram gives no credit (AISC 360-16 §F1: Cb = 1.0 where the free end is unbraced)
  const cant = bounds.slice(1).map((_, s) => (s === 0 && run.freeI) || (s === nseg - 1 && run.freeJ));
  return { ...base, shape, hollow: !!hollow, sec, L, run, Lpiece: prep.mem[k].ax.L, lb, bounds, cant, ky, kz, deflLimit: ov.deflLimit ?? design.deflLimit, Emodel: mat.E, grade: g.grade, fy: g.fy, fu: g.fu, E, G, Lcy: ky * L, Lcz: kz * lb, Lt: lb };
}

/** The braced lengths the piece d lies in: { s, sg = the piece's own part of it (what is checked), all = the diagram of the whole length (what Cb, C1 and Cm go by), Lb }. */
function segmentsOf(S, d) {
  const x0 = S.run.x0, keys = ['My', 'Mz', 'N'], out = [];
  for (let s = 0; s + 1 < S.bounds.length; s++) {
    const a = S.bounds[s], b = S.bounds[s + 1], lo = Math.max(0, a - x0), hi = Math.min(S.Lpiece, b - x0);
    if (hi - lo > 1e-6) out.push({ s, sg: segment(d, lo, hi, keys), all: segment(S.dRun, a, b, keys), Lb: b - a });
  }
  return out;
}

function checkAISC(S, d, R, design) {
  const p = AISC.props(S.shape, S.sec);
  const sl = AISC.slender(p, S.fy, S.E);
  const skipComp = sl.compression && Math.min(...d.N) < -1;       // E7 not built: the compression checks are left out and the member is "partly checked"
  if (sl.bending && Math.max(maxAbs(d.My), maxAbs(d.Mz)) > 1000) return { skip: sl.bending.why, clause: 'AISC 360-16 §' + sl.bending.clause };
  const out = [];
  const add = (id, clause, demand, capacity, unit, x = null) => out.push({ id, clause, demand, capacity, ratio: capacity > 0 ? demand / capacity : Infinity, unit, x });
  const Nmax = Math.max(...d.N), Nmin = Math.min(...d.N);
  const t = AISC.tension(p, S.fy, S.fu);
  if (Nmax > 0) add('tension', 'AISC 360-16 §' + t.clause, Nmax, t.phiPn, 'N');
  const c = AISC.compression(p, S.fy, S.E, S.G, S.Lcy, S.Lcz, S.Lt);
  if (Nmin < 0 && !skipComp) add('compression', 'AISC 360-16 §E3' + (c.mode === 't' ? ', E4' : ''), -Nmin, c.phiPn, 'N');
  const minor = AISC.flexureMinor(p, S.fy, S.E);
  const Vmaj = AISC.shearMajor(p, S.fy, S.E), Vmin = AISC.shearMinor(p, S.fy, S.E);
  add('shear-z', 'AISC 360-16 §G2.1', maxAbs(d.Vz), Vmaj.phiVn, 'N');
  add('shear-y', 'AISC 360-16 §G4', maxAbs(d.Vy), Vmin.phiVn, 'N');
  add('bending-z', 'AISC 360-16 §F6', maxAbs(d.Mz), minor.phiMn, 'N·mm');
  const segs = [];
  for (const { s, sg, all, Lb } of segmentsOf(S, d)) {
    const Cb = S.cant[s] ? 1 : AISC.cb(quart(all.x, all.My));
    const fl = AISC.flexureMajor(p, S.fy, S.E, Lb, Cb);
    const My = maxAbs(sg.My);
    add('bending-y', 'AISC 360-16 §F2' + (fl.flb ? ', F3' : ''), My, fl.phiMn, 'N·mm', sg.x[0]);
    let worst = { ratio: -1 };
    sg.x.forEach((x, k) => {
      const N = sg.N[k], Pc = N < 0 ? c.phiPn : t.phiPn;
      if (N < 0 && skipComp) return;
      const h = AISC.interaction(Math.abs(N), Pc, Math.abs(sg.My[k]), fl.phiMn, Math.abs(sg.Mz[k]), minor.phiMn);
      if (h.ratio > worst.ratio) worst = { ...h, x };
    });
    if (worst.ratio >= 0) add('interaction', 'AISC 360-16 §' + worst.eq, worst.ratio, 1, '', worst.x);
    segs.push({ Cb, Lb, Lp: fl.Lp, Lr: fl.Lr, zone: fl.zone, phiMn: fl.phiMn });
  }
  return { checks: out, partial: skipComp ? [sl.compression.why] : [], info: { Zx: p.Zx, Zy: p.Zy, phiPnc: c.phiPn, mode: c.mode, KLry: c.KLry, KLrz: c.KLrz, segs, Fy: S.fy } };
}

function checkEN(S, d, R, design, hasPoint) {
  const na = design.na.steel;
  const p = EN.props(S.shape, S.sec);
  const cl = EN.classify(p, S.fy);
  const hasN = Math.min(...d.N) < -1, hasM = Math.max(maxAbs(d.My), maxAbs(d.Mz)) > 1000;
  if (hasM && cl.bending === 4) return { skip: 'class-4', clause: 'EN 1993-1-1 Table 5.2' };
  const skipComp = hasN && cl.compression === 4;                  // no effective-section method: compression left out, "partly checked"
  const cls = Math.max(hasM ? cl.bending : 1, hasN && !skipComp ? cl.compression : 1);
  const out = [];
  const add = (id, clause, demand, capacity, unit, x = null) => out.push({ id, clause, demand, capacity, ratio: capacity > 0 ? demand / capacity : Infinity, unit, x });
  const Nmax = Math.max(...d.N), Nmin = Math.min(...d.N);
  const E = S.E, G = S.G;
  const t = EN.tension(p, S.fy, S.fu, na);
  if (Nmax > 0) add('tension', 'EN 1993-1-1 §' + t.clause, Nmax, t.NtRd, 'N');
  const cs = EN.compressionCS(p, S.fy, na);
  const bk = EN.buckling(p, S.fy, E, G, S.Lcy, S.Lcz, S.Lt, na);
  if (Nmin < 0 && !skipComp) {
    add('compression-section', 'EN 1993-1-1 §6.2.4', -Nmin, cs.NcRd, 'N');
    add('compression', 'EN 1993-1-1 §6.3.1' + (bk.mode === 't' ? '.4' : '.1'), -Nmin, bk.NbRd, 'N');
  }
  const sz = EN.shearMajor(p, S.fy, na), sy = EN.shearMinor(p, S.fy, na);
  const Vz = maxAbs(d.Vz);
  add('shear-z', sz.buckling ? 'EN 1993-1-5 §5.2' : 'EN 1993-1-1 §6.2.6', Vz, sz.VRd, 'N');
  const partial = skipComp ? ['class-4'] : [];
  if (sz.buckling && Vz > 0.5 * sz.VbRd) partial.push('shear-buckling-interaction');      // EN 1993-1-5 §7.1 not built
  add('shear-y', 'EN 1993-1-1 §6.2.6', maxAbs(d.Vy), sy.VplRd, 'N');
  const bz = EN.bendingMinor(p, S.fy, na, cl.bending);
  add('bending-z', 'EN 1993-1-1 §6.2.5', maxAbs(d.Mz), bz.McRd, 'N·mm');
  const bv = EN.bendingWithShear(p, S.fy, na, cl.bending, Vz, sz.VplRd);
  const Wy = cls <= 2 ? p.Wply : p.Wely, Wz = cls <= 2 ? p.Wplz : p.Welz;
  const R2 = { NRk: p.A * S.fy, MyRk: Wy * S.fy, MzRk: Wz * S.fy };
  const segs = [];
  for (const { s, sg, all, Lb } of segmentsOf(S, d)) {
    const C1 = S.cant[s] ? 1 : AISCCb(all);
    const rolled = na.ltbMethod === 'rolled';
    const lt = rolled ? EN.ltbRolled(p, S.fy, E, G, Lb, C1, cl.bending, na, S.cant[s] ? 1 : EN.kc(all.x, all.My, hasPoint)) : EN.ltb(p, S.fy, E, G, Lb, C1, cl.bending, na);
    const My = maxAbs(sg.My);
    add('bending-section', 'EN 1993-1-1 §6.2.5' + (bv.rho ? ', 6.2.8' : ''), My, bv.McRd, 'N·mm', sg.x[0]);
    add('bending-y', 'EN 1993-1-1 §6.3.2.' + (rolled ? '3' : '2'), My, lt.MbRd, 'N·mm', sg.x[0]);
    const cmY = EN.cm(all.x, all.My, hasPoint), cmZ = EN.cm(all.x, all.Mz, hasPoint);
    let wCS = { ratio: -1 }, wI = { r: -1 };
    sg.x.forEach((x, k) => {
      const N = sg.N[k], My_ = Math.abs(sg.My[k]), Mz_ = Math.abs(sg.Mz[k]);
      if (N < 0 && skipComp) return;
      const ma = EN.momentAxial(p, S.fy, na, cls, N, My_, Mz_);
      if (ma.ratio > wCS.ratio) wCS = { ...ma, x };
      if (N < 0) {
        const it = EN.interaction({ NEd: -N, My: My_, Mz: Mz_ }, R2, bk, lt, { y: cmY, z: cmZ, LT: cmY }, cls, na, !design.torsionFree);
        const r = Math.max(it.r1, it.r2);
        if (r > wI.r) wI = { r, x, which: it.r1 >= it.r2 ? '6.61' : '6.62' };
      }
    });
    if (wCS.ratio >= 0) add('moment-axial', 'EN 1993-1-1 §6.2.9' + (cls === 3 ? '.2' : '.1'), wCS.ratio, 1, '', wCS.x);
    if (wI.r >= 0) add('interaction', 'EN 1993-1-1 §6.3.3 (' + wI.which + ')', wI.r, 1, '', wI.x);
    segs.push({ Lb, C1, chiLT: lt.chiLT, Mcr: lt.Mcr, cmY, cmZ });
  }
  return { checks: out, partial, info: { class: cls, classes: cl, Wpl: p.Wply, chi: bk.chi, mode: bk.mode, curves: bk.curves, segs, fy: S.fy, NbRd: bk.NbRd } };
}

/** Hollow sections (RHS, CHS), AISC 360-16: tension, flexural compression, flexure of compact walls, shear, H1. Same result shape as checkAISC. */
function checkAISCHollow(S, d) {
  const p = HS.props(S.shape, S.sec);
  const sl = HS.AISC.slender(p, S.fy, S.E);
  const skipComp = sl.compression && Math.min(...d.N) < -1;
  if (sl.bending && Math.max(maxAbs(d.My), maxAbs(d.Mz)) > 1000) return { skip: sl.bending.why, clause: 'AISC 360-16 §' + sl.bending.clause };
  const out = [];
  const add = (id, clause, demand, capacity, unit, x = null) => out.push({ id, clause, demand, capacity, ratio: capacity > 0 ? demand / capacity : Infinity, unit, x });
  const Nmax = Math.max(...d.N), Nmin = Math.min(...d.N);
  const t = HS.AISC.tension(p, S.fy), c = HS.AISC.compression(p, S.fy, S.E, S.Lcy, S.Lcz);
  if (Nmax > 0) add('tension', 'AISC 360-16 §' + t.clause, Nmax, t.phiPn, 'N');
  if (Nmin < 0 && !skipComp) add('compression', 'AISC 360-16 §E3', -Nmin, c.phiPn, 'N');
  const V = HS.AISC.shear(p, S.fy, S.E);
  add('shear-z', 'AISC 360-16 §' + V.z.clause, maxAbs(d.Vz), V.z.phiVn, 'N');
  add('shear-y', 'AISC 360-16 §' + V.y.clause, maxAbs(d.Vy), V.y.phiVn, 'N');
  const fl = HS.AISC.flexure(p, S.fy, S.E, S.lb), partial = skipComp ? [sl.compression.why] : [];
  if (fl.ltb && maxAbs(d.My) > 1000) partial.push(fl.ltb.why);
  add('bending-z', 'AISC 360-16 §' + (p.kind === 'CHS' ? 'F8' : 'F7'), maxAbs(d.Mz), fl.minor.phiMn, 'N·mm');
  const segs = [];
  for (const { sg, all, Lb } of segmentsOf(S, d)) {
    add('bending-y', 'AISC 360-16 §' + (p.kind === 'CHS' ? 'F8' : 'F7'), maxAbs(sg.My), fl.major.phiMn, 'N·mm', sg.x[0]);
    let worst = { ratio: -1 };
    sg.x.forEach((x, k) => {
      const N = sg.N[k], Pc = N < 0 ? c.phiPn : t.phiPn;
      if (N < 0 && skipComp) return;
      const h = AISC.interaction(Math.abs(N), Pc, Math.abs(sg.My[k]), fl.major.phiMn, Math.abs(sg.Mz[k]), fl.minor.phiMn);
      if (h.ratio > worst.ratio) worst = { ...h, x };
    });
    if (worst.ratio >= 0) add('interaction', 'AISC 360-16 §' + worst.eq, worst.ratio, 1, '', worst.x);
    segs.push({ Lb, phiMn: fl.major.phiMn });
  }
  return { checks: out, partial, info: { Zx: p.Zx, Zy: p.Zy, phiPnc: c.phiPn, KLry: c.KLry, KLrz: c.KLrz, segs, Fy: S.fy } };
}

/** Hollow sections (RHS, CHS), EN 1993-1-1. Same result shape as checkEN. */
function checkENHollow(S, d, R, design, hasPoint) {
  const na = design.na.steel, p = HS.props(S.shape, S.sec), cl = HS.EN.classify(p, S.fy);
  const hasN = Math.min(...d.N) < -1, hasM = Math.max(maxAbs(d.My), maxAbs(d.Mz)) > 1000;
  if (hasM && cl.bending === 4) return { skip: 'class-4', clause: 'EN 1993-1-1 Table 5.2' };
  const skipComp = hasN && cl.compression === 4;
  const cls = Math.max(hasM ? cl.bending : 1, hasN && !skipComp ? cl.compression : 1);
  const out = [];
  const add = (id, clause, demand, capacity, unit, x = null) => out.push({ id, clause, demand, capacity, ratio: capacity > 0 ? demand / capacity : Infinity, unit, x });
  const Nmax = Math.max(...d.N), Nmin = Math.min(...d.N);
  const rs = HS.EN.resist(p, S.fy, na, cls), bk = HS.EN.buckling(p, S.fy, S.E, S.Lcy, S.Lcz, na, !!S.shape.hot);
  if (Nmax > 0) add('tension', 'EN 1993-1-1 §6.2.3(2)a', Nmax, rs.Npl, 'N');
  if (Nmin < 0 && !skipComp) {
    add('compression-section', 'EN 1993-1-1 §6.2.4', -Nmin, rs.Npl, 'N');
    add('compression', 'EN 1993-1-1 §6.3.1.1', -Nmin, bk.NbRd, 'N');
  }
  add('shear-z', 'EN 1993-1-1 §6.2.6', maxAbs(d.Vz), rs.VzRd, 'N');
  add('shear-y', 'EN 1993-1-1 §6.2.6', maxAbs(d.Vy), rs.VyRd, 'N');
  const partial = skipComp ? ['class-4'] : [];
  if (maxAbs(d.Vz) > 0.5 * rs.VzRd || maxAbs(d.Vy) > 0.5 * rs.VyRd) partial.push('high-shear-hss');      // 6.2.8 for hollow sections is not built
  add('bending-z', 'EN 1993-1-1 §6.2.5', maxAbs(d.Mz), rs.MzRd, 'N·mm');
  const lt = { chiLT: 1 }, R2 = { NRk: p.A * S.fy, MyRk: (cls <= 2 ? p.Zx : p.Sx) * S.fy, MzRk: (cls <= 2 ? p.Zy : p.Sy) * S.fy };
  const bkI = { chiY: bk.chiY, chiZ: bk.chiZ, lamY: bk.lamY, lamZ: bk.lamZ };
  const segs = [];
  for (const { sg, all, Lb } of segmentsOf(S, d)) {
    add('bending-section', 'EN 1993-1-1 §6.2.5', maxAbs(sg.My), rs.MyRd, 'N·mm', sg.x[0]);
    const cmY = EN.cm(all.x, all.My, hasPoint), cmZ = EN.cm(all.x, all.Mz, hasPoint);
    let wCS = { ratio: -1 }, wI = { r: -1 };
    sg.x.forEach((x, k) => {
      const N = sg.N[k], My_ = Math.abs(sg.My[k]), Mz_ = Math.abs(sg.Mz[k]);
      if (N < 0 && skipComp) return;
      const ma = HS.EN.momentAxial(p, S.fy, na, cls, N, My_, Mz_);
      if (ma.ratio > wCS.ratio) wCS = { ...ma, x };
      if (N < 0) {
        const it = EN.interaction({ NEd: -N, My: My_, Mz: Mz_ }, R2, bkI, lt, { y: cmY, z: cmZ, LT: cmY }, cls, na, true);   // Table B.1: not susceptible to torsional deformation
        const r = Math.max(it.r1, it.r2);
        if (r > wI.r) wI = { r, x, which: it.r1 >= it.r2 ? '6.61' : '6.62' };
      }
    });
    if (wCS.ratio >= 0) add('moment-axial', 'EN 1993-1-1 §6.2.9' + (cls === 3 ? '.2' : '.1'), wCS.ratio, 1, '', wCS.x);
    if (wI.r >= 0) add('interaction', 'EN 1993-1-1 §6.3.3 (' + wI.which + ')', wI.r, 1, '', wI.x);
    segs.push({ Lb, cmY, cmZ });
  }
  return { checks: out, partial, info: { class: cls, classes: cl, Wpl: p.Zx, chi: Math.min(bk.chiY, bk.chiZ), curves: { y: bk.curve, z: bk.curve }, segs, fy: S.fy, NbRd: bk.NbRd } };
}
const AISCCb = (sg) => AISC.cb(quart(sg.x, sg.My));      // C1 of the moment diagram: the same quartile expression (see frame-design-en.js header)

// ---------------------------------------------------------------------------------------------------------------- frame

export function checkFrame(model, sol, design, { n = 48 } = {}) {
  const D = cleanDesign(design);
  if (D.code === 'none') return { ok: false, error: 'no-code' };
  if (!sol?.ok) return { ok: false, error: 'no-solution' };
  const prep = sol.prep;
  const strength = model.combos.filter((c) => c.limit === 'strength' && sol.results['combo:' + c.id]);
  if (!strength.length) return { ok: false, error: 'no-combos' };
  const service = model.combos.filter((c) => c.limit === 'service' && sol.results['combo:' + c.id]);
  let modulus = null;
  const joints = jointsOf(model), members = [];
  const deflOf = new Map([...joints.pieces].map(([part, list]) => {      // serviceability: the drawn member's deflection against the project's L/n limit
    const limit = list.map((k) => ownValues(D, model.members[k].id)?.deflLimit).find((v) => v !== undefined) ?? D.deflLimit;   // MW.1289: a member's own limit
    const defl = { part, set: '', ratio: 0, value: 0, limit, L: list.reduce((a, k) => a + prep.mem[k].ax.L, 0) };
    for (const cb of service) {
      const d = partDeflection(sol, 'combo:' + cb.id, list, joints), ratio = d.value / (d.L / limit);
      if (ratio > defl.ratio) Object.assign(defl, { set: cb.id, ratio, value: d.value, L: d.L, name: cb.name });
    }
    return [part, defl];
  }));
  model.members.forEach((m, k) => {
    const S = memberSetup(model, prep, k, D, joints);
    const row = { id: S.id, ref: S.ref, section: S.section, ...(S.own ? { own: S.own } : {}), status: 'ok', util: 0, set: '', check: null, sets: [], info: null };
    if (S.skip) { members.push({ ...row, status: 'not-checked', why: S.skip, util: null }); return; }
    if (Math.abs(S.Emodel - S.E) / S.E > 0.005) modulus ||= { model: S.Emodel, design: S.E };
    let skipped = null, maxT = 0;
    const partial = new Set();
    for (const cb of strength) {
      const R = sol.results['combo:' + cb.id];
      const d = diagram(prep, R, k, n);
      maxT = Math.max(maxT, maxAbs(d.T));
      S.dRun = S.run.list.length === 1 ? d : joined(S.run.list.map((q) => (q === k ? d : diagram(prep, R, q, n))));
      const hasPoint = S.run.list.length === 1 && (R.loads[k] || []).some((l) => l.kind === 'point');      // pieces joined: the line load's factors, the larger ones
      const r = S.hollow ? (D.code === 'en' ? checkENHollow(S, d, R, D, hasPoint) : checkAISCHollow(S, d)) : D.code === 'en' ? checkEN(S, d, R, D, hasPoint) : checkAISC(S, d, R, D);
      if (r.skip) { skipped = r; break; }
      for (const w of r.partial) partial.add(w);
      const worst = r.checks.reduce((a, b) => (b.ratio > a.ratio ? b : a), { ratio: -1 });
      row.sets.push({ set: cb.id, name: cb.name, clause: cb.clause, util: worst.ratio, checks: r.checks });
      if (!row.info) row.info = r.info;
      if (!row.check || worst.ratio > row.util) { row.util = worst.ratio; row.set = cb.id; row.check = { id: worst.id, clause: worst.clause, ratio: worst.ratio, x: worst.x }; row.info = r.info; }
    }
    if (skipped) { members.push({ ...row, status: 'not-checked', why: skipped.skip, clause: skipped.clause, util: null, sets: [], check: null }); return; }
    row.defl = service.length ? deflOf.get(partOf(m)) : null;
    row.torsion = maxT;
    row.fy = S.fy; row.grade = S.grade; row.L = S.L; row.lb = S.lb;
    row.partial = [...partial];
    row.status = row.util > 1 ? 'fail' : partial.size ? 'partial' : 'ok';
    members.push(row);
  });
  const checked = members.filter((m) => m.util !== null);
  const clauses = new Set();
  for (const m of checked) for (const s of m.sets) for (const c of s.checks) clauses.add(c.clause);
  for (const m of checked) for (const s of m.sets) if (s.clause) clauses.add(s.clause);
  return {
    ok: true, code: D.code, edition: D.code === 'en' ? EN.EDITION + ' + EN 1990' : AISC.EDITION + ' + ASCE 7-16', design: D,
    members, max: checked.reduce((a, m) => Math.max(a, m.util), 0), counts: { checked: checked.length, failed: checked.filter((m) => m.status === 'fail').length, partial: checked.filter((m) => m.status === 'partial').length, notChecked: members.length - checked.length },
    clauses: [...clauses].sort(), combos: strength.length, modulus, secondOrder: !!sol.secondOrder,
  };
}

// ---------------------------------------------------------------------------------------------------------------- display

/** Colour of a utilisation for the view: blue (little used) → green → ochre (near 1) → red (over). */
export function utilRamp(u) {
  const stops = [[0, [0.25, 0.45, 0.85]], [0.5, [0.2, 0.7, 0.4]], [0.85, [0.85, 0.7, 0.15]], [1.0, [0.9, 0.35, 0.1]], [1.0001, [0.8, 0.05, 0.1]]];
  if (!Number.isFinite(u)) return [0.55, 0.55, 0.55];
  if (u >= 1.0001) return stops[4][1];
  for (let k = 1; k < stops.length; k++) {
    if (u <= stops[k][0]) {
      const [a, ca] = stops[k - 1], [b, cb] = stops[k], f = (u - a) / (b - a || 1);
      return ca.map((v, i) => v + f * (cb[i] - v));
    }
  }
  return stops[4][1];
}
const pc = (v) => (v === null || !Number.isFinite(v) ? '' : (Math.round(v * 1000) / 10).toFixed(1) + ' %');

/** Report tables of a check result (words from the app's t(), keys frame.des.*). */
export function designTables(res, t) {
  const T = [];
  const D = res.design;
  /* i18n-ignore-start: column heads that are symbols / units */
  T.push({ title: t('frame.des.title'), head: [t('frame.rep.item'), t('frame.rep.value')], numeric: [], rows: [
    [t('frame.des.not-reviewed'), ''],
    [t('frame.des.code'), res.edition],
    [t('frame.des.grade'), ([...new Set(res.members.map((m) => m.grade).filter(Boolean))].join(', ') || D.grade) + (D.code === 'en' ? ' (EN 10025-2)' : '')],
    [t('frame.des.first-order'), t(res.secondOrder ? 'frame.des.second-order-text' : 'frame.des.first-order-text')],
    [t('frame.des.lengths'), t('frame.des.lengths-text', { ky: D.ky, kz: D.kz, lb: D.lbRatio })],
    ...ownRows(res, t),
    ...(res.modulus ? [[t('frame.des.modulus'), t('frame.des.modulus-text', res.modulus)]] : []),
    [t('frame.des.not-built'), t('frame.des.not-built-text')],
    ...(D.code === 'en' ? [[t('frame.des.na'), 'γM0 ' + D.na.steel.gammaM0 + ', γM1 ' + D.na.steel.gammaM1 + ', γM2 ' + D.na.steel.gammaM2 + ', η ' + D.na.steel.eta + (D.na.steel.ltbMethod === 'rolled' ? ', ' + t('frame.des.ltb-rolled') + ' (λ̄LT,0 ' + D.na.steel.lamLT0 + ', β ' + D.na.steel.beta + ')' : '') + ' · γG ' + D.na.combos.gammaG + ', γQ ' + D.na.combos.gammaQ]] : []),
    [t('frame.des.counts'), t('frame.des.counts-text', { n: res.counts.checked, partial: res.counts.partial, bad: res.counts.failed, skip: res.counts.notChecked, combos: res.combos })],
  ] });
  T.push({ title: t('frame.des.summary'), head: [t('frame.rep.member'), t('frame.rep.part'), t('frame.rep.section'), t('frame.des.util'), t('frame.des.state'), t('frame.des.governs'), t('frame.des.set')], numeric: [3],
    rows: res.members.map((m) => [m.id, m.ref, m.section, pc(m.util), t('frame.des.st.' + m.status), m.status === 'not-checked' ? t('frame.des.why.' + m.why) : t('frame.des.check.' + m.check.id) + ' · ' + m.check.clause + (m.partial?.length ? ' · ' + t('frame.des.partial', { why: t('frame.des.why.' + m.partial[0]) }) : ''), m.set ? (res.members.length ? (m.sets.find((s) => s.set === m.set)?.name || '') : '') : '']) });
  /* i18n-ignore-end */
  T.push({ title: t('frame.des.clauses'), head: [t('frame.des.clause')], numeric: [], rows: res.clauses.map((c) => [c]) });
  const withDefl = deflRows(res);
  if (withDefl.length) T.push({ title: t('frame.des.service'), head: [t('frame.rep.member'), t('frame.des.defl'), t('frame.des.limit'), t('frame.des.util'), t('frame.des.set')], numeric: [1, 2, 3],
    rows: withDefl.map((m) => [m.defl.part, (Math.round(m.defl.value * 100) / 100).toFixed(2) + ' mm', 'L/' + m.defl.limit + ' = ' + (Math.round(m.defl.L / m.defl.limit * 100) / 100).toFixed(2) + ' mm', pc(m.defl.ratio), m.defl.name || '']) });
  for (const m of res.members) {
    if (m.status === 'not-checked' || !m.sets.length) continue;
    const gov = m.sets.find((s) => s.set === m.set);
    if (!gov) continue;
    /* i18n-ignore-start: unit labels */
    T.push({ title: t('frame.des.member-title', { id: m.id, set: gov.name }), head: [t('frame.des.check-name'), t('frame.des.clause'), t('frame.des.demand'), t('frame.des.capacity'), t('frame.des.util')], numeric: [2, 3, 4],
      rows: gov.checks.map((c) => [t('frame.des.check.' + c.id), c.clause, fmtF(c.demand, c.unit), c.capacity === 1 && !c.unit ? '1.00' : fmtF(c.capacity, c.unit), pc(c.ratio)]) });
    /* i18n-ignore-end */
  }
  return T;
}
/** The report names every member checked with its own values (MW.1289), one row each, after the model's lengths. */
function ownRows(res, t) {
  const seen = new Map();
  for (const m of res.members) if (m.own) seen.set(m.ref || m.id, m.own);
  return [...seen].map(([name, o]) => [t('frame.des.own') + ' · ' + name, [
    o.grade, o.ky !== undefined ? t('frame.des.own-ky', { v: o.ky }) : null, o.kz !== undefined ? t('frame.des.own-kz', { v: o.kz }) : null,
    o.lb !== undefined ? t('frame.des.own-lb', { v: Math.round(o.lb) }) : null, o.deflLimit !== undefined ? t('frame.des.own-defl', { v: o.deflLimit }) : null,
  ].filter(Boolean).join(', ')]);
}
function fmtF(v, unit) {
  if (!Number.isFinite(v)) return '';
  if (unit === 'N') return (Math.round(v / 10) / 100).toFixed(2) + ' kN';
  if (unit === 'N·mm') return (Math.round(v / 1e4) / 100).toFixed(2) + ' kN·m';
  return (Math.round(v * 1000) / 1000).toFixed(3);
}
