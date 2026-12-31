/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wall-divide.js — Divide: one wall in several pieces at once, along its length (equal parts, or panels of a set length) or in
 * height (stacked courses of a set height). 0.14 MW.272. DOM-free; the plan functions are pure, the ops are model-ops.js op()s
 * (ONE undo step). Lengths are mm, 64-bit; nothing is rounded here.
 *
 *   dividePlan(length, { mode: 'count' | 'length', n, panel, remainder: 'start' | 'end' | 'both' | 'spread', gap }, openings)
 *       → { cuts: [s…], pieces: [{ s0, s1 }], moved: [index into cuts…], merged: n }
 *     count    n equal pieces; with a gap the pieces stay equal (the gaps are taken out of the length first)
 *     length   panel = the module from joint centre to joint centre (a gap takes half from each side of it); `remainder` says
 *              where the short piece goes; 'spread' makes all pieces equal and none longer than `panel`
 *     openings [{ offset, width }]: a cut that would pass through one moves to its nearer side plus CLEAR
 *     a piece no longer than MIN_PIECE is merged with its neighbour (merged counts the cuts that went)
 *   coursePlan(height, course, remainder: 'top' | 'bottom') → { courses: [{ z0, z1 }], merged }   z from the wall's base
 *   crossingOpenings(courses, openings: [{ z0, height }]) → the openings a course line would pass through
 *   divideWall(guid, spec) · courseWall(guid, spec) · rejoinPieces(guids, merge) → op
 *   The pieces are numbered in the wall's Mark (the IFC Tag the properties spreadsheet shows): "<mark>-1…" when the wall had a
 *   mark, else P1, P2… going on from the highest P number the walls already have.
 */
import { op, settleFor } from './model-ops.js';
import { readWalls, addWall, updateWall } from './model-walls.js';
import { readOpenings, updateOpening, readNiches, updateNiche } from './model-openings.js';
import { splitIn, rejoinWalls } from './wall-tools.js';
import { splitLine } from './line-elements.js';   // MW.271: Divide takes the other line elements through Split
import { wallLength, canRejoin, station, MIN_PART } from './walls/cut.js';
import { ids, val } from './ifc-util.js';
import { carryObjectUnits } from './object-units.js';   // 0.13 MU.3: units per object

export const CLEAR = 50;                       // how far a moved cut stands off the side of an opening
export const MIN_PIECE = MIN_PART + 0.5;       // Split refuses a part under MIN_PART; a piece this short or shorter is merged
export const MAX_PIECES = 200;
const EPS = 1e-6;
const fail = (key, extra) => { throw Object.assign(new Error(key), { key }, extra); };

/** The cut stations before openings and short pieces are looked at. */
function rawCuts(L, { mode = 'count', n = 2, panel = 0, remainder = 'end', gap = 0 }) {
  const out = [];
  let parts = null;
  if (mode === 'count') { if (!(Number.isInteger(n) && n >= 2)) fail('walls.err.div.count'); parts = n; }
  else {
    if (!(panel > MIN_PIECE)) fail('walls.err.div.length');
    if (L / panel > MAX_PIECES) fail('walls.err.div.many');
    if (remainder === 'spread') parts = Math.ceil(L / panel - 1e-9);
  }
  if (parts !== null) {
    if (parts > MAX_PIECES) fail('walls.err.div.many');
    const piece = (L - (parts - 1) * gap) / parts;
    if (parts > 1 && !(piece > MIN_PIECE)) fail('walls.err.div.short');
    for (let i = 1; i < parts; i++) out.push(i * (piece + gap) - gap / 2);
    return out;
  }
  const full = Math.floor(L / panel + 1e-9), rest = Math.max(0, L - full * panel);
  const first = rest <= EPS ? panel : remainder === 'start' ? rest : remainder === 'both' ? rest / 2 : panel;
  for (let k = 0; ; k++) { const s = first + k * panel; if (s >= L - EPS) break; out.push(s); }
  return out;
}

export function dividePlan(length, spec = {}, openings = []) {
  const L = Number(length), gap = Math.max(0, Number(spec.gap) || 0);
  let cuts = rawCuts(L, { ...spec, gap }).map((s) => ({ s, moved: false }));
  const half = gap / 2;
  // openings widened by the clearance and half the gap, overlapping ones as one stretch: a moved cut can land in no other opening
  const wide = openings.map((o) => [o.offset - CLEAR - half, o.offset + o.width + CLEAR + half]).sort((a, b) => a[0] - b[0]);
  const blocked = [];
  for (const [a, b] of wide) { const last = blocked[blocked.length - 1]; if (last && a < last[1]) last[1] = Math.max(last[1], b); else blocked.push([a, b]); }
  const through = (s) => openings.some((o) => s + half > o.offset + 0.5 && s - half < o.offset + o.width - 0.5);
  const inWall = (s) => s - half > MIN_PIECE && s + half < L - MIN_PIECE;
  let merged = 0;
  cuts = cuts.filter((c) => {
    if (!through(c.s)) return true;
    const [a, b] = blocked.find(([p, q]) => c.s > p && c.s < q);
    const to = (c.s - a <= b - c.s ? [a, b] : [b, a]).find(inWall);
    if (to === undefined) { merged++; return false; }
    c.s = to; c.moved = true;
    return true;
  }).sort((p, q) => p.s - q.s);
  // two cuts moved to the same side of a door are one cut; a piece too short is merged with its neighbour
  const len = (i) => (i === cuts.length ? L : cuts[i].s - half) - (i === 0 ? 0 : cuts[i - 1].s + half);
  for (let i = 0; i <= cuts.length && cuts.length;) {
    if (len(i) >= MIN_PIECE) { i++; continue; }
    // the cut that goes: the piece's end cut or its start cut, keeping one that was moved for an opening
    let drop = i === cuts.length ? i - 1 : i;
    if (i > 0 && i < cuts.length && cuts[i].moved && !cuts[i - 1].moved) drop = i - 1;
    cuts.splice(drop, 1); merged++; i = 0;
  }
  const pieces = [];
  for (let i = 0; i <= cuts.length; i++) pieces.push({ s0: i ? cuts[i - 1].s + half : 0, s1: i === cuts.length ? L : cuts[i].s - half });
  return { cuts: cuts.map((c) => c.s), pieces, moved: cuts.flatMap((c, i) => (c.moved ? [i] : [])), merged };
}

export function coursePlan(height, course, remainder = 'top') {
  const H = Number(height), c = Number(course);
  if (!(c > MIN_PIECE)) fail('walls.err.div.course');
  if (H / c > MAX_PIECES) fail('walls.err.div.many');
  const full = Math.floor(H / c + 1e-9), rest = Math.max(0, H - full * c);
  const lines = [];
  const first = remainder === 'bottom' && rest > EPS ? rest : c;
  for (let k = 0; ; k++) { const z = first + k * c; if (z >= H - EPS) break; lines.push(z); }
  let merged = 0;
  if (lines.length && H - lines[lines.length - 1] < MIN_PIECE) { lines.pop(); merged++; }
  if (lines.length && lines[0] < MIN_PIECE) { lines.shift(); merged++; }
  const at = [0, ...lines, H];
  return { courses: lines.length ? at.slice(1).map((z1, i) => ({ z0: at[i], z1 })) : [{ z0: 0, z1: H }], merged };
}
export const crossingOpenings = (courses, openings) => openings.filter((o) => courses.slice(1).some(({ z0 }) => o.z0 < z0 - 0.5 && o.z0 + o.height > z0 + 0.5));

// ------------------------------------------------------------------------------------------------------------------ the model
const wallOf = (w, guid) => readWalls(w).find((x) => x.guid === guid) || fail('model.err.nowall');
/** The doors, windows and niches of a wall (`height-wise` z0 is above the wall's own base). */
export function hostedOn(w, wall) {
  const walls = readWalls(w);
  const list = [...readOpenings(w, null, walls).filter((o) => o.wallGuid === wall.guid), ...readNiches(w, null, walls).filter((n) => n.wallGuid === wall.guid)];
  return list.map((o) => ({ guid: o.guid, kind: o.kind, name: o.mark || o.name || o.kind, offset: o.offset, width: o.width, height: o.height, sill: o.sill, z0: o.sill - wall.baseOffset }));
}
function setMark(w, guid, mark) {
  const l = w.touch(w.byGuid(guid));
  l.Tag = mark ? w.T('IFCIDENTIFIER', mark) : null;
  w.write(l);
}
function numberPieces(w, guids, base) {
  let n = 0;
  if (!base) {
    let list = [];
    try { list = ids(w.api, w.mid, 'IFCWALL', true); } catch (e) { list = ids(w.api, w.mid, 'IFCWALL'); }
    for (const id of list) { const m = String(val(w.api.GetLine(w.mid, id, false)?.Tag) || '').match(/^P(\d+)$/); if (m) n = Math.max(n, Number(m[1])); }
  }
  guids.forEach((g, i) => setMark(w, g, base ? base + '-' + (i + 1) : 'P' + (n + i + 1)));
}

/** Divide along the length: the same plan the card shows, cut from the far end back so the stations stay true. */
export function divideWall(guid, spec = {}) {
  return op((w) => {
    const wall = wallOf(w, guid), hosted = hostedOn(w, wall), gap = Math.max(0, Number(spec.gap) || 0);
    const plan = dividePlan(wallLength(wall), spec, hosted);
    if (!plan.cuts.length) fail('walls.err.div.nothing');
    const base = wall.mark || '';
    const later = [];
    for (let i = plan.cuts.length - 1; i >= 0; i--) {
      const r = splitIn(w, guid, { s: plan.cuts[i], gap, free: !!spec.free }, () => val(w.guid()));
      later.unshift(r.out[1].guid);
    }
    const parts = [guid, ...later];
    // niches are not doors: Split leaves them on the first part, so each goes to its own piece here
    for (const n of hosted.filter((h) => h.kind === 'niche')) {
      const i = plan.pieces.findIndex((p) => n.offset >= p.s0 - 0.5 && n.offset + n.width <= p.s1 + 0.5);
      if (i > 0) updateNiche(w, n.guid, { wall: parts[i], offset: n.offset - plan.pieces[i].s0 });
    }
    numberPieces(w, parts, base);
    settleFor(w, [wall.storey], parts);
    return { id: w.byGuid(guid), ids: parts.map((g) => w.byGuid(g)), made: new Map(later.map((g) => [g, w.byGuid(g)])), parts, plan };
  });
}

/** Divide in height: the wall becomes the bottom course; each course above is a wall of the same type on its own base offset. */
export function courseWall(guid, { course, remainder = 'top' } = {}) {
  return op((w) => {
    const wall = wallOf(w, guid);
    if (wall.shape || wall.half) fail('walls.err.div.shape');
    if (wall.stack) fail('stack.err.split');   // MW.823
    const plan = coursePlan(wall.height, course, remainder), C = plan.courses;
    if (C.length < 2) fail('walls.err.div.nothing');
    const hosted = hostedOn(w, wall), cross = crossingOpenings(C, hosted);
    if (cross.length) fail('walls.err.div.crosses', { fill: { names: cross.map((o) => o.name).join(', ') } });
    const guids = [guid];
    C.slice(1).forEach(({ z0, z1 }, i) => {
      const g = val(w.guid()), top = i === C.length - 2;   // the top course keeps following the level the wall went up to
      addWall(w, { storey: wall.storey, a: wall.a, b: wall.b, bulge: wall.bulge || 0, typeKey: wall.typeKey, baseOffset: wall.baseOffset + z0,
        topLevel: top ? wall.topLevel : '', topOffset: top ? wall.topOffset : 0, height: z1 - z0, extSide: wall.extSide, justification: wall.justification, joinOff: wall.joinOff, guid: g, ...(wall.ts ? { taper: { ts: wall.ts, te: wall.te, fix: wall.fix } } : {}) });   // FX.1069: a course keeps the taper
      guids.push(g);
    });
    for (const o of hosted) {
      const i = C.findIndex((c) => o.z0 >= c.z0 - 0.5 && o.z0 + o.height <= c.z1 + 0.5);
      if (i <= 0) continue;
      (o.kind === 'niche' ? updateNiche : updateOpening)(w, o.guid, { wall: guids[i], offset: o.offset, sill: o.sill });
    }
    carryObjectUnits(w, guids.slice(1).map((g) => [guid, g]));   // MU.3: each course keeps the wall's units
    updateWall(w, guid, { height: C[0].z1 }, { carryJoined: false });
    numberPieces(w, guids, wall.mark || '');
    settleFor(w, [wall.storey], guids);
    return { id: w.byGuid(guid), ids: guids.map((g) => w.byGuid(g)), made: new Map(guids.slice(1).map((g) => [g, w.byGuid(g)])), parts: guids, plan };
  });
}

/** The order the pieces rejoin in: the one nearest the start first, then each next one in line. null: they are not one wall. */
export function rejoinOrder(walls) {
  if (walls.length < 2) return null;
  const ref = walls[0], mid = (x) => station(ref, [(x.a[0] + x.b[0]) / 2, (x.a[1] + x.b[1]) / 2]).s;
  const list = walls.slice().sort((p, q) => mid(p) - mid(q));
  let one = list[0];
  for (const next of list.slice(1)) {
    if (next.storey !== one.storey || Math.abs((next.baseOffset || 0) - (one.baseOffset || 0)) > 0.5 || Math.abs((next.height || 0) - (one.height || 0)) > 0.5) return null;
    const r = canRejoin(one, next);
    if (!r) return null;
    one = { ...one, ...r };
  }
  return list;
}

/** Rejoin all: the pieces back into one wall (rejoinWalls, one after another, as one undo step). `merge` = mergeJournals. */
export function rejoinPieces(guids, merge) {
  let steps = null, marks = null;
  return (editor) => {
    if (!steps) {
      let order = null, found = [];
      op((w) => { const all = readWalls(w); found = guids.map((g) => all.find((x) => x.guid === g)).filter(Boolean); order = found.length === guids.length ? rejoinOrder(found) : null; return { id: null, ids: [] }; })(editor);
      if (!order) fail('walls.err.rejoin');
      const have = order.map((x) => x.mark || ''), stem = have[0].match(/^(.+)-\d+$/)?.[1];
      // numbers Divide gave go away again; a wall's own mark comes back
      const mark = have.every((m) => /^P\d+$/.test(m)) ? '' : stem && have.every((m) => m.startsWith(stem + '-')) ? stem : null;
      steps = order.slice(1).map((x) => rejoinWalls(order[0].guid, x.guid));
      if (mark !== null) steps.push(marks = op((w) => { setMark(w, order[0].guid, mark); return { id: w.byGuid(order[0].guid), ids: [w.byGuid(order[0].guid)] }; }));
    }
    let journal = null, r = null;
    for (const s of steps) { r = s(editor); journal = merge(journal, r.journal); }
    return { ...r, journal };
  };
}

// ------------------------------------------------------------------------------------------------------------ other line elements
/** Length of a line element along its path (a run's slope counts), the s that Split takes. */
export function pathLength(el) {
  const P = el.pts && el.pts.length > 1 ? el.pts : [el.a, el.b];
  let L = 0;
  for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], (P[i][2] || 0) - (P[i - 1][2] || 0));
  return L;
}
/** The plan point s along the element's path (for the cut marks). */
export function pointAlong(el, s) {
  const P = el.pts && el.pts.length > 1 ? el.pts : [el.a, el.b];
  let rest = s;
  for (let i = 1; i < P.length; i++) {
    const d = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], (P[i][2] || 0) - (P[i - 1][2] || 0));
    if (rest <= d || i === P.length - 1) { const t = d ? Math.min(1, rest / d) : 0; return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t]; }
    rest -= d;
  }
  return P[0];
}
/** Divide a beam, run, railing or other line element: no openings, no gap (Split has none for these), each cut by Split from
 *  the far end back, ONE undo step. `merge` = mergeJournals. */
export function divideLine(el, spec = {}, merge) {
  let steps = null;
  return (editor) => {
    if (!steps) {
      const plan = dividePlan(pathLength(el), { ...spec, gap: 0 }, []);
      if (!plan.cuts.length) fail('walls.err.div.nothing');
      steps = plan.cuts.slice().reverse().map((s) => splitLine(el, s));
    }
    let journal = null, r = null;
    for (const st of steps) { r = st(editor); journal = merge(journal, r.journal); }
    return { ...r, journal };
  };
}
