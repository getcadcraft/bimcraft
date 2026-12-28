/* SPDX-License-Identifier: Apache-2.0 */
/**
 * outline-redraw.js — MW.1642: "Draw the outline again" for a drawn floor, a roof plane, a shaft and a vertical opening. The kind's own
 * outline tool runs in redraw mode: the old outline stays on the plan as a faint line whose corners and edges catch the pointer, and
 * Finish writes the new points over the old ones (the reshape step the grips use), one undo step. Escape or another tool keeps the old.
 * One mount per plan:  const rd = outlineRedraw(modelUi)
 *   rd.start(A, spec)   spec = { tool, guid, points, levelId?, back?, rule(pts) → lang key | null, order?(pts, way) → pts,
 *                                hint, op(pts) → op, label(), key, after?(pts) → () => void }
 *   rd.active(tool)     the spec while that tool is redrawing, else null
 *   rd.problem(tool, pts)   the refusal as a sentence, or null (asked before the sketch is taken, so a refusal loses no points)
 *   rd.order(tool, pts, way) · rd.hintText(tool) · rd.finish(A, pts) · rd.cancel(A)
 *   (MW.1654: a roof from walls redraws with the roofplane tool, roof-outline-ui.js)
 * The words are here in English; a language file that has the key wins.
 */
import { t, has, fill } from './i18n.js';
import { ModelWriter } from './model-write.js';
import { pinGuardGuid } from './pin-core.js';
import { planeFrame } from './res-roofplane.js';

export const REDRAW_WORDS = {
  'model.redraw.hint.floor': 'Draw the new outline of this floor. Click the first corner again, double-click or press Enter to finish. The old outline is faint. Its openings and falls stay. Escape keeps the old outline.',
  'model.redraw.hint.roof': 'Draw the new outline of this roof plane. The first edge you draw is the eave. Slope and eave height stay. Escape keeps the old outline.',
  'model.redraw.hint.ownroof': 'Draw the new outline of this roof. Click the first corner again, double-click or press Enter to finish. The old outline is faint. Edges drawn along an old edge keep its slope, overhang or gable. Escape keeps the old outline.',
  'model.redraw.hint.shaft': 'Draw the new outline of this shaft. Its base and top stay as they are. The old outline is faint. Escape keeps the old outline.',
  'model.redraw.hint.vopening': 'Draw the new outline of this opening. It still cuts the same floor, ceiling or roof. The old outline is faint. Escape keeps the old outline.',
  'model.redraw.eave': 'The first edge drawn is the eave, and this one faces another way than the old eave, or has corners below it. Start along the eave, or press Backspace and draw again.',
  'model.redraw.follows.floor': 'The outline follows the walls. Floor by outline draws a floor with its own outline.',
  'model.redraw.follows.roof': 'The outline follows the walls. Roof plane draws a roof with its own outline.',
};
export function word(key, vars = {}) {
  if (has(key)) return t(key, vars);
  const en = REDRAW_WORDS[key];
  return en === undefined ? t(key, vars) : fill(en, vars);
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
/** No corner lies further down the slope than the first edge (the eave). */
function lowestFirst(pts) {
  const f = planeFrame(pts);
  return pts.every((p) => (p[0] - f.o[0]) * f.n[0] + (p[1] - f.o[1]) * f.n[1] >= -1);
}
/** A new roof outline's first edge is still the eave: it faces up the slope the old one did (within 45°) and nothing falls below it. */
export function eaveKept(next, old) {
  if (dot(planeFrame(next).n, planeFrame(old).n) < Math.SQRT1_2) return false;
  return !lowestFirst(old) || lowestFirst(next);
}
/** A rectangle has no first edge of its own (it depends on which corners were clicked): take the side that is the old eave's. */
export function eaveFirst(pts, old) {
  let best = pts, score = -Infinity;
  const n = planeFrame(old).n;
  for (let i = 0; i < pts.length; i++) {
    const turned = [...pts.slice(i), ...pts.slice(0, i)];
    const s = dot(planeFrame(turned).n, n) + (lowestFirst(turned) ? 1 : 0);
    if (s > score + 1e-9) { score = s; best = turned; }
  }
  return best;
}

const MOUNTS = new WeakMap();
export function outlineRedraw(modelUi) {
  let m = MOUNTS.get(modelUi);
  if (!m) MOUNTS.set(modelUi, (m = mount(modelUi)));
  return m;
}
function mount(modelUi) {
  let spec = null, A = null;
  const active = (tool) => (spec && spec.tool === tool ? spec : null);
  /** Start: the level the element is drawn on, the tool, then the mode (setting a tool clears the tool's state and this). */
  function start(api, next) {
    try { pinGuardGuid(new ModelWriter(api.ed().W, api.ed().api, api.ed().mid), next.guid); } catch (e) { api.host.status(api.t(e.key || e.message), true); return false; }
    if (next.levelId !== undefined && (next.levelId !== api.S.level || api.S.kind === 'rcp')) api.goLevel(next.levelId);
    api.setTool(next.tool);
    spec = next;
    hint(api);
    api.drawOverlay();
    return true;
  }
  function hint(api) { const h = api.root.querySelector('[data-model-hint]'); if (h && spec) h.textContent = word(spec.hint); }
  const problem = (tool, pts) => { const s = active(tool), k = s?.rule(pts); return k ? word(k) : null; };
  const order = (tool, pts, way) => { const s = active(tool); return s?.order ? s.order(pts, way) : pts; };
  const hintText = (tool) => (active(tool) ? word(spec.hint) : null);
  function leave(api) {
    const back = spec?.back;
    spec = null;
    api.setTool('select');
    if (back !== undefined && back !== api.S.level) api.goLevel(back);
  }
  /** Write the new points (already past the rules) over the old outline: one undo step, the element picked again. */
  function finish(api, pts) {
    const s = spec, then = s.after?.(pts), run = s.op(pts), label = s.label();
    leave(api);
    let made = false;
    api.commit((ed) => { const r = run(ed); made = true; return r; }, { label, verb: api.t('model.verb.changed'), select: [s.key] });
    if (made) then?.();
  }
  A = modelUi.extend({
    toolChanged() { spec = null; },
    overlay(o) {
      if (!spec || A.S.tool !== spec.tool) return;
      const P = spec.points;
      o.guideSegs = [...(o.guideSegs || []), ...P.map((p, i) => ({ s: [p[0], p[1], P[(i + 1) % P.length][0], P[(i + 1) % P.length][1]], color: 'rgba(128,132,140,.75)', w: 2.5 }))];
    },
    /** The old corners, edge middles and edges catch the pointer like a wall's line. */
    snapCtx(ctx) {
      if (!spec) return;
      const P = spec.points;
      ctx.walls = [...(ctx.walls || []), ...P.map((p, i) => ({ a: p, b: P[(i + 1) % P.length], t: 0 }))];
    },
    /** A floor in a room and a roof from walls hold no outline of their own. */
    derivedProps(d, kit) {
      if (d.kind !== 'floor') return;   // a roof from walls: roof-outline-ui.js (MW.1654)
      kit.rows.push(kit.el('dt', {}, ''), kit.el('dd', { className: 'bc-sub', 'data-mp-olfollows': '' }, word('model.redraw.follows.' + d.kind)));
    },
  });
  return { start, active, problem, order, hintText, finish, cancel: leave };
}
