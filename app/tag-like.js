/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tag-like.js: "Tag like this one" for the room and area tags of a plan (MW.85). No DOM, no IFC: Node runs it
 * (tools/bimcraft-test/tag-like-test.mjs). A room or area tag keeps its place as an offset from the label point of the room or area
 * it names (room-bounds.js), and its text height on paper; this copies those two things from one tag the person set right onto
 * the rooms (or areas) that have no tag yet, or, with Replace, onto the ones that have.
 *
 *   tagExample(tag)                       → { kind, offset: [dx, dy], paper }
 *   tagLikePlan({ example, parts, scope, candidates, tags, selected, replace, storey, defaultPaper })
 *        candidates: [{ guid, kind, storey, seed: [x, y], number, name, area }] (area = the text the plan shows)
 *        tags:       [{ guid, target, storey, kind }]         scope: 'selection' | 'view'
 *        parts:      { place: true, size: true }              a part left out keeps the tool's own default (centre of the room, the default height)
 *        → { items: [{ target, kind, existing, offset, paper, seed, lines }], left: n (tagged, not replaced), example: guid | null }
 *   boxOf(item, scale)                    → [x0, y0, x1, y1] of the tag text (spaces-geom.js tagSize)
 *   clashes(items, others, walls, scale)  → Set of target guids whose tag box meets another tag's box or a wall
 *   nudge(items, others, walls, scale)    → { items, moved, stuck }   the nearest free place: the mirrored sides, then steps along the tag
 *   tagLikeSpecs(plan)                    → { place: [spec], move: [{ guid, offset, paper }] }   for one operation
 * The example itself is never in the result.
 * MW.712: `view` 'section' | 'elevation' takes door, window, wall and service marks too (elev-marks.js): the example's kind is its
 * `of`, a candidate's seed is its point in that view (x along the view, y up), and an item may carry its own box `size` { w, h, gap }.
 */
import { tagLines, tagSize } from './spaces-geom.js';

const fin = (n) => Number.isFinite(n);
const pt = (p) => Array.isArray(p) && p.length >= 2 && fin(p[0]) && fin(p[1]);

export function tagExample(tag, view = 'plan') {
  if (!tag || !pt(tag.offset)) return null;
  return { kind: view !== 'plan' && tag.of ? tag.of : tag.kind === 'area' ? 'area' : 'room', offset: [Number(tag.offset[0]), Number(tag.offset[1])], paper: Number(tag.paper) > 0 ? Number(tag.paper) : 0 };
}

export function tagLikePlan({ view = 'plan', example, parts = {}, scope = 'view', candidates = [], tags = [], selected = new Set(), replace = false, storey = null, defaultPaper = 2.5, exampleGuid = null } = {}) {
  const ex = example && pt(example.offset) ? example : null;
  if (!ex) return { items: [], left: 0, example: null };
  const usePlace = parts.place !== false, useSize = parts.size !== false;
  const byTarget = new Map();
  for (const x of tags) if (x && x.target) byTarget.set(x.target, x);
  const items = [];
  let left = 0;
  for (const c of candidates) {
    if (!c || c.kind !== ex.kind || !pt(c.seed)) continue;
    if (storey !== null && c.storey !== storey) continue;
    if (scope === 'selection' && !selected.has(c.guid)) continue;
    const have = byTarget.get(c.guid);
    if (have && have.guid === exampleGuid) continue;   // the example's own room
    if (have && !replace) { left++; continue; }
    items.push({
      target: c.guid, kind: c.kind, existing: have ? have.guid : null,
      offset: usePlace ? [ex.offset[0], ex.offset[1]] : [0, 0],
      paper: useSize && ex.paper > 0 ? ex.paper : defaultPaper,
      seed: [c.seed[0], c.seed[1]], lines: view === 'plan' ? tagLines({ number: c.number, name: c.name }, { area: c.area || '' }) : c.lines || [],
    });
  }
  return { items, left, example: exampleGuid };
}

const sizeOf = (item, scale) => item.size || tagSize(item.lines, item.paper, scale);
export function boxOf(item, scale = 100) {
  const sz = sizeOf(item, scale);
  const cx = item.seed[0] + item.offset[0], cy = item.seed[1] + item.offset[1];
  return [cx - sz.w / 2, cy - sz.h / 2, cx + sz.w / 2, cy + sz.h / 2];
}
const overlap = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/** Does the wall (a, b, thickness t) cross the box? The box is grown by half the thickness and the line clipped to it (Liang-Barsky). */
export function wallHitsBox(w, box) {
  const pad = (Number(w.t) || 0) / 2;
  const x0 = box[0] - pad, y0 = box[1] - pad, x1 = box[2] + pad, y1 = box[3] + pad;
  const dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1];
  let u0 = 0, u1 = 1;
  for (const [p, q] of [[-dx, w.a[0] - x0], [dx, x1 - w.a[0]], [-dy, w.a[1] - y0], [dy, y1 - w.a[1]]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const r = q / p;
    if (p < 0) { if (r > u1) return false; if (r > u0) u0 = r; } else { if (r < u0) return false; if (r < u1) u1 = r; }
  }
  return u0 <= u1;
}

/** others: boxes [x0, y0, x1, y1] of tags already in the plan (the ones this operation does not move). */
function clashOf(item, boxes, walls, scale) {
  const b = boxOf(item, scale);
  return boxes.some((o) => overlap(b, o)) || walls.some((w) => wallHitsBox(w, b));
}
export function clashes(items, others = [], walls = [], scale = 100) {
  const bad = new Set();
  const boxes = items.map((i) => boxOf(i, scale));
  items.forEach((it, i) => {
    if (others.some((o) => overlap(boxes[i], o)) || walls.some((w) => wallHitsBox(w, boxes[i])) || boxes.some((b, j) => j !== i && overlap(boxes[i], b))) bad.add(it.target);
  });
  return bad;
}

export function nudge(items, others = [], walls = [], scale = 100) {
  const placed = others.slice(), out = [];
  let moved = 0, stuck = 0;
  items.forEach((it, i) => {
    const later = items.slice(i + 1).map((x) => boxOf(x, scale));   // a tag still to be placed counts where it is now
    if (!clashOf(it, placed.concat(later), walls, scale)) { out.push(it); placed.push(boxOf(it, scale)); return; }
    const sz = sizeOf(it, scale), [ox, oy] = it.offset;
    const tries = [[-ox, oy], [ox, -oy], [-ox, -oy]];
    for (let k = 1; k <= 6; k++) for (const [sx, sy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) tries.push([ox + sx * sz.w * k * 0.6, oy + sy * sz.gap * k]);
    let best = null;
    for (const o of tries) {
      const cand = { ...it, offset: o };
      if (!clashOf(cand, placed.concat(later), walls, scale)) { best = cand; break; }
    }
    if (best) { out.push(best); placed.push(boxOf(best, scale)); moved++; } else { out.push(it); placed.push(boxOf(it, scale)); stuck++; }
  });
  return { items: out, moved, stuck };
}

export function tagLikeSpecs(plan) {
  const place = [], move = [];
  for (const it of plan.items || []) {
    if (it.existing) move.push({ guid: it.existing, offset: it.offset, paper: it.paper });
    else place.push({ target: it.target, offset: it.offset, paper: it.paper });
  }
  return { place, move };
}
