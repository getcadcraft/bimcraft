/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-site-totals.js (MW.577): the model's own demand figures, for the capacity check of the site's utility connections.
 * No DOM. totals(w, t) → { water|power|gas: { value, unit, figure } } with a kind left out when the model has no figure for it
 * (no run calculated, nothing typed): the check then says "no total in the model". Nothing is converted from one kind of figure to
 * another: water is the PEAK FLOW of the cold-water system (the largest flow in its pipes, from the fixtures' units); power is the
 * CONNECTED LOAD of the electrical devices; gas is the sum of the appliances' typed INPUT. Sewer and storm have no calculation.
 */
import { calcPipes, roomsOf, gasInventory } from './mep-calc.js';
import { loadsByRoom } from './elec-loads.js';

export function modelTotals(w, t = (k) => k) {
  const out = {};
  try {
    const r = calcPipes(w, { system: 'cw' });
    const q = r.ok ? Math.max(0, ...r.res.segs.map((s) => Number(s.flow) || 0)) * 1000 : 0;
    if (q > 0) out.water = { value: q, unit: 'L/s', figure: t('site.sl.fig.water') };
  } catch (e) { /* no total */ }
  try {
    const kw = loadsByRoom(w, roomsOf(w)).total.watts / 1000;
    if (kw > 0) out.power = { value: kw, unit: 'kW', figure: t('site.sl.fig.power') };
  } catch (e) { /* no total */ }
  try {
    const kw = gasInventory(w).appliances.reduce((s, a) => s + (a.kw || 0), 0);
    if (kw > 0) out.gas = { value: kw, unit: 'kW', figure: t('site.sl.fig.gas') };
  } catch (e) { /* no total */ }
  return out;
}
