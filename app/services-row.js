/* SPDX-License-Identifier: Apache-2.0 */
/**
 * services-row.js — the row a saved 3D view keeps for the Services view (MW.1704): "<storey GlobalId or all>|<hidden system names>".
 * No imports: views-bim.js, kind-template-store.js and services-view.js read it.
 */
const enc = (s) => encodeURIComponent(s);
export function encodeServices(spec) {
  if (!spec) return '';
  return (spec.storey ? enc(spec.storey) : 'all') + '|' + (spec.hidden || []).map((n) => (n === '' ? '-' : enc(n).replace(/^-/, '%2D'))).join(';');
}
export function decodeServices(text) {
  const s = String(text || ''), at = s.indexOf('|');
  if (at < 1) return null;
  try {
    const storey = decodeURIComponent(s.slice(0, at));
    return { storey: storey === 'all' ? null : storey, hidden: s.slice(at + 1).split(';').filter(Boolean).map((n) => (n === '-' ? '' : decodeURIComponent(n))) };
  } catch (e) { return null; }
}
