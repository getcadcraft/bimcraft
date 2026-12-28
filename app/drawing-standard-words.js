/* SPDX-License-Identifier: Apache-2.0 */
/** drawing-standard-words.js (MW.1687): the words of the drawing standard; dt() takes the page's language when it has the key. */
import { t, has, locale } from './i18n.js';
/* i18n-ignore-start: the English source of the keys below */
export const MESSAGES = {
  'model.ds.label': 'Drawing standard',
  'model.ds.none': 'None chosen',
  'model.ds.b.metric-ticks': 'Metric, ticks',
  'model.ds.b.metric-arrows': 'Metric, arrows',
  'model.ds.b.metric-dots': 'Metric, dots',
  'model.ds.b.imperial-ticks': 'Feet and inches, ticks',
  'model.ds.changed': '{name} (changed)',
  'model.ds.saveown': 'Save as own…',
  'model.ds.edit': 'Name and countries…',
  'model.ds.delete': 'Delete',
  'model.ds.end': 'Dimension ends',
  'model.ds.end.tick': 'Ticks',
  'model.ds.end.arrow': 'Filled arrows',
  'model.ds.end.open': 'Open arrows',
  'model.ds.end.dot': 'Dots',
  'model.ds.size': 'Size on paper (mm)',
  'model.ds.lines': 'Line types…',
  'model.ds.lines.lede': 'Dash and gap lengths in mm on paper, for example 3, 1.5. An empty box keeps the usual dash. They apply to sheets, plan views, PDF, DWG and DXF. A view’s own pens still win in that view.',
  'model.ds.lines.bad': '{name}: give 2, 4, 6 or 8 lengths from 0.1 to 50.',
  'model.ds.sets': 'Sets: pen set {pen}; line types {lines}; dimension ends {end}, {size} mm.',
  'model.ds.pen.today': 'as usual',
  'model.ds.lines.today': 'as usual',
  'model.ds.lines.own': 'your own',
  'model.ds.ownviews': { one: '{n} view has its own pen choice and keeps it.', other: '{n} views have their own pen choice and keep it.' },
  'model.ds.starting': 'Built-in standards are starting sets. Check them against the rules of your office and country.',
  'model.ds.name': 'Name',
  'model.ds.countries': 'Countries it is offered for (none, one or more)',
  'model.ds.save': 'Save',
  'model.ds.cancel': 'Cancel',
  'model.ds.newname': 'My standard',
  'model.ds.what': 'drawing standard',
  'model.ds.offer': 'Use the drawing standard {name} for {country}?',
  'model.ds.use': 'Use',
  'model.ds.notnow': 'Not now',
  'model.ds.used': 'Drawing standard: {name}. Undo takes it back.',
  'model.ds.country': 'Country',
  'model.ds.country.none': 'Not set',
  'model.ds.country.offered': 'A ticked regulation pack is for {name}.',
  'model.ds.country.take': 'Set {name}',
  'model.ds.country.what': 'country',
  'stdfile.sec.drawingStandards': 'Drawing standards',
};
/* i18n-ignore-end */
export function dt(key, vars = {}) {
  if (has(key)) return t(key, vars);
  let s = MESSAGES[key];
  if (s === undefined) return t(key, vars);
  if (typeof s === 'object') s = Number(vars.n) === 1 ? s.one : s.other;
  return s.replace(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (m, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : m));
}
export function countryName(code) {
  try { return new Intl.DisplayNames([locale(), 'en'], { type: 'region' }).of(code) || code; } catch (e) { return code; }
}
