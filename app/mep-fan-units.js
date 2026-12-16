/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep-fan-units.js — the units the fan point, balancing and duct heat folds add to the Calculations pane (FX.1215). No DOM. The airflow, air
 * pressure and size units are mep-calc-units.js (reused through `U`); the ones it has no word for are here, SI inside:
 *
 *   kind          SI (inside)         inch project
 *   temp          °C                  °F        (typed and shown; a difference is `delta`)
 *   delta         K                   °F        (a temperature difference: ×1.8, no offset)
 *   power         W (shown kW)        hp        (1 hp = 745.69987 W, the mechanical horsepower)
 *   heat          W (shown kW)        Btu/h     (1 W = 3.412142 Btu/h)
 *   sfp           W per (L/s)         W per cfm (1 L/s = 2.118880 cfm)
 *   conduct       W/(m·K)             Btu·in/(h·ft²·°F)    (1 W/(m·K) = 6.933472 of these)
 *   film          W/(m²·K)            Btu/(h·ft²·°F)       (1 W/(m²·K) = 0.1761102 of these)
 * The factors are the defined ones (1 Btu = 1055.056 J, 1 in = 25.4 mm, 1 ft = 0.3048 m, 1 °F step = 5/9 K).
 */
const HP = 745.69987158227, BTUH = 0.29307107017, CFM_PER_LPS = 1 / (0.3048 ** 3 * 1000 / 60);
const CONDUCT = 0.1442279, FILM = 5.678263;                        // SI per one inch-project unit: W/(m·K) per Btu·in/(h·ft²·°F), W/(m²·K) per Btu/(h·ft²·°F)

/** per kind: [metric mark, inch mark, metric decimals, inch decimals] */
const MARKS = { temp: ['°C', '°F', 1, 1], delta: ['K', '°F', 1, 1], power: ['kW', 'hp', 3, 3], heat: ['kW', 'Btu/h', 3, 0], sfp: ['W/(L/s)', 'W/cfm', 2, 3],
  conduct: ['W/(m·K)', 'Btu·in/(h·ft²·°F)', 3, 3], film: ['W/(m²·K)', 'Btu/(h·ft²·°F)', 1, 2] };   // i18n-ignore: unit symbols

/** SI → the shown number (not rounded). */
export function value(kind, si, imp) {
  if (!imp) return kind === 'power' || kind === 'heat' ? si / 1000 : si;
  switch (kind) {
    case 'temp': return si * 9 / 5 + 32;
    case 'delta': return si * 9 / 5;
    case 'power': return si / HP;
    case 'heat': return si / BTUH;
    case 'sfp': return si / CFM_PER_LPS;
    case 'conduct': return si / CONDUCT;
    case 'film': return si / FILM;
    default: throw new Error('mep-fan-units: ' + kind);
  }
}
export const mark = (kind, imp) => MARKS[kind][imp ? 1 : 0];
export function show(kind, si, imp) {
  if (!Number.isFinite(si)) return '—';
  const p = 10 ** MARKS[kind][imp ? 3 : 2];
  return String(Math.round(value(kind, si, imp) * p) / p);
}
/** A typed number → SI (NaN when it is not a number). */
export function read(kind, text, imp) {
  const s = String(text ?? '').trim();
  const n = s === '' ? NaN : Number(s);
  if (!Number.isFinite(n)) return NaN;
  if (!imp) return kind === 'power' || kind === 'heat' ? n * 1000 : n;
  switch (kind) {
    case 'temp': return (n - 32) * 5 / 9;
    case 'delta': return n * 5 / 9;
    case 'power': return n * HP;
    case 'heat': return n * BTUH;
    case 'sfp': return n * CFM_PER_LPS;
    case 'conduct': return n * CONDUCT;
    case 'film': return n * FILM;
    default: return NaN;
  }
}
/** The number a typed box holds: what the person would have typed (up to 4 significant digits when converted). */
export function field(kind, si, imp) {
  if (!Number.isFinite(si)) return '';
  const v = value(kind, si, imp);
  return String(imp ? Number(v.toPrecision(5)) : Number(v.toPrecision(10)));
}
