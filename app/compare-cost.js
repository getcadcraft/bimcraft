/* SPDX-License-Identifier: Apache-2.0 */
/**
 * compare-cost.js — changed quantities and costs between two versions of a model (MW.1619). No DOM.
 *
 *   readSide(w, { sliced, alive }) → Promise<{ items, types: Map(express id → type name), units }> | null when alive() says stop
 *   unitsOf(w) → { length, area, volume }   how many m, m², m³ one of the file's units of each kind is
 *   compareCost(a, b, o) → the table. a = older side, b = newer side, each readSide()'s result (+ keyBase).
 *       o = { rows (price rows, [] = no price table), currency, tolerance (0.001), dupes [GlobalId], only (Set of GlobalIds), changed (Set of GlobalIds) }
 *     → { elements, groups, lines, unpriced, totals, priced, currency, noCost: '' | 'table' | 'units', unitsDiffer: ['area'…], units: { a, b }, dupes }
 *   A figure is { before, now, diff }: before / now are null where that side has no element (or the file states none); diff is now − before
 *   with a missing side as zero, and zero when smaller than the tolerance (costs: than half a cent).
 */
import { readElements, readElementsAsync } from './carbon-calc.js';
import { priceItems } from './cost5d.js';
import { lengthUnitMm, ids, val } from './ifc-util.js';
import { unitFactor } from './bim-export-data.js';

export const DIMS = Object.freeze(['volume', 'area', 'length', 'count']);
const tryIds = (api, mid, cls) => { try { return ids(api, mid, cls); } catch { return []; } };
const line = (w, id) => { try { return w.api.GetLine(w.mid, id, false); } catch { return null; } };

export function unitsOf(w) {
  const get = (id) => line(w, id);
  const length = lengthUnitMm(w.api, w.mid) / 1000;
  const factor = (kind, power) => { try { return unitFactor(w.api, w.mid, get, kind, power); } catch { return null; } };
  return { length, area: factor('AREAUNIT', 2) ?? length ** 2, volume: factor('VOLUMEUNIT', 3) ?? length ** 3 };
}

function typeNames(w) {
  const out = new Map(), names = new Map();
  for (const rid of tryIds(w.api, w.mid, 'IFCRELDEFINESBYTYPE')) {
    const r = line(w, rid), tid = r?.RelatingType?.value;
    if (!tid) continue;
    if (!names.has(tid)) names.set(tid, String(val(line(w, tid)?.Name) || ''));
    for (const h of r.RelatedObjects || []) out.set(h.value, names.get(tid));
  }
  return out;
}

export async function readSide(w, { sliced = true, alive = () => true } = {}) {
  const items = sliced ? await readElementsAsync(w, { alive }) : readElements(w);
  return items ? { items, types: typeNames(w), units: unitsOf(w) } : null;
}

const cents = (v) => Math.round(v * 100);
/** One element's figures: the parts repeat area and length (one per material layer), so those come once; volume adds up. */
function quantities(it) {
  const parts = it.parts || [];
  const vols = parts.map((p) => p.volume).filter(Number.isFinite);
  const firstOf = (f) => { const p = parts.find((x) => Number.isFinite(x[f])); return p ? p[f] : null; };
  return { volume: vols.length ? vols.reduce((s, v) => s + v, 0) : null, area: firstOf('area'), length: firstOf('length'), count: 1 };
}
const figure = (before, now, tol, comparable = true) => {
  let diff = null;
  if (comparable && (before !== null || now !== null)) { diff = (now ?? 0) - (before ?? 0); if (Math.abs(diff) < tol) diff = 0; }
  return { before, now, diff };
};
const moneyFigure = (bc, nc) => ({ before: bc === null ? null : bc / 100, now: nc === null ? null : nc / 100, diff: bc === null && nc === null ? null : ((nc ?? 0) - (bc ?? 0)) / 100 });
/** A sum of figures: a side nothing states stays null. */
function sumFigures(list, tol, comparable = true, round = null) {
  const add = (k) => { const v = list.map((f) => f?.[k]).filter((x) => x !== null && x !== undefined); if (!v.length) return null; return round ? v.reduce((s, x) => s + cents(x), 0) / 100 : v.reduce((s, x) => s + x, 0); };
  const before = add('before'), now = add('now');
  const out = figure(before, now, tol, comparable);
  if (round && out.diff !== null) out.diff = cents(out.diff) / 100;
  return out;
}
/** GlobalId → item; the ids used twice on one side. */
function byGuid(items) {
  const m = new Map(), dup = new Set();
  for (const it of items) { const g = it.guid; if (!g) continue; if (m.has(g)) dup.add(g); else m.set(g, it); }
  return { m, dup };
}

export function compareCost(a, b, { rows = [], currency = '', tolerance = 0.001, dupes = [], only = null, changed = null } = {}) {
  const ga = byGuid(a.items), gb = byGuid(b.items);
  const skip = new Set([...dupes, ...ga.dup, ...gb.dup].filter((g) => !only || only.has(g)));
  const unitsDiffer = ['length', 'area', 'volume'].filter((d) => Math.abs(a.units[d] - b.units[d]) > 1e-9 * Math.max(a.units[d], b.units[d]));
  const noCost = !rows.length ? 'table' : unitsDiffer.length ? 'units' : '';
  const priced = !noCost;
  const pick = (g) => [...g.m.values()].filter((it) => !skip.has(it.guid) && (!only || only.has(it.guid)));
  const itemsA = pick(ga), itemsB = pick(gb);
  const pa = priced ? priceItems(itemsA, rows) : null, pb = priced ? priceItems(itemsB, rows) : null;
  const perId = (p) => { const m = new Map(); for (const l of p?.lines || []) m.set(l.id, (m.get(l.id) || 0) + cents(l.cost)); return m; };
  const ca = perId(pa), cb = perId(pb);
  const am = new Map(itemsA.map((i) => [i.guid, i])), bm = new Map(itemsB.map((i) => [i.guid, i]));
  const elements = [];
  for (const guid of new Set([...am.keys(), ...bm.keys()])) {
    const x = am.get(guid), y = bm.get(guid), it = y || x;
    const qx = x ? quantities(x) : null, qy = y ? quantities(y) : null;
    const q = {};
    for (const d of DIMS) q[d] = figure(qx ? qx[d] : null, qy ? qy[d] : null, tolerance, !unitsDiffer.includes(d));
    const cost = priced ? moneyFigure(x && ca.has(x.id) ? ca.get(x.id) : null, y && cb.has(y.id) ? cb.get(y.id) : null) : null;
    const type = (y ? b.types.get(y.id) : '') || (x ? a.types.get(x.id) : '') || '';
    const differs = DIMS.some((d) => q[d].diff) || !!cost?.diff;
    const state = !x ? 'added' : !y ? 'removed' : changed?.has(guid) || differs ? 'changed' : 'same';
    elements.push({ guid, name: it.name || '', cls: it.cls, type, storey: it.storey || '', state, q, cost, idA: x ? x.id : null, idB: y ? y.id : null });
  }
  const byName = (x, y) => String(x).localeCompare(String(y), undefined, { numeric: true });
  elements.sort((x, y) => byName(x.cls, y.cls) || byName(x.type, y.type) || byName(x.name, y.name) || byName(x.guid, y.guid));
  const summed = (list) => {
    const q = {};
    for (const d of DIMS) q[d] = sumFigures(list.map((e) => e.q[d]), tolerance, !unitsDiffer.includes(d));
    const n = (s) => list.filter((e) => e.state === s).length;
    return { q, cost: priced ? sumFigures(list.map((e) => e.cost), 0.005, true, 'cents') : null, n: list.length, added: n('added'), removed: n('removed'), changed: n('changed'), same: n('same') };
  };
  const groupMap = new Map();
  for (const e of elements) { const k = e.cls + '\u0000' + e.type; if (!groupMap.has(k)) groupMap.set(k, []); groupMap.get(k).push(e); }
  const groups = [...groupMap].map(([key, list]) => ({ key, cls: list[0].cls, type: list[0].type, elements: list, ...summed(list) }));
  // by price line
  const lineMap = new Map(), rowById = new Map(rows.map((r) => [r.id, r]));
  const take = (p, side) => {
    for (const l of p?.lines || []) {
      let o = lineMap.get(l.price);
      if (!o) { const r = rowById.get(l.price); lineMap.set(l.price, (o = { price: l.price, name: r?.name || r?.match?.[0] || l.price, unit: l.unit, a: null, b: null, ca: null, cb: null })); }
      const q = side === 'a' ? 'a' : 'b', c = side === 'a' ? 'ca' : 'cb';
      o[q] = (o[q] ?? 0) + l.qty; o[c] = (o[c] ?? 0) + cents(l.cost);
    }
  };
  take(pa, 'a'); take(pb, 'b');
  const lines = [...lineMap.values()].map((o) => ({ price: o.price, name: o.name, unit: o.unit, qty: figure(o.a, o.b, tolerance), cost: moneyFigure(o.ca, o.cb) })).sort((x, y) => byName(x.price, y.price));
  // what no price line covers: the newer side's entry where an element has one on both
  const un = new Map();
  for (const [p, side] of [[pa, 'a'], [pb, 'b']]) {
    for (const u of p?.unpriced || []) {
      const k = u.guid + '\u0000' + (u.material || '') + '\u0000' + u.why;
      un.set(k, { guid: u.guid, name: u.name || '', cls: u.cls, material: u.material || '', why: u.why, side: un.has(k) ? 'both' : side });
    }
  }
  const unpriced = [...un.values()].sort((x, y) => byName(x.cls, y.cls) || byName(x.name, y.name));
  return { elements, groups, lines, unpriced, totals: summed(elements), priced, currency: priced ? currency : '', noCost, unitsDiffer, units: { a: a.units, b: b.units }, dupes: skip.size };
}
