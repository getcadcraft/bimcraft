/* SPDX-License-Identifier: Apache-2.0 */
/**
 * stages/changes.js: change orders (MW.1564). A change order is a record of kind `change` in the ONE issue history (CO-001, CO-002 …),
 * with a cost and a number of days, approved or rejected by name, totalled against the contract. DOM-free:
 * node tools/bimcraft-test/stages-run.mjs --changes.
 *
 * Kept in the IFC beside the other records (stages/records.js):
 *   project   CadCraft_RecordExtras: Extras[<record id>] = { cause, co: { cost, days, from: [ref], log: [{ state, by, on, note }] } }
 *             and Contract = JSON { sum, end, currency } (currency only when the model's cost settings name none)
 *   element   CadCraft_ChangeOrder: Refs ('CO-003; CO-001'), Latest, Status (proposed | approved | rejected)
 * The record's own status is one of the shared states (proposed = open, approved = approved, rejected = closed), so the shared list is unchanged.
 *
 *   parseAmount(text) → number | null (empty) | NaN (not a plain number) · parseDays(text) → integer | null | NaN
 *   recordChangeOp(spec) · editChangeOp(id, spec) · setChangeStatusOp(id, 'approved' | 'rejected' | 'proposed', { by, on, note }) · removeRecordOp(id) (records.js)
 *   readChanges(history, extras) → [record + { state, co, cause, decided }] oldest number first
 *   fromInstruction(record, extras) → the spec of a change order made from a site instruction · ordersFrom(history, extras, ref) → ['CO-003']
 *   readContract(w) → { sum, end, currency } · setContractOp(spec)
 *   changeTotals(orders, contract) → { approved: { n, cost, days }, pending: { … }, rejected, uncosted, revisedSum, revisedEnd }
 *   changeLogRows(orders, { t, currency, contract }) → { head, rows, foot } · changeCsv(table) → text
 */
import { op } from '../model-ops.js';
import { readIssues } from '../issue-set.js';
import { putRecord, nextRef } from '../issuelog/history.js';
import { refuse, clean, cleanText, projectId, readJson, day, today as todayStr } from './common.js';
import { EXTRAS_PSET, CAUSES, commit, guidsOf, newId, cleanBase, cleanChange, extrasOf, changeStateOf, readExtras } from './records.js';

export const CHANGE_STATES = ['proposed', 'approved', 'rejected'];
const STATUS_OF = { proposed: 'open', approved: 'approved', rejected: 'closed' };
const MAX_COST = 1e12, MAX_DAYS = 100000;

/** A typed amount: "-1,200", "4 500.50", "−300". Commas and spaces only as thousands separators; anything else is not a plain number. */
export function parseAmount(text) {
  if (typeof text === 'number') return Number.isFinite(text) && Math.abs(text) <= MAX_COST ? Math.round(text * 100) / 100 : NaN;
  const s = String(text ?? '').trim().replace(/\u2212/g, '-');
  if (!s) return null;
  if (!/^[+-]?(\d+|\d{1,3}(,\d{3})+|\d{1,3}([ \u00a0]\d{3})+)(\.\d+)?$/.test(s)) return NaN;
  const v = Number(s.replace(/[, \u00a0]/g, ''));
  return Math.abs(v) <= MAX_COST ? Math.round(v * 100) / 100 : NaN;
}
export function parseDays(text) {
  const v = parseAmount(text);
  return v === null || Number.isNaN(v) ? v : Number.isInteger(v) && Math.abs(v) <= MAX_DAYS ? v : NaN;
}
function amounts(spec) {
  const cost = parseAmount(spec.cost), days = parseDays(spec.days);
  if (Number.isNaN(cost)) refuse('records.err.co.cost');
  if (Number.isNaN(days)) refuse('records.err.co.days');
  return { cost, days };
}
const fromList = (v) => [...new Set((Array.isArray(v) ? v : String(v ?? '').split(/[,;]+/)).map((r) => clean(r, 40)).filter(Boolean))];

// ---- reading -------------------------------------------------------------------------------------------------------------------
export function readChanges(history, extras) {
  return history.records.filter((r) => r.kind === 'change').map((r) => {
    const x = extrasOf(extras?.[r.id]), co = x.co || cleanChange({}), state = changeStateOf(r.status);
    const last = co.log[co.log.length - 1];
    return { ...r, co, cause: x.cause, state, decided: state !== 'proposed' && last && last.state === state ? last : null };
  }).sort((a, b) => a.ref.localeCompare(b.ref, undefined, { numeric: true }));
}
export const ordersFrom = (history, extras, ref) => readChanges(history, extras).filter((o) => ref && o.co.from.includes(ref)).map((o) => o.ref);
/** What a change order made from a site instruction starts with: cost and time come over only when they are plain numbers; else the old words are kept to show beside the boxes. */
export function fromInstruction(record, extras) {
  const x = extrasOf(extras?.[record.id]), cost = parseAmount(x.cost), days = parseDays(x.time);
  const plain = (v) => v !== null && !Number.isNaN(v);
  return { title: record.title, cause: x.cause, note: '', elements: [...record.elements], sheets: [...record.sheets], from: [record.ref], cost: plain(cost) ? cost : null, days: plain(days) ? days : null, oldCost: plain(cost) ? '' : x.cost, oldTime: plain(days) ? '' : x.time };
}

// ---- writing -------------------------------------------------------------------------------------------------------------------
export function recordChangeOp(spec = {}) {
  const title = clean(spec.title, 200);
  if (!title) refuse('records.err.title');
  if (spec.cause && !CAUSES.includes(spec.cause)) refuse('records.err.cause');
  const { cost, days } = amounts(spec);
  const id = newId('change', title), at = new Date().toISOString();
  return op((w) => commit(w, (history, extras) => {
    const b = cleanBase(spec), ref = nextRef(history, 'change'), els = guidsOf(w, spec.elements);
    const rec = { id, kind: 'change', issue: spec.issue || '', ref, title: b.title, date: b.date, by: b.by, note: b.note, status: STATUS_OF.proposed, sheets: b.sheets, elements: els, rev: '', link: b.link, file: null, app: 'bimcraft', target: '', at };
    extras[id] = extrasOf({ cause: spec.cause, co: { cost, days, from: fromList(spec.from), log: [{ state: 'proposed', by: b.by, on: b.date, note: '' }] } });
    return { history: putRecord(history, rec), extras, result: { record: id, ref, elements: els.length } };
  }));
}
function orderOf(history, id) {
  const rec = history.records.find((r) => r.id === id && r.kind === 'change');
  if (!rec) refuse('records.err.gone');
  return rec;
}
/** Change what an order says. Once approved or rejected, its cost and days are fixed until it is reopened. */
export function editChangeOp(id, spec = {}) {
  if (spec.title !== undefined && !clean(spec.title, 200)) refuse('records.err.title');
  if (spec.cause && !CAUSES.includes(spec.cause)) refuse('records.err.cause');
  const at = new Date().toISOString();
  return op((w) => commit(w, (history, extras) => {
    const rec = orderOf(history, id), x = extrasOf(extras[id]), co = x.co || cleanChange({});
    const next = amounts({ cost: spec.cost === undefined ? co.cost : spec.cost, days: spec.days === undefined ? co.days : spec.days });
    if (changeStateOf(rec.status) !== 'proposed' && (next.cost !== co.cost || next.days !== co.days)) refuse('records.err.co.locked');
    const merged = { ...rec, at,
      title: spec.title === undefined ? rec.title : clean(spec.title, 200),
      note: spec.note === undefined ? rec.note : cleanText(spec.note, 2000),
      by: spec.by === undefined ? rec.by : clean(spec.by, 120),
      date: day(spec.date) || rec.date,
      sheets: spec.sheets === undefined ? rec.sheets : (spec.sheets || []).map((s) => clean(s, 40)).filter(Boolean),
      elements: spec.elements === undefined ? rec.elements : guidsOf(w, spec.elements) };
    extras[id] = extrasOf({ ...x, cause: spec.cause === undefined ? x.cause : spec.cause, co: { ...co, ...next, from: spec.from === undefined ? co.from : fromList(spec.from) } });
    return { history: putRecord(history, merged), extras, result: { record: id, ref: rec.ref } };
  }));
}
/** proposed → approved | rejected, and approved | rejected → proposed (reopen, with a note). Every step keeps who, when and the note. */
export function setChangeStatusOp(id, state, { by = '', on = '', note = '' } = {}) {
  if (!CHANGE_STATES.includes(state)) refuse('records.err.co.step');
  if (!clean(by, 120)) refuse('records.err.co.name');
  if (state === 'proposed' && !cleanText(note, 1000)) refuse('records.err.co.note');
  const at = new Date().toISOString();
  return op((w) => commit(w, (history, extras) => {
    const rec = orderOf(history, id), x = extrasOf(extras[id]), co = x.co || cleanChange({});
    const now = changeStateOf(rec.status);
    if (state === 'proposed' ? now === 'proposed' : now !== 'proposed') refuse('records.err.co.step');
    extras[id] = extrasOf({ ...x, co: { ...co, log: [...co.log, { state, by, on: day(on) || todayStr(), note }] } });
    return { history: putRecord(history, { ...rec, status: STATUS_OF[state], at }), extras, result: { record: id, ref: rec.ref } };
  }));
}

// ---- the contract and the totals -------------------------------------------------------------------------------------------------
const cleanContract = (c) => ({ sum: typeof c?.sum === 'number' && Number.isFinite(c.sum) && Math.abs(c.sum) <= MAX_COST ? c.sum : null, end: day(c?.end), currency: /^[A-Z]{3}$/.test(c?.currency || '') ? c.currency : '' });
export const readContract = (w) => cleanContract(readJson(w, projectId(w), EXTRAS_PSET, 'Contract'));
export function setContractOp(spec = {}) {
  const sum = parseAmount(spec.sum);
  if (Number.isNaN(sum)) refuse('records.err.co.sum');
  if (spec.end && !day(spec.end)) refuse('records.err.co.end');
  const code = String(spec.currency ?? '').trim().toUpperCase();
  if (code && !/^[A-Z]{3}$/.test(code)) refuse('records.err.co.currency');
  return op((w) => {
    const pj = projectId(w);
    if (pj === undefined) refuse('records.err.noproject');
    w.upsertPset(pj, EXTRAS_PSET, [['Contract', 'IFCTEXT', JSON.stringify(cleanContract({ sum, end: spec.end, currency: code }))]]);
    return { id: pj, ids: [], made: new Map() };
  });
}
/** A date plus calendar days (UTC, so no clock change moves it). */
export function addDays(date, days) {
  if (!day(date)) return '';
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}
export function changeTotals(orders, contract = {}) {
  const sum = { approved: { n: 0, cents: 0, days: 0 }, proposed: { n: 0, cents: 0, days: 0 }, rejected: 0 };
  let uncosted = 0;
  for (const o of orders) {
    if (o.state === 'rejected') { sum.rejected++; continue; }
    const s = sum[o.state];
    s.n++; s.cents += Math.round((o.co.cost || 0) * 100); s.days += o.co.days || 0;
    if (o.co.cost === null) uncosted++;
  }
  const out = (s) => ({ n: s.n, cost: s.cents / 100, days: s.days });
  return {
    approved: out(sum.approved), pending: out(sum.proposed), rejected: sum.rejected, uncosted,
    revisedSum: typeof contract.sum === 'number' ? (Math.round(contract.sum * 100) + sum.approved.cents) / 100 : null,
    revisedEnd: addDays(contract.end, sum.approved.days),
  };
}

// ---- the log ---------------------------------------------------------------------------------------------------------------------
export function changeLogRows(orders, { t = (k) => k, currency = '', contract = {} } = {}) {
  const head = ['number', 'date', 'title', 'reason', 'from', 'cost', 'days', 'status', 'by', 'on', 'note', 'elements'].map((k) => t('co.csv.' + k) + (k === 'cost' && currency ? ' (' + currency + ')' : ''));
  const rows = orders.map((o) => [o.ref, o.date, o.title, o.cause ? t('si.cause.' + o.cause) : '', o.co.from.join('; '), o.co.cost ?? '', o.co.days ?? '', t('co.state.' + o.state), o.decided?.by || '', o.decided?.on || '',
    [o.note, o.decided?.note].filter(Boolean).join(' | '), o.elements.length]);
  const T = changeTotals(orders, contract);
  const line = (label, cost, days, extra = '') => ['', '', label, '', '', cost, days, extra];
  const foot = [line(t('co.tot.approved'), T.approved.cost, T.approved.days), line(t('co.tot.pending'), T.pending.cost, T.pending.days), line(t('co.tot.rejected'), '', '', T.rejected)];
  if (typeof contract.sum === 'number') foot.push(line(t('co.contract.sum'), contract.sum, ''), line(t('co.tot.sum'), T.revisedSum, ''));
  if (contract.end) foot.push(line(t('co.contract.end'), '', '', contract.end), line(t('co.tot.end'), '', '', T.revisedEnd));
  return { head, rows, foot };
}
/** Numbers go out as numbers; a text a spreadsheet would read as a formula is quoted off. */
const cell = (v) => {
  let s = String(v ?? '');
  if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
export const changeCsv = ({ head, rows, foot }) => [head, ...rows, [], ...foot].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';

/** The history and extras a model holds now (for hosts that read only the orders). */
export const ordersIn = (w) => readChanges(readIssues(w), readExtras(w));
