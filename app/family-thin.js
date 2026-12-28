/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-thin.js (MW.1802): a thin sheet form, an open line given a thickness. No DOM, no IFC.
 *
 *   thinRing(line, { t, side, ends }) → { ok, ring } | { ok: false, why, at }
 *
 * line: [[u, v, bulge?]…] (mm; bulge = tan(angle / 4) of the piece that starts at the point, + counter-clockwise; the last
 * point's bulge is not used). t: the thickness. side: 'left' | 'right' | 'center', seen walking the line from its first point
 * in the plane with u to the right and v up. ends: 'square' | 'round'. ring: a closed outline in the same point form, one way
 * round the left boundary forward, the end, the right boundary back and the start, so every section made from lines drawn the
 * same way starts at the same end. A line offsets to a line, an arc to an arc about the same centre; sharp corners are mitred
 * up to MITRE_LIMIT times the offset, past that bevelled. why: 'points' | 'thickness' | 'arc' (an arc tighter than the offset
 * on its inner side; at = the piece from 1) | 'cross' (the outline crosses or touches itself).
 */
export const SIDES = ['left', 'right', 'center'];
export const ENDS = ['square', 'round'];
export const MITRE_LIMIT = 4;

const TAU = Math.PI * 2;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];
const len = (a) => Math.hypot(a[0], a[1]);
const unit = (a) => mul(a, 1 / (len(a) || 1));
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const normal = (d) => [-d[1], d[0]];   // to the left of direction d
const norm = (a) => ((a % TAU) + TAU) % TAU;

/** A piece of the line: { a, b } and, for an arc, { c, r, th (signed sweep) }. */
function piece(a, b, bulge) {
  const s = { a, b };
  if (bulge) {
    const th = 4 * Math.atan(bulge), d = sub(b, a), c = len(d);
    const h = c / (2 * Math.tan(th / 2));   // from the chord's middle to the centre, to the left when positive
    s.c = add(mul(add(a, b), 0.5), mul(normal(unit(d)), h));
    s.r = len(sub(a, s.c));
    s.th = th;
  }
  return s;
}
/** The direction of travel at a piece's start (end = false) or end. */
function tangent(s, end) {
  if (!s.c) return unit(sub(s.b, s.a));
  return mul(normal(unit(sub(end ? s.b : s.a, s.c))), Math.sign(s.th));
}
/** A piece moved `o` to the left (negative: to the right); null when an arc cannot take it. */
function offsetPiece(s, o) {
  if (!s.c) { const n = mul(normal(unit(sub(s.b, s.a))), o); return { a: add(s.a, n), b: add(s.b, n) }; }
  const r = s.r - Math.sign(s.th) * o;   // the left of a counter-clockwise arc is its inside
  if (!(r > 1e-6)) return null;
  const k = r / s.r;
  return { a: add(s.c, mul(sub(s.a, s.c), k)), b: add(s.c, mul(sub(s.b, s.c), k)), c: s.c, r, th: s.th };
}
/** Where point p lies along a piece: the angle run from its start (arc) or the fraction of its length (line). */
function along(s, p) {
  if (!s.c) { const d = sub(s.b, s.a); return dot(sub(p, s.a), d) / (dot(d, d) || 1); }
  const sg = Math.sign(s.th), v0 = sub(s.a, s.c), v = sub(p, s.c);
  const run = norm(sg * (Math.atan2(v[1], v[0]) - Math.atan2(v0[1], v0[0])));
  return run > (Math.abs(s.th) + TAU) / 2 ? run - TAU : run;
}
/** The points where the whole line / circle of one piece meets that of another. */
function meets(p, q) {
  if (!p.c && !q.c) {
    const d = sub(p.b, p.a), e = sub(q.b, q.a), den = cross(d, e);
    if (Math.abs(den) < 1e-9 * len(d) * len(e)) return [];
    return [add(p.a, mul(d, cross(sub(q.a, p.a), e) / den))];
  }
  if (p.c && q.c) {
    const d = sub(q.c, p.c), D = len(d);
    if (D < 1e-9) return [];
    const x = (D * D + p.r * p.r - q.r * q.r) / (2 * D), h2 = p.r * p.r - x * x;
    if (h2 < -1e-6 * p.r * p.r) return [];
    const h = Math.sqrt(Math.max(0, h2)), u = unit(d), m = add(p.c, mul(u, x)), n = mul(normal(u), h);
    return [add(m, n), sub(m, n)];
  }
  const [l, c] = p.c ? [q, p] : [p, q];
  const u = unit(sub(l.b, l.a)), m = add(l.a, mul(u, dot(sub(c.c, l.a), u))), h2 = c.r * c.r - dot(sub(m, c.c), sub(m, c.c));
  if (h2 < -1e-6 * c.r * c.r) return [];
  const h = Math.sqrt(Math.max(0, h2));
  return [add(m, mul(u, h)), sub(m, mul(u, h))];
}
/** The bulge of an arc about `c` run from a to b, turning the way `sg` says (+1 counter-clockwise). */
function bulgeOf(c, a, b, sg) {
  const va = sub(a, c), vb = sub(b, c);
  let th = norm(sg * (Math.atan2(vb[1], vb[0]) - Math.atan2(va[1], va[0])));
  if (th > TAU - 1e-9) th = 0;
  return sg * Math.tan(th / 4);
}

/** One boundary of the sheet: the line moved `o` to the left, joined at its corners. → { list: [{ p, b }] } | { why, at } */
function boundary(segs, o) {
  const off = [];
  for (let i = 0; i < segs.length; i++) {
    const s = Math.abs(o) < 1e-12 ? { ...segs[i] } : offsetPiece(segs[i], o);
    if (!s) return { why: 'arc', at: i + 1 };
    off.push(s);
  }
  const bevels = [];   // the joins that are a straight piece between two ends
  for (let i = 0; i + 1 < off.length; i++) {
    const p = off[i], q = off[i + 1];
    if (len(sub(p.b, q.a)) < 1e-7) { q.a = p.b; continue; }
    const at = segs[i].b, turn = cross(tangent(segs[i], true), tangent(segs[i + 1], false));
    const outer = turn * o < 0;   // the boundary away from the turn has a gap to close; the inner one overlaps
    let best = null, bd = Infinity;
    for (const x of meets(p, q)) { const d = len(sub(x, at)); if (d < bd) { bd = d; best = x; } }
    // the meeting point must lie on both pieces (inner side), or past their ends (outer side)
    if (best && !outer) {
      const tp = along(p, best), tq = along(q, best), full = (s) => (s.c ? Math.abs(s.th) : 1);
      if (tp < -1e-9 || tq > full(q) + 1e-9) return { why: 'cross', at: i + 1 };
    }
    if (best && bd <= MITRE_LIMIT * Math.abs(o) + 1e-9) { p.b = best; q.a = best; } else bevels[i] = true;
  }
  const list = [];
  for (let i = 0; i < off.length; i++) {
    const s = off[i];
    if (!s.c && dot(sub(s.b, s.a), sub(segs[i].b, segs[i].a)) <= 0) return { why: 'cross', at: i + 1 };   // the corners ate the piece
    let b = 0;
    if (s.c) {
      b = bulgeOf(s.c, s.a, s.b, Math.sign(s.th));
      if (Math.abs(4 * Math.atan(b)) > Math.abs(s.th) + Math.PI) return { why: 'cross', at: i + 1 };
    }
    list.push({ p: s.a, b });
    if (i + 1 === off.length || bevels[i]) list.push({ p: s.b, b: 0 });
  }
  return { list };
}

/** A boundary walked the other way. */
const reversed = (list) => list.map((_, i) => ({ p: list[list.length - 1 - i].p, b: i + 1 < list.length ? -list[list.length - 2 - i].b : 0 }));

/** Does a closed outline with arcs cross or touch itself? Arcs are looked at as chords, 24 to a full turn or finer. */
function crosses(ring) {
  const flat = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    flat.push([a[0], a[1]]);
    if (!a[2]) continue;
    const s = piece([a[0], a[1]], [b[0], b[1]], a[2]), n = Math.max(2, Math.ceil(Math.abs(s.th) / (Math.PI / 24)));
    const a0 = Math.atan2(s.a[1] - s.c[1], s.a[0] - s.c[0]);
    for (let k = 1; k < n; k++) { const t = a0 + s.th * k / n; flat.push([s.c[0] + s.r * Math.cos(t), s.c[1] + s.r * Math.sin(t)]); }
  }
  const n = flat.length, side = (a, b, c) => cross(sub(b, a), sub(c, a));
  const onSeg = (a, b, p) => Math.abs(side(a, b, p)) < 1e-7 * len(sub(b, a)) && dot(sub(p, a), sub(p, b)) < 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const a = flat[i], b = flat[(i + 1) % n], c = flat[j], d = flat[(j + 1) % n];
    if (len(sub(a, c)) < 1e-6) return true;
    if (j === i + 1 || (i === 0 && j === n - 1)) continue;
    if (side(a, b, c) * side(a, b, d) < -1e-9 && side(c, d, a) * side(c, d, b) < -1e-9) return true;
    if (onSeg(a, b, c) || onSeg(a, b, d) || onSeg(c, d, a) || onSeg(c, d, b)) return true;
  }
  return false;
}

export function thinRing(line, { t, side = 'left', ends = 'square' } = {}) {
  const fail = (why, at = 0) => ({ ok: false, why, at });
  if (!Array.isArray(line)) return fail('points');
  const pts = [];
  for (const p of line) {   // a point on the one before it is dropped (its bulge stays with the piece that goes on)
    const q = [Number(p[0]), Number(p[1]), Number(p[2]) || 0];
    if (!Number.isFinite(q[0]) || !Number.isFinite(q[1])) return fail('points');
    if (pts.length && len(sub(q, pts[pts.length - 1])) < 1e-4) pts[pts.length - 1][2] = q[2]; else pts.push(q);
  }
  if (pts.length < 2) return fail('points');
  if (!(t > 0.01) || !Number.isFinite(t)) return fail('thickness');
  const segs = [];
  for (let i = 0; i + 1 < pts.length; i++) segs.push(piece([pts[i][0], pts[i][1]], [pts[i + 1][0], pts[i + 1][1]], pts[i][2]));
  const lo = side === 'left' ? t : side === 'right' ? 0 : t / 2, ro = lo - t;
  const L = boundary(segs, lo), R = L.list ? boundary(segs, ro) : L;
  if (!L.list) return fail(L.why, L.at);
  if (!R.list) return fail(R.why, R.at);
  const left = L.list, back = reversed(R.list);
  // the ends: square closes with a straight piece; round with a half circle bulging past the line's end
  const cap = ends === 'round' ? 1 : 0;   // counter-clockwise from left to right would go back into the sheet: clockwise, −1
  left[left.length - 1].b = -cap;
  back[back.length - 1].b = -cap;
  const ring = [...left, ...back].map(({ p, b }) => (b ? [p[0], p[1], b] : [p[0], p[1]]));
  if (crosses(ring)) return fail('cross');
  return { ok: true, ring };
}
