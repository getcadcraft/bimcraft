/* SPDX-License-Identifier: Apache-2.0 */
/**
 * roof-outline-ui.js — MW.1654: a picked roof made from walls has grips on its outline (outline-grips.js), "Draw the outline again"
 * (the Roof plane tool's sketch in redraw mode) and, once the outline is its own, "Follow the walls again". Words: English here, a
 * language file that has the key wins.
 */
import { t, has, fill } from './i18n.js';
import { ModelWriter } from './model-write.js';
import { outlineGrips } from './outline-grips.js';
import { outlineRedraw } from './outline-redraw.js';
import { removeCorner } from './model-floor-edit.js';
import { isOwn, roofOutline } from './roof-outline.js';
import { changeRoofOutline, followWalls, followLoss, offRoof, roofOutlineProblem } from './roof-outline-ops.js';

export const ROOF_OUTLINE_WORDS = {
  'model.rfo.follows': 'The outline follows the walls. Drag a corner or an edge on the plan, or draw it again, and the roof gets its own outline.',
  'model.rfo.own': 'This roof has its own outline. Moving the walls leaves it where it is.',
  'model.rfo.follow': 'Follow the walls again',
  'model.rfo.followed': 'The roof follows the walls again.',
  'model.rfo.lost': 'The roof follows the walls again. Edges that lost their own settings: {n}.',
  'model.rfo.off': 'No longer on a face of this roof (not deleted): {list}. Move them in their Properties, or undo.',
  'model.rfo.off.dormer': 'dormer {n}',
  'model.rfo.off.window': 'roof window {n}',
};
const word = (key, vars = {}) => (has(key) ? t(key, vars) : fill(ROOF_OUTLINE_WORDS[key] ?? key, vars));

export function mountRoofOutline(modelUi) {
  let A = null;
  const rd = outlineRedraw(modelUi);
  const data = () => A.S.data;
  const roofBy = (guid) => (data()?.derived?.roofs || []).find((r) => r.guid === guid);
  const wallsLevel = (r) => (data()?.levels || []).find((l) => l.guid === r.walls);
  const wallsOn = (lv) => (data()?.walls || []).filter((w) => w.storey === lv.id);
  const loops = (lv) => (lv.id === A.S.level && A.S.loops ? A.S.loops : A.loopsOf(lv.id));
  const outlineOf = (r) => { const lv = wallsLevel(r); if (!lv) return null; const o = roofOutline(r, { outlines: loops(lv)?.outlines || [] }); return o ? { lv, points: o.poly } : null; };

  /** After a change: name the dormers and roof windows left off the roof. */
  const warn = (guid) => () => {
    const ed = A.ed();
    const off = offRoof(new ModelWriter(ed.W, ed.api, ed.mid), guid);
    const list = [...off.dormers.map((n) => word('model.rfo.off.dormer', { n })), ...off.windows.map((n) => word('model.rfo.off.window', { n }))];
    if (list.length) A.host.status(word('model.rfo.off', { list: list.join(', ') }), true);
  };

  outlineGrips(modelUi).add({
    find(api, key) {
      const k = api.kb();
      const r = (api.S.data?.derived?.roofs || []).find((x) => x.storey === api.S.level && (k + x.id === key || x.parts.some((p) => k + p === key)));
      const o = r && outlineOf(r);
      return o ? { id: r.id, guid: r.guid, points: o.points, roof: r, walls: wallsOn(o.lv) } : null;
    },
    problem: (next, el) => roofOutlineProblem(el.roof, el.walls, el.points, next, 'corners'),
    remove: removeCorner,
    few: 'model.err.ol.corners',
    op: (el, pts) => changeRoofOutline(el.guid, pts, 'corners'),
    label: (tr) => tr('model.roof'),
    after: (api, el) => warn(el.guid),
  });

  function redraw(r) {
    const o = outlineOf(r);
    if (!o) return;
    const walls = wallsOn(o.lv);
    rd.start(A, {
      tool: 'roofplane', guid: r.guid, key: A.kb() + r.id, points: o.points, levelId: o.lv.id, back: A.S.level, hint: 'model.redraw.hint.ownroof',
      rule: (pts) => roofOutlineProblem(r, walls, o.points, pts, 'redraw'),
      op: (pts) => changeRoofOutline(r.guid, pts, 'redraw'), label: () => t('model.roof'),
      after: () => warn(r.guid),
    });
  }
  function follow(r) {
    const lv = wallsLevel(r);
    if (!lv) return;
    const lost = followLoss(r, { outlines: loops(lv).outlines, walls: wallsOn(lv) });
    let made = false;
    const run = followWalls(r.guid);
    A.commit((ed) => { const x = run(ed); made = true; return x; }, { label: t('model.roof'), verb: t('model.verb.changed'), select: [A.kb() + r.id] });
    if (!made) return;
    A.host.status(lost ? word('model.rfo.lost', { n: lost }) : word('model.rfo.followed'), !!lost);
    warn(r.guid)();
  }

  A = modelUi.extend({
    derivedProps(d, kit) {
      if (d.kind !== 'roof') return;
      const r = roofBy(d.guid);
      if (!r || !wallsLevel(r)) return;
      kit.rows.push(kit.el('dt', {}, ''), kit.el('dd', { className: 'bc-sub', 'data-mp-rfoline': '' }, word(isOwn(r) ? 'model.rfo.own' : 'model.rfo.follows')));
      kit.field('', kit.button(t('model.ce.redraw'), 'data-mp-olredraw', () => redraw(r)));
      if (isOwn(r)) kit.field('', kit.button(word('model.rfo.follow'), 'data-mp-rfofollow', () => follow(r)));
    },
  });
}
