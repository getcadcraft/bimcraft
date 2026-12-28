/* SPDX-License-Identifier: Apache-2.0 */
/**
 * section-cut-priority.js — where two cut elements overlap in a section, the stronger one is drawn whole and the other stops at it
 * (0.14 MW.495, lane 1). No DOM, no model access, no new dependency: the clipping is the convex subtraction the plan's layer clean-up
 * already uses (walls/layerjoin.js). Read-only: quantities and the 3D body are not touched.
 *
 *   CATEGORY_PRIORITY            the start values by category (one table; the help shows the same numbers)
 *   cutPriority(el, types, cats) → the element's own value, else its type's, else its category's start value
 *   resolveCuts(faces, opts)     → faces with the weaker polygons cut back
 *
 * A face is { element, category?, priority?, typeKey?, loops: [[ [x,y], … ], …] } in the section's x,y. Loops of one face are
 * pieces of one element and are never cut by each other. Equal priority leaves both. A weaker loop that a stronger one splits comes
 * back as several loops of the SAME face, so picking and tags still reach one element. Only pairs whose boxes overlap are tested.
 * A stronger loop that is not convex is left alone (nothing is cut by it); sloping and curved mesh faces are not resolved here.
 */
import { subtractConvex } from './walls/layerjoin.js';
import { joinSectionCuts } from './joins-draw.js';   // MW.1531

/** Start values: the higher number is drawn whole. */
export const CATEGORY_PRIORITY = Object.freeze({
  column: 900, beam: 800, structuralFloor: 700, wall: 600, floor: 500, roof: 500, finish: 200, other: 400,
});
export const PRIORITY_MAX = 999;

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(PRIORITY_MAX, Math.max(0, Math.round(v))) : null);

/** The element's own value, else its type's (types: { [typeKey]: n }), else its category's (cats: overrides of the table). */
export function cutPriority(el, types = null, cats = null) {
  if (!el) return CATEGORY_PRIORITY.other;
  const own = num(el.priority); if (own !== null) return own;
  const t = el.typeKey != null && types ? num(types[el.typeKey]) : null; if (t !== null) return t;
  const c = cats ? num(cats[el.category]) : null; if (c !== null) return c;
  return CATEGORY_PRIORITY[el.category] ?? CATEGORY_PRIORITY.other;
}

const box = (p) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of p) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return [x0, y0, x1, y1]; };
const meet = (a, b) => a[0] < b[2] - 1e-6 && b[0] < a[2] - 1e-6 && a[1] < b[3] - 1e-6 && b[1] < a[3] - 1e-6;
const convex = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], c = p[(i + 2) % p.length], z = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (Math.abs(z) < 1e-9) continue; if (!s) s = Math.sign(z); else if (Math.sign(z) !== s) return false; } return true; };

/** opts: { use = true (false → the faces unchanged), types, cats, joins: [{ win, lose (element.key), same }] }. A join's order
 *  overrides the numbers for its pair (joins-draw.js), with priorities on or off. Returns new faces; the input is not changed. */
export function resolveCuts(faces, { use = true, types = null, cats = null, joins = null, skip = null } = {}) {
  const list = (faces || []).map((f) => ({ ...f, loops: (f.loops || []).map((l) => l.map((p) => [p[0], p[1]])) }));
  if (joins?.length && list.length > 1) {
    const keyed = list.map((f) => ({ key: f.element?.key, loops: f.loops }));
    const joined = new Set(joins.flatMap((j) => [j.win + '|' + j.lose, j.lose + '|' + j.win]));
    const rest = use ? resolveCuts(faces, { types, cats, joins: null, skip: joined }) : list;
    const done = joinSectionCuts(rest.map((f) => ({ key: f.element?.key, loops: f.loops })), joins, keyed);
    return rest.map((f, i) => ({ ...f, loops: done[i].loops }));
  }
  if (!use || list.length < 2) return list;
  const pri = list.map((f) => cutPriority({ ...f.element, ...(f.priority != null ? { priority: f.priority } : {}), category: f.category ?? f.element?.category, typeKey: f.typeKey ?? f.element?.typeKey }, types, cats));
  const order = list.map((_, i) => i).sort((a, b) => pri[b] - pri[a]);   // strongest first; the original loops of a stronger face are the cutters
  const orig = list.map((f) => f.loops.map((l) => ({ l, b: box(l) })));
  for (let wi = 0; wi < order.length; wi++) {
    const w = order[wi];
    for (let si = 0; si < wi; si++) {
      const s = order[si];
      if (pri[s] === pri[w] || skip?.has(list[s].element?.key + '|' + list[w].element?.key)) continue;
      for (const c of orig[s]) {
        if (c.l.length < 3 || !convex(c.l)) continue;
        const next = [];
        for (const l of list[w].loops) {
          if (!meet(box(l), c.b)) { next.push(l); continue; }
          next.push(...subtractConvex(l, c.l));
        }
        list[w].loops = next;
      }
    }
  }
  return list;
}

/** The category of a cut face from its IFC class (a slab is a structural floor; a roof slab or a covering is not). */
export function categoryOfClass(cls) {
  const c = String(cls || '');
  if (/Column/.test(c)) return 'column';
  if (/Beam|Member/.test(c)) return 'beam';
  if (/Wall/.test(c)) return 'wall';
  if (/Slab|Footing|Plate/.test(c)) return 'structuralFloor';
  if (/Roof/.test(c)) return 'roof';
  if (/Covering/.test(c)) return 'finish';
  return 'other';
}

/** Applies resolveCuts to a section view's cut list ({ key, cls, loops, layers? }). pr = { use, own: {key: n}, types: {key: n}, cats }.
 *  A cut that loses area gets its loops, its layers' polygons and hatches, and the layer boundaries cut back too. Returns the new list. */
export function resolveViewCuts(cuts, pr = {}, clipHatch = null) {
  if (!pr || !Array.isArray(cuts) || cuts.length < 2) return cuts;
  if (pr.joins?.length) {   // MW.1531: the joined pairs by their order, the rest by priority
    const joined = new Set(pr.joins.flatMap((j) => [j.win + '|' + j.lose, j.lose + '|' + j.win]));
    return joinSectionCuts(resolveViewCuts(cuts, { ...pr, joins: null, skip: joined }, clipHatch), pr.joins, cuts);
  }
  if (pr.use === false) return cuts;
  const faces = cuts.map((c) => ({ element: { category: categoryOfClass(c.cls), typeKey: pr.typeOf?.[c.key] ?? c.typeKey }, priority: pr.own?.[c.key], loops: c.loops }));
  if (pr.skip) faces.forEach((f, i) => { f.element.key = cuts[i].key; });
  const out = resolveCuts(faces, { types: pr.types, cats: pr.cats, skip: pr.skip });
  const pri = faces.map((f) => cutPriority({ ...f.element, ...(f.priority != null ? { priority: f.priority } : {}) }, pr.types, pr.cats));
  return cuts.map((c, i) => {
    const loops = out[i].loops, same = loops.length === c.loops.length && loops.every((l, j) => l.length === c.loops[j].length && l.every((p, k) => p[0] === c.loops[j][k][0] && p[1] === c.loops[j][k][1]));
    if (same) return c;
    const cutters = faces.filter((f, j) => pri[j] > pri[i] && !pr.skip?.has(cuts[j].key + '|' + c.key));
    const bound = (x, y0, y1) => cutters.some((f) => f.loops.some((l) => { const b = box(l); return x > b[0] + 1e-6 && x < b[2] - 1e-6 && y1 > b[1] && y0 < b[3]; }));
    const row = { ...c, loops };
    if (c.layers) {
      row.layers = c.layers.map((l) => {
        const polys = resolveCuts([{ element: { category: 'other' }, priority: 0, loops: l.polys }, ...cutters.map((f) => ({ element: { category: 'other' }, priority: 1, loops: f.loops }))], {})[0].loops;
        return { ...l, polys, hatch: l.hatch?.length && clipHatch ? polys.flatMap((p) => clipHatch(p, l)) : (l.hatch?.length ? [] : l.hatch) };
      });
      row.boundaries = (c.boundaries || []).map((b) => ({ ...b, paths: (b.paths || []).filter((p) => !bound(p[0][0], Math.min(p[0][1], p[1][1]), Math.max(p[0][1], p[1][1]))) })).filter((b) => b.paths.length);
    }
    return row;
  });
}
