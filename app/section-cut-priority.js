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

/** opts: { use = true (false → the faces unchanged), types, cats }. Returns new faces; the input is not changed. */
export function resolveCuts(faces, { use = true, types = null, cats = null } = {}) {
  const list = (faces || []).map((f) => ({ ...f, loops: (f.loops || []).map((l) => l.map((p) => [p[0], p[1]])) }));
  if (!use || list.length < 2) return list;
  const pri = list.map((f) => cutPriority({ ...f.element, ...(f.priority != null ? { priority: f.priority } : {}), category: f.category ?? f.element?.category, typeKey: f.typeKey ?? f.element?.typeKey }, types, cats));
  const order = list.map((_, i) => i).sort((a, b) => pri[b] - pri[a]);   // strongest first; the original loops of a stronger face are the cutters
  const orig = list.map((f) => f.loops.map((l) => ({ l, b: box(l) })));
  for (let wi = 0; wi < order.length; wi++) {
    const w = order[wi];
    for (let si = 0; si < wi; si++) {
      const s = order[si];
      if (pri[s] === pri[w]) continue;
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
