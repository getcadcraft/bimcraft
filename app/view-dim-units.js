/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-dim-units.js (0.13 MU.3): the units of a dimension placed in an elevation, a section or an unrolled elevation. Such a
 * dimension is kept as two points of the view (elev-edit.js CadCraft_ViewDims), tied to no element, so the element at each end is
 * looked up each time it is drawn: the walls, doors and windows, which are what the Dimension tool's clicks catch. Nothing is
 * stored. No DOM.
 *
 *   viewDimUnits(F, snap, { skip }) → (dim) => unit | '' ('' = the drawing's)
 *     F = the view's plane (elev-edit.js frameOf, or an unrolled view's with its own items), skip = a set of GlobalIds not shown
 *
 * THE RULE (help: edit-in-elevations.md, "The units of a dimension in an elevation")
 *   An end is on a wall, door or window when it lies on its edge: the left or right one for a horizontal dimension, the lower or
 *   upper one for a vertical one. With none there, an end in line with the edge of a door or window in the same wall is on that.
 *   What a nearer wall hides does not count.
 *   Both ends on one element: its units. Else object-units.js endsUnits. Several elements can lie at one end (walls of two levels
 *   that meet): when they do not all give the same units, the drawing's are used.
 */
import { viewItemsOf } from './elev-edit.js';
import { occluders, hidden } from './elev-marks.js';
import { endsUnits } from './object-units.js';

const TOL = 1;     // mm: a dimension's points are kept in whole millimeters
const INSIDE = [3, 400];  // mm in from an element's edge: where it is asked whether a nearer wall hides it (in a section the walls cut at its two ends cover the first)
const DRAWING = () => '';
const clamp = (v, a, b, by) => (b - a > 2 * by ? Math.min(Math.max(v, a + by), b - by) : (a + b) / 2);

export function viewDimUnits(F, snap, { skip = null } = {}) {
  const byGuid = snap?.ownUnits?.byGuid;
  if (!F || !byGuid?.size) return DRAWING;
  const shown = (g) => !skip?.has(g), items = F.items ? F.items(snap) : viewItemsOf(F, snap);
  // an unrolled view shows each wall on its own stretch: nothing stands in front of it
  const nearer = F.items ? [] : occluders(F, { ...snap, walls: (snap.walls || []).filter((w) => shown(w.guid)) });
  const near = (g) => nearer.find((o) => o.guid === g)?.near ?? 0;
  const walls = items.walls.filter((w) => shown(w.guid)).map((box) => ({ guid: box.guid, id: box.guid, box, ownUnits: byGuid.get(box.guid) || '' }));
  const openings = items.openings.filter((o) => shown(o.guid) && shown(o.wall)).map((box) => ({
    guid: box.guid, wall: box.wall, box, host: items.walls.find((w) => w.guid === box.wall), ownUnits: byGuid.get(box.guid) || '', wallUnits: byGuid.get(box.wall) || '',
  }));
  const all = [...walls, ...openings];
  const seen = (e, p) => INSIDE.some((by) => !hidden(nearer, clamp(p[0], e.box.x0, e.box.x1, by), clamp(p[1], e.box.y0, e.box.y1, by), near(e.wall || e.guid), e.wall || e.guid));
  /** What the point p lies on, for a dimension measured across (left to right) or up. */
  const at = (p, across) => {
    const [v, along] = across ? p : [p[1], p[0]];
    const edges = ({ x0, x1, y0, y1 }) => (across ? [x0, x1] : [y0, y1]), reach = ({ x0, x1, y0, y1 }) => (across ? [y0, y1] : [x0, x1]);
    const within = (box) => { const [a, b] = reach(box); return along >= a - TOL && along <= b + TOL; };
    const inLine = all.filter((e) => edges(e.box).some((q) => Math.abs(q - v) <= TOL) && seen(e, p)), on = inLine.filter((e) => within(e.box));
    return on.length ? on : inLine.filter((e) => e.host && within(e.host));
  };
  return (dim) => {
    const across = Math.abs(dim.b[0] - dim.a[0]) >= Math.abs(dim.b[1] - dim.a[1]), a = at(dim.a, across), b = at(dim.b, across);
    const both = a.filter((e) => b.includes(e));
    const found = new Set(both.length ? both.map((e) => endsUnits(e, e)) : a.flatMap((e) => b.map((f) => endsUnits(e, f))));
    return found.size === 1 ? [...found][0] : '';
  };
}
