/* SPDX-License-Identifier: Apache-2.0 */
/**
 * new-defaults-ui.js : the "You start with" block of the New building dialog (0.10 BK.74): the units, the wall type the
 * Wall tool starts on (a list: pick another before the first wall, or leave it) and the first sheet, so nothing has to be
 * set up before the first wall. The values are new-defaults.js; bimcraft.js askNewBuilding mounts it.
 *
 *   startBlock({ el, t, metric, units, wallKey }) → { rows: [elements], wallType() → key, sheet() → firstSheet spec fields, show(on) }
 *
 * 0.10 DP.1 (bk-defaults-10): the person's Default Policies, when that add-on is on and has something set (new-policy.js asks the
 * defaults hook; nothing here imports the add-on):
 *   startFor({ metricOwn, unitsNow }) → new-policy.js startPolicy with BimCraft's wall types, papers and scale words filled in
 *   startBlock({ …, start })          shows start's wall type and sheet, and marks what a policy set: [data-new-policy="<what>"]
 *   policyMark(el, start, what) → a small "from your Default Policies" span, or null when no policy set that value
 *   startSheet(start, { titleOf, levelName }) → the first sheet's spec for new-model.js, or null (the policy says no first sheet)
 */
import { startDefaults } from './new-defaults.js';
import { WALL_TYPES, wallType, typeName, typeThickness } from './model-walls.js';
import { fmtLen, isMetric } from './model-units.js';
import { startPolicy, sheetSpec, unitsLocked } from './new-policy.js';
import { START_WALL_TYPE, METRIC_WALL_KEYS } from './new-defaults.js';
import { PAPERS, scalesFor } from './res-sheets.js';

const scaleLabel = (ratio, metric) => scalesFor(metric ? 'mm' : 'ftin').find((s) => s.ratio === ratio)?.label || '1:' + ratio;   // i18n-ignore: a scale ratio
export function startFor({ metricOwn, unitsNow }) {
  const s = startPolicy({ metricOwn, unitsNow, wallKeys: WALL_TYPES.map((x) => x.key), papers: PAPERS, scaleLabel });
  if (s.heightText === null) s.heightText = s.metric ? (Math.round(s.height * 1000) / 1000) + ' mm' : fmtLen(s.height, 'ftin');   // i18n-ignore: a length
  return s;
}
/**
 * 0.13 sg-2462: the start for the unit the person picked in the New building dialog. The same system as `start` = `start` itself.
 * Another system: the first sheet (paper, scale) and the level height are that system's own, unless a policy set them (a policy
 * sheet stays as it is; a policy height is written again in the new system's text). `units` is the picked unit.
 */
export function startForUnits(start, units) {
  const metric = isMetric(units);
  if (metric === start.metric) return { ...start, units: start.units || units };
  const d = startDefaults({ metric });
  return { ...start, metric, system: metric ? 'metric' : 'imperial',
    wallType: start.from.wallType ? start.wallType : d.wallType,   // m-2733: a policy's type stays; else the system's own first type
    sheet: start.from.sheet ? start.sheet : { ...d.sheet, title: start.sheet ? start.sheet.title : null },
    height: start.from.height ? start.height : d.height,
    heightText: start.from.height ? (metric ? (Math.round(start.height * 1000) / 1000) + ' mm' : fmtLen(start.height, 'ftin')) : d.heightText };   // i18n-ignore: a length
}
/** 0.13 sg-2462: the unit the person's policy fixes for a new building (bimcraft.units), or '' (the picker is free). */
export { unitsLocked };
export const startSheet = (start, opts) => sheetSpec(start, { ...opts, papers: PAPERS });
export const policyMark = (el, start, what, inline = false) => (start && start.from[what] && start.source ? el('span', { className: 'bc-sub bc-new-policy', 'data-new-policy': what }, inline ? '(' + start.source + ')' : start.source) : null);

export function startBlock({ el, t, metric, units, wallKey, start = null }) {
  const d = start || startDefaults({ metric });
  const all = WALL_TYPES.map((x) => wallType(x.key));
  const inSystem = (x, m) => METRIC_WALL_KEYS.includes(x.key) === m;
  const ordered = (m) => [...all.filter((x) => inSystem(x, m)), ...all.filter((x) => !inSystem(x, m))];   // m-2733: the units' own wall types first
  let types = ordered(!!metric);
  const key = start && start.from.wallType ? start.wallType : (wallKey && wallKey !== START_WALL_TYPE && all.some((x) => x.key === wallKey)) ? wallKey : d.wallType;   // m-2733: the untouched Wall tool type is not a choice, the system's first type is
  const paperName = (p) => { const own = t('new.paper.' + p); return own !== 'new.paper.' + p ? own : t('res.sh.paper.' + p) !== 'res.sh.paper.' + p ? t('res.sh.paper.' + p) : String(p).toUpperCase(); };
  const sel = el('select', { className: 'field-cc', 'data-new-walltype': '' }, ...types.map((x) => el('option', { value: x.key, selected: x.key === key }, typeName(x) + ' (' + fmtLen(typeThickness(x), units) + ')')));
  sel.value = key;
  let wallTouched = false; sel.addEventListener('change', () => { wallTouched = true; });   // m-2733
  const wall = el('label', { className: 'bc-new-field', 'data-new-wallrow': '' }, el('span', {}, t('new.walltype')), sel, el('span', { className: 'bc-sub' }, t('new.walltype.hint')), policyMark(el, start, 'wallType'));
  const unitsSpan = el('span', { 'data-new-units': '' }, t('new.starts.units', { units: t('model.units.' + units) }));
  const sheetText = (dd) => (dd.sheet ? t('new.starts.sheet', { number: dd.sheet.number, paper: paperName(dd.sheet.paper), scale: dd.sheet.scale }) : t('new.starts.nosheet'));
  const sheetSpan = el('span', { 'data-new-sheet': '' }, sheetText(d));
  const starts = el('p', { className: 'bc-new-starts bc-sub', 'data-new-starts': '' },
    el('strong', {}, t('new.starts')), ' ',
    unitsSpan, ' ', policyMark(el, start, 'units', true), start && start.from.units ? ' ' : null,
    sheetSpan, ' ', policyMark(el, start, 'sheet', true), start && start.from.sheet ? ' ' : null,
    start && start.tool === 'wall' ? el('span', { 'data-new-tool': '' }, t('new.starts.walltool'), ' ', policyMark(el, start, 'tool', true), ' ') : null,
    el('span', {}, t('new.starts.later')));
  const rows = [wall, starts];
  /** 0.13 sg-2462: the unit changed in the dialog: the units words, the first sheet (startForUnits) and the wall types' thickness in that unit. */
  const update = (u, cur) => {
    unitsSpan.textContent = t('new.starts.units', { units: t('model.units.' + u) });
    sheetSpan.textContent = sheetText(cur || startForUnits(start || { ...d, from: {} }, u));
    const m = isMetric(u), now = sel.value, own = (cur || {}).wallType;
    types = ordered(m);
    sel.replaceChildren(...types.map((x) => el('option', { value: x.key }, typeName(x) + ' (' + fmtLen(typeThickness(x), u) + ')')));   // m-2733: reorder for the system, thickness in the unit
    sel.value = wallTouched || (start && start.from.wallType) ? now : (own || now);   // a type the person picked (or a policy set) stays
  };
  return { rows, wallType: () => sel.value, defaults: d, update, show: (on) => { starts.hidden = !on; starts.style.display = on ? '' : 'none'; } };
}
