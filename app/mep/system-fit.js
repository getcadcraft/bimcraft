/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/system-fit.js — which systems may join (FX.1078, "only like joins like"). DOM-free: bin/test-bimcraft.mjs --pipes3d runs it.
 * A run being drawn or dragged is not snapped to, and not joined to, a port or run of a system that does not fit it. "Fits" is a small
 * table, not only equality:
 *   - the same system always;
 *   - systems of one network the app's own rules already treat together: a sanitary drain and its vent (san + vent), the hot water
 *     supply and its return loop (hw + hwr, both IfcDistributionSystem DOMESTICHOTWATER), a condensate drain into a sanitary drain (cond + san);
 *   - a pipe never joins a duct (and nothing else is guessed: gas with water, a drain with a supply, storm with sanitary, chilled with heating).
 * Connections.js (Check connections) still lists every mismatch that exists in a model; this only stops new ones at the source.
 * The setting "Join pipes of different systems" (Settings > BimCraft, localStorage bimcraft.mep { joinAny }) is OFF by default; on = the old behavior.
 *
 *   FIT_PAIRS · systemsFit(kind, a, b) → bool · fitKinds(a, b) → bool (a pipe and a duct never)
 *   joinAny() → bool · setJoinAny(bool)
 *   refusal(kind, theirs, mine, what, t, label) → text   "Gas port: this run is cold water."   what: 'port' | 'run'
 */
export const FIT_PAIRS = [['san', 'vent'], ['hw', 'hwr'], ['san', 'cond']];
const KEY = 'bimcraft.mep';

export function systemsFit(kind, a, b) {
  if (!a || !b || a === b) return true;   // a port with no system says nothing to refuse
  if (kind === 'duct') return false;       // different air systems are different networks
  return FIT_PAIRS.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
}
export const fitKinds = (a, b) => !a || !b || a === b;

function store() { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } }
let override = null;   // tests (no localStorage in Node)
export function joinAny() {
  if (override !== null) return override;
  try { return JSON.parse(store()?.getItem(KEY) || '{}').joinAny === true; } catch { return false; }
}
export function setJoinAny(v) {
  const on = !!v;
  try { const s = store(); if (s) { const o = JSON.parse(s.getItem(KEY) || '{}'); o.joinAny = on; s.setItem(KEY, JSON.stringify(o)); } else override = on; } catch { override = on; }
}
/** For tests: force the setting without storage. */
export const _forceJoinAny = (v) => { override = v; };

/** The words of a refusal. `label(kind, system)` names a system; t is the app's translate. */
export function refusal(kind, theirs, mine, what, t, label) {
  return t('mep.fit.' + (what === 'run' ? 'run' : 'port'), { sys: label(kind, theirs), run: label(kind, mine), kind: t('mep.fit.kind.' + kind) });
}
