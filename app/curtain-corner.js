/* SPDX-License-Identifier: Apache-2.0 */
/**
 * curtain-corner.js — one corner post where two curtain systems meet (MW.1634). Pure, no DOM, no IFC: model millimetres.
 * model-curtain.js syncCurtainCorners() feeds it the systems and writes what comes out.
 *
 *   cornerPlan(systems) → Map(id → { e: [setback at the start | null, setback at the end | null], p: [post, …] })
 *     systems: [{ id, storey, eligible (upright, straight, rectangle, uncut), ticked (Corner post), depth (mm),
 *                 ends: [[x, y], [x, y]] (plan, model mm, start and end), base (z), height }]
 *     Two systems get a post when both are eligible and ticked, on the same level and base, an end of each within 10 mm of the
 *     other, turned 15 to 165 degrees to each other, and no third system has an end there. The post belongs to the system with
 *     the lower id: { q: [[x, y] × 4], z, h }. A setback is measured from that end of the system, along it, to the post face.
 *
 *   The post's plan: with C the corner, d1 and d2 the directions away from it and D1, D2 the depths, each system ends square at
 *   s = (Dother / 2 + Down / 2 · cos θ) / sin θ from C, where its inner face meets the other's; the section is I (the inner faces'
 *   meeting), the end of system 1 on its outer side, O (the outer faces' meeting, I mirrored through C) and the end of system 2.
 *   cleanCorner(value) → the same shape from a file's text, or null.
 *
 * MW.1675: a corner can be set (CornerSet on a system, per end; the owner's wins, else the other's): { kind 'mullion' | 'none',
 * section 'block' | 'angle' | 'round', width, depth (mm; 0 = from the systems' depths), material ('' = as the border), joint (mm) }.
 * Block: the section above with width in place of the other system's depth and depth in place of the owner's (at 90 degrees: a
 * rectangle width x depth, width along the owner). Angle: an L, each leg as deep as its system and `width` long from the corner.
 * Round: a post of diameter `width` at the corner; both systems end at its tangent. None: no post; a system's end is a mitre
 * { c, k, upto? } in place of a setback: at z (mm off its plane, along its normal) it ends c + k·z from its end point, on the
 * bisector plane (less half the joint); upto = the lower neighbor's height, above which this taller system ends square.
 * systems[i] may carry n (the plan of its normal), set: [start, end] and the result carries c: [start, end] (not stored):
 * { owner, ownerEnd, other, otherEnd, angle, set, bad } for each corner it takes part in.
 */
export const CORNER_REACH = 10, CORNER_MIN = 15, CORNER_MAX = 165;
const r3 = (v) => Math.round(v * 1000) / 1000;
const r6 = (v) => Math.round(v * 1e6) / 1e6;
export const CORNER_SIZE_MAX = 2000, CORNER_JOINT_MAX = 30, CORNER_SECTIONS = ['block', 'angle', 'round'];
export const CORNER_DEFAULT = Object.freeze({ kind: 'mullion', section: 'block', width: 0, depth: 0, material: '', joint: 0 });
/** One corner's settings from anything, bounded. */
export function cleanSetting(v) {
  const size = (x, max) => { const n = Number(x); return Number.isFinite(n) && n > 0 ? Math.min(max, r3(n)) : 0; };
  return { kind: v?.kind === 'none' ? 'none' : 'mullion', section: CORNER_SECTIONS.includes(v?.section) ? v.section : 'block', width: size(v?.width, CORNER_SIZE_MAX), depth: size(v?.depth, CORNER_SIZE_MAX),
    material: typeof v?.material === 'string' ? v.material.trim().slice(0, 100) : '', joint: size(v?.joint, CORNER_JOINT_MAX) };
}
export const isDefaultSetting = (s) => Object.entries(CORNER_DEFAULT).every(([k, v]) => s[k] === v);
/** A system's CornerSet text → [start | null, end | null]. */
export function cleanSet(value) {
  let v = value;
  if (typeof v === 'string') { if (v.length > 2000) return [null, null]; try { v = JSON.parse(v); } catch (e) { return [null, null]; } }
  return [0, 1].map((i) => { const x = v && typeof v === 'object' ? v[i] : null; if (!x || typeof x !== 'object') return null; const c = cleanSetting(x); return isDefaultSetting(c) ? null : c; });
}
export const setText = (set) => JSON.stringify(Object.fromEntries([0, 1].filter((i) => set?.[i]).map((i) => [i, set[i]])));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The corner of two plan lines through a and b along u and v (not parallel). */
const meet = (a, u, b, v) => { const c = u[0] * v[1] - u[1] * v[0], k = ((b[0] - a[0]) * v[1] - (b[1] - a[1]) * v[0]) / c; return [a[0] + u[0] * k, a[1] + u[1] * k]; };

export function cornerPlan(systems) {
  const out = new Map();
  const ends = [];
  for (const s of systems) if (s.upright) s.ends.forEach((p, i) => ends.push({ s, i, p }));
  const done = new Set();
  for (const one of ends) {
    if (done.has(one.s.id + ':' + one.i)) continue;
    const here = ends.filter((x) => x.s.storey === one.s.storey && Math.abs(x.s.base - one.s.base) <= 1 && dist(x.p, one.p) <= CORNER_REACH);
    for (const x of here) done.add(x.s.id + ':' + x.i);
    if (here.length !== 2 || here[0].s === here[1].s) continue;
    const [A, B] = here.sort((x, y) => x.s.id - y.s.id);
    if (![A, B].every((x) => x.s.eligible && x.s.ticked)) continue;
    const far = (x) => x.s.ends[1 - x.i];
    const len = (x) => dist(x.p, far(x));
    const dir = (x) => { const L = len(x) || 1; return [(far(x)[0] - x.p[0]) / L, (far(x)[1] - x.p[1]) / L]; };
    const d1 = dir(A), d2 = dir(B);
    const cos = Math.max(-1, Math.min(1, d1[0] * d2[0] + d1[1] * d2[1])), angle = Math.acos(cos) * 180 / Math.PI;
    if (angle < CORNER_MIN - 1e-6 || angle > CORNER_MAX + 1e-6) continue;
    const C = meet(A.p, d1, B.p, d2), sin = Math.sin(angle * Math.PI / 180);
    const D1 = A.s.depth, D2 = B.s.depth;
    const set = cleanSetting(A.s.set?.[A.i] || B.s.set?.[B.i]);
    // the inward normals: square to the system, toward the other one
    const inward = (d, other) => { const n = [-d[1], d[0]]; return n[0] * other[0] + n[1] * other[1] >= 0 ? n : [-n[0], -n[1]]; };
    const m1 = inward(d1, d2), m2 = inward(d2, d1);
    // how far the corner lies from a system's own end point, along it (the end point may stand up to 10 mm off)
    const off = (x, d) => (C[0] - x.p[0]) * d[0] + (C[1] - x.p[1]) * d[1];
    const of = (s) => { if (!out.has(s.id)) out.set(s.id, { e: [null, null], p: [], c: [null, null] }); return out.get(s.id); };
    const note = (bad) => { const meta = { owner: A.s.id, ownerEnd: A.i, other: B.s.id, otherEnd: B.i, angle, set, bad }; of(A.s).c[A.i] = meta; of(B.s).c[B.i] = meta; };
    if (set.kind === 'none') {
      const half = angle * Math.PI / 360, cot = Math.cos(half) / Math.sin(half), gap = set.joint / 2 / Math.sin(half);
      const cut = (x, d, m, other) => {
        const side = !x.s.n || x.s.n[0] * m[0] + x.s.n[1] * m[1] >= 0 ? 1 : -1;
        const e = { c: r3(off(x, d) + gap), k: r6(side * cot) };
        if (x.s.height > other.s.height + 1) e.upto = r3(other.s.height);
        return e;
      };
      const e1 = cut(A, d1, m1, B), e2 = cut(B, d2, m2, A);
      const fits = (x, e) => e.c + Math.abs(e.k) * x.s.depth / 2 < len(x) / 2;
      note(!fits(A, e1) || !fits(B, e2));
      if (!fits(A, e1) || !fits(B, e2)) continue;
      of(A.s).e[A.i] = e1; of(B.s).e[B.i] = e2;
      continue;
    }
    const at = (d, s, m, w) => [C[0] + d[0] * s + m[0] * w, C[1] + d[1] * s + m[1] * w];
    const section = (cfg) => {
      const Dp = cfg.section === 'block' && cfg.depth ? cfg.depth : D1, Dq = cfg.section === 'block' && cfg.width ? cfg.width : D2;
      const s1 = Math.max(0, (Dq / 2 + Dp / 2 * cos) / sin), s2 = Math.max(0, (Dp / 2 + Dq / 2 * cos) / sin);
      const I = meet([C[0] + m1[0] * Dp / 2, C[1] + m1[1] * Dp / 2], d1, [C[0] + m2[0] * Dq / 2, C[1] + m2[1] * Dq / 2], d2);
      const O = [2 * C[0] - I[0], 2 * C[1] - I[1]];
      if (cfg.section === 'round') {
        const r = (cfg.width || Math.max(D1, D2)) / 2;
        return { s1: r, s2: r, q: Array.from({ length: 32 }, (_, i) => [C[0] + r * Math.cos(i * Math.PI / 16), C[1] + r * Math.sin(i * Math.PI / 16)]) };
      }
      if (cfg.section === 'angle') {
        const L = cfg.width || Math.ceil(Math.max(D1, D2, s1 + 25, s2 + 25));
        if (!(L > Math.max(s1, s2) + 0.5)) return null;
        return { s1: L, s2: L, q: [I, at(d1, L, m1, D1 / 2), at(d1, L, m1, -D1 / 2), O, at(d2, L, m2, -D2 / 2), at(d2, L, m2, D2 / 2)] };
      }
      return { s1, s2, q: [I, at(d1, s1, m1, -Dp / 2), O, at(d2, s2, m2, -Dq / 2)] };
    };
    const ok = (sec) => sec && Math.max(0, sec.s1 + off(A, d1)) < len(A) / 2 && Math.max(0, sec.s2 + off(B, d2)) < len(B) / 2;
    let sec = section(set), bad = !ok(sec);
    if (bad) sec = section(CORNER_DEFAULT);
    if (!ok(sec)) continue;
    note(bad);
    let q = sec.q;
    const area = q.reduce((t, p, i) => { const n = q[(i + 1) % q.length]; return t + p[0] * n[1] - n[0] * p[1]; }, 0);
    if (area < 0) q = q.slice().reverse();
    of(A.s).e[A.i] = r3(Math.max(0, sec.s1 + off(A, d1))); of(B.s).e[B.i] = r3(Math.max(0, sec.s2 + off(B, d2)));
    of(A.s).p.push({ q: q.map((p) => [r3(p[0]), r3(p[1])]), z: r3(A.s.base), h: r3(Math.max(A.s.height, B.s.height)), ...(set.material ? { m: set.material } : {}) });
  }
  return out;
}

export function cleanCorner(value) {
  if (typeof value !== 'string' || value.length > 8000) return null;
  let v;
  try { v = JSON.parse(value); } catch (e) { return null; }
  if (!v || !Array.isArray(v.e) || !Array.isArray(v.p)) return null;
  const num = (x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) < 1e9;
  const e = [0, 1].map((i) => {
    const x = v.e[i];
    if (x && typeof x === 'object') return num(x.c) && num(x.k) && Math.abs(x.k) < 100 ? { c: x.c, k: x.k, ...(num(x.upto) && x.upto > 0 ? { upto: x.upto } : {}) } : null;
    return num(x) && x >= 0 ? x : null;
  });
  const p = v.p.slice(0, 2).filter((x) => x && Array.isArray(x.q) && x.q.length >= 3 && x.q.length <= 64 && x.q.every((q) => Array.isArray(q) && num(q[0]) && num(q[1])) && num(x.z) && num(x.h) && x.h > 0 && (x.m === undefined || typeof x.m === 'string'));
  return e[0] === null && e[1] === null && !p.length ? null : { e, p };
}
export const cornerText = (c) => (c ? JSON.stringify({ e: c.e, p: c.p }) : '-');
