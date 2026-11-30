/* SPDX-License-Identifier: Apache-2.0 */
/**
 * host.js — the Control panel checks' adapter for BimCraft (copied from tools/panels/src/panelcheck/hosts/bimcraft.js by tools/panels/sync.mjs).
 * 0.12 EC.2. BimCraft adds nothing of its own: the three checks work on the figures typed in the panel, and nothing is read from the model.
 */
export function makeHost(api) {
  return { id: 'bimcraft', notes: [api.t('panelcheck.bim.note')] };
}
