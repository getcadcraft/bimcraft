/* SPDX-License-Identifier: Apache-2.0 */
/**
 * project-info.js — project information with fields and groups of your own (0.13 MW.83, lane 1: the store; no DOM).
 * node bin/test-bimcraft.mjs --project-info runs it in Node (tools/bimcraft-test/project-info-test.mjs).
 *
 * Kept on the IfcProject as plain property sets any IFC program reads:
 *   one set per group   named as the group where that is a legal name (else CadCraft_Info_<group id>); one property per field,
 *                       named as the field: text / link IfcLabel, long text IfcText, date IfcLabel 'YYYY-MM-DD', number IfcReal,
 *                       yes or no IfcBoolean. A field with no value has no property.
 *   CadCraft_ProjectInfo  our index: Definitions (IfcText, JSON { groups: [{ id, name, set, fields: [{ key, name, kind }] }] }) and
 *                       Format 'cadcraft-projectinfo 1' — it keeps the order, the kinds and the stable keys.
 * Project's name, long name and phase ARE the IfcProject attributes (one truth; ifc-model.js projectInfo() and schedule-data.js
 * projectName keep reading them). A property set on the project that is not in the index (from another program) shows as a group
 * of text fields (foreign: true): read, and a changed value is written back as text; it is never deleted here.
 * Keys are 'group.field' made from the first names (lower case letters and digits); a rename keeps the key.
 *
 *   readyGroups(t?) → groups                         the five ready groups, empty; t(key, english) names them in the page's language
 *   readProjectInfo(w, { t? }) → { groups: [{ id, name, foreign?, fields: [{ key, name, kind, value }] }] }
 *   cleanInfo(raw, { t? }) → { info, errors: [{ key, fill }] }   untrusted (a file, a CSV, the form): bad rows dropped and each said
 *   saveInfoOp(info) → op for IfcEditor.modelChange              one undo step; values and index written, the project attributes set
 *   clearValuesOp() → op                                          every value emptied, groups and fields kept (a template)
 *   infoValue(info, key) → value | null         infoText(info, key) → text as printed ('' when empty)
 *   infoCsv(info) → text        readInfoCsv(text, info) → { info, changed, errors }   values taken by key into a copy of `info`
 *   newKey(info, groupId, name) → key           a key for a new field; newGroupId(info, name) → id
 *   LIMITS, KINDS
 */
import { ModelWriter } from './model-write.js';
import { ids, val, deleteLine } from './ifc-util.js';

export const INDEX_PSET = 'CadCraft_ProjectInfo';
export const INDEX_FORMAT = 'cadcraft-projectinfo 1';
/** MW.1259 the code editions the project has adopted: rows of { name, edition, adopted: 'YYYY-MM-DD' | '', note }, in a set of their own. */
export const CODES_PSET = 'CadCraft_CodesAdopted';
export const CODE_LIMITS = { rows: 100, name: 120, edition: 40, note: 300 };
export const KINDS = ['text', 'longtext', 'date', 'number', 'yesno', 'link'];
export const LIMITS = { groups: 40, fields: 500, name: 60, text: 300, longtext: 4000, link: 500, csv: 400000 };
const IFC_TYPE = { text: 'IFCLABEL', longtext: 'IFCTEXT', date: 'IFCLABEL', number: 'IFCREAL', yesno: 'IFCBOOLEAN', link: 'IFCLABEL' };
const SET_RE = /^[A-Za-z][A-Za-z0-9 _.-]{0,59}$/;
const PROJECT_FIELDS = [['name', 'Name', 'Name'], ['longname', 'Long name', 'LongName'], ['phase', 'Phase', 'Phase']]; // i18n-ignore: English fallback given to the t(key, english) of the pi.f keys
const CTRL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
const err = (key, fill = {}) => ({ key, fill });
const fail = (key, fill = {}) => Object.assign(new Error(key), { key, fill });
const oneLine = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const slug = (s) => String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 24);
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;

/** The ready groups, empty. t(key, english) gives the words in the page's language (the file keeps what the person saw). */
export function readyGroups(t = (k, en) => en) {
  const f = (key, en, kind = 'text') => ({ key, name: t('pi.f.' + key, en), kind, value: null });
  return [
    { id: 'project', name: t('pi.g.project', 'Project'), fields: [f('project.name', 'Name'), f('project.longname', 'Long name'), f('project.phase', 'Phase'), f('project.number', 'Project number'), f('project.description', 'Description', 'longtext')] }, // i18n-ignore: English fallback given to the t(key, english) of the pi.f keys
    { id: 'site', name: t('pi.g.site', 'Site'), fields: [f('site.address', 'Address', 'longtext'), f('site.plot', 'Plot number'), f('site.zoning', 'Zoning')] }, // i18n-ignore: English fallback given to the t(key, english) of the pi.f keys
    { id: 'client', name: t('pi.g.client', 'Client'), fields: [f('client.name', 'Name'), f('client.address', 'Address', 'longtext'), f('client.phone', 'Phone'), f('client.email', 'Email', 'link')] },
    { id: 'designteam', name: t('pi.g.designteam', 'Design team'), fields: [f('designteam.architect', 'Architect'), f('designteam.structure', 'Structural engineer'), f('designteam.services', 'Services engineer'), f('designteam.drawnby', 'Drawn by')] }, // i18n-ignore: English fallback given to the t(key, english) of the pi.f keys
    { id: 'approvals', name: t('pi.g.approvals', 'Approvals'), fields: [f('approvals.authority', 'Authority'), f('approvals.reference', 'Reference'), f('approvals.submitted', 'Date submitted', 'date'), f('approvals.granted', 'Date granted', 'date')] }, // i18n-ignore: English fallback given to the t(key, english) of the pi.f keys
  ];
}

/** A value as its kind keeps it; '' / null = no value. */
export function checkInfoValue(kind, value) {
  if (value === null || value === undefined) return { ok: true, value: null };
  if (kind === 'yesno') {
    if (typeof value === 'string' && value.trim() === '') return { ok: true, value: null };
    const s = String(value).trim().toLowerCase();
    if (value === true || ['1', 'yes', 'true', 'y', 'si', 'sí'].includes(s)) return { ok: true, value: true };
    if (value === false || ['0', 'no', 'false', 'n'].includes(s)) return { ok: true, value: false };
    return { ok: false, error: err('pi.err.yesno') };
  }
  if (kind === 'number') {
    if (typeof value === 'string' && value.trim() === '') return { ok: true, value: null };
    const n = typeof value === 'number' ? value : Number(String(value).trim().replace(',', '.'));
    return Number.isFinite(n) ? { ok: true, value: n } : { ok: false, error: err('pi.err.number', { value: String(value).slice(0, 40) }) };
  }
  if (kind === 'longtext') {
    const s = String(value).replace(/\r\n?/g, '\n').replace(CTRL, ' ').slice(0, LIMITS.longtext).trim();
    return { ok: true, value: s || null };
  }
  const s = oneLine(value, LIMITS[kind === 'link' ? 'link' : 'text']);
  if (!s) return { ok: true, value: null };
  if (kind === 'date') return isDate(s) ? { ok: true, value: s } : { ok: false, error: err('pi.err.date', { value: s.slice(0, 40) }) };
  if (kind === 'link' && /^\s*(javascript|data|vbscript):/i.test(s)) return { ok: false, error: err('pi.err.link', { value: s.slice(0, 40) }) };
  return { ok: true, value: s };
}

/** Untrusted code rows → clean rows; a row with nothing in it is dropped, a date that is not one is emptied and said. */
export function cleanCodes(raw, errors = []) {
  const out = [];
  for (const r of (Array.isArray(raw) ? raw : []).slice(0, CODE_LIMITS.rows)) {
    if (!r || typeof r !== 'object') continue;
    const row = { name: oneLine(r.name, CODE_LIMITS.name), edition: oneLine(r.edition, CODE_LIMITS.edition), adopted: oneLine(r.adopted, 40), note: oneLine(r.note, CODE_LIMITS.note) };
    if (row.adopted && !isDate(row.adopted)) { errors.push(err('pi.err.date', { value: row.adopted, name: row.name })); row.adopted = ''; }
    if (row.name || row.edition || row.adopted || row.note) out.push(row);
  }
  return out;
}
/** The codes as one text ("name edition; name edition"): what a title block or a heading prints. */
export const codesText = (codes) => (codes || []).map((c) => [c.name, c.edition].filter(Boolean).join(' ')).filter(Boolean).join('; ');

/** A group id and a field key not yet used. */
export function newGroupId(info, name) {
  const used = new Set((info.groups || []).map((g) => g.id));
  const base = slug(name) || 'group';
  let id = base, n = 2;
  while (used.has(id)) id = base + n++;
  return id;
}
export function newKey(info, groupId, name) {
  const used = new Set((info.groups || []).flatMap((g) => g.fields.map((f) => f.key)));
  const base = groupId + '.' + (slug(name) || 'field');
  let k = base, n = 2;
  while (used.has(k)) k = base + n++;
  return k;
}

/**
 * Info as the form, a file or a CSV hands it over (untrusted): limits kept, names cleaned, ids and keys made stable and unique,
 * values checked by kind (a value that does not fit is dropped and said). The Project group keeps its three attribute fields.
 */
export function cleanInfo(raw, { t } = {}) {
  let obj = raw;
  const errors = [];
  if (typeof raw === 'string') { try { obj = JSON.parse(raw); } catch (e) { return { info: { groups: [] }, errors: [err('pi.err.json')] }; } }
  const list = Array.isArray(obj) ? obj : obj && typeof obj === 'object' && Array.isArray(obj.groups) ? obj.groups : null;
  if (!list) return { info: { groups: [] }, errors: raw === null || raw === undefined || raw === '' ? [] : [err('pi.err.json')] };
  const groups = [], gids = new Set(), gnames = new Set(), keys = new Set();
  let nFields = 0;
  for (const g of list.slice(0, LIMITS.groups)) {
    if (!g || typeof g !== 'object') { errors.push(err('pi.err.row')); continue; }
    const name = oneLine(g.name, LIMITS.name);
    if (!name) { errors.push(err('pi.err.groupname')); continue; }
    if (gnames.has(name.toLowerCase())) { errors.push(err('pi.err.groupdup', { name })); continue; }
    let id = slug(g.id) || slug(name) || 'group';
    for (let n = 2; gids.has(id); n++) id = (slug(g.id) || slug(name) || 'group') + n;
    const group = { id, name, fields: [] };
    if (g.foreign) group.foreign = true;
    const fnames = new Set();
    for (const f of (Array.isArray(g.fields) ? g.fields : [])) {
      if (nFields >= LIMITS.fields) { errors.push(err('pi.err.toomanyfields', { n: LIMITS.fields })); break; }
      if (!f || typeof f !== 'object') { errors.push(err('pi.err.row')); continue; }
      const fname = oneLine(f.name, LIMITS.name);
      if (!fname) { errors.push(err('pi.err.fieldname', { group: name })); continue; }
      if (fnames.has(fname.toLowerCase())) { errors.push(err('pi.err.fielddup', { name: fname, group: name })); continue; }
      const kind = group.foreign ? 'text' : KINDS.includes(f.kind) ? f.kind : 'text';
      if (f.kind !== undefined && f.kind !== kind && !group.foreign) errors.push(err('pi.err.kind', { name: fname, kind: String(f.kind).slice(0, 20) }));
      let key = String(f.key ?? '');
      if (!/^[a-z0-9]{1,24}\.[a-z0-9]{1,24}$/.test(key) || keys.has(key)) {
        key = id + '.' + (slug(fname) || 'field');
        for (let n = 2; keys.has(key); n++) key = id + '.' + (slug(fname) || 'field') + n;
      }
      const c = checkInfoValue(kind, f.value);
      if (!c.ok) errors.push(err(c.error.key, { ...c.error.fill, name: fname }));
      keys.add(key); fnames.add(fname.toLowerCase()); nFields++;
      group.fields.push({ key, name: fname, kind, value: c.ok ? c.value : null });
    }
    gids.add(id); gnames.add(name.toLowerCase());
    groups.push(group);
  }
  if (list.length > LIMITS.groups) errors.push(err('pi.err.toomanygroups', { n: LIMITS.groups }));
  // the Project group's attributes are always there, first, in this order, as text
  let pg = groups.find((g) => g.id === 'project' && !g.foreign);
  if (!pg) { pg = { id: 'project', name: (t || ((k, en) => en))('pi.g.project', 'Project'), fields: [] }; groups.unshift(pg); }
  for (const [i, [id, en]] of PROJECT_FIELDS.entries()) {
    const key = 'project.' + id;
    const at = pg.fields.findIndex((f) => f.key === key);
    let f;
    if (at >= 0) { f = pg.fields.splice(at, 1)[0]; f.kind = 'text'; } else f = { key, name: (t || ((k, e) => e))('pi.f.' + key, en), kind: 'text', value: null };
    pg.fields.splice(i, 0, f);
  }
  // codes only when the caller gave a list: info without one leaves the file's rows as they are
  return { info: { groups, ...(Array.isArray(obj.codes) ? { codes: cleanCodes(obj.codes, errors) } : {}) }, errors };
}

// ------------------------------------------------------------------------------------------------ the open model
const projectId = (w) => { const v = ids(w.api, w.mid, 'IFCPROJECT'); return v.length ? v[0] : null; };
const asBool = (v) => v === true || v === 1 || v === 'T' || v === '.T.' || String(v).toLowerCase() === 'true';

function readIndex(w, pid) {
  const ps = w.readPset(pid, INDEX_PSET);
  if (!ps || !ps.Definitions) return null;
  try {
    const o = JSON.parse(String(ps.Definitions));
    return Array.isArray(o?.groups) ? o.groups : null;
  } catch (e) { return null; }
}
/** The project's property sets by name: { name: { prop: value } } (our own and foreign alike). */
function allSets(w, pid) {
  const out = new Map();
  for (const d of w.defs(pid)) {
    const l = w.api.GetLine(w.mid, d.def, false);
    if (!l || !l.HasProperties) continue;   // a quantity set has none
    const name = val(l.Name);
    if (!name || out.has(name)) continue;
    const props = new Map();
    for (const h of l.HasProperties || []) { const p = w.api.GetLine(w.mid, h.value, false); if (p?.Name) props.set(val(p.Name), val(p.NominalValue)); }
    out.set(name, props);
  }
  return out;
}
const isOurs = (name) => name === INDEX_PSET || name.startsWith('CadCraft_');

/** The project information of the open model (a ModelWriter). Ready groups, empty, when the project has none. */
export function readProjectInfo(w, { t } = {}) {
  const pid = projectId(w);
  if (pid === null) return { groups: [] };
  const line = w.api.GetLine(w.mid, pid, false);
  const attr = { name: val(line.Name), longname: val(line.LongName), phase: val(line.Phase) };
  const idx = readIndex(w, pid);
  const sets = allSets(w, pid);
  const groups = [];
  const claimed = new Set();
  const base = idx ? cleanInfo({ groups: idx }, { t }).info.groups.filter((g) => !g.foreign) : readyGroups(t);
  for (const g of base) {
    const src = idx ? (idx.find((x) => slug(x.id) === g.id || x.id === g.id)?.set || null) : null;
    const set = src && sets.has(src) ? sets.get(src) : null;
    if (src) claimed.add(src);
    groups.push({ id: g.id, name: g.name, fields: g.fields.map((f) => {
      let v = null;
      if (g.id === 'project' && f.key.startsWith('project.') && PROJECT_FIELDS.some(([id]) => 'project.' + id === f.key)) v = attr[f.key.slice(8)] || null;
      else if (set && set.has(f.name)) v = storedValue(f.kind, set.get(f.name));
      return { key: f.key, name: f.name, kind: f.kind, value: v };
    }) });
  }
  const cleaned = cleanInfo({ groups }, { t }).info;   // the Project group's attribute fields are always there
  // sets from another program: groups of text
  const taken = new Set(cleaned.groups.map((g) => g.id)), used = new Set(cleaned.groups.flatMap((g) => g.fields.map((f) => f.key)));
  for (const [name, props] of sets) {
    if (isOurs(name) || claimed.has(name) || !props.size || cleaned.groups.length >= LIMITS.groups) continue;
    let id = 'x' + (slug(name) || 'set');
    for (let n = 2; taken.has(id); n++) id = 'x' + (slug(name) || 'set') + n;
    taken.add(id);
    const fields = [];
    for (const [pn, pv] of props) {
      if (fields.length >= LIMITS.fields) break;
      let key = id + '.' + (slug(pn) || 'field');
      for (let n = 2; used.has(key); n++) key = id + '.' + (slug(pn) || 'field') + n;
      used.add(key);
      fields.push({ key, name: oneLine(pn, LIMITS.name) || 'Field', kind: 'text', value: pv === null || pv === undefined || pv === '' ? null : String(typeof pv === 'boolean' ? (pv ? 'yes' : 'no') : pv).slice(0, LIMITS.longtext) });   // i18n-ignore: yes / no read from a file is data
    }
    cleaned.groups.push({ id, name: oneLine(name, LIMITS.name), foreign: true, set: name, fields });
  }
  cleaned.codes = readCodes(w, pid);
  return cleaned;
}
function readCodes(w, pid) {
  try {
    const v = w.readPset(pid, CODES_PSET)?.Codes;
    return v ? cleanCodes(JSON.parse(String(v))) : [];
  } catch (e) { return []; }
}
function storedValue(kind, v) {
  if (v === null || v === undefined || v === '') return null;
  if (kind === 'yesno') return asBool(v);
  if (kind === 'number') { const n = Number(v); return Number.isFinite(n) ? n : null; }
  const c = checkInfoValue(kind, v);
  return c.ok ? c.value : String(v).slice(0, LIMITS.text);
}

const op = (fn) => (ed) => { const w = new ModelWriter(ed.W, ed.api, ed.mid); return w.run(() => fn(w)); };
/** Delete a project's own property set by name. */
function dropSet(w, pid, name) {
  const d = w.defNamed(pid, name);
  if (!d) return false;
  const rel = w.api.GetLine(w.mid, d.rel, false);
  if ((rel.RelatedObjects || []).length > 1) {   // shared: only this project leaves it
    const r = w.touch(d.rel); r.RelatedObjects = (rel.RelatedObjects || []).filter((h) => h.value !== pid); w.write(r);
  } else { w.touch(d.rel); deleteLine(w.api, w.mid, d.rel); }
  const props = (d.line.HasProperties || []).map((h) => h.value);
  w.touch(d.def); deleteLine(w.api, w.mid, d.def);
  for (const p of props) { w.touch(p); deleteLine(w.api, w.mid, p); }
  w._defs = null;
  return true;
}
const rowOf = (f) => (f.value === null || f.value === undefined ? null : [f.name, IFC_TYPE[f.kind], f.value]);

/** The set name a group writes: its own name where legal and free, else CadCraft_Info_<id>. */
function setNames(groups, foreignNames) {
  const taken = new Set([...foreignNames].map((n) => n.toLowerCase()));
  const out = new Map();
  for (const g of groups) {
    let n = g.name;
    if (!SET_RE.test(n) || /^cadcraft_/i.test(n) || taken.has(n.toLowerCase())) n = 'CadCraft_Info_' + g.id;
    taken.add(n.toLowerCase());
    out.set(g.id, n);
  }
  return out;
}

/** Save the information (one undo step): the sets, the index, and the Project group's attributes. */
export function saveInfoOp(raw) {
  const r = cleanInfo(raw);
  const hard = r.errors.find((e) => ['pi.err.json', 'pi.err.date', 'pi.err.number', 'pi.err.yesno', 'pi.err.link', 'pi.err.toomanyfields', 'pi.err.toomanygroups'].includes(e.key));
  if (hard) throw fail(hard.key, hard.fill);
  const info = r.info;
  return op((w) => {
    const pid = projectId(w);
    if (pid === null) throw fail('pi.err.noproject');
    const old = readIndex(w, pid) || [];
    const now = allSets(w, pid);
    const own = info.groups.filter((g) => !g.foreign);
    const foreign = info.groups.filter((g) => g.foreign);
    // foreign sets: only changed values are written back, as text; never deleted
    for (const g of foreign) {
      const cur = now.get(g.set || g.name);
      if (!cur) continue;
      const rows = [];
      for (const f of g.fields) {
        const had = cur.get(f.name);
        const was = had === null || had === undefined || had === '' ? null : String(typeof had === 'boolean' ? (had ? 'yes' : 'no') : had);
        if (f.value !== null && f.value !== was) rows.push([f.name, 'IFCTEXT', f.value]);
      }
      if (rows.length) w.upsertPset(pid, g.set || g.name, rows);
    }
    const foreignNames = [...now.keys()].filter((n) => !isOurs(n) && !old.some((o) => o.set === n));
    const names = setNames(own, foreignNames);
    for (const o of old) if (o.set) dropSet(w, pid, o.set);
    for (const g of own) dropSet(w, pid, names.get(g.id));
    const index = [];
    for (const g of own) {
      const rows = g.id === 'project' ? g.fields.filter((f) => !PROJECT_FIELDS.some(([id]) => 'project.' + id === f.key)).map(rowOf).filter(Boolean) : g.fields.map(rowOf).filter(Boolean);
      if (rows.length) { const ps = w.pset(names.get(g.id), rows); w.relateDef(pid, ps); }
      index.push({ id: g.id, name: g.name, set: names.get(g.id), fields: g.fields.map((f) => ({ key: f.key, name: f.name, kind: f.kind })) });
    }
    w.upsertPset(pid, INDEX_PSET, [['Definitions', 'IFCTEXT', JSON.stringify({ format: 'cadcraft-projectinfo', version: 1, groups: index })], ['Format', 'IFCLABEL', INDEX_FORMAT]]);
    if (info.codes) {
      if (info.codes.length) w.upsertPset(pid, CODES_PSET, [['Codes', 'IFCTEXT', JSON.stringify(info.codes)]]);
      else dropSet(w, pid, CODES_PSET);
    }
    const pj = own.find((g) => g.id === 'project');
    if (pj) {
      const l = w.touch(pid);
      for (const [id, , a] of PROJECT_FIELDS) {
        const f = pj.fields.find((x) => x.key === 'project.' + id);
        if (!f) continue;
        if (id === 'name' && !f.value) continue;   // a project always has a name
        l[a] = f.value === null ? null : w.L(f.value);
      }
      w.write(l);
    }
    return { id: pid, ids: [pid], made: new Map(), info };
  });
}

/** Every value emptied, groups and fields kept: what a template carries. The project's name stays (a template has one). */
export function clearValuesOp() {
  return op((w) => {
    const pid = projectId(w);
    if (pid === null) return { id: null, ids: [] };
    const idx = readIndex(w, pid);
    if (!idx) return { id: pid, ids: [] };   // nothing of ours: nothing to empty
    for (const x of idx) if (x.set) dropSet(w, pid, x.set);
    dropSet(w, pid, CODES_PSET);   // MW.1259: values too
    const l = w.touch(pid); l.LongName = null; l.Phase = null; w.write(l);
    return { id: pid, ids: [pid] };
  });
}

// ------------------------------------------------------------------------------------------------ reading values
export function infoValue(info, key) {
  for (const g of info?.groups || []) for (const f of g.fields) if (f.key === key) return f.value ?? null;
  return null;
}
/** A value as a heading, sheet or document prints it ('' when empty). Yes / No come from `words`. */
export function infoText(info, key, words = { yes: 'Yes', no: 'No' }) {
  const f = (info?.groups || []).flatMap((g) => g.fields).find((x) => x.key === key);
  if (!f || f.value === null || f.value === undefined) return '';
  if (f.kind === 'yesno') return f.value ? words.yes : words.no;
  return String(f.value);
}
/** { key: printed text } for the fields that have a value: what title blocks take. */
export function infoMap(info, words) {
  const out = {};
  for (const g of info?.groups || []) for (const f of g.fields) { const s = infoText(info, f.key, words); if (s) out[f.key] = s; }
  const codes = codesText(info?.codes);
  if (codes) out.codes = codes;   // MW.1259: {{@codes}}
  return out;
}

// ------------------------------------------------------------------------------------------------ CSV
const q = (s) => { s = String(s ?? ''); const g = /^'*[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?([eE][+-]?\d+)?$/.test(s) ? "'" + s : s; return /[",\n\r;]/.test(s) || /^[=+\-@\t\r]/.test(s) ? '"' + g.replace(/"/g, '""') + '"' : g; };
/** group, field, key, kind, value — one row a field. A value that starts like a formula gets a leading ', which readInfoCsv takes off. */
export function infoCsv(info) {
  const rows = [['Group', 'Field', 'Key', 'Kind', 'Value']];
  for (const g of info.groups) for (const f of g.fields) rows.push([g.name, f.name, f.key, f.kind, f.value === null || f.value === undefined ? '' : f.kind === 'yesno' ? (f.value ? 'yes' : 'no') : String(f.value)]);   // i18n-ignore: CSV data
  return rows.map((r) => r.map(q).join(',')).join('\r\n') + '\r\n';
}
function parseCsv(text) {
  const rows = [];
  let row = [], cur = '', inq = false;
  const s = String(text).replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inq) { if (c === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else inq = false; } else cur += c; continue; }
    if (c === '"') inq = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.length > 1 || row[0] !== '') rows.push(row); row = []; }
    else cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows;
}
/** Values from CSV text into a copy of `info`, matched by key (then by group and field name). Unknown rows and bad values are said. */
export function readInfoCsv(text, info) {
  const errors = [];
  const out = JSON.parse(JSON.stringify(info));
  if (String(text).length > LIMITS.csv) return { info: out, changed: 0, errors: [err('pi.err.csvbig')] };
  const rows = parseCsv(text);
  if (!rows.length || rows[0].length < 5) return { info: out, changed: 0, errors: [err('pi.err.csvhead')] };
  let changed = 0;
  for (const r of rows.slice(1, LIMITS.fields * 2)) {
    const [gname, fname, key, , value = ''] = r.map((x) => x.replace(/^'(?='*[=+\-@\t\r])/, ''));   // without the ' infoCsv puts before a formula character
    let f = out.groups.flatMap((g) => g.fields).find((x) => x.key === key);
    if (!f) f = out.groups.find((g) => g.name.toLowerCase() === String(gname).toLowerCase())?.fields.find((x) => x.name.toLowerCase() === String(fname).toLowerCase());
    if (!f) { errors.push(err('pi.err.csvrow', { group: String(gname).slice(0, 40), field: String(fname).slice(0, 40) })); continue; }
    const c = checkInfoValue(f.kind, f.kind === 'text' || f.kind === 'link' ? value : value);
    if (!c.ok) { errors.push(err(c.error.key, { ...c.error.fill, name: f.name })); continue; }
    if (c.value !== f.value) { f.value = c.value; changed++; }
  }
  return { info: out, changed, errors };
}
