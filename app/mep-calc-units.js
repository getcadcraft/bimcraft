/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep-calc-units.js : the units the Calculations pane shows and reads in an inch project (MW.269). No DOM, no imports:
 * tools/bimcraft-test/mep-calc-units-test.mjs runs it in Node. The engines (mep-calc.js, mep/flow.js) stay SI; only what is
 * shown and what is typed passes through here. `imperial` is !isMetric(units), as mep-ui.js decides it.
 *
 *   kind          SI (inside)   inch project
 *   airflow       L/s           cfm
 *   waterflow     L/s           gpm (US gallon, 3.785411784 L)
 *   airspeed      m/s           ft/min
 *   waterspeed    m/s           ft/s
 *   friction      Pa/m          in. w.g. per 100 ft
 *   airpressure   Pa            in. w.g.
 *   pressure      kPa           psi
 *   size          mm            in
 *   heatinput     kW            Btu/h      (MW.452: gas input)
 *   gaspressure   kPa           in. w.c.   (MW.452: low gas pressure)
 *   gasflow       m³/h          cfh        (MW.452)
 *
 *   show(kind, si, imperial) → a rounded text for a result column ('—' when there is no number)
 *   field(kind, si, imperial) → the number a typed box holds (what was typed comes back as typed; a converted default to 4 digits)
 *   read(kind, text, imperial) → SI from what was typed (NaN when it is not a number); never rounded
 *   mark(kind, imperial) → the unit's mark, for headings and the saved report
 *   ductSizeText(sec, imperial) → a duct's size mark: inches '14×10' / 'Ø12', else the section's own label (mm)
 */
const INCH = 25.4, FT = 0.3048, GAL = 3.785411784, INWG = 249.0889;
const CFM = FT * FT * FT * 1000 / 60;   // L/s in one cubic foot a minute

/** per kind: [SI in one inch-project unit, metric mark, inch mark, metric decimals, inch decimals] */
export const KINDS = {
  airflow: [CFM, 'L/s', 'cfm', 1, 0],
  waterflow: [GAL / 60, 'L/s', 'gpm', 2, 1],
  airspeed: [FT / 60, 'm/s', 'ft/min', 2, 0],
  waterspeed: [FT, 'm/s', 'ft/s', 2, 2],
  friction: [INWG / (100 * FT), 'Pa/m', 'in. w.g./100 ft', 2, 3],   // i18n-ignore: unit symbol
  airpressure: [INWG, 'Pa', 'in. w.g.', 1, 2],
  pressure: [6.894757293168361, 'kPa', 'psi', 1, 1],
  size: [INCH, 'mm', 'in', 0, 1],
  heatinput: [0.00029307107, 'kW', 'Btu/h', 1, 0],   // MW.452: an appliance's gas input
  gaspressure: [0.249088908333, 'kPa', 'in. w.c.', 3, 2],   // MW.452: low gas pressures (1 in. w.c. = 0.2491 kPa)
  heatvalue: [0.037258943, 'MJ/m³', 'Btu/ft³', 1, 0],   // MW.452: a gas's heating value
  gasflow: [0.0283168466, 'm³/h', 'cfh', 2, 0],   // MW.452: cubic feet an hour
};
const of = (kind) => { const k = KINDS[kind]; if (!k) throw new Error('mep-calc-units: ' + kind); return k; };

export const value = (kind, si, imperial) => (imperial ? si / of(kind)[0] : si);
export const mark = (kind, imperial) => of(kind)[imperial ? 2 : 1];
export function show(kind, si, imperial) {
  if (!Number.isFinite(si)) return '—';
  const p = 10 ** of(kind)[imperial ? 4 : 3];
  return String(Math.round(value(kind, si, imperial) * p) / p);
}
export function field(kind, si, imperial) {
  if (!Number.isFinite(si)) return '';
  const v = value(kind, si, imperial), exact = Number(v.toPrecision(12));
  // up to 8 digits is something a person typed; a longer one is a converted default, shown to 4 (what is stored is not rounded)
  return String(String(Math.abs(exact)).replace(/e.*$/, '').replace('.', '').replace(/^0+/, '').length > 8 ? Number(v.toPrecision(4)) : exact);
}
export function read(kind, text, imperial) {
  const s = String(text ?? '').trim().replace(/,(?=\d{3}(\D|$))/g, '');   // 1,500 is fifteen hundred
  const n = s === '' ? NaN : Number(s);
  if (!Number.isFinite(n)) return NaN;
  return imperial ? n * of(kind)[0] : n;
}

/** A duct section's mark (mep-model.js sectionOf): inches to the tenth, a whole number when it is within 0.05 of one. */
export function ductSizeText(sec, imperial) {
  if (!imperial || !sec) return sec?.label || '';
  const i = (mm) => { const v = mm / INCH, r = Math.round(v); return String(Math.abs(v - r) < 0.05 ? r : Math.round(v * 10) / 10); };
  return sec.shape === 'round' ? 'Ø' + i(sec.w) + (sec.flex ? ' flex' : '') : i(sec.w) + '×' + i(sec.h);
}
