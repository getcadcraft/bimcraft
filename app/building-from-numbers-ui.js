/* SPDX-License-Identifier: Apache-2.0 */
/**
 * building-from-numbers-ui.js: the "A whole building from numbers" part of the New building window (MW.966). The window's own
 * Levels and Level height boxes say the floors; this adds the footprint and the roof. building-from-numbers.js builds it.
 *   numbersBlock({ units }) → { row, show(on), units(u), read({ floors, floorHeight, wallType }) → null | { bad } | { spec } }
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { fmtLen, parseLen } from './model-units.js';
import { SHAPES, ROOF_KINDS, DEFAULTS, specProblem } from './building-from-numbers.js';

export function numbersBlock({ units }) {
  let unit = units;
  const touched = new Set();
  const sizes = { width: DEFAULTS.width, depth: DEFAULTS.depth, wingWidth: 0, wingDepth: 0, overhang: DEFAULTS.overhang };
  const inputs = {};
  const field = (key, label, input, hint) => el('label', { className: 'bc-new-field', 'data-gen-field': key }, el('span', {}, label), input, hint ? el('span', { className: 'bc-sub' }, hint) : null);
  const length = (key, hint) => {
    const i = el('input', { type: 'text', className: 'field-cc', value: sizes[key] ? fmtLen(sizes[key], unit) : '', 'data-gen': key });   // i18n-ignore: a length
    i.addEventListener('input', () => touched.add(key));
    inputs[key] = i;
    return field(key, t('gen.' + key.replace('W', '_w').replace('D', '_d')), i, hint);
  };
  const on = el('input', { type: 'checkbox', 'data-gen-on': '' });
  const shape = el('select', { className: 'select-cc', 'data-gen': 'shape' }, ...SHAPES.map((s) => el('option', { value: s }, t('gen.shape.' + s))));
  const roof = el('select', { className: 'select-cc', 'data-gen': 'roof' }, ...ROOF_KINDS.map((r) => el('option', { value: r }, t('gen.roof.' + r))));
  roof.value = DEFAULTS.roof;
  const pitch = el('input', { type: 'number', className: 'field-cc', 'data-gen': 'pitch', value: String(DEFAULTS.pitch), min: '1', max: '75', step: 'any' });
  const wings = el('div', {}, length('wingWidth', t('gen.wing.hint')), length('wingDepth'));
  const pitchRow = field('pitch', t('gen.pitch'), pitch);
  const body = el('div', { 'data-gen-body': '' }, field('shape', t('gen.shape'), shape), length('width'), length('depth'), wings, field('roof', t('gen.roof'), roof), pitchRow, length('overhang'), el('p', { className: 'bc-sub' }, t('gen.note')));
  const row = el('fieldset', { className: 'bc-new-methods', 'data-gen-block': '' }, el('legend', {}, t('gen.title')), el('label', { className: 'bc-new-method' }, on, ' ', t('gen.on')), body);
  const vis = (node, yes) => { node.hidden = !yes; node.style.display = yes ? '' : 'none'; };
  const apply = () => { vis(body, on.checked); vis(wings, shape.value !== 'rect'); vis(pitchRow, roof.value !== 'flat'); };
  for (const c of [on, shape, roof]) c.addEventListener('change', apply);
  apply();
  let shown = true;
  return {
    row,
    show(yes) { shown = yes; vis(row, yes); },
    units(u) { unit = u; for (const [k, i] of Object.entries(inputs)) if (!touched.has(k) && sizes[k]) i.value = fmtLen(sizes[k], u); },
    read({ floors, floorHeight, wallType }) {
      if (!shown || !on.checked) return null;
      const len = (k) => (touched.has(k) ? (inputs[k].value.trim() ? parseLen(inputs[k].value, unit) : 0) : sizes[k]);   // an untouched box is its exact number
      const spec = { shape: shape.value, width: len('width'), depth: len('depth'), floors, floorHeight, roof: roof.value, pitch: Number(pitch.value), overhang: len('overhang'), wallType };
      if (spec.shape !== 'rect') { const a = len('wingWidth'), b = len('wingDepth'); if (a) spec.wingWidth = a; if (b) spec.wingDepth = b; }
      let bad = specProblem(spec);
      if (!bad && spec.roof === 'barrel' && spec.shape !== 'rect') bad = 'res.err.barrelrect';
      return bad ? { bad } : { spec };
    },
  };
}
