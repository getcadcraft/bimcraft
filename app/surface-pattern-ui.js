/* SPDX-License-Identifier: Apache-2.0 */
/**
 * surface-pattern-ui.js — MW.706: the "Surface pattern" block of Properties for a picked wall, floor or roof whose outer material has a
 * surface pattern (project materials: Surface pattern). For each face side: the start point (X, Y) and the angle of the pattern on that
 * face, typed, and Reset. The start point and an edge can also be picked in an elevation or a section (elev-surface-ui.js). mui-props.js
 * decorate() draws the block under the pick's name, like relevel-ui.js.
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { fmtLen, parseLen } from './model-units.js';
import { commonUnits, unitFmt } from './object-units.js';   // 0.13 MU.3: units per object
import { ModelWriter } from './model-write.js';
import { SIDES } from './surface-pattern.js';
import { surfaceSpecsById, changeSurfaceOp } from './surface-readers.js';

/** One face side's three fields and Reset: `at` = { origin, angle } now, `run(change)` writes. Shared with the elevation row. */
export function placeFields({ at, units, fmt = (mm) => fmtLen(mm, units), run, say, attr = 'data-surf' }) {
  const field = (label, a, shown, read, change) => {
    const i = el('input', { type: 'text', className: 'bc-input bc-num', value: shown, [a]: '', size: 9, 'aria-label': label });
    i.defaultValue = shown;
    i.addEventListener('change', () => { const v = read(i.value); if (!Number.isFinite(v)) { say(t('model.err.typed'), true); i.value = i.defaultValue; return; } run(change(v)); });
    return el('label', { className: 'bc-sub' }, label + ' ', i);
  };
  const ang = (s) => (s.trim() ? Number(s.replace(',', '.').replace('°', '')) : NaN);
  return [
    field(t('model.dr.startx'), attr + '-x', fmt(at.origin[0]), (s) => parseLen(s, units), (v) => ({ origin: [v, null] })),
    field(t('model.dr.starty'), attr + '-y', fmt(at.origin[1]), (s) => parseLen(s, units), (v) => ({ origin: [null, v] })),
    field(t('model.dr.angle'), attr + '-angle', String(Math.round(at.angle * 1e4) / 1e4), ang, (v) => ({ angle: v })),
    el('button', { type: 'button', className: 'btn-line btn-sm-cc', [attr + '-reset']: '', onClick: () => run({ reset: true }) }, t('model.dr.align.reset')),
  ];
}

export function surfaceBlock(ctx) {
  const { S, ed, kb, commit, selectedKeys, host } = ctx;
  const keys = selectedKeys();
  if (!keys.length) return null;
  const e = ed();
  if (!e?.api) return null;
  let specs;
  try { specs = surfaceSpecsById(new ModelWriter(e.W, e.api, e.mid)); } catch (err) { return null; }
  if (!specs.size) return null;
  const picked = [...new Set(keys.map((k) => specs.get(k - kb())).filter(Boolean))];
  if (!picked.length) return null;
  const first = picked[0], guids = picked.map((p) => p.guid);
  const sides = SIDES.filter((s) => picked.every((p) => p.sides[s]));
  if (!sides.length) return null;
  const run = (side) => (change) => commit(changeSurfaceOp(guids, side, change), { label: t('surf.label'), verb: t('model.verb.changed'), select: keys, onError: (err, why) => host.status(why, true) });
  const own = commonUnits(guids.map((g) => S.data?.ownUnits?.byGuid.get(g) || ''));   // 0.13 MU.3: the faces' elements' own units
  const rows = sides.map((side) => el('div', { 'data-surf-side': side, style: 'display:flex;flex-wrap:wrap;gap:.35rem;align-items:center;margin:.25rem 0' },   // i18n-ignore: CSS
    el('span', { className: 'bc-sub' }, t('surf.side.' + side) + ' ' + String(first.sides[side].pattern).replace(/^pat:/, '')),
    ...placeFields({ at: first.place[side] || { origin: [0, 0], angle: 0 }, units: own || S.units, fmt: unitFmt(own, S.units), run: run(side), say: (m, bad) => host.status(m, bad) })));
  return el('div', { 'data-model-surface': '', style: 'margin:.5rem 0' }, el('strong', {}, t('surf.title')), ...rows,   // i18n-ignore: CSS
    el('p', { className: 'bc-sub' }, t('surf.hint')));
}
