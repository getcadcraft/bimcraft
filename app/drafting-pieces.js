/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drafting-pieces.js — detail pieces (MW.562 lane 2): a small drawing (a stud, a brick, a timber section) kept once in the project
 * and placed again and again in any plan, ceiling plan, callout or drafting view. No DOM: node bin/test-bimcraft.mjs --drafting-views.
 *
 * Kept on the project in the property set CadCraft_DraftPieces, one IfcText per piece ("piece-<n>"): JSON { v: 1, name, base: [x, y],
 * items: [{ kind: 'lines' | 'arc' | 'circle' | 'spline' | 'hatch' | 'mask', pts, closed, holes, center, radius, a0, a1, pattern, scale, edge,
 * ctl, mode (a spline, MW.660) }] }
 * in the order they draw (hatch and masks keep it). A file with no piece has no such set; an older version ignores it.
 * A placed piece is ONE IfcAnnotation of the view (drafting.js kind 'piece': Piece, X, Y, Angle, Mirror in CadCraft_Drafting); its
 * shape in the file is the piece's curves (arcs as short chords, hatch and masks as outlines) for other programs; an older version
 * draws no piece, or only part of it.
 *
 * Stretch (lane 3): a piece may keep a stretch line, stretch: { line: [[x, y], [x, y]] } (piece coordinates). The line counts as
 * endless; the direction is its normal away from the base point. A place may keep a Length (the piece's size along that direction):
 * every point beyond the line moves by the difference, so a line that crosses it grows; an arc or circle moves whole with its centre.
 * A version without this draws the piece at its saved length.
 *
 *   readPieces(w) → [{ id, name, base, items, stretch? }]    expandPiece(piece, { x, y, angle, mirror, plen? }) → items placed (plain data)
 *   stretchOf(piece) → { n, off, length, min, far } | null   lengthTo(piece, at, p) → the Length that puts the far end at p
 *   setPieceLength(guids, len) → op: those places only
 *   savePiece({ name, base, items, id? }) → op ({ piece, replaced })   a name already there (any case) replaces that piece's items:
 *       every place follows
 *   placePiece({ piece, view, level, at, angle, mirror }) → op ({ guid })
 *   explodePiece(guids) → op ({ made })     the placed piece becomes its plain items, in place, in their order
 *   plainItems(w, guids) → the items to save: the picked drafting items (a placed piece in the selection is expanded)
 *   Errors: model.err.dr.pname, model.err.dr.pgone, model.err.dr.pempty, model.err.dr.piece, model.err.dr.pstretch, model.err.dr.plen
 */
import { op } from './model-ops.js';
import { ids, val } from './ifc-util.js';
import { readDrafting, addDraftingIn, pieceHook, arcPoints, DRAFT_PSET } from './drafting.js';
import { repeatPlaces } from './drafting-path.js';   // MW.657
import { splineCurve, sampleCurve, exactCurve, SPLINE_MODES, MAX_SPLINE_POINTS, MAX_EXACT_CTRL } from './drafting-spline.js';   // MW.660

export const PIECE_PSET = 'CadCraft_DraftPieces';
export const MAX_PIECES = 500, MAX_NAME = 80, MAX_ITEMS = 2000;
const D2R = Math.PI / 180;
const ID_RE = /^piece-\d+$/;
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
const json = (s) => { try { const v = JSON.parse(s || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } };
export const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
const num = (id) => Number(/(\d+)$/.exec(id)?.[1] || 0);
const fin = (v) => Number.isFinite(+v);
const pt = (p) => (Array.isArray(p) && fin(p[0]) && fin(p[1]) ? [+p[0], +p[1]] : null);
const KINDS = ['lines', 'arc', 'circle', 'spline', 'hatch', 'mask'];
/** MW.660: the chords of a spline item (without the repeated last point of a closed one). */
function splinePts(it) {
  const c = splineCurve({ mode: it.mode, pts: it.ctl, closed: it.closed, deg: it.deg, knots: it.knots });
  if (!c) return [];
  const out = sampleCurve(c, 0.1).pts;
  if (it.closed) out.pop();
  return out;
}

/** One saved item cleaned (numbers only, known kinds): null when it is nothing. */
function cleanItem(it) {
  if (!it || !KINDS.includes(it.kind)) return null;
  const o = { kind: it.kind };
  if (it.kind === 'arc' || it.kind === 'circle') {
    const c = pt(it.center);
    if (!c || !(Number(it.radius) > 0)) return null;
    o.center = c; o.radius = +it.radius; o.a0 = it.kind === 'circle' ? 0 : fin(it.a0) ? +it.a0 : 0; o.a1 = it.kind === 'circle' ? 360 : +it.a1;
    if (!fin(o.a1)) return null;
    return o;
  }
  if (it.kind === 'spline' && it.mode === 'exact') {   // MW.717: a cut piece: its control points and knots as they are
    const c = exactCurve(it.deg, (it.ctl || []).slice(0, MAX_EXACT_CTRL + 1).map(pt), it.knots);
    return c ? Object.assign(o, { mode: 'exact', closed: false, ctl: c.ctrl, deg: c.degree, knots: c.knots }) : null;
  }
  if (it.kind === 'spline') {   // MW.660: the placed points are kept; the curve is made again
    o.ctl = (it.ctl || []).slice(0, MAX_SPLINE_POINTS).map(pt).filter(Boolean);
    o.mode = SPLINE_MODES.includes(it.mode) ? it.mode : 'control';
    o.closed = !!it.closed && o.ctl.length >= 3;
    return o.ctl.length >= 2 ? o : null;
  }
  o.pts = (it.pts || []).map(pt).filter(Boolean);
  if (o.pts.length < 2) return null;
  if (it.kind === 'lines') { o.closed = !!it.closed; return o; }
  if (o.pts.length < 3) return null;
  o.holes = (it.holes || []).map((h) => (h || []).map(pt).filter(Boolean)).filter((h) => h.length >= 3);
  if (it.kind === 'hatch') { o.pattern = String(it.pattern || 'diagonal'); o.scale = Number(it.scale) > 0 ? +it.scale : 1; } else o.edge = it.edge !== false;
  return o;
}

// ---- the stretch line (lane 3) ----
export const MAX_LENGTH = 1e6;
/** The stretch line cleaned: two different points, or null. */
const cleanStretch = (s) => {
  const a = pt(s?.line?.[0]), b = pt(s?.line?.[1]);
  return a && b && Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-3 ? { line: [a, b] } : null;
};
/** The points that say how far a piece reaches (curves as chords). */
const reach = (it) => (it.kind === 'arc' || it.kind === 'circle' ? arcPoints(it.center, it.radius, it.a0, it.a1) : it.kind === 'spline' ? splinePts(it) : it.pts);
/** The direction (unit, away from the base), the line's place along it, the saved length, the shortest length, the far end from the base;
 *  null when the piece has no stretch line or the line does not cross it. */
export function stretchOf(piece) {
  const s = piece?.stretch;
  if (!s) return null;
  const [a, b] = s.line, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let n = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
  const side = (piece.base[0] - a[0]) * n[0] + (piece.base[1] - a[1]) * n[1];
  if (side > 1e-6 || (Math.abs(side) <= 1e-6 && (n[1] < -1e-9 || (Math.abs(n[1]) <= 1e-9 && n[0] < 0)))) n = [-n[0], -n[1]];
  const off = a[0] * n[0] + a[1] * n[1], dot = (p) => p[0] * n[0] + p[1] * n[1];
  let lo = Infinity, hi = -Infinity, behind = -Infinity, beyond = Infinity;
  for (const it of piece.items) {
    for (const p of reach(it)) { const v = dot(p); lo = Math.min(lo, v); hi = Math.max(hi, v); }
    for (const p of it.center ? [it.center] : it.ctl || it.pts) { const v = dot(p); if (v > off + 1e-6) beyond = Math.min(beyond, v); else behind = Math.max(behind, v); }
  }
  if (!Number.isFinite(beyond) || !Number.isFinite(behind)) return null;
  const length = hi - lo;
  return { n, off, length, min: Math.max(1, length - (beyond - behind) + 0.5), far: hi - dot(piece.base) };
}
/** The piece's items at a length (piece coordinates); the items as saved without a stretch line or a length. */
function stretched(piece, plen) {
  const s = Number(plen) > 0 ? stretchOf(piece) : null;
  if (!s) return piece.items;
  const d = Math.min(MAX_LENGTH, Math.max(s.min, Number(plen))) - s.length;
  const mv = (p) => (p[0] * s.n[0] + p[1] * s.n[1] > s.off + 1e-6 ? [p[0] + d * s.n[0], p[1] + d * s.n[1]] : p);
  return piece.items.map((it) => {
    const o = { ...it };
    if (it.center) o.center = mv(it.center);
    if (it.ctl) o.ctl = it.ctl.map(mv);
    if (it.pts) { o.pts = it.pts.map(mv); if (it.holes) o.holes = it.holes.map((h) => h.map(mv)); }
    return o;
  });
}
/** The Length that puts the far end of a piece placed at `at` level with the point p. */
export function lengthTo(piece, at, p) {
  const s = stretchOf(piece);
  if (!s) return 0;
  const a = (Number(at.angle) || 0) * D2R, ca = Math.cos(a), sa = Math.sin(a), dx = p[0] - at.x, dy = p[1] - at.y;
  const lx = (dx * ca + dy * sa) * (at.mirror ? -1 : 1), ly = -dx * sa + dy * ca;
  return s.length + lx * s.n[0] + ly * s.n[1] - s.far;
}
const lengthOk = (piece, v) => { const s = stretchOf(piece); if (!s || !(Number(v) >= s.min - 1e-6 && Number(v) <= MAX_LENGTH)) refuse('model.err.dr.plen'); return Number(v); };
export function setPieceLength(guids, len) {
  return op((w) => {
    const set = new Set(guids), pieces = readPieces(w), list = readDrafting(w).filter((d) => set.has(d.guid) && d.kind === 'piece');
    if (!list.length) refuse('model.err.gone');
    for (const d of list) {
      const plen = lengthOk(pieces.find((x) => x.id === d.piece), len);
      w.upsertPset(d.id, DRAFT_PSET, [['Length', 'IFCREAL', Math.round(plen * 1000) / 1000]]);
      reshape(w, { ...d, plen });
    }
    return { id: list[0].id, ids: list.map((d) => d.id) };
  });
}

export function readPieces(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, PIECE_PSET), out = [];
  for (const [id, v] of Object.entries(ps || {})) {
    const d = ID_RE.test(id) ? json(v) : null, name = d ? cleanName(d.name) : '', base = d ? pt(d.base) : null;
    if (!name || !base) continue;
    const stretch = cleanStretch(d.stretch);
    out.push({ id, name, base, items: (Array.isArray(d.items) ? d.items : []).slice(0, MAX_ITEMS).map(cleanItem).filter(Boolean), ...(stretch ? { stretch } : {}) });
    if (out.length >= MAX_PIECES) break;
  }
  return out.sort((a, b) => num(a.id) - num(b.id));
}
const write = (w, p) => w.upsertPset(project(w), PIECE_PSET, [[p.id, 'IFCTEXT', JSON.stringify({ v: 1, name: p.name, base: p.base, items: p.items, ...(p.stretch ? { stretch: p.stretch } : {}) })]]);
function nextId(w) {
  const ps = w.readPset(project(w), PIECE_PSET) || {};
  let n = 1;
  while (Object.prototype.hasOwnProperty.call(ps, 'piece-' + n)) n++;
  return 'piece-' + n;
}

/** The piece placed: base point to (x, y), mirrored (left to right about the vertical through the base) then turned counter-clockwise. */
export function expandPiece(piece, at) {
  if (at.path) return repeatPlaces(at.path, at.pathClosed, at).flatMap((q) => expandPiece(piece, { ...q, mirror: at.mirror }));   // MW.657: a repeating detail: the piece at every place along its path
  const [bx, by] = piece.base, ang = (Number(at.angle) || 0) * D2R, ca = Math.cos(ang), sa = Math.sin(ang), m = at.mirror ? -1 : 1;
  const tf = (p) => { const lx = (p[0] - bx) * m, ly = p[1] - by; return [at.x + lx * ca - ly * sa, at.y + lx * sa + ly * ca]; };
  const turn = (a) => a + (Number(at.angle) || 0);
  return stretched(piece, at.plen).map((it) => {
    const o = { ...it };
    if (it.pts) { o.pts = it.pts.map(tf); if (it.holes) o.holes = it.holes.map((h) => h.map(tf)); }
    if (it.kind === 'spline') { o.ctl = it.ctl.map(tf); o.pts = splinePts(o); }   // MW.660
    if (it.center) {
      o.center = tf(it.center);
      if (it.kind === 'arc') {   // a mirror reverses the sense: the arc runs from (180 - end) to (180 - start)
        const sweep = it.a1 - it.a0;
        let a0 = m < 0 ? 180 - it.a1 : it.a0;
        a0 = turn(a0);
        a0 = ((a0 % 360) + 360) % 360;
        o.a0 = a0; o.a1 = a0 + sweep;
      }
    }
    return o;
  });
}
/** The curves of a placed piece as polylines (arcs and circles as chords), what other programs read. */
function curves(items, arcPts) {
  const out = [];
  for (const it of items) {
    if (it.kind === 'lines') out.push(it.closed ? [...it.pts, it.pts[0]] : it.pts);
    else if (it.kind === 'arc' || it.kind === 'circle') out.push(arcPts(it.center, it.radius, it.a0, it.a1));
    else if (it.kind === 'spline') { if (it.pts?.length >= 2) out.push(it.closed ? [...it.pts, it.pts[0]] : it.pts); }
    else { out.push([...it.pts, it.pts[0]]); for (const h of it.holes || []) out.push([...h, h[0]]); }
  }
  return out;
}
pieceHook.shape = (w, d) => {
  const piece = readPieces(w).find((p) => p.id === d.piece);
  return piece ? curves(expandPiece(piece, d), arcPoints) : [];
};

/** Plain data for one drafting item read by readDrafting (what a piece keeps of it). */
const itemOf = (d) => cleanItem({ kind: d.kind, pts: d.pts, closed: d.closed, holes: d.holes, center: d.center, radius: d.radius, a0: d.a0, a1: d.a1, pattern: d.pattern, scale: d.scale, edge: d.edge, ctl: d.ctl, mode: d.mode, deg: d.deg, knots: d.knots });
/** The picked drafting items as plain items in their order; a placed piece among them is expanded. */
export function plainItems(w, guids) {
  const set = new Set(guids), pieces = readPieces(w), out = [];
  for (const d of readDrafting(w)) {
    if (!set.has(d.guid)) continue;
    if (d.kind === 'piece' || d.kind === 'repeat') { const p = pieces.find((x) => x.id === d.piece); if (p) out.push(...expandPiece(p, d)); } else if (d.kind === 'insul') { const it = cleanItem({ kind: 'lines', pts: d.pts }); if (it) out.push(it); } else { const it = itemOf(d); if (it) out.push(it); }
  }
  return out;
}

export function savePiece(spec) {
  const name = cleanName(spec?.name), base = pt(spec?.base), items = (spec?.items || []).slice(0, MAX_ITEMS).map(cleanItem).filter(Boolean);
  return op((w) => {
    if (!name || !base) refuse('model.err.dr.pname');
    if (!items.length) refuse('model.err.dr.pempty');
    const all = readPieces(w);
    const old = all.find((p) => p.id === spec.id) || all.find((p) => p.name.toLowerCase() === name.toLowerCase());
    if (!old && all.length >= MAX_PIECES) refuse('model.err.dr.pname');
    const p = { id: old?.id || nextId(w), name: old?.name || name, base, items };
    // a stretch line given now; else the one the piece had, at the same distance from the base point
    if (spec.stretch) {
      p.stretch = cleanStretch(spec.stretch);
      if (!p.stretch || !stretchOf(p)) refuse('model.err.dr.pstretch');
    } else if (old?.stretch) {
      p.stretch = { line: old.stretch.line.map((q) => [q[0] - old.base[0] + base[0], q[1] - old.base[1] + base[1]]) };
      if (!stretchOf(p)) delete p.stretch;
    }
    write(w, p);
    // the places follow: their shape in the file is written again
    for (const d of readDrafting(w)) if ((d.kind === 'piece' || d.kind === 'repeat') && d.piece === p.id) reshape(w, d);
    return { id: null, ids: [], piece: p.id, replaced: !!old };
  });
}
function reshape(w, d) {
  const lines = (pieceHook.shape(w, d) || []).filter((l) => l.length >= 2).slice(0, 4000);
  if (lines.length) w.setShape(d.id, [w.rep('foot', 'Annotation', 'GeometricCurveSet', [w.make('IFCGEOMETRICCURVESET', lines.map((l) => w.H(w.polyline2(l, false))))])]);
}

export function placePiece(spec) {
  return op((w) => {
    const piece = readPieces(w).find((p) => p.id === spec?.piece);
    if (!piece) refuse('model.err.dr.pgone');
    const plen = Number(spec.plen) > 0 || spec.plen < 0 ? lengthOk(piece, spec.plen) : 0;
    const at = pt(spec.at);
    if (!at) refuse('model.err.dr.piece');
    return addDraftingIn(w, { kind: 'piece', piece: spec.piece, view: spec.view, level: spec.level, x: at[0], y: at[1], angle: spec.angle || 0, mirror: !!spec.mirror, plen });
  });
}

export function explodePiece(guids, opts = {}) {   // opts.copy: keep the place, and put the plain items where the piece was drawn (turn 0, not mirrored): to edit it
  return op((w) => {
    const set = new Set(guids), list = readDrafting(w).filter((d) => set.has(d.guid) && d.kind === 'piece'), pieces = readPieces(w), made = new Map(), outIds = [];
    if (!list.length) refuse('model.err.gone');
    for (const d of list) {
      const p = pieces.find((x) => x.id === d.piece);
      if (!p) refuse('model.err.dr.pgone');
      for (const it of expandPiece(p, opts.copy ? { x: d.x, y: d.y, angle: 0, mirror: false } : d)) {
        const r = addDraftingIn(w, { ...it, view: d.view, level: levelOf(w, d) });
        outIds.push(...r.ids); for (const [g, id] of r.made) made.set(g, id);
      }
    }
    if (!opts.copy) w.dropProduct(list.map((d) => d.id));
    return { id: outIds[0] ?? null, ids: outIds, made };
  });
}
/** The level an item is contained in (its GlobalId). */
function levelOf(w, d) {
  const so = w.storeyOf().get(d.id);
  return so !== undefined && so !== null ? val(w.api.GetLine(w.mid, so, false).GlobalId) : null;
}
