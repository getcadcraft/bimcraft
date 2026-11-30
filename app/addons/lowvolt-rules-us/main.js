/* SPDX-License-Identifier: Apache-2.0 */
/**
 * main.js — a rule-pack side add-on of the Low-voltage calculation (0.12 EC.12.2). It is data: pack.json (format cadcraft-lowvolt-rules v1; never edit the
 * copy). Switched on, it puts the pack on the page for the calculation's "National rule packs" section to offer (lib/lowvolt rules.js reads
 * globalThis.ccLowvoltRules); switched off, it takes it away. No code of its own beyond that.
 */
export async function activate(api) {
  const pack = await (await fetch(api.url('pack.json'))).json();
  (globalThis.ccLowvoltRules ||= []).push(pack);
  dispatchEvent(new Event('cc-lowvolt-rules'));
  api.onDeactivate(() => {
    const at = (globalThis.ccLowvoltRules || []).indexOf(pack);
    if (at >= 0) globalThis.ccLowvoltRules.splice(at, 1);
    dispatchEvent(new Event('cc-lowvolt-rules'));
  });
}
