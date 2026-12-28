/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/equip-weights.js (MW.1241): the weights of a piece of MEP equipment and the list of them. No DOM and no imports:
 * tools/bimcraft-test/equip-weights-test.mjs runs it in Node. All figures are KILOGRAMS (the file holds kg whatever the
 * model's units); pounds are converted at the field and the list only.
 *
 *   cleanWeight(v) → 0 … 1e6 kg, or null (not typed / not a weight). 0 is a typed weight (a fan holds no water).
 *   parseWeight(text, imperial) → kg | null (empty: take it away) | undefined (not a weight)
 *   showWeight(kg, imperial) → the number as shown, with thousands separators, at most 1 decimal, no unit
 *   operating(eq) → { dry, fill, curb, total, missing: ['dry' | 'fill' | 'curb'] }   total only when nothing is missing
 *   weightRows(eqs, levels, { small }) → { rows, levels, top, notWeighed, smallIds }
 *     eqs: [{ guid, tag, kind, storey, weights: { dry, fill, curb } }]   levels: [{ id, name, elev }]
 *     small(eq) → true for a small part (an air terminal, a fitting): with nothing typed it is only counted, not listed
 */
export const KG_PER_LB = 0.45359237;
export const WEIGHT_KEYS = ['dry', 'fill', 'curb'];
export const MAX_KG = 1e6;

export function cleanWeight(v) {
  if (v === null || v === undefined || typeof v === 'boolean') return null;
  if (typeof v === 'string' && !v.trim()) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= MAX_KG ? Math.round(n * 1e6) / 1e6 + 0 : null;
}

export function parseWeight(text, imperial = false) {
  let s = String(text ?? '').trim().toLowerCase();
  if (!s) return null;
  s = s.replace(imperial ? /\s*(lbs?|pounds?)$/ : /\s*kg$/, '').replace(/[\s\u00a0\u202f]/g, '');
  if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(s)) s = s.replace(/,/g, '');   // 1,010
  else s = s.replace(',', '.');   // 12,5
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(s)) return undefined;
  const kg = cleanWeight(imperial ? Number(s) * KG_PER_LB : Number(s));
  return kg === null ? undefined : kg;
}

/** The figure in the model's unit (no separators): for a field, and for the CSV. */
export const inUnit = (kg, imperial = false) => Math.round((imperial ? kg / KG_PER_LB : kg) * 10) / 10 + 0;
export const showWeight = (kg, imperial = false) => inUnit(kg, imperial).toLocaleString('en-US', { maximumFractionDigits: 1 });

export function operating(eq) {
  const w = eq?.weights || {};
  const out = { dry: cleanWeight(w.dry), fill: cleanWeight(w.fill), curb: cleanWeight(w.curb) };
  const missing = WEIGHT_KEYS.filter((k) => out[k] === null);
  return { ...out, total: missing.length ? null : Math.round((out.dry + out.fill + out.curb) * 1e6) / 1e6, missing };
}

const nat = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true });
/** A total line over some rows: the sum of the complete pieces, and how many of them are complete. */
function sum(rows) {
  const done = rows.filter((r) => r.total !== null);
  return { total: done.length ? Math.round(done.reduce((a, r) => a + r.total, 0) * 1e6) / 1e6 : null, done: done.length, of: rows.length };
}

export function weightRows(eqs, levels, { small = () => false } = {}) {
  const order = [...(levels || [])].sort((a, b) => (a.elev || 0) - (b.elev || 0) || nat(a.name, b.name));
  const at = new Map(order.map((l, i) => [l.id, i]));
  const rows = [], smallIds = [];
  for (const e of eqs || []) {
    const o = operating(e);
    if (o.missing.length === WEIGHT_KEYS.length && small(e)) { smallIds.push(e.guid); continue; }
    rows.push({ guid: e.guid, tag: String(e.tag || ''), kind: e.kind, storey: e.storey ?? null, level: order[at.get(e.storey)]?.name || '', ...o });
  }
  const pos = (r) => (at.has(r.storey) ? at.get(r.storey) : order.length);
  rows.sort((a, b) => pos(a) - pos(b) || nat(a.tag, b.tag) || nat(a.kind, b.kind) || nat(a.guid, b.guid));
  const totals = order.filter((l) => rows.some((r) => r.storey === l.id)).map((l) => ({ storey: l.id, name: l.name, ...sum(rows.filter((r) => r.storey === l.id)) }));
  // the highest level of the model (equipment stands on levels; it cannot be hosted on a roof element)
  const t = order[order.length - 1];
  const top = t ? { storey: t.id, name: t.name, ...sum(rows.filter((r) => r.storey === t.id)) } : null;
  return { rows, levels: totals, top, notWeighed: smallIds.length, smallIds };
}
