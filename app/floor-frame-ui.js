/* SPDX-License-Identifier: Apache-2.0 */
/**
 * floor-frame-ui.js — "Construction" in a floor's Properties (0.12 DOME.30, lane draw), through model-ui.js `extend()`:
 * Concrete slab | Framed: joists. Framed shows the joist depth, spacing (starting figure 16 in / 400 mm, ours, "not from a standard"),
 * direction, sheathing, joist width, "Joists in 3D", and the count and length of joists. The same rows serve a floor that follows its
 * room (derivedProps) and a drawn floor (drawnFloorFrame, asked by model-floors-ui.js). The engine is floor-frame.js.
 */
import { FRAME_DEFAULTS, cleanFrame, layout, shortSideDirection } from './floor-frame.js';
import { loopAt } from './model-rooms.js';
import { isMetric } from './display-units.js';
import { fmtLen } from './model-units.js';
import { el } from './ui-util.js';

export function mountFloorFrame(modelUi) {
  let A = null;
  const t = (k, v) => A.t(k, v);
  const defaults = () => FRAME_DEFAULTS(isMetric(A.units()));

  /** Rows for one floor. x = { thickness, frame, kind }, shape = { poly, holes }, run(change) = the change op (thickness, frame, kind). */
  function rows(x, shape, run, kit) {
    const d = defaults(), fr = cleanFrame(x.frame);
    kit.field(t('floorframe.cons'), kit.select([['slab', t('floorframe.cons.slab')], ['framed', t('floorframe.cons.framed')]], fr ? 'framed' : 'slab', 'data-mp-flcons', (v) => {
      if (v === 'framed') run({ frame: { construction: 'framed', spacing: d.spacing, direction: shape.poly ? shortSideDirection(shape.poly) : 0, sheathing: d.sheathing, width: d.width, joists3d: false }, thickness: d.depth + d.sheathing, kind: 'wood' });
      else run({ frame: null });
    }));
    if (!fr) return;
    const sh = Math.min(fr.sheathing, x.thickness * 0.9), depth = x.thickness - sh;
    const next = (ch) => ({ ...fr, ...ch });
    kit.field(t('floorframe.depth'), kit.lenInput(depth, 'data-mp-ffdepth', (mm) => run({ thickness: mm + sh }), { min: 20 }));
    kit.field(t('floorframe.spacing'), kit.lenInput(fr.spacing, 'data-mp-ffspace', (mm) => { if (mm < 100) { A.host.status(t('floorframe.err.spacing'), true); return; } run({ frame: next({ spacing: mm }) }); }, { min: 100 }),
      el('span', { className: 'bc-sub' }, ' ' + t('floorframe.ours')));
    const dir = el('input', { type: 'text', className: 'bc-input bc-num', value: String(Math.round(fr.direction * 100) / 100), 'data-mp-ffdir': '', size: 6 });
    dir.addEventListener('change', () => { const v = Number(String(dir.value).replace(',', '.')); if (!Number.isFinite(v)) { A.host.status(t('floorframe.err.dir'), true); dir.value = dir.defaultValue; return; } run({ frame: next({ direction: v }) }); });
    dir.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); dir.blur(); } });
    kit.field(t('floorframe.dir'), dir);
    kit.field(t('floorframe.sheath'), kit.lenInput(sh, 'data-mp-ffsheath', (mm) => run({ frame: next({ sheathing: mm }), thickness: depth + mm }), { min: 3 }));
    kit.field(t('floorframe.width'), kit.lenInput(fr.width, 'data-mp-ffwidth', (mm) => run({ frame: next({ width: mm }) }), { min: 10 }));
    const c3 = el('input', { type: 'checkbox', checked: fr.joists3d, 'data-mp-ff3d': '' });
    c3.addEventListener('change', () => run({ frame: next({ joists3d: c3.checked }) }));
    kit.field(t('floorframe.3d'), el('label', {}, c3, ' ' + t('floorframe.3d.on')));
    if (shape.poly) {
      const L = layout(shape.poly, shape.holes || [], fr);
      kit.rows.push(el('dt', {}, t('floorframe.count')), el('dd', { 'data-mp-ffcount': '' }, t('floorframe.count.is', { n: L.count, len: fmtLen(L.length, A.units()) }) + (L.capped ? ' ' + t('floorframe.capped') : '')));
    }
  }

  A = modelUi.extend({
    /** A floor that follows its room or the building (model-slabs.js): its Properties call this with { rows, field, select, button, el, run }. */
    derivedProps(d, kit) {
      if (d.kind !== 'floor' || d.typeKey) return;
      let shape = {};
      try { const lp = A.loopsOf(d.storey), loop = loopAt(d.mode === 'building' ? lp.outlines : lp.rooms, d.seed); if (loop) shape = { poly: loop.poly, holes: loop.holes || [] }; } catch (e) { shape = {}; }
      rows(d, shape, (ch) => kit.run(ch), kit);
    },
    /** A drawn floor (model-floors-ui.js asks): f = the floor, kit = Properties' helpers, run = its change. */
    drawnFloorFrame(f, kit, run) {
      if (f.fa || f.typeKey) return;
      rows(f, { poly: f.points, holes: f.openings.map((o) => o.points) }, run, kit);
    },
  });
  return A;
}
