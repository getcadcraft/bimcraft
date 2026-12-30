/* SPDX-License-Identifier: Apache-2.0 */
/**
 * elev-draft.js — drafting lines, arcs, hatch and masking regions owned by an elevation or a section. No DOM:
 * `node tools/bimcraft-test/elev-draft-test.mjs`. The items are drafting.js's own records (same IfcAnnotation, view key
 * 'elevation:<side>' or 'section:<GlobalId>'); their points are the view's plane: x along the view, y above its base (mm), as
 * elev-edit.js frameOf draws it. elev-draft-ui.js edits them; rsu-sheets.js hands them to the sheets, PDF, DXF and DWG.
 *
 *   edgesOf(view)                      the drawing's line work as segments [[x0, y0], [x1, y1]]: projected lines and cut outlines
 *   snapPoint(p, { edges, levels, items, tol, kinds, skip }) → { p, kind: 'end' | 'mid' | 'on' | 'level' } | null
 *   hitItem(items, p, tol) → the topmost item under p, or null
 *   trimExtend(pts, edge, click) → the new points of an open line, or null (it cannot reach that edge)
 *   addItem(spec, pen) · copyItems(guids, dx, dy, { level, frame }) · trimItem(guid, pts) · penItems(key, guids, pen) → op   one undo step each
 *   viewItemsDrafting(w, key, crop) → draftingItem()s of the view, with their pens, cut to the view's crop
 *   sheetItems(items, P)               sheet drawing items (res-sheets.js shapes), P = view mm → sheet mm
 *   itemsBox(items) → { x0, y0, x1, y1 } | null
 */
import { draftMark } from './legend-hatches.js';   // MW.1609
import { op } from './model-ops.js';
import { ids } from './ifc-util.js';
import { readDrafting, addDraftingIn, setLinePointsIn, draftingItem, outsideMasks, isUpright } from './drafting.js';
import { readViewPens, setPensIn, penFor, penHex } from './pens.js';
import { penDash, penMm } from './pen-colors.js';

const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const EPS = 1e-9;
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };

export function edgesOf(view) {
  const out = [];
  const add = (a, b) => { if (dist(a, b) >= 0.5) out.push([a, b]); };
  for (const l of view?.lines || []) add([l[0], l[1]], [l[2], l[3]]);
  for (const c of view?.cuts || []) for (const lp of c.loops || []) {
    const q = Array.isArray(lp[0]) ? lp : Array.from({ length: lp.length >> 1 }, (_, i) => [lp[2 * i], lp[2 * i + 1]]);
    for (let i = 0; i < q.length; i++) add(q[i], q[(i + 1) % q.length]);
  }
  return out;
}

/** The segments of an item as it is drawn (a closed one includes its closing side). */
export function itemSegments(it) {
  const out = [];
  for (const l of it.lines || []) {
    const n = l.length;
    for (let i = 0; i + 1 < n + (it.closed && n > 2 ? 1 : 0); i++) out.push([l[i], l[(i + 1) % n]]);
  }
  return out;
}

const nearestOn = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
  return [a[0] + dx * t, a[1] + dy * t];
};

/** Ends first, then middles, then the nearest point on an edge or a level line. `skip`: guids whose own points do not catch. */
export function snapPoint(p, { edges = [], levels = [], items = [], tol = 100, kinds = () => true, skip = null } = {}) {
  const segs = [...edges];
  for (const it of items) if (!skip?.has(it.guid)) segs.push(...itemSegments(it));
  let best = null;
  const offer = (q, kind, rank) => {
    const d = dist(p, q);
    if (d > tol) return;
    if (!best || rank < best.rank || (rank === best.rank && d < best.d)) best = { p: q, kind, rank, d };
  };
  for (const [a, b] of segs) {
    if (Math.min(a[0], b[0]) - tol > p[0] || Math.max(a[0], b[0]) + tol < p[0] || Math.min(a[1], b[1]) - tol > p[1] || Math.max(a[1], b[1]) + tol < p[1]) continue;
    if (kinds('end')) { offer(a, 'end', 0); offer(b, 'end', 0); }
    if (kinds('mid')) offer([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 'mid', 1);
    if (kinds('on')) offer(nearestOn(p, a, b), 'on', 3);
  }
  for (const y of levels) if (kinds('on')) offer([p[0], y], 'level', 2);
  return best ? { p: [best.p[0], best.p[1]], kind: best.kind } : null;
}

function inRing(p, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** The topmost item at p: on one of its lines, else (hatch and mask) inside it. */
export function hitItem(items, p, tol) {
  for (let i = items.length - 1; i >= 0; i--) if (itemSegments(items[i]).some(([a, b]) => dist(p, nearestOn(p, a, b)) <= tol)) return items[i];
  for (let i = items.length - 1; i >= 0; i--) {
    const rings = items[i].rings;
    if (rings && rings.reduce((n, r) => (inRing(p, r) ? !n : n), false)) return items[i];
  }
  return null;
}

/** Where the line through c–d crosses the line through a–b: { t } along a→b, or null when parallel. */
function crossAt(a, b, c, d) {
  const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1], den = rx * sy - ry * sx;
  if (Math.abs(den) <= EPS * Math.hypot(rx, ry) * Math.hypot(sx, sy)) return null;
  return { t: ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den };
}

/**
 * Trim or extend an open line to an edge (taken as a straight line without end). The line crosses it: cut there, keeping the side
 * that was clicked. It does not reach it: the end that needs the shorter run is carried on to it.
 */
export function trimExtend(pts, edge, click) {
  if (!pts || pts.length < 2 || !edge || dist(edge[0], edge[1]) < EPS) return null;
  // the clicked place as (leg, parameter)
  let at = null;
  for (let i = 0; i + 1 < pts.length; i++) {
    const q = nearestOn(click, pts[i], pts[i + 1]), d = dist(click, q);
    if (!at || d < at.d) at = { i, d, s: i + dist(pts[i], q) / (dist(pts[i], pts[i + 1]) || 1) };
  }
  const cuts = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const x = crossAt(pts[i], pts[i + 1], edge[0], edge[1]);
    if (!x || x.t < -1e-9 || x.t > 1 + 1e-9) continue;
    const t = Math.max(0, Math.min(1, x.t)), s = i + t;
    if (s > 1e-9 && s < pts.length - 1 - 1e-9) cuts.push({ i, s, p: [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t] });
  }
  if (cuts.length) {
    const c = cuts.sort((m, n) => Math.abs(m.s - at.s) - Math.abs(n.s - at.s))[0];
    const out = at.s < c.s ? [...pts.slice(0, c.i + 1), c.p] : [c.p, ...pts.slice(c.i + 1)];
    if (out.length > 1 && dist(out[0], out[1]) < 1e-6) out.shift();
    if (out.length > 1 && dist(out[out.length - 1], out[out.length - 2]) < 1e-6) out.pop();
    return out.length >= 2 ? out : null;
  }
  const ends = [];
  const first = crossAt(pts[0], pts[1], edge[0], edge[1]);   // t < 0: beyond the start
  if (first && first.t < -1e-9) ends.push({ end: 0, run: -first.t * dist(pts[0], pts[1]), p: [pts[0][0] + (pts[1][0] - pts[0][0]) * first.t, pts[0][1] + (pts[1][1] - pts[0][1]) * first.t] });
  const n = pts.length, last = crossAt(pts[n - 2], pts[n - 1], edge[0], edge[1]);   // t > 1: beyond the end
  if (last && last.t > 1 + 1e-9) ends.push({ end: n - 1, run: (last.t - 1) * dist(pts[n - 2], pts[n - 1]), p: [pts[n - 2][0] + (pts[n - 1][0] - pts[n - 2][0]) * last.t, pts[n - 2][1] + (pts[n - 1][1] - pts[n - 2][1]) * last.t] });
  if (!ends.length) return null;
  const e = ends.sort((a, b) => a.run - b.run)[0], out = pts.map((q) => [q[0], q[1]]);
  out[e.end] = e.p;
  return out;
}

const elementPen = (w, key, guids, pen) => {
  const set = new Set(guids), list = (readViewPens(w).get(key) || []).filter((o) => !(o.scope.by === 'element' && set.has(o.scope.value)));
  if (pen && (pen.weight || pen.dash !== 'solid' || pen.color)) for (const g of guids) list.push({ id: 'd-' + g, scope: { by: 'element', value: g }, weight: pen.weight || null, dash: pen.dash || 'solid', color: pen.color || '' });
  setPensIn(w, key, list);
};
/** A new item of an upright view, with its own pen when one is chosen: one undo step. */
export function addItem(spec, pen = null) {
  return op((w) => {
    const r = addDraftingIn(w, spec);
    if (pen && (pen.weight || pen.dash !== 'solid')) elementPen(w, spec.view, [r.guid], pen);
    return r;
  });
}
/** The pen (weight in px, dash) of these items of one view; an empty one puts them back on the view's own. */
export function penItems(key, guids, pen) {
  return op((w) => { elementPen(w, key, guids, pen); return { id: ids(w.api, w.mid, 'IFCPROJECT')[0], ids: [] }; });
}
export function trimItem(guid, pts) {
  return op((w) => {
    const d = readDrafting(w).find((x) => x.guid === guid);
    if (!d) refuse('model.err.gone');
    return { id: d.id, ids: setLinePointsIn(w, d, pts) };
  });
}
/** Copies of items, moved by dx, dy, above the rest, each with its own pen. */
export function copyItems(guids, dx, dy, { level, frame } = {}) {
  return op((w) => {
    const set = new Set(guids), list = readDrafting(w).filter((d) => set.has(d.guid) && isUpright(d.view));
    if (!list.length) refuse('model.err.gone');
    const mv = (pts) => pts.map(([x, y]) => [x + dx, y + dy]);
    const out = [], made = new Map(), fresh = [];
    for (const d of list) {
      const r = addDraftingIn(w, { kind: d.kind, pts: mv(d.pts), closed: d.closed, holes: (d.holes || []).map(mv), pattern: d.pattern, scale: d.scale, edge: d.edge, style: d.style, ...(d.patternOrigin ? { patternOrigin: [d.patternOrigin[0] + dx, d.patternOrigin[1] + dy], patternAngle: d.patternAngle } : {}), ...(d.center ? { center: [d.center[0] + dx, d.center[1] + dy], radius: d.radius, a0: d.a0, a1: d.a1 } : {}), view: d.view, level, frame });
      out.push(...r.ids); for (const [g, id] of r.made) made.set(g, id);
      fresh.push(r.guid);
      const p = (readViewPens(w).get(d.view) || []).find((o) => o.scope.by === 'element' && o.scope.value === d.guid);
      if (p) elementPen(w, d.view, [r.guid], p);
    }
    return { id: out[0] ?? null, ids: out, made, guids: fresh };
  });
}

/** `all`: readDrafting(w) already made, for a caller that asks for many views. */
export function viewItemsDrafting(w, key, crop = null, all = null) {
  if (!isUpright(key) && !/^callout:/.test(key)) return [];   // MW.1486: drawn in a section or elevation callout
  const list = (all || readDrafting(w)).filter((d) => d.view === key && d.kind !== 'piece' && d.kind !== 'repeat');
  if (!list.length) return [];
  const pens = readViewPens(w).get(key) || [];
  const items = list.map((d) => {
    const it = draftingItem(d, d.id), pen = penFor(pens, { kind: 'drafting', guid: d.guid });
    if (pen) it.pen = pen;
    return it;
  });
  return crop ? items.map((it) => cropItem(it, crop)).filter(Boolean) : items;
}

/** a–b cut to the box, or null. */
function clipSeg(a, b, box) {
  let t0 = 0, t1 = 1;
  const d = [b[0] - a[0], b[1] - a[1]];
  for (const [p, q] of [[-d[0], a[0] - box.x0], [d[0], box.x1 - a[0]], [-d[1], a[1] - box.y0], [d[1], box.y1 - a[1]]]) {
    if (p === 0) { if (q < 0) return null; continue; }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    if (t0 > t1) return null;
  }
  return [[a[0] + d[0] * t0, a[1] + d[1] * t0], [a[0] + d[0] * t1, a[1] + d[1] * t1]];
}
function clipRing(ring, box) {
  let out = ring;
  for (const [axis, limit, keepAbove] of [[0, box.x0, true], [0, box.x1, false], [1, box.y0, true], [1, box.y1, false]]) {
    const inside = (p) => (keepAbove ? p[axis] >= limit : p[axis] <= limit), next = [];
    for (let i = 0; i < out.length; i++) {
      const a = out[i], b = out[(i + 1) % out.length];
      if (inside(a)) next.push(a);
      if (inside(a) !== inside(b)) { const t = (limit - a[axis]) / (b[axis] - a[axis]); next.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    out = next;
    if (!out.length) break;
  }
  return out;
}
/** An item cut to the crop box: itself when wholly inside, null when nothing is left. */
export function cropItem(it, box) {
  const inside = (p) => p[0] >= box.x0 && p[0] <= box.x1 && p[1] >= box.y0 && p[1] <= box.y1;
  if ((it.lines || []).every((l) => l.every(inside))) return it;
  const lines = itemSegments(it).map(([a, b]) => clipSeg(a, b, box)).filter(Boolean);
  const rings = it.rings ? it.rings.map((r) => clipRing(r, box)).filter((r) => r.length >= 3) : null;
  const segs = [];
  for (let i = 0; i + 3 < (it.segs?.length || 0); i += 4) { const s = clipSeg([it.segs[i], it.segs[i + 1]], [it.segs[i + 2], it.segs[i + 3]], box); if (s) segs.push(s[0][0], s[0][1], s[1][0], s[1][1]); }
  if (!lines.length && !segs.length && !rings?.length) return null;
  const out = { ...it, lines, segs, rings, closed: false };
  delete out.arc; delete out.spline;
  return out;
}

export function itemsBox(items) {
  let b = null;
  for (const it of items) for (const l of [...(it.lines || []), ...(it.rings || [])]) for (const [x, y] of l) b = b ? { x0: Math.min(b.x0, x), y0: Math.min(b.y0, y), x1: Math.max(b.x1, x), y1: Math.max(b.y1, y) } : { x0: x, y0: y, x1: x, y1: y };
  return b;
}

/** Sheet / PDF drawing items, drawn as a plan's drafting is (model-pdf.js): solid fill, mask, pattern strokes, outline. */
export function sheetItems(items, P) {
  const out = [];
  for (const d of items || []) {
    const color = d.pen?.color ? penHex(d.pen.color) : null, ink = color ? { color } : {};
    const dm = draftMark(d, color || undefined);
    if (d.solid && d.rings?.length) out.push({ t: 'fill', polys: d.rings.map((r) => r.map(P)), g: 0.6, ...ink, ...(dm ? { lh: dm } : {}) });
    if (d.mask && d.rings?.length) out.push({ t: 'fill', polys: d.rings.map((r) => r.map(P)), g: 1 });
    const n0 = out.length;
    for (let i = 0; i + 3 < (d.segs?.length || 0); i += 4) out.push({ t: 'line', pts: [P([d.segs[i], d.segs[i + 1]]), P([d.segs[i + 2], d.segs[i + 3]])], w: 0.13, g: 0, ...ink });
    if (dm && out.length > n0) out[n0].lh = dm;
    if (d.noEdge) continue;
    const w = d.pen?.w ? penMm(d.pen.w) : d.kind === 'hatch' ? 0.18 : 0.25, dash = penDash(d.pen?.dash);
    for (const l of d.lines || []) if (l.length > 1) out.push({ t: 'line', pts: [...l.map(P), ...(d.closed ? [P(l[0])] : [])], w, g: 0, ...ink, ...(dash ? { dash } : {}), ...(d.insul ? { lh: dm } : d.mask ? {} : { lk: d.kind === 'hatch' ? 'region' : 'draft' }) });
  }
  return out;
}
export { outsideMasks };
