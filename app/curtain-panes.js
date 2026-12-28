/* SPDX-License-Identifier: Apache-2.0 */
/**
 * curtain-panes.js — a type for each pane of a curtain system (MW.1634). No DOM, no IFC writing (model-curtain.js writes it):
 * bin/test-bimcraft.mjs --curtain-infill runs it in Node.
 *
 * A system may hold its own types (PaneTypes: [{ id, name, kind 'glass' | 'solid' | 'own', thickness (mm; 0 = the system's pane
 * thickness), material (a material's name; '' = glass for a glass type, aluminum for the others) }]) and a list saying which pane
 * takes which (Panes: [{ at: [u, v] (mm in the system's own plane), type: a type id | 'empty' }]). 'glass' and 'solid' are ready
 * made. A pane without an entry is the system's ordinary glass pane. A door or a window in a pane wins over its type.
 *
 *   cleanPaneTypes(value) / cleanPaneList(value)   untrusted text or list → bounded, unknown things dropped
 *   allTypes(own) → the two ready types, then the system's own
 *   panelTypes(c, layout, panels) → per panel of `panels`: the type object, { id: 'empty', kind: 'empty' }, or null (ordinary pane).
 *                                   `layout` is the uncut layout the entries' places are read in; `panels` may be the cut ones.
 *   glazed(type) → is it glass (null = the ordinary pane: yes)
 *   glassPlates(api, mid) → Set of the IfcPlate ids of curtain systems that are glass (energy, CityJSON, sun hours)
 *   SOLID_MARK: the ObjectType of a solid pane's IfcPlate
 */
import { paneAt } from './curtain-infill.js';
import { ids } from './ifc-util.js';

export const PANE_TYPES_MAX = 40, PANES_MAX = 2000, PANE_THICK_MAX = 500;
export const SOLID_MARK = 'SOLID_PANEL';
export const READY_TYPES = [{ id: 'glass', name: '', kind: 'glass', thickness: 0, material: '', ready: true }, { id: 'solid', name: '', kind: 'solid', thickness: 0, material: '', ready: true }];
const ID = /^p[0-9]{1,4}$/;

const listOf = (value) => {
  let list = value;
  if (typeof value === 'string') { if (value.length > 400000) return []; try { list = JSON.parse(value); } catch (e) { return []; } }
  return Array.isArray(list) ? list : [];
};
export function cleanPaneTypes(value) {
  const out = [], seen = new Set();
  for (const e of listOf(value)) {
    if (out.length >= PANE_TYPES_MAX) break;
    if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !ID.test(e.id) || seen.has(e.id)) continue;
    const name = typeof e.name === 'string' ? e.name.trim().slice(0, 60) : '';
    if (!name) continue;
    seen.add(e.id);
    const t = Number(e.thickness);
    out.push({ id: e.id, name, kind: e.kind === 'glass' || e.kind === 'own' ? e.kind : 'solid', thickness: Number.isFinite(t) && t > 0 ? Math.min(PANE_THICK_MAX, t) : 0,
      material: typeof e.material === 'string' ? e.material.trim().slice(0, 100) : '' });
  }
  return out;
}
export function cleanPaneList(value) {
  const out = [];
  for (const e of listOf(value)) {
    if (out.length >= PANES_MAX) break;
    if (!e || typeof e !== 'object' || !Array.isArray(e.at) || typeof e.type !== 'string') continue;
    const at = [e.at[0], e.at[1]];
    if (!at.every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e7)) continue;
    if (e.type !== 'empty' && e.type !== 'solid' && e.type !== 'glass' && !ID.test(e.type)) continue;
    out.push({ at, type: e.type });
  }
  return out;
}
export const allTypes = (own = []) => [...READY_TYPES, ...own];
export const glazed = (type) => !type || type.kind === 'glass';

const centroid = (poly) => [poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length];
export function panelTypes(c, layout, panels) {
  if (!c.panes?.length) return panels.map(() => null);
  const types = new Map(allTypes(c.paneTypes).map((t) => [t.id, t])), by = new Map();
  types.set('empty', { id: 'empty', name: '', kind: 'empty' });
  for (const e of c.panes) { const p = paneAt(layout, e.at); if (p && !by.has(p) && types.has(e.type)) by.set(p, types.get(e.type)); }
  return panels.map((q) => { const p = paneAt(layout, centroid(q.glass)); return (p && by.get(p)) || null; });
}

/** The glass panes of curtain systems: plates of a system made here that are not marked solid and whose system has glass for a pane material. */
export function glassPlates(api, mid) {
  const out = new Set();
  try {
    const T = (n) => api.GetTypeCodeFromName(n);
    const each = (n, fn) => { for (const id of ids(api, mid, n)) fn(id, api.GetLine(mid, id, false)); };
    const value = (x) => x?.value ?? x;
    const material = new Map();   // system id → its PanelMaterial
    each('IFCRELDEFINESBYPROPERTIES', (_, r) => {
      const d = r?.RelatingPropertyDefinition?.value, set = d ? api.GetLine(mid, d, false) : null;
      if (value(set?.Name) !== 'CadCraft_CurtainSystem') return;
      let mat = '';
      for (const h of set.HasProperties || []) { const p = api.GetLine(mid, h.value, false); if (value(p?.Name) === 'PanelMaterial') mat = String(value(p.NominalValue) ?? ''); }
      for (const o of r.RelatedObjects || []) material.set(o.value, mat);
    });
    if (!material.size) return out;
    each('IFCRELAGGREGATES', (_, r) => {
      const mat = material.get(r?.RelatingObject?.value);
      if (mat === undefined || (mat && mat !== '-' && !/glass|glaz/i.test(mat))) return;
      for (const h of r.RelatedObjects || []) {
        const l = api.GetLine(mid, h.value, false);
        if (l && l.type === T('IFCPLATE') && value(l.ObjectType) !== SOLID_MARK) out.add(h.value);
      }
    });
  } catch (e) { console.error(e); }
  return out;
}
