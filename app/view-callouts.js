/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-callouts.js (MW.1486): callouts drawn on elevations and sections. No DOM. Everything is in view mm (x along the view's right, y up).
 *   projectedRoot(callouts, id, sections) → { kind: 'section' | 'elevation', ref, chain, key } | null (not one of these, or its view is gone)
 *   tagSpot(crop, r) → { at: the bubble's middle, lead: [[corner], [on the bubble]] }     r = 5 mm on paper in view mm
 *   calloutMarks(callouts, parentKey, sheets, noRef) → [{ id, crop, label: [name, "<n> / <sheet>" | "–"], sheets: [numbers] }]
 *       words: (n, sheet) → the reference's text
 *   framedOnly(view, crop) → the view limited to the frame: level lines and grid lines cut to it, bounds = the frame
 */
import { calloutRoot, calloutSheetRef } from './views-model.js';

export function projectedRoot(callouts, id, sections = null) {
  const r = calloutRoot(callouts, id, new Set(), sections);
  return r && (r.kind === 'section' || r.kind === 'elevation') ? { ...r, key: r.kind + ':' + r.ref } : null;
}
/** The scales a callout of a section or elevation offers: the detail scales, then the drawing scales of the units (`list`). */
export function calloutScales(metric, list) {
  const fine = metric ? [[5, '1:5'], [10, '1:10']] : [[4, '3" = 1\'-0"'], [8, '1-1/2" = 1\'-0"'], [12, '1" = 1\'-0"']];   // i18n-ignore: drawing scales
  return [...fine.map(([ratio, label]) => ({ ratio, label })), ...list.filter((x) => !fine.some(([r]) => r === x.ratio))];
}
export function tagSpot(crop, r) {
  const at = [crop[2] + r * 1.6, crop[3] + r * 1.6], k = Math.SQRT1_2;
  return { at, lead: [[crop[2], crop[3]], [at[0] - r * k, at[1] - r * k]] };
}
export function calloutMarks(callouts, parentKey, sheets, noRef, words) {
  return callouts.filter((c) => c.parent === parentKey).map((c) => {
    const on = noRef ? null : calloutSheetRef(c.id, sheets);
    return { id: c.id, crop: c.crop.slice(), label: noRef ? [c.name] : [c.name, on ? words(on.n, on.number) : '\u2013'], name: c.name, sheets: on ? [on.number, ...on.more] : [] };
  });
}
export function framedOnly(view, crop) {
  const [x0, y0, x1, y1] = crop, inX = (x) => x >= x0 - 1 && x <= x1 + 1, inY = (y) => y >= y0 - 1 && y <= y1 + 1;
  view.grids = (view.grids || []).filter((g) => inX(g.x)).map((g) => ({ ...g, y0, y1 }));
  view.notes = (view.notes || []).map((n) => {
    if (n.t !== 'level') return n;
    const a = Math.max(n.x0, x0), b = Math.min(n.x1, x1);
    return inY(n.y) && b > a ? { ...n, x0: a, x1: b } : null;
  }).filter(Boolean);
  view.bounds = { x0, y0, x1, y1 };
  view.crop = true;
  return view;
}
