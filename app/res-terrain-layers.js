/* SPDX-License-Identifier: Apache-2.0 */
/**
 * res-terrain-layers.js: ground types made of layers (MW.1535). No DOM.
 *
 * A type is { name, layers: [{ name, material (a project material's id, '' = none), t (mm) | null (the rest) }] } from the top; the last
 * layer always reaches the underside. The named types are kept with the project (IfcProject, CadCraft_GroundTypes.Types as JSON); the
 * ground element carries its own as an IfcMaterialLayerSet (one IfcMaterialLayer per row, Category 'Rest' for the rest) named after the
 * type, and CadCraft_Terrain.GroundType keeps the name. A file without either has the starter type: one layer "Ground".
 *
 *   readTypes(w) → [type]                       the project's types, the starter first when the project has none
 *   readElementLayers(w, id) → [layer] | null   the layers of the element's layer set
 *   typeProblem(type) → null | 'name' | 'none' | 'thick'
 *   fitProblem(type, trn) → null | 'fit'        the layers inside a constant thickness
 *   saveType(w, type) · writeLayerSet(w, id, type, restMm)
 */
import { ids, val, deleteLine } from './ifc-util.js';
import { round } from './model-write.js';
import { readMaterials, writeMaterials } from './project-materials.js';
import { t as tr } from './i18n.js';

export const TYPES_PSET = 'CadCraft_GroundTypes';
export const starterType = () => ({ name: 'Ground', layers: [{ name: 'Ground', material: '', t: null }] });   // i18n-ignore: the starter type's name, kept in the file
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
export const clean = (type) => ({ name: String(type?.name || '').trim().slice(0, 60), layers: (type?.layers || []).slice(0, 20).map((l) => ({ name: String(l.name || '').trim().slice(0, 60), material: String(l.material || ''), t: Number(l.t) > 0 ? Number(l.t) : null })) });
export function readTypes(w) {
  let list = [];
  try { list = JSON.parse(w.readPset(project(w), TYPES_PSET)?.Types || '[]').map(clean).filter((x) => x.name && x.layers.length); } catch (e) { list = []; }
  return list.length ? list : [starterType()];
}
export function typeProblem(type) {
  if (!type.name) return 'name';
  if (!type.layers.length) return 'none';
  return type.layers.some((l, i) => i < type.layers.length - 1 && !(l.t > 0)) || type.layers.some((l) => l.t !== null && !(l.t > 0)) ? 'thick' : null;
}
/** With Body = Constant thickness: the layers above the last must leave room for it, and a last layer of its own thickness must fit too. */
export function fitProblem(type, { baseMode, thickness }) {
  if (baseMode !== 'thickness' || type.layers.length < 2) return null;
  const above = type.layers.slice(0, -1).reduce((s, l) => s + l.t, 0), last = type.layers[type.layers.length - 1].t;
  return above >= thickness - 0.01 || above + (last || 0) > thickness + 0.01 ? 'fit' : null;
}
export function saveType(w, type, old = null) {
  const list = readTypes(w), t2 = clean(type);
  const i = list.findIndex((x) => x.name === (old || t2.name));
  if (i >= 0) list[i] = t2; else list.push(t2);
  w.upsertPset(project(w), TYPES_PSET, [['Types', 'IFCTEXT', JSON.stringify(list)]]);
}
function materialId(w, name) {
  if (!name) return '';
  let list = [];
  try { list = readMaterials(w); } catch (e) { return ''; }
  return list.find((m) => m.name === name || m.legacyName === name)?.id || '';
}
export function readElementLayers(w, id) {
  const rel = w.materialRel(id);
  if (!rel?.def) return null;
  const set = w.api.GetLine(w.mid, rel.def, false);
  if (!set?.MaterialLayers) return null;
  return set.MaterialLayers.map((h) => {
    const l = w.api.GetLine(w.mid, h.value, false);
    const m = l.Material ? w.api.GetLine(w.mid, l.Material.value, false) : null;
    const rest = val(l.Category) === 'Rest';
    return { name: val(l.Name) || '', material: materialId(w, m ? val(m.Name) : ''), t: rest ? null : Number(val(l.LayerThickness)) * w.unitMm };
  });
}
function materialEntityFor(w, layer) {
  let name = layer.name || tr('res.terrain'), list = [];
  if (layer.material) {
    try { list = readMaterials(w); } catch (e) { list = []; }
    const m = list.find((x) => x.id === layer.material);
    if (m) { name = m.name; writeMaterials(w, list); }
  }
  for (const id of ids(w.api, w.mid, 'IFCMATERIAL')) if (val(w.api.GetLine(w.mid, id, false).Name) === name) return id;
  return w.make('IFCMATERIAL', w.L(name), ...(w.v4 ? [null, null] : []));
}
/** The set this ground had before and its layers (materials stay: they are the project's). */
function dropSet(w, id) {
  const old = w.api.GetLine(w.mid, id, false);
  if (!old?.MaterialLayers) return;
  for (const line of [id, ...old.MaterialLayers.map((h) => h.value)]) { w.touch(line); deleteLine(w.api, w.mid, line); }
}
export function writeLayerSet(w, id, type, restMm) {
  const layers = type.layers.map((l) => w.make('IFCMATERIALLAYER', w.H(materialEntityFor(w, l)), round(w.u(l.t ?? Math.max(1, restMm))), null, w.L(l.name), null, l.t === null ? w.L('Rest') : null, null));
  const set = w.make('IFCMATERIALLAYERSET', layers.map((x) => w.H(x)), w.L(type.name), null);
  const rel = w.materialRel(id);
  if (rel) {
    const r = w.touch(rel.rel);
    r.RelatingMaterial = w.H(set);
    w.write(r);
    if (rel.def) dropSet(w, rel.def);
  } else w.associateMaterial(id, set);
}
