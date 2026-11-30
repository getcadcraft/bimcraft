/* SPDX-License-Identifier: Apache-2.0 */
/**
 * design-hook.js — how an add-on adds its own findings to BimCraft's Design checks tab (0.12 DOME.22). The same idea as
 * rules-hook.js, but several providers at once: each add-on registers one under its own id. DOM-free, no imports.
 *
 *   setDesignProvider(provider) → off()     add (or replace, by id) a provider; off() removes that one
 *   designProviders() → [provider]          in the order they were added
 *   designChanged()                         a provider has something new: the tab asks again
 *   onDesignChange(fn) → stop()
 *
 * provider = {
 *   id, label,                             the group's heading in the tab
 *   check() → null | {                     null = nothing to say about this model (the group is not shown)
 *     note?,                               one line shown under the heading (what these findings are about)
 *     notSeen?,                            what the provider does not look at
 *     engineered?: [{ building, kind, guids?: [GlobalId] }]   (0.12 DOME.31) buildings of a kind prescriptive codes do not cover (kind = plain words like 'concrete shell
 *                                          dome'); core compares them with the picked places' packs (design-coverage.js, rules-hook.js coverage())
 *     findings: [{ id, level: 'act' | 'look' | 'ok', title, why, figures?: [text], guids?: [GlobalId], fix?: { label, run() } }]
 *   }                                      every text is already in the person's language and units
 * }
 * Findings here are about whether a design works to live in and to build. They are not for elements that overlap or get in each
 * other's way (that is the Clash check) or for data quality (that is Model checks).
 */
const providers = new Map(), listeners = new Set();
export const designProviders = () => [...providers.values()];
export function onDesignChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function designChanged() { for (const fn of [...listeners]) { try { fn(); } catch (e) { /* a listener's failure never stops the others */ } } }
export function setDesignProvider(p) {
  if (!p || typeof p !== 'object' || !String(p.id || '').trim() || typeof p.check !== 'function') throw new Error('designChecks.provide: ({ id, label, check() })');
  providers.set(String(p.id), p);
  designChanged();
  return () => { if (providers.get(String(p.id)) === p) { providers.delete(String(p.id)); designChanged(); } };
}
