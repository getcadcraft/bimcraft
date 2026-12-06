/* SPDX-License-Identifier: Apache-2.0 */
/**
 * support-model.js — pipe supports in the open BimCraft model (0.13 FX.746, P4). Each support is ONE IfcDiscreteAccessory with its body (boxes as one
 * tessellated solid) and the property set CadCraft_PipeSupport. Everything here runs inside api.model.write(label, (w) => …) or api.model.read((w) => …).
 *
 *   PSET · writeSupport(w, { sup, run, guid? }) → { id, guid }      run = { guid, storey (GlobalId), points (storey plan mm, slope applied), od }
 *   readSupports(w) → [{ id, guid, run, s, type, params, on, mark, reactions, orphan, storey }]
 *   moveSupports(w, runs) → { moved, orphans }                         every support goes to its S on the run's line as it is now
 *   setReactions(w, id, obj) · removeSupports(w, ids)
 *
 * The function handed to model.write runs again on Redo: no clocks, no random numbers (GlobalIds come from the writer).
 */
import { ids } from '../../../ifc-util.js';
import { t } from './core.js';
import { atS, runLength, bodyOf, meshOf, marksFor } from './supports.js';

export const PSET = 'CadCraft_PipeSupport';
const PREDEFINED = { fixed: 'ANCHORPLATE', guide: 'BRACKET', sliding: 'SHOE', spring: 'USERDEFINED', hanger: 'USERDEFINED' };
const angleOf = (d) => (Math.hypot(d[0], d[1]) < 0.3 ? 0 : (Math.atan2(d[1], d[0]) * 180) / Math.PI);
const round = (v, n = 3) => Math.round(v * 10 ** n) / 10 ** n;

export function writeSupport(w, { sup, run, guid }) {
  const st = w.byGuid(run.storey) ?? w.productByGuid(run.storey) ?? ids(w.api, w.mid, 'IFCBUILDINGSTOREY')[0];
  if (!st) throw new Error(t('sup.err.no-storey'));
  const stLine = w.api.GetLine(w.mid, st, false);
  const at = atS(run.points, sup.s);
  const lp = w.placeAt(stLine.ObjectPlacement.value, at.p[0], at.p[1], at.p[2], angleOf(at.d));
  const mesh = meshOf(bodyOf(sup, { od: run.od }).boxes);
  const body = w.bodyItems({ type: 'mesh', positions: mesh.positions, indices: mesh.indices });
  const g = w.gid(guid);
  const name = w.L((sup.mark ? sup.mark + ' ' : '') + sup.type), tag = sup.mark ? w.L(sup.mark) : null, type = w.L('Pipe support ' + sup.type);   // i18n-ignore: the IFC ObjectType written into the file (file text, stays English)
  const id = w.v4 ? w.make('IFCDISCRETEACCESSORY', g, w.ownerHistory(), name, null, type, w.H(lp), null, tag, PREDEFINED[sup.type])
    : w.make('IFCDISCRETEACCESSORY', g, w.ownerHistory(), name, null, type, w.H(lp), null, tag);
  w.noteGuid(g, id);
  w.setShape(id, [w.rep('body', 'Body', body.type, body.items)]);
  w.contain(id, st);
  const rows = [['Run', 'IFCLABEL', run.guid], ['S', 'IFCREAL', round(sup.s)], ['Type', 'IFCLABEL', sup.type], ['Params', 'IFCTEXT', JSON.stringify(sup.params)], ['On', 'IFCLABEL', sup.on || ''], ['Mark', 'IFCLABEL', sup.mark || ''], ['Orphan', 'IFCLABEL', '']];
  if (sup.reactions) rows.push(['Reactions', 'IFCTEXT', JSON.stringify(sup.reactions)]);
  w.upsertPset(id, PSET, rows);
  return { id, guid: g };
}

const parse = (v, d) => { try { return JSON.parse(String(v)); } catch { return d; } };

export function readSupports(w) {
  const out = [];
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCDISCRETEACCESSORY'); } catch { return out; }
  for (const id of list) {
    const ps = w.readPset(id, PSET);
    if (!ps) continue;
    const sId = w.storeyOfId(id);
    out.push({ id, guid: w.guidOf(id), run: String(ps.Run || ''), s: Number(ps.S) || 0, type: String(ps.Type || ''), params: parse(ps.Params, {}), on: String(ps.On || ''), mark: String(ps.Mark || ''),
      reactions: ps.Reactions ? parse(ps.Reactions, null) : null, orphan: String(ps.Orphan || '') === 'yes', storey: sId ? w.guidOf(sId) : null });
  }
  return out;
}

/** Put every support at its S on its run's line as the run is now; one past the end is flagged `orphan`. runs: [{ guid, points }]. */
export function moveSupports(w, runs) {
  const by = new Map(runs.map((r) => [r.guid, r]));
  let moved = 0, orphans = 0;
  for (const sp of readSupports(w)) {
    const run = by.get(sp.run);
    if (!run) { if (!sp.orphan) { w.upsertPset(sp.id, PSET, [['Orphan', 'IFCLABEL', 'yes']]); } orphans++; continue; }
    const L = runLength(run.points);
    if (sp.s > L + 1) { w.upsertPset(sp.id, PSET, [['Orphan', 'IFCLABEL', 'yes']]); orphans++; continue; }
    const at = atS(run.points, sp.s), lp = w.api.GetLine(w.mid, sp.id, false).ObjectPlacement?.value;
    if (lp) w.movePlacement(lp, at.p[0], at.p[1], at.p[2], angleOf(at.d));
    if (sp.orphan) w.upsertPset(sp.id, PSET, [['Orphan', 'IFCLABEL', '']]);
    moved++;
  }
  return { moved, orphans };
}

export function setReactions(w, id, obj) { w.upsertPset(id, PSET, [['Reactions', 'IFCTEXT', JSON.stringify(obj)]]); }
export function removeSupports(w, list) { w.dropProduct(list); }

/**
 * Give every support its mark (S1, S2 …; same type, parameters, steel and pipe size = one mark): the pset's Mark, the element's Name and Tag.
 * runs: [{ guid, size }] so the pipe size takes part in the mark. → the supports with their marks.
 */
export function remark(w, runs = []) {
  const size = new Map(runs.map((r) => [r.guid, r.size || '']));
  const list = readSupports(w).sort((a, b) => (a.run < b.run ? -1 : a.run > b.run ? 1 : a.s - b.s));
  const marked = marksFor(list.map((x) => ({ ...x, pipe: size.get(x.run) || '' })));
  for (const m of marked) {
    if (m.mark === list.find((x) => x.id === m.id).mark) continue;
    w.upsertPset(m.id, PSET, [['Mark', 'IFCLABEL', m.mark]]);
    const l = w.touch(m.id); l.Name = w.L(m.mark + ' ' + m.type); l.Tag = w.L(m.mark); w.write(l);
  }
  return marked;
}
