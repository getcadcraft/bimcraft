/* SPDX-License-Identifier: Apache-2.0 */
/**
 * find-table-cells.js — the Material and Size cells of the Find table (MW.558). No DOM: tools/bimcraft-test/find-table-test.mjs runs it.
 * Nothing is written by hand: every size goes through the model operation Properties uses for it (changeWall, changeColumn, changeBeam,
 * changeDrawnFloor / changeDerived, changeOpening, setFamilyInstance / resizeFamilyElements), and a material through setMaterial, the
 * wall or floor type writers, or the element type's own material.
 *
 *   CELL_COLS                              'Material', 'Size.Height', 'Size.Thickness', 'Size.Width', 'Size.Depth'
 *   readCells(ed, guids) → Map guid → { size: { col: { mm, why } }, mat: { text, why, from: 'type' | 'own', peers: [guid] } }
 *   editCells(ed, edits, { units, scope, imported }) → { changes, same, skipped: [{ guid, column, value, reason }], ops, ask }   writes nothing
 *       scope: what to do with a value that belongs to a type other elements share: 'type' (all of them) | 'element' (the edited ones
 *       only); without it, `ask` = { n, what } comes back and there are no ops. imported (MU.3): the edits come from a spreadsheet, so a
 *       number without a unit is in `units`, the drawing's (typed on screen it is in the element's own).
 *   runOps(ed, ops, first) → { id, ids, journal, failed: [{ guid, column, value, reason }] }   inside one ed.modelChange: one undo step
 */
import { ModelWriter } from './model-write.js';
import { ids, val } from './ifc-util.js';
import { fmtLen, parseLen, getDisplayUnits, lenMark } from './model-units.js';
import { objectUnits, unitFmt } from './object-units.js';   // 0.13 MU.3: units per object
import { op, changeWall, changeWalls, changeOpening, changeDerived, saveWallAssembly } from './model-ops.js';
import { readWalls, wallType, typeAt, typeName } from './model-walls.js';
import { readOpenings } from './model-openings.js';
import { readColumns, changeColumn } from './model-columns.js';
import { readBeams, changeBeam } from './model-beams.js';
import { readDrawnFloors, changeDrawnFloor } from './model-floors.js';
import { readDerived } from './model-slabs.js';
import { setMaterial } from './model-relevel.js';
import { adoptedThickness } from './wall-adopt.js';
import { readFamilyElements, resizeFamilyElements, setFamilyInstance } from './family-ops.js';
import { familyFor } from './family-model.js';
import { elementType } from './element-types.js';
import { saveElementType } from './element-type-ops.js';
import { readAssemblies } from './wall-assemblies.js';
import { readMaterials, saveMaterial } from './project-materials.js';
import { isPinned } from './pin-core.js';

export const SIZE_COLS = ['Size.Height', 'Size.Thickness', 'Size.Width', 'Size.Depth'];
export const CELL_COLS = ['Material', ...SIZE_COLS];
const MAX = 100000;
const clean = (s, n = 200) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const cn = (l) => String(l?.constructor?.name || '');
const AXIS = { 'Size.Width': 'Width', 'Size.Depth': 'Depth', 'Size.Height': 'Height' };
const safe = (fn, or = []) => { try { return fn(); } catch (e) { return or; } };

/** Everything the model says about the asked elements. */
function survey(ed, guids) {
  const w = new ModelWriter(ed.W, ed.api, ed.mid), api = ed.api, mid = ed.mid;
  const line = (id) => safe(() => api.GetLine(mid, id, false), null);
  const list = (n, sub = false) => safe(() => [...ids(api, mid, n, sub)]);
  const byGuid = new Map();
  for (const id of list('IFCPRODUCT', true)) { const g = val(line(id)?.GlobalId); if (g) byGuid.set(String(g), id); }
  const own = new Map(), typeOf = new Map(), typeMat = new Map(), occ = new Map();
  for (const rid of list('IFCRELDEFINESBYTYPE')) {
    const r = line(rid), ty = r?.RelatingType?.value;
    if (!ty) continue;
    for (const h of r.RelatedObjects || []) { typeOf.set(h.value, ty); if (!occ.has(ty)) occ.set(ty, []); occ.get(ty).push(h.value); }
  }
  const types = new Set(typeOf.values());
  for (const rid of list('IFCRELASSOCIATESMATERIAL')) {
    const r = line(rid), m = r?.RelatingMaterial?.value;
    if (!m) continue;
    for (const h of r.RelatedObjects || []) { if (!own.has(h.value)) own.set(h.value, m); if (types.has(h.value)) typeMat.set(h.value, m); }
  }
  const names = (id, d = 0) => {
    const l = id && d < 5 ? line(id) : null;
    if (!l) return [];
    const n = cn(l);
    if (/LAYERSETUSAGE$/i.test(n)) return names(l.ForLayerSet?.value, d + 1);
    if (/LAYERSET$/i.test(n)) return (l.MaterialLayers || []).flatMap((h) => names(h.value, d + 1));
    if (/PROFILESETUSAGE$/i.test(n)) return names(l.ForProfileSet?.value, d + 1);
    if (/PROFILESET$/i.test(n)) return (l.MaterialProfiles || []).flatMap((h) => names(h.value, d + 1));
    if (/(LAYER|PROFILE|CONSTITUENT)$/i.test(n)) return names(l.Material?.value, d + 1);
    if (/CONSTITUENTSET$/i.test(n)) return (l.MaterialConstituents || []).flatMap((h) => names(h.value, d + 1));
    if (/LIST$/i.test(n)) return (l.Materials || []).flatMap((h) => names(h.value, d + 1));
    return [clean(val(l.Name))].filter(Boolean);
  };
  const walls = safe(() => readWalls(w));
  const kinds = new Map();
  const put = (kind, arr) => { for (const x of arr) if (!kinds.has(x.guid)) kinds.set(x.guid, { kind, x }); };
  put('wall', walls);
  put('column', safe(() => readColumns(w)));
  put('beam', safe(() => readBeams(w)));
  put('floor', safe(() => readDrawnFloors(w)));
  put('room-floor', safe(() => readDerived(w).floors));
  put('opening', safe(() => readOpenings(w, null, walls)).filter((o) => o.kind === 'door' || o.kind === 'window'));
  put('family', safe(() => readFamilyElements(w)));
  const fams = new Map();
  const famOf = (key) => { if (!fams.has(key)) fams.set(key, safe(() => familyFor(w, key), null)); return fams.get(key); };
  // the elements that share a type, listed once per type (a thousand chairs of one size read it once)
  const memo = new Map();
  const peersOf = (key, fn) => { if (!memo.has(key)) memo.set(key, fn()); return memo.get(key); };
  return { w, line, byGuid, own, typeOf, typeMat, occ, names, walls, kinds, famOf, peersOf, guids: new Set(guids) };
}

function sizesOf(s, guid, id) {
  const hit = s.kinds.get(guid), out = {};
  const set = (col, mm, why = '') => { out[col] = { mm: Number.isFinite(mm) ? mm : null, why }; };
  if (!hit) {   // not one of the building tools' own elements: said, never written
    const c = cn(s.line(id)).toUpperCase();
    if (/^IFCWALL/.test(c)) { set('Size.Height', null, 'noshape'); set('Size.Thickness', null, 'noshape'); }
    else if (/^IFCSLAB/.test(c)) set('Size.Thickness', null, 'noshape');
    else if (/^IFC(COLUMN|BEAM)/.test(c)) { set('Size.Width', null, 'noshape'); set('Size.Depth', null, 'noshape'); }
    else if (/^IFC(FURNI|SANITARY|BUILDINGELEMENTPROXY|LIGHTFIXTURE|DOOR|WINDOW)/.test(c)) for (const col of Object.keys(AXIS)) set(col, null, 'noshape');
    return out;
  }
  const { kind, x } = hit;
  if (kind === 'wall') {
    set('Size.Height', x.height);
    set('Size.Thickness', x.t, x.ts ? 'tapered' : String(x.typeKey).startsWith('wall-im-') ? '' : x.assembly?.custom ? 'custom' : '');
  } else if (kind === 'column' || kind === 'beam') {
    const locked = x.shape === 'steel' || x.shape === 'profile' ? 'section' : '';
    set('Size.Width', x.width, locked);
    set('Size.Depth', x.shape === 'round' ? x.width : x.depth, locked || (x.shape === 'round' ? 'round' : ''));
    if (kind === 'column') set('Size.Height', x.h, 'colheight');
  } else if (kind === 'floor' || kind === 'room-floor') set('Size.Thickness', x.thickness, x.typeKey ? 'floortype' : '');
  else if (kind === 'opening') {
    const stretch = x.library?.frame?.stretch;
    set('Size.Width', x.width, x.library && !(stretch || []).includes('x') ? 'library' : '');
    set('Size.Height', x.height, x.library && !(stretch || []).includes('z') ? 'library' : '');
  } else if (kind === 'family') {
    const fam = s.famOf(x.family);
    for (const [col, key] of Object.entries(AXIS)) {
      const p = fam?.params?.find((q) => q.key === key && q.kind === 'length');
      if (!p) { set(col, null, 'noshape'); continue; }
      const formula = p.formula !== undefined && p.formula !== null && p.formula !== '';
      set(col, Number((p.instance ? x.instance?.[key] : x.values?.[key]) ?? (formula ? NaN : p.value)), formula ? 'formula' : '');
    }
  }
  return out;
}

/** Where an element's material comes from, what it is called, and whether one typed name can replace it. */
function materialState(s, guid, id) {
  const hit = s.kinds.get(guid), mine = s.own.get(id), ty = s.typeOf.get(id);
  const def = mine ?? (ty ? s.typeMat.get(ty) : undefined);
  const list = def ? s.names(def) : [];
  const out = { text: clean([...new Set(list)].join(', ')), why: '', from: 'own', via: '', peers: [guid], typeId: ty ?? null };
  const c = cn(s.line(id)).toUpperCase();
  if (/^IFC(SPACE|OPENING|GRID|ANNOTATION|VIRTUAL|DISTRIBUTIONPORT|SITE|BUILDING$|BUILDINGSTOREY)/.test(c)) { out.why = 'nomaterial'; return out; }
  if (safe(() => isPinned(s.w, id), false)) { out.why = 'pinned'; return out; }
  if (hit?.kind === 'wall') {
    const layers = hit.x.assembly?.layers;
    if (layers) {
      if (layers.length !== 1 || layers[0].kind === 'cavity') { out.why = 'layers'; return out; }
      if (String(hit.x.typeKey).startsWith('wall-im-') || hit.x.ts) { out.why = 'layertype'; return out; }
      Object.assign(out, { from: 'type', via: 'wall', typeKey: hit.x.typeKey, peers: s.peersOf('wall|' + hit.x.typeKey, () => s.walls.filter((q) => q.typeKey === hit.x.typeKey).map((q) => q.guid)) });
      return out;
    }
  }
  if ((hit?.kind === 'floor' || hit?.kind === 'room-floor') && hit.x.typeKey) {
    const t = safe(() => elementType('floor', hit.x.typeKey, s.w), null);
    if (!t || t.layers.length !== 1) { out.why = 'layers'; return out; }
    const peers = s.peersOf('floor|' + hit.x.typeKey, () => [...s.kinds.values()].filter((q) => (q.kind === 'floor' || q.kind === 'room-floor') && q.x.typeKey === hit.x.typeKey).map((q) => q.x.guid));
    Object.assign(out, { from: 'type', via: 'floor', typeKey: hit.x.typeKey, peers });
    return out;
  }
  if (list.length > 1) { out.why = 'layers'; return out; }
  const kindOfDef = def ? cn(s.line(def)).toUpperCase() : '';
  if (/LAYERSET/.test(kindOfDef)) { out.why = 'layertype'; return out; }
  if (ty && def && (mine === undefined || /PROFILESETUSAGE$/.test(kindOfDef))) {
    const peers = s.peersOf(ty, () => (s.occ.get(ty) || []).map((i) => val(s.line(i)?.GlobalId)).filter(Boolean).map(String));
    Object.assign(out, { from: 'type', via: 'type', peers: peers.length ? peers : [guid] });
  }
  return out;
}

export function readCells(ed, guids) {
  const s = survey(ed, guids), out = new Map();
  for (const g of s.guids) {
    const id = s.byGuid.get(g);
    if (id === undefined) continue;
    out.set(g, { size: safe(() => sizesOf(s, g, id), {}), mat: safe(() => materialState(s, g, id), { text: '', why: 'nomaterial', from: 'own', peers: [g] }) });
  }
  return out;
}

/** A short stable key for a type made from another type and a material (the same edit again finds it). */
function hash(text) {
  let h = 2166136261;
  for (const c of new TextEncoder().encode(text)) h = Math.imul(h ^ c, 16777619) >>> 0;
  return h.toString(36);
}
const newMaterial = (name) => ({ id: 'material-tbl-' + hash(name.toLowerCase()) + '-' + Array.from(new TextEncoder().encode(name.slice(0, 24)), (b) => b.toString(16).padStart(2, '0')).join(''), name, legacyName: name, category: '', defaultThickness: 0, color: '#d8d3c4', fill: 'solid', fillColor: '#555555', notes: '' });

/** A wall or floor type of one layer with another material: the same record, or a copy under its own key and name. */
function retyped(s, kind, typeKey, material, inPlace) {
  const base = kind === 'wall' ? wallType(typeKey, s.w) : elementType(kind, typeKey, s.w);
  if (!base) return null;
  const layers = base.layers.map((l) => ({ ...l, mat: material.legacyName, materialId: material.id, kind: 'material', function: l.function || 'structure', core: true }));
  if (inPlace && base.custom && !base.starter) return { ...base, layers };
  const prefix = kind + '-tbl-', key = prefix + hash(typeKey + '|' + material.id);
  const have = readAssemblies(s.w, kind);
  const there = have.find((x) => x.key === key);
  if (there) return { ...there, layers };
  let stem = kind === 'wall' ? typeName(base) : base.name || typeKey;
  if (String(typeKey).startsWith(prefix)) stem = stem.replace(/\s*\([^()]*\)$/, '');
  const full = (n) => (stem.slice(0, 94 - material.name.slice(0, 40).length) + ' (' + material.name.slice(0, 40) + ')' + (n ? ' ' + n : '')).slice(0, 100);
  let name = full(0);
  for (let n = 2; have.some((x) => x.name.toLowerCase() === name.toLowerCase()); n++) name = full(n);
  return { ...base, key, name, layers };
}

/** The material of a type that is not made of layers (a column's or beam's profile, a family size): the type's, so every element of it. */
function typeMaterial(typeId, name, peers) {
  return op((w) => {
    const matId = w.material(name), rel = w.materialRel(typeId), def = rel?.def ? w.api.GetLine(w.mid, rel.def, false) : null;
    if (def && /PROFILESET$/i.test(cn(def))) {
      for (const h of def.MaterialProfiles || []) { const l = w.touch(h.value); l.Material = w.H(matId); w.write(l); }
    } else if (rel) { const l = w.touch(rel.rel); l.RelatingMaterial = w.H(matId); w.write(l); }
    else w.associateMaterial(typeId, matId);
    const list = peers.map((g) => w.productByGuid(g)).filter(Boolean);
    return { id: list[0] ?? typeId, ids: list };
  });
}

export function editCells(ed, edits, { units = getDisplayUnits(), scope = null, imported = false } = {}) {
  const s = survey(ed, edits.map((e) => e.guid));
  const out = { changes: [], same: 0, skipped: [], ops: [], ask: null };
  // 0.13 MU.3: a size is written in the element's own units, and read in them when typed on screen; a spreadsheet's bare number
  // is in the drawing's (the file may be from before the element had units). Names of sizes stay in the drawing's
  const own = objectUnits(new ModelWriter(ed.W, ed.api, ed.mid)).byGuid;
  const unitsFor = (guid) => (imported ? units : own.get(guid) || units), fmtFor = (guid) => unitFmt(own.get(guid), units, (mm) => fmtLen(mm, units));
  // not a change: the cell still holds the rounded figure of what is there, as the screen shows it or a table that mixes units
  // writes it (every size marked). Only a drawing with element units writes such a table: elsewhere a marked figure is a change
  const still = (text, guid, mm) => (imported && text === fmtLen(mm, units)) || (own.size > 0 && text === lenMark(mm, unitsFor(guid)));
  const skip = (e, reason) => out.skipped.push({ guid: e.guid, column: e.colId, value: String(e.value ?? ''), reason, name: e.name || '' });
  const change = (e, old, value) => { const c = { guid: e.guid, id: s.byGuid.get(e.guid), name: e.name || '', column: e.colId, old, value, note: '', cell: true }; out.changes.push(c); return c; };
  let asks = 0, askWhat = '';
  const needScope = (n, what) => { if (scope) return false; asks = Math.max(asks, n); askWhat = askWhat && askWhat !== what ? 'both' : what; return true; };
  const add = (fn, cells) => out.ops.push({ fn, cells });
  /** Edits that change one shared thing: all the same value, or none of them is written. */
  const shared = new Map();
  const share = (key, value, e, old, build) => {
    if (!shared.has(key)) shared.set(key, { values: new Set(), items: [], build });
    const g = shared.get(key);
    g.values.add(value);
    g.items.push({ e, old });
  };

  const latest = new Map();   // the last edit of a cell wins
  for (const e of edits) latest.set(e.guid + '\n' + e.colId, e);
  const sizes = [], mats = [];
  for (const e of latest.values()) {
    const id = s.byGuid.get(e.guid);
    if (id === undefined) { skip(e, 'nomodel'); continue; }
    (e.colId === 'Material' ? mats : sizes).push({ e, id });
  }

  // ---- sizes: checked cell by cell, then written element by element
  const byElement = new Map(), thickened = new Map();
  for (const { e, id } of sizes) {
    const cell = sizesOf(s, e.guid, id)[e.colId], text = String(e.value ?? '').trim();
    const now = cell && cell.mm !== null ? fmtFor(e.guid)(cell.mm) : '';
    if (text === now || (now && still(text, e.guid, cell.mm))) { out.same++; continue; }
    if (!cell) { skip(e, 'nosize'); continue; }
    if (cell.why) { skip(e, cell.why); continue; }
    const mm = text ? parseLen(text, unitsFor(e.guid), { math: false }) : NaN;
    if (!Number.isFinite(mm)) { skip(e, 'length'); continue; }
    const kind = s.kinds.get(e.guid)?.kind;
    const min = kind === 'opening' || (kind === 'wall' && e.colId === 'Size.Height') ? 100 : 10;
    if (mm < min) { skip(e, mm <= 0 ? 'zero' : 'small'); continue; }
    if (mm > MAX) { skip(e, 'big'); continue; }
    if (cell.mm !== null && Math.abs(mm - cell.mm) < 0.05) { out.same++; continue; }
    if (!byElement.has(e.guid)) byElement.set(e.guid, []);
    byElement.get(e.guid).push({ e, mm, old: now, value: fmtFor(e.guid)(mm) });
  }
  for (const [guid, list] of byElement) {
    const { kind, x } = s.kinds.get(guid);
    const cells = () => list.map((c) => change(c.e, c.old, c.value));
    if (kind === 'wall') {
      for (const c of list) {
        if (c.e.colId === 'Size.Height') {
          add(changeWall(guid, x.topLevel ? { topOffset: x.topOffset + (c.mm - x.height) } : { height: c.mm }), [change(c.e, c.old, c.value)]);
        } else if (String(x.typeKey).startsWith('wall-im-')) add(adoptedThickness(guid, c.mm), [change(c.e, c.old, c.value)]);
        else {
          const key = typeAt(x.typeKey, c.mm);
          if (!key) { skip(c.e, 'thin'); continue; }
          const peers = s.walls.filter((q) => q.typeKey === x.typeKey).map((q) => q.guid);
          if (peers.length > 1 && needScope(peers.length, 'thickness')) continue;
          thickened.set(guid, key);
          if (scope === 'type' && peers.length > 1) share('thick|' + x.typeKey, key, c.e, c.old, () => ({ fn: changeWalls(peers, { typeKey: key }), peers }));
          else add(changeWall(guid, { typeKey: key }), [change(c.e, c.old, c.value)]);
        }
      }
    } else if (kind === 'column' || kind === 'beam') {
      const ch = {};
      for (const c of list) ch[c.e.colId === 'Size.Width' ? 'width' : 'depth'] = c.mm;
      if (x.shape === 'round') ch.depth = ch.width;
      add((kind === 'column' ? changeColumn : changeBeam)(guid, ch), cells());
    } else if (kind === 'floor') add(changeDrawnFloor(guid, { thickness: list[0].mm }), cells());
    else if (kind === 'room-floor') add(changeDerived([guid], { thickness: list[0].mm }), cells());
    else if (kind === 'opening') {
      const ch = {};
      for (const c of list) ch[c.e.colId === 'Size.Width' ? 'width' : 'height'] = c.mm;
      add(changeOpening(guid, { ...ch, sizeName: fmtLen(ch.width ?? x.width, units) + ' × ' + fmtLen(ch.height ?? x.height, units) }), cells());
    } else if (kind === 'family') {
      const fam = s.famOf(x.family), inst = {}, size = {}, instCells = [], sizeCells = [];
      for (const c of list) {
        const key = AXIS[c.e.colId], mine = fam.params.find((q) => q.key === key)?.instance;
        (mine ? inst : size)[key] = c.mm;
        (mine ? instCells : sizeCells).push(c);
      }
      if (instCells.length) add(setFamilyInstance([guid], inst), instCells.map((c) => change(c.e, c.old, c.value)));
      if (sizeCells.length) {
        const peers = [...s.kinds.values()].filter((q) => q.kind === 'family' && q.x.typeId === x.typeId).map((q) => q.x.guid);
        if (peers.length > 1 && needScope(peers.length, 'size')) continue;
        const values = { ...x.values, ...size };
        if (scope === 'type' && peers.length > 1) for (const c of sizeCells) share('size|' + x.typeId + '|' + c.e.colId, c.mm, c.e, c.old, () => ({ family: x.typeId, size, values: x.values, peers }));
        else for (const c of sizeCells) share('one|' + x.typeId + '|' + JSON.stringify(size), 0, c.e, c.old, () => ({ fnOf: (guids) => resizeFamilyElements(guids, values) }));
      }
    }
  }

  // ---- material
  if (mats.length) {
    const library = safe(() => readMaterials(s.w)), made = new Map();
    for (const { e, id } of mats) {
      const state = materialState(s, e.guid, id), typed = clean(e.value, 101);
      if (typed.toLowerCase() === state.text.toLowerCase()) { out.same++; continue; }
      if (state.why) { skip(e, state.why); continue; }
      if (!typed) { skip(e, 'empty'); continue; }
      let m = library.find((x) => x.name.toLowerCase() === typed.toLowerCase()) || made.get(typed.toLowerCase());
      if (typed.length > 100 || m?.category === 'Membrane') { skip(e, 'matname'); continue; }
      if (state.from === 'type' && state.peers.length > 1 && needScope(state.peers.length, 'material')) continue;
      if (!m) { m = newMaterial(typed); made.set(typed.toLowerCase(), m); }
      const all = scope === 'type' && state.peers.length > 1;
      if (state.via === 'wall' || state.via === 'floor') {
        const key = state.via === 'wall' ? thickened.get(e.guid) || state.typeKey : state.typeKey;
        share((all ? 'mat|' : 'matone|' + m.id + '|') + state.via + '|' + key, m.id, e, state.text, () => ({ kind: state.via, key, material: m, all }));
      } else if (state.from === 'type' && all) share('mat|type|' + state.typeId, m.id, e, state.text, () => ({ type: state.typeId, material: m, peers: state.peers }));
      else share('matown|' + m.id, m.id, e, state.text, () => ({ material: m, own: true }));
    }
    // the new materials first, in the same step
    const fresh = [...made.values()];
    if (fresh.length) out.ops.unshift({ fn: op((w) => { for (const m of fresh) if (!readMaterials(w).some((x) => x.id === m.id)) saveMaterial(w, m); return { id: null, ids: [] }; }), cells: [] });
  }

  const sizeOfType = new Map();   // family sizes: every column of one type goes into one new size
  for (const [key, g] of shared) {
    if (g.values.size > 1) { for (const { e } of g.items) skip(e, 'conflict'); continue; }
    const b = g.build();
    const cellsNow = () => g.items.map(({ e, old }) => change(e, old, e.colId === 'Material' ? b.material.name : fmtFor(e.guid)(parseLen(String(e.value).trim(), unitsFor(e.guid), { math: false }))));
    if (key.startsWith('thick|')) add(b.fn, cellsNow());
    else if (b.family !== undefined) {
      if (!sizeOfType.has(b.family)) sizeOfType.set(b.family, { values: { ...b.values }, peers: b.peers, cells: [] });
      const t = sizeOfType.get(b.family);
      Object.assign(t.values, b.size);
      t.cells.push(...cellsNow());
    } else if (b.fnOf) add(b.fnOf([...new Set(g.items.map(({ e }) => e.guid))]), cellsNow());
    else if (b.own) add(setMaterial({ guids: g.items.map(({ e }) => e.guid), material: b.material.id }), cellsNow());
    else if (b.type !== undefined) add(typeMaterial(b.type, b.material.name, b.peers), cellsNow());
    else {
      const recipe = retyped(s, b.kind, b.key, b.material, b.all);
      const guids = g.items.map(({ e }) => e.guid);
      if (!recipe) { for (const { e } of g.items) skip(e, 'layertype'); continue; }
      const whole = b.all ? [...new Set([...guids, ...(b.kind === 'wall' ? s.walls.filter((q) => q.typeKey === b.key).map((q) => q.guid) : [...s.kinds.values()].filter((q) => (q.kind === 'floor' || q.kind === 'room-floor') && q.x.typeKey === b.key).map((q) => q.x.guid))])] : guids;
      add((b.kind === 'wall' ? saveWallAssembly : saveElementType)(recipe, whole), cellsNow());
    }
  }
  for (const t of sizeOfType.values()) add(resizeFamilyElements(t.peers, t.values), t.cells);
  if (asks) { out.ask = { n: asks, what: askWhat }; out.ops = []; out.changes = []; }
  return out;
}

/** Two journals as one step (the first copy of a changed line is the one that counts). */
function joinJournals(a, b) {
  if (!a) return b; if (!b) return a;
  const before = new Map(a.before);
  for (const [id, line] of b.before) if (!before.has(id) && !a.created.includes(id)) before.set(id, line);
  return { created: [...a.created, ...b.created], before, retyped: [...(a.retyped || []), ...(b.retyped || [])] };
}

/** `first` (the plain property writes) and every cell operation as one change. A cell the model refuses is named; the others go in. */
export function runOps(ed, ops, first = null) {
  let journal = null, id = null, error = null;
  const made = [], failed = [];
  const run = (fn) => { const r = fn(ed); journal = joinJournals(journal, r.journal); id ??= r.id; made.push(...(r.ids || [])); };
  if (first) run(first);
  for (const o of ops) {
    try { run(o.fn); } catch (e) {
      error = error || e;
      const reason = String(e.key || e.message);
      for (const c of o.cells) failed.push({ guid: c.guid, column: c.column, value: c.value, name: c.name, reason: /^model\.pin\./.test(reason) ? 'pinned' : reason, fill: e.fill });
    }
  }
  if (!journal) throw Object.assign(error || Object.assign(new Error('sched.cell.err.none'), { key: 'sched.cell.err.none' }), { failed });
  return { id: id ?? null, ids: [...new Set(made)], journal, failed };
}
