/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — keys and file-format text; the words on screen are in standards-file-ui.js and the language file. */
/**
 * standards-file.js: a project's standards as one readable JSON file, and reading such a file into another project (MW.697).
 * No DOM: node bin/test-bimcraft.mjs --standards runs it on real IFC models. The dialogs are standards-file-ui.js.
 *
 * The file (*.ccstandards.json), millimetres everywhere (annotation sizes: paper millimetres):
 *   { format: 'cadcraft-standards', version: 1, unit: 'mm', from: { app, project }, sections: { <name>: [entry…] } }
 *   hatchPatterns   { name, description, lines }
 *   materials       the project material library's record ({ id, name, category, defaultThickness, color, fill, fillColor, notes, pattern?, surfacePattern?… })
 *   photoMaterials  materials made from a photo, the picture inside as base64 PNG ({ id, name, size, rough, bump, color, png })
 *   viewTemplates   { name, kind: 'plan' | 'rcp' | 'elevation' | 'section' | '3d', settings }. What belongs to one building is not
 *                   carried: an elevation's or 3D view's crop box, a chosen design option, a ceiling plan's underlay level.
 *   openingStyles   door and window styles { name, kind, type, detail, width, height, sill }
 *   tagDefs         tag definitions { name, kind, values, classes, note? }
 *   tagStyle        { part: 'door' | 'window' | 'room' | 'area', shape, second } (a tag head of your own drawing is not carried)
 *   annotationSizes { kind, mm }
 *   penTable        { mode: '' | 'shown' | 'table', table: '' | a built-in's name | a table }
 *   drawingStandards  an office's own drawing standards (drawing-standard.js, MW.1687), with their pen set and countries
 *
 * A file is untrusted: every entry goes through the same cleaning the project's own records do; what cannot be read, and every
 * section this version does not know, is listed in `leftOut` and left out. A newer version is read as far as this one understands it.
 *
 *   collect(w) → { sections, leftOut }                  what the open project holds
 *   fileText(w, projectName) → { text, counts, leftOut }
 *   parseStandards(text) → { ok, reason, newer, sections, leftOut }        never throws
 *   compare(w, parsed) → { items: [{ id, section, name, status: 'new' | 'same' | 'differs', replace, rename }], leftOut }
 *   freeName(section, name, taken) → a name nothing in `taken` (lower case) has
 *   applyOp(parsed, choices, report) → op for IfcEditor.modelChange (one undo step). choices { <item id>: { action: 'add' |
 *       'replace' | 'rename', name? } }; an item with no choice keeps what the project has. report (given by the caller) is filled
 *       with { added, replaced, renamed, also: [{ section, name }] } (also: brought along because a chosen item needs it)
 */
import { op, restyleIn } from './model-ops.js';
import { ids, val } from './ifc-util.js';
import { readPatterns, writePatterns, cleanPattern, isPatName, MAX_PATTERNS } from './hatch-patterns.js';
import { readMaterials, saveMaterial, validateMaterial } from './project-materials.js';
import { readRecords as readPhotos, writeRecords as writePhotos, MAX_MATERIALS as MAX_PHOTOS } from './photo-materials.js';
import { readTemplates, cleanPlanTemplate, checkRange, TEMPLATES_PSET } from './views-model.js';
import { readKindTemplates, cleanSettings, KINDS as VIEW_KINDS, KIND_PSET } from './kind-template-store.js';
import { readStyles, writeStyles, cleanStyle, cleanName, STYLES_MAX } from './opening-styles.js';
import { readProjectDefs, readTagDefs, defsJson, TAGDEFS_PSET, TAGDEFS_FORMAT, TAGS_PSET, NAME_RE as TAG_NAME_RE, LIMITS as TAG_LIMITS } from './tags.js';
import { cleanTagStyle, DEFAULT_STYLE } from './tag-style.js';
import { readTagStyleW, STYLE_PSET, STYLE_FORMAT as TAG_STYLE_FORMAT } from './tag-style-store.js';
import { KINDS as ANNO_KINDS, cleanStandard, FORMAT as ANNO_FORMAT, VERSION as ANNO_VERSION } from './annoscale.js';
import { readAnnoStandard, ANNO_PSET } from './anno-standard.js';
import { readPrintStyle, PRINT_PSET, MODES } from './print-style.js';
import { cleanTable, builtinTable, BUILTIN } from './plotstyle/plotstyle.js';
import { readDrawStd, cleanStandard as cleanDrawStd, newId as newDrawId, DRAWSTD_PSET, OWN_MAX as DRAWSTD_MAX } from './drawing-standard.js';   // MW.1687

export const FORMAT = 'cadcraft-standards', VERSION = 1, EXT = '.ccstandards.json';
export const FILE_MAX = 80e6;   // forty photo materials at their largest
export const SECTIONS = ['hatchPatterns', 'materials', 'photoMaterials', 'viewTemplates', 'openingStyles', 'tagDefs', 'tagStyle', 'annotationSizes', 'penTable', 'drawingStandards'];
const LIMITS = { drawingStandards: DRAWSTD_MAX, hatchPatterns: MAX_PATTERNS, materials: 2000, photoMaterials: MAX_PHOTOS, viewTemplates: 500, openingStyles: STYLES_MAX, tagDefs: TAG_LIMITS.defs, tagStyle: 4, annotationSizes: ANNO_KINDS.length, penTable: 1 };
const PARTS = ['door', 'window', 'room', 'area'];
const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const fail = (key, fill = {}) => Object.assign(new Error(key), { key, fill });

const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');
const obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
/** A value with its keys in one order, so two records that say the same compare as the same. */
const stable = (v) => (Array.isArray(v) ? v.map(stable) : obj(v) ? Object.fromEntries(Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => [k, stable(v[k])])) : v);
const same = (a, b) => JSON.stringify(stable(a)) === JSON.stringify(stable(b));
const lower = (s) => String(s).toLowerCase();

// ------------------------------------------------------------------------------------------------ one entry, checked
/** Settings of a view template that only mean something in the building they were made in. */
const OWN_PLACE = { crop: (k) => k !== 'rcp', designChoice: () => true, underlay: () => true };
const carried = (kind, settings) => {
  const out = { ...settings };
  for (const [key, when] of Object.entries(OWN_PLACE)) if (when(kind)) delete out[key];
  return out;
};
const materialEntry = (m) => validateMaterial({ ...m });
const CLEAN = {
  hatchPatterns: (r) => cleanPattern(r),
  materials: (r) => materialEntry(r),
  photoMaterials: (r) => {
    const name = text(r.name, 80), size = Number(r.size), rough = Number(r.rough), bump = Number(r.bump);
    if (!/^photo-[0-9a-f]{8}$/.test(r.id || '') || !name || !(size >= 0.01 && size <= 100) || !(rough >= 0 && rough <= 1) || !(bump >= 0 && bump <= 4)
      || !/^#[0-9a-f]{6}$/i.test(r.color || '') || typeof r.png !== 'string' || r.png.length > 4_000_000 || !/^[A-Za-z0-9+/]+=*$/.test(r.png)) return null;
    return { id: r.id, name, size, rough, bump, color: r.color, png: r.png };
  },
  viewTemplates: (r) => {
    const name = text(r.name, 60);
    if (!name || BAD_KEYS.has(name) || !obj(r.settings)) return null;
    if (r.kind === 'plan') {
      const { name: n, ...settings } = cleanPlanTemplate(name, r.settings);
      checkRange(settings);
      return { name, kind: 'plan', settings };
    }
    if (!VIEW_KINDS.includes(r.kind)) return null;
    return { name, kind: r.kind, settings: carried(r.kind, cleanSettings(r.kind, r.settings)) };
  },
  openingStyles: (r) => {
    const s = cleanStyle({ ...r, id: '' });
    return s ? { name: s.name, kind: s.kind, type: s.typeKey, detail: s.detail || {}, width: s.width, height: s.height, sill: s.sill } : null;
  },
  tagDefs: (r) => {
    const { defs, errors } = readTagDefs([r]);
    return defs.length === 1 && !errors.length ? defs[0] : null;
  },
  tagStyle: (r) => {
    if (!PARTS.includes(r.part)) return null;
    const { head, ...part } = cleanTagStyle({ [r.part]: r })[r.part];
    return { part: r.part, ...part };
  },
  annotationSizes: (r) => {
    const { standard } = cleanStandard({ heights: { [String(r.kind)]: r.mm } });
    return ANNO_KINDS.includes(r.kind) && standard.heights[r.kind] !== undefined ? { kind: r.kind, mm: standard.heights[r.kind] } : null;
  },
  drawingStandards: (r) => cleanDrawStd(r),
  penTable: (r) => {
    const mode = MODES.includes(r.mode) ? r.mode : '';
    let table = '';
    if (typeof r.table === 'string') { if (r.table && !BUILTIN.includes(r.table)) return null; table = r.table; }
    else if (r.table) { const t = cleanTable(r.table); if (!t.ok) return null; table = t.table; }
    return mode || table ? { mode, table } : null;
  },
};
/** What a person calls an entry. Tag parts and annotation sizes are named by the dialog (their part / kind). */
export const NAME_OF = {
  hatchPatterns: (e) => e.name, materials: (e) => e.name, photoMaterials: (e) => e.name, viewTemplates: (e) => e.name, openingStyles: (e) => e.name, tagDefs: (e) => e.name,
  tagStyle: (e) => e.part, annotationSizes: (e) => e.kind, penTable: (e) => (typeof e.table === 'string' ? e.table : e.table.name) || e.mode, drawingStandards: (e) => e.name,
};
const RENAMEABLE = new Set(['hatchPatterns', 'materials', 'photoMaterials', 'viewTemplates', 'openingStyles', 'tagDefs', 'drawingStandards']);
/** The entry of `mine` a file's entry answers to (names without regard to case). The pen table is one per project. */
const matchOf = (section, mine, entry) => (section === 'penTable' ? mine[0] : mine.find((x) => lower(NAME_OF[section](x)) === lower(NAME_OF[section](entry))));
const bodyOf = (section, e) => {
  if (section === 'materials') { const { id, legacyName, name, ...body } = e; return { ...body, color: lower(body.color), fillColor: lower(body.fillColor) }; }
  if (section === 'photoMaterials' || section === 'openingStyles' || section === 'tagDefs' || section === 'hatchPatterns') { const { id, name, ...body } = e; return body; }
  if (section === 'viewTemplates' || section === 'drawingStandards') { const { id, name, ...body } = e; return body; }
  return e;
};

// ------------------------------------------------------------------------------------------------ the project
const projectId = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
const READ = {
  hatchPatterns: (w) => readPatterns(w),
  materials: (w) => readMaterials(w).map(materialEntry),
  photoMaterials: (w) => readPhotos(w.api, w.mid).records,
  viewTemplates: (w) => [
    ...readTemplates(w).map(({ name, ...settings }) => ({ name, kind: 'plan', settings })),
    ...readKindTemplates(w).map((t) => ({ name: t.name, kind: t.kind, settings: carried(t.kind, t.settings) })),
  ],
  openingStyles: (w) => readStyles(w).map((s) => ({ name: s.name, kind: s.kind, type: s.typeKey, detail: s.detail || {}, width: s.width, height: s.height, sill: s.sill })),
  tagDefs: (w) => readProjectDefs(w),
  drawingStandards: (w) => readDrawStd(w).own,
  tagStyle: (w) => { const style = readTagStyleW(w); return PARTS.map((part) => { const { head, ...p } = style[part]; return { part, ...p }; }); },
  annotationSizes: (w) => Object.entries(readAnnoStandard(w).heights).map(([kind, mm]) => ({ kind, mm })),
  penTable: (w) => {
    const { mode, table } = readPrintStyle(w);
    if (!mode && !table) return [];
    return [{ mode, table: !table ? '' : BUILTIN.includes(table.name) ? table.name : table }];
  },
};
export function collect(w) {
  const sections = {}, leftOut = [];
  for (const s of SECTIONS) {
    try { sections[s] = JSON.parse(JSON.stringify(READ[s](w))); }   // plain objects, as a file would give them
    catch (e) { sections[s] = []; leftOut.push({ section: s, name: '', why: 'stdfile.why.corrupt' }); }
  }
  return { sections, leftOut };
}

export function fileText(w, projectName = '') {
  const { sections, leftOut } = collect(w), counts = {};
  const out = {};
  for (const s of SECTIONS) if (sections[s].length) { out[s] = sections[s]; counts[s] = sections[s].length; }
  return { text: JSON.stringify({ format: FORMAT, version: VERSION, unit: 'mm', from: { app: 'bimcraft', project: text(projectName, 120) }, sections: out }, null, 2) + '\n', counts, leftOut };
}

// ------------------------------------------------------------------------------------------------ the file (untrusted)
export function parseStandards(source) {
  const no = (reason) => ({ ok: false, reason, newer: false, sections: {}, leftOut: [], from: '' });
  if (typeof source !== 'string' || source.length > FILE_MAX) return no('stdfile.err.big');
  let doc;
  try { doc = JSON.parse(source.replace(/^﻿/, '')); } catch (e) { return no('stdfile.err.json'); }
  if (!obj(doc) || doc.format !== FORMAT || !Number.isInteger(doc.version) || doc.version < 1 || !obj(doc.sections)) return no('stdfile.err.format');
  const newer = doc.version > VERSION;
  if (!newer && doc.unit !== 'mm') return no('stdfile.err.unit');
  const sections = {}, leftOut = [];
  for (const key of Object.keys(doc.sections).slice(0, 100)) if (!SECTIONS.includes(key)) leftOut.push({ section: '', name: text(key, 60) || '?', why: 'stdfile.why.unknown' });
  for (const s of SECTIONS) {
    const list = Object.prototype.hasOwnProperty.call(doc.sections, s) ? doc.sections[s] : [];
    sections[s] = [];
    if (!Array.isArray(list)) { leftOut.push({ section: s, name: '', why: 'stdfile.why.bad' }); continue; }
    const seen = new Set();
    for (const raw of list.slice(0, LIMITS[s])) {
      let e = null;
      try { e = obj(raw) ? CLEAN[s](raw) : null; } catch (x) { e = null; }
      const name = e ? String(NAME_OF[s](e)) : text(raw?.name ?? raw?.kind ?? raw?.part, 60);
      if (!e) { leftOut.push({ section: s, name: name || '?', why: newer ? 'stdfile.why.newer' : 'stdfile.why.bad' }); continue; }
      if (seen.has(lower(name))) { leftOut.push({ section: s, name, why: 'stdfile.why.dup' }); continue; }
      seen.add(lower(name));
      sections[s].push(e);
    }
    if (list.length > LIMITS[s]) leftOut.push({ section: s, name: String(list.length - LIMITS[s]), why: 'stdfile.why.many' });
  }
  return { ok: true, reason: '', newer, sections, leftOut, from: text(doc.from?.project, 120) };
}

// ------------------------------------------------------------------------------------------------ compare
export const itemId = (section, i) => section + ':' + i;
export function compare(w, parsed) {
  const mine = collect(w), items = [];
  const broken = new Set(mine.leftOut.map((x) => x.section));
  for (const s of SECTIONS) {
    if (broken.has(s)) continue;   // this project's own record of them cannot be read: nothing is written over it
    (parsed.sections[s] || []).forEach((entry, i) => {
      const have = matchOf(s, mine.sections[s], entry);
      let status = !have ? 'new' : same(bodyOf(s, have), bodyOf(s, entry)) ? 'same' : 'differs';
      // a project always has a tag style: an untouched part has nothing of yours to lose
      if (s === 'tagStyle' && status === 'differs' && same(have, { part: entry.part, ...cleanTagStyle(null)[entry.part] })) status = 'new';
      if (s === 'tagStyle' && !have && same(bodyOf(s, entry), { part: entry.part, ...DEFAULT_STYLE[entry.part] })) status = 'same';
      items.push({ id: itemId(s, i), section: s, name: String(NAME_OF[s](entry)), status, rename: status === 'differs' && RENAMEABLE.has(s),
        // one name is one view template: a floor plan's cannot take a section's place
        replace: status === 'differs' && !(s === 'viewTemplates' && have.kind !== entry.kind), kind: entry.kind });
    });
  }
  return { items, leftOut: [...parsed.leftOut, ...mine.leftOut] };
}

// ------------------------------------------------------------------------------------------------ bring in
const NAME_MAX = { hatchPatterns: 31, materials: 100, photoMaterials: 80, viewTemplates: 60, openingStyles: 60, tagDefs: TAG_LIMITS.name, drawingStandards: 64 };
export function freeName(section, name, taken) {
  if (!taken.has(lower(name))) return name;
  const max = NAME_MAX[section];
  for (let n = 2; ; n++) {
    const tail = section === 'hatchPatterns' ? '_' + n : section === 'tagDefs' ? ' ' + n : ' (' + n + ')';
    const c = name.slice(0, max - tail.length) + tail;
    if (!taken.has(lower(c))) return c;
  }
}
/** A name a person typed, held to the section's own rules; throws when nothing usable is left. */
export function typedName(section, raw) {
  let n = text(String(raw ?? ''), NAME_MAX[section]);
  if (section === 'hatchPatterns') { n = n.toUpperCase().replace(/\s+/g, '_'); if (!isPatName(n)) throw fail('stdfile.err.name', { name: n }); }
  if (section === 'tagDefs' && !TAG_NAME_RE.test(n)) throw fail('stdfile.err.name', { name: n });
  if (section === 'openingStyles') n = cleanName(n);
  if (!n || BAD_KEYS.has(n)) throw fail('stdfile.err.name', { name: n });
  return n;
}
const patternsNeeded = (m) => [m.pattern, m.surfacePattern?.startsWith('pat:') ? m.surfacePattern.slice(4) : null].filter(Boolean);
const TAG_REF = 'p:' + TAGS_PSET + '.';

export function applyOp(parsed, choices, report = {}) {
  const file = JSON.parse(JSON.stringify(parsed.sections)), picked = { ...choices };
  return op((w) => {
    const pj = projectId(w);
    if (pj === undefined) throw fail('stdfile.err.noproject');
    Object.assign(report, { added: 0, replaced: 0, renamed: 0, also: [] });
    const { items } = compare(w, { sections: file, leftOut: [] }), mine = collect(w).sections;
    const byId = new Map(items.map((x) => [x.id, x]));
    const todo = new Map();   // section → [{ entry, have, action, name }]
    const want = (section, i, action, typed) => {
      const item = byId.get(itemId(section, i));
      if (!item || item.status === 'same') return null;
      const entry = file[section][i], have = matchOf(section, mine[section], entry);
      let act = action;
      if (act === 'replace' && have && !item.replace) return null;
      if (act === 'add' && item.status === 'differs') return null;   // keep mine unless told otherwise
      if (act === 'add' && have) act = 'replace';   // a tag part or a size that only the program's own value held
      if (!have) act = 'add';
      const t = { i, entry, have, action: act, typed };
      if (!todo.has(section)) todo.set(section, []);
      todo.get(section).push(t);
      return t;
    };
    for (const s of SECTIONS) (file[s] || []).forEach((e, i) => { const c = picked[itemId(s, i)]; if (c && ['add', 'replace', 'rename'].includes(c.action)) want(s, i, c.action, c.name); });
    // a chosen material that draws with a pattern, or tag that prints a field, the project does not have brings it along
    const along = (section, name) => {
      const i = (file[section] || []).findIndex((x) => lower(x.name) === lower(name));
      if (i < 0 || mine[section].some((x) => lower(x.name) === lower(name)) || todo.get(section)?.some((t) => t.i === i)) return;
      if (want(section, i, 'add')) report.also.push({ section, name: file[section][i].name });
    };
    for (const t of todo.get('materials') || []) for (const p of patternsNeeded(t.entry)) along('hatchPatterns', p);
    for (const t of todo.get('tagStyle') || []) if (t.entry.second.startsWith(TAG_REF)) along('tagDefs', t.entry.second.slice(TAG_REF.length));

    /** The name an entry goes in under: its own, or a free one when it is added beside mine. */
    const taken = (section) => new Set(mine[section].map((x) => lower(x.name)));
    const named = (section) => {
      const used = taken(section), out = todo.get(section) || [];
      for (const t of out) {
        if (t.action === 'replace') { t.name = t.have.name; report.replaced++; continue; }
        const own = t.action === 'rename' ? typedName(section, t.typed || freeName(section, t.entry.name, used)) : t.entry.name;
        t.name = freeName(section, own, used);
        used.add(lower(t.name));
        report[t.action === 'rename' ? 'renamed' : 'added']++;
      }
      return out;
    };

    // hatch patterns first: what was renamed is what the chosen materials must name
    const patternName = new Map();
    const pats = named('hatchPatterns');
    if (pats.length) {
      let list = readPatterns(w);
      for (const t of pats) {
        const p = { ...t.entry, name: t.name };
        list = t.action === 'replace' ? list.map((x) => (x.name === t.have.name ? p : x)) : [...list, p];
        patternName.set(t.entry.name, t.name);
      }
      if (list.length > MAX_PATTERNS) throw fail('stdfile.err.many');
      writePatterns(w, list);
    }
    for (const t of named('materials')) {
      const m = { ...t.entry, name: t.name };
      if (m.pattern && patternName.has(m.pattern)) m.pattern = patternName.get(m.pattern);
      if (m.surfacePattern?.startsWith('pat:') && patternName.has(m.surfacePattern.slice(4))) m.surfacePattern = 'pat:' + patternName.get(m.surfacePattern.slice(4));
      const lib = readMaterials(w);
      if (t.action === 'replace') { const old = lib.find((x) => lower(x.name) === lower(t.name)); m.id = old.id; m.legacyName = old.legacyName; m.name = old.name; }   // what is built of it follows
      else {
        const base = m.id;
        for (let n = 2; lib.some((x) => x.id === m.id); n++) m.id = base + '-s' + n;
        m.legacyName = m.name;
      }
      saveMaterial(w, m);
    }
    const photos = named('photoMaterials');
    if (photos.length) {
      let list = readPhotos(w.api, w.mid).records;
      for (const t of photos) {
        if (t.action === 'replace') { list = list.map((x) => (lower(x.name) === lower(t.name) ? { ...t.entry, id: x.id, name: x.name } : x)); continue; }
        let id = t.entry.id;
        for (let n = 0; list.some((x) => x.id === id); n++) id = 'photo-' + ((parseInt(t.entry.id.slice(6), 16) + n + 1) % 0x100000000).toString(16).padStart(8, '0');
        list = [...list, { ...t.entry, id, name: t.name }];
      }
      if (list.length > MAX_PHOTOS) throw fail('stdfile.err.photos', { n: MAX_PHOTOS });
      writePhotos(w, list);
    }
    // view templates: views that follow a replaced name follow the new settings; what belongs to this building stays
    const kinds = readKindTemplates(w);
    for (const t of named('viewTemplates')) {
      const { kind, settings } = t.entry;
      if (kind === 'plan') { w.upsertPset(pj, TEMPLATES_PSET, [[t.name, 'IFCTEXT', JSON.stringify(settings)]]); continue; }
      const own = t.action === 'replace' ? kinds.find((x) => x.name === t.name)?.settings : null;
      w.upsertPset(pj, KIND_PSET, [[t.name, 'IFCTEXT', JSON.stringify({ kind, settings: cleanSettings(kind, { ...own, ...settings }) })]]);
    }
    const styles = named('openingStyles');
    if (styles.length) {
      let list = readStyles(w);
      const changed = [];
      for (const t of styles) {
        const id = t.action === 'replace' ? list.find((x) => lower(x.name) === lower(t.name)).id : 'ostyle-' + val(w.guid());
        const st = cleanStyle({ ...t.entry, typeKey: t.entry.type, id, name: t.name });
        if (t.action === 'replace') { list = list.map((x) => (x.id === id ? st : x)); changed.push(id); } else list = [...list, st];
      }
      writeStyles(w, list);
      restyleIn(w, changed);
    }
    const tagName = new Map();
    const tags = named('tagDefs');
    if (tags.length) {
      let list = readProjectDefs(w);
      for (const t of tags) {
        const d = { ...t.entry, name: t.name };
        list = t.action === 'replace' ? list.map((x) => (lower(x.name) === lower(t.name) ? d : x)) : [...list, d];
        tagName.set(lower(t.entry.name), t.name);
      }
      if (list.length > TAG_LIMITS.defs) throw fail('stdfile.err.many');
      w.upsertPset(pj, TAGDEFS_PSET, [['Definitions', 'IFCTEXT', defsJson(list)], ['Format', 'IFCLABEL', TAGDEFS_FORMAT]]);
    }
    const parts = todo.get('tagStyle') || [];
    if (parts.length) {
      const style = readTagStyleW(w), next = { ...style };
      for (const t of parts) {
        const { part, ...p } = t.entry;
        if (p.second.startsWith(TAG_REF)) { const n = tagName.get(lower(p.second.slice(TAG_REF.length))); if (n) p.second = TAG_REF + n; }
        next[part] = { ...p, ...(style[part].head ? { head: style[part].head } : {}) };
        report.replaced++;
      }
      w.upsertPset(pj, STYLE_PSET, [['Style', 'IFCTEXT', JSON.stringify({ format: TAG_STYLE_FORMAT, style: cleanTagStyle(next) })]]);
    }
    const sizes = todo.get('annotationSizes') || [];
    if (sizes.length) {
      const heights = { ...readAnnoStandard(w).heights };
      for (const t of sizes) { heights[t.entry.kind] = t.entry.mm; report[t.action === 'replace' ? 'replaced' : 'added']++; }
      w.upsertPset(pj, ANNO_PSET, [['Heights', 'IFCTEXT', JSON.stringify({ format: ANNO_FORMAT, version: ANNO_VERSION, heights: cleanStandard({ heights }).standard.heights })]]);
    }
    const drawStds = named('drawingStandards');   // MW.1687
    if (drawStds.length) {
      let list = readDrawStd(w).own;
      for (const t of drawStds) {
        if (t.action === 'replace') { list = list.map((x) => (lower(x.name) === lower(t.name) ? { ...t.entry, id: x.id, name: x.name } : x)); continue; }
        list = [...list, { ...t.entry, id: list.some((x) => x.id === t.entry.id) ? newDrawId() : t.entry.id, name: t.name }];
      }
      if (list.length > DRAWSTD_MAX) throw fail('stdfile.err.many');
      w.upsertPset(pj, DRAWSTD_PSET, [['own', 'IFCTEXT', JSON.stringify({ format: 'cadcraft-drawstd', version: 1, standards: list })]]);
    }
    for (const t of todo.get('penTable') || []) {
      const { mode, table } = t.entry;
      const tableText = typeof table === 'string' ? table : JSON.stringify(table);
      w.upsertPset(pj, PRINT_PSET, [['Mode', 'IFCLABEL', mode], ['Table', 'IFCTEXT', tableText]]);
      report[t.action === 'replace' ? 'replaced' : 'added']++;
    }
    if (!report.added && !report.replaced && !report.renamed) throw fail('stdfile.err.nothing');
    return { id: pj, ids: [] };
  });
}

/** The built-in table a name stands for, for the dialog. */
export const tableOfName = (n) => builtinTable(n);
