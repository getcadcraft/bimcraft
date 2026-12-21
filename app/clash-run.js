/* SPDX-License-Identifier: Apache-2.0 */
/**
 * clash-run.js: the DOM-free part of the Clash check that clash-ui.js (the panel) and check-tools.js (the assistant's clash_check) share
 * (0.12 AC.22). It was inline in the panel's runClash and joinedPairs; moved out unchanged, so there is one copy of how a run is set up:
 * the two sets of elements as world triangles through each model's placement, and the pairs joined at a port that are left out.
 *
 *   layerMatrices(layers)                                  Map batch → column-major 4 × 4 (the viewer's layers: { batches, group.matrix.elements })
 *   joinedPairs(models, keys)                              [[key, key]] of the elements of these keys joined at a port (IfcRelConnectsPorts)
 *   prepareClash({ batches, matrixOf, ka, kb, models, joined })  → { A, B, skip }   what clashes(A, B, { tolerance, skip }) takes
 *   pickSet(sources, value, fallbackAt)                    the set a panel value names ('pick', 'all', 'cls:IfcWall', 'set:…'), else the fallback
 */
import { elementsOf } from './clash.js';
import { connectedPairs } from './mep/ports.js';   // #1988: parts joined at a port are left out (a box, on by default)

export function layerMatrices(layers) {
  const mats = new Map();
  for (const L of layers) for (const bt of L.batches) mats.set(bt, L.group.matrix.elements);
  return mats;
}

/** #1988: [[key, key]] for the elements of these keys joined at a port (IfcRelConnectsPorts), in every loaded model: a fitting and the
 *  pipe it is connected to meet at their common port by design, so they are not a clash (the box on the form turns this off). */
export function joinedPairs(models, keys) {
  const out = [];
  for (const m of models) {
    const api = m.ifc?.api, mid = m.model?.modelID, base = m.model?.keyBase || 0;
    if (!api || mid == null) continue;
    let pairs;
    try { pairs = connectedPairs({ api, mid }); } catch (e) { continue; }
    for (const [a, set] of pairs) { const ka = base + a; if (!keys.has(ka)) continue; for (const b of set) { const kb = base + b; if (a < b && keys.has(kb)) out.push([ka, kb]); } }
  }
  return out;
}

export function prepareClash({ batches, matrixOf, ka, kb, models, joined }) {
  const A = elementsOf(batches, ka, matrixOf), B = elementsOf(batches, kb, matrixOf);
  const skip = joined === false ? null : joinedPairs(models, new Set([...ka, ...kb]));
  return { A, B, skip };
}

/** The source a panel value names; the value not found (a set since deleted) falls back to sources[fallbackAt], as the panel always did. */
export const pickSet = (sources, value, fallbackAt) => sources.find((o) => o.value === value) || sources[fallbackAt];

/** MW.1122: like pickSet, but a link:, links or own value that is not in the list (its model is not loaded) stops the run: it throws an
 *  error with `.missingSet` = the value, and never falls back to another set. Old values (pick, all, cls:, set:, host:, mep:) behave as pickSet. */
export function resolveSet(sources, value, fallbackAt) {
  const hit = sources.find((o) => o.value === value);
  if (!hit && /^(link:|links|own)/.test(String(value || ''))) throw Object.assign(new Error('missing set ' + value), { missingSet: String(value) });
  return hit || sources[fallbackAt];
}
