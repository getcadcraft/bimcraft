/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wizard-hook.js — the one place an add-on can offer a BUILDING METHOD in the New building wizard (add-on API 1.6, 0.12 DOME.13, lane bimnative).
 * Core BimCraft knows one method, the conventional building it makes today. With no add-on providing one the wizard asks nothing more and is
 * exactly what it was. DOM-free, no imports (the same shape as rules-hook.js).
 *
 *   provideMethod(method) → off()     the add-on's method (addons/bimcraft-api.js api.wizard.provide); off() when it is switched off
 *   methods() → [method]              the methods offered now, in the order they were provided
 *   onMethods(fn) → stop()            fn(methods) after a change
 *
 * method = { id, name, summary, picture?, addon, next?, start(ctx) }   (next: true = the method goes on in steps; the New building dialog's button says Next)
 *   id       'a-z0-9-' (the add-on's own words, one per add-on method)
 *   name     the card's title ("Concrete shell dome")
 *   summary  one or two plain sentences under the title
 *   picture  optional: an https URL or a data: image URL (never a script)
 *   start(ctx) → void | Promise   called once, AFTER the new building has been made and opened, with
 *            ctx = { name (the building's name), metric (true when the person's units are metric), units (the Units menu's key), levels: [{ name, elevation (mm) }], status(text) }
 *            0.12 FX.573: when the building was ADDED to a model that is open (New building > Add to this model), ctx also has added: true, building (its GlobalId), at: [x, y] (the start point the person
 *            chose, world mm: the method puts its parts there, the building's own placement stays at the site origin) and each level carries its `guid`; the method should work on THESE levels, not the model's lowest
 *            The method then does what it does (open its own tab, ask its questions, place its parts) through its own add-on API.
 */
const list = new Map();
const listeners = new Set();
export const methods = () => [...list.values()];
export function onMethods(fn) { listeners.add(fn); return () => listeners.delete(fn); }
const changed = () => { for (const fn of [...listeners]) { try { fn(methods()); } catch (e) { /* a listener's failure never stops the others */ } } };
export function provideMethod(m) {
  list.set(m.id, m);
  changed();
  return () => { if (list.get(m.id) === m) { list.delete(m.id); changed(); } };
}
