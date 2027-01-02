/* SPDX-License-Identifier: Apache-2.0 */
/**
 * load-bearing.js (MW.314): the Load-bearing tick on walls, floors, slabs, columns and beams, a default on a type, and the
 * Structure switch of a view (Off, Fade others, Hide others). DOM-free.
 *
 * The tick is the standard common property (Pset_WallCommon.LoadBearing and its siblings). Makers keep writing their fixed value at
 * creation (walls no, the others yes), so files and exports do not change until someone ticks.
 *   A type default (project set CadCraft_LoadBearing, one row per class and type) is followed by the elements of the type until the
 *   element is changed by hand: a hand change sets the element's `Own` mark (CadCraft_LoadBearing.Own) only when it differs from
 *   the type's default; the standard property is kept in step so an export carries the value that shows.
 *   An element whose set has no LoadBearing (a model from another program) reads "not set" and counts as others.
 *
 *   loadBearingOf(w, id)  → { value: true | false | null, source: 'own' | 'type' | 'file' | 'unset', typeKey, kind }  (null: not for this class)
 *   setLoadBearing(guids, value)  → op (one undo step): true | false = own value, null = back to the type's default
 *   setTypeDefault(kind, typeKey, value) → op: true | false | null (no default); followers take it, the hand-set keep theirs
 *   structureSet(w) → Set of GlobalIds that carry load (doors, windows and openings follow their wall)
 *   structureMode(w, key) / setStructureMode(key, mode) → 'off' | 'fade' | 'hide' kept in the file per view key
 *   classifyStructure(items, set) → { structure: [guid], others: [guid] }
 *   applyStructure(scene, mode, set) → a NEW plan scene (the one given is not changed)
 */
import { op } from './model-ops.js';
import { ids, val, runNow } from './ifc-util.js';
import { WALL_PSET } from './model-walls.js';
import { ModelWriter } from './model-write.js';
import { indexExtras, indexFlags } from './ifc-props.js';

export const LB_PSET = 'CadCraft_LoadBearing';
export const VIEWSTRUCT_PSET = 'CadCraft_ViewStructure';
export const STRUCTURE_MODES = ['off', 'fade', 'hide'];
export const FADE_GREY = '#c9cdd2';
/** Class → { kind, standard set }. Floors are slabs in the file. */
const CLASSES = {
  IFCWALL: ['wall', 'Pset_WallCommon'], IFCWALLSTANDARDCASE: ['wall', 'Pset_WallCommon'],
  IFCSLAB: ['floor', 'Pset_SlabCommon'], IFCSLABSTANDARDCASE: ['floor', 'Pset_SlabCommon'],
  IFCCOLUMN: ['column', 'Pset_ColumnCommon'], IFCCOLUMNSTANDARDCASE: ['column', 'Pset_ColumnCommon'],
  IFCBEAM: ['beam', 'Pset_BeamCommon'], IFCBEAMSTANDARDCASE: ['beam', 'Pset_BeamCommon'],
};
export const LB_KINDS = ['wall', 'floor', 'column', 'beam'];
const projectOf = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
const classOfId = (w, id) => { try { return String(w.api.GetNameFromTypeCode(w.api.GetLineType(w.mid, id)) || '').toUpperCase(); } catch (e) { return ''; } };
const typeProp = (kind, typeKey) => kind + ':' + typeKey;

/** The type's name of an element: a wall's type key, else its object type text; '' when it has none. */
export function typeKeyOf(w, id, kind) {
  if (kind === 'wall') { const k = w.readPset(id, WALL_PSET)?.TypeKey; if (k) return String(k); }
  try { const l = w.api.GetLine(w.mid, id, false); return String(val(l?.ObjectType) || ''); } catch (e) { return ''; }
}
export function typeDefaults(w) {
  const ps = w.readPset(projectOf(w), LB_PSET) || {}, out = new Map();
  for (const [k, v] of Object.entries(ps)) if (k.includes(':') && (v === true || v === false)) out.set(k, v);
  return out;
}
/** The common set `name` of an element, also one another program gave it, and its LoadBearing: the first that has one, else the first set.
 *  → { def, line, prop: { id, value } | null } or null */
function commonSet(w, id, name) {
  let first = null;
  for (const { def } of w.allDefs(id)) {
    const line = w.api.GetLine(w.mid, def, false);
    if (!line?.HasProperties || val(line.Name) !== name) continue;
    for (const h of line.HasProperties) { const p = w.api.GetLine(w.mid, h.value, false); if (val(p?.Name) === 'LoadBearing') return { def, line, prop: { id: h.value, value: val(p.NominalValue) } }; }
    first = first || { def, line, prop: null };
  }
  return first;
}
function readOne(w, id, defaults) {
  const cls = classOfId(w, id), c = CLASSES[cls];
  if (!c) return null;
  const kind = c[0], std = commonSet(w, id, c[1])?.prop, typeKey = typeKeyOf(w, id, kind);
  const own = w.readPset(id, LB_PSET)?.Own === true, def = typeKey ? defaults.get(typeProp(kind, typeKey)) : undefined;
  const has = typeof std?.value === 'boolean';
  if (def !== undefined && !(own && has)) return { value: def, source: 'type', typeKey, kind };
  if (!has) return { value: null, source: 'unset', typeKey, kind };
  return { value: std.value, source: own ? 'own' : 'file', typeKey, kind };
}
export function loadBearingOf(w, id) { return readOne(w, id, typeDefaults(w)); }

/** Only this element changes: a set that something else has too is copied for it first. */
function writeValue(w, id, c, value) {
  const std = commonSet(w, id, c[1]);
  if (std?.prop && std.prop.value === !!value) return;
  const def = std && w.ownDef(id, std.def);
  if (std?.prop) w.setValue(def, std.prop.id, w.T('IFCBOOLEAN', !!value));
  else w.upsertPset(id, c[1], [['LoadBearing', 'IFCBOOLEAN', !!value]], std ? { def, line: w.api.GetLine(w.mid, def, false) } : undefined);
}

/** One element's value written by the rules of setLoadBearing (shared with the schedule's cell). → true when the element has a Load-bearing. */
export function writeLoadBearingIn(w, id, value) {
  const c = CLASSES[classOfId(w, id)];
  if (!c) return false;
  const defaults = typeDefaults(w), kind = c[0], tk = typeKeyOf(w, id, kind), def = tk ? defaults.get(typeProp(kind, tk)) : undefined;
  if (value === null) {
    // back to the type's default (no default: the maker's value stays)
    if (def !== undefined) { writeValue(w, id, c, def); w.upsertPset(id, LB_PSET, [['Own', 'IFCBOOLEAN', false]]); }
  } else {
    writeValue(w, id, c, !!value);
    // the element's own value is kept only when it differs from the type's default
    w.upsertPset(id, LB_PSET, [['Own', 'IFCBOOLEAN', def === undefined || def !== !!value]]);
  }
  return true;
}

export function setLoadBearing(guids, value) {
  return op((w) => {
    const done = [];
    for (const g of [].concat(guids)) {
      const id = w.byGuid(g);
      if (id && writeLoadBearingIn(w, id, value)) done.push(id);
    }
    return { id: done[0] ?? null, ids: done };
  });
}

export function setTypeDefault(kind, typeKey, value) {
  return op((w) => {
    if (!LB_KINDS.includes(kind) || !typeKey) throw Object.assign(new Error('model.err.nolbtype'), { key: 'model.err.nolbtype' });
    const pj = projectOf(w), name = typeProp(kind, typeKey);
    if (value === null) { clearTypeDefault(w, pj, name); return { id: pj, ids: [] }; }
    w.upsertPset(pj, LB_PSET, [[name, 'IFCBOOLEAN', !!value]]);
    const moved = [];
    for (const [cls, c] of Object.entries(CLASSES)) {
      if (c[0] !== kind) continue;
      for (const id of ids(w.api, w.mid, cls)) {
        if (typeKeyOf(w, id, kind) !== typeKey) continue;
        const own = w.readPset(id, LB_PSET)?.Own === true;
        if (own) continue;   // changed by hand: keeps its own value
        writeValue(w, id, c, value); moved.push(id);
      }
    }
    return { id: pj, ids: moved };
  });
}
/** A default taken away: the row goes (the elements keep the standard value they carry). */
function clearTypeDefault(w, pj, name) {
  const d = w.defNamed(pj, LB_PSET);
  if (!d) return;
  const keep = [];
  for (const h of d.line.HasProperties || []) { const p = w.api.GetLine(w.mid, h.value, false); if (p?.Name && val(p.Name) !== name) keep.push(h); }
  const ps = w.touch(d.def); ps.HasProperties = keep; w.write(ps);
}

/** GlobalIds of what carries load now; a door, window or opening follows the wall that holds it. */
export function structureSet(w) {
  const defaults = typeDefaults(w), out = new Set(), yes = new Set();
  for (const cls of Object.keys(CLASSES)) for (const id of ids(w.api, w.mid, cls)) {
    const r = readOne(w, id, defaults);
    if (r?.value === true) { yes.add(id); const g = w.guidOf(id); if (g) out.add(g); }
  }
  for (const cls of ['IFCDOOR', 'IFCWINDOW', 'IFCOPENINGELEMENT']) for (const id of ids(w.api, w.mid, cls)) {
    const host = hostWallOf(w, id);
    if (host && yes.has(host)) { const g = w.guidOf(id); if (g) out.add(g); }
  }
  return out;
}
function hostWallOf(w, id) {
  try {
    for (const rid of ids(w.api, w.mid, 'IFCRELFILLSELEMENT')) {
      const r = w.api.GetLine(w.mid, rid, false);
      if (r?.RelatedBuildingElement?.value !== id) continue;
      const op0 = r.RelatingOpeningElement?.value;
      for (const vid of ids(w.api, w.mid, 'IFCRELVOIDSELEMENT')) { const v = w.api.GetLine(w.mid, vid, false); if (v?.RelatedOpeningElement?.value === op0) return v.RelatingBuildingElement?.value ?? null; }
    }
    for (const vid of ids(w.api, w.mid, 'IFCRELVOIDSELEMENT')) { const v = w.api.GetLine(w.mid, vid, false); if (v?.RelatedOpeningElement?.value === id) return v.RelatingBuildingElement?.value ?? null; }
  } catch (e) { /* no host found: it counts as others */ }
  return null;
}

// ---- the view switch, kept in the file per view key (the project's set, as pens are) ----
export function structureMode(w, key) {
  const v = w.readPset(projectOf(w), VIEWSTRUCT_PSET)?.[key];
  return STRUCTURE_MODES.includes(v) ? v : 'off';
}
export function setStructureMode(key, mode) {
  return op((w) => {
    if (!key || !STRUCTURE_MODES.includes(mode)) throw Object.assign(new Error('model.err.pens.view'), { key: 'model.err.pens.view' });
    const pj = projectOf(w);
    w.upsertPset(pj, VIEWSTRUCT_PSET, [[key, 'IFCLABEL', mode]]);
    return { id: pj, ids: [] };
  });
}

/** Which of these (each { guid, kind? }) carry load: elements with no such property (furniture, pipes, rooms) are others. */
export function classifyStructure(items, set) {
  const out = { structure: [], others: [] };
  for (const it of items || []) (set && set.has(it.guid) ? out.structure : out.others).push(it.guid);
  return out;
}

/**
 * The plan scene for a view with the switch on: load-bearing walls, columns, beams and floors keep their drawing; the rest is drawn
 * thin grey with no fill (fade) or left out (hide). Annotations (dimensions, notes, grids, marks, rooms' text) are not the model.
 * 'off' returns the scene itself.
 */
export function applyStructure(scene, mode, set) {
  if (!scene || !set || !['fade', 'hide'].includes(mode)) return scene;
  const keep = (x) => !!x && (set.has(x.guid) || set.has(x.key));
  const hide = mode === 'hide';
  const out = { ...scene, structure: mode };
  const faded = (w) => ({ key: w.key, guid: w.guid, poly: w.poly, pieces: w.pieces, faded: true });
  out.walls = (scene.walls || []).filter((w) => keep(w) || !hide).map((w) => (keep(w) ? w : faded(w)));
  out.through = (scene.through || []).filter((w) => keep(w) || !hide).map((w) => (keep(w) ? w : { ...w, faded: true }));
  const cutKeep = new Set((scene.walls || []).filter(keep).map((w) => w.key));
  out.cut = (scene.cut || []).filter((c) => keep(c) || cutKeep.has(c.key) || !hide).map((c) => (keep(c) || cutKeep.has(c.key) ? c : { key: c.key, segs: c.segs, faded: true }));
  const wallsKept = new Set((scene.walls || []).filter(keep).map((w) => w.key));
  out.symbols = (scene.symbols || []).filter((s) => keep(s) || wallsKept.has(s.wall) || s.mark || s.callout || !hide)
    .map((s) => (keep(s) || wallsKept.has(s.wall) || s.mark || s.callout ? s : { key: s.key, guid: s.guid, lines: s.lines, arcs: s.arcs, thin: true, dashed: s.dashed, poly: s.poly, box: s.box, solid: s.solid && [], faded: true }));
  out.below = hide ? [] : (scene.below || []);
  out.above = hide ? [] : (scene.above || []);
  if (hide && !out.walls.length) out.wallEdges = null;
  return out;
}

// ---- MW.623: Structure in sections, elevations and 3D; Color by it; the model check; frame analysis ----

/** Element keys (keyBase + line number) and GlobalIds of what carries load: a section's lines and cuts are keyed by the model's own line numbers. */
export function structureKeys(w, keyBase = 0) {
  const set = structureSet(w);
  for (const g of [...set]) { const id = w.byGuid(g); if (id) set.add(keyBase + id); }
  return set;
}

/**
 * A section or elevation drawing (res-views.js projectView: lines [x1, y1, x2, y2, key], cuts { key, loops }, faces { key }) with the
 * Structure switch on. What carries load keeps its lines, cut and fill; fade moves the rest to `fadedLines` and `fadedCuts` (thin grey,
 * outline only, no fill); hide drops it. Ground, level lines, grids and notes are not elements and stay. 'off' returns the view itself.
 * A line or cut with no element key stays (it is not the model's element).
 */
export function applyStructureView(view, mode, keys) {
  if (!view || !keys || !['fade', 'hide'].includes(mode) || (!view.lines && !view.cuts)) return view;
  const keep = (k) => k === undefined || k === null || keys.has(k);
  const out = { ...view, structure: mode };
  const lines = view.lines || [], cuts = view.cuts || [];
  out.lines = lines.filter((l) => keep(l[4]));
  out.cuts = cuts.filter((c) => keep(c.key));
  if (view.faces) out.faces = view.faces.filter((f) => keep(f.key));
  if (mode === 'fade') {
    out.fadedLines = lines.filter((l) => !keep(l[4]));
    out.fadedCuts = cuts.filter((c) => !keep(c.key)).map((c) => ({ key: c.key, loops: c.loops, faded: true }));
  } else { out.fadedLines = []; out.fadedCuts = []; }
  return out;
}

/** Yes / No / '' for the Color by property field and the schedule column: the tick as it reads now (own, by type or in the file). */
export function loadBearingWord(w, id, defaults = typeDefaults(w)) {
  const r = readOne(w, id, defaults);
  return !r || r.value === null ? undefined : (r.value ? 'Yes' : 'No');
}

/** Every element with a Load-bearing: id → 'Yes' | 'No' (the Color by property field "Load-bearing"). */
export function loadBearingValues(w) { return runNow(valueSteps(w)); }
function* valueSteps(w) {
  yield* w.defsSteps();
  const defaults = typeDefaults(w), out = new Map();
  for (const cls of Object.keys(CLASSES)) for (const id of ids(w.api, w.mid, cls)) { yield; const v = loadBearingWord(w, id, defaults); if (v) out.set(id, v); }
  return out;
}

/**
 * The model check "load-bearing differs from its type": elements of a type that has a default, whose own tick is the other way.
 * → [{ id, guid, kind, typeKey, value, typeValue }]
 */
export function loadBearingDiffers(w) { return runNow(differSteps(w)); }
function* differSteps(w) {
  yield* w.defsSteps();
  const defaults = typeDefaults(w), out = [];
  for (const cls of Object.keys(CLASSES)) for (const id of ids(w.api, w.mid, cls)) {
    yield;
    const r = readOne(w, id, defaults);
    if (!r || r.source !== 'own' || !r.typeKey) continue;
    const def = defaults.get(typeProp(r.kind, r.typeKey));
    if (def !== undefined && def !== r.value) out.push({ id, guid: w.guidOf(id), kind: r.kind, typeKey: r.typeKey, value: r.value, typeValue: def });
  }
  return out;
}

// Color by property, Find and the model checks read the index: it gets the built-in field "Load-bearing" (Yes / No; none for a model with no tick)
// each also as steps, so an index read in slices stays in slices; one writer per index build (`cache`), so the element → sets map is made once
const writerFor = ({ W, api, mid, cache = {} }) => (cache.writer ??= new ModelWriter(W, api, mid));
const inSteps = (steps) => Object.assign((at) => runNow(steps(at)), { steps });
indexExtras.set('lb', inSteps(function* (at) { return at.spaces ? null : yield* valueSteps(writerFor(at)); }));
indexFlags.set('lbtype', inSteps(function* (at) { return at.spaces ? [] : yield* differSteps(writerFor(at)); }));
