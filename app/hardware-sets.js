/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hardware-sets.js — door hardware sets (MW.756): named lists of items given to doors, the hardware schedule and two checks.
 * No DOM: tools/bimcraft-test/hardware-sets-test.mjs runs it in Node; hardware-sets-ui.js is the dialog.
 *
 *   sets         property set CadCraft_HardwareSets on IfcProject: Sets (IfcText, JSON), Format 'cadcraft-hardware-sets 1'
 *                { name, items: [{ kind, qty, description, finish }] }
 *   assignment   the door's "Hardware set" tag (tags.js: CadCraft_Tags on the door), whose value is the set's name, so the
 *                documents, the tag schedule and Find read it as before
 *
 *   cleanSets(raw) → { sets, errors: [{ key, fill }] }          untrusted (the IFC and a loaded file are)
 *   readSets(w) → sets        readDoors(w) → [{ id, guid, mark, level, set, fire }]   (fire: '' = not rated)
 *   saveSetOp(set, { previous }) · deleteSetOp(name) · assignOp(guids, name | null) · loadSetsOp(sets)    each one undo step
 *   checkDoors(doors, sets) → { noSet, unknown, noCloser }      hardwareSchedule(doors, sets, { t }) → schedule | null
 *   addSetColumn(all, doors, label, varies)     setsFile(sets) → text     readSetsFile(text) → { sets, errors }
 */
import { ModelWriter } from './model-write.js';
import { ids, val } from './ifc-util.js';
import { propReader } from './schedule-layouts.js';
import { TAGS_PSET, TAGDEFS_PSET, TAGDEFS_FORMAT, LIMITS as TAG_LIMITS, readProjectDefs, defsJson, projectId, ownTags, dropTags } from './tags.js';

export const SETS_PSET = 'CadCraft_HardwareSets';
export const SETS_FORMAT = 'cadcraft-hardware-sets 1';
export const HARDWARE_TAG = 'Hardware set';
export const ITEM_KINDS = ['hinge', 'lock', 'latch', 'handle', 'closer', 'stop', 'seal', 'bolt', 'exit', 'holder', 'plate', 'viewer', 'other'];
export const LIMITS = { sets: 200, items: 60, qty: 999, name: 60, text: 120, file: 1024 * 1024 };

const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
const err = (key, fill = {}) => ({ key, fill });
const fail = (key, fill = {}) => Object.assign(new Error(key), { key, fill });

/** Sets as they are kept: a bare list, { sets: [...] } or the JSON of either. A bad set or item is dropped and said. */
export function cleanSets(raw) {
  let obj = raw;
  if (typeof raw === 'string') { try { obj = JSON.parse(raw); } catch (e) { return { sets: [], errors: [err('hw.err.file')] }; } }
  const list = Array.isArray(obj) ? obj : obj && Array.isArray(obj.sets) ? obj.sets : null;
  if (!list) return { sets: [], errors: [err('hw.err.file')] };
  const sets = [], errors = [];
  for (const s of list.slice(0, LIMITS.sets)) {
    const name = clean(s?.name, LIMITS.name);
    if (!name) { errors.push(err('hw.err.name')); continue; }
    if (sets.some((x) => same(x.name, name))) { errors.push(err('hw.err.dup', { name })); continue; }
    const items = [];
    for (const it of (Array.isArray(s.items) ? s.items : []).slice(0, LIMITS.items)) {
      const qty = Number(it?.qty);
      if (!Number.isInteger(qty) || qty < 1 || qty > LIMITS.qty) { errors.push(err('hw.err.qty', { name, max: LIMITS.qty })); continue; }
      items.push({ kind: ITEM_KINDS.includes(it.kind) ? it.kind : 'other', qty, description: clean(it.description, LIMITS.text), finish: clean(it.finish, LIMITS.text) });
    }
    if (Array.isArray(s.items) && s.items.length > LIMITS.items) errors.push(err('hw.err.items', { name, max: LIMITS.items }));
    sets.push({ name, items });
  }
  if (list.length > LIMITS.sets) errors.push(err('hw.err.sets', { max: LIMITS.sets }));
  return { sets, errors };
}
const json = (sets) => JSON.stringify({ format: 'cadcraft-hardware-sets', version: 1, sets });
export const setsFile = (sets) => JSON.stringify({ format: 'cadcraft-hardware-sets', version: 1, sets }, null, 2) + '\n';
export function readSetsFile(text) {
  if (String(text).length > LIMITS.file) return { sets: [], errors: [err('hw.err.file')] };
  let obj;
  try { obj = JSON.parse(text); } catch (e) { obj = null; }
  if (!obj || obj.format !== 'cadcraft-hardware-sets') return { sets: [], errors: [err('hw.err.file')] };
  return cleanSets(obj);
}

export function readSets(w) {
  const p = projectId(w);
  if (p === null) return [];
  const ps = w.readPset(p, SETS_PSET);
  return ps && typeof ps.Sets === 'string' ? cleanSets(ps.Sets).sets : [];
}

// ------------------------------------------------------------------------------------------------ the doors
const NOT_RATED = /^(0+([.,]0+)?\s*(m|min|mins|minutes|h|hr|hours)?|no|none|n\/?a|nr|false|unrated|not rated|non[- ]?rated|-+|—|–)?$/i;
/** A fire rating value as text, '' when it says the door is not rated. */
export function fireText(v) {
  if (v === false || v === null || v === undefined) return '';
  const s = String(v).trim();
  return NOT_RATED.test(s) ? '' : s;
}
/** Every door of the model, by level then mark. */
export function readDoors(w) {
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCDOOR', true); } catch (e) { list = []; }
  if (!list.length) return [];
  const level = new Map();
  for (const rid of ids(w.api, w.mid, 'IFCRELCONTAINEDINSPATIALSTRUCTURE')) {
    const r = w.api.GetLine(w.mid, rid, false), s = r?.RelatingStructure?.value;
    if (!s) continue;
    const name = String(val(w.api.GetLine(w.mid, s, false)?.Name) || '');
    for (const h of r.RelatedElements || []) level.set(h.value, name);
  }
  for (const rid of ids(w.api, w.mid, 'IFCRELAGGREGATES')) {   // MW.1475: a door that is a part (of a curtain wall) has its whole's level
    const r = w.api.GetLine(w.mid, rid, false), name = level.get(r?.RelatingObject?.value);
    if (name !== undefined) for (const h of r.RelatedObjects || []) if (!level.has(h.value)) level.set(h.value, name);
  }
  const read = propReader(w);
  const doors = list.map((id) => {
    const l = w.api.GetLine(w.mid, id, false);
    const set = read(id, TAGS_PSET + '.hardwareset') || read(id, 'ironmongery');
    const fire = read(id, TAGS_PSET + '.firerating') || read(id, 'firerating');
    return { id, guid: val(l.GlobalId), mark: String(val(l.Tag) || val(l.Name) || id), level: level.get(id) || '',
      set: set && typeof set.value === 'string' ? clean(set.value, LIMITS.name) : '', fire: fire ? fireText(fire.value) : '' };
  });
  return doors.sort((a, b) => a.level.localeCompare(b.level, undefined, { numeric: true }) || a.mark.localeCompare(b.mark, undefined, { numeric: true }));
}
export const setOf = (door, sets) => (door.set ? sets.find((s) => same(s.name, door.set)) || null : null);

export function checkDoors(doors, sets) {
  return {
    noSet: doors.filter((d) => !d.set),
    unknown: doors.filter((d) => d.set && !setOf(d, sets)),
    noCloser: doors.filter((d) => { const s = d.fire && setOf(d, sets); return !!s && !s.items.some((i) => i.kind === 'closer'); }),
  };
}

// ------------------------------------------------------------------------------------------------ the changes
const op = (fn) => (ed) => { const w = new ModelWriter(ed.W, ed.api, ed.mid); return w.run(() => fn(w)); };
const projectOr = (w) => { const p = projectId(w); if (p === null) throw fail('hw.err.noproject'); return p; };
const writeSets = (w, p, sets) => w.upsertPset(p, SETS_PSET, [['Sets', 'IFCTEXT', json(sets)], ['Format', 'IFCLABEL', SETS_FORMAT]]);
const result = (p, touched, more = {}) => ({ id: p, ids: [p, ...touched], made: new Map(), ...more });

/** The project's "Hardware set" tag definition: made when missing; a pick list, when the project keeps one, follows the sets. */
function tagDef(w, p, { add = null, rename = null } = {}) {
  const defs = readProjectDefs(w);
  let def = defs.find((d) => same(d.name, HARDWARE_TAG)), changed = false;
  if (def && def.kind !== 'text') throw fail('hw.err.tagkind', { tag: def.name });
  if (!def) {
    if (!add) return HARDWARE_TAG;
    if (defs.length >= TAG_LIMITS.defs) throw fail('hw.err.tagfull');
    def = { name: HARDWARE_TAG, kind: 'text', values: [], classes: ['IfcDoor'] };
    defs.push(def); changed = true;
  }
  if (def.values.length) {
    if (rename) { const i = def.values.findIndex((v) => same(v, rename[0])); if (i >= 0) { def.values[i] = rename[1]; changed = true; } }
    if (add && !def.values.some((v) => same(v, add))) { if (def.values.length >= TAG_LIMITS.values) throw fail('hw.err.tagfull'); def.values.push(add); changed = true; }
  }
  if (changed) w.upsertPset(p, TAGDEFS_PSET, [['Definitions', 'IFCTEXT', defsJson(defs)], ['Format', 'IFCLABEL', TAGDEFS_FORMAT]]);
  return def.name;
}
const giveTag = (w, id, tag, name) => { ownTags(w, id); w.upsertPset(id, TAGS_PSET, [[tag, 'IFCLABEL', name]]); };
/** The doors whose OWN tag names this set. */
function doorsNaming(w, name) {
  return readDoors(w).filter((d) => same(d.set, name)).map((d) => d.id).filter((id) => {
    const ps = w.readPset(id, TAGS_PSET);
    return !!ps && Object.entries(ps).some(([k, v]) => same(k, HARDWARE_TAG) && same(v, name));
  });
}

/** Add a set, or change the one called `previous` (a new name goes to its doors in the same step). */
export function saveSetOp(set, { previous = null } = {}) {
  const r = cleanSets([set]);
  if (r.errors.length) throw fail(r.errors[0].key, r.errors[0].fill);
  const next = r.sets[0];
  return op((w) => {
    const p = projectOr(w), sets = readSets(w);
    const at = previous ? sets.findIndex((s) => same(s.name, previous)) : -1;
    if (sets.some((s, i) => i !== at && same(s.name, next.name))) throw fail('hw.err.dup', { name: next.name });
    const old = at >= 0 ? sets[at].name : null;
    if (at >= 0) sets[at] = next; else { if (sets.length >= LIMITS.sets) throw fail('hw.err.sets', { max: LIMITS.sets }); sets.push(next); }
    writeSets(w, p, sets);
    const touched = [];
    if (old && old !== next.name) {
      const list = doorsNaming(w, old);
      const tag = tagDef(w, p, { rename: [old, next.name], add: list.length ? next.name : null });
      for (const id of list) { giveTag(w, id, tag, next.name); touched.push(id); }
    }
    return result(p, touched, { sets });
  });
}
/** Remove a set; the doors that name it lose the name. */
export function deleteSetOp(name) {
  return op((w) => {
    const p = projectOr(w), sets = readSets(w);
    const keep = sets.filter((s) => !same(s.name, name));
    if (keep.length === sets.length) throw fail('hw.err.gone', { name });
    const list = doorsNaming(w, name);
    writeSets(w, p, keep);
    for (const id of list) dropTags(w, id, [HARDWARE_TAG]);
    return result(p, list, { sets: keep, cleared: list.length });
  });
}
/** Give a set (null = take it off) to doors named by GlobalId. */
export function assignOp(guids, name) {
  const want = new Set((guids || []).map(String));
  if (!want.size) throw fail('hw.err.nodoors');
  return op((w) => {
    const p = projectOr(w);
    const doors = readDoors(w).filter((d) => want.has(d.guid));
    if (!doors.length) throw fail('hw.err.nodoors');
    if (name === null) {
      let n = 0;
      for (const d of doors) n += dropTags(w, d.id, [HARDWARE_TAG]);
      if (!n) throw fail('hw.err.nothing');
    } else {
      const set = readSets(w).find((s) => same(s.name, name));
      if (!set) throw fail('hw.err.gone', { name });
      const tag = tagDef(w, p, { add: set.name });
      for (const d of doors) giveTag(w, d.id, tag, set.name);
    }
    return { id: doors[0].id, ids: doors.map((d) => d.id), made: new Map(), doors: doors.length };
  });
}
/** Sets from a file: one of the same name is replaced, the others are added. */
export function loadSetsOp(loaded) {
  const r = cleanSets(loaded);
  if (!r.sets.length) throw fail('hw.err.file');
  return op((w) => {
    const p = projectOr(w), sets = readSets(w);
    let added = 0, replaced = 0;
    for (const s of r.sets) {
      const at = sets.findIndex((x) => same(x.name, s.name));
      if (at >= 0) { sets[at] = { name: sets[at].name, items: s.items }; replaced++; } else { sets.push(s); added++; }
    }
    if (sets.length > LIMITS.sets) throw fail('hw.err.sets', { max: LIMITS.sets });
    writeSets(w, p, sets);
    return result(p, [], { sets, added, replaced });
  });
}

// ------------------------------------------------------------------------------------------------ the schedules
/** Item totals over all doors: one line per kind, description and finish. null when no door has a set with items. */
export function hardwareSchedule(doors, sets, { t }) {
  const lines = new Map();
  for (const d of doors) {
    const s = setOf(d, sets);
    for (const it of s?.items || []) {
      const key = [it.kind, it.description.toLowerCase(), it.finish.toLowerCase()].join('\u0000');
      if (!lines.has(key)) lines.set(key, { ...it, qty: 0, doors: new Set(), sets: new Set() });
      const l = lines.get(key);
      l.qty += it.qty; l.doors.add(d.id); l.sets.add(s.name);
    }
  }
  if (!lines.size) return null;
  const list = [...lines.values()].sort((a, b) => ITEM_KINDS.indexOf(a.kind) - ITEM_KINDS.indexOf(b.kind) || a.description.localeCompare(b.description) || a.finish.localeCompare(b.finish));
  const head = [t('hw.item'), t('hw.description'), t('hw.finish'), t('hw.qty'), t('hw.sch.doors'), t('hw.sch.sets')];
  const col = (id, kind = 'text', sum = false) => ({ id, kind, sum });
  const cols = [col('item'), col('description'), col('finish'), col('quantity', 'count', true), col('doors', 'count'), col('sets')];
  const rows = list.map((l) => [t('hw.kind.' + l.kind), l.description, l.finish, String(l.qty), String(l.doors.size), [...l.sets].join(', ')]);
  const c = checkDoors(doors, sets);
  const notes = [t('hw.sch.note')];
  if (c.noSet.length) notes.push(t('hw.check.noset', { list: marks(c.noSet) }));
  if (c.unknown.length) notes.push(t('hw.check.unknown', { list: marks(c.unknown) }));
  if (c.noCloser.length) notes.push(t('hw.check.nocloser', { list: marks(c.noCloser) }));
  return { title: t('hw.sch.title'), head, cols, rows, vals: list.map((l) => [null, null, null, l.qty, l.doors.size, null]), ids: list.map((l) => [...l.doors]),
    total: [t('model.sch.total'), '', '', String(list.reduce((n, l) => n + l.qty, 0)), '', ''], note: notes.join(' ') };
}
export const marks = (doors, max = 20) => doors.slice(0, max).map((d) => d.mark).join(', ') + (doors.length > max ? ' +' + (doors.length - max) : '');

/** The door schedule names each row's set (a column at its right end), once the project has sets or a door names one. */
export function addSetColumn(all, doors, label, varies = '…') {
  const sc = all?.doors;
  if (!sc || !Array.isArray(sc.ids) || sc.ids.length !== sc.rows.length || sc.hardware) return all;
  const byId = new Map(doors.map((d) => [d.id, d.set]));
  sc.head = [...sc.head, label];
  sc.rows = sc.rows.map((row, i) => {
    const vs = new Set([].concat(sc.ids[i]).map((id) => byId.get(id) || ''));
    return [...row, vs.size === 1 ? [...vs][0] : varies];
  });
  if (sc.total) sc.total = [...sc.total, ''];
  sc.hardware = true;
  return all;
}
