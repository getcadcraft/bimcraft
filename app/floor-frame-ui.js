/* SPDX-License-Identifier: Apache-2.0 */
/**
 * floor-frame-ui.js — "Construction" in a floor's Properties (0.12 DOME.30, lane draw), through model-ui.js `extend()`:
 * Concrete slab | Framed: joists. Framed shows the joist depth, spacing (starting figure 16 in / 400 mm, ours, "not from a standard"),
 * direction, sheathing, joist width, "Joists in 3D", and the count and length of joists. 0.13 MW.108: a third choice, Beam and block (beam-block.js): the
 * beam, block and topping figures, a catalogue file (CSV; the rows are kept in this browser's localStorage only, not in the project), and the counted read-outs. The same rows serve a floor that follows its
 * room (derivedProps) and a drawn floor (drawnFloorFrame, asked by model-floors-ui.js). The engine is floor-frame.js.
 */
import { FRAME_DEFAULTS, cleanFrame, layout, shortSideDirection } from './floor-frame.js';
import { BB_DEFAULTS, bbLayout, bbThickness, parseCatalogue } from './beam-block.js';   // 0.13 MW.108
import { loopAt } from './model-rooms.js';
import { isMetric } from './display-units.js';
import { fmtLen } from './model-units.js';
import { el } from './ui-util.js';

export function mountFloorFrame(modelUi) {
  let A = null;
  const t = (k, v) => A.t(k, v);
  const defaults = () => FRAME_DEFAULTS(isMetric(A.units()));

  // ---- 0.13 MW.108: the catalogue rows are kept in this browser only (localStorage), not in the project file: said in the help
  const CAT_KEY = 'cc-bimcraft-bbcatalogue';
  let catMsg = '';   // what the last file said (kept so the panel shows it after it redraws)
  const catRows = () => { try { const v = JSON.parse(localStorage.getItem(CAT_KEY) || '[]'); return Array.isArray(v) ? v.slice(0, 500) : []; } catch (e) { return []; } };
  const bbRows = (x, shape, run, kit, fr) => {
    const d = BB_DEFAULTS(isMetric(A.units())), next = (ch) => ({ ...fr, ...ch }), top = Math.min(fr.topping, x.thickness * 0.9);
    const set = (ch) => { const n = next(ch); run({ frame: n, thickness: bbThickness(n) }); };
    const len = (key, label, min, extra) => kit.field(t(label), kit.lenInput(fr[key], 'data-mp-bb-' + key, (mm) => set({ [key]: mm, catalogue: '' }), { min }), extra);
    kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-sub', 'data-mp-bbnote': '' }, t('beamblock.note')));
    const dir = el('input', { type: 'text', className: 'bc-input bc-num', value: String(Math.round(fr.direction * 100) / 100), 'data-mp-bbdir': '', size: 6 });
    dir.addEventListener('change', () => { const v = Number(String(dir.value).replace(',', '.')); if (!Number.isFinite(v)) { A.host.status(t('floorframe.err.dir'), true); dir.value = dir.defaultValue; return; } set({ direction: v }); });
    dir.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); dir.blur(); } });
    kit.field(t('beamblock.dir'), dir);
    kit.field(t('beamblock.start'), kit.lenInput(fr.start, 'data-mp-bbstart', (mm) => set({ start: mm }), { min: 0, allowZero: true }));
    // the catalogue: a file of rows, and the one picked fills the settings
    const rows = catRows();
    if (rows.length) kit.field(t('beamblock.cat.pick'), kit.select([['', t('beamblock.cat.none')], ...rows.map((r, i) => [String(i), r.name + (r.maxSpan ? ' (' + fmtLen(r.maxSpan, A.units()) + ')' : '')])], String(rows.findIndex((r) => r.name === fr.catalogue)).replace('-1', ''), 'data-mp-bbcat', (v) => {
      const r = rows[Number(v)];
      if (v === '' || !r) { set({ catalogue: '', maxSpan: 0 }); return; }
      set({ beamWidth: r.beamWidth, beamDepth: r.beamDepth, blockLength: r.blockLength, blockWidth: r.blockWidth, blockDepth: r.blockDepth, maxSpan: r.maxSpan || 0, catalogue: r.name });
    }));
    const file = el('input', { type: 'file', accept: '.csv,text/csv,text/plain', 'data-mp-bbfile': '', className: 'bc-input' });
    file.addEventListener('change', async () => {
      const f = file.files && file.files[0];
      if (!f) return;
      const r = parseCatalogue(await f.text());
      if (r.rows.length) { try { localStorage.setItem(CAT_KEY, JSON.stringify(r.rows)); } catch (e) { /* no storage: the rows stay for this reading only */ } }
      const bad = r.errors.map((e) => (e.why === 'row' ? t('beamblock.cat.err.row', { n: e.line }) : e.why === 'header' ? t('beamblock.cat.err.header', { names: (e.names || []).join(', ') }) : e.why === 'many' ? t('beamblock.cat.err.many', { n: e.line }) : t('beamblock.cat.err.empty')));
      catMsg = t('beamblock.cat.loaded', { n: r.rows.length }) + (bad.length ? ' ' + bad.join(' ') : '');
      A.host.status(catMsg, !r.rows.length);
      run({ frame: next({}) });
    });
    kit.field(t('beamblock.cat.load'), file, el('span', { className: 'bc-sub' }, ' ' + t('beamblock.cat.keep')));
    if (catMsg) kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-sub', 'data-mp-bbcatmsg': '' }, catMsg));
    len('beamWidth', 'beamblock.beamw', 10); len('beamDepth', 'beamblock.beamd', 20); len('bearing', 'beamblock.bearing', 0);
    len('blockLength', 'beamblock.blockl', 50); len('blockWidth', 'beamblock.blockw', 50); len('blockDepth', 'beamblock.blockd', 20);
    kit.field(t('beamblock.topping'), kit.lenInput(top, 'data-mp-bbtop', (mm) => set({ topping: mm }), { min: 5 }), el('span', { className: 'bc-sub' }, ' ' + t('floorframe.ours')));
    len('minGap', 'beamblock.mingap', 1); len('lengthStep', 'beamblock.step', 10);
    const c3 = el('input', { type: 'checkbox', checked: fr.beams3d, 'data-mp-bb3d': '' });
    c3.addEventListener('change', () => set({ beams3d: c3.checked }));
    kit.field(t('beamblock.3d'), el('label', {}, c3, ' ' + t('beamblock.3d.on')));
    if (!shape.poly) return;
    const L = bbLayout(shape.poly, shape.holes || [], fr), U = A.units(), put = (k, v, attr) => kit.rows.push(el('dt', {}, t(k)), el('dd', attr ? { [attr]: '' } : {}, v));
    if (L.error) { put('beamblock.count', t('beamblock.err.outline'), 'data-mp-bbcount'); return; }
    put('beamblock.count', t('beamblock.count.is', { n: L.beamCount, len: fmtLen(L.beamLength, U) }) + (L.capped ? ' ' + t('beamblock.capped') : ''), 'data-mp-bbcount');
    put('beamblock.lengths', L.beamLengths.map((b) => b.count + ' × ' + fmtLen(b.orderLength, U)).join(', '), 'data-mp-bblengths');
    put('beamblock.blocks', t('beamblock.blocks.is', { w: L.blocksWhole, c: L.blocksCut }), 'data-mp-bbblocks');
    put('beamblock.topvol', t('beamblock.topvol.is', { v: (Math.round(L.toppingVolume / 1e6) / 1000).toFixed(3) }), 'data-mp-bbtopvol');
    put('beamblock.weight', t('beamblock.weight.is', { w: String(Math.round(L.weightPerM2)) }), 'data-mp-bbweight');
    if (fr.maxSpan) put('beamblock.span', L.overSpan ? t('beamblock.span.over', { n: L.overSpan, len: fmtLen(fr.maxSpan, U) }) : t('beamblock.span.ok', { len: fmtLen(fr.maxSpan, U) }), 'data-mp-bbspan');
  };

  /** Rows for one floor. x = { thickness, frame, kind }, shape = { poly, holes }, run(change) = the change op (thickness, frame, kind). */
  function rows(x, shape, run, kit) {
    const d = defaults(), fr = cleanFrame(x.frame);
    kit.field(t('floorframe.cons'), kit.select([['slab', t('floorframe.cons.slab')], ['framed', t('floorframe.cons.framed')], ['beamblock', t('floorframe.cons.beamblock')]], fr ? (fr.construction === 'beamblock' ? 'beamblock' : 'framed') : 'slab', 'data-mp-flcons', (v) => {
      if (v === 'framed') run({ frame: { construction: 'framed', spacing: d.spacing, direction: shape.poly ? shortSideDirection(shape.poly) : 0, sheathing: d.sheathing, width: d.width, joists3d: false }, thickness: d.depth + d.sheathing, kind: 'wood' });
      else if (v === 'beamblock') { const b = BB_DEFAULTS(isMetric(A.units())); run({ frame: { construction: 'beamblock', ...b, direction: shape.poly ? shortSideDirection(shape.poly) : 0 }, thickness: bbThickness(b), kind: 'concrete' }); }
      else run({ frame: null });
    }));
    if (!fr) return;
    if (fr.construction === 'beamblock') { bbRows(x, shape, run, kit, fr); return; }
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
