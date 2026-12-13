/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drafting-pieces.js — detail pieces (MW.562 lane 2): a small drawing (a stud, a brick, a timber section) kept once in the project
 * and placed again and again in any plan, ceiling plan, callout or drafting view. No DOM: node bin/test-bimcraft.mjs --drafting-views.
 *
 * Kept on the project in the property set CadCraft_DraftPieces, one IfcText per piece ("piece-<n>"): JSON { v: 1, name, base: [x, y],
 * items: [{ kind: 'lines' | 'arc' | 'circle' | 'hatch' | 'mask', pts, closed, holes, center, radius, a0, a1, pattern, scale, edge }] }
 * in the order they draw (hatch and masks keep it). A file with no piece has no such set; an older version ignores it.
 * A placed piece is ONE IfcAnnotation of the view (drafting.js kind 'piece': Piece, X, Y, Angle, Mirror in CadCraft_Drafting); its
 * shape in the file is the piece's curves (arcs as short chords, hatch and masks as outlines) for other programs; an older version
 * draws no piece, or only part of it.
 *
 *   readPieces(w) → [{ id, name, base, items }]          expandPiece(piece, { x, y, angle, mirror }) → items placed (plain data)
 *   savePiece({ name, base, items, id? }) → op ({ piece, replaced })   a name already there (any case) replaces that piece's items:
 *       every place follows
 *   placePiece({ piece, view, level, at, angle, mirror }) → op ({ guid })
 *   explodePiece(guids) → op ({ made })     the placed piece becomes its plain items, in place, in their order
 *   plainItems(w, guids) → the items to save: the picked drafting items (a placed piece in the selection is expanded)
 *   Errors: model.err.dr.pname, model.err.dr.pgone, model.err.dr.pempty, model.err.dr.piece
 */
import { op } from './model-ops.js';
import { ids, val } from './ifc-util.js';
import { readDrafting, addDraftingIn, pieceHook, arcPoints } from './drafting.js';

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
const KINDS = ['lines', 'arc', 'circle', 'hatch', 'mask'];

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
  o.pts = (it.pts || []).map(pt).filter(Boolean);
  if (o.pts.length < 2) return null;
  if (it.kind === 'lines') { o.closed = !!it.closed; return o; }
  if (o.pts.length < 3) return null;
  o.holes = (it.holes || []).map((h) => (h || []).map(pt).filter(Boolean)).filter((h) => h.length >= 3);
  if (it.kind === 'hatch') { o.pattern = String(it.pattern || 'diagonal'); o.scale = Number(it.scale) > 0 ? +it.scale : 1; } else o.edge = it.edge !== false;
  return o;
}

export function readPieces(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, PIECE_PSET), out = [];
  for (const [id, v] of Object.entries(ps || {})) {
    const d = ID_RE.test(id) ? json(v) : null, name = d ? cleanName(d.name) : '', base = d ? pt(d.base) : null;
    if (!name || !base) continue;
    out.push({ id, name, base, items: (Array.isArray(d.items) ? d.items : []).slice(0, MAX_ITEMS).map(cleanItem).filter(Boolean) });
    if (out.length >= MAX_PIECES) break;
  }
  return out.sort((a, b) => num(a.id) - num(b.id));
}
const write = (w, p) => w.upsertPset(project(w), PIECE_PSET, [[p.id, 'IFCTEXT', JSON.stringify({ v: 1, name: p.name, base: p.base, items: p.items })]]);
function nextId(w) {
  const ps = w.readPset(project(w), PIECE_PSET) || {};
  let n = 1;
  while (Object.prototype.hasOwnProperty.call(ps, 'piece-' + n)) n++;
  return 'piece-' + n;
}

/** The piece placed: base point to (x, y), mirrored (left to right about the vertical through the base) then turned counter-clockwise. */
export function expandPiece(piece, at) {
  const [bx, by] = piece.base, ang = (Number(at.angle) || 0) * D2R, ca = Math.cos(ang), sa = Math.sin(ang), m = at.mirror ? -1 : 1;
  const tf = (p) => { const lx = (p[0] - bx) * m, ly = p[1] - by; return [at.x + lx * ca - ly * sa, at.y + lx * sa + ly * ca]; };
  const turn = (a) => a + (Number(at.angle) || 0);
  return piece.items.map((it) => {
    const o = { ...it };
    if (it.pts) { o.pts = it.pts.map(tf); if (it.holes) o.holes = it.holes.map((h) => h.map(tf)); }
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
    else { out.push([...it.pts, it.pts[0]]); for (const h of it.holes || []) out.push([...h, h[0]]); }
  }
  return out;
}
pieceHook.shape = (w, d) => {
  const piece = readPieces(w).find((p) => p.id === d.piece);
  return piece ? curves(expandPiece(piece, d), arcPoints) : [];
};

/** Plain data for one drafting item read by readDrafting (what a piece keeps of it). */
const itemOf = (d) => cleanItem({ kind: d.kind, pts: d.pts, closed: d.closed, holes: d.holes, center: d.center, radius: d.radius, a0: d.a0, a1: d.a1, pattern: d.pattern, scale: d.scale, edge: d.edge });
/** The picked drafting items as plain items in their order; a placed piece among them is expanded. */
export function plainItems(w, guids) {
  const set = new Set(guids), pieces = readPieces(w), out = [];
  for (const d of readDrafting(w)) {
    if (!set.has(d.guid)) continue;
    if (d.kind === 'piece') { const p = pieces.find((x) => x.id === d.piece); if (p) out.push(...expandPiece(p, d)); } else { const it = itemOf(d); if (it) out.push(it); }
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
    write(w, p);
    // the places follow: their shape in the file is written again
    for (const d of readDrafting(w)) if (d.kind === 'piece' && d.piece === p.id) reshape(w, d);
    return { id: null, ids: [], piece: p.id, replaced: !!old };
  });
}
function reshape(w, d) {
  const lines = (pieceHook.shape(w, d) || []).filter((l) => l.length >= 2).slice(0, 4000);
  if (lines.length) w.setShape(d.id, [w.rep('foot', 'Annotation', 'GeometricCurveSet', [w.make('IFCGEOMETRICCURVESET', lines.map((l) => w.H(w.polyline2(l, false))))])]);
}

export function placePiece(spec) {
  return op((w) => {
    if (!readPieces(w).some((p) => p.id === spec?.piece)) refuse('model.err.dr.pgone');
    const at = pt(spec.at);
    if (!at) refuse('model.err.dr.piece');
    return addDraftingIn(w, { kind: 'piece', piece: spec.piece, view: spec.view, level: spec.level, x: at[0], y: at[1], angle: spec.angle || 0, mirror: !!spec.mirror });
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
