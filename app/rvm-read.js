/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: developer errors and solid names (data); words a person reads come from lang/en.json (industry.*). */
/**
 * rvm-read.js — an AVEVA RVM plant model (.rvm, the binary form: big-endian chunks HEAD, MODL, CNTB … CNTE, PRIM, COLR, END:) read into solids for
 * BimCraft (0.14 CVT.3 lane D). Written from the file itself (the sample is a public Equinor Huldra plant tile) and the public descriptions of the layout
 * in the open-source rvmparser / rvmsharp projects (MIT); no code was copied. Each chunk is 4 big-endian words of characters (its name), the absolute
 * offset of the next chunk and a flag word; strings are a word count and that many 4-byte words, null padded. A CNTB container holds a name, a translation
 * (informational: the primitives' own matrices already carry their absolute place) and a material; a PRIM holds a kind, a 3x4 matrix (x axis, y axis, z axis, then the translation), a bounding box and the kind's dimensions:
 *   1 pyramid (frustum of a box)  2 box  3 rectangular torus  4 circular torus  5 elliptical dish  6 spherical dish  7 snout (cone / cylinder)
 *   8 cylinder  9 sphere  10 line  11 facet group (polygons).   Every primitive becomes triangles; all of one container's primitives are one mesh element.
 * Not read: the ASCII form of RVM, the attribute text file (.att / .txt: tags, descriptions), colors and materials, lines, polygon holes, snout shears.
 *   rvmToSolids(bytes, { maxSolids }) → { solids: [{ name, positions (mm), indices }], facts: { containers, primitives, kinds }, issues: [{ key, n }] }
 */
import { polygon3 } from './industry-geom.js';

const fail = (code, vars) => { throw Object.assign(new Error(code), { code, vars }); };
const KINDS = { 1: 'pyramid', 2: 'box', 3: 'rectangular torus', 4: 'circular torus', 5: 'elliptical dish', 6: 'spherical dish', 7: 'snout', 8: 'cylinder', 9: 'sphere', 10: 'line', 11: 'facet group' };
const SEG = 24;

/** A ring-by-ring surface of revolution / extrusion builder: rings are arrays of [x, y, z]; closed = wrap the last ring segment to the first. */
function strip(rings, closedRing, P, I) {
  const base = P.length / 3, n = rings[0].length;
  for (const r of rings) for (const p of r) P.push(p[0], p[1], p[2]);
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n; if (!closedRing && j === 0) continue;
    const a = base + k * n + i, b = base + k * n + j, c = base + (k + 1) * n + j, d = base + (k + 1) * n + i;
    I.push(a, b, c, a, c, d);
  }
}
function cap(ring, flip, P, I) {
  const base = P.length / 3, n = ring.length;
  let cx = 0, cy = 0, cz = 0; for (const p of ring) { cx += p[0]; cy += p[1]; cz += p[2]; P.push(p[0], p[1], p[2]); }
  P.push(cx / n, cy / n, cz / n);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (flip) I.push(base + n, base + j, base + i); else I.push(base + n, base + i, base + j); }
}
const circle = (r, z, cx = 0, cy = 0) => { const o = []; for (let i = 0; i < SEG; i++) { const a = 2 * Math.PI * i / SEG; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a), z]); } return o; };

/** Local triangles of a primitive (z axis = its axis, centered at the origin as RVM does). → { P, I } or null */
function primitive(kind, d, facets) {
  const P = [], I = [];
  const f = (i) => d[i];
  switch (kind) {
    case 2: { const [x, y, z] = [f(0) / 2, f(1) / 2, f(2) / 2]; const v = [[-x, -y, -z], [x, -y, -z], [x, y, -z], [-x, y, -z], [-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]]; for (const p of v) P.push(...p); I.push(0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7); return { P, I }; }
    case 1: { const [bx, by, tx, ty, ox, oy, h] = d; const rect = (w, l, cx, cy, z) => [[cx - w / 2, cy - l / 2, z], [cx + w / 2, cy - l / 2, z], [cx + w / 2, cy + l / 2, z], [cx - w / 2, cy + l / 2, z]]; const b = rect(bx, by, -ox / 2, -oy / 2, -h / 2), t = rect(tx, ty, ox / 2, oy / 2, h / 2); strip([b, t], true, P, I); cap(b, true, P, I); cap(t, false, P, I); return { P, I }; }
    case 8: { const [r, h] = d; const b = circle(r, -h / 2), t = circle(r, h / 2); strip([b, t], true, P, I); cap(b, true, P, I); cap(t, false, P, I); return { P, I }; }
    case 7: { const [rb, rt, h, ox, oy] = d; const b = circle(rb, -h / 2, -ox / 2, -oy / 2), t = circle(rt, h / 2, ox / 2, oy / 2); strip([b, t], true, P, I); if (rb > 0) cap(b, true, P, I); if (rt > 0) cap(t, false, P, I); return { P, I }; }
    case 9: { const r = d[0] / 2; const rings = []; for (let k = 0; k <= 12; k++) { const a = Math.PI * k / 12; rings.push(circle(Math.max(1e-6, r * Math.sin(a)), r * Math.cos(a))); } strip(rings, true, P, I); return { P, I }; }
    case 5: case 6: { const [R, h] = d; const rings = []; for (let k = 0; k <= 8; k++) { const a = (Math.PI / 2) * (1 - k / 8); rings.push(circle(Math.max(1e-6, R * Math.cos(a)), h * Math.sin(a))); } strip(rings, true, P, I); cap(circle(R, 0), true, P, I); return { P, I }; }
    case 4: { const [off, r, ang] = d; const steps = Math.max(4, Math.ceil(Math.abs(ang) / (2 * Math.PI) * 32)); const rings = []; for (let k = 0; k <= steps; k++) { const a = ang * k / steps, ca = Math.cos(a), sa = Math.sin(a); const ring = []; for (let i = 0; i < 12; i++) { const b = 2 * Math.PI * i / 12, rr = off + r * Math.cos(b); ring.push([rr * ca, rr * sa, r * Math.sin(b)]); } rings.push(ring); } strip(rings, true, P, I); return { P, I }; }
    case 3: { const [ri, ro, h, ang] = d; const steps = Math.max(4, Math.ceil(Math.abs(ang) / (2 * Math.PI) * 32)); const rings = []; for (let k = 0; k <= steps; k++) { const a = ang * k / steps, ca = Math.cos(a), sa = Math.sin(a); rings.push([[ri * ca, ri * sa, -h / 2], [ro * ca, ro * sa, -h / 2], [ro * ca, ro * sa, h / 2], [ri * ca, ri * sa, h / 2]]); } strip(rings, true, P, I); return { P, I }; }
    case 11: { for (const poly of facets || []) { const g = polygon3(poly); if (g) { const base = P.length / 3; P.push(...g.positions); for (const i of g.indices) I.push(i + base); } } return I.length ? { P, I } : null; }
    default: return null;
  }
}

export function rvmToSolids(bytes, { maxSolids = 4000 } = {}) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), L = bytes.length;
  if (L < 32) fail('rvm.err.short');
  const u32 = (o) => { if (o + 4 > L) fail('rvm.err.cut'); return dv.getUint32(o, false); };
  const f32 = (o) => { if (o + 4 > L) fail('rvm.err.cut'); return dv.getFloat32(o, false); };
  const idAt = (o) => { let s = ''; for (let k = 0; k < 4; k++) { const c = u32(o + 4 * k); if (c > 127) return null; s += String.fromCharCode(c); } return s; };
  if (idAt(0) !== 'HEAD') fail('rvm.err.notrvm');
  const str = (o) => { const n = u32(o) * 4; if (o + 4 + n > L) fail('rvm.err.cut'); let e = o + 4, end = o + 4 + n; while (end > e && bytes[end - 1] === 0) end--; return { s: new TextDecoder('latin1').decode(bytes.subarray(e, end)), at: o + 4 + n }; };
  const stack = [{ name: '', P: [], I: [], count: 0, T: [0, 0, 0] }];
  const solids = [], issues = new Map();
  const issue = (k) => issues.set(k, (issues.get(k) || 0) + 1);
  const facts = { containers: 0, primitives: 0, kinds: {} };
  const flush = (c) => { if (c.count && c.I.length && solids.length < maxSolids) solids.push({ name: c.name, positions: c.P, indices: c.I }); else if (c.count && solids.length >= maxSolids) issue('toomany'); };
  let pos = 0, guard = 0;
  while (pos + 20 <= L && guard++ < 5e6) {
    const id = idAt(pos);
    if (!id) { issue('garbage'); break; }
    const next = u32(pos + 16);
    let p = pos + 24;   // after id (16), next (4), flag (4)
    if (id === 'CNTB') {
      p += 4;   // version
      const nm = str(p); p = nm.at; const tr = [f32(p), f32(p + 4), f32(p + 8)]; p += 12 + 4;   // translation, material
      const up = stack[stack.length - 1].T || [0, 0, 0];
      stack.push({ name: nm.s, P: [], I: [], count: 0, T: [up[0] + tr[0], up[1] + tr[1], up[2] + tr[2]] }); facts.containers++;
    } else if (id === 'CNTE') { const c = stack.pop(); if (c) flush(c); if (!stack.length) stack.push({ name: '', P: [], I: [], count: 0, T: [0, 0, 0] }); }
    else if (id === 'PRIM') {
      p += 4;   // version
      const kind = u32(p); p += 4;
      const M = []; for (let i = 0; i < 12; i++) M.push(f32(p + 4 * i)); p += 48; p += 24;   // matrix, bounding box
      facts.primitives++; facts.kinds[KINDS[kind] || String(kind)] = (facts.kinds[KINDS[kind] || String(kind)] || 0) + 1;
      let d = [], facets = null;
      const N = { 1: 7, 2: 3, 3: 4, 4: 3, 5: 2, 6: 2, 7: 9, 8: 2, 9: 1, 10: 2 }[kind];
      if (N) for (let i = 0; i < N; i++) d.push(f32(p + 4 * i));
      else if (kind === 11) {
        facets = []; const np = u32(p); let q = p + 4;
        for (let a = 0; a < np && q < L; a++) { const nc = u32(q); q += 4; for (let b = 0; b < nc; b++) { const nv = u32(q); q += 4; const ring = []; for (let v = 0; v < nv; v++) { ring.push([f32(q), f32(q + 4), f32(q + 8)]); q += 24; } if (b === 0) facets.push(ring); else issue('holes'); } }
      }
      const g = primitive(kind, d, facets);
      if (g) {
        const c = stack[stack.length - 1], base = c.P.length / 3;
        // the file's matrix scales its millimeter dimensions to meters and carries the absolute place: meters out, so x1000 to millimeters
        for (let i = 0; i < g.P.length; i += 3) { const x = g.P[i], y = g.P[i + 1], z = g.P[i + 2]; c.P.push((M[0] * x + M[3] * y + M[6] * z + M[9]) * 1000, (M[1] * x + M[4] * y + M[7] * z + M[10]) * 1000, (M[2] * x + M[5] * y + M[8] * z + M[11]) * 1000); }
        for (const i of g.I) c.I.push(i + base);
        c.count++;
      } else if (kind !== 10) issue('kinds');
    } else if (id === 'END:') break;
    if (next <= pos || next > L) { if (id === 'END:') break; issue('chain'); break; }
    pos = next;
  }
  while (stack.length) flush(stack.pop());
  if (!solids.length) fail('rvm.err.empty');
  return { solids, facts, issues: [...issues].map(([key, n]) => ({ key, n })) };
}
