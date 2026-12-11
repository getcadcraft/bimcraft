/* SPDX-License-Identifier: Apache-2.0 */
/**
 * engineering.js — the Plant panel's engineering checks (0.8 Track CH, CH.9 / CH.11 / CH.12 / CH.16 / CH.17; rule 41): the vessel, pipe stress, relief, consequence and hazardous-area
 * calculators of lib/process in the Plant panel, with what only BimCraft can do with their results:
 *   - a vessel calculator result → "Add the vessel to the equipment table" (a vertical or horizontal vessel of the Plant equipment, sized from the calculator);
 *   - the pipe stress calculator → "Use a pipe run of the model" (the run's points and size fill the input; B31.3 screening of the run as routed);
 *   - the consequence and area calculators → "Put the zones in the model": each zone becomes a closed solid (an IfcBuildingElementProxy) in the open model, one undo step;
 *     zone extents in the model's units come from the calculators' metres.
 * Every result says it is not engineer-reviewed (owner 2026-10-29; O7). Pieces: zoneEquip (a zone as placeEquipment's `equip`), pickRun (a model run → pipe stress input),
 * vesselItem (calculator result → table row), mountEngineering (the DOM).
 */
import { mountCalc } from '../../../process/calc-ui.js';
import * as CALC from '../../../process/calc.js';
import { volumeMesh, volumesOf } from '../../../process/safety/zones.js';
import { toStress, cleanSupport, TYPES } from './supports.js';

export const IDS = ['vessel', 'pipestress', 'relief', 'consequence', 'area', 'bell', 'vessel2', 'pumptrip', 'pipestress2', 'relief2', 'blast', 'heavygas', 'packs', 'fittingk', 'compressor', 'npsh', 'network'];   // chem-draw_PART_4 added the round-4 engines (lib/process/calc4.js)
const registry = { list: () => CALC.list().filter((c) => IDS.includes(c.id)), get: CALC.get, run: CALC.run, toCsv: CALC.toCsv, pickerOf: CALC.pickerOf };

/** The panel's words (calc.*, eng.*) are the add-on's language keys, lang/en.json and the other languages (CH.32, chem-finish-11: the English that lived here as
 *  bare strings moved there). A key with no word anywhere shows as the key, which the language checks catch. */
export const wordsOf = (t) => (k, v) => { const r = typeof t === 'function' ? t(k, v) : k; return r == null ? k : r; };

/** A zone volume (metres) as the `equip` placeEquipment takes: a closed solid in millimetres at the site's own coordinates, no nozzles. */
export function zoneEquip(vol) {
  const m = volumeMesh(vol, { sides: 24 });
  return { type: 'zone', params: {}, ifc: { cls: 'IFCBUILDINGELEMENTPROXY', predefined: 'USERDEFINED' }, mesh: { verts: m.verts.map(([x, y, z]) => [x * 1000, y * 1000, z * 1000]), tris: m.tris }, nozzles: [], capacityM3: null, bbox: null };
}
/**
 * A pipe run of the model ({ points mm, size, tag, guid }) → the pipe stress input fields to merge: points (3-D, mm), size and supports.
 * `supports` (0.13 FX.746) = the model's pipe supports as [{ run (GlobalId), s, type, params, guid }]: the run with the most of them is taken and they
 * go in as the restraints ({ s, type anchor|rest|guide|spring, k?, mu? }); with none the run has two end anchors, as before.
 * `load` (FX.809) = { contentsRho kg/m3, insulationKgPerM kg/m } from the supports' settings: the contents and insulation weigh on the supports, so they go into the stress input too.
 * → { tag, guid, merge, picked: [support guids in the order of merge.supports] }
 */
export function pickRun(runs, supports = [], load = null) {
  const ok = (runs || []).filter((x) => x && Array.isArray(x.points) && x.points.length >= 2 && x.kind !== 'duct');
  const count = (r) => (supports || []).filter((q) => q.run === r.guid && !q.orphan).length;
  const r = ok.sort((a, b) => count(b) - count(a) || b.points.length - a.points.length)[0];
  if (!r) return null;
  const pts = r.points.map((p) => [Number(p[0]) || 0, Number(p[1]) || 0, Number(p[2]) || 0]);
  const len = pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]) : 0), 0);
  const mine = (supports || []).filter((q) => q.run === r.guid && !q.orphan).sort((a, b) => a.s - b.s);
  // FX.855: a run held only by shared hangers keeps its two end anchors (nothing else would hold it along its axis). Their ids start 'hanger:' so nothing is written to them.
  if (mine.length && mine.every((q) => q.hanger)) {
    if (mine[0].s > 1) mine.unshift({ guid: 'hanger:end0', run: r.guid, s: 0, type: 'fixed', params: {} });
    if (mine[mine.length - 1].s < len - 1) mine.push({ guid: 'hanger:end1', run: r.guid, s: len, type: 'fixed', params: {} });
  }
  const stress = mine.length ? toStress(mine.map((q) => ({ ...q, params: cleanSupport(q)?.params || {}, type: q.type })).filter((q) => TYPES.includes(q.type))) : [{ s: 0, type: 'anchor' }, { s: len, type: 'anchor' }];
  return { tag: r.tag || r.guid || 'run', guid: r.guid || '', picked: mine.map((q) => q.guid), merge: { points: pts, size: String(r.size || '4'), supports: stress, ...(load ? { contentsRho: Math.max(0, Number(load.contentsRho) || 0), insulationKgPerM: Math.max(0, Number(load.insulationKgPerM) || 0) } : {}) } };
}
/** A pipe stress result + the supports it was run with → the reactions each support got: [{ guid, weight [6], thermal [6], lifted }] (N and N·mm, on the pipe). */
export function reactionsOf(result, picked) {
  if (!result || !Array.isArray(result.supportNodes) || !result.reactions || !Array.isArray(picked) || result.supportNodes.length !== picked.length) return null;
  return picked.map((guid, i) => {
    const node = result.supportNodes[i], w = node && result.reactions.weight ? result.reactions.weight[node] : null, t = node && result.reactions.thermal ? result.reactions.thermal[node] : null;
    return { guid, node, weight: w || [0, 0, 0, 0, 0, 0], thermal: t || [0, 0, 0, 0, 0, 0], lifted: !!node && !w };
  });
}
/** The vessel calculator's result → a row for the equipment table: { type, params } from its `plant.*` lines. */
export function vesselItem(result, tag = 'V-101') {
  if (!result || !Array.isArray(result.lines)) return null;
  const get = (k) => result.lines.find((l) => l.k === k)?.v;
  const type = get('plant.type'); if (type !== 'vessel-v' && type !== 'vessel-h') return null;
  const params = {}; for (const k of ['d', 'h', 'len', 'leg']) { const v = get('plant.params.' + k); if (v !== undefined) params[k] = Number(v); }
  return { type, tag, params };
}

/** The vessel body calculator's input → a row for the equipment table: a vertical vessel whose outline is the calculator's (type 'vessel-profile'). */
export function vessel2Item(input, tag = 'V-102') {
  const b = input && input.body; if (!b || !(Number(b.D) > 0) || !(Number(b.Ltt) > 0)) return null;
  const head = b.head && /hemi/.test(b.head.type) ? 'hemi' : b.head && /tori/.test(b.head.type) ? 'tori' : 'ellip', params = { d: Number(b.D), h: Number(b.Ltt), head };
  if (head === 'tori') { params.crownR = Number(b.head.crownR) || 0; params.knuckleR = Number(b.head.knuckleR) || 0; }
  return { type: 'vessel-profile', tag, params };
}

/** @param ctx { api, t, runs() → model pipe runs, addEquipment(item), writeZones(volumes) → count, say(text) } */
export function mountEngineering(el, ctx) {
  const t = wordsOf(ctx.t), d = el.ownerDocument;
  const body = d.createElement('div'); body.setAttribute('data-plant-engineering', '');
  const actions = [
    { id: 'vessel', label: t('eng.add'), show: (id, last) => id === 'vessel' && !!last, run: (last) => { const it = vesselItem(last); if (!it) throw new Error(t('eng.novessel')); ctx.addEquipment(it); return { say: t('eng.added', { tag: it.tag }) }; } },
    { id: 'body', label: t('eng.body'), show: (id) => id === 'vessel2', run: (last, cur) => { const it = vessel2Item(cur); if (!it) throw new Error(t('eng.nobody')); ctx.addEquipment(it); return { say: t('eng.added', { tag: it.tag }) }; } },
    { id: 'run', label: t('eng.run'), show: (id) => id === 'pipestress', run: () => { const p = pickRun(ctx.runs(), ctx.supports ? ctx.supports() : [], ctx.load ? ctx.load() : null); if (!p) throw new Error(t('eng.norun')); if (ctx.picked) ctx.picked(p); return { merge: p.merge, say: t(p.picked.length ? 'eng.filled.supports' : 'eng.filled', { tag: p.tag, n: p.picked.length }) }; } },
    { id: 'reactions', label: t('eng.reactions'), show: (id, last) => id === 'pipestress' && !!(last && Array.isArray(last.lines) && last.lines.some((l) => /^supportNodes\[/.test(l.k))), run: (last, cur) => { const n = ctx.writeReactions ? ctx.writeReactions(cur) : null; return { say: n === null ? t('eng.reactions.none') : t('eng.reactions.working', { n }) }; } },
    { id: 'zones', label: t('eng.zones'), show: (id, last) => (id === 'consequence' || id === 'area') && !!(last && last.zones && last.zones.length), run: (last) => {
      const vols = volumesOf(last && last.zones); if (!vols.length) throw new Error(t('eng.nozones'));
      const n = ctx.writeZones(vols); return { say: n === null ? t('eng.nowrite') : t('eng.placed', { n }) };
    } },
  ];
  const panel = mountCalc(body, { t, calc: registry, publish: ctx.publish || (() => {}), actions });
  el.append(body);
  return panel;
}
