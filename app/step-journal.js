/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: no words for the person here; problems are codes, the window and the command line put them in words. */
/**
 * step-journal.js: the tool steps made in a model, kept in the model, and the steps file made from them (DOM-free; window and command line).
 *
 *   In the IFC: property set CadCraft_StepJournal on the IfcProject, one property per step (name = running number, value = the step's JSON)
 *   and "Dropped" (how many of the oldest were removed). Everything read back from a file is untrusted.
 *
 *   journaled(env, tool)     the tool with its step recorded in the same undo step as its change (env.journal() === false records nothing)
 *   appendEntry(w, entry)    inside a ModelWriter run · readJournal(w) → { entries, dropped } · clearOp() → modelChange op
 *   toStepsFile(entries, { from, to })   → { format: 'cc-steps-1', app, made, steps, notes }: a GlobalId an earlier step made becomes "$n.path"
 *   readStepsFile(text)      → { steps, problems: [{ code, n? }] }; any problem = no steps
 */
import { ids } from './ifc-util.js';
import { ModelWriter } from './model-write.js';
import { mergeJournals } from './trust-agents.js';

export const JOURNAL_PSET = 'CadCraft_StepJournal';
export const FORMAT = 'cc-steps-1';
export const MAX_ENTRIES = 500, MAX_STEPS = 200, MAX_ENTRY = 8192, MAX_FILE = 2 * 1024 * 1024, MAX_DEPTH = 12;
const TOOL = /^[a-z0-9_]{1,64}$/;
const BANNED = new Set(['__proto__', 'constructor', 'prototype']);
const GUID = /^[0-9A-Za-z_$]{22}$/;
const KEY = /^[A-Za-z0-9_]+$/;
const val = (v) => (v && typeof v === 'object' ? v.value : v);

const toolOk = (s) => typeof s === 'string' && TOOL.test(s) && !BANNED.has(s);
/** JSON-like data, not too deep, no key that could reach a prototype. */
export function clean(v, depth = 0) {
  if (depth > MAX_DEPTH) return false;
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return true;
  if (typeof v === 'number') return Number.isFinite(v);
  if (Array.isArray(v)) return v.every((x) => clean(x, depth + 1));
  if (typeof v !== 'object') return false;
  return Object.keys(v).every((k) => !BANNED.has(k) && clean(v[k], depth + 1));
}
const isArgs = (a) => a !== null && typeof a === 'object' && !Array.isArray(a) && clean(a);
const bytesOf = (s) => new TextEncoder().encode(s).length;
/** Pure ASCII, so the text goes into any STEP string and comes back the same. */
const ascii = (s) => s.replace(/[\u007f-￿]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));

export function cleanEntry(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !toolOk(raw.tool)) return null;
  const at = typeof raw.at === 'string' ? raw.at.slice(0, 40) : '', by = raw.by === 'assistant' ? 'assistant' : 'person';
  if (raw.tooLong === true) return { tool: raw.tool, tooLong: true, by, at };
  if (!isArgs(raw.args)) return null;
  return { tool: raw.tool, args: raw.args, result: raw.result !== undefined && clean(raw.result) ? raw.result : null, by, at };
}

const projectId = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0] ?? null;
function journalProps(w) {
  const pid = projectId(w);
  const d = pid === null ? null : w.defNamed(pid, JOURNAL_PSET);
  const rows = [];
  let dropped = 0;
  for (const h of d?.line.HasProperties || []) {
    const p = w.api.GetLine(w.mid, h.value, false), name = String(val(p?.Name) ?? '');
    if (name === 'Dropped') dropped = Math.max(0, Math.floor(Number(val(p.NominalValue)) || 0));
    else if (/^\d{1,9}$/.test(name)) rows.push({ n: Number(name), id: h.value, text: val(p.NominalValue) });
  }
  rows.sort((a, b) => a.n - b.n);
  return { pid, d, rows, dropped };
}

export function readJournal(w) {
  const { rows, dropped } = journalProps(w);
  const entries = [];
  for (const r of rows.slice(-MAX_ENTRIES)) {
    if (typeof r.text !== 'string' || r.text.length > MAX_ENTRY) continue;
    let raw = null;
    try { raw = JSON.parse(r.text); } catch { continue; }
    const e = cleanEntry(raw);
    if (e) entries.push({ n: r.n, ...e });
  }
  return { entries, dropped };
}

/** Writes one step; call inside w.run so it is part of the running edit. */
export function appendEntry(w, { tool, args, result, by }) {
  const { pid, rows, dropped } = journalProps(w);
  if (pid === null || !toolOk(tool)) return false;
  const at = new Date().toISOString(), who = by === 'assistant' ? 'assistant' : 'person';
  const plain = (v) => JSON.parse(JSON.stringify(v ?? null));
  const a = plain(args || {});
  delete a.doc;   // a path on someone's disk
  let text = ascii(JSON.stringify({ tool, args: a, result: plain(result), by: who, at }));
  if (bytesOf(text) > MAX_ENTRY || !isArgs(a)) text = JSON.stringify({ tool, tooLong: true, by: who, at });
  const n = (rows.length ? rows[rows.length - 1].n : dropped) + 1;
  w.upsertPset(pid, JOURNAL_PSET, [[String(n).padStart(6, '0'), 'IFCTEXT', text]]);
  const over = rows.length + 1 - MAX_ENTRIES;
  if (over > 0) {
    const gone = rows.slice(0, over).map((r) => r.id);
    const def = journalProps(new ModelWriter(w.W, w.api, w.mid)).d.def, line = w.touch(def);
    line.HasProperties = line.HasProperties.filter((h) => !gone.includes(h.value));
    w.write(line);
    for (const id of gone) w.dropTree(id);
    w._defs = null;
    w.upsertPset(pid, JOURNAL_PSET, [['Dropped', 'IFCINTEGER', dropped + over]]);
  }
  return true;
}

/** A modelChange op that empties the journal (one undo step brings it back). */
export const clearOp = () => (ed) => new ModelWriter(ed.W, ed.api, ed.mid).run((w) => {
  const { d, rows } = journalProps(w);
  if (!d) return {};
  const all = (d.line.HasProperties || []).map((h) => h.value);
  const line = w.touch(d.def);
  // a property set must hold at least one property
  const keep = w.propLines([['Dropped', 'IFCINTEGER', 0]]);
  line.HasProperties = keep;
  w.write(line);
  for (const id of all) w.dropTree(id);
  return { cleared: rows.length };
});

/** The step's change and its journal line become one undo step. */
export function attachEntry(ed, start, entry) {
  if (ed.changes.length <= start) return;
  const mark = ed.changes.length - 1, last = ed.changes[mark];
  ed.modelChange((e) => new ModelWriter(e.W, e.api, e.mid).run((w) => { appendEntry(w, entry); return {}; }), { label: '' });
  if (last.kind === 'model') { ed.foldLast(mergeJournals); return; }
  const g = ed.group(mark, last.label || '');   // a value set on one element is not a journaled change: the two go together as a group
  if (last.by) g.by = last.by;
}

export function journaled(env, tool) {
  return {
    ...tool,
    run: async (args, ctx) => {
      const ed = env.journal?.() === false ? null : env.ed?.();
      const start = ed ? ed.changes.length : 0;
      const result = await tool.run(args, ctx);
      if (ed && env.ed() === ed && !args?.dryRun && !ctx?.preview) {
        try { attachEntry(ed, start, { tool: tool.name, args, result, by: env.journalBy || 'assistant' }); } catch (e) { console.warn('step journal', e); }
      }
      return result;
    },
  };
}

/** Where each GlobalId sits in a step's result: GlobalId → "a.b.0". */
function guidPaths(v, path, out) {
  if (typeof v === 'string') { if (path && GUID.test(v) && !out.has(v)) out.set(v, path); return; }
  if (!v || typeof v !== 'object') return;
  for (const [k, x] of Object.entries(v)) if (KEY.test(k)) guidPaths(x, path ? path + '.' + k : k, out);
}
const strings = (v, out) => { if (typeof v === 'string') out.add(v); else if (v && typeof v === 'object') for (const x of Object.values(v)) strings(x, out); return out; };

export function toStepsFile(entries, { from = 1, to = entries.length } = {}) {
  const a = Math.max(1, Math.floor(from) || 1), b = Math.min(entries.length, Math.floor(to) || entries.length);
  const made = new Map(), steps = [], notReplayable = [];
  let outside = 0;
  for (let i = a; i <= b; i++) {
    const e = entries[i - 1];
    if (e.tooLong) { notReplayable.push({ n: i, tool: e.tool }); continue; }
    const swap = (v) => {
      if (typeof v === 'string') {
        if (!GUID.test(v)) return v;
        if (made.has(v)) return made.get(v);
        outside++;
        return v;
      }
      if (Array.isArray(v)) return v.map(swap);
      if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x)]));
      return v;
    };
    steps.push({ tool: e.tool, args: swap(e.args) });
    const given = strings(e.args, new Set()), paths = new Map(), n = steps.length;
    guidPaths(e.result, '', paths);
    for (const [g, p] of paths) if (!made.has(g) && !given.has(g)) made.set(g, '$' + n + '.' + p);
  }
  return { format: FORMAT, app: 'bimcraft', made: new Date().toISOString(), steps, notes: { dropped: 0, outside, ...(notReplayable.length ? { notReplayable } : {}) } };
}

export function readStepsFile(text) {
  const no = (code, n) => ({ steps: [], problems: [{ code, ...(n ? { n } : {}) }] });
  if (typeof text !== 'string' || text.length > MAX_FILE || bytesOf(text) > MAX_FILE) return no('size');
  let j;
  try { j = JSON.parse(text.replace(/^﻿/, '')); } catch { return no('json'); }
  const list = Array.isArray(j) ? j : j && typeof j === 'object' ? j.steps : null;
  if (!Array.isArray(list) || !list.length) return no('shape');
  if (list.length > MAX_STEPS) return no('count');
  const steps = [];
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    if (!s || typeof s !== 'object' || !toolOk(s.tool) || !(s.args === undefined || isArgs(s.args)) || Object.keys(s).some((k) => BANNED.has(k))) return no('step', i + 1);
    const args = { ...(s.args || {}) };
    delete args.doc;
    steps.push({ tool: s.tool, args });
  }
  const skipped = Array.isArray(j?.notes?.notReplayable) ? j.notes.notReplayable.filter((x) => toolOk(x?.tool)).slice(0, 20).map((x) => x.tool) : [];
  return { steps, problems: [], skipped };
}
