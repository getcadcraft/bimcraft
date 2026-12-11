/* SPDX-License-Identifier: Apache-2.0 */
/**
 * opening-heads.js — MW.266: the shaped head of a wall opening (a hole with no door or window). Pure: no DOM, no IFC writing.
 * `node bin/test-bimcraft.mjs --opening-heads` runs it in Node.
 *
 * A head is { kind: 'flat' | 'arch' | 'halfround' | 'rounded' | 'circle', rise (arch), radius (rounded: the two upper corners) }.
 * Everything is in the wall's face plane, mm: x along the wall from the opening's near edge (0..w), y up from its sill (0..h).
 * A circle is as wide as it is high: w = h = its diameter.
 *
 *   cleanHead(head) → the head with only what its kind uses, or null for a flat one
 *   headProblem(head, w, h) → null | a lang key saying what is wrong
 *   headPath(head, w, h) → [[x, y, bulge?]…] the outline counter-clockwise, arcs as bulges (tan of a quarter of their turn)
 *   headOutline(kind, w, h, { rise, radius, dia }, step) → [[x, y]…] closed, arcs faceted by an angle step
 *   headArea(head, w, h) → mm², exact (not from the facets)
 *   revealLength(head, w, h) → mm of outline round the hole, without the sill it stands on (a circle has none)
 *   headSpanAt(head, w, h, x) → [lowest, highest] the hole at x along, or null
 *   headWidthAt(head, w, h, y) → [from, to] the hole at height y, or null
 *   atCut(opening, cutZ) → the opening's offset and width where a level cut passes it, or null
 *   openingArea(w, openingId, width, height) → the hole's area from what the file says of the opening (IFC writer `w`)
 */
export const HEAD_KINDS = ['flat', 'arch', 'halfround', 'rounded', 'circle'];
export const SHAPE_PSET = 'CadCraft_OpeningShape';
export const HEAD_STEP = 4 * Math.PI / 180;
export const HEAD_MIN = 10;   // mm: the smallest rise or corner radius
const EPS = 1e-6;
const QUARTER = Math.SQRT2 - 1;   // tan(22.5°): a quarter turn

export function cleanHead(head) {
  const kind = head?.kind;
  if (!HEAD_KINDS.includes(kind) || kind === 'flat') return null;
  if (kind === 'arch') return { kind, rise: Number(head.rise) };
  if (kind === 'rounded') return { kind, radius: Number(head.radius) };
  return { kind };
}

export function headProblem(head, w, h) {
  const q = cleanHead(head);
  if (!q) return null;
  if (q.kind === 'arch') {
    if (!(q.rise >= HEAD_MIN)) return 'wshape.err.risesmall';
    if (q.rise > w / 2 + EPS) return 'wshape.err.rise';
    if (q.rise > h + EPS) return 'wshape.err.risehigh';
  }
  if (q.kind === 'halfround' && w / 2 > h + EPS) return 'wshape.err.halfround';
  if (q.kind === 'rounded') {
    if (!(q.radius >= HEAD_MIN)) return 'wshape.err.radiussmall';
    if (q.radius > Math.min(w, h) / 2 + EPS) return 'wshape.err.radius';
  }
  if (q.kind === 'circle' && Math.abs(w - h) > 0.5) return 'wshape.err.circle';
  return null;
}

/** The rise of the curved top: an arch's own, half the width for a half round, else 0. */
const riseOf = (q, w) => (q?.kind === 'arch' ? Math.min(q.rise, w / 2) : q?.kind === 'halfround' ? w / 2 : 0);
/** The arch's circle: centre height above the sill and radius, for a rise f over a width w. */
const archCircle = (w, h, f) => { const R = (w * w / 4 + f * f) / (2 * f); return { R, cy: h - R }; };

export function headPath(head, w, h) {
  const q = cleanHead(head);
  if (!q) return [[0, 0], [w, 0], [w, h], [0, h]];
  if (q.kind === 'circle') return [[0, h / 2, 1], [w, h / 2, 1]];
  let pts;
  if (q.kind === 'rounded') {
    const r = q.radius;
    pts = [[0, 0], [w, 0], [w, h - r, QUARTER], [w - r, h], [r, h, QUARTER], [0, h - r]];
  } else {
    const f = riseOf(q, w);
    pts = [[0, 0], [w, 0], [w, h - f, 2 * f / w], [0, h - f]];   // bulge = tan(turn / 4) = 2 rise / width
  }
  // an edge of no length (a half round as high as half its width, corners that meet) is not written
  return pts.filter((p, i) => { const n = pts[(i + 1) % pts.length]; return p[2] || Math.hypot(n[0] - p[0], n[1] - p[1]) > EPS; });
}

/** The points of the arc from p to q with bulge b, without its ends. */
function arcBetween(p, q, b, step) {
  const turn = 4 * Math.atan(b), dx = q[0] - p[0], dy = q[1] - p[1], c = Math.hypot(dx, dy);
  const R = c / (2 * Math.sin(Math.abs(turn) / 2));
  const k = (c / 2) / Math.tan(turn / 2);   // from the chord's middle to the centre, to the left of p → q
  const C = [(p[0] + q[0]) / 2 - dy / c * k, (p[1] + q[1]) / 2 + dx / c * k];
  // an even number of pieces, so the top of a half round or a circle is a point of the outline
  const a0 = Math.atan2(p[1] - C[1], p[0] - C[0]), n = Math.max(2, 2 * Math.ceil(Math.abs(turn) / (2 * step) - EPS)), out = [];
  for (let i = 1; i < n; i++) { const a = a0 + turn * i / n; out.push([C[0] + R * Math.cos(a), C[1] + R * Math.sin(a)]); }
  return out;
}

export function headOutline(kind, w, h, { rise, radius, dia } = {}, step = HEAD_STEP) {
  const W = kind === 'circle' && dia > 0 ? dia : w, H = kind === 'circle' && dia > 0 ? dia : h;
  const path = headPath({ kind, rise, radius }, W, H), out = [];
  for (let i = 0; i < path.length; i++) {
    const p = path[i];
    out.push([p[0], p[1]]);
    if (p[2]) out.push(...arcBetween(p, path[(i + 1) % path.length], p[2], step));
  }
  return out;
}

export function headArea(head, w, h) {
  const q = cleanHead(head);
  if (!q) return w * h;
  if (q.kind === 'circle') return Math.PI * w * w / 4;
  if (q.kind === 'rounded') return w * h - (2 - Math.PI / 2) * q.radius * q.radius;
  const f = riseOf(q, w), turn = 4 * Math.atan(2 * f / w), { R } = archCircle(w, h, f);
  return w * (h - f) + R * R * (turn - Math.sin(turn)) / 2;
}

export function revealLength(head, w, h) {
  const q = cleanHead(head);
  if (!q) return 2 * h + w;
  if (q.kind === 'circle') return Math.PI * w;
  if (q.kind === 'rounded') return 2 * (h - q.radius) + (w - 2 * q.radius) + Math.PI * q.radius;
  const f = riseOf(q, w), turn = 4 * Math.atan(2 * f / w), { R } = archCircle(w, h, f);
  return 2 * (h - f) + R * turn;
}

const leg = (r, d) => Math.sqrt(Math.max(0, r * r - d * d));

export function headSpanAt(head, w, h, x) {
  if (x < -EPS || x > w + EPS) return null;
  const q = cleanHead(head);
  if (!q) return [0, h];
  if (q.kind === 'circle') { const s = leg(w / 2, x - w / 2); return [h / 2 - s, h / 2 + s]; }
  if (q.kind === 'rounded') {
    const r = q.radius, d = x < r ? r - x : x > w - r ? x - (w - r) : 0;
    return [0, h - r + leg(r, d)];
  }
  const f = riseOf(q, w), { R, cy } = archCircle(w, h, f);
  return [0, cy + leg(R, x - w / 2)];
}

export function headWidthAt(head, w, h, y) {
  if (y < -EPS || y > h + EPS) return null;
  const q = cleanHead(head);
  if (!q) return [0, w];
  if (q.kind === 'circle') { const s = leg(w / 2, y - h / 2); return [w / 2 - s, w / 2 + s]; }
  if (q.kind === 'rounded') {
    const r = q.radius;
    if (y <= h - r) return [0, w];
    const s = leg(r, y - (h - r));
    return [r - s, w - r + s];
  }
  const f = riseOf(q, w);
  if (y <= h - f) return [0, w];
  const { R, cy } = archCircle(w, h, f), s = leg(R, y - cy);
  return [w / 2 - s, w / 2 + s];
}

/** An opening as a level cut at `cutZ` (in the sill's own frame) finds it: its offset and width there, or null when the cut misses it. */
export function atCut(o, cutZ) {
  const span = headWidthAt(o.head, o.width, o.height, cutZ - o.sill);
  return span && span[1] - span[0] > EPS ? { ...o, offset: o.offset + span[0], width: span[1] - span[0] } : null;
}

/** What the opening's CadCraft_OpeningShape says of its head (lengths in the file's unit) → a head or null. */
export function readHead(w, openingId) {
  const ps = w.readPset(openingId, SHAPE_PSET);
  if (!ps || !ps.Head) return null;
  const mm = (v) => Math.round(Number(v) * w.unitMm * 1e6) / 1e6;
  return cleanHead({ kind: String(ps.Head), rise: mm(ps.Rise), radius: mm(ps.Radius) });
}

/** The area of one hole as the wall's quantities take it off: its true outline, a rectangle when it has no shaped head. */
export function openingArea(w, openingId, width, height) {
  return headArea(readHead(w, openingId), width, height);
}
