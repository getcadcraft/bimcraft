/* SPDX-License-Identifier: Apache-2.0 */
/**
 * comforts-views.js — interior elevations of a room and the notes elevations and sections carry (0.6 round 2, DC.58 gap,
 * session bim-comforts_PART_2): dimensions, level marks and tags for doors, windows and placed library items. No DOM, no
 * three.js: bin/test-bimcraft.mjs --comforts runs it on models it loads in Node. Built on res-views.js (projectView).
 *
 *   ROOM_SIDES ['north', 'east', 'south', 'west'] · LOOK (side → the way the view looks, plan axes)
 *   interiorView(elements, room, side, { height, depth? }) → a projectView result framed on the room (floor to `height`, wall to
 *        wall) + { side, frame: { x0, x1, y0, y1 }, ground: true, dir, d0, d1 }; elements from res-views.js modelTriangles in the
 *        room's storey plan (z up from its floor). The view cuts through the room's middle (the side walls, floor and ceiling
 *        come out as cut poché round the frame) and looks at the wall on `side`, past its face by 50 mm only.
 *   noteItems(notes, P, k) → sheet items (res-sheets.js item shapes) for the notes, P = view mm → sheet mm, k = sheet mm per view mm
 *   viewItems(view, P) → sheet items for a view's cuts (filled, outlined) and lines (thin)
 *   interiorSheet(room, views, { paper, units, project, date, notes }) → { number, title, items } — one sheet, the room's four
 *        walls two by two at one scale (the largest that fits), each with its notes: res-sheets.js sheetSvg / setPdf draw it
 *   viewNotes(view, ctx) → [note]   in view coordinates (x along the view's right, y = z):
 *        { t: 'dim', a: [x, y], b: [x, y], off (mm on paper, + = above / left), text }
 *        { t: 'level', y, x0, x1, name, text }    a level mark: the line and its name and height at the right end
 *        { t: 'flood', y, x0, x1, text }   MW.577: a flood line (ctx.floods = model-site-limits.js readLimits floods; elevations and sections)
 *        { t: 'tag', x, y, s, shape: 'hex' | 'box' | 'circle' | 'pill', s2? }   a door / window mark (D1, W3) or a library item's number;
 *            s2 = a second line under the mark (size, type or a property: tag-style.js), drawn in a second tier
 *      ctx { kind: 'elevation' | 'section' | 'interior', dir, levels: [{ name, elevation }] (mm, the view's z = elevation − base),
 *            base (the view's z 0 as an elevation), openings: [{ mark, kind, at: [x, y] (plan), z0, z1, face: [nx, ny] (outward) }],
 *            items: [{ tag, at: [x, y], z }], fmt(mm) → text, d0, d1 (depth range for interiors),
 *            alt (0.13 MU.2): the second unit the dimensions and level marks carry in brackets (dim-alt.js); such a note has `alt` too
 *            niches: nicheFacts(…) (interiors: { t: 'niche', x0, x1, y0, y1 } for each niche in a face the view looks at) }
 *
 * What each kind gets: an exterior elevation — level marks on the right, the overall width under the ground line, the heights
 * between levels on the left, a tag on each door and window on a wall facing the viewer; a section — level marks and heights
 * between them; an interior elevation — the room's width under it, its height beside it, and tags on the doors, windows and
 * library items (cabinets, fixtures) in front of the wall it looks at.
 */
import { activeEnds, endShape, dashFor } from './dim-ends.js';   // MW.1687
import { headItems } from './anno-heads.js';   // MW.698
import { floodLines } from './model-site-limits.js';   // MW.577
import { projectView } from './res-views.js';
import { cutFaceItems } from './wall-section-graphics.js';
import { PAPERS, scaleFor } from './res-sheets.js';   // read only: the papers and scales every sheet uses
import { t as tr } from './i18n.js';
import { markItems } from './elev-mark-items.js';   // MW.712
import { annoPt, annoK } from './anno-scale-bim.js';   // 0.10 BK.10: notes on elevations and sections sized by the same rule as the plan's
import { tagStyle, secondText, tagProps, tagHead } from './tag-style.js';
import { lenMark } from './display-units.js';   // 0.13 MU.3: an element's own units
import { withAlt, withoutAlt, wordsIn, sayOnce } from './dim-alt.js';   // 0.13 MU.2: the second unit in brackets
import { advance } from './font.js';
import { fillTagFields, tagWords } from './anno-symbols.js';   // MW.748   // MW.47: the project's door and window tag shapes and second line
import { dot2 as dot } from './geom-vec.js';   // shared helpers (0.11 PERF.74; tools/perf/util-copies.mjs)

export const ROOM_SIDES = ['north', 'east', 'south', 'west'];
export const FLOOD_INK = '#1d5fa8';   // MW.577
/** An interior elevation is named for the wall it shows: the north one looks north. */
export const LOOK = { north: [0, 1], east: [1, 0], south: [0, -1], west: [-1, 0] };

function middle(poly) {
  // the middle of the room's box (the cut runs through it): robust for L-shaped rooms too
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of poly) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  return [(x0 + x1) / 2, (y0 + y1) / 2];
}

/** One wall of a room, seen from inside it. room = { poly (plan, the room's inside outline), name }. */
export function interiorView(elements, room, side, { height = 2438.4, past = 50, res = 1400 } = {}) {
  const dir = LOOK[side], right = [dir[1], -dir[0]];
  if (!dir || !room?.poly?.length) return { lines: [], cuts: [], bounds: null, n: 0 };
  const xs = room.poly.map((p) => dot(p, right)), ds = room.poly.map((p) => dot(p, dir));
  const o = middle(room.poly), d0 = dot(o, dir), d1 = Math.max(...ds) + past;
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  // wall to wall and floor to ceiling, with room for the cut walls, the floor and the ceiling round it
  const box = { x0: x0 - 400, x1: x1 + 400, y0: -350, y1: height + 350 };
  const v = projectView(elements, { dir, cut: { o }, far: d1 - d0, box, res });
  return { ...v, side, dir, d0, d1, frame: { x0, x1, y0: 0, y1: height }, ground: true, room: room.name || '', poly: room.poly };
}

/** The tag note of a door or window: its shape and second line come from the project's tag style (ctx.style, else tag-style.js). */
export function openingTag(o, x, y, ctx) {
  const all = ctx.style || tagStyle(), st = o.kind === 'door' ? all.door : all.window;
  const note = { t: 'tag', x, y, s: o.mark, shape: st.shape, of: o.kind };   // of: MW.222, the symbol legend
  const s2 = secondText({ width: o.width, height: o.height, sill: o.sill ?? o.z0, mark: o.mark, typeName: o.typeName, ownUnits: o.ownUnits, props: o.props || (o.guid ? tagProps(o.guid) : null) }, st, ctx.unit || 'mm');
  if (s2) note.s2 = s2;
  const head = ctx.heads ? ctx.heads[o.kind] : st.head ? tagHead(o.kind) : null;   // MW.748: your own tag head
  if (head) note.head = fillTagFields(head, tagWords(o, s2, ctx.unit || 'mm'));
  return note;
}

/** The notes a view carries (see the header). Never throws on what it can't place: it leaves that note out. */
export function viewNotes(view, ctx = {}) {
  const out = [], b = view?.bounds;
  if (!b) return out;
  const fmt = ctx.fmt || ((mm) => String(Math.round(mm)));
  const dir = ctx.dir || view.dir, right = [dir[1], -dir[0]];
  const X = (p) => dot(p, right);
  const base = ctx.base || 0;
  const two = withAlt(fmt, ctx.alt), alt = ctx.alt ? { alt: ctx.alt } : {};   // 0.13 MU.2
  if (ctx.kind === 'interior') {
    const f = view.frame;
    // 0.13 MU.3: a room with units of its own (ctx.roomUnits) says its elevation's width and height in them
    const room = withAlt(ctx.roomUnits && ctx.roomUnits !== ctx.unit ? (mm) => lenMark(mm, ctx.roomUnits) : fmt, ctx.alt);
    if (f && f.x1 - f.x0 > 1) out.push({ t: 'dim', a: [f.x0, f.y0], b: [f.x1, f.y0], off: -8, text: room(f.x1 - f.x0), ...alt });
    if (f && f.y1 - f.y0 > 1) out.push({ t: 'dim', a: [f.x0, f.y0], b: [f.x0, f.y1], off: 8, text: room(f.y1 - f.y0), ...alt });
    sayOnce(out);
    const inRange = (p, past = 1) => { const d = dot(p, dir); return d >= (ctx.d0 ?? view.d0) - 1 && d <= (ctx.d1 ?? view.d1) + past; };
    for (const o of ctx.openings || []) {
      // a door or window in the wall it looks at (its centre line lies inside that wall: up to a wall's thickness past its face)
      if (!o.mark || !inRange(o.at, 400) || (o.face && dot(o.face, dir) > -0.5 && dot(o.face, dir) < 0.5)) continue;
      const x = X(o.at);
      if (x < f.x0 - 1 || x > f.x1 + 1) continue;
      out.push(openingTag(o, x, (o.z0 + o.z1) / 2, ctx));
    }
    // MW.46: a niche in a face of this room that the view looks at (one on the far face of that wall belongs to the room behind it)
    for (const n of ctx.niches || []) {
      if (dot(n.face, dir) > -0.7 || !insideRoom(view.poly, n.front) || dot(n.front, dir) < (ctx.d0 ?? view.d0) - 1) continue;
      const a = X(n.a), c = X(n.b);
      out.push({ t: 'niche', x0: Math.min(a, c), x1: Math.max(a, c), y0: n.z0, y1: n.z1 });
    }
    for (const it of ctx.items || []) {
      if (!it.tag || !inRange(it.at)) continue;
      const x = X(it.at);
      if (x < f.x0 - 1 || x > f.x1 + 1) continue;
      out.push({ t: 'tag', x, y: Math.max(150, (it.z || 0) + (it.h || 900) / 2), s: String(it.tag), shape: 'circle' });
    }
    return out;
  }
  // elevations and sections: the levels that fall in the view
  const lv = (ctx.levels || []).map((l) => ({ ...l, y: l.elevation - base })).filter((l) => l.y >= b.y0 - 1 && l.y <= b.y1 + 600).sort((p, q) => p.y - q.y);
  const xr = b.x1 + 600;
  for (const l of lv) out.push({ t: 'level', y: l.y, x0: b.x0 - 300, x1: xr, name: l.name, text: two(l.elevation), ...alt, ...(l.head ? { head: l.head } : {}) });
  // MW.577: the site's flood lines (ctx.floods: the flood records, none when the view hides them). A crop cuts them off like anything
  // else; one further than 100 m from what the view shows is left out, so a mistyped figure cannot shrink the drawing to nothing
  const far = view.crop ? 1 : 1e5;
  for (const f of floodLines(ctx.floods, base)) if (f.y >= b.y0 - far && f.y <= b.y1 + far) out.push({ t: 'flood', y: f.y, x0: b.x0 - 300, x1: xr, text: tr(f.free ? 'site.sl.line.free' : 'site.sl.line', { name: f.name || tr('site.sl.flood'), height: fmt(f.level) }) });
  for (let i = 0; i + 1 < lv.length; i++) if (lv[i + 1].y - lv[i].y > 1) out.push({ t: 'dim', a: [b.x0, lv[i].y], b: [b.x0, lv[i + 1].y], off: 12, text: two(lv[i + 1].y - lv[i].y), ...alt });
  if (ctx.kind === 'elevation') {
    // the building's width (its walls, not the ground round it), under the ground line
    const w = ctx.width || (view.content || b);
    if (w.x1 - w.x0 > 1) out.push({ t: 'dim', a: [w.x0, b.y0], b: [w.x1, b.y0], off: -10, text: two(w.x1 - w.x0), ...alt });
    for (const o of ctx.openings || []) {
      // tags only on the walls that face the viewer (an elevation shows those)
      if (!o.mark || !o.face || dot(o.face, dir) > -0.7) continue;
      out.push(openingTag(o, X(o.at), (o.z0 + o.z1) / 2, ctx));
    }
  }
  return out;
}

/** The plan facts viewNotes needs about doors and windows, from model-ops.js snapshotModel openings and their walls. */
export function openingFacts(openings, walls, geom) {
  const out = [];
  for (const o of openings || []) {
    const w = (walls || []).find((x) => x.id === o.wall);
    if (!w) continue;
    const g = geom(w), s = o.offset + o.width / 2, at = g.at(s, 0), n = g.normal(s);
    const ext = w.extSide === 'right' ? -1 : 1;   // the wall's outside: its left (+n) or its right
    out.push({ guid: o.guid, width: o.width, height: o.height, typeName: o.typeName || '', mark: o.mark, kind: o.kind, at, z0: o.sill, z1: o.sill + o.height, face: [n[0] * ext, n[1] * ext], storey: w.storey, wall: w.guid, base: w.baseOffset || 0, ...(o.ownUnits ? { ownUnits: o.ownUnits } : {}) });
  }
  return out;
}

/** MW.46: what viewNotes needs about niches (model-ops.js snapshotModel niches): the ends on the niched face (a, b), the way that
 *  face looks, a point just in front of its middle (which room it is in) and its heights. */
export function nicheFacts(niches, walls, geom) {
  const out = [];
  for (const n of niches || []) {
    const w = (walls || []).find((x) => x.id === n.wall);
    if (!w) continue;
    const g = geom(w), s = n.face === 'right' ? -1 : 1, across = s * w.t / 2, mid = n.offset + n.width / 2, nn = g.normal(mid);
    const m = g.at(mid, across);
    out.push({ a: g.at(n.offset, across), b: g.at(n.offset + n.width, across), face: [nn[0] * s, nn[1] * s], front: [m[0] + nn[0] * s * 5, m[1] + nn[1] * s * 5], z0: n.sill, z1: n.sill + n.height, storey: w.storey });
  }
  return out;
}
function insideRoom(poly, p) {
  let inside = false;
  for (let i = 0, j = (poly?.length || 0) - 1; i < (poly?.length || 0); j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < a[0] + (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1])) inside = !inside;
  }
  return inside;
}
const NICHE_INSET = 0.8;   // paper mm: the thin second line that makes the outline read as a recess

// ------------------------------------------------------------------------------------------------------------ on paper
/** Sheet items for a view's drawing: what it cuts filled grey with a heavy outline, what it sees as thin lines. */
export function viewItems(view, P) {
  const out = [];
  for (const l of view.lines || []) out.push({ t: 'line', pts: [P([l[0], l[1]]), P([l[2], l[3]])], w: 0.18, g: 0 });
  for (const c of view.cuts || []) for (const it of cutFaceItems(c,P)) out.push(it);   // #1995: a loop, not push(...a): a view of a big model has more items than a call takes arguments ("Maximum call stack size exceeded")
  return out;
}
// ------------------------------------------------------------------------------------------------------------- tag shapes
const PT_MM = 25.4 / 72, CHAR_W = 0.62;   // a point in mm; the width of a (bold) character in em, a little over what we draw so text stays inside
const textW = (s, pt) => String(s).length * CHAR_W * pt * PT_MM;
/** The outline (closed point list, paper mm) of a tag: half width a, half height b round c; a circle and a hexagon by radius. */
function shapePts(shape, c, a, b) {
  const pts = [];
  if (shape === 'circle' || shape === 'hex') {
    const sides = shape === 'hex' ? 6 : 24, R = shape === 'hex' ? Math.max(b * 2 / Math.sqrt(3), a + b / Math.sqrt(3)) : Math.hypot(a, b);
    for (let i = 0; i <= sides; i++) { const an = i / sides * Math.PI * 2; pts.push([c[0] + R * Math.cos(an), c[1] + R * Math.sin(an)]); }
  } else if (shape === 'pill') {
    const cx = Math.max(0, a - b);   // the straight part runs from c-cx to c+cx, a half circle of radius b at each end
    for (let i = 0; i <= 12; i++) { const an = -Math.PI / 2 + i / 12 * Math.PI; pts.push([c[0] + cx + b * Math.cos(an), c[1] + b * Math.sin(an)]); }
    for (let i = 0; i <= 12; i++) { const an = Math.PI / 2 + i / 12 * Math.PI; pts.push([c[0] - cx + b * Math.cos(an), c[1] + b * Math.sin(an)]); }
    pts.push(pts[0]);
  } else pts.push([c[0] - a, c[1] - b], [c[0] + a, c[1] - b], [c[0] + a, c[1] + b], [c[0] - a, c[1] + b], [c[0] - a, c[1] - b]);
  return pts;
}
/** Where a horizontal line at height y crosses a closed outline: [left, right]. */
function chord(pts, y) {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i + 1 < pts.length; i++) {
    const p = pts[i], q = pts[i + 1];
    if ((p[1] - y) * (q[1] - y) > 0 || p[1] === q[1]) continue;
    const x = p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]);
    lo = Math.min(lo, x); hi = Math.max(hi, x);
  }
  return lo <= hi ? [lo, hi] : null;
}
const MAX_SECOND = 24;   // the widest a second line gets, in tag units (annoK('tag') paper mm)
/** A tag as sheet items: the mark in its shape; with n.s2 two tiers (mark, a thin rule, the second line smaller). The shape grows to
 *  hold both; the second line shrinks (down to 45 % of the mark's size) and then is cut with an ellipsis, so it never leaves the shape. */
export function tagItems(n, P) {
  if (n.head) return headItems(n.head, P([n.x, n.y]), [0, 1], {}, { centered: true });   // MW.748
  const tk = annoK('tag'), c = P([n.x, n.y]), s = String(n.s), long = s.length > 2;
  const r = (long ? 2.8 : 2.2) * tk, pt1 = annoPt('tag') * (long ? 4.5 : 5.5) / 6.5, mm1 = pt1 * PT_MM;
  const shape = TAG_SET.has(n.shape) ? n.shape : 'circle';
  const w1 = textW(s, pt1);
  if (!n.s2) {
    let pts;
    if (shape === 'pill') pts = shapePts('pill', c, Math.max(r, w1 / 2 + r * 0.6), r);
    else if (shape === 'box') pts = shapePts('box', c, r, r);
    else if (shape === 'hex') { pts = []; for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI * 2; pts.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); } }
    else { pts = []; for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI * 2; pts.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); } }
    return [{ t: 'fill', polys: [pts], g: 1 }, { t: 'line', pts, w: 0.2, g: 0 }, { t: 'text', s, x: c[0], y: c[1] - 0.9 * tk, size: pt1, bold: true }];
  }
  // two tiers
  let pt2 = pt1 * 0.7, s2 = String(n.s2);
  const maxW = MAX_SECOND * tk;
  if (textW(s2, pt2) > maxW) pt2 = Math.max(pt1 * 0.45, pt2 * maxW / textW(s2, pt2));
  if (textW(s2, pt2) > maxW) {
    const keep = Math.max(1, Math.floor(maxW / (CHAR_W * pt2 * PT_MM)) - 1);
    s2 = s2.slice(0, keep).trimEnd() + '…';
  }
  const mm2 = pt2 * PT_MM, h1 = mm1 * 1.15, h2 = mm2 * 1.15, gap = 0.3 * tk, Hc = h1 + h2 + 2 * gap;
  const a = Math.max(r, Math.max(w1, textW(s2, pt2)) / 2 + 0.5 * tk), b = Math.max(r, Hc / 2 + 0.3 * tk);
  const pts = shapePts(shape, c, a, b), top = c[1] + Hc / 2;
  const yMark = top - h1 / 2, yRule = top - h1 - gap, y2 = yRule - gap - h2 / 2;
  const out = [{ t: 'fill', polys: [pts], g: 1 }, { t: 'line', pts, w: 0.2, g: 0 }];
  const ch = chord(pts, yRule);
  if (ch) out.push({ t: 'line', pts: [[ch[0], yRule], [ch[1], yRule]], w: 0.1, g: 0 });
  out.push({ t: 'text', s, x: c[0], y: yMark - 0.46 * mm1, size: pt1, bold: true }, { t: 'text', s: s2, x: c[0], y: y2 - 0.46 * mm2, size: pt2 });
  return out;
}
const TAG_SET = new Set(['box', 'circle', 'hex', 'pill']);

/** Sheet items for notes: dimensions (a line with ticks and its text, `off` mm of paper out from what it measures), level marks
 *  (a dash-dot line, a small triangle and the level's name and height at its right end, a second unit on a line of its own) and tags (the mark in a box, a hexagon or a
 *  circle). Text is 6 pt, as the plan's dimensions. */
export function noteItems(notes, P, k) {
  const out = [];
  for (const n of notes || []) {
    if (n.t === 'match') {   // MW.701: where two dependent elevations or sections meet, just inside the part drawn
      const k2 = n.axis, step = (p, mm) => { const q = p.slice(); q[k2] += mm; return q; };
      const a = step(P(n.a), n.side * 0.4), b = step(P(n.b), n.side * 0.4);
      out.push({ t: 'line', pts: [a, b], w: 0.5, g: 0, dash: dashFor('center', [8, 2, 1, 2]), lk: 'center' });
      const mid = step([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], (n.side || 1) * 3);
      out.push({ t: 'text', s: n.text, x: mid[0], y: mid[1], size: annoPt('text'), rot: k2 === 0 ? Math.PI / 2 : 0 });
    } else if (n.t === 'dim') {
      const A0 = P(n.a), B0 = P(n.b), L = Math.hypot(B0[0] - A0[0], B0[1] - A0[1]);
      if (L < 0.5) continue;
      const u = [(B0[0] - A0[0]) / L, (B0[1] - A0[1]) / L], nn = [-u[1], u[0]], off = n.off || 0;
      const A = [A0[0] + nn[0] * off, A0[1] + nn[1] * off], B = [B0[0] + nn[0] * off, B0[1] + nn[1] * off];
      out.push({ t: 'line', pts: [A0, A], w: 0.1, g: 0.3 }, { t: 'line', pts: [B0, B], w: 0.1, g: 0.3 }, { t: 'line', pts: [A, B], w: 0.13, g: 0, lk: 'dim' });
      const ends = activeEnds();   // MW.1687: ticks stay the 0.9 mm stroke of these notes until a project changes them
      for (const [i, q] of [A, B].entries()) {
        const sh = endShape(ends.kind, ends.kind === 'tick' ? ends.size * 0.9 : ends.size, q, u, nn, i ? -1 : 1, 1);
        for (const l of sh.lines) out.push({ t: 'line', pts: l, w: 0.18, g: 0 });
        if (sh.fills.length) out.push({ t: 'fill', polys: sh.fills, g: 0 });
      }
      let rot = Math.atan2(u[1], u[0]);
      if (rot > Math.PI / 2 + 1e-9 || rot <= -Math.PI / 2) rot += Math.PI;
      const mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
      const dg = 0.9 * annoK('dimension');
      const words = wordsIn(n, (s) => advance(s) / 1000 * annoPt('dimension') * PT_MM * 1.1, L);   // MU.2: the first unit alone where both do not fit
      out.push({ t: 'text', s: words, x: mid[0] - Math.sin(rot) * dg, y: mid[1] + Math.cos(rot) * dg, size: annoPt('dimension'), rot });
    } else if (n.t === 'flood') {   // MW.577: a long dashed line in blue, its words above the right end (the level heads stand past it)
      const a = P([n.x0, n.y]), b = P([n.x1, n.y]);
      out.push({ t: 'line', pts: [a, b], w: 0.25, g: 0, color: FLOOD_INK, dash: dashFor('flood', [3, 1.5]), lk: 'flood' });
      out.push({ t: 'text', s: n.text, x: b[0] - 1, y: b[1] + 0.8, size: annoPt('text'), align: 'right', color: FLOOD_INK });
    } else if (n.t === 'level') {
      const a = P([n.x0, n.y]), b = P([n.x1, n.y]);
      out.push({ t: 'line', pts: [a, b], w: 0.13, g: 0.25, dash: dashFor('level', [4, 0.8, 0.6, 0.8]), lk: 'level' });
      const first = n.alt ? withoutAlt(n.text) : n.text;   // MU.2: a head of the project's own has room for one figure
      if (n.head) {   // MW.698: the level type's heads; 'builtin' at the right end is the triangle and words below
        const fields = { Label: n.name, Elevation: first };
        if (typeof n.head.start === 'object') out.push(...headItems(n.head.start, a, [-1, 0], fields));
        if (typeof n.head.end === 'object') out.push(...headItems(n.head.end, b, [1, 0], fields));
        if (n.head.end !== 'builtin') continue;
      }
      out.push({ t: 'fill', polys: [[[b[0], b[1]], [b[0] - 1.2, b[1] + 1.8], [b[0] + 1.2, b[1] + 1.8]]], g: 0 });
      out.push({ t: 'text', s: n.name, x: b[0] + 2, y: b[1] + 0.8, size: annoPt('tag'), align: 'left', bold: true }, { t: 'text', s: first, x: b[0] + 2, y: b[1] - 2.2 * annoK('text'), size: annoPt('text'), align: 'left' });
      if (first !== n.text) out.push({ t: 'text', s: n.text.slice(first.length + 1), x: b[0] + 2, y: b[1] - 4.8 * annoK('text'), size: annoPt('text'), align: 'left' });
    } else if (n.t === 'station') {   // MW.762: a station of an unrolled elevation, written upright under its mark
      const q = P([n.x, n.y]), size = annoPt('text');
      out.push({ t: 'text', s: n.text, x: q[0] + size * 0.18, y: q[1] - String(n.text).length * size * 0.1 - 0.5, size, rot: Math.PI / 2 });
    } else if (n.t === 'text') {   // 0.9 SU.1123: a note written in the elevation or section view (elev-edit.js)
      const q = P([n.x, n.y]);
      String(n.s).split('\n').slice(0, 8).forEach((line, i) => out.push({ t: 'text', s: line, x: q[0], y: q[1] - i * 3 * annoK('text'), size: annoPt('text') * 6.5 / 6, align: 'left' }));
    } else if (n.t === 'niche') {   // MW.46: the outline on the wall face and a thin line set in from it
      const a = P([n.x0, n.y0]), c = P([n.x1, n.y1]);
      const x0 = Math.min(a[0], c[0]), x1 = Math.max(a[0], c[0]), y0 = Math.min(a[1], c[1]), y1 = Math.max(a[1], c[1]);
      const box = (d) => [[x0 + d, y0 + d], [x1 - d, y0 + d], [x1 - d, y1 - d], [x0 + d, y1 - d], [x0 + d, y0 + d]];
      out.push({ t: 'line', pts: box(0), w: 0.25, g: 0 }, { t: 'line', pts: box(Math.min(NICHE_INSET, (x1 - x0) / 4, (y1 - y0) / 4)), w: 0.1, g: 0.3 });
    } else if (n.t === 'symbol') {   // MW.748: an annotation symbol placed in this elevation or section (anno-symbols.js)
      out.push(...headItems(n.head, P([n.x, n.y]), [0, 1], {}, { centered: true }));
    } else if (n.t === 'tag') {
      for (const it of tagItems(n, P)) out.push(it);
    } else if (n.t === 'vmark') {   // MW.712: a mark placed in this elevation or section (elev-marks.js)
      for (const it of markItems(n, P)) out.push(it);
    }
  }
  return out;
}
/**
 * One sheet with a room's interior elevations, two by two at one scale: views = [{ side, view, notes }] (interiorView, viewNotes).
 * The title block as the drawing set's (res-sheets.js): number, title, project and date.
 */
export function interiorSheet(room, views, { paper = 'tabloid', units = 'ftin', project = '', date = '', number = 'A-501' } = {}) {
  const [PW, PH] = PAPERS[paper] || PAPERS.tabloid;
  const m = 10, strip = 18, items = [];
  const title = tr('comforts.ie.sheet', { room: room.name || '' });
  items.push({ t: 'line', pts: [[m, m], [PW - m, m], [PW - m, PH - m], [m, PH - m], [m, m]], w: 0.5, g: 0 });
  items.push({ t: 'line', pts: [[m, m + strip], [PW - m, m + strip]], w: 0.35, g: 0 });
  items.push({ t: 'line', pts: [[PW - m - 40, m], [PW - m - 40, m + strip]], w: 0.35, g: 0 });
  items.push({ t: 'text', s: number, x: PW - m - 20, y: m + 6, size: 18, bold: true });
  items.push({ t: 'text', s: title, x: m + 4, y: m + 10, size: 12, align: 'left', bold: true });
  items.push({ t: 'text', s: [project, date, tr('res.sh.madewith')].filter(Boolean).join('    '), x: m + 4, y: m + 4, size: 7, align: 'left', g: 0.25 });   // i18n-ignore: spacing between the strip's items
  const shown = views.filter((v) => v.view?.bounds);
  const cw = (PW - 2 * m) / 2, ch = (PH - 2 * m - strip) / 2;
  // one scale for all four: the largest at which the biggest view (with room for its notes) fits its quarter
  let W = 1, H = 1;
  for (const v of shown) { W = Math.max(W, v.view.bounds.x1 - v.view.bounds.x0); H = Math.max(H, v.view.bounds.y1 - v.view.bounds.y0); }
  const sc = scaleFor(W, H, [cw - 40, ch - 30], units);
  const k = 1 / sc.ratio;
  const placed = [];
  shown.forEach((v, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = m + col * cw, y = m + strip + (1 - row) * ch;   // first row on top
    const b = v.view.bounds, ox = x + 22 + (cw - 40 - (b.x1 - b.x0) * k) / 2 - b.x0 * k, oy = y + 16 + (ch - 30 - (b.y1 - b.y0) * k) / 2 - b.y0 * k;
    const P = (q) => [ox + q[0] * k, oy + q[1] * k];
    for (const it of viewItems(v.view, P)) items.push(it); for (const it of noteItems(v.notes, P, k)) items.push(it);
    const name = tr('comforts.ie.side.' + v.side);
    items.push({ t: 'text', s: name, x: x + 6, y: y + 7, size: 9, align: 'left', bold: true }, { t: 'text', s: sc.label, x: x + 6, y: y + 3, size: 7, align: 'left', g: 0.25 });
    items.push({ t: 'line', pts: [[x + 6, y + 6], [x + Math.min(cw - 12, 90), y + 6]], w: 0.35, g: 0 });
    placed.push({ side: v.side, P, k });
  });
  return { number, title, items, scale: sc, views: placed };
}
