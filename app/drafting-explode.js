/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drafting-explode.js — a drawing kept under a plan turned into drafting items of a view (MW.657). No DOM:
 * tools/bimcraft-test/drafting-view-test.mjs runs it in Node. Plan millimeters.
 *
 * What the underlay's own polylines cannot say (each one's layer, which are true arcs, the words, the hatches, the dimensions'
 * linework) is kept beside them on the underlay, in CadCraft_Underlay Detail (JSON):
 *   { v: 1, layers: [name], of: [layer index per polyline, straight ones then curves], arcs: [polyline indices],
 *     text: [[x, y, layer, words, turn°]], hatch: [[layer, pattern, ring…]], extra: [[layer, flat]] }
 * in plan millimeters under the underlay's own placement, so moving or turning the underlay carries it along. An underlay placed
 * before this has none: its lines and curves still explode, without layers, true arcs, words or hatches.
 *
 *   packDetail(under, place, placeFlat, turn) → the Detail string ('' when there is nothing to keep)   under = underlayParts()
 *   explodeItems(u, { min }) → { specs, texts, short, cut }   u = one of model-trace.js readUnderlays
 *   explodeUnderlay({ guid, view, level }) → op (one undo step; result { ids, made, items, texts, short, cut })
 *   The underlay stays. Every item carries its layer's name as its line style (words become text notes, which have none).
 */
import { op } from './model-ops.js';
import { readUnderlays } from './model-trace.js';
import { readDrafting, addDraftingIn, arcThrough, isViewKey } from './drafting.js';
import { savePlanAnnoIn } from './plan-annos.js';
import { ringArea } from './geom2d.js';

export const MAX_ITEMS = 3000, MAX_TEXTS = 1000, MAX_DETAIL_CHARS = 4e6, MAX_RING = 2000;
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const r2 = (v) => Math.round(v * 100) / 100;

export function packDetail(under, place, placeFlat, turn = 0) {
  const d = under?.detail;
  if (!d) return '';
  const layers = [], at = new Map();
  const li = (name) => { let i = at.get(name); if (i === undefined) { i = layers.push(String(name).slice(0, 80)) - 1; at.set(name, i); } return i; };
  const out = { v: 1, layers, of: [...d.lineLayers, ...d.curveLayers].map(li), arcs: d.circular.map((i) => under.lines.length + i), text: [], hatch: [], extra: [] };
  let room = MAX_DETAIL_CHARS - JSON.stringify(out).length;
  const push = (list, row) => { const n = JSON.stringify(row).length + 1; if (n <= room) { room -= n; list.push(row); } };
  for (const x of d.texts) { const p = place(x.p); push(out.text, [r2(p[0]), r2(p[1]), li(x.layer), x.s.slice(0, 2000), r2(x.rot + turn)]); }
  for (const x of d.hatches) push(out.hatch, [li(x.layer), x.pattern, ...x.rings.slice(0, 50).map((ring) => placeFlat(thin(ring)).map(r2))]);
  for (const x of d.extra) push(out.extra, [li(x.layer), placeFlat(x.pts).map(r2)]);
  return out.of.length || out.text.length || out.hatch.length || out.extra.length ? JSON.stringify(out) : '';
}
/** A boundary of more points than a hatch region is worth: every k-th one. */
function thin(flat) {
  const n = flat.length / 2;
  if (n <= MAX_RING) return flat;
  const k = Math.ceil(n / MAX_RING), out = [];
  for (let i = 0; i < n; i += k) out.push(flat[2 * i], flat[2 * i + 1]);
  return out;
}

const pairs = (flat, f) => { const out = []; for (let i = 0; i + 1 < flat.length; i += 2) out.push(f(flat[i], flat[i + 1])); return out; };
const lengthOf = (pts) => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; };
const inside = (p, ring) => { let is = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) is = !is; } return is; };
/** Rings of one hatch → regions, each an outline and the holes in it (islands inside a hole are regions again). */
function regions(rings) {
  const list = rings.map((r) => ({ r, a: Math.abs(ringArea(r)) })).sort((m, n) => n.a - m.a), out = [];
  for (const { r } of list) {
    const home = out.find((g) => inside(r[0], g.pts) && !g.holes.some((h) => inside(r[0], h)));
    if (home) home.holes.push(r); else out.push({ pts: r, holes: [] });
  }
  return out;
}

/** The drafting items (and words) an underlay comes apart into. `min` = the shortest line the view takes. */
export function explodeItems(u, { min = 10 } = {}) {
  let d = null;
  try { d = JSON.parse(u.detail || 'null'); } catch (e) { d = null; }
  if (d?.v !== 1) d = null;
  const P = u.place || { x: 0, y: 0, angle: 0 }, c = Math.cos(P.angle * Math.PI / 180), s = Math.sin(P.angle * Math.PI / 180);
  const at = (x, y) => [P.x + c * x - s * y, P.y + s * x + c * y];   // the detail is stored before the underlay's own moves; its polylines are read after them
  const layer = (i) => (i === undefined ? '' : String(d?.layers?.[i] ?? ''));
  const arcs = new Set(d?.arcs || []);
  const specs = [], texts = [];
  let short = 0, cut = 0;
  const add = (spec) => { if (specs.length >= MAX_ITEMS) cut++; else specs.push(spec); };
  for (const h of d?.hatch || []) {
    const rings = h.slice(2).map((f) => pairs(f, at)).filter((r) => r.length >= 3);
    for (const g of regions(rings)) { if (Math.abs(ringArea(g.pts)) < min * min) short++; else add({ kind: 'hatch', pts: g.pts, holes: g.holes, pattern: h[1], scale: 1, style: layer(h[0]) }); }
  }
  const polyline = (pts, style) => {
    if (pts.length < 2 || lengthOf(pts) < min) { short++; return; }
    const shut = pts.length > 3 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.5;
    add({ kind: 'lines', pts: shut ? pts.slice(0, -1) : pts, closed: shut, style });
  };
  u.lines.forEach((flat, i) => {
    const pts = pairs(flat, (x, y) => [x, y]), style = layer(d?.of?.[i]);
    if (arcs.has(i) && pts.length >= 3) {
      const n = pts.length - 1, round = Math.hypot(pts[0][0] - pts[n][0], pts[0][1] - pts[n][1]) < 0.5;
      const a = round ? arcThrough(pts[0], pts[Math.round(n / 3)], pts[Math.round(2 * n / 3)]) : arcThrough(pts[0], pts[Math.floor(n / 2)], pts[n]);
      if (a && a.r >= min / 10 && lengthOf(pts) >= min) { add(round ? { kind: 'circle', center: a.c, radius: a.r, style } : { kind: 'arc', center: a.c, radius: a.r, a0: a.a0, a1: a.a1, style }); return; }
    }
    polyline(pts, style);
  });
  for (const x of d?.extra || []) polyline(pairs(x[1], at), layer(x[0]));
  for (const t of d?.text || []) {
    if (texts.length >= MAX_TEXTS) { cut++; continue; }
    texts.push({ kind: 'text', p: at(t[0], t[1]), text: String(t[3]), rot: (((t[4] + P.angle) % 360) + 360) % 360, style: layer(t[2]) });
  }
  return { specs, texts, short, cut };
}

export function explodeUnderlay({ guid, view, level }) {
  return op((w) => {
    if (!isViewKey(view)) refuse('model.err.dr.view');
    const u = readUnderlays(w).find((x) => x.guid === guid);
    if (!u) refuse('model.err.gone');
    const { specs, texts, short, cut } = explodeItems(u, { min: view.startsWith('drafting:') ? 1 : 10 });
    if (!specs.length && !texts.length) refuse('model.err.dr.explode');
    // above what was brought to the front before; worked out once, not once an item
    const top = readDrafting(w).reduce((m, x) => (x.view === view && x.order > m ? x.order : m), 0);
    const ids = [], made = new Map();
    let items = 0, notes = 0, bad = 0;
    const take = (r) => { for (const id of r.ids || [r.id]) ids.push(id); for (const [g, id] of r.made || []) made.set(g, id); };
    for (const spec of specs) {
      try { take(addDraftingIn(w, { ...spec, view, level, order: top > 0 ? top + 1 : 0 })); items++; } catch (e) { if (/^model\.err\.dr\./.test(e.key || '')) bad++; else throw e; }
    }
    for (const { style, ...n } of texts) { take(savePlanAnnoIn(w, { ...n, view, level })); notes++; }
    return { id: ids[0] ?? null, ids, made, items, texts: notes, short: short + bad, cut };
  });
}
