/* SPDX-License-Identifier: Apache-2.0 */
/**
 * host.js — the Control panel layout adapter for BimCraft (copied from tools/panels/src/panelbuild/hosts/bimcraft.js by tools/panels/sync.mjs). 0.12 EC.2.2.
 * BimCraft adds nothing of its own: the cabinet, the catalogue, the strips and the document sets live in the panel, and nothing is read from or written to the model.
 */
export function makeHost(api) {
  return { id: 'bimcraft', notes: [api.t('panelbuild.bim.note')] };
}
