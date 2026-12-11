/*
 * through-show.js — MW.321 (0.14): which plans show an element that runs up through several levels, and how it is drawn there.
 * No DOM, no model: plain values, so the plan scene, Properties and the tests share one rule.
 *
 *   showOn  'home' | 'all' | [level guid, …]     'by type' is the empty value ('' / undefined): the type's own, else 'all'
 *   showAs  'lighter' | 'cut' | 'outline'        '' / undefined: the type's own, else 'lighter'
 *
 * An element with neither value (every model made before this) behaves as 'all' and 'lighter', so old models look the same.
 * Stored as text in the CadCraft_Wall property set (ShowOn: 'home' | 'all' | level GlobalIds joined by ','; ShowAs).
 */
export const SHOW_AS = ['lighter', 'cut', 'outline'];
const isGuidList = (s) => /^[0-9A-Za-z_$]{22}(,[0-9A-Za-z_$]{22})*$/.test(s);

/** Text (as stored) or array → 'home' | 'all' | [guid…] | '' (by type). Anything unreadable is '' (by type). */
export function cleanShowOn(v) {
  if (Array.isArray(v)) { const l = [...new Set(v.map(String).filter(Boolean))]; return l.length ? l : 'home'; }
  const s = String(v ?? '').trim();
  if (s === 'home' || s === 'all') return s;
  return isGuidList(s) ? s.split(',') : '';
}
export const cleanShowAs = (v) => (SHOW_AS.includes(String(v ?? '')) ? String(v) : '');
/** The stored text of a showOn value ('' for by type). */
export const showOnText = (v) => { const c = cleanShowOn(v); return Array.isArray(c) ? c.join(',') : c; };

/** What the element does on one level: the element's own value, else its type's, else the default. */
export function showRule(el, type) {
  const on = cleanShowOn(el?.showOn) || cleanShowOn(type?.showOn) || 'all';
  const as = cleanShowAs(el?.showAs) || cleanShowAs(type?.showAs) || 'lighter';
  return { on, as };
}
/** → null when the plan of `levelId` does not show the element, else 'lighter' | 'cut' | 'outline'. */
export function throughLook(el, type, levelId, levels) {
  const { on, as } = showRule(el, type);
  if (on === 'home') return null;
  if (on === 'all') return as;
  const lv = (levels || []).find((l) => l.id === levelId);
  return lv && on.includes(lv.guid) ? as : null;
}
