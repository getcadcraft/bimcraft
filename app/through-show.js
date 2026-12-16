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
  return lookOn(showRule(el, type), levelId, levels);
}
function lookOn({ on, as }, levelId, levels) {
  if (on === 'home') return null;
  if (on === 'all') return as;
  const lv = (levels || []).find((l) => l.id === levelId);
  return lv && on.includes(lv.guid) ? as : null;
}

/*
 * MW.711: columns and stairs take the same two values. With neither set they keep what the plans showed before: a column on its
 * home level only, a stair on its home level and the level it arrives at. They are stored as ShowOn / ShowAs in CadCraft_Column
 * (the column, or its IfcColumnType) and CadCraft_Stair.
 */
/** A column's vertical span, world mm. */
function columnSpan(c, levels) {
  const z = levels.find((l) => l.id === c.storey)?.elevation || 0;
  return { base: z + (c.baseOffset || 0), top: z + c.h };
}
/** The levels (not its own) whose floor a column runs past. */
export function columnLevelsPassed(c, levels) {
  const { base, top } = columnSpan(c, levels);
  return levels.filter((l) => l.id !== c.storey && l.elevation > base + 1 && l.elevation < top - 1);
}
/** null | look of a column of ANOTHER level on the plan of `levelId` cut `cutZ` above its floor. c.typeShow: the type's values. */
export function columnLook(c, levelId, levels, cutZ) {
  const lv = levels.find((l) => l.id === levelId);
  if (!lv || c.storey === levelId) return null;
  const { base, top } = columnSpan(c, levels), abs = lv.elevation + cutZ;
  if (!(base + 1 < abs && abs < top - 1)) return null;
  const on = cleanShowOn(c.showOn) || cleanShowOn(c.typeShow?.showOn) || 'home';
  return lookOn({ on, as: cleanShowAs(c.showAs) || cleanShowAs(c.typeShow?.showAs) || 'lighter' }, levelId, levels);
}
/** The levels above its own that a stair climbing `height` from its floor reaches, the one it arrives at included. */
export function stairLevelsReached(st, height, levels) {
  const z = levels.find((l) => l.id === st.storey)?.elevation;
  return z === undefined ? [] : levels.filter((l) => l.id !== st.storey && l.elevation > z + 1 && l.elevation <= z + height + 1);
}
/**
 * null | 'standard' | 'lighter' | 'cut' | 'outline': a stair on the plan of a level that is not its own. `arrival` = the id of the
 * level it arrives at (or null). 'standard' = the stair symbol as the arrival level has always drawn it.
 */
export function stairLook(st, levelId, levels, height, arrival = null) {
  if (st.storey === levelId) return null;
  const on = cleanShowOn(st.showOn), as = cleanShowAs(st.showAs);
  if (!on) return levelId === arrival ? as || 'standard' : null;
  if (!stairLevelsReached(st, height, levels).some((l) => l.id === levelId)) return null;
  return lookOn({ on, as: as || (levelId === arrival ? 'standard' : 'lighter') }, levelId, levels);
}
