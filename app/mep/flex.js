/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/flex.js — the longest flexible duct the model allows (0.14). DOM-free.
 *
 * Basis of the default (1.5 m; 5 ft in a file drawn in inches or feet): a limit many project specifications and duct installation guides
 * put on a flexible duct, because a long or sagging one loses much more pressure than rigid duct. It is NOT a code requirement that
 * BimCraft has checked: codes and specifications differ, so the number is the project's to set. 0 = no warning.
 *
 *   CadCraft_MepFlex { MaxLengthMm } on the IfcProject (no set = the default)
 *   flexMax(w) → mm (0 = off) · saveFlexMax(mm) → one op
 */
import { op } from '../model-ops.js';
import { ids } from '../ifc-util.js';

export const FLEX_PSET = 'CadCraft_MepFlex';
export const FLEX_MAX_METRIC = 1500, FLEX_MAX_IMPERIAL = 1524;
const projectOf = (w) => { try { return ids(w.api, w.mid, 'IFCPROJECT')[0] ?? null; } catch (e) { return null; } };

export function flexMax(w) {
  const id = projectOf(w), ps = id ? w.readPset(id, FLEX_PSET) : null, v = ps?.MaxLengthMm;
  if (v !== undefined && v !== null && v !== '' && Number.isFinite(Number(v)) && Number(v) >= 0) return Number(v);
  return Math.abs(w.unitMm - 25.4) < 1e-6 || Math.abs(w.unitMm - 304.8) < 1e-6 ? FLEX_MAX_IMPERIAL : FLEX_MAX_METRIC;
}
export function saveFlexMax(mm) {
  return op((w) => {
    const id = projectOf(w);
    if (!id) throw Object.assign(new Error('mep.std.err.project'), { key: 'mep.std.err.project' });
    w.upsertPset(id, FLEX_PSET, [['MaxLengthMm', 'IFCREAL', Math.max(0, Math.round(Number(mm) || 0))]]);
    return { id, ids: [] };
  });
}
