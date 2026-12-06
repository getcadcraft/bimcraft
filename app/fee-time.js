/* SPDX-License-Identifier: Apache-2.0 */
/**
 * fee-time.js (0.13 MW.115): the hours of each work stage against its fee and hours budget. No DOM, no storage and no clock of its own:
 * the time is handed in, so Node can test every rule.
 *
 *   newRecord(project) → record; cleanRecord(raw) → record (reads one we did not write: bounds on every number)
 *   new Clock({ gapMax: 90 }).tick(record, now, { visible, focused, lastInput, open }) → { record, running, why }
 *   totals(record) → { stages: [{ id, name, seconds, hours, budget, pct, cost, fee, left, over }], sum }
 *   byDay(record) → [{ day, rows: [{ stage, seconds }], seconds }]; addEdit(record, { day, stage, hours, note, at }) → { ok, record | error }
 *   toCsv(record) / fromCsv(text) → record | null; mergeRecords(stored, mine); storageKey(projectId)
 *
 * Record: { v: 1, project, currency, idleMin, current, stages: [{ id, name, fee, hours, rate }],
 *           days: { 'YYYY-MM-DD': { stageId: seconds } }, edits: [{ day, stage, seconds, note, at }] }
 * fee, hours (the budget) and rate are numbers or null (empty). The names are OUR plain six, not any institute's plan of work; each can be changed.
 */
export const MAX_STAGES = 40;
const MAX_NAME = 60, MAX_MONEY = 1e9, MAX_HOURS = 1e6, MAX_DAY_SECONDS = 86400, MAX_EDIT_SECONDS = 1e7, MAX_DAYS = 5000, MAX_EDITS = 2000;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/, ID_RE = /^[A-Za-z0-9_-]{1,20}$/;
const BAD = new Set(['__proto__', 'constructor', 'prototype']);

export const storageKey = (projectId) => 'bimcraft.feeTime.' + String(projectId ?? '');

/** The local calendar day of a time in ms. */
export function dayOf(ms) {
  const d = new Date(ms), p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

const num = (v, lo, hi) => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).trim());
  return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
};
const text = (v, max = MAX_NAME) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, max);
const round3 = (n) => Math.round(n * 1000) / 1000;
const validDay = (s) => DAY_RE.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));

export function newRecord(project = '') {
  const stages = [];
  for (let i = 1; i <= 6; i++) stages.push({ id: 's' + i, name: 'fee.stage.' + i, fee: null, hours: null, rate: null });
  return { v: 1, project: text(project, 200), currency: '', idleMin: 5, current: 's1', stages, days: {}, edits: [] };
}

export function cleanRecord(raw) {
  const out = newRecord(raw && typeof raw === 'object' ? raw.project : '');
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  out.currency = text(raw.currency, 12);
  out.idleMin = num(raw.idleMin, 1, 120) ?? 5;
  if (Array.isArray(raw.stages) && raw.stages.length) {
    const seen = new Set(), stages = [];
    for (const s of raw.stages.slice(0, MAX_STAGES)) {
      if (!s || typeof s !== 'object') continue;
      const id = typeof s.id === 'string' && ID_RE.test(s.id) && !BAD.has(s.id) ? s.id : null;
      if (!id || seen.has(id)) continue;
      seen.add(id);
      stages.push({ id, name: text(s.name), fee: num(s.fee, 0, MAX_MONEY), hours: num(s.hours, 0, MAX_HOURS), rate: num(s.rate, 0, MAX_MONEY) });
    }
    if (stages.length) out.stages = stages;
  }
  const ids = new Set(out.stages.map((s) => s.id));
  out.current = typeof raw.current === 'string' && ids.has(raw.current) ? raw.current : out.stages[0].id;
  if (raw.days && typeof raw.days === 'object' && !Array.isArray(raw.days)) {
    let n = 0;
    for (const day of Object.keys(raw.days)) {
      if (n >= MAX_DAYS) break;
      const row = raw.days[day];
      if (!validDay(day) || !row || typeof row !== 'object') continue;
      const keep = {};
      for (const id of Object.keys(row)) { const sec = num(row[id], 0, MAX_DAY_SECONDS); if (ids.has(id) && sec !== null && sec > 0) keep[id] = round3(sec); }
      if (Object.keys(keep).length) { out.days[day] = keep; n++; }
    }
  }
  if (Array.isArray(raw.edits)) {
    for (const e of raw.edits.slice(0, MAX_EDITS)) {
      if (!e || typeof e !== 'object') continue;
      const sec = num(e.seconds, -MAX_EDIT_SECONDS, MAX_EDIT_SECONDS);
      if (!validDay(String(e.day)) || !ids.has(e.stage) || sec === null || sec === 0) continue;
      out.edits.push({ day: e.day, stage: e.stage, seconds: round3(sec), note: text(e.note, 200), at: num(e.at, 0, 8.64e15) ?? 0 });
    }
  }
  return out;
}

/** What the page's state means for counting: one of running, hidden, no-focus, idle, no-project, no-stage. */
export class Clock {
  constructor({ gapMax = 90 } = {}) { this.gapMax = gapMax; this.last = null; }
  /** Add the seconds since the last tick to today's day and the current stage, only when everything allows it. */
  tick(record, now, { visible = true, focused = true, lastInput = now, open = true } = {}) {
    const prev = this.last;
    this.last = now;
    let why = 'running';
    if (!open || !record) why = 'no-project';
    else if (!record.stages.some((s) => s.id === record.current)) why = 'no-stage';
    else if (!visible) why = 'hidden';
    else if (!focused) why = 'no-focus';
    else if (!(now - lastInput < record.idleMin * 60000)) why = 'idle';
    if (why !== 'running') return { record, running: false, why };
    const gap = prev === null ? 0 : (now - prev) / 1000;
    if (gap > 0 && gap <= this.gapMax) {
      const day = dayOf(now), row = record.days[day] || (record.days[day] = {});   // midnight: the day the tick ends in
      row[record.current] = round3(Math.min(MAX_DAY_SECONDS, (row[record.current] || 0) + gap));
    }
    return { record, running: true, why };
  }
  reset() { this.last = null; }
}

const stageSeconds = (record) => {
  const m = new Map(record.stages.map((s) => [s.id, 0]));
  for (const row of Object.values(record.days)) for (const [id, sec] of Object.entries(row)) if (m.has(id)) m.set(id, m.get(id) + sec);
  for (const e of record.edits) if (m.has(e.stage)) m.set(e.stage, m.get(e.stage) + e.seconds);
  return m;
};

export function totals(record) {
  const secs = stageSeconds(record), stages = [];
  const sum = { seconds: 0, hours: 0, budget: 0, fee: 0, cost: 0, left: null, pct: null, over: false };
  let anyFee = false;
  for (const s of record.stages) {
    const seconds = Math.max(0, secs.get(s.id) || 0), hours = seconds / 3600;
    const budget = s.hours ? s.hours : null, fee = s.fee ?? null;
    const pct = budget ? (hours / budget) * 100 : null;
    const cost = s.rate !== null && s.rate !== undefined ? hours * s.rate : null;
    const left = fee !== null && cost !== null ? fee - cost : null;
    const over = (pct !== null && pct > 100) || (left !== null && left < 0);
    stages.push({ id: s.id, name: s.name, seconds, hours, budget, pct, cost, fee, left, over });
    sum.seconds += seconds; sum.hours += hours; sum.budget += budget || 0; sum.cost += cost || 0;
    if (fee !== null) { sum.fee += fee; anyFee = true; }
  }
  sum.left = anyFee ? sum.fee - sum.cost : null;
  sum.pct = sum.budget ? (sum.hours / sum.budget) * 100 : null;
  sum.over = stages.some((s) => s.over);
  return { stages, sum };
}

/** Rows for the list by day, newest first: the counted time plus the corrections of that day. */
export function byDay(record) {
  const map = new Map();
  const add = (day, stage, sec) => { const r = map.get(day) || new Map(); r.set(stage, (r.get(stage) || 0) + sec); map.set(day, r); };
  for (const [day, row] of Object.entries(record.days)) for (const [id, sec] of Object.entries(row)) add(day, id, sec);
  for (const e of record.edits) add(e.day, e.stage, e.seconds);
  return [...map.keys()].sort().reverse().map((day) => {
    const rows = [...map.get(day)].map(([stage, seconds]) => ({ stage, seconds })).filter((r) => Math.abs(r.seconds) > 0.0005);
    return { day, rows, seconds: rows.reduce((a, r) => a + r.seconds, 0) };
  }).filter((d) => d.rows.length);
}

/** Book or take off hours for a day and stage. → { ok: true, record } | { ok: false, error: 'day'|'stage'|'hours'|'negative'|'full' } (a stage never goes below 0). */
export function addEdit(record, { day, stage, hours, note = '', at = 0 } = {}) {
  if (!validDay(String(day))) return { ok: false, error: 'day' };
  if (!record.stages.some((s) => s.id === stage)) return { ok: false, error: 'stage' };
  const h = typeof hours === 'number' ? hours : Number(String(hours ?? '').trim().replace(',', '.'));
  if (!Number.isFinite(h) || h === 0 || Math.abs(h) * 3600 > MAX_EDIT_SECONDS) return { ok: false, error: 'hours' };
  if (record.edits.length >= MAX_EDITS) return { ok: false, error: 'full' };
  const seconds = round3(h * 3600);
  const have = stageSeconds(record).get(stage) || 0;
  if (have + seconds < -0.0005) return { ok: false, error: 'negative', have: have / 3600 };
  record.edits.push({ day, stage, seconds, note: text(note, 200), at: Number(at) || 0 });
  return { ok: true, record };
}

// ---- CSV: two blocks in one file: the stages, then the days (Day,Stage,Hours,Note,Edited). Numbers with a point, whatever the language.
const q = (v) => { const s = String(v ?? ''); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const n9 = (n) => (n === null || n === undefined ? '' : String(Math.round(n * 1e9) / 1e9));

export function toCsv(record) {
  const L = [];
  L.push(['Project', record.project].map(q).join(','), ['Currency', record.currency].map(q).join(','), ['Idle limit (minutes)', record.idleMin].map(q).join(','), ['Current stage', record.current].map(q).join(',')); // i18n-ignore: CSV file text
  L.push('Stage,Name,Fee,Hours budget,Rate'); // i18n-ignore: CSV file text
  for (const s of record.stages) L.push([s.id, s.name, n9(s.fee), n9(s.hours), n9(s.rate)].map(q).join(','));
  L.push('', 'Day,Stage,Hours,Note,Edited');
  for (const day of Object.keys(record.days).sort()) for (const id of Object.keys(record.days[day])) L.push([day, id, n9(record.days[day][id] / 3600), '', ''].map(q).join(','));
  for (const e of record.edits) L.push([e.day, e.stage, n9(e.seconds / 3600), e.note, e.at || 1].map(q).join(','));
  return L.join('\r\n') + '\r\n';
}

function rows(textIn) {
  const out = [];
  let row = [], cur = '', inQ = false, any = false;
  const s = String(textIn ?? '').replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQ) { if (c === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else inQ = false; } else cur += c; continue; }
    if (c === '"') { inQ = true; any = true; } else if (c === ',') { row.push(cur); cur = ''; any = true; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; if (any || cur) { row.push(cur); out.push(row); } else out.push(null); row = []; cur = ''; any = false; }
    else { cur += c; any = true; }
  }
  if (any || cur) { row.push(cur); out.push(row); }
  return out;
}

/** Read what toCsv wrote. → a clean record, or null when it is not such a file. */
export function fromCsv(textIn) {
  const R = rows(textIn);
  const raw = { v: 1, project: '', currency: '', idleMin: 5, current: '', stages: [], days: {}, edits: [] };
  let block = 'meta', found = false;
  for (const r of R) {
    if (!r) { continue; }
    if (r[0] === 'Stage' && r[1] === 'Name') { block = 'stages'; found = true; continue; }
    if (r[0] === 'Day' && r[1] === 'Stage') { block = 'days'; continue; }
    if (block === 'meta') {
      if (r[0] === 'Project') raw.project = r[1] ?? ''; else if (r[0] === 'Currency') raw.currency = r[1] ?? '';
      else if (r[0] === 'Idle limit (minutes)') raw.idleMin = r[1]; else if (r[0] === 'Current stage') raw.current = r[1] ?? ''; // i18n-ignore: CSV file text
    } else if (block === 'stages') raw.stages.push({ id: r[0], name: r[1], fee: r[2], hours: r[3], rate: r[4] });
    else {
      const h = Number(r[2]);
      if (!Number.isFinite(h)) continue;
      const sec = Math.round(h * 3600 * 1000) / 1000;
      if (r[4]) raw.edits.push({ day: r[0], stage: r[1], seconds: sec, note: r[3] ?? '', at: Number(r[4]) === 1 ? 0 : Number(r[4]) });
      else { (raw.days[r[0]] || (raw.days[r[0]] = {}))[r[1]] = sec; }
    }
  }
  return found ? cleanRecord(raw) : null;
}

/** Two tabs, one project: take the larger seconds of each day and stage, and every correction of either. Settings are `mine`. */
export function mergeRecords(stored, mine) {
  if (!stored) return mine;
  const other = cleanRecord(stored), ids = new Set(mine.stages.map((s) => s.id));
  for (const [day, row] of Object.entries(other.days)) {
    const t = mine.days[day] || (mine.days[day] = {});
    for (const [id, sec] of Object.entries(row)) if (ids.has(id) && sec > (t[id] || 0)) t[id] = sec;
  }
  const key = (e) => e.day + '|' + e.stage + '|' + e.seconds + '|' + e.at + '|' + e.note;
  const have = new Set(mine.edits.map(key));
  for (const e of other.edits) if (ids.has(e.stage) && !have.has(key(e)) && mine.edits.length < MAX_EDITS) mine.edits.push(e);
  return mine;
}
