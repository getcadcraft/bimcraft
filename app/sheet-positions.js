/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-positions.js : MW.298, saved places for the views on a sheet. No DOM, no imports: tools/bimcraft-test/sheet-positions-test.mjs runs it in Node.
 * A saved position is { id, name, anchor: 'center' | 'top-left' | 'bottom-left', slots: [{ x, y }] }: x, y in sheet mm from the bottom-left corner of the
 * drawing area (inside the border), one slot per placed view in the order the views are listed on the sheet. The anchor point of a view is taken from the
 * outline of its drawing (the box composeSheet gives), never from its title, so a long title does not shift the plan.
 * views = [{ i (place in the sheet's views), box [x0, y0, x1, y1] (sheet mm, y up), locked? }]; area = [x0, y0, x1, y1] (the border's inside, sheet mm).
 *   cleanPositions(list) → clean list     anchorPoint(box, anchor) → [x, y]     areaOf(paper [w, h], margin) → area
 *   makePosition({ name, anchor, views, area, id? }) → position       applyPosition(position, views, area) → { moves: [{ i, dx, dy }], skipped, off: [i], kept }
 *   (moves carry how far each view that moves goes, dx, dy in mm; skipped = locked views left alone; kept = views beyond the slots)
 */
export const ANCHORS = Object.freeze(['center', 'top-left', 'bottom-left']);
export const MAX_POSITIONS = 40, MAX_SLOTS = 200;
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const r2 = (v) => Math.round(v * 100) / 100;
const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);

export function cleanPositions(list) {
  const out = [], seen = new Set();
  for (const p of Array.isArray(list) ? list.slice(0, MAX_POSITIONS * 2) : []) {
    const name = cleanName(p?.name), id = String(p?.id || '').slice(0, 30);
    if (!name || !/^pos-\d+$/.test(id) || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name, anchor: ANCHORS.includes(p.anchor) ? p.anchor : 'center', slots: (Array.isArray(p.slots) ? p.slots : []).slice(0, MAX_SLOTS).map((s) => ({ x: r2(num(s?.x)), y: r2(num(s?.y)) })) });
    if (out.length >= MAX_POSITIONS) break;
  }
  return out;
}
export const areaOf = ([w, h], margin = 10) => [margin, margin, w - margin, h - margin];
export function anchorPoint(box, anchor = 'center') {
  const [x0, y0, x1, y1] = box;
  return anchor === 'top-left' ? [x0, y1] : anchor === 'bottom-left' ? [x0, y0] : [(x0 + x1) / 2, (y0 + y1) / 2];
}
const placed = (views) => (views || []).filter((v) => Array.isArray(v?.box)).sort((a, b) => a.i - b.i);
export function makePosition({ name, anchor = 'center', views, area, id = null }) {
  const a = ANCHORS.includes(anchor) ? anchor : 'center';
  return { id: id || '', name: cleanName(name), anchor: a, slots: placed(views).slice(0, MAX_SLOTS).map((v) => { const [x, y] = anchorPoint(v.box, a); return { x: r2(x - area[0]), y: r2(y - area[1]) }; }) };
}
export function applyPosition(position, views, area) {
  const out = { moves: [], skipped: 0, off: [], kept: 0 }, list = placed(views), eps = 0.01;
  list.forEach((v, n) => {
    const slot = position.slots[n];
    if (!slot) { out.kept++; return; }
    if (v.locked) { out.skipped++; return; }
    const [ax, ay] = anchorPoint(v.box, position.anchor), dx = area[0] + slot.x - ax, dy = area[1] + slot.y - ay;
    const b = [v.box[0] + dx, v.box[1] + dy, v.box[2] + dx, v.box[3] + dy];
    out.moves.push({ i: v.i, dx: r2(dx), dy: r2(dy) });
    if (b[0] < area[0] - eps || b[1] < area[1] - eps || b[2] > area[2] + eps || b[3] > area[3] + eps) out.off.push(v.i);
  });
  return out;
}
