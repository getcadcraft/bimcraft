/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view3d-marks.js (MW.1398): marks in a saved 3D view, the part without a page (Node runs it: tools/bimcraft-test/tag-like-test.mjs).
 * The marks are elev-marks.js's (same records, key '3d:<view name>'), so placeMarks / markAll / markLike work on them unchanged once an
 * element is given as a point on the screen: x to the right, y UP, in CSS pixels, at the ratio PX (paper millimetres at 96 dpi).
 *
 *   elements3d(ctx)                 → [{ guid, of, el, storey, length }]        ctx = elev-marks.js markContext(w)
 *   seenOnScreen(elements, pointOf) → the elements pointOf gives a point for    pointOf(e) → [x, y up] | null
 */
export const PX = 96 / 25.4;
export const CAP = 400;

export function elements3d(ctx) {
  const out = [], walls = new Map((ctx?.walls || []).map((w) => [w.guid, w]));
  for (const o of ctx?.openings || []) if (o.guid && (o.kind === 'door' || o.kind === 'window')) out.push({ guid: o.guid, of: o.kind, el: o, storey: walls.get(o.wallGuid)?.storey ?? null });
  for (const w of walls.values()) if (w.guid && !w.referenceIssue) out.push({ guid: w.guid, of: 'wall', el: w, storey: w.storey });
  for (const s of ctx?.services || []) {
    if (!s.guid) continue;
    let length = 600;
    if (s.of === 'duct' || s.of === 'pipe') {
      length = 0;
      for (let i = 1; i < (s.pts || []).length; i++) length = Math.max(length, Math.hypot(s.pts[i][0] - s.pts[i - 1][0], s.pts[i][1] - s.pts[i - 1][1]));
    }
    out.push({ guid: s.guid, of: s.of, el: s, storey: s.storey, length });
  }
  return out;
}

export function seenOnScreen(elements, pointOf) {
  const out = [];
  for (const e of elements) {
    const p = pointOf(e);
    if (p) out.push({ ...e, x: p[0], y: p[1], w: 0, h: 0 });
  }
  return out;
}
