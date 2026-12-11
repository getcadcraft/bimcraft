/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hanger-model.js — shared hangers in the open BimCraft model (FX.855). One hanger is an IfcElementAssembly (property set CadCraft_MepHanger) that
 * aggregates its parts: channel, rods, nuts, posts, base plates, clamps and clips as IfcDiscreteAccessory, anchors as IfcMechanicalFastener, each with
 * its own body. Everything runs inside api.model.write(label, (w) => …) or api.model.read((w) => …); no clocks, no random numbers (Redo runs it again).
 *
 *   writeHanger(w, { def, geom, guid? }) → { id, guid }
 *   readHangers(w) → [{ id, guid, def, orphan, geomKey, storey, parts: [ids] }]
 *   removeHangers(w, hangers) · flagOrphan(w, id, bool) · geomKey(geom, def)
 */
import { ids } from '../../../ifc-util.js';
import { t } from './core.js';
import { cleanDef, meshes } from './hanger-geom.js';

export const PSET = 'CadCraft_MepHanger';
const COLOR = { channel: [0.62, 0.65, 0.69], post: [0.62, 0.65, 0.69], plate: [0.55, 0.58, 0.62], rod: [0.45, 0.47, 0.50], nut: [0.40, 0.42, 0.45], anchor: [0.35, 0.36, 0.40], clamp: [0.30, 0.32, 0.36], clip: [0.30, 0.32, 0.36], spacer: [0.55, 0.58, 0.62] };
const r1 = (v) => Math.round(v * 10) / 10;

/** What the bodies depend on: unchanged means there is nothing to rewrite. */
export function geomKey(g, def) {
  return JSON.stringify([def.arr, def.channel.h, def.channel.b, def.channel.c, def.channel.t, def.rod.size, def.anchors, def.plateA, def.plateN, r1(g.O[0]), r1(g.O[1]), r1(g.angle), r1(g.zTop),
    g.channel && [r1(g.channel.v0), r1(g.channel.v1)], g.wallV !== undefined && r1(g.wallV), g.rods.map((r) => [r1(r.v), r1(r.z0), r1(r.z1)]), g.posts.map((p) => [r1(p.v), r1(p.z0), r1(p.z1)]), g.services.map((s) => [r1(s.v), r1(s.z), r1(s.hw), r1(s.hh)])]);
}

function product(w, type, guid, name, objectType, lp, mesh, color) {
  const g = w.gid(guid);
  const base = [g, w.ownerHistory(), w.L(name), null, w.L(objectType), w.H(lp), null, null];
  const id = type === 'IFCMECHANICALFASTENER'
    ? (w.v4 ? w.make(type, ...base, null, null, 'ANCHORBOLT') : w.make(type, ...base, null, null))
    : (w.v4 ? w.make(type, ...base, 'USERDEFINED') : w.make(type, ...base));
  w.noteGuid(g, id);
  const body = w.bodyItems({ type: 'mesh', positions: mesh.positions, indices: mesh.indices });
  const style = w.surfaceStyle('CadCraft hanger ' + color.join(' '), color);
  for (const item of body.items) w.styleItem(item, style);
  w.setShape(id, [w.rep('body', 'Body', body.type, body.items)]);
  return id;
}

export function writeHanger(w, { def, geom, guid }) {
  const st = w.byGuid(geom.storey) ?? w.productByGuid(geom.storey) ?? ids(w.api, w.mid, 'IFCBUILDINGSTOREY')[0];
  if (!st) throw new Error(t('sup.err.no-storey'));
  const parent = w.api.GetLine(w.mid, st, false).ObjectPlacement.value;
  const place = () => w.placeAt(parent, geom.O[0], geom.O[1], geom.zTop, geom.angle);
  const label = (def.mark ? def.mark + ' ' : '') + def.arr;
  const g = w.gid(guid);
  const base = [g, w.ownerHistory(), w.L(label), null, w.L('MEP hanger'), w.H(place()), null, def.mark ? w.L(def.mark) : null];   // i18n-ignore: the IFC ObjectType written into the file (file text, stays English)
  const id = w.make('IFCELEMENTASSEMBLY', ...base, 'NOTDEFINED', 'USERDEFINED');
  w.noteGuid(g, id);
  w.contain(id, st);
  const kids = meshes(geom, def).map((m) => product(w, m.role === 'anchor' ? 'IFCMECHANICALFASTENER' : 'IFCDISCRETEACCESSORY', null, m.role, 'MEP hanger ' + m.role, place(), m.mesh, COLOR[m.role]));   // i18n-ignore: file text
  w.make('IFCRELAGGREGATES', w.guid(), w.ownerHistory(), null, null, w.H(id), kids.map((k) => w.H(k)));
  w.upsertPset(id, PSET, [['Def', 'IFCTEXT', JSON.stringify(def)], ['Geometry', 'IFCTEXT', geomKey(geom, def)], ['Mark', 'IFCLABEL', def.mark || ''], ['Orphan', 'IFCLABEL', '']]);
  return { id, guid: g };
}

export function readHangers(w) {
  const out = [];
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCELEMENTASSEMBLY'); } catch { return out; }
  let kids = null;
  for (const id of list) {
    const ps = w.readPset(id, PSET);
    if (!ps) continue;
    let def = null;
    try { def = cleanDef(JSON.parse(String(ps.Def))); } catch { def = null; }
    if (!def) continue;
    if (!kids) { kids = new Map(); for (const rid of ids(w.api, w.mid, 'IFCRELAGGREGATES')) { const r = w.api.GetLine(w.mid, rid, false); kids.set(r.RelatingObject?.value, (r.RelatedObjects || []).map((h) => h.value)); } }
    def.mark = String(ps.Mark || '');
    const sId = w.storeyOfId(id);
    out.push({ id, guid: w.guidOf(id), def, orphan: String(ps.Orphan || '') === 'yes', geomKey: String(ps.Geometry || ''), storey: sId ? w.guidOf(sId) : null, parts: kids.get(id) || [] });
  }
  return out;
}

export function removeHangers(w, hangers) {
  const gone = hangers.flatMap((h) => [h.id, ...h.parts]);
  if (gone.length) w.dropProduct(gone);
}
export function flagOrphan(w, id, on) { w.upsertPset(id, PSET, [['Orphan', 'IFCLABEL', on ? 'yes' : '']]); }
export function setMark(w, h, mark) {
  w.upsertPset(h.id, PSET, [['Mark', 'IFCLABEL', mark]]);
  const l = w.touch(h.id); l.Name = w.L(mark + ' ' + h.def.arr); l.Tag = w.L(mark); w.write(l);
}
