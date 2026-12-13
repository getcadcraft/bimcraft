/* SPDX-License-Identifier: Apache-2.0 */
/**
 * profiles.js — MW.374: the outline of a trim, drawn once (skirting, cornice, coping, gutter), kept in the project and swept along
 * walls, edges and paths by sweeps.js. No DOM, no IFC: tools/bimcraft-test/sweeps-test.mjs runs it in Node. Millimetres.
 *
 * A profile lies in a plane square to the run: x is OUT from the host face (away from the wall, into the room), y is UP.
 *   { id, name, loops: [[{ x, y, bulge? }…], …], insert: [x, y], face: 'left' | 'right' | 'top' | 'bottom', note? }
 *   loops[0] is the outline, the others (optional) are holes. A loop is closed by itself (the last point joins the first); `bulge`
 *   on a point bends the stretch to the next point into an arc (tan of a quarter of the angle, + anticlockwise, as walls do).
 *   insert is the point of the outline that sits ON the host datum (wall face, at the foot or the top, plus the offsets).
 *   face notes which side of the outline faces the host (so the picture says so); it does not change the shape.
 *
 *   validateProfile(p) → { ok, errors: [code…] } codes: name, few, size, bulge, cross, hole, insert
 *   cleanProfile(raw) → profile | null · cleanProfiles(doc) → { doc, errors } · emptyProfiles() · PROFILES_FORMAT
 *   startingProfiles() → our five · profileFromLine(points, name) → a profile from a closed model line (points mm, plan or section plane)
 *   flattenLoop(loop, step?) → [[x, y]…] (arcs as short chords) · loopArea(pts) · profileBounds(p) · profileArea(p)
 *   triangulate(rings) → { points: [[x, y]…], tris: [[i, j, k]…] } (outline + holes, counter-clockwise tris)
 *   profileText(p) / profileFromText(text) → our own small file for one profile or a list
 */
export const PROFILES_FORMAT = 'cadcraft-profiles';
export const MAX_POINTS = 400, MAX_SIZE = 2000, BULGE_MAX = 1000;
const EPS = 1e-9;

export const emptyProfiles = () => ({ format: PROFILES_FORMAT, version: 1, profiles: [] });
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : NaN);
const r3 = (v) => Math.round(v * 1000) / 1000;

/** The loop as plain points: every arc cut into chords no more than `step` degrees apart. */
export function flattenLoop(loop, step = 10) {
  const out = [];
  const n = loop.length;
  for (let i = 0; i < n; i++) {
    const a = loop[i], b = loop[(i + 1) % n], bu = Number(a.bulge) || 0;
    out.push([a.x, a.y]);
    if (!bu) continue;
    const dx = b.x - a.x, dy = b.y - a.y, c = Math.hypot(dx, dy);
    if (!(c > EPS)) continue;
    const theta = 4 * Math.atan(bu), R = c / (2 * Math.sin(Math.abs(theta) / 2));
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, h = R * Math.cos(theta / 2);   // centre is h from the chord's middle
    const px = -dy / c, py = dx / c, sg = bu > 0 ? 1 : -1;
    // the centre is on the left of a→b for an anticlockwise arc under 180°, on the right for a clockwise one
    const ox = mx + px * h * sg, oy = my + py * h * sg;
    const a0 = Math.atan2(a.y - oy, a.x - ox), k = Math.max(1, Math.ceil(Math.abs(theta) * 180 / Math.PI / step));
    for (let s = 1; s < k; s++) { const ang = a0 + theta * (s / k); out.push([ox + R * Math.cos(ang), oy + R * Math.sin(ang)]); }
  }
  return out;
}
export function loopArea(pts) { let s = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; s += a[0] * b[1] - a[1] * b[0]; } return s / 2; }
const orient = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
function segsCross(p, q, r, s) {   // proper or touching crossing of two segments that do not share an end
  const d1 = orient(r, s, p), d2 = orient(r, s, q), d3 = orient(p, q, r), d4 = orient(p, q, s);
  const tol = 1e-9;
  if (((d1 > tol && d2 < -tol) || (d1 < -tol && d2 > tol)) && ((d3 > tol && d4 < -tol) || (d3 < -tol && d4 > tol))) return true;
  const on = (a, b, c) => Math.abs(orient(a, b, c)) <= tol && Math.min(a[0], b[0]) - tol <= c[0] && c[0] <= Math.max(a[0], b[0]) + tol && Math.min(a[1], b[1]) - tol <= c[1] && c[1] <= Math.max(a[1], b[1]) + tol;
  return on(r, s, p) || on(r, s, q) || on(p, q, r) || on(p, q, s);
}
export function inRing(pt, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < ((b[0] - a[0]) * (pt[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
/** Does a ring cross itself (a side meeting a side that is not next to it)? */
export function selfCrossing(ring) {
  const n = ring.length;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (j === i + 1 || (i === 0 && j === n - 1)) continue;
    if (segsCross(ring[i], ring[(i + 1) % n], ring[j], ring[(j + 1) % n])) return true;
  }
  return false;
}
function ringsCross(A, B) {
  for (let i = 0; i < A.length; i++) for (let j = 0; j < B.length; j++) if (segsCross(A[i], A[(i + 1) % A.length], B[j], B[(j + 1) % B.length])) return true;
  return false;
}

export function validateProfile(p) {
  const errors = [];
  if (!p || typeof p !== 'object') return { ok: false, errors: ['few'] };
  if (!String(p.name || '').trim()) errors.push('name');
  const loops = Array.isArray(p.loops) ? p.loops : [];
  if (!loops.length || loops.some((l) => !Array.isArray(l) || l.length < 3)) errors.push('few');
  else {
    const all = loops.flat();
    if (all.length > MAX_POINTS) errors.push('few');
    if (all.some((q) => !Number.isFinite(q.x) || !Number.isFinite(q.y) || Math.abs(q.x) > MAX_SIZE || Math.abs(q.y) > MAX_SIZE)) errors.push('size');
    else if (all.some((q) => q.bulge !== undefined && (!Number.isFinite(Number(q.bulge)) || Math.abs(q.bulge) > BULGE_MAX))) errors.push('bulge');
    else {
      const rings = loops.map((l) => flattenLoop(l));
      if (rings.some(selfCrossing)) errors.push('cross');
      else if (rings.some((r) => Math.abs(loopArea(r)) < 1e-6)) errors.push('few');
      else {
        for (let i = 1; i < rings.length; i++) {
          if (ringsCross(rings[0], rings[i]) || !rings[i].every((q) => inRing(q, rings[0]))) { errors.push('hole'); break; }
          for (let j = 1; j < i; j++) if (ringsCross(rings[i], rings[j]) || inRing(rings[i][0], rings[j]) || inRing(rings[j][0], rings[i])) { errors.push('hole'); i = rings.length; break; }
        }
      }
    }
  }
  if (!Array.isArray(p.insert) || p.insert.length < 2 || !Number.isFinite(Number(p.insert[0])) || !Number.isFinite(Number(p.insert[1]))) errors.push('insert');
  return { ok: errors.length === 0, errors };
}

const FACES = ['left', 'right', 'top', 'bottom'];
export function cleanProfile(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const loops = (Array.isArray(raw.loops) ? raw.loops : []).map((l) => (Array.isArray(l) ? l : []).map((q) => {
    const o = { x: r3(num(q.x ?? q[0])), y: r3(num(q.y ?? q[1])) };
    const b = Number(q.bulge ?? q[2]);
    if (Number.isFinite(b) && b !== 0) o.bulge = Math.round(b * 1e9) / 1e9;
    return o;
  }));
  const ins = Array.isArray(raw.insert) ? raw.insert : [0, 0];
  const p = { id: String(raw.id || '').trim(), name: String(raw.name || '').trim(), loops, insert: [r3(num(ins[0]) || 0), r3(num(ins[1]) || 0)], face: FACES.includes(raw.face) ? raw.face : 'left' };
  if (raw.note) p.note = String(raw.note).slice(0, 200);
  return p;
}

export function cleanProfiles(doc) {
  const out = emptyProfiles(), errors = [], seen = new Set();
  const list = Array.isArray(doc) ? doc : Array.isArray(doc?.profiles) ? doc.profiles : [];
  list.forEach((raw, i) => {
    const p = cleanProfile(raw);
    if (!p) { errors.push({ code: 'few', at: i }); return; }
    const v = validateProfile(p);
    if (!v.ok) { errors.push({ code: v.errors[0], at: i, name: p.name }); return; }
    if (!p.id || seen.has(p.id)) { let n = 1; while (seen.has('p' + n)) n++; p.id = 'p' + n; }
    seen.add(p.id);
    out.profiles.push(p);
  });
  return { doc: out, errors };
}

const R = (x, y, bulge) => (bulge ? { x, y, bulge } : { x, y });
/** Five of our own drawing, in millimetres; ids are fixed so a file that holds them and the program agree. */
export function startingProfiles() {
  const mk = (id, name, loops, insert, face, note) => ({ id, name, loops, insert, face, note });
  return [
    mk('start-skirting', 'Plain skirting', [[R(0, 0), R(15, 0), R(15, 100), R(0, 100)]], [0, 0], 'left', ''),   // i18n-ignore: starter profile names saved into the project as the person own data
    mk('start-skirting-round', 'Rounded skirting', [[R(0, 0), R(15, 0), R(15, 92, Math.tan(Math.PI / 8)), R(7, 100), R(0, 100)]], [0, 0], 'left', ''),   // i18n-ignore: starter profile names saved into the project as the person own data
    mk('start-cornice-cove', 'Cove cornice', [[R(0, 0), R(90, 0, Math.tan(Math.PI / 8)), R(0, -90)]], [0, 0], 'left', ''),   // i18n-ignore: starter profile names saved into the project as the person own data
    mk('start-coping-flat', 'Flat coping', [[R(-230, 0), R(30, 0), R(30, 35), R(-230, 35)]], [0, 0], 'bottom', ''),   // i18n-ignore: starter profile names saved into the project as the person own data
    mk('start-gutter-half', 'Half-round gutter', [[R(0, 0, 1), R(120, 0), R(114, 0, -1), R(6, 0)]], [0, 0], 'left', ''),   // i18n-ignore: starter profile names saved into the project as the person own data
  ].map((p) => cleanProfile(p));
}

export function profileFromLine(points, name = '') {
  const pts = (points || []).map((q) => [num(q[0]), num(q[1])]).filter((q) => q.every(Number.isFinite));
  if (pts.length > 2 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1e-6) pts.pop();
  const x0 = Math.min(...pts.map((q) => q[0])), y0 = Math.min(...pts.map((q) => q[1]));
  const p = cleanProfile({ id: '', name, loops: [pts.map((q) => ({ x: q[0] - x0, y: q[1] - y0, bulge: (Array.isArray(q) && q[2]) || 0 }))], insert: [0, 0], face: 'left' });
  return p;
}
export function profileBounds(p) {
  const pts = flattenLoop(p.loops[0]);
  return { x0: Math.min(...pts.map((q) => q[0])), x1: Math.max(...pts.map((q) => q[0])), y0: Math.min(...pts.map((q) => q[1])), y1: Math.max(...pts.map((q) => q[1])) };
}
export function profileArea(p) { return p.loops.reduce((s, l, i) => s + (i ? -1 : 1) * Math.abs(loopArea(flattenLoop(l))), 0); }

/** Outline counter-clockwise, holes joined to it by a bridge, then ear clipping. → { points, tris } over the joined ring (indices into points). */
export function triangulate(rings) {
  const pts = [];
  const outer = rings[0].slice();
  if (loopArea(outer) < 0) outer.reverse();
  const holes = rings.slice(1).map((h) => (loopArea(h) > 0 ? h.slice().reverse() : h.slice())).sort((a, b) => Math.max(...b.map((q) => q[0])) - Math.max(...a.map((q) => q[0])));
  let ring = outer;
  for (const hole of holes) {
    let mi = 0;
    hole.forEach((q, i) => { if (q[0] > hole[mi][0]) mi = i; });
    const M = hole[mi];
    const order = ring.map((q, i) => [Math.hypot(q[0] - M[0], q[1] - M[1]), i]).sort((a, b) => a[0] - b[0]);
    let vi = -1;
    for (const [, i] of order) {
      const V = ring[i];
      let clear = true;
      for (const R2 of [ring, hole]) for (let k = 0; k < R2.length && clear; k++) {
        const a = R2[k], b = R2[(k + 1) % R2.length];
        if (a === V || b === V || a === M || b === M) continue;
        if (segsCross(M, V, a, b)) clear = false;
      }
      if (clear) { vi = i; break; }
    }
    if (vi < 0) vi = order[0][1];
    const rot = hole.slice(mi).concat(hole.slice(0, mi));
    ring = ring.slice(0, vi + 1).concat(rot, [rot[0]], [ring[vi]], ring.slice(vi + 1));
  }
  ring.forEach((q) => pts.push(q));
  const idx = ring.map((_, i) => i), tris = [];
  const inTri = (p, a, b, c) => orient(a, b, p) >= -1e-9 && orient(b, c, p) >= -1e-9 && orient(c, a, p) >= -1e-9;
  let guard = idx.length * idx.length + 10;
  while (idx.length > 3 && guard-- > 0) {
    let cut = false;
    for (let k = 0; k < idx.length; k++) {
      const ia = idx[(k + idx.length - 1) % idx.length], ib = idx[k], ic = idx[(k + 1) % idx.length];
      const a = pts[ia], b = pts[ib], c = pts[ic];
      if (orient(a, b, c) <= 1e-9) continue;
      if (idx.some((j) => j !== ia && j !== ib && j !== ic && !(pts[j][0] === a[0] && pts[j][1] === a[1]) && !(pts[j][0] === b[0] && pts[j][1] === b[1]) && !(pts[j][0] === c[0] && pts[j][1] === c[1]) && inTri(pts[j], a, b, c))) continue;
      tris.push([ia, ib, ic]); idx.splice(k, 1); cut = true; break;
    }
    if (!cut) { for (let k = 1; k + 1 < idx.length; k++) tris.push([idx[0], idx[k], idx[k + 1]]); idx.length = 0; break; }   // a flat run: fan what is left
  }
  if (idx.length === 3) tris.push([idx[0], idx[1], idx[2]]);
  return { points: pts, tris };
}

export function profileText(p) { return JSON.stringify({ format: PROFILES_FORMAT, version: 1, profiles: (Array.isArray(p) ? p : [p]).map(cleanProfile) }, null, 1); }
export function profileFromText(text) {
  let j = null;
  try { j = JSON.parse(String(text)); } catch (e) { return { profiles: [], errors: [{ code: 'file', at: 0 }] }; }
  if (!j || j.format !== PROFILES_FORMAT) return { profiles: [], errors: [{ code: 'file', at: 0 }] };
  const r = cleanProfiles(j);
  return { profiles: r.doc.profiles, errors: r.errors };
}
