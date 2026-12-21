/* SPDX-License-Identifier: Apache-2.0 */
/**
 * purchase-model.js — purchase data in the open model (0.12 SU.1813). No DOM: tools/bimcraft-test/purchase-test.mjs runs it in Node.
 *
 *   setPurchaseOp(guids, raw, keepOrderFor?) → op   write (or clear, with {}) CadCraft_Purchase on these elements: one undo step; the guids in keepOrderFor keep their own order fields (MW.1044)
 *   readPurchaseOf(w, id) → purchase | null
 *   purchaseEntries(w) → [{ ids, guid, name, maker, model, quantity, purchase, kind }]   every product the purchase list counts:
 *       Library placements (CadCraft_Placement: their Quantity), MEP equipment (CadCraft_MepEquipment; a manufacturer's family by its
 *       family's name), and anything else carrying CadCraft_Purchase. Elements with neither are not products and are left out.
 *       In-line valves and strainers (CadCraft_Valve, made again with their run): a manufacturer's family is a product whose
 *       purchase data is kept on the family (setFamilyPurchase in purchase-ui.js); a generic one is listed by kind and size, kind 'generic'.
 */
import { op } from './model-ops.js';
import { ids, val } from './ifc-util.js';
import { PURCHASE_PSET, PURCHASE_FIELDS, ORDER_FIELDS, cleanPurchase, purchaseRows, readPurchase } from './purchase.js';
import { familyById } from './mep/oem-families.js';

export function setPurchaseOp(guids, raw, keepOrderFor = []) {
  const { purchase, errors } = cleanPurchase(raw);
  if (errors.length) throw Object.assign(new Error(errors[0].key), { key: errors[0].key });
  const list = [...guids], keep = new Set((keepOrderFor || []).map(String));   // MW.1044: these keep the order data they already have; the typed one is theirs only who are picked
  return op((w) => {
    const out = [];
    let all = null;   // ModelWriter.byGuid knows the drawn classes only; a placed product may be any element class
    const find = (g) => {
      const hit = w.byGuid(g);
      if (hit) return hit;
      if (!all) { all = new Map(); let xs = []; try { xs = ids(w.api, w.mid, 'IFCELEMENT', true); } catch (e) { xs = []; } for (const id of xs) all.set(String(val(w.api.GetLine(w.mid, id, false)?.GlobalId) || ''), id); }
      return all.get(String(g)) || null;
    };
    for (const g of list) {
      const id = find(g);
      if (!id) continue;
      let p = purchase;
      if (keep.has(String(g))) { const had = readPurchase(w.readPset(id, PURCHASE_PSET)) || {}; p = { ...purchase }; for (const k of ORDER_FIELDS) { delete p[k]; if (had[k]) p[k] = had[k]; } }
      w.upsertPset(id, PURCHASE_PSET, purchaseRows(p));
      out.push(id);
    }
    return { id: out[0] ?? null, ids: out };
  });
}
const PURCHASE_KEYS = Object.fromEntries(Object.entries(PURCHASE_FIELDS).map(([k, [name]]) => [k, name]));
export function readPurchaseOf(w, id) { return readPurchase(w.readPset(id, PURCHASE_PSET)); }

export function purchaseEntries(w) {
  const out = [];
  const seen = new Set();
  const psetsByElement = new Map();
  for (const rid of ids(w.api, w.mid, 'IFCRELDEFINESBYPROPERTIES')) {
    const r = w.api.GetLine(w.mid, rid, false);
    const ps = r?.RelatingPropertyDefinition?.value;
    if (!ps) continue;
    const name = val(w.api.GetLine(w.mid, ps, false)?.Name) || '';
    if (!/^CadCraft_(Placement|MepEquipment|Purchase|Equipment|Valve)$/.test(name)) continue;
    for (const h of r.RelatedObjects || []) { if (!psetsByElement.has(h.value)) psetsByElement.set(h.value, new Set()); psetsByElement.get(h.value).add(name); }
  }
  for (const [id, names] of psetsByElement) {
    if (seen.has(id)) continue;
    if (names.has('CadCraft_Valve')) {
      const v = w.readPset(id, 'CadCraft_Valve') || {}, line = w.api.GetLine(w.mid, id, false);
      seen.add(id);
      const fam = v.Kind === 'oem' ? familyById(v.FamilyId) : null;
      if (v.Kind === 'oem') out.push({ ids: [id], guid: val(line?.GlobalId), name: String(v.Family || fam?.name || ''), maker: String(v.Maker || ''), model: String(v.Model || ''), quantity: 1, purchase: readPurchase(fam?.purchase ? Object.fromEntries(Object.entries(fam.purchase).map(([k, x]) => [PURCHASE_KEYS[k], x])) : null), kind: 'family', familyId: String(v.FamilyId || '') });
      else out.push({ ids: [id], guid: val(line?.GlobalId), name: '', valveKind: String(v.Kind || ''), size: String(v.Size || ''), maker: '', model: '', quantity: 1, purchase: null, kind: 'generic' });
      continue;
    }
    if (!names.has('CadCraft_Placement') && !names.has('CadCraft_MepEquipment') && !names.has(PURCHASE_PSET)) continue;
    seen.add(id);
    const line = w.api.GetLine(w.mid, id, false);
    if (!line) continue;
    const eq = w.readPset(id, 'CadCraft_Equipment') || {};
    const pl = names.has('CadCraft_Placement') ? w.readPset(id, 'CadCraft_Placement') || {} : {};
    out.push({ ids: [id], guid: val(line.GlobalId), name: eq.Name || val(line.Name) || '', maker: eq.Maker || '', model: eq.Model || '', quantity: Number(pl.Quantity) > 0 ? Number(pl.Quantity) : 1,
      purchase: readPurchase(w.readPset(id, PURCHASE_PSET)), kind: names.has('CadCraft_MepEquipment') ? 'mep' : names.has('CadCraft_Placement') ? 'library' : 'other' });
  }
  return out;
}
