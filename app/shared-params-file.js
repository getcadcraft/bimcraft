// SPDX-License-Identifier: Apache-2.0
/* i18n-ignore-file: file-format code. Every string here is a keyword of the file or a code; what a person reads comes from own-psets-ui.js through t('ops.sp.*'). */
// The shared parameter text file (MW.1339): a tab-separated list of parameter groups and parameters, read into property sets of
// your own (own-psets.js) and written from them. Our own reader and writer from the layout. DOM-free. The file is untrusted:
// bounded size and rows, nothing here throws on bad data.
//
//   # comment
//   *META <tab> VERSION <tab> MINVERSION          a line starting * names the columns of the rows that follow
//   META  <tab> 2 <tab> 1
//   *GROUP <tab> ID <tab> NAME
//   GROUP <tab> 1 <tab> Doors
//   *PARAM <tab> GUID <tab> NAME <tab> DATATYPE <tab> DATACATEGORY <tab> GROUP <tab> VISIBLE <tab> DESCRIPTION <tab> USERMODIFIABLE <tab> HIDEWHENNOVALUE
//   PARAM ...
//
// Columns are read BY the header names (older files have fewer). Empty columns matter: tabs are never collapsed. Usually
// UTF-16 LE with a byte order mark; UTF-16 BE and UTF-8 are read too. We write UTF-16 LE, BOM, CRLF.
// A field from a file keeps { guid, type, category, description, visible, userModifiable, hideWhenNoValue, groupId } as `shared`.
import * as P from './own-psets.js';

export const MAX_BYTES = 2 * 1024 * 1024, MAX_PARAMS = 5000, MAX_GROUPS = 500, FILE_EXT = '.txt';
const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KIND_OF = { TEXT: 'text', INTEGER: 'number', NUMBER: 'number', LENGTH: 'length', YESNO: 'yesno' };   // every other word: text, word kept
const WORD_OF = { text: 'TEXT', number: 'NUMBER', length: 'LENGTH', yesno: 'YESNO', choice: 'TEXT' };

const low = (s) => String(s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
const clean = (s, max = 500) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const fail = (code) => ({ ok: false, error: code });

export const kindOfType = (word) => KIND_OF[String(word || '').toUpperCase()] || 'text';

/** The family parameter kind for a datatype word (family-model.js PARAM_KINDS). */
export function familyKindOfType(word) {
  const w = String(word || '').toUpperCase();
  return { INTEGER: 'integer', NUMBER: 'number', CURRENCY: 'number', AREA: 'number', VOLUME: 'number', LENGTH: 'length', ANGLE: 'angle', YESNO: 'yesno', MATERIAL: 'material' }[w] || 'text';
}

/** The file's bytes as text, by its byte order mark; without one, UTF-16 LE when every other byte is zero, else UTF-8. null: neither. */
export function decodeBytes(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let enc = 'utf-8', from = 0;
  if (b[0] === 0xff && b[1] === 0xfe) { enc = 'utf-16le'; from = 2; }
  else if (b[0] === 0xfe && b[1] === 0xff) { enc = 'utf-16be'; from = 2; }
  else if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) from = 3;
  else if (b.length > 1 && b[1] === 0 && b[0] !== 0) enc = 'utf-16le';
  try { return new TextDecoder(enc, { fatal: true }).decode(b.subarray(from)); } catch (e) { return null; }
}

/**
 * Text → { ok, groups: [{ id, name }], params: [{ guid, name, type, category, group, visible, description, userModifiable,
 * hideWhenNoValue }], skipped: [{ line, why: 'noname' | 'nogroup' | 'twice' }] } or { ok: false, error: toobig | notshared | newer | noparams }.
 */
export function parseShared(text) {
  if (typeof text !== 'string') return fail('notshared');
  if (text.length > MAX_BYTES) return fail('toobig');
  const head = {}, groups = new Map(), params = [], skipped = [], seen = new Set();
  const lines = text.replace(/^\ufeff/, '').split(/\r\n|\r|\n/);
  for (let n = 0; n < lines.length; n++) {
    const line = lines[n];
    if (!line.trim() || line.startsWith('#')) continue;
    const cells = line.split('\t');
    if (cells[0].startsWith('*')) { head[cells[0].slice(1).trim().toUpperCase()] = cells.slice(1).map((c) => c.trim().toUpperCase()); continue; }
    const word = cells[0].trim().toUpperCase();
    const cols = head[word];
    if (!cols) { if (!Object.keys(head).length) return fail('notshared'); continue; }   // rows of a section we do not know are left out
    const row = {};
    cols.forEach((c, i) => { row[c] = cells[i + 1] ?? ''; });
    if (word === 'META') {
      if (Number(row.MINVERSION || row.VERSION) > 2) return fail('newer');
    } else if (word === 'GROUP') {
      const name = clean(row.NAME, P.MAX_NAME);
      if (row.ID !== undefined && name && groups.size < MAX_GROUPS) groups.set(row.ID.trim(), { id: row.ID.trim(), name });
    } else if (word === 'PARAM') {
      if (params.length >= MAX_PARAMS) return fail('toobig');
      const name = clean(row.NAME, P.MAX_NAME);
      if (!name) { skipped.push({ line: n + 1, why: 'noname' }); continue; }
      const flag = (v, dflt) => (v === undefined || v.trim() === '' ? dflt : v.trim() !== '0');
      const g = clean(row.GUID, 40).toLowerCase();
      params.push({
        guid: GUID_RE.test(g) ? g : '', name, type: clean(row.DATATYPE, 60) || 'TEXT', category: clean(row.DATACATEGORY, 60), group: clean(row.GROUP, 20),
        visible: flag(row.VISIBLE, true), description: clean(row.DESCRIPTION), userModifiable: flag(row.USERMODIFIABLE, true), hideWhenNoValue: flag(row.HIDEWHENNOVALUE, false), line: n + 1,
      });
    }
  }
  if (!head.PARAM) return fail('notshared');
  if (!params.length && !groups.size) return fail('noparams');
  const kept = [];
  for (const p of params) {
    if (!groups.has(p.group)) { skipped.push({ line: p.line, why: 'nogroup' }); continue; }
    const key = low(groups.get(p.group).name) + '\u0001' + low(p.name);
    if (seen.has(key)) { skipped.push({ line: p.line, why: 'twice' }); continue; }
    seen.add(key);
    delete p.line;
    kept.push(p);
  }
  return { ok: true, groups: [...groups.values()], params: kept, skipped };
}

/** The bytes of a file → parseShared's answer. */
export function readShared(bytes) {
  if (bytes.length > MAX_BYTES) return fail('toobig');
  const text = decodeBytes(bytes);
  return text === null ? fail('notshared') : parseShared(text);
}

/**
 * What the read would do → [{ group: { id, name }, key, problem (a set name that cannot be used) | null, there (a set of that
 * name exists), params: [{ key, param, kind, clash: null | { kind, sameKind } }] }]. Two groups of one name are one set.
 */
export function planShared(project, parsed) {
  const out = new Map();
  for (const g of parsed.groups) {
    const k = low(g.name);
    if (!out.has(k)) {
      const own = (project?.sets || []).find((s) => low(s.name) === k);
      out.set(k, { key: k, group: g, own, there: !!own, problem: P.nameProblem(g.name)?.code || null, params: [] });
    }
  }
  for (const p of parsed.params) {
    const g = parsed.groups.find((x) => x.id === p.group), row = out.get(low(g.name));
    const own = row.own?.fields.find((f) => low(f.name) === low(p.name));
    const kind = kindOfType(p.type);
    row.params.push({ key: row.key + '\u0001' + low(p.name), param: p, kind, clash: own ? { kind: own.kind, sameKind: own.kind === kind } : null });
  }
  return [...out.values()].map(({ own, ...r }) => r);
}

const sharedOf = (p) => ({ guid: p.guid, type: p.type, category: p.category, description: p.description, visible: p.visible, userModifiable: p.userModifiable, hideWhenNoValue: p.hideWhenNoValue, groupId: p.group });
const fieldOf = (p, name = p.name) => ({ name, kind: kindOfType(p.type), shared: sharedOf(p) });

/**
 * Bring the ticked groups and parameters in. ticks: { groups: Set of plan keys, params: Set of param keys }, clash: Map param key →
 * 'mine' | 'file' (mine when left out). One result for one Undo: { ok, project, changes, added, replaced, kept, sets: [names] }.
 * A field taken from the file with another kind gives every element's value the new kind where it reads as one, else the start value.
 */
export function bringShared(project, parsed, { groups, params, clash = new Map() }, holders = []) {
  let p = project?.sets ? project : P.emptyProject(), held = holders;
  const changes = [], sets = [];
  let added = 0, replaced = 0, kept = 0;
  const take = (r) => { if (!r.ok) throw r; p = r.project; changes.push(...r.changes); held = P.applyToHolders(held, r.changes); };
  const own = (n) => p.sets.find((s) => low(s.name) === low(n));
  try {
    for (const row of planShared(p, parsed)) {
      if (row.problem || !groups.has(row.key)) continue;
      if (!own(row.group.name)) take(P.addSet(p, row.group.name, []));
      const setName = own(row.group.name).name;
      sets.push(setName);
      for (const x of row.params) {
        if (!params.has(x.key)) continue;
        const have = own(setName).fields.find((f) => low(f.name) === low(x.param.name));
        if (!have) { take(P.addField(p, setName, fieldOf(x.param), held)); added++; continue; }
        if (clash.get(x.key) !== 'file') { kept++; continue; }
        if (have.name !== x.param.name) take(P.renameField(p, setName, have.name, x.param.name, held));
        const made = P.makeField(fieldOf(x.param));
        if (!made.ok) throw made;
        const f = made.field;
        p = { ...p, sets: p.sets.map((s) => (low(s.name) === low(setName) ? { ...s, fields: s.fields.map((y) => (low(y.name) === low(f.name) ? f : y)) } : s)) };
        if (have.kind !== f.kind) {
          const mine = [];
          for (const h of held) {
            const k = Object.keys(h.sets).find((k) => low(k) === low(setName));
            if (!k || !(f.name in h.sets[k])) continue;
            const old = h.sets[k][f.name];
            const v = f.kind === 'text' ? { ok: true, value: String(old) } : have.kind !== 'length' && f.kind !== 'length' ? P.checkValue(f, old) : { ok: false };
            mine.push({ op: 'put', guid: h.guid, set: k, prop: f.name, type: P.IFC_TYPE[f.kind], value: v.ok ? v.value : P.startValue(f) });
          }
          changes.push(...mine);
          held = P.applyToHolders(held, mine);
        }
        replaced++;
      }
    }
  } catch (r) { if (r && r.ok === false) return r; throw r; }
  return { ok: true, project: p, changes, added, replaced, kept, sets };
}

/**
 * The named sets as the file's text. A field without an id gets a new random one, returned in `project` so the next write gives
 * the same id. → { ok, text, project, fresh (how many ids were new), groups, params }.
 */
export function writeShared(project, names, newGuid = () => globalThis.crypto.randomUUID()) {
  const want = names ? new Set(names.map(low)) : null;
  const picked = (project?.sets || []).filter((s) => !want || want.has(low(s.name)));
  const taken = new Set(), ids = new Map();
  for (const s of picked) {   // the group number a set came with, when no other set has taken it
    const id = String(s.fields.find((f) => f.shared?.groupId)?.shared.groupId || '');
    if (/^\d+$/.test(id) && !taken.has(id)) { ids.set(s, id); taken.add(id); }
  }
  let next = 1;
  for (const s of picked) if (!ids.has(s)) { while (taken.has(String(next))) next++; ids.set(s, String(next)); taken.add(String(next)); }
  const cell = (v) => String(v ?? '').replace(/[\t\r\n\u0000-\u001f]+/g, ' ').trim();
  const flag = (v, dflt) => ((v ?? dflt) ? '1' : '0');
  const used = new Set();
  let fresh = 0;
  const rows = [], nextFields = new Map();
  for (const s of picked) {
    nextFields.set(s, s.fields.map((f) => {
      const sh = f.shared || {};
      let guid = sh.guid && !used.has(sh.guid) ? sh.guid : '';
      if (!guid) { guid = String(newGuid()).toLowerCase(); fresh++; }
      used.add(guid);
      const type = sh.type && kindOfType(sh.type) === (f.kind === 'choice' ? 'text' : f.kind) ? sh.type : WORD_OF[f.kind];
      const out = { guid, type, category: sh.category || '', description: sh.description || '', visible: sh.visible ?? true, userModifiable: sh.userModifiable ?? true, hideWhenNoValue: sh.hideWhenNoValue ?? false, groupId: ids.get(s) };
      rows.push(['PARAM', guid, cell(f.name), cell(type), cell(out.category), ids.get(s), flag(out.visible, true), cell(out.description), flag(out.userModifiable, true), flag(out.hideWhenNoValue, false)]);
      return { ...f, shared: out };
    }));
  }
  const text = [
    ['# Shared parameter file written by BimCraft. Columns are separated by tabs.'],
    ['*META', 'VERSION', 'MINVERSION'], ['META', '2', '1'],
    ['*GROUP', 'ID', 'NAME'], ...picked.map((s) => ['GROUP', ids.get(s), cell(s.name)]),
    ['*PARAM', 'GUID', 'NAME', 'DATATYPE', 'DATACATEGORY', 'GROUP', 'VISIBLE', 'DESCRIPTION', 'USERMODIFIABLE', 'HIDEWHENNOVALUE'], ...rows,
  ].map((r) => r.join('\t')).join('\r\n') + '\r\n';
  return { ok: true, text, project: { ...project, sets: (project?.sets || []).map((s) => (nextFields.has(s) ? { ...s, fields: nextFields.get(s) } : s)) }, fresh, groups: picked.length, params: rows.length };
}

/** Text → UTF-16 LE bytes with a byte order mark. */
export function encodeUtf16(text) {
  const out = new Uint8Array(2 + text.length * 2);
  out[0] = 0xff; out[1] = 0xfe;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); out[2 + i * 2] = c & 255; out[3 + i * 2] = c >> 8; }
  return out;
}

/** The fields read from shared parameter files, for the family editor: [{ set, name, kind (family kind), shared }], one per id. */
export function sharedFields(project) {
  const out = new Map();
  for (const s of project?.sets || []) for (const f of s.fields) if (f.shared?.guid && !out.has(f.shared.guid)) out.set(f.shared.guid, { set: s.name, name: f.name, kind: familyKindOfType(f.shared.type), shared: f.shared });
  return [...out.values()];
}
