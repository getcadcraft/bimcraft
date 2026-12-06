/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: names of property sets and their fields. */
/**
 * clash-store.js: keeps the last clash result and the rule sets in the IFC (0.13 ORS5.3, lane mw-clash), so they are saved with the file
 * and come back when it is opened. Two property sets on the IfcProject, as issue-set.js keeps the issue history; other programs ignore them.
 *   CadCraft_ClashResults   Format 'cadcraft-clash-results 1' · Result (IfcText: clash-results.js packResult)
 *   CadCraft_ClashRules     Format 'cadcraft-clash-rules 1'   · Sets (IfcText: the rule sets as JSON) · Active (IfcLabel: the name last used)
 *
 *   readResult(w) → result | null · readRules(w) → { sets, active }
 *   saveOp({ result?, rules?, active? }) → op   one undo step; what is left out is left as it was
 */
import { op } from './model-ops.js';
import { ids } from './ifc-util.js';
import { packResult, unpackResult } from './clash-results.js';
import { cleanRuleSets } from './clash-rules.js';

export const RESULTS_PSET = 'CadCraft_ClashResults', RULES_PSET = 'CadCraft_ClashRules';
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];

export function readResult(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, RESULTS_PSET);
  return ps?.Result ? unpackResult(ps.Result) : null;
}
export function readRules(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, RULES_PSET);
  let sets = [];
  try { sets = ps?.Sets ? cleanRuleSets(JSON.parse(ps.Sets)) : []; } catch (e) { sets = []; }
  return { sets, active: ps?.Active || '' };
}
export function saveOp({ result = undefined, rules = undefined, active = undefined } = {}) {
  const packed = result ? packResult(result) : null;   // throws clash.save.toobig before anything is written
  const sets = rules ? JSON.stringify(cleanRuleSets(rules)) : null;
  return op((w) => {
    const pj = project(w);
    if (packed !== null) w.upsertPset(pj, RESULTS_PSET, [['Format', 'IFCLABEL', 'cadcraft-clash-results 1'], ['Result', 'IFCTEXT', packed]]);
    if (sets !== null || active !== undefined) w.upsertPset(pj, RULES_PSET, [['Format', 'IFCLABEL', 'cadcraft-clash-rules 1'], ...(sets !== null ? [['Sets', 'IFCTEXT', sets]] : []), ...(active !== undefined ? [['Active', 'IFCLABEL', String(active)]] : [])]);
    return { id: pj, ids: [] };
  });
}
