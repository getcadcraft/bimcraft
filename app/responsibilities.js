/* SPDX-License-Identifier: Apache-2.0 */
/**
 * responsibilities.js — who does, approves, is asked and is told for each task of the project (0.14 MW.406, lane 1: the store; no DOM).
 * node bin/test-bimcraft.mjs --responsibilities runs it in Node (tools/bimcraft-test/responsibilities-test.mjs).
 *
 * The table: { parties: [{ id, name, role }], groups: [{ id, name, tasks: [{ id, name, note, cells: { <partyId>: 'R'|'A'|'C'|'I' } }] }] }
 *   R does it · A approves · C is asked · I is told. A party is a name typed in the table: nothing here signs anyone in or sends a notice.
 * Kept on the IfcProject in one property set of its own, CadCraft_Responsibilities (Format 'cadcraft-responsibilities 1', Table = JSON in an IfcText),
 * written the way project-info.js writes its index: one op, one undo step through IfcEditor.modelChange. No other set is touched.
 *
 *   emptyTable() → table                              readResponsibilities(w) → table     the open model (a ModelWriter); empty when the project has none
 *   cleanTable(raw) → { table, errors: [{ key, fill }] }   untrusted (a file, a CSV, the dialog): bad rows dropped and each said
 *   saveOp(table) → op for IfcEditor.modelChange
 *   issues(table) → [{ group, task, kinds: ['noR'|'manyA'] }]   tasks nobody does, tasks with more than one approver
 *   filterByParty(table, partyId) → table             only the tasks with a letter for that party
 *   tableCsv(table) → text    readTableCsv(text, table) → { table, changed, errors, notRead }   by names, into a copy of `table`
 *   starterTable(t, table?) → table                   about 30 plain tasks under five headings; the words come from the language file (resp.starter.*)
 *   newId(list, prefix) → id         LIMITS, LETTERS
 */
import { pruneInto } from './date-schedules.js';   // MW.1417
import { ModelWriter } from './model-write.js';
import { ids } from './ifc-util.js';

export const PSET = 'CadCraft_Responsibilities';
export const FORMAT = 'cadcraft-responsibilities 1';
export const LETTERS = ['R', 'A', 'C', 'I'];
export const LIMITS = { parties: 60, tasks: 1000, name: 120, note: 500, csv: 1500000 };
const err = (key, fill = {}) => ({ key, fill });
const fail = (key, fill = {}) => Object.assign(new Error(key), { key, fill });
const oneLine = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const ID_RE = /^[a-z][a-z0-9]{0,11}$/;

export const emptyTable = () => ({ parties: [], groups: [] });

/** An id with `prefix` not yet used in `list` (items with .id). */
export function newId(list, prefix) {
  const used = new Set(list.map((x) => x.id));
  let n = list.length + 1;
  while (used.has(prefix + n)) n++;
  return prefix + n;
}

/**
 * A table as the dialog, a file or a CSV hands it over (untrusted): limits kept, names cleaned, ids made unique and stable, a party's name used once,
 * cells only for a party that is there and only R, A, C or I. Each thing dropped is said.
 */
export function cleanTable(raw) {
  let obj = raw;
  const errors = [];
  if (typeof raw === 'string') { try { obj = JSON.parse(raw); } catch (e) { return { table: emptyTable(), errors: [err('resp.err.json')] }; } }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { table: emptyTable(), errors: raw === null || raw === undefined || raw === '' ? [] : [err('resp.err.json')] };
  const parties = [], pids = new Set(), pnames = new Set();
  for (const p of Array.isArray(obj.parties) ? obj.parties : []) {
    if (!p || typeof p !== 'object') { errors.push(err('resp.err.row')); continue; }
    if (parties.length >= LIMITS.parties) { errors.push(err('resp.err.toomanyparties', { n: LIMITS.parties })); break; }
    const name = oneLine(p.name, LIMITS.name);
    if (!name) { errors.push(err('resp.err.partyname')); continue; }
    if (pnames.has(name.toLowerCase())) { errors.push(err('resp.err.partydup', { name })); continue; }
    let id = ID_RE.test(String(p.id)) && !pids.has(p.id) ? p.id : '';
    if (!id) id = newId([...pids].map((x) => ({ id: x })), 'p');
    pids.add(id); pnames.add(name.toLowerCase());
    parties.push({ id, name, role: oneLine(p.role, LIMITS.name) });
  }
  const groups = [], gids = new Set(), tids = new Set();
  let nTasks = 0;
  for (const g of Array.isArray(obj.groups) ? obj.groups : []) {
    if (!g || typeof g !== 'object') { errors.push(err('resp.err.row')); continue; }
    const name = oneLine(g.name, LIMITS.name);
    if (!name) { errors.push(err('resp.err.groupname')); continue; }
    let id = ID_RE.test(String(g.id)) && !gids.has(g.id) ? g.id : '';
    if (!id) id = newId([...gids].map((x) => ({ id: x })), 'g');
    gids.add(id);
    const group = { id, name, tasks: [] };
    for (const k of Array.isArray(g.tasks) ? g.tasks : []) {
      if (!k || typeof k !== 'object') { errors.push(err('resp.err.row')); continue; }
      if (nTasks >= LIMITS.tasks) { errors.push(err('resp.err.toomanytasks', { n: LIMITS.tasks })); break; }
      const tname = oneLine(k.name, LIMITS.name);
      if (!tname) { errors.push(err('resp.err.taskname', { group: name })); continue; }
      let tid = ID_RE.test(String(k.id)) && !tids.has(k.id) ? k.id : '';
      if (!tid) { let n = nTasks + 1; while (tids.has('t' + n)) n++; tid = 't' + n; }
      tids.add(tid); nTasks++;
      const cells = {};
      if (k.cells && typeof k.cells === 'object') {
        for (const [pid, v] of Object.entries(k.cells)) {
          if (!pids.has(pid)) { errors.push(err('resp.err.cellparty', { task: tname })); continue; }
          if (v === '' || v === null || v === undefined) continue;
          const L = String(v).trim().toUpperCase();
          if (LETTERS.includes(L)) cells[pid] = L; else errors.push(err('resp.err.cellvalue', { task: tname, value: String(v).slice(0, 10) }));
        }
      }
      group.tasks.push({ id: tid, name: tname, note: oneLine(k.note, LIMITS.note), cells });
    }
    groups.push(group);
  }
  return { table: { parties, groups }, errors };
}

/** The tasks that need a look: no one does it (no R), or more than one approves (more than one A). */
export function issues(table) {
  const out = [];
  for (const g of table?.groups || []) for (const k of g.tasks) {
    const v = Object.values(k.cells || {});
    const kinds = [];
    if (!v.includes('R')) kinds.push('noR');
    if (v.filter((x) => x === 'A').length > 1) kinds.push('manyA');
    if (kinds.length) out.push({ group: g.id, task: k.id, kinds });
  }
  return out;
}

/** A copy with only the tasks that have a letter for that party (headings with none left are dropped). */
export function filterByParty(table, partyId) {
  const c = JSON.parse(JSON.stringify(table));
  c.groups = c.groups.map((g) => ({ ...g, tasks: g.tasks.filter((k) => k.cells && k.cells[partyId]) })).filter((g) => g.tasks.length);
  return c;
}

// ------------------------------------------------------------------------------------------------ the open model
const projectId = (w) => { const v = ids(w.api, w.mid, 'IFCPROJECT'); return v.length ? v[0] : null; };

/** The table of the open model (a ModelWriter); the table is empty when the project has none. */
export function readResponsibilities(w) {
  const pid = projectId(w);
  if (pid === null) return emptyTable();
  const ps = w.readPset(pid, PSET);
  if (!ps || !ps.Table) return emptyTable();
  return cleanTable(String(ps.Table)).table;
}

/** Save the table (one undo step). A table that does not hold (broken JSON, too many) refuses with a key. */
export function saveOp(raw) {
  const r = cleanTable(raw);
  const hard = r.errors.find((e) => ['resp.err.json', 'resp.err.toomanyparties', 'resp.err.toomanytasks'].includes(e.key));
  if (hard) throw fail(hard.key, hard.fill);
  const table = r.table;
  return (ed) => {
    const w = new ModelWriter(ed.W, ed.api, ed.mid);
    return w.run(() => {
      const pid = projectId(w);
      if (pid === null) throw fail('resp.err.noproject');
      const was = readResponsibilities(w).parties;
      w.upsertPset(pid, PSET, [['Table', 'IFCTEXT', JSON.stringify({ format: 'cadcraft-responsibilities', version: 1, ...table })], ['Format', 'IFCLABEL', FORMAT]]);
      pruneInto(w, { parties: { was, now: table.parties } });   // MW.1417: a deleted party leaves the date schedules, in this undo step
      return { id: pid, ids: [pid], made: new Map(), table };
    });
  };
}

// ------------------------------------------------------------------------------------------------ the starter list
const STARTER = [6, 6, 6, 6, 6];   // tasks under each of the five headings: keys resp.starter.<heading>.<task>
/** About 30 plain tasks under five headings. t(key) gives the words in the page's language (resp.starter.<h> and resp.starter.<h>.<n>). */
export function starterTable(t, keep = emptyTable()) {
  const groups = STARTER.map((n, h) => ({
    id: 'g' + (h + 1), name: oneLine(t('resp.starter.' + (h + 1)), LIMITS.name),
    tasks: Array.from({ length: n }, (_, i) => ({ id: 't' + (h * 6 + i + 1), name: oneLine(t('resp.starter.' + (h + 1) + '.' + (i + 1)), LIMITS.name), note: '', cells: {} })),
  }));
  return cleanTable({ parties: keep.parties, groups }).table;
}

// ------------------------------------------------------------------------------------------------ CSV
export const q = (s) => { s = String(s ?? ''); const g = /^'*[=+\-@\t\r]/.test(s) ? "'" + s : s; return /[",\n\r;]/.test(s) || /^[=+\-@\t\r]/.test(s) ? '"' + g.replace(/"/g, '""') + '"' : g; };
/** Heading, Task, Note, then one column a party with the stored letters (R, A, C, I). A text that starts like a formula gets a leading ', which readTableCsv takes off. */
export function tableCsv(table, head = ['Heading', 'Task', 'Note']) {
  const rows = [[...head, ...table.parties.map((p) => p.name)]];
  for (const g of table.groups) for (const k of g.tasks) rows.push([g.name, k.name, k.note || '', ...table.parties.map((p) => k.cells?.[p.id] || '')]);
  return rows.map((r) => r.map(q).join(',')).join('\r\n') + '\r\n';
}
export function parseCsv(text) {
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
/**
 * Letters from CSV text into a copy of `table`, matched by names: the heading and task name pick the task, a column's name picks the party. Nothing is added.
 * `notRead` lists what was left out: { row, why: 'task'|'party'|'letter', name }. Every one is also in `errors` (keys resp.err.csv*).
 */
export function readTableCsv(text, table) {
  const errors = [], notRead = [];
  const out = JSON.parse(JSON.stringify(table));
  const bad = (key, fill, n) => { errors.push(err(key, fill)); notRead.push({ row: n, why: key.slice(12), name: fill.name || fill.task || '' }); };
  if (String(text).length > LIMITS.csv) return { table: out, changed: 0, errors: [err('resp.err.csvbig')], notRead };
  const rows = parseCsv(text);
  if (!rows.length || rows[0].length < 3) return { table: out, changed: 0, errors: [err('resp.err.csvhead')], notRead };
  const unq = (x) => x.replace(/^'(?='*[=+\-@\t\r])/, '');
  const head = rows[0].map(unq);
  const cols = [];   // [column index, party | null]
  for (let c = 3; c < head.length; c++) {
    const p = out.parties.find((x) => x.name.toLowerCase() === head[c].trim().toLowerCase());
    cols.push([c, p || null]);
    if (!p && head[c].trim()) bad('resp.err.csvparty', { name: head[c].trim().slice(0, 60) }, 1);
  }
  const seen = new Map();   // heading|task → how many rows of that name were taken: the n-th row takes the n-th task of that name
  let changed = 0;
  for (const [ri, r] of rows.slice(1, LIMITS.tasks * 2).entries()) {
    const [gname = '', tname = ''] = r.map(unq);
    const key = gname.trim().toLowerCase() + '\u0000' + tname.trim().toLowerCase();
    const nth = seen.get(key) || 0; seen.set(key, nth + 1);
    const hits = out.groups.filter((g) => g.name.toLowerCase() === gname.trim().toLowerCase()).flatMap((g) => g.tasks.filter((k) => k.name.toLowerCase() === tname.trim().toLowerCase()));
    const task = hits[nth];
    if (!task) { bad('resp.err.csvtask', { name: (gname.trim() + ' / ' + tname.trim()).slice(0, 80) }, ri + 2); continue; }
    const note = oneLine(unq(r[2] ?? ''), LIMITS.note);
    if (note !== (task.note || '')) { task.note = note; changed++; }
    for (const [c, p] of cols) {
      if (!p) continue;
      const v = String(r[c] ?? '').trim().toUpperCase();
      if (v !== '' && !LETTERS.includes(v)) { bad('resp.err.csvletter', { name: String(r[c]).trim().slice(0, 10), task: task.name }, ri + 2); continue; }
      if ((task.cells[p.id] || '') !== v) { if (v) task.cells[p.id] = v; else delete task.cells[p.id]; changed++; }
    }
  }
  return { table: out, changed, errors, notRead };
}
