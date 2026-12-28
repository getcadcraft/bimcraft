/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/bearings-model.js — the two routing choices of a pipe system, read from and written into the model file. No DOM.
 * Kept on the project the way pipe specs are, so a shared model carries them and an emptied system keeps them:
 *
 *   CadCraft_MepBearings on the IfcProject   { BySystem (JSON: pipe system key → { runs, turns }) }; only non-default values are kept
 *   and on the system's own record (CadCraft_MepSystem): AllowedDirections 'GRID'|'GRID45', Turn 'ONE90'|'TWO45'
 *
 *   BEARING_DEFAULT = { runs: 'grid', turns: 'one90' }
 *   bearingsOf(w, system) → { runs, turns }     defaults for a file that has none
 *   systemRows(c) → the two CadCraft_MepSystem properties
 *   saveBearings(w, system, patch) → systemId[]  writes both places (call inside a writer transaction)
 */
import { ids } from '../ifc-util.js';

export const BEARING_PSET = 'CadCraft_MepBearings';
const SYS_PSET = 'CadCraft_MepSystem';
export const BEARING_DEFAULT = Object.freeze({ runs: 'grid', turns: 'one90' });
const clean = (c) => ({ runs: c?.runs === 'grid45' ? 'grid45' : 'grid', turns: c?.turns === 'two45' ? 'two45' : 'one90' });
const projectOf = (w) => { try { return ids(w.api, w.mid, 'IFCPROJECT')[0] ?? null; } catch (e) { return null; } };
const bySystem = (w) => {
  const id = projectOf(w);
  try { const v = JSON.parse(String((id && w.readPset(id, BEARING_PSET)?.BySystem) || '{}')); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; }
};
export const bearingsOf = (w, system) => clean(bySystem(w)[system]);
export const systemRows = (c) => [['AllowedDirections', 'IFCLABEL', clean(c).runs.toUpperCase()], ['Turn', 'IFCLABEL', clean(c).turns.toUpperCase()]];
export const isDefault = (c) => clean(c).runs === 'grid' && clean(c).turns === 'one90';

export function saveBearings(w, system, patch) {
  const all = bySystem(w), next = clean({ ...clean(all[system]), ...patch });
  if (isDefault(next)) delete all[system]; else all[system] = next;
  const id = projectOf(w);
  if (!id) throw Object.assign(new Error('mep.spec.err.project'), { key: 'mep.spec.err.project' });
  w.upsertPset(id, BEARING_PSET, [['BySystem', 'IFCTEXT', JSON.stringify(all)]]);
  const done = [];
  for (const cls of ['IFCDISTRIBUTIONSYSTEM', 'IFCSYSTEM']) {
    let list = []; try { list = ids(w.api, w.mid, cls); } catch (e) { list = []; }
    for (const s of list) if (w.readPset(s, SYS_PSET)?.Key === 'pipe:' + system) { w.upsertPset(s, SYS_PSET, systemRows(next)); done.push(s); }
  }
  return done;
}
