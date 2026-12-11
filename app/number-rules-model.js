/* SPDX-License-Identifier: Apache-2.0 */
/**
 * number-rules-model.js: the model side of Number by rule (MW.291; the rules themselves are number-rules.js).
 *   collect(ed, { cls, scope: 'model' | 'level' | 'selection', level (GlobalId), guids, pattern, orderProp })
 *        → { elements, taken: Set(marks of the class outside the scope), levels: [{ guid, name }], count }
 *        An element is { guid, id, cls, levelId, levelName, elevation, x, y (the level's own mm), typeName, sizeKey, tag, room, roomTo, grid, props }.
 *        Only what the pattern uses is read: rooms and grids and property values cost nothing for a pattern that leaves them out.
 *   marksOp(rows) → op for IfcEditor.modelChange: writes each row's mark to the element's Tag (the mark Properties, tags and the door and window
 *        schedules read), ONE undo step; nothing is written when nothing differs.
 *   readSavedRules(w) / saveRulesOp(rules): the named rules, kept on the project in the file (property set CadCraft_NumberRules, JSON text,
 *        Format 'cadcraft-numberrules 1'); optional, ignored by older builds, cleaned on load (number-rules.js cleanRules).
 */
import { ModelWriter, scaleT } from './model-write.js';
import { ids, val, inv4, apply4 } from './ifc-util.js';
import { op } from './model-ops.js';
import { readLevels } from './model-levels.js';
import { readDerived } from './model-slabs.js';
import { loopsOf } from './model-ops.js';
import { loopAt } from './model-rooms.js';
import { readGrids } from './model-grids.js';
import { parsePattern, nearestRooms, gridLabel, cleanRules } from './number-rules.js';

export const RULES_PSET = 'CadCraft_NumberRules', RULES_FORMAT = 'cadcraft-numberrules 1';
const fail = (key, fill = {}) => Object.assign(new Error(key), { key, fill });
const writerOf = (ed) => new ModelWriter(ed.W, ed.api, ed.mid);
const safeIds = (w, cls) => { try { return ids(w.api, w.mid, cls, true); } catch (e) { return []; } };

export function collect(ed, { cls = 'IFCDOOR', scope = 'model', level = '', guids = [], pattern = '', orderProp = '' } = {}) {
  const w = writerOf(ed);
  const pr = parsePattern(pattern).pieces;
  const needs = { room: pr.some((p) => p.kind === 'room' || p.kind === 'roomTo'), grid: pr.some((p) => p.kind === 'grid'), type: pr.some((p) => p.kind === 'type'), props: [...new Set([...pr.filter((p) => p.kind === 'prop').map((p) => p.field), ...(orderProp ? [orderProp] : [])])] };
  const levels = readLevels(w);
  const lv = new Map(levels.map((l) => [l.id, l]));
  const so = w.storeyOf(), rt = w.relTypeOf();
  const sel = new Set(guids);
  const rooms = new Map(), gridAxes = needs.grid ? readGrids(w).flatMap((g) => g.axes) : [];
  if (needs.room) {
    const sp = readDerived(w).spaces;
    for (const l of levels) {
      let loops = [];
      try { loops = loopsOf(ed, l.id)?.rooms || []; } catch (e) { loops = []; }
      rooms.set(l.id, sp.filter((s) => s.storey === l.id).map((s) => { const lp = loopAt(loops, s.seed); return lp ? { number: s.number, poly: lp.poly } : null; }).filter(Boolean));
    }
  }
  const Mi = new Map();
  const elements = [], taken = new Set();
  for (const id of safeIds(w, String(cls).toUpperCase())) {
    const line = w.api.GetLine(w.mid, id, false);
    if (!line) continue;
    const guid = val(line.GlobalId), tag = val(line.Tag) || '', st = so.get(id) ?? null, L = st !== null ? lv.get(st) : null;
    const inScope = scope === 'selection' ? sel.has(guid) : scope === 'level' ? !!L && L.guid === level : true;
    if (!inScope) { if (tag) taken.add(tag); continue; }
    const lp = line.ObjectPlacement?.value;
    const M = lp ? scaleT([...w.api.GetWorldTransformMatrix(w.mid, lp)], w.unitMm) : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    let plan = [M[12], M[13]];
    if (L) { if (!Mi.has(L.id)) Mi.set(L.id, inv4(w.storeyWorld(L.id))); const r = apply4(Mi.get(L.id), M[12], M[13], M[14]); plan = [r[0], r[1]]; }
    const type = rt.get(id)?.type;
    const tline = type ? w.api.GetLine(w.mid, type, false) : null;
    const typeName = val(tline?.Name) || val(line.ObjectType) || '';
    const wd = Number(val(line.OverallWidth)), ht = Number(val(line.OverallHeight));
    const e = { guid, id, cls: String(line.constructor?.name || cls).toUpperCase(), levelId: L ? L.guid : '', levelName: L ? L.name : '', elevation: L ? L.elevation : 0, x: plan[0], y: plan[1], typeName, sizeKey: Number.isFinite(wd) && Number.isFinite(ht) ? Math.round(wd * w.unitMm) + 'x' + Math.round(ht * w.unitMm) : '', tag, room: '', roomTo: '', grid: '', props: {} };
    if (needs.room && L) { const near = nearestRooms(plan, rooms.get(L.id) || []); e.room = near[0]?.number || ''; e.roomTo = near[1]?.number || ''; }
    if (needs.grid) e.grid = gridLabel([M[12], M[13]], gridAxes);
    for (const f of needs.props) { const i = f.lastIndexOf('.'), ps = w.readPset(id, f.slice(0, i)); const v = ps ? ps[f.slice(i + 1)] : null; e.props[f] = v === null || v === undefined ? '' : v; }
    elements.push(e);
  }
  return { elements, taken, levels: levels.map((l) => ({ guid: l.guid, name: l.name })), count: elements.length };
}

export function marksOp(rows) {
  const list = (rows || []).filter((r) => r && r.guid && r.changed !== false && String(r.mark ?? '') !== String(r.old ?? ''));
  return op((w) => {
    const done = [];
    for (const r of list) {
      const id = w.productByGuid(r.guid);
      if (id === null || id === undefined) continue;
      const l = w.touch(id);
      l.Tag = r.mark === '' ? null : w.T('IFCIDENTIFIER', String(r.mark));
      w.write(l);
      done.push(id);
    }
    if (!done.length) throw fail('nr.err.nothing');
    return { id: done[0], ids: done, made: new Map() };
  });
}

function projectId(w) { const v = ids(w.api, w.mid, 'IFCPROJECT'); return v.length ? v[0] : null; }
export function readSavedRules(w) {
  const pid = projectId(w);
  if (pid === null) return [];
  const ps = w.readPset(pid, RULES_PSET);
  return ps && ps.Rules ? cleanRules(String(ps.Rules)) : [];
}
export function saveRulesOp(rules) {
  const list = cleanRules(rules);
  const json = JSON.stringify({ format: 'cadcraft-numberrules', version: 1, rules: list });
  return op((w) => {
    const pid = projectId(w);
    if (pid === null) throw fail('nr.err.noproject');
    w.upsertPset(pid, RULES_PSET, [['Rules', 'IFCTEXT', json], ['Format', 'IFCLABEL', RULES_FORMAT]]);
    return { id: pid, ids: [pid], made: new Map(), rules: list };
  });
}
