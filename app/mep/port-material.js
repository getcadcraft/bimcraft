/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/port-material.js — the OPTIONAL pipe material a connection point names (FX.1078, piece 4). An equipment port (CadCraft_Port
 * `Material`, the equipment's `CadCraft_MepEquipment.PortMaterials` {port name: material}) or a family connector
 * (CadCraft_Connector `Material`) may say which pipe a run started there is made of: any material the pipe bar lists, a person's own pipe
 * spec included (`spec:<id>`). Without it the run takes the system's usual material, as before. Older builds ignore the property.
 *   cleanMat(m) → the key when it is well formed, else ''        materialChoices(t, label) → [['', 'usual'], [key, name]…]
 *   applyMaterial(P, mat) → true when the bar's pipe options took it (material and its class; size kept when that material makes it)
 */
import { MATERIALS, CLASSES, DEFAULT_CLASS, sizesFor } from './pipes.js';

export const cleanMat = (m) => { const s = String(m ?? '').trim(); return /^[a-z0-9:_-]{1,64}$/i.test(s) ? s : ''; };
export function cleanPortMats(o) {
  const out = {};
  if (o && typeof o === 'object' && !Array.isArray(o)) for (const [k, v] of Object.entries(o)) { const m = cleanMat(v); if (m && String(k).length <= 60) out[String(k)] = m; }
  return out;
}
export const materialChoices = (t, label) => [['', t('mep.port.mat.usual')], ...MATERIALS.map((m) => [m, label(m)])];
export function applyMaterial(P, mat) {
  const m = cleanMat(mat);
  if (!m || !MATERIALS.includes(m)) return false;
  P.mat = m; P.cls = DEFAULT_CLASS[m] ?? (CLASSES[m] || [''])[0];
  return true;
}
export const sizesOf = (P) => sizesFor(P.mat, P.cls);
