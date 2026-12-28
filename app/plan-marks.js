/* SPDX-License-Identifier: Apache-2.0 */
/**
 * plan-marks.js: door, window and wall marks on a plan, and "Tag like this one" for them (MW.85, finish run). No DOM, no IFC: Node
 * runs it (tools/bimcraft-test/plan-marks-test.mjs). A mark is one plan annotation (plan-annos.js, kind 'mark'), so it is stored,
 * moved, copied with a view and drawn on the screen, in the PDF, on sheets and in DXF by the code every plan annotation already uses.
 *
 *   spec = { kind: 'mark', view, of: 'door' | 'window' | 'wall' | 'duct' | 'pipe' | 'terminal' | 'fixture' | 'equipment' (ref { k: 'm', el: guid } for the last five), ref: { k: 'o', open, edge: 'c', reference: 'center' } | { k: 'w', wall, reference: 'center', station: 0.5 },
 *            of 'step' (MW.601, a stair step): ref { k: 's', el: stair, step }, going, rise (shown or not), at: [x, y] where it last stood,
 *            src: 'mark' | 'type', shape: 'none' | 'circle' | 'box' | 'hex', offset: [along, across], leader: boolean, text?: the last text (kept if the element goes) }
 *
 * The place is stored in the ELEMENT'S OWN axes (not the page's): `along` runs along the wall (for a door whose hinges are at the far end
 * it runs the other way), `across` runs to the side the door swings to (a window: its outside; a wall: its exterior side). So a door in a
 * turned wall, or a mirrored door, gets its tag on the matching side when one tag's offset is copied to it.
 *
 *   markFrame(rec, ctx)            → { C, u, n, el, wall, of } (C = the element's middle on the wall's centre line)
 *   markText(rec, frame)           → the words: the element's Mark (else its type name), or its type name when src is 'type'
 *   markGeometry(rec, ctx, o)      → { dims: [], prims, pick, text, box, handle, tip, from, C } like annoGeometry   o = { ratio, turn }
 *   defaultOffset(frame, ratio)    → [along, across] clear of the wall (on the side the door does not swing to)
 *   offsetOf(frame, p)             → [along, across] of the plan point p
 *   markExample(rec)               → what can be copied { of, shape, src, leader, offset }
 *   markTargets({ ctx, storey, example, exampleGuid, tags, scope, selected, replace }) → { items: [{ element, ref, of, existing }], left }
 *   markSpecs({ items, example, parts, view, level, ctx, ratio }) → { place: [spec], move: [spec + guid] }
 *   markClashes(list, fixed, ctx, storey, ratio, turn) → Set of keys whose tag box meets another tag's box or a wall
 *                    (FX.1381: a mark of a run or a service piece also: a run's own size / system label)
 *   markNudge(list, fixed, ctx, storey, ratio, turn)   → { list, moved, stuck }  the nearest free place: mirrored side, then steps along
 */
import { wallGeom } from './model-arcs.js';
import { locationOffset } from './model-walls.js';
import { annoMm } from './anno-scale-bim.js';
import { turnPt, unturnPt, textRot } from './plan-turn.js';
import { tagHead, tagStyle, tagProps, secondText } from './tag-style.js';   // MW.748: your own door / window tag head
import { turnGeometry, geometryBounds, fillTagFields, tagWords } from './anno-symbols.js';
import { lenMark } from './display-units.js';

export const MARK_SHAPES = ['none', 'circle', 'box', 'hex'];
export const SERVICE_OF = ['duct', 'pipe', 'terminal', 'fixture', 'equipment'];   // MW.607: ref { k: 'm', el: guid }; ctx.services holds them
export const MARK_OF = ['door', 'window', 'wall', ...SERVICE_OF];
/** What a mark's words come from: the element's Mark, its type name, and (walls only) the core material or every layer of the wall type; (runs) size, system, size + system (+ slope of a drain); (terminals) flow, type + flow. */
export const MARK_SRC = ['mark', 'type', 'core', 'layers', 'size', 'sys', 'full', 'flow', 'typeflow', 'keynote'];   // MW.1093: 'keynote' = the element's keynote from the project's table (any kind but a stair step)
/** The words each service kind may choose from (a short list per kind), the first being the default. */
export const SERVICE_SRC = { duct: ['full', 'size', 'sys', 'keynote'], pipe: ['full', 'size', 'sys', 'keynote'], terminal: ['typeflow', 'type', 'flow', 'mark', 'keynote'], fixture: ['mark', 'type', 'keynote'], equipment: ['mark', 'type', 'keynote'] };
export const isRun = (of) => of === 'duct' || of === 'pipe';
/** The words a mark of this kind takes when `src` does not fit the kind (a wall's core material on a duct, say). */
export const srcFor = (of, src) => (SERVICE_OF.includes(of) ? (SERVICE_SRC[of].includes(src) ? src : SERVICE_SRC[of][0]) : (src === 'core' || src === 'layers') && of !== 'wall' ? 'mark' : /^(size|sys|full|flow|typeflow)$/.test(src) ? 'mark' : src);
export const markSrcOf = (v) => (MARK_SRC.includes(v) ? v : 'mark');
const fin = (n) => Number.isFinite(n);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const len = (a) => Math.hypot(a[0], a[1]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const approxWidth = (s, mm) => String(s).length * mm * 0.58;
const r2 = (n) => Math.round(n * 100) / 100;

export const markRef = (of, guid) => (SERVICE_OF.includes(of) ? { k: 'm', el: guid } : of === 'wall' ? { k: 'w', wall: guid, reference: 'center', station: 0.5 } : { k: 'o', open: guid, edge: 'c', reference: 'center' });
export const refGuid = (ref) => (ref ? ref.open || ref.wall || ref.el || null : null);

/** The element a mark is on and its axes. null when the element, its level or its wall is gone (the mark then draws nothing). */
export function markFrame(rec, ctx) {
  const R = rec && rec.ref;
  if (!R || !ctx) return null;
  let o = null, wall = null, of = rec.of;
  if (R.k === 'm') return serviceFrame(rec, ctx);
  if (R.k === 's') return stepFrame(rec, ctx);
  if (R.k === 'o') { o = (ctx.openings || []).find((x) => x.guid === R.open) || null; wall = o && (ctx.walls || []).find((x) => x.guid === o.wallGuid); of = o ? o.kind : of; }
  else if (R.k === 'w') { wall = (ctx.walls || []).find((x) => x.guid === R.wall) || null; of = 'wall'; }
  if (!wall || wall.storey !== rec.storey || wall.referenceIssue) return null;
  const g = wallGeom(wall);
  let off = locationOffset('center', wall.t, wall.extSide, wall.assembly);
  if (!fin(off)) off = 0;
  const s = o ? o.offset + o.width / 2 : g.L / 2;
  const C = g.at(s, off), u0 = g.tan(s), n0 = g.normal(s);
  if (![...C, ...u0, ...n0].every(fin)) return null;
  const flipN = o ? o.face === 'right' : wall.extSide === 'right', flipU = !!o && o.kind === 'door' && o.hand === 'b';
  return { C, u: flipU ? [-u0[0], -u0[1]] : u0, n: flipN ? [-n0[0], -n0[1]] : n0, el: o || wall, wall, of, width: o ? o.width : g.L, names: ctx.materialNames || {} };
}
const D2R = Math.PI / 180;
/** The longest straight piece of a run in the plan: { a, b, L } (mm), null when it has none. A riser (no plan length) has no piece. */
export function longestPiece(pts) {
  let best = null;
  for (let i = 1; i < (pts || []).length; i++) { const a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > 1e-6 && (!best || L > best.L + 1e-9)) best = { a, b, L }; }
  return best;
}
/** A service mark's element and axes. A run: C = the middle of its longest piece, u along it (turned to read left to right, or up the page), n to its left.
 *  A terminal, fixture or equipment piece: C = its insertion point, u = its own x axis. null when the element or its level is gone. */
function serviceFrame(rec, ctx) {
  const S = ctx.services, id = rec.ref.el;
  if (!S || !id) return null;
  if (isRun(rec.of)) {
    const r = (S.runs || []).find((x) => x.guid === id && x.of === rec.of);
    if (!r || r.storey !== rec.storey) return null;
    const pc = longestPiece(r.pts);
    if (!pc) return null;
    let u = [(pc.b[0] - pc.a[0]) / pc.L, (pc.b[1] - pc.a[1]) / pc.L];
    if (u[0] < -1e-9 || (Math.abs(u[0]) <= 1e-9 && u[1] < 0)) u = [-u[0], -u[1]];
    const C = [(pc.a[0] + pc.b[0]) / 2, (pc.a[1] + pc.b[1]) / 2], n = [-u[1], u[0]];
    if (![...C, ...u].every(fin)) return null;
    return { C, u, n, el: r, wall: null, svc: r, of: rec.of, width: pc.L, along: Math.atan2(u[1], u[0]) / D2R, names: {} };
  }
  const d = (S.devices || []).find((x) => x.guid === id && x.of === rec.of);
  if (!d || d.storey !== rec.storey) return null;
  const a = (d.rot || 0) * D2R, u = [Math.cos(a), Math.sin(a)], C = [d.p[0], d.p[1]];
  if (![...C, ...u].every(fin)) return null;
  return { C, u, n: [-u[1], u[0]], el: d, wall: null, svc: d, of: rec.of, width: 2 * (d.half || 300), along: 0, names: {} };
}
/** A wall's material words, read live from its type's layers (so a changed type or material changes the tag): the core layer(s), or every layer exterior to interior. */
export function wallMaterialText(wall, names = {}, which = 'core') {
  const layers = (wall && wall.assembly && wall.assembly.layers) || [];
  const nameOf = (l) => String((l.kind === 'cavity' ? names.cavity : names[l.materialId]) || l.mat || '').trim();
  let use = layers;
  if (which === 'core') { const c = layers.filter((l) => l.core && l.kind !== 'cavity'); use = c.length ? c : layers.filter((l) => l.kind !== 'cavity').slice(0, 1); }
  const out = [];
  for (const l of use) { const n = nameOf(l); if (n && out[out.length - 1] !== n) out.push(n); }
  return out.join(' / ');
}
/** The words of a service mark: a run's size and system (and a drain's slope), a terminal's type and flow, else the Mark or type name. */
function serviceText(rec, frame) {
  const e = frame.el, W = e.words || {}, src = srcFor(frame.of, rec.src);
  if (src === 'keynote') return String(e.keynote || '');
  if (isRun(frame.of)) {
    if (src === 'size') return W.size || '';
    if (src === 'sys') return W.sys || '';
    return [W.size, W.sys, W.slope].filter(Boolean).join(' ');
  }
  const mk = String(e.mark || '').trim(), ty = String(e.typeName || '').trim();
  if (src === 'flow') return W.flow || '';
  if (src === 'typeflow') return [ty || mk, W.flow].filter(Boolean).join(' ');
  return src === 'type' ? ty || mk : mk || ty;
}
export function markText(rec, frame, units = 'ftin') {
  if (frame && frame.of === 'step') return frame.gone ? '?' : stepText(frame.el, rec, frame.el?.ownUnits || units);
  if (frame && frame.el && srcFor(frame.of, rec.src) === 'keynote') return String(frame.el.keynote || '');   // MW.1093: none = no words (the mark then draws a dash)
  if (frame && frame.svc) return serviceText(rec, frame) || String(rec.text || '');
  const e = frame && frame.el, mk = e ? String(e.mark || '').trim() : '', ty = e ? String(e.typeName || e.name || '').trim() : '';
  if ((rec.src === 'core' || rec.src === 'layers') && frame && frame.of === 'wall') { const m = wallMaterialText(e, frame.names, rec.src); if (m) return m; }
  const t = rec.src === 'type' ? ty || mk : mk || ty;
  return t || String(rec.text || '');
}
export const offsetOf = (frame, p) => { const d = sub(p, frame.C); return [r2(dot(d, frame.u)), r2(dot(d, frame.n))]; };
export const placeAt = (frame, off) => [frame.C[0] + frame.u[0] * off[0] + frame.n[0] * off[1], frame.C[1] + frame.u[1] * off[0] + frame.n[1] * off[1]];
export function defaultOffset(frame, ratio = 50) {
  const cap = annoMm('text') * ratio;
  if (frame.of === 'step') return [0, r2((frame.width || 900) / 2 + 3 * cap)];   // MW.601: beside the stair, on its left
  if (frame.svc) return [0, r2((frame.svc.half || 150) + 3 * cap)];   // beside the run or the piece, clear of its section
  return [0, -r2(frame.wall.t / 2 + 4 * cap)];   // the side the door does not swing to, just clear of the wall
}
/** MW.601: the words of a stair step's mark: its number, and when asked the going (a tread only) and the rise in the given units. */
export function stepText(info, show = {}, units = 'ftin') {
  const out = [String(info.k)];
  if (show.going && info.tread && info.going > 0) out.push(lenMark(info.going, units));
  if (show.rise && info.rise > 0) out.push(lenMark(info.rise, units));
  return out.join(', ');
}
/** MW.601: a stair step's frame (ctx.stairs = stair-steps.js readStairSteps): C = the middle of its tread (the last step: of its riser),
 *  u = the way up, n = to the left. A step or a stair that is gone keeps the point the mark last saw (`gone`). null when there is neither. */
function stepFrame(rec, ctx) {
  const R = rec.ref, S = (ctx.stairs || []).find((x) => x.guid === R.el), st = S?.steps.find((x) => x.k === R.step);
  if (!ctx.stairs) return null;
  if (!st) {
    if (!Array.isArray(rec.at) || !rec.at.every(fin)) return null;
    return { C: [rec.at[0], rec.at[1]], u: [1, 0], n: [0, 1], el: null, wall: null, of: 'step', gone: true, width: 0, names: {} };
  }
  const mean = (p) => [p.reduce((q, v) => q + v[0], 0) / p.length, p.reduce((q, v) => q + v[1], 0) / p.length];
  const C = st.poly ? mean(st.poly) : [(st.a[0] + st.b[0]) / 2, (st.a[1] + st.b[1]) / 2];
  const units = ctx.ownUnits?.byGuid.get(R.el);   // 0.13 MU.3: the stair's own units
  return { C, u: st.into, n: [-st.into[1], st.into[0]], el: { k: st.k, n: S.n, going: S.going, rise: S.rise, tread: st.tread, ...(units ? { ownUnits: units } : {}) }, wall: null, of: 'step', width: S.width, names: {} };
}
export const defaultShape = (of) => (of === 'step' ? 'none' : of === 'door' ? 'circle' : of === 'window' ? 'hex' : SERVICE_OF.includes(of) ? (isRun(of) ? 'none' : of === 'terminal' ? 'circle' : 'box') : 'box');

/** The drawing of one mark in plan mm (paper sizes follow the view's ratio), like annoGeometry's. */
export function markGeometry(rec, ctx, o = {}) {
  const frame = markFrame(rec, ctx);
  if (!frame || !Array.isArray(rec.offset) || !rec.offset.every(fin)) return null;
  const ratio = o.ratio > 0 ? o.ratio : 50, T = o.turn || 0, cap = annoMm('text') * ratio, level = T ? { rot: -T * Math.PI / 180 } : {};
  let text = markText(rec, frame, o.units || 'mm');
  if (!text && srcFor(frame.of, rec.src) === 'keynote') text = '–';   // MW.1093: an element with no keynote keeps its mark, with a dash, so it can still be picked and changed
  if (!text) return null;
  const Q = placeAt(frame, rec.offset), pg0 = (p, dx, dy) => { const d = unturnPt([dx, dy], T); return [p[0] + d[0], p[1] + d[1]]; };
  // MW.748: a door or window with your own tag head in the tag style draws that head; its fields say the element's words
  const head = frame.of === 'door' || frame.of === 'window' ? tagHead(frame.of) : null;
  if (head) return headMark(rec, frame, head, { Q, T, ratio, cap, units: o.units || 'mm', text });
  const tw = approxWidth(text, cap * 1.4), shape = MARK_SHAPES.includes(rec.shape) ? rec.shape : 'none';
  const rr = Math.max(tw / 2 + 0.35 * cap, 0.95 * cap);
  const hw = shape === 'none' ? tw / 2 + 0.15 * cap : shape === 'box' ? Math.max(tw / 2 + 0.5 * cap, cap) : rr, hh = shape === 'none' ? cap / 2 + 0.15 * cap : shape === 'box' ? cap : rr;
  // a run's mark is turned to read along the run (kept upright on the page); its box turns with the text
  const run = isRun(frame.of), tr0 = run ? textRot(frame.along, T, true) : 0;
  const prims = [{ t: 'text', at: Q, s: text, kind: 'text', align: 'center', mid: true, ...(run ? { rot: tr0 * D2R } : level) }], pick = [];
  const ca = Math.cos(tr0 * D2R), sa = Math.sin(tr0 * D2R);
  const pg = run ? (p, dx, dy) => [p[0] + dx * ca - dy * sa, p[1] + dx * sa + dy * ca] : pg0;
  const corners = [pg(Q, -hw, -hh), pg(Q, hw, -hh), pg(Q, hw, hh), pg(Q, -hw, hh)];
  const edge = (a, b) => pick.push([...a, ...b]);
  if (shape === 'circle') {
    prims.push({ t: 'arc', c: Q, r: rr, a0: 0, a1: Math.PI * 2, w: 0.18 });
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, b = (i + 1) * Math.PI / 4; edge([Q[0] + rr * Math.cos(a), Q[1] + rr * Math.sin(a)], [Q[0] + rr * Math.cos(b), Q[1] + rr * Math.sin(b)]); }
  } else if (shape === 'hex') {
    const hex = Array.from({ length: 6 }, (_, i) => pg(Q, rr * Math.cos(i * Math.PI / 3), rr * Math.sin(i * Math.PI / 3)));
    prims.push({ t: 'poly', pts: [...hex, hex[0]], w: 0.18 });
    for (let i = 0; i < 6; i++) edge(hex[i], hex[(i + 1) % 6]);
  } else if (shape === 'box') {
    prims.push({ t: 'poly', pts: [...corners, corners[0]], w: 0.18 });
    for (let i = 0; i < 4; i++) edge(corners[i], corners[(i + 1) % 4]);
  } else { edge(pg(Q, -hw, 0), pg(Q, hw, 0)); edge(pg(Q, -hw, hh), pg(Q, hw, hh)); edge(pg(Q, -hw, -hh), pg(Q, hw, -hh)); }
  let from = null;
  const tip = frame.C, d = sub(tip, Q), dist = len(d);
  if (rec.leader && !frame.gone && dist > 1e-6) {
    const dp = run ? [dot(d, [ca, sa]), dot(d, [-sa, ca])] : turnPt(d, T);   // the direction in the box's axes: page-level, or a run's own
    const bnd = shape === 'circle' || shape === 'hex' ? rr : Math.min(hw / Math.max(Math.abs(dp[0]) / dist, 1e-9), hh / Math.max(Math.abs(dp[1]) / dist, 1e-9));
    if (dist > bnd + 0.25 * cap) {
      const k = bnd / dist;
      from = [Q[0] + d[0] * k, Q[1] + d[1] * k];
      prims.push({ t: 'poly', pts: [from, tip], w: 0.18 });
      prims.push({ t: 'sym', at: tip, off: [[0, 0], [-2.2, 0.8], [-2.2, -0.8]], rot: Math.atan2(d[1], d[0]), closed: true, fill: true, w: 0.13 });
      pick.push([from[0], from[1], tip[0], tip[1]]);
    }
  }
  return { dims: [], prims, pick, value: 0, text, box: corners, top: pg(Q, 0, hh), handle: Q, tip, from, C: frame.C, frame, capMm: cap };
}

/** MW.748: the mark drawn as a tag head: the same leader and grips as a shaped mark, its box the head's own. */
function headMark(rec, frame, head, { Q, T, ratio, cap, units, text }) {
  const e = frame.el, info = secondText({ width: e.width, height: e.height, sill: e.sill, mark: e.mark, typeName: e.typeName, ownUnits: e.ownUnits, props: e.guid ? tagProps(e.guid) : null }, tagStyle()[frame.of], units);
  const geom = turnGeometry(fillTagFields(head, { ...tagWords(e, info, units), Label: text }), -T), [bx0, by0, bx1, by1] = geometryBounds(geom);
  const pg = (p, dx, dy) => { const d = unturnPt([dx, dy], T); return [p[0] + d[0], p[1] + d[1]]; };
  const mid = [(bx0 + bx1) / 2 * ratio, (by0 + by1) / 2 * ratio], hw = (bx1 - bx0) / 2 * ratio, hh = (by1 - by0) / 2 * ratio;
  const c = pg(Q, mid[0], mid[1]), corners = [pg(c, -hw, -hh), pg(c, hw, -hh), pg(c, hw, hh), pg(c, -hw, hh)];
  const prims = [{ t: 'paper', at: Q, geom }], pick = corners.map((q, i) => [...q, ...corners[(i + 1) % 4]]);
  pick.push([...pg(c, -hw, 0), ...pg(c, hw, 0)], [...pg(c, 0, -hh), ...pg(c, 0, hh)]);
  let from = null;
  const tip = frame.C, d = sub(tip, c), dist = len(d);
  if (rec.leader && dist > 1e-6) {
    const dp = turnPt(d, T), bnd = Math.min(hw / Math.max(Math.abs(dp[0]) / dist, 1e-9), hh / Math.max(Math.abs(dp[1]) / dist, 1e-9));
    if (dist > bnd + 0.25 * cap) {
      from = [c[0] + d[0] * bnd / dist, c[1] + d[1] * bnd / dist];
      prims.push({ t: 'poly', pts: [from, tip], w: 0.18 }, { t: 'sym', at: tip, off: [[0, 0], [-2.2, 0.8], [-2.2, -0.8]], rot: Math.atan2(d[1], d[0]), closed: true, fill: true, w: 0.13 });
      pick.push([from[0], from[1], tip[0], tip[1]]);
    }
  }
  return { dims: [], prims, pick, value: 0, text, box: corners, top: pg(c, 0, hh), handle: Q, tip, from, C: frame.C, frame, capMm: cap };
}

// ------------------------------------------------------------------------------------------------------------- tag like this one
export function markExample(rec) {
  if (!rec || rec.kind !== 'mark' || !Array.isArray(rec.offset) || !rec.offset.every(fin)) return null;
  return { of: rec.of, shape: MARK_SHAPES.includes(rec.shape) ? rec.shape : 'none', src: markSrcOf(rec.src), leader: !!rec.leader, offset: [Number(rec.offset[0]), Number(rec.offset[1])], guid: rec.guid || null, element: refGuid(rec.ref) };
}
const typeOfEl = (e) => String(e.typeKey || e.typeName || e.name || '');
/** Every element of the example's kind on the level that a mark may go on. */
export function elementsOf(ctx, storey, of) {
  if (SERVICE_OF.includes(of)) {
    const S = ctx.services || {}, list = isRun(of) ? S.runs || [] : S.devices || [];
    return list.filter((x) => x.of === of && x.storey === storey).map((x) => ({ guid: x.guid, of, el: x, ref: markRef(of, x.guid), id: x.id }));
  }
  if (of === 'wall') return (ctx.walls || []).filter((w) => w.storey === storey && !w.referenceIssue).map((w) => ({ guid: w.guid, of: 'wall', el: w, ref: markRef('wall', w.guid) }));
  return (ctx.openings || []).filter((o) => o.storey === storey && o.kind === of).map((o) => ({ guid: o.guid, of, el: o, ref: markRef(of, o.guid) }));
}
export function markTargets({ ctx, storey, example, exampleGuid = null, tags = [], scope = 'view', selected = new Set(), replace = false } = {}) {
  if (!example || !ctx) return { items: [], left: 0 };
  const byEl = new Map();
  for (const t of tags) if (t && t.kind === 'mark' && t.of === example.of) byEl.set(refGuid(t.ref), t);
  const all = elementsOf(ctx, storey, example.of), exEl = all.find((x) => x.guid === (example.element || exampleGuid));
  const exType = exEl ? typeOfEl(exEl.el) : null;
  const items = [];
  let left = 0;
  for (const x of all) {
    if (x.guid === example.element) continue;
    if (scope === 'selection' && !selected.has(x.guid)) continue;
    if (scope === 'type' && typeOfEl(x.el) !== exType) continue;
    const t = byEl.get(x.guid) || null;
    if (t && !replace) { left++; continue; }
    items.push({ element: x.guid, ref: x.ref, of: x.of, existing: t ? t.guid : null });
  }
  return { items, left };
}
/** The specs one operation saves: new marks (place) and the followed ones (move, with their guid). Parts left out take the tool's own default. */
export function markSpecs({ items, example, parts = {}, view, level, ctx, ratio = 50, storey = null } = {}) {
  const P = { place: parts.place !== false, leader: parts.leader !== false, shape: parts.shape !== false, text: parts.text !== false };
  const out = { place: [], move: [] };
  for (const it of items || []) {
    const frame = markFrame({ ref: it.ref, of: it.of, storey }, ctx);
    const spec = {
      kind: 'mark', view, level, of: it.of, ref: it.ref, src: P.text ? srcFor(it.of, example.src) : srcFor(it.of, 'mark'), shape: P.shape ? example.shape : defaultShape(it.of), leader: P.leader ? example.leader : false,
      offset: P.place ? example.offset.slice() : frame ? defaultOffset(frame, ratio) : [0, 0],
    };
    if (it.existing) out.move.push({ ...spec, guid: it.existing }); else out.place.push(spec);
  }
  return out;
}

/** The longest straight piece (mm) of a run mark's element, or 0 (a device has none). */
const pieceOf = (x) => (isRun(x.of) ? longestPiece(x.el.pts)?.L || 0 : Infinity);
/**
 * "Tag all untagged in this view" over several kinds: a new mark, at the default place, for every element of the ticked kinds on the level that has none.
 * Walls take `wallSrc` (mark, type, core, layers). A run whose longest piece is shorter than `minRun` (mm) is skipped and counted.
 * scope 'selection' takes only the guids in `selected`. → { specs, counts: { kind: n }, skipped: { kind: n }, noKeynote: { kind: n } }
 * MW.1093: with src 'keynote' only an element that has a keynote is tagged (the words are its keynote, on every kind); the ones without are counted in noKeynote.
 */
export function markAllPlan({ ctx, storey, tags = [], kinds = ['door', 'window', 'wall'], wallSrc = 'core', src = 'mark', shape = 'auto', leader = true, view, level, ratio = 50, minRun = 600, scope = 'view', selected = new Set() } = {}) {
  const have = new Set(tags.filter((t) => t && t.kind === 'mark').map((t) => refGuid(t.ref)));
  const specs = [], counts = {}, skipped = {}, noKeynote = {};
  if (!ctx) return { specs, counts, skipped, noKeynote };
  for (const of of MARK_OF) {
    if (!kinds.includes(of)) continue;
    counts[of] = 0; skipped[of] = 0; noKeynote[of] = 0;
    for (const x of elementsOf(ctx, storey, of)) {
      if (have.has(x.guid)) continue;
      if (scope === 'selection' && !selected.has(x.guid)) continue;
      if (src === 'keynote' && !String(x.el.keynote || '').trim()) { noKeynote[of]++; continue; }
      const frame = markFrame({ ref: x.ref, of, storey }, ctx);
      if (!frame) { if (isRun(of)) skipped[of]++; continue; }
      if (isRun(of) && pieceOf(x) < minRun) { skipped[of]++; continue; }
      const sv = SERVICE_OF.includes(of);
      specs.push({ kind: 'mark', view, level, of, ref: x.ref, src: src === 'keynote' ? 'keynote' : of === 'wall' ? markSrcOf(wallSrc) : sv ? srcFor(of, src === 'type' && !isRun(of) ? 'type' : SERVICE_SRC[of][0]) : (src === 'type' ? 'type' : 'mark'), shape: shape === 'auto' || !MARK_SHAPES.includes(shape) ? defaultShape(of) : shape, leader: !!leader, offset: defaultOffset(frame, ratio) });
      counts[of]++;
    }
  }
  return { specs, counts, skipped, noKeynote };
}
/** The specs only (doors, windows, walls and the rest of the ticked kinds). */
export const markAllSpecs = (o = {}) => markAllPlan(o).specs;

// SAT for convex polygons
function overlaps(A, B) {
  for (const poly of [A, B]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length], ax = [-(q[1] - p[1]), q[0] - p[0]];
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const v of A) { const d = dot(v, ax); a0 = Math.min(a0, d); a1 = Math.max(a1, d); }
      for (const v of B) { const d = dot(v, ax); b0 = Math.min(b0, d); b1 = Math.max(b1, d); }
      if (a1 <= b0 + 1e-6 || b1 <= a0 + 1e-6) return false;
    }
  }
  return true;
}
function wallQuads(ctx, storey) {
  const out = [];
  for (const w of ctx.walls || []) {
    if (w.storey !== storey || w.referenceIssue) continue;
    let off = locationOffset('center', w.t, w.extSide, w.assembly); if (!fin(off)) off = 0;
    const g = wallGeom(w), n = w.bulge ? 12 : 1;
    for (let i = 0; i < n; i++) { const s0 = g.L * i / n, s1 = g.L * (i + 1) / n, h = w.t / 2; out.push([g.at(s0, off - h), g.at(s1, off - h), g.at(s1, off + h), g.at(s0, off + h)]); }
  }
  return out;
}
/** FX.1381: where the plan writes each run's own label (mep-ui.js: upright on the page, centred beside the middle of the longest piece, to the left
 *  of the way it was drawn). The box is deep on purpose: the label's gap from the run is in screen pixels, so it moves with the zoom. */
function runLabelQuads(ctx, storey, ratio, turn) {
  const out = [], font = annoMm('room') * ratio * 1.4;
  for (const r of ctx.services?.runs || []) {
    if (r.storey !== storey) continue;
    const pc = longestPiece(r.pts);
    if (!pc || pc.L <= 300) continue;
    const slope = r.words?.slope, lines = slope ? 2 : 1;
    const hw = Math.max(approxWidth([r.words?.size, r.words?.sys].filter(Boolean).join(' '), font), 4 * font) / 2, hh = lines * font * 1.25 / 2;
    const n = [-(pc.b[1] - pc.a[1]) / pc.L, (pc.b[0] - pc.a[0]) / pc.L], off = Math.max(r.half || 0, 40) + hh * 2;
    const c = [(pc.a[0] + pc.b[0]) / 2 + n[0] * off, (pc.a[1] + pc.b[1]) / 2 + n[1] * off];
    out.push([[-hw, -hh * 2], [hw, -hh * 2], [hw, hh * 2], [-hw, hh * 2]].map((q) => { const d = unturnPt(q, turn || 0); return [c[0] + d[0], c[1] + d[1]]; }));
  }
  return out;
}
const boxOf = (spec, ctx, storey, ratio, turn) => { const g = markGeometry({ ...spec, storey }, ctx, { ratio, turn }); return g ? g.box : null; };
/** list = [{ key, spec }], fixed = [spec] (marks that stay): the keys whose box meets another box or a wall. */
export function markClashes(list, fixed, ctx, storey, ratio = 50, turn = 0) {
  const boxes = list.map((x) => ({ key: x.key, box: boxOf(x.spec, ctx, storey, ratio, turn) })).filter((x) => x.box);
  const fixedBoxes = (fixed || []).map((s) => boxOf(s, ctx, storey, ratio, turn)).filter(Boolean), walls = wallQuads(ctx, storey), bad = new Set();
  const labels = runLabelQuads(ctx, storey, ratio, turn), service = new Set(list.filter((x) => SERVICE_OF.includes(x.spec.of)).map((x) => x.key));
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i].box;
    if (walls.some((q) => overlaps(b, q)) || fixedBoxes.some((f) => overlaps(b, f)) || (service.has(boxes[i].key) && labels.some((q) => overlaps(b, q)))) bad.add(boxes[i].key);
    for (let j = i + 1; j < boxes.length; j++) if (overlaps(b, boxes[j].box)) { bad.add(boxes[i].key); bad.add(boxes[j].key); }
  }
  return bad;
}
/** The nearest free place for every clashing tag: the mirrored side first, then steps along the element, either way. A tag with none stays and is `stuck`. */
export function markNudge(list, fixed, ctx, storey, ratio = 50, turn = 0) {
  const out = list.map((x) => ({ ...x, spec: { ...x.spec, offset: x.spec.offset.slice() } })), moved = [], stuck = [];
  const bad = markClashes(out, fixed, ctx, storey, ratio, turn);
  for (const x of out) {
    if (!bad.has(x.key)) continue;
    const [a, c] = x.spec.offset, g = markGeometry({ ...x.spec, storey }, ctx, { ratio, turn }), step = g ? Math.max(len(sub(g.box[1], g.box[0])), 1) * 1.1 : 500;
    const tries = [[a, -c]];
    for (let k = 1; k <= 8; k++) for (const sg of [1, -1]) { tries.push([a + sg * k * step, c]); tries.push([a + sg * k * step, -c]); }
    const others = out.filter((y) => y !== x).map((y) => y.spec);
    let done = false;
    for (const t of tries) {
      const spec = { ...x.spec, offset: [r2(t[0]), r2(t[1])] };
      if (!markClashes([{ key: x.key, spec }], [...(fixed || []), ...others.filter((s) => !bad.has(s))], ctx, storey, ratio, turn).has(x.key)) { x.spec = spec; moved.push(x.key); done = true; break; }
    }
    if (!done) stuck.push(x.key);
  }
  return { list: out, moved, stuck };
}
export { textRot };
