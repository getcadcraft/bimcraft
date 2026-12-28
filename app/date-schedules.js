/* SPDX-License-Identifier: Apache-2.0 */
/**
 * date-schedules.js: named schedules of dates, each made for chosen parties. No DOM: node bin/test-bimcraft.mjs --date-schedules
 * (tools/bimcraft-test/date-schedules-test.mjs) runs it in Node. A schedule for a party is a view, not a lock: nothing here limits who can read the file.
 *
 * Kept on the IfcProject in a property set of its own, CadCraft_DateSchedules (Format 'cadcraft-date-schedules 1', Data = JSON in an IfcText), beside
 * CadCraft_Deliverables, which is not changed; a file without it reads as empty, an older build ignores it.
 *
 *   data = { schedules: [{ id, name, parties: [partyId], milestones: [{ id, title, date, note }], items: [deliverableId] }], notes: [{ kind: 'party'|'item', name, schedules: [name] }] }
 *   notes: what was taken off because it was deleted; written in the same undo step as the deletion, gone at the next change of the schedules.
 *   cleanData(raw, { partyIds?, itemIds? }) → { data, errors }      readSchedules(w) → data        saveOp(data) → op for IfcEditor.modelChange
 *   pruneInto(w, { parties, items })   inside the caller's own undo step: parties / items = what is left [{ id }], with what was there before
 *   datesOf(schedule, deliverables, today, labelOf?) → [{ type, id, title, date, note, late, days }] in date order
 *   forParty(data, partyId) → schedules       rowsOf(schedules, deliverables, today, labelOf?) → rows of one or more schedules, a deliverable once
 *   csvOf(rows, head) → text                  icsOf(rows, { stamp, seed, calName }) → text (all-day events, RFC 5545)
 */
import { ModelWriter } from './model-write.js';
import { ids } from './ifc-util.js';
import { isLate, readDeliverables } from './deliverables.js';
import { readResponsibilities, newId, q } from './responsibilities.js';

export const PSET = 'CadCraft_DateSchedules', FORMAT = 'cadcraft-date-schedules 1';
export const LIMITS = { schedules: 100, milestones: 200, items: 3000, parties: 60, name: 120, note: 500, notes: 20 };
const err = (key, fill = {}) => ({ key, fill });
const fail = (key, fill = {}) => Object.assign(new Error(key), { key, fill });
const oneLine = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const ID_RE = /^[a-z][a-z0-9]{0,11}$/;
const DAY = 86400000;
const utcOf = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); if (!m) return NaN; const t = Date.UTC(+m[1], +m[2] - 1, +m[3]), d = new Date(t); return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? t : NaN; };
export const validDate = (s) => Number.isFinite(utcOf(s));
export const daysLeft = (date, today) => Math.round((utcOf(date) - utcOf(today)) / DAY);

export const emptyData = () => ({ schedules: [], notes: [] });
const list = (v) => (Array.isArray(v) ? v : []);

export function cleanData(raw, { partyIds = null, itemIds = null } = {}) {
  let obj = raw;
  const errors = [];
  if (typeof raw === 'string') { try { obj = JSON.parse(raw); } catch (e) { return { data: emptyData(), errors: [err('dlv.ds.err.json')] }; } }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { data: emptyData(), errors: raw === null || raw === undefined || raw === '' ? [] : [err('dlv.ds.err.json')] };
  const schedules = [], used = new Set(), names = new Set();
  const uniq = (ids_, max) => { const out = [], seen = new Set(); for (const x of list(ids_)) if (typeof x === 'string' && ID_RE.test(x) && !seen.has(x) && out.length < max) { seen.add(x); out.push(x); } return out; };
  for (const s of list(obj.schedules)) {
    if (!s || typeof s !== 'object') continue;
    if (schedules.length >= LIMITS.schedules) { errors.push(err('dlv.ds.err.toomany', { n: LIMITS.schedules })); break; }
    const name = oneLine(s.name, LIMITS.name);
    if (!name) { errors.push(err('dlv.ds.err.name')); continue; }
    if (names.has(name.toLowerCase())) { errors.push(err('dlv.ds.err.dup', { name })); continue; }
    let id = ID_RE.test(String(s.id)) && !used.has(s.id) ? s.id : '';
    if (!id) id = newId([...used].map((x) => ({ id: x })), 'x');
    used.add(id); names.add(name.toLowerCase());
    const milestones = [], mids = new Set();
    for (const m of list(s.milestones)) {
      if (!m || typeof m !== 'object') continue;
      if (milestones.length >= LIMITS.milestones) { errors.push(err('dlv.ds.err.toomanydates', { n: LIMITS.milestones })); break; }
      const title = oneLine(m.title, LIMITS.name), date = String(m.date ?? '').trim();
      if (!title || !validDate(date)) { errors.push(err('dlv.ds.err.milestone')); continue; }
      let mid = ID_RE.test(String(m.id)) && !mids.has(m.id) ? m.id : '';
      if (!mid) mid = newId([...mids].map((x) => ({ id: x })), 'm');
      mids.add(mid);
      milestones.push({ id: mid, title, date, note: oneLine(m.note, LIMITS.note) });
    }
    schedules.push({ id, name,
      parties: uniq(s.parties, LIMITS.parties).filter((p) => !partyIds || partyIds.has(p)),
      milestones,
      items: uniq(s.items, LIMITS.items).filter((d) => !itemIds || itemIds.has(d)) });
  }
  const notes = list(obj.notes).filter((n) => n && (n.kind === 'party' || n.kind === 'item')).slice(-LIMITS.notes)
    .map((n) => ({ kind: n.kind, name: oneLine(n.name, LIMITS.name), schedules: list(n.schedules).slice(0, LIMITS.schedules).map((x) => oneLine(x, LIMITS.name)) }));
  return { data: { schedules, notes }, errors };
}

// ------------------------------------------------------------------------------------------------ the open model
const projectId = (w) => { const v = ids(w.api, w.mid, 'IFCPROJECT'); return v.length ? v[0] : null; };
const stored = (w) => { const pid = projectId(w); if (pid === null) return null; const ps = w.readPset(pid, PSET); return ps && ps.Data ? { pid, text: String(ps.Data) } : null; };
export const storedSchedules = (w) => { const s = stored(w); return s ? { pid: s.pid, data: cleanData(s.text).data } : null; };   // MW.1639: everything in the file, for the copy made for a party
export const writeSchedules = (w, pid, data) => w.upsertPset(pid, PSET, [['Data', 'IFCTEXT', JSON.stringify({ format: 'cadcraft-date-schedules', version: 1, ...data })], ['Format', 'IFCLABEL', FORMAT]]);

/** The schedules of the open model; a party or deliverable that is not there is not listed. */
export function readSchedules(w) {
  const s = stored(w);
  if (!s) return emptyData();
  return cleanData(s.text, { partyIds: new Set(readResponsibilities(w).parties.map((p) => p.id)), itemIds: new Set(readDeliverables(w).deliverables.map((d) => d.id)) }).data;
}
/** One undo step. */
export function saveOp(raw) {
  const r = cleanData(raw);
  const hard = r.errors[0];
  if (hard) throw fail(hard.key, hard.fill);   // nothing is dropped without saying so
  return (ed) => {
    const w = new ModelWriter(ed.W, ed.api, ed.mid);
    return w.run(() => {
      const pid = projectId(w);
      if (pid === null) throw fail('dlv.err.noproject');
      writeSchedules(w, pid, r.data);
      return { id: pid, ids: [pid], made: new Map(), data: r.data };
    });
  };
}
/**
 * Called by the Responsibilities and Deliverables saves, inside their undo step: a party or deliverable that was there before (`was`, [{ id, name | title }])
 * and is not there now (`now`) is taken off every schedule, with a note. Its id may be given to a new one later, so it must not stay behind.
 */
export function pruneData(data, { parties = null, items = null } = {}) {
  const out = JSON.parse(JSON.stringify(data));
  let changed = false;
  const run = (pair, field, kind) => {
    if (!pair) return;
    const left = new Set(pair.now.map((x) => x.id));
    for (const x of pair.was) {
      if (left.has(x.id)) continue;
      const from = out.schedules.filter((s) => s[field].includes(x.id));
      if (!from.length) continue;
      for (const s of from) s[field] = s[field].filter((v) => v !== x.id);
      out.notes.push({ kind, name: x.name || x.title || x.id, schedules: from.map((s) => s.name) });
      changed = true;
    }
  };
  run(parties, 'parties', 'party');
  run(items, 'items', 'item');
  out.notes = out.notes.slice(-LIMITS.notes);
  return { data: out, changed };
}
export function pruneInto(w, what) {
  const s = stored(w);
  if (!s) return false;
  const r = pruneData(cleanData(s.text).data, what);
  if (r.changed) writeSchedules(w, s.pid, r.data);
  return r.changed;
}

// ------------------------------------------------------------------------------------------------ the dates
export const forParty = (data, partyId) => data.schedules.filter((s) => !partyId || s.parties.includes(partyId));
const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.title < b.title ? -1 : a.title > b.title ? 1 : 0);

/** Milestones and the due dates of the schedule's deliverables. A deliverable without a due date has no date to list. */
export function datesOf(schedule, deliverables, today, labelOf = (d) => d.title) {
  const by = new Map(deliverables.map((d) => [d.id, d]));
  const out = schedule.milestones.map((m) => ({ type: 'milestone', id: m.id, title: m.title, date: m.date, note: m.note, late: m.date < today, days: daysLeft(m.date, today) }));
  for (const id of schedule.items) {
    const d = by.get(id);
    if (d && validDate(d.due)) out.push({ type: 'deliverable', id, title: labelOf(d), date: d.due, note: d.note || '', late: isLate(d, today), days: daysLeft(d.due, today) });
  }
  return out.sort(byDate);
}
/** The rows of one or more schedules in date order. A deliverable that is in two of them is one row naming both. */
export function rowsOf(schedules, deliverables, today, labelOf) {
  const out = [], items = new Map();
  for (const s of schedules) for (const r of datesOf(s, deliverables, today, labelOf)) {
    const seen = r.type === 'deliverable' ? items.get(r.id) : null;
    if (seen) { seen.schedules.push(s.name); continue; }
    const row = { ...r, schedule: s.id, schedules: [s.name] };
    if (r.type === 'deliverable') items.set(r.id, row);
    out.push(row);
  }
  return out.sort(byDate);
}

// ------------------------------------------------------------------------------------------------ CSV and calendar text
/** head = the column names in the page's language: Schedule, Date, Title, Type, Days left, Late, Note. `say` = { milestone, deliverable, late }. */
export function csvOf(rows, head, say = { milestone: 'milestone', deliverable: 'deliverable', late: 'late' }) {
  const all = [head, ...rows.map((r) => [r.schedules.join('; '), r.date, r.title, say[r.type], String(r.days), r.late ? say.late : '', r.note])];
  return all.map((r) => r.map((c) => (/^-\d+$/.test(c) ? c : q(c))).join(',')).join('\r\n') + '\r\n';
}
// RFC 5545: TEXT values escape \ ; , and line breaks; a line is at most 75 octets, a longer one continues after CRLF and a space; a character is never split.
const esc = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ');
const octets = (c) => { const n = c.codePointAt(0); return n < 0x80 ? 1 : n < 0x800 ? 2 : n < 0x10000 ? 3 : 4; };
export function fold(line) {
  const parts = [];
  let cur = '', n = 0;
  for (const c of line) {
    const k = octets(c);
    if (n + k > 75) { parts.push(cur); cur = ' '; n = 1; }
    cur += c; n += k;
  }
  parts.push(cur);
  return parts.join('\r\n');
}
const day = (t) => new Date(t).toISOString().slice(0, 10).replace(/-/g, '');
/** stamp = a Date (when the file is made); seed tells one project from another, so event ids stay the same from one export to the next. */
export function icsOf(rows, { stamp = new Date(), seed = '', calName = '' } = {}) {
  const at = stamp.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const tag = String(seed).replace(/[^A-Za-z0-9]/g, '') || 'project';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CadCraft//BimCraft date schedules//EN', 'CALSCALE:GREGORIAN', ...(calName ? ['X-WR-CALNAME:' + esc(calName)] : [])];   // i18n-ignore: calendar file syntax
  for (const r of rows) {
    const uid = (r.type === 'deliverable' ? r.id : r.schedule + '-' + r.id) + '-' + tag + '@cadcraft';
    const about = [r.schedules.join('; '), r.note].filter(Boolean).join('\n');
    lines.push('BEGIN:VEVENT', 'UID:' + uid, 'DTSTAMP:' + at, 'DTSTART;VALUE=DATE:' + day(utcOf(r.date)), 'DTEND;VALUE=DATE:' + day(utcOf(r.date) + DAY),
      'SUMMARY:' + esc(r.title), 'DESCRIPTION:' + esc(about), 'TRANSP:TRANSPARENT', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
