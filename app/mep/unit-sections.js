/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/unit-sections.js — the sections of an air handling unit (MW.1615): the typed values a unit may carry, their limits and what a unit with
 * nothing typed is taken to be. DOM-free, no IFC. The values are kept with the unit's other values (CadCraft_MepEquipment.Values), so they are
 * saved with the file and read back as typed; only what a person typed is written.
 *
 *   SECTION_FIELDS            [{ key, choices? , lo?, hi?, d, when? }]  in the order Properties shows them
 *   sectionValues(values)     → the typed section values, checked (throws on a value out of range)
 *   sectionsOf(values)        → { supply: { pa, eff }, returnPath: 'ducted' | 'ceiling', returnFan: null | { pa, eff }, heating, cooling, outdoor, highC, recovery: null | { kind, eff }, assumed }
 *                               heating 'none' | 'water' | 'electric' | 'gas'; cooling 'none' | 'water' | 'dx';
 *                               outdoor 'none' | 'min' | 'freetemp' | 'freeheat'; assumed: nothing about the sections was typed
 */
export const SECTION_FIELDS = Object.freeze([
  { key: 'supplyPa', lo: 0, hi: 5000, d: 500 },
  { key: 'supplyEff', lo: 0.05, hi: 0.95, d: 0.6 },
  { key: 'returnPath', choices: ['ducted', 'ceiling'], d: 'ducted' },   // MW.1616
  { key: 'returnFan', choices: ['none', 'fan'], d: 'none' },
  { key: 'returnPa', lo: 0, hi: 5000, d: 250, when: (v) => v.returnFan === 'fan' },
  { key: 'returnEff', lo: 0.05, hi: 0.95, d: 0.6, when: (v) => v.returnFan === 'fan' },
  { key: 'heatCoil', choices: ['none', 'water', 'electric', 'gas'], d: 'water' },
  { key: 'coolCoil', choices: ['none', 'water', 'dx'], d: 'water' },
  { key: 'oaMode', choices: ['none', 'min', 'freetemp', 'freeheat'], d: 'min' },
  { key: 'oaHighC', lo: -30, hi: 60, d: 24, when: (v) => v.oaMode === 'freetemp' || v.oaMode === 'freeheat' },
  { key: 'recovery', choices: ['none', 'plate', 'wheel'], d: 'none', when: (v) => v.oaMode !== 'none' },
  { key: 'recoveryEff', lo: 0.05, hi: 0.95, d: 0.7, when: (v) => v.oaMode !== 'none' && (v.recovery === 'plate' || v.recovery === 'wheel') },
]);

const typed = (x) => x !== undefined && x !== null && x !== '';

export function sectionValues(values = {}) {
  const out = {};
  for (const f of SECTION_FIELDS) {
    const v = values[f.key];
    if (!typed(v)) continue;
    if (f.choices) { if (!f.choices.includes(String(v))) throw Object.assign(new Error('mep.eq.err.value'), { key: 'mep.eq.err.value', fill: { what: f.key } }); out[f.key] = String(v); }
    else {
      const n = Number(v);
      if (!(n >= f.lo && n <= f.hi)) throw Object.assign(new Error('mep.eq.err.value'), { key: 'mep.eq.err.value', fill: { what: f.key } });
      out[f.key] = Math.round(n * 1e6) / 1e6;
    }
  }
  return out;
}

export function sectionsOf(values = {}) {
  const v = Object.fromEntries(SECTION_FIELDS.map((f) => [f.key, typed(values[f.key]) ? values[f.key] : f.d]));
  const outdoor = v.oaMode;
  return {
    supply: { pa: Number(v.supplyPa), eff: Number(v.supplyEff) },
    returnFan: v.returnFan === 'fan' ? { pa: Number(v.returnPa), eff: Number(v.returnEff) } : null,
    returnPath: v.returnPath,
    heating: v.heatCoil, cooling: v.coolCoil, outdoor, highC: Number(v.oaHighC),
    recovery: outdoor !== 'none' && v.recovery !== 'none' ? { kind: v.recovery, eff: Number(v.recoveryEff) } : null,
    assumed: !SECTION_FIELDS.some((f) => typed(values[f.key])),
  };
}
