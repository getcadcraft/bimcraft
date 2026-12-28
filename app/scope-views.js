/* SPDX-License-Identifier: Apache-2.0 */
/**
 * scope-views.js — elevations and sections that follow a scope box, and dependent ones (MW.701). No DOM:
 * node bin/test-bimcraft.mjs --scope-boxes runs it in Node.
 *
 * View coordinates are those of res-views.js: x = plan point · the view's right axis, y = height above the view's level
 * (an elevation: the ground level; a section: its line's level), mm.
 *   viewContext(w)                  the levels, section lines, boxes, what follows them and the copies, read once
 *   boxViewCrop(w, ctx, box, base)  { crop: [x0, y0, x1, y1] } a box gives a view, or { miss: true } (a section line that
 *                                   does not cross the box). A side the box leaves open is OPEN mm away.
 *   viewSettings(w, key, ctx)       what 'elevation:<side>' | 'section:<guid>' | 'callout:<copy id>' is drawn with:
 *                                   projected-views.js's record, its crop the followed box's; + box (id), miss
 *   limitView(w, ctx, view, base)   grid lines and level marks shown only inside a box stop at it (a view that follows one)
 *   matchNotes(w, ctx, key, o)      match-line notes { t: 'match', a, b, axis, side, text } of a dependent view or its parent
 */
import { readScopeBoxes, readShowIn, boxInPlan, boxSpan, clipToBox, matchLines } from './scope-boxes.js';
import { readCopies } from './view-copies.js';
import { readLevels } from './model-levels.js';
import { readSectionLines, sectionDir } from './res-sheets.js';
import { elevationDirs } from './res-views.js';
import { jogSpans } from './section-jog-view.js';
import { readProjectedView } from './projected-views.js';
import { readCallouts, calloutRoot } from './views-model.js';   // MW.1486

export const OPEN = 1e7;   // an open side of a box: 10 km out, past any building

export function viewContext(w) {
  let sections = [];
  try { sections = readSectionLines(w); } catch (e) { /* none readable */ }
  return { levels: readLevels(w), sections, boxes: readScopeBoxes(w), show: readShowIn(w), copies: readCopies(w), callouts: readCallouts(w) };
}
export const followedBox = (ctx, key) => { const id = ctx.show.get('crop:' + key); return (id && ctx.boxes.find((b) => b.id === id)) || null; };

/** The frame of an elevation or a section: { right, level, sl? } or null. */
function frameOfView(ctx, base) {
  const [kind, ref] = String(base).split(':');
  if (kind === 'elevation') {
    const dir = elevationDirs[ref], level = ctx.levels.find((l) => Math.abs(l.elevation) < 1) || ctx.levels[0];   // as rsu-sheets.js draws them
    return dir && level ? { right: [dir[1], -dir[0]], level, dir } : null;
  }
  const sl = ctx.sections.find((s) => s.guid === ref), level = sl && ctx.levels.find((l) => l.id === sl.storey);
  if (!level) return null;
  const { dir } = sectionDir(sl);
  return { right: [dir[1], -dir[0]], level, dir, sl };
}

export function boxViewCrop(w, ctx, box, base) {
  const F = frameOfView(ctx, base);
  if (!F) return { miss: true };
  const plan = boxInPlan(box, w.storeyWorld(F.level.id));
  let [x0, x1] = boxSpan(plan, F.right);
  if (F.sl) {
    const pts = F.sl.points || [F.sl.a, F.sl.b];
    if (!pts.slice(1).some((q, i) => clipToBox(pts[i], q, plan))) return { miss: true };
    if (F.sl.points) {   // a jogged line: each piece stands moved in the drawing
      let lo = Infinity, hi = -Infinity;
      for (const sp of jogSpans(F.sl, F.dir)) {
        const a = Math.max(x0, sp.lo), b = Math.min(x1, sp.hi);
        if (b > a) { lo = Math.min(lo, a + sp.shift); hi = Math.max(hi, b + sp.shift); }
      }
      if (!(hi > lo)) return { miss: true };
      [x0, x1] = [lo, hi];
    }
  }
  const at = (g) => ctx.levels.find((l) => l.guid === g);
  const bottom = box.bottom ? at(box.bottom) : null, top = box.top ? at(box.top) : null;
  const y0 = bottom ? bottom.elevation - F.level.elevation : -OPEN;
  let y1 = top ? top.elevation - F.level.elevation : OPEN;
  if (y1 - y0 < 100) y1 = y0 + (top?.height || bottom?.height || 3000);   // bottom and top on one level: that storey
  return { crop: [x0, y0, x1, y1] };
}

export function viewSettings(w, key, ctx = viewContext(w), depth = 0) {
  const cp = String(key).startsWith('callout:') ? ctx.copies.find((c) => c.id === key.slice(8)) : null;
  let set, base = key;
  if (cp) {
    base = cp.base;
    if (cp.mode === 'own') set = { ...cp.range };
    else {
      const { box, miss, ...parent } = depth < 60 ? viewSettings(w, cp.of, ctx, depth + 1) : readProjectedView(w, cp.base);
      if (cp.mode === 'linked') return { ...parent, box, miss };
      set = { ...parent, crop: cp.range.crop };   // dependent: all of its parent's, its own crop
    }
  } else if (String(key).startsWith('callout:')) {
    // MW.1486: a callout of a section or elevation: that view's settings (its look, cut priority, depth cue), its own crop and scale
    const c = (ctx.callouts || []).find((x) => x.id === key.slice(8)), root = c && calloutRoot(ctx.callouts, c.id, new Set(), new Set(ctx.sections.map((s) => s.guid)));
    if (!root || (root.kind !== 'section' && root.kind !== 'elevation')) return { ...readProjectedView(w, key), box: null, miss: false };
    const { box, miss, ...of } = viewSettings(w, root.kind + ':' + root.ref, ctx, depth + 1);
    return { ...of, crop: c.crop.slice(), scale: c.scale, box: null, miss: false };
  } else set = readProjectedView(w, key);
  const box = followedBox(ctx, key);
  if (!box) return { ...set, box: null, miss: false };
  const r = boxViewCrop(w, ctx, box, base);
  return r.miss ? { ...set, box: box.id, miss: true } : { ...set, crop: r.crop, box: box.id, miss: false };
}

/** Changes `view` (projectView's result with grids and notes) of a view that follows a box. */
export function limitView(w, ctx, view, base) {
  const memo = new Map();
  const limit = (key) => {   // → null (no box: as it was) | { miss } | { crop }
    const id = ctx.show.get(key), box = id && ctx.boxes.find((b) => b.id === id);
    if (!box) return null;
    if (!memo.has(id)) memo.set(id, boxViewCrop(w, ctx, box, base));
    return memo.get(id);
  };
  view.grids = (view.grids || []).map((g) => {
    const r = limit('grid:' + g.tag);
    if (!r) return g;
    if (r.miss || g.x < r.crop[0] - 1 || g.x > r.crop[2] + 1) return null;
    return { ...g, y0: r.crop[1], y1: r.crop[3] };
  }).filter(Boolean);
  const F = frameOfView(ctx, base);
  view.notes = (view.notes || []).map((n) => {
    if (n.t !== 'level' || !F) return n;
    const lv = ctx.levels.find((l) => Math.abs(l.elevation - F.level.elevation - n.y) < 1 && ctx.show.get('level:' + l.guid));
    const r = lv && limit('level:' + lv.guid);
    if (!r) return n;
    if (r.miss || n.y < r.crop[1] - 1 || n.y > r.crop[3] + 1) return null;
    const x0 = Math.max(n.x0, r.crop[0]), x1 = Math.min(n.x1, r.crop[2]);
    return x1 > x0 ? { ...n, x0, x1 } : null;
  }).filter(Boolean);
  return view;
}

/**
 * Where the dependents of a view meet. `key` = the view drawn; bounds = what it shows; ref(id) = what a part is called (its
 * sheet, else its name); text(kind, fill) = the words ('see' | 'both').
 */
export function matchNotes(w, ctx, key, { bounds, ref, text }) {
  const me = String(key).startsWith('callout:') ? ctx.copies.find((c) => c.id === key.slice(8)) : null;
  const parent = me?.mode === 'dependent' ? me.of : me && me.mode !== 'own' ? null : key;
  const kids = parent && bounds ? ctx.copies.filter((c) => c.mode === 'dependent' && c.of === parent) : [];
  if (kids.length < 2) return [];
  const mine = me?.mode === 'dependent' ? me.id : null;
  const parts = kids.map((c) => ({ id: c.id, rect: viewSettings(w, 'callout:' + c.id, ctx).crop })).filter((p) => p.rect);
  const lim = [[bounds.x0, bounds.x1], [bounds.y0, bounds.y1]], out = [];
  for (const m of matchLines(parts)) {
    if (mine && m.a !== mine && m.b !== mine) continue;
    const k = m.axis, o = 1 - k, lo = Math.max(m.p0[o], lim[o][0]), hi = Math.min(m.p1[o], lim[o][1]);
    if (!(hi > lo) || m.p0[k] < lim[k][0] - 10 || m.p0[k] > lim[k][1] + 10) continue;
    const P = (t) => (k === 0 ? [m.p0[0], t] : [t, m.p0[1]]);
    out.push({ t: 'match', a: P(lo), b: P(hi), axis: k, side: mine ? (m.a === mine ? -1 : 1) : 0,
      text: mine ? text('see', { ref: ref(m.a === mine ? m.b : m.a) }) : text('both', { a: ref(m.a), b: ref(m.b) }) });
  }
  return out;
}
