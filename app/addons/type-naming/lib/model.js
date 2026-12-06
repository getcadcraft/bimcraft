/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model.js — Type naming rules: read the types of the open model as plain records, and rename types inside ONE model.write step. The writer
 * `w` is BimCraft's ModelWriter (api.model.read gives one that cannot write; api.model.write gives the real one, one undo step).
 *   readTypes(w) → { records, extra }       records for engine.js; extra: Map guid → what the renamer needs (not shown to anyone)
 *   renameTypes(w, steps) → count          steps: [{ id: guid, name }] in the order engine.renamePlan gave
 * Layered types (wall, floor, roof, ceiling) are read and written exactly as the Wall types editor does (wall-assemblies.js); a family size is
 * renamed as the project browser's Rename does (family-ops.js renameSize); any other type line only changes its Name.
 */
import { ids, val } from '../../../ifc-util.js';
import { readAssemblies, writeAssembly } from '../../../wall-assemblies.js';
import { readMaterials, STARTER_MATERIALS, EXTRA_MATERIALS } from '../../../project-materials.js';
import { readGroups, renameGroup } from '../../../model-groups.js';
import { readLevels } from '../../../model-levels.js';
import { typeOf } from '../../../model-openings.js';
import { readCallouts, parseViewKey, CALLOUTS_PSET, SHEETS_PSET } from '../../../views-model.js';
import { readCopies } from '../../../view-copies.js';
import { readSectionLines, sectionDir, sectionTitle, SECTION_PSET } from '../../../res-sheets.js';
import { familyIndex, familyFor, setTypePset, sizeRows, SIZE_PSET, forgetFamilyIndex, sizeValues } from '../../../family-model.js';

const LAYERED = ['wall', 'floor', 'roof', 'ceiling'];
const OTHER_CLASSES = ['IFCDOORTYPE', 'IFCDOORSTYLE', 'IFCWINDOWTYPE', 'IFCWINDOWSTYLE', 'IFCFURNITURETYPE', 'IFCFURNISHINGELEMENTTYPE', 'IFCBUILDINGELEMENTPROXYTYPE',
  'IFCSANITARYTERMINALTYPE', 'IFCLIGHTFIXTURETYPE', 'IFCELECTRICAPPLIANCETYPE', 'IFCCOLUMNTYPE', 'IFCBEAMTYPE', 'IFCMEMBERTYPE', 'IFCPLATETYPE', 'IFCWALLTYPE',
  'IFCCURTAINWALLTYPE', 'IFCRAILINGTYPE', 'IFCCOVERINGTYPE', 'IFCSLABTYPE', 'IFCROOFTYPE'];
/** The layers of a type from another program: its material layer set (or the set a usage points at), thicknesses in mm. */
function importedLayers(w, id) {
  const rel = w.materialRel(id);
  let l = rel?.def ? w.api.GetLine(w.mid, rel.def, false) : null;
  if (l?.ForLayerSet) l = w.api.GetLine(w.mid, l.ForLayerSet.value, false);
  const out = [];
  for (const h of l?.MaterialLayers || []) {
    const y = w.api.GetLine(w.mid, h.value, false), m = y?.Material?.value ? w.api.GetLine(w.mid, y.Material.value, false) : null;
    const t = Math.round(Number(val(y?.LayerThickness)) * (w.unitMm || 1) * 1000) / 1000;
    if (Number.isFinite(t)) out.push({ mat: val(m?.Name) || '', t, color: '', fn: '' });
  }
  return out;
}
const CAT_OF = { IFCDOORTYPE: 'door', IFCDOORSTYLE: 'door', IFCWINDOWTYPE: 'window', IFCWINDOWSTYLE: 'window' };   
const SKIP_PROPS = new Set(['Recipe', 'Values', 'Library', 'Maps']);
const listOf = (w, cls) => { try { return ids(w.api, w.mid, cls); } catch { return []; } };
const hex2 = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');

function typeProps(w, line) {
  const out = {};
  for (const h of line?.HasPropertySets || []) {
    const ps = w.api.GetLine(w.mid, h.value, false), pn = val(ps?.Name) || '';
    for (const p of ps?.HasProperties || []) {
      const pl = w.api.GetLine(w.mid, p.value, false), k = val(pl?.Name);
      if (!k || SKIP_PROPS.has(k)) continue;
      const v = val(pl.NominalValue);
      if (v === null || v === undefined || typeof v === 'object' || String(v).length > 100) continue;
      out[pn + '.' + k] = v;
      if (!(k in out)) out[k] = v;
    }
  }
  return out;
}
export function readTypes(w) {
  const records = [], extra = new Map();
  let mats = [];
  try { mats = readMaterials(w); } catch { mats = STARTER_MATERIALS; }
  const byMat = new Map([...STARTER_MATERIALS, ...EXTRA_MATERIALS, ...mats].map((m) => [m.id, m]));
  const seen = new Set();
  for (const kind of LAYERED) {
    let list = [];
    try { list = readAssemblies(w, kind); } catch { list = []; }
    for (const a of list) {
      seen.add(a.id);
      const line = w.api.GetLine(w.mid, a.id, false);
      const layers = a.layers.map((l) => { const m = byMat.get(l.materialId); return { mat: (m && m.name) || l.mat, t: l.t, color: m?.color || '', fn: l.function }; });
      const core = a.layers.find((l) => l.core);
      const props = { ...typeProps(w, line), Key: a.key, Layers: String(layers.length), /* i18n-ignore: property name that rule tokens match by name (stored in saved rule sets) */ 'Core material': core ? (byMat.get(core.materialId)?.name || core.mat) : '' };
      if (a.lod != null) props.LOD = String(a.lod);
      records.push({ id: a.guid, category: kind, name: a.name, layers, total: layers.reduce((s, l) => s + l.t, 0), props });
      extra.set(a.guid, { how: 'assembly', recipe: { version: 1, key: a.key, name: a.name, exterior: a.exterior === true, layers: a.layers.map(({ mat, t, function: fn, core: c, kind: k, materialId, ventilation, priority, masonry }) => ({ mat, t, function: fn, core: c, kind: k, materialId, ...(ventilation ? { ventilation } : {}), ...(priority != null ? { priority } : {}), ...(masonry ? { masonry } : {}) })), ...(a.lod != null ? { lod: a.lod } : {}), ...(a.takeoff ? { takeoff: a.takeoff } : {}) } });
    }
  }
  const idx = familyIndex(w);
  for (const cls of OTHER_CLASSES) {
    for (const id of listOf(w, cls)) {
      if (seen.has(id)) continue;
      const line = w.api.GetLine(w.mid, id, false);
      if (!line) continue;
      seen.add(id);
      const guid = val(line.GlobalId), name = val(line.Name) || '';
      const s = idx.sizes.get(id);
      const fam = s ? familyFor(w, s.family) : null;
      let category = CAT_OF[cls] || 'other';
      const pre = String(val(line.PredefinedType) || '').toUpperCase();
      if (cls === 'IFCWALLTYPE') category = 'wall';
      else if (cls === 'IFCSLABTYPE') category = pre === 'ROOF' ? 'roof' : 'floor';
      else if (cls === 'IFCROOFTYPE') category = 'roof';
      else if (cls === 'IFCCOVERINGTYPE' && pre === 'CEILING') category = 'ceiling';
      if (fam && (fam.kind === 'door' || fam.kind === 'window')) category = fam.kind;
      const props = typeProps(w, line);
      let family = '';
      if (s && fam) {
        family = fam.name; props.Size = s.name; props.Family = fam.name; props.Kind = fam.kind;
        const sv = sizeValues(fam, s.values);
        for (const [k, v] of Object.entries(sv || {})) if (v !== null && typeof v !== 'object') props[k] = v;
      } else props.Class = cls.replace(/^IFC/, '').replace(/TYPE$|STYLE$/, '');
      const layers = ['wall', 'floor', 'roof', 'ceiling'].includes(category) ? importedLayers(w, id) : [];
      records.push({ id: guid, category, name, family, layers, total: layers.length ? layers.reduce((a, l) => a + l.t, 0) : NaN, props });
      extra.set(guid, s && fam ? { how: 'size', family: fam.name } : { how: 'line' });
    }
  }
  const st = readStructure(w);   // groups, views, section lines, elevation markers, sheets
  records.push(...st.records);
  for (const [k, v] of st.extra) extra.set(k, v);
  return { records, extra };
}

// ---------------------------------------------------------------------------------------------- groups, views, sections, sheets (0.13.1)
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
const json = (s) => { try { const v = JSON.parse(s || 'null'); return v && typeof v === 'object' ? v : null; } catch { return null; } };
const COMPASS = ['East', 'North-east', 'North', 'North-west', 'West', 'South-west', 'South', 'South-east'];
const compass = (d) => COMPASS[(Math.round(Math.atan2(d[1], d[0]) / (Math.PI / 4)) + 8) % 8];
const SIDE = { north: 'North', east: 'East', south: 'South', west: 'West' };
const KIND_WORD = { IFCWALL: 'wall', IFCWALLSTANDARDCASE: 'wall', IFCSLAB: 'floor', IFCCOLUMN: 'column', IFCBEAM: 'beam', IFCDOOR: 'door', IFCWINDOW: 'window', IFCCOVERING: 'ceiling', IFCROOF: 'roof', IFCFURNISHINGELEMENT: 'furniture', IFCFURNITURE: 'furniture' };
const plural = (n, word) => n + ' ' + word + (n > 1 ? (/s$/.test(word) ? 'es' : 's') : '');
const levelWord = (levels, guid) => { const l = levels.find((x) => x.guid === guid); return l ? { level: l.name, elevation: l.elevation } : { level: '', elevation: '' }; };

function readGroupRecords(w, levels, records, extra) {
  const seen = new Set();
  for (const g of readGroups(w)) {
    if (g.definition) { if (seen.has(g.definition)) continue; seen.add(g.definition); }   // one group, one name: its instances share it
    const inst = readGroups(w).filter((x) => g.definition && x.definition === g.definition).length || 1;
    const kinds = new Map(), types = new Set();
    for (const id of g.members) {
      const l = w.api.GetLine(w.mid, id, false);
      if (!l) continue;
      const cls = String(w.api.GetNameFromTypeCode(l.type) || '').toUpperCase();
      const k = KIND_WORD[cls] || cls.replace(/^IFC/, '').toLowerCase();
      kinds.set(k, (kinds.get(k) || 0) + 1);
      const tid = typeOf(w, id), tl = tid ? w.api.GetLine(w.mid, tid, false) : null;
      const tn = tl ? val(tl.Name) : '';
      if (tn) types.add(tn);
    }
    const lv = levelWord(levels, g.storey);
    records.push({ id: g.guid, category: 'group', name: g.name, layers: [], total: NaN,
      props: { Definition: g.definition, Instances: String(inst) },
      fields: { level: lv.level, count: String(g.members.length), kinds: [...kinds].map(([k, n]) => plural(n, k)).join(', '), memberTypes: [...types].join(', ') } });
    extra.set(g.guid, { how: 'group' });
  }
}
function readViewRecords(w, levels, records, extra) {
  const callouts = readCallouts(w), copies = readCopies(w), lines = readSectionLines(w);
  const lineBy = new Map(lines.map((x) => [x.guid, x]));
  const levelOfKey = (key, depth = 0) => {   // the level a view key stands on
    const m = /^(plan|rcp|callout|section|elevation):(.+)$/.exec(String(key || ''));
    if (!m || depth > 12) return '';
    if (m[1] === 'plan' || m[1] === 'rcp') return m[2];
    if (m[1] === 'callout') { const c = callouts.find((x) => x.id === m[2]) || copies.find((x) => x.id === m[2]); return c ? levelOfKey(c.parent || c.base, depth + 1) : ''; }
    if (m[1] === 'section') return lineBy.get(m[2])?.level || '';
    return '';
  };
  const entries = [];
  for (const c of callouts) entries.push({ id: 'view:' + c.id, cat: 'view', name: c.name, kind: 'Callout', level: levelOfKey(c.parent), scale: c.scale, how: 'callout', raw: c.id });
  for (const c of copies) {
    // i18n-ignore: the view kind is a naming-token value that rules write into names (rule-set output), like the other kinds; left for an owner decision
    const b = parseViewKey(c.base) || {}, kindOf = { plan: 'Copy of plan', rcp: 'Copy of ceiling plan' }[b.kind] || (/^section:/.test(c.base) ? 'Copy of section' : /^elevation:/.test(c.base) ? 'Copy of elevation' : 'Copy');
    entries.push({ id: 'view:' + c.id, cat: 'view', name: c.name, kind: kindOf, level: levelOfKey(c.base), scale: c.range?.scale || 0, dir: /^elevation:/.test(c.base) ? SIDE[c.base.split(':')[1]] || '' : '', how: 'copy', raw: c.id });
  }
  for (const sl of lines) {
    const dir = sectionDir(sl).dir;
    entries.push({ id: 'line:' + sl.guid, cat: sl.kind === 'elevation' ? 'elevation' : 'section', name: sl.name, level: sl.level, dir: compass(dir), how: 'secline', raw: sl.guid, line: sl });
  }
  for (const e of entries) {
    const lv = levelWord(levels, e.level);
    records.push({ id: e.id, category: e.cat, name: e.name, layers: [], total: NaN, props: {},
      fields: { kind: e.kind || '', level: lv.level, elevation: lv.elevation, scale: e.scale ? '1:' + e.scale : '', direction: e.dir || '' },
      _sort: [lv.elevation === '' ? -1e9 : lv.elevation, e.name] });
    extra.set(e.id, { how: e.how, raw: e.raw });
  }
}
function sheetViewName(w, v, levels, callouts, copies, lines) {
  if (v.kind === 'plan' || v.kind === 'rcp') { const l = levels.find((x) => x.guid === v.ref); return l ? { name: l.name + (v.kind === 'rcp' ? ' ceiling' : ''), level: l.name } : { name: '', level: '' }; }
  if (v.kind === 'callout') { const c = callouts.find((x) => x.id === v.ref) || copies.find((x) => x.id === v.ref); return { name: c ? c.name : '', level: '' }; }
  if (v.kind === 'section' || v.kind === 'elevation') {
    const sl = lines.find((x) => x.guid === v.ref);
    if (sl) { const l = levels.find((x) => x.guid === sl.level); return { name: sectionTitle(sl), level: l ? l.name : '' }; }
    return { name: SIDE[v.ref] ? 'Elevation ' + SIDE[v.ref] : '', level: '' };
  }
  return { name: v.ref || '', level: '' };
}
function readSheetRecords(w, levels, records, extra) {
  const callouts = readCallouts(w), copies = readCopies(w), lines = readSectionLines(w);
  const ps = w.readPset(project(w), SHEETS_PSET) || {};
  const list = [];
  for (const [id, v] of Object.entries(ps)) {
    const sh = json(v);
    if (!sh || !/^sheet-\d+$/.test(id)) continue;
    list.push({ id, number: String(sh.number || '').slice(0, 20), title: String(sh.title || '').slice(0, 120), paper: String(sh.paper || ''), views: (Array.isArray(sh.views) ? sh.views : []).filter((x) => x && typeof x.ref === 'string') });
  }
  list.sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }) || a.id.localeCompare(b.id, undefined, { numeric: true }));
  for (const sh of list) {
    const main = sh.views[0], mv = main ? sheetViewName(w, main, levels, callouts, copies, lines) : { name: '', level: '' };
    records.push({ id: 'sheet:' + sh.id, category: 'sheet', name: sh.title, number: sh.number, layers: [], total: NaN, props: {},
      fields: { view: mv.name, viewKind: main ? main.kind : '', level: mv.level, paper: sh.paper, viewCount: String(sh.views.length), number: sh.number } });
    extra.set('sheet:' + sh.id, { how: 'sheet', raw: sh.id });
  }
}
/** The groups, views, section lines, elevation markers and sheets as records (the readers the app's own tools use). */
export function readStructure(w) {
  const records = [], extra = new Map();
  let levels = [];
  try { levels = readLevels(w); } catch { levels = []; }
  for (const f of [readGroupRecords, readViewRecords, readSheetRecords]) { try { f(w, levels, records, extra); } catch (e) { /* a model without the property set */ } }
  const by = (a, b) => (a._sort ? a._sort[0] - b._sort[0] || String(a._sort[1]).localeCompare(String(b._sort[1]), undefined, { numeric: true }) : 0);   // views: by level, then name
  const sorted = [];
  for (const c of ['group', 'view', 'section', 'elevation', 'sheet']) sorted.push(...records.filter((r) => r.category === c).sort(by));
  records.splice(0, records.length, ...sorted);
  for (const r of records) delete r._sort;
  return { records, extra };
}
function renameStructure(w, ex, step, rec) {
  const nm = String(step.name).replace(/\s+/g, ' ').trim();
  const pj = project(w);
  if (ex.how === 'group') { if (nm) renameGroup(w, step.id, nm); return; }
  if (ex.how === 'callout' || ex.how === 'copy') {
    const raw = json((w.readPset(pj, CALLOUTS_PSET) || {})[ex.raw]);
    if (!raw || !nm) return;
    w.upsertPset(pj, CALLOUTS_PSET, [[ex.raw, 'IFCTEXT', JSON.stringify({ ...raw, name: nm.slice(0, 60) })]]);
    return;
  }
  if (ex.how === 'secline') {
    const sl = readSectionLines(w).find((x) => x.guid === ex.raw);
    if (!sl || !nm) return;
    const label = nm.slice(0, 8);
    const l = w.touch(sl.id); l.Name = w.L(sectionTitle({ kind: sl.kind, name: label })); w.write(l);
    w.upsertPset(sl.id, SECTION_PSET, [['Name', 'IFCLABEL', label]]);
    return;
  }
  if (ex.how === 'sheet') {
    const raw = json((w.readPset(pj, SHEETS_PSET) || {})[ex.raw]);
    if (!raw) return;
    const next = { ...raw };
    if (nm) next.title = nm.slice(0, 120);
    if (step.number !== undefined && String(step.number).trim()) next.number = String(step.number).trim().slice(0, 20);
    w.upsertPset(pj, SHEETS_PSET, [[ex.raw, 'IFCTEXT', JSON.stringify(next)]]);
  }
}
/** The property names a rule can use: every one the open model's types carry. */
export const propNames = (records) => [...new Set(records.flatMap((r) => Object.keys(r.props || {})))].sort();

export function renameTypes(w, steps) {
  const { records, extra } = readTypes(w);
  const byGuid = new Map();
  for (const cls of [...OTHER_CLASSES, 'IFCWALLTYPE']) for (const id of listOf(w, cls)) byGuid.set(val(w.api.GetLine(w.mid, id, false)?.GlobalId), id);
  const idx = familyIndex(w);
  const have = new Map(records.map((r) => [r.id, r]));
  let n = 0;
  for (const step of steps) {
    const { id: guid, name } = step;
    const ex = extra.get(guid), rec = have.get(guid);
    if (!ex || !rec) continue;
    if (['group', 'callout', 'copy', 'secline', 'sheet'].includes(ex.how)) { renameStructure(w, ex, step, rec); n++; continue; }
    const nm = String(name).replace(/\s+/g, ' ').trim();
    if (!nm) continue;
    if (ex.how === 'assembly') writeAssembly(w, { ...ex.recipe, name: nm });
    else {
      const tid = byGuid.get(guid);
      if (!tid) continue;
      const l = w.touch(tid);
      if (ex.how === 'size') {
        const s = idx.sizes.get(tid), fam = familyFor(w, s.family);
        const size = (ex.family && nm.startsWith(ex.family + ' ') ? nm.slice(ex.family.length + 1) : nm).slice(0, 80);
        l.Name = w.L(fam.name + ' ' + size); w.write(l);
        setTypePset(w, tid, SIZE_PSET, sizeRows(w, fam, size, s.values));
        forgetFamilyIndex(w);
      } else {
        l.Name = w.L(nm);
        if ('ElementType' in l && l.ElementType) l.ElementType = w.L(nm);
        w.write(l);
      }
    }
    n++;
  }
  return n;
}
