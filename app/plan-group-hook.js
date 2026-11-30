/* SPDX-License-Identifier: Apache-2.0 */
/**
 * plan-group-hook.js — objects an add-on made that a person picks and drags in the plan as ONE thing (0.12 DOME.18). The same idea as rules-hook.js. DOM-free, no imports.
 *
 *   setPlanGroups(provider) → off()     add (or replace, by id) a provider; off() removes that one
 *   planGroupProviders() → [provider]
 *
 * provider = {
 *   id,
 *   groups(storeyGuid) → [{ key, name, loops: [[[x, y]…]…] (the group's outline in that level's plan mm; a second loop inside the first is a hole), ids: [express ids of its elements] }]
 *       asked on every press in the plan: keep it cheap (read once per version of the file)
 *   preview(key, dx, dy) → { note?, bad? }   while it is dragged: a short line beside the outline; bad = the move would be refused, and the line says why
 *   move(key, dx, dy) → Promise<{ message, refused? }>   the drag was let go: the provider writes the change (one undo step) or refuses it and changes nothing
 *   guardDelete?(guids) → null | { title, lines: [text…], yes }   (0.12.1 DOME.27) asked before walls with these GlobalIds are deleted: something to say first (the delete waits for a yes), or null
 * }
 */
const providers = new Map();
export const planGroupProviders = () => [...providers.values()];
export function setPlanGroups(p) {
  if (!p || typeof p !== 'object' || !String(p.id || '').trim() || typeof p.groups !== 'function' || typeof p.move !== 'function') throw new Error('planGroups.provide: ({ id, groups(), preview(), move() })');
  providers.set(String(p.id), p);
  return () => { if (providers.get(String(p.id)) === p) providers.delete(String(p.id)); };
}

/** 0.12.1 DOME.27: what a provider wants said before the elements with these GlobalIds are deleted, or null. The first provider with something to say. */
export function deleteGuard(guids) {
  for (const p of providers.values()) {
    if (typeof p.guardDelete !== 'function') continue;
    try { const g = p.guardDelete(guids); if (g && g.title) return g; } catch (e) { console.warn('plan group guardDelete failed:', e); }   // i18n-ignore: a console note
  }
  return null;
}
