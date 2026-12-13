/* SPDX-License-Identifier: Apache-2.0 */
/**
 * start-building.js — draw immediately (owner 2026-12-12: "I should be able to draw immediately - perhaps the create new modal needs to show").
 * With nothing open, a drawing tool (Wall, Door, Window, Floor ...) is not refused: picking it opens the New building dialog, and once the
 * building exists the tool goes on. Used by the ribbon (workspace-bimcraft.js run) and by the input engine's hooks (input-bimcraft.js prepare).
 *
 *   noModel(root)                       true while the empty stage ([data-empty]) is up
 *   startBuilding(root, t) → Promise<'' | reason>   click New building, wait for the dialog's answer: '' = a building is open, else why not
 *                                                   (words: input.why.nostart, input.why.model)
 */
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));

export function noModel(root) {
  const e = root.querySelector('[data-empty]');
  return !!e && !e.hidden;
}

export async function startBuilding(root, t) {
  const nb = root.querySelector('.bc-left [data-new]') || root.querySelector('[data-new]');
  if (!nb) return t('input.why.model');
  const statusEl = root.querySelector('[data-status]'), said = () => (statusEl?.textContent || '').trim(), before = said();
  nb.click();
  let seen = false, closedAt = 0;
  for (let i = 0; i < 6000; i++) {   // up to 10 minutes: the person is filling in the dialog, then the building is made
    await new Promise((r) => setTimeout(r, 100));
    if (!noModel(root)) { await frame(); await frame(); return ''; }
    if (document.querySelector('dialog.bc-new[open]')) { seen = true; closedAt = 0; continue; }
    if (!seen && i > 30) return t('input.why.nostart');   // it never opened
    if (!closedAt) closedAt = Date.now();
    // the dialog is closed but the stage is still empty: Create (the building is being made: the status line moves on from what it said) or Cancel (it does not)
    const working = said() && said() !== before;
    if (!working && Date.now() - closedAt > 1500) return t('input.why.nostart');
  }
  return t('input.why.nostart');
}
