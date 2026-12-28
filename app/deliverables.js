/* SPDX-License-Identifier: Apache-2.0 */
/**
 * deliverables.js: what has to be handed over, by whom and by which stage (0.14 MW.339). No DOM: node bin/test-bimcraft.mjs --deliverables
 * (tools/bimcraft-test/deliverables-test.mjs) runs it in Node.
 *
 * Kept on the IfcProject in the property set CadCraft_Deliverables (Format 'cadcraft-deliverables 1', Data = JSON in an IfcText); a file without it reads as empty,
 * an older build ignores the set. The parties are the Responsibilities table's (responsibilities.js): a deliverable holds a party id, and a party added or
 * renamed here is added or renamed there, in the same undo step.
 *
 *   data = { stages: [{ id, name, date? }], deliverables: [{ id, title, kind, ref, party, stage, due, status, issue: { id, name, date } | null, note }] }
 *   kind: sheet | schedule | model | report | document · status: not started | in work | for review | issued | accepted
 *   cleanData(raw, partyIds?) → { data, errors }          untrusted (a file, a CSV): bad rows dropped, each said
 *   readDeliverables(w) → data       saveOp(data, { parties? }) → op for IfcEditor.modelChange (one undo step; `parties` replaces the Responsibilities parties too)
 *   today() / setToday(fn)           the clock of this list (a test sets it)      isLate(d, today?) · isDone(d)
 *   addFromModel(data, { sheets, schedules }) → { data, added }   a row for every sheet and schedule that has none (tied by id; a second run adds nothing)
 *   liveOf(d, ctx) → { label, removed }                           the number and name of a tied row as the model has them now
 *   applyIssue(data, issue) → { data, n }                         the rows of the sheets in the issue become issued (accepted stays)
 *   issueInto(w, issue) → boolean                                 the same on the open model's stored data, inside the issue's own undo step
 *   matrix(data, parties, { by: 'stage'|'party', group: 'kind'|'party'|'stage', today }) → { cols, groups, colTotals, total }
 *   moveTo(data, id, by, colId) → data       starterStages(t) · firstFill(...)      listCsv(data, parties, t?) · readCsv(text, data, parties) → { data, parties, preview, errors }
 *   listTable(data, parties, { t, today, sheets, schedules }) · matrixTable(...) → schedule-shaped { title, head, rows, total }
 */
import { ModelWriter } from './model-write.js';
import { ids } from './ifc-util.js';
import { readSheets } from './views-model.js';
import { PSET as RESP_PSET, FORMAT as RESP_FORMAT, readResponsibilities, cleanTable, newId, q, parseCsv } from './responsibilities.js';
import { pruneInto } from './date-schedules.js';   // MW.1417

export const PSET = 'CadCraft_Deliverables', FORMAT = 'cadcraft-deliverables 1';
export const KINDS = ['sheet', 'schedule', 'model', 'report', 'document'];
export const STATUSES = ['not started', 'in work', 'for review', 'issued', 'accepted'];
export const LIMITS = { rows: 3000, stages: 40, name: 120, note: 500, csv: 2000000 };
const err = (key, fill = {}) => ({ key, fill });
const fail = (key, fill = {}) => Object.assign(new Error(key), { key, fill });
const oneLine = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const ID_RE = /^[a-z][a-z0-9]{0,11}$/;
const REF_RE = /^[A-Za-z0-9:._-]{1,64}$/;
const validDate = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); if (!m) return false; const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3]; };
const dateOf = (s) => { const v = String(s ?? '').trim(); return validDate(v) ? v : ''; };

export const emptyData = () => ({ stages: [], deliverables: [] });
let clock = null;
export const setToday = (fn) => { clock = typeof fn === 'function' ? fn : null; };
export const today = () => { if (clock) return String(clock()).slice(0, 10); const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
export const isDone = (d) => d.status === 'issued' || d.status === 'accepted';
/** Late: due before today and not issued or accepted. */
export const isLate = (d, now = today()) => !!d.due && d.due < now && !isDone(d);

export function cleanData(raw, partyIds = null) {
  let obj = raw;
  const errors = [];
  if (typeof raw === 'string') { try { obj = JSON.parse(raw); } catch (e) { return { data: emptyData(), errors: [err('dlv.err.json')] }; } }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { data: emptyData(), errors: raw === null || raw === undefined || raw === '' ? [] : [err('dlv.err.json')] };
  const stages = [], sids = new Set(), snames = new Set();
  for (const s of Array.isArray(obj.stages) ? obj.stages : []) {
    if (!s || typeof s !== 'object') { errors.push(err('dlv.err.row')); continue; }
    if (stages.length >= LIMITS.stages) { errors.push(err('dlv.err.toomanystages', { n: LIMITS.stages })); break; }
    const name = oneLine(s.name, LIMITS.name);
    if (!name) { errors.push(err('dlv.err.stagename')); continue; }
    if (snames.has(name.toLowerCase())) { errors.push(err('dlv.err.stagedup', { name })); continue; }
    let id = ID_RE.test(String(s.id)) && !sids.has(s.id) ? s.id : '';
    if (!id) id = newId([...sids].map((x) => ({ id: x })), 's');
    sids.add(id); snames.add(name.toLowerCase());
    stages.push({ id, name, ...(dateOf(s.date) ? { date: dateOf(s.date) } : {}) });
  }
  const list = [], dids = new Set();
  for (const d of Array.isArray(obj.deliverables) ? obj.deliverables : []) {
    if (!d || typeof d !== 'object') { errors.push(err('dlv.err.row')); continue; }
    if (list.length >= LIMITS.rows) { errors.push(err('dlv.err.toomany', { n: LIMITS.rows })); break; }
    const title = oneLine(d.title, LIMITS.name);
    if (!title) { errors.push(err('dlv.err.title')); continue; }
    let id = ID_RE.test(String(d.id)) && !dids.has(d.id) ? d.id : '';
    if (!id) { let n = list.length + 1; while (dids.has('d' + n)) n++; id = 'd' + n; }
    dids.add(id);
    const kind = KINDS.includes(d.kind) ? d.kind : 'document';
    const status = STATUSES.includes(d.status) ? d.status : 'not started';   // i18n-ignore: a stored status value or a selector, not a word shown
    if (d.status && !STATUSES.includes(d.status)) errors.push(err('dlv.err.status', { title, value: String(d.status).slice(0, 20) }));
    const due = dateOf(d.due);
    if (d.due && !due) errors.push(err('dlv.err.date', { title, value: String(d.due).slice(0, 20) }));
    const party = typeof d.party === 'string' && (!partyIds || partyIds.has(d.party)) ? d.party : '';
    const stage = typeof d.stage === 'string' && sids.has(d.stage) ? d.stage : '';
    const iss = d.issue && typeof d.issue === 'object' ? { id: oneLine(d.issue.id, 40), name: oneLine(d.issue.name, LIMITS.name), date: dateOf(d.issue.date) } : null;
    list.push({ id, title, kind, ref: REF_RE.test(String(d.ref || '')) ? String(d.ref) : '', party, stage, due, status, issue: iss && (iss.id || iss.name) ? iss : null, note: oneLine(d.note, LIMITS.note) });
  }
  return { data: { stages, deliverables: list }, errors };
}

// ------------------------------------------------------------------------------------------------ the open model
const projectId = (w) => { const v = ids(w.api, w.mid, 'IFCPROJECT'); return v.length ? v[0] : null; };
const partyIdsOf = (w) => new Set(readResponsibilities(w).parties.map((p) => p.id));
export function readDeliverables(w) {
  const pid = projectId(w);
  if (pid === null) return emptyData();
  const ps = w.readPset(pid, PSET);
  if (!ps || !ps.Data) return emptyData();
  return cleanData(String(ps.Data), partyIdsOf(w)).data;
}
const dataText = (data) => JSON.stringify({ format: 'cadcraft-deliverables', version: 1, ...data });
/** One undo step. `parties` (optional) = the parties list to keep in the Responsibilities table (its tasks stay; cells of a removed party go). */
export function saveOp(raw, { parties = null } = {}) {
  const partyIds = parties ? new Set(parties.map((p) => p.id)) : null;
  const r = cleanData(raw, partyIds);
  const hard = r.errors.find((e) => ['dlv.err.json', 'dlv.err.toomanystages', 'dlv.err.toomany'].includes(e.key));
  if (hard) throw fail(hard.key, hard.fill);
  return (ed) => {
    const w = new ModelWriter(ed.W, ed.api, ed.mid);
    return w.run(() => {
      const pid = projectId(w);
      if (pid === null) throw fail('dlv.err.noproject');
      const wasItems = readDeliverables(w).deliverables;   // MW.1417
      let gone = null;
      if (parties) {
        const tb = readResponsibilities(w);
        gone = { was: tb.parties, now: parties };
        const next = cleanTable({ ...tb, parties: parties.map(({ id, name, role }) => ({ id, name, role })) }).table;
        w.upsertPset(pid, RESP_PSET, [['Table', 'IFCTEXT', JSON.stringify({ format: 'cadcraft-responsibilities', version: 1, ...next })], ['Format', 'IFCLABEL', RESP_FORMAT]]);
      }
      w.upsertPset(pid, PSET, [['Data', 'IFCTEXT', dataText(r.data)], ['Format', 'IFCLABEL', FORMAT]]);
      pruneInto(w, { parties: gone, items: { was: wasItems, now: r.data.deliverables } });   // MW.1417: what is deleted leaves the date schedules
      return { id: pid, ids: [pid], made: new Map(), data: r.data };
    });
  };
}

// ------------------------------------------------------------------------------------------------ from the model
const copy = (x) => JSON.parse(JSON.stringify(x));
const nextId = (list) => { const used = new Set(list.map((x) => x.id)); let n = list.length + 1; while (used.has('d' + n)) n++; return 'd' + n; };
/** A row for every sheet and schedule that has none. sheets: [{ id, number, title }], schedules: [{ key, title }]. */
export function addFromModel(data, { sheets = [], schedules = [] } = {}) {
  const out = copy(data);
  const has = new Set(out.deliverables.filter((d) => d.ref).map((d) => d.kind + ':' + d.ref));
  let added = 0;
  const add = (kind, ref, title) => {
    if (has.has(kind + ':' + ref) || out.deliverables.length >= LIMITS.rows) return;
    out.deliverables.push({ id: nextId(out.deliverables), title: oneLine(title, LIMITS.name) || ref, kind, ref, party: '', stage: '', due: '', status: 'not started', issue: null, note: '' });   // i18n-ignore: a stored status value or a selector, not a word shown
    has.add(kind + ':' + ref); added++;
  };
  for (const s of sheets) add('sheet', s.id, ((s.number || '') + ' ' + (s.title || '')).trim());
  for (const s of schedules) add('schedule', s.key, s.title || s.key);
  return { data: out, added };
}
/** What a tied row shows now: the sheet's number and name, the schedule's title; `removed` when the sheet or schedule is gone. */
export function liveOf(d, { sheets = [], schedules = null } = {}) {
  if (d.kind === 'sheet' && d.ref) {
    const s = sheets.find((x) => x.id === d.ref);
    return s ? { label: ((s.number || '') + ' ' + (s.title || '')).trim() || d.title, removed: false } : { label: d.title, removed: true };
  }
  if (d.kind === 'schedule' && d.ref && schedules) {
    const s = schedules.find((x) => x.key === d.ref);
    return s ? { label: s.title || d.title, removed: false } : { label: d.title, removed: true };
  }
  return { label: d.title, removed: false };
}
/** issue: { id, name?, code?, date, sheets: [{ id }] }. */
export function applyIssue(data, issue) {
  const out = copy(data), set = new Set((issue.sheets || []).map((s) => s.id));
  let n = 0;
  for (const d of out.deliverables) {
    if (d.kind !== 'sheet' || !set.has(d.ref) || d.status === 'accepted') continue;
    d.status = 'issued'; d.issue = { id: String(issue.id || ''), name: oneLine(issue.name || issue.code || '', LIMITS.name), date: dateOf(issue.date) }; n++;
  }
  return { data: out, n };
}
/** On the open model's stored rows, inside the caller's own undo step (issue-set.js recordIssueOp). */
export function issueInto(w, issue) {
  const pid = projectId(w);
  if (pid === null) return false;
  const ps = w.readPset(pid, PSET);
  if (!ps || !ps.Data) return false;
  const r = applyIssue(readDeliverables(w), issue);
  if (!r.n) return false;
  w.upsertPset(pid, PSET, [['Data', 'IFCTEXT', dataText(r.data)], ['Format', 'IFCLABEL', FORMAT]]);
  return true;
}

// ------------------------------------------------------------------------------------------------ parties and stages
export const STARTER_STAGES = ['concept', 'design', 'permit', 'construction', 'handover'];
/** Stages: from the names of the issues when there are any, else the plain starter list (t('dlv.stage.<n>')). */
export function firstStages(issueStages, t) {
  const seen = new Set(), names = [];
  for (const s of issueStages || []) { const n = oneLine(s, LIMITS.name); if (n && !seen.has(n.toLowerCase())) { seen.add(n.toLowerCase()); names.push(n); } }
  const list = names.length ? names : STARTER_STAGES.map((k) => t('dlv.stage.' + k));
  return list.slice(0, LIMITS.stages).map((name, i) => ({ id: 's' + (i + 1), name }));
}
/** Parties: the Responsibilities ones when there are some, else the roles filled in the project's information (names of roles). */
export function firstParties(have, roles) {
  if (have.length) return have;
  const out = [], seen = new Set();
  for (const r of roles || []) { const n = oneLine(r, LIMITS.name); if (n && !seen.has(n.toLowerCase())) { seen.add(n.toLowerCase()); out.push({ id: 'p' + (out.length + 1), name: n, role: '' }); } }
  return out;
}

// ------------------------------------------------------------------------------------------------ the matrix
/** by = what the columns are, group = what the rows are grouped by. The column '' holds what has none. */
export function matrix(data, parties, { by = 'stage', group = 'kind', today: now = today() } = {}) {
  const cols = (by === 'party' ? parties.map((p) => ({ id: p.id, name: p.name })) : data.stages.map((s) => ({ id: s.id, name: s.name })));
  const colIds = new Set(cols.map((c) => c.id));
  const key = (d) => (by === 'party' ? d.party : d.stage);
  const colOf = (d) => (colIds.has(key(d)) ? key(d) : '');
  const gdefs = group === 'party' ? [...parties.map((p) => ({ id: p.id, name: p.name })), { id: '', name: '' }]
    : group === 'stage' ? [...data.stages.map((s) => ({ id: s.id, name: s.name })), { id: '', name: '' }] : KINDS.map((k) => ({ id: k, name: k }));
  const gOf = (d) => (group === 'party' ? (parties.some((p) => p.id === d.party) ? d.party : '') : group === 'stage' ? (data.stages.some((s) => s.id === d.stage) ? d.stage : '') : d.kind);
  const tally = () => ({ n: 0, done: 0, late: 0 });
  const add = (t, d, late) => { t.n++; if (isDone(d)) t.done++; if (late) t.late++; };
  const colTotals = { '': tally() }; for (const c of cols) colTotals[c.id] = tally();
  const total = tally();
  const groups = gdefs.map((g) => ({ ...g, rows: [], total: tally(), perCol: Object.fromEntries([['', tally()], ...cols.map((c) => [c.id, tally()])]) }));
  const gById = new Map(groups.map((g) => [g.id, g]));
  for (const d of data.deliverables) {
    const g = gById.get(gOf(d)) || gById.get(''), col = colOf(d), late = isLate(d, now);
    g.rows.push({ d, col, late });
    add(g.total, d, late); add(g.perCol[col], d, late); add(colTotals[col], d, late); add(total, d, late);
  }
  const share = (t) => (t.n ? Math.round((t.done / t.n) * 100) : 0);
  return { cols, groups: groups.filter((g) => g.rows.length), colTotals, total, share };
}
/** The row moves to that stage or party ('' = none). */
export function moveTo(data, id, by, colId) {
  const out = copy(data), d = out.deliverables.find((x) => x.id === id);
  if (!d) return out;
  if (by === 'party') d.party = colId; else d.stage = colId;
  return out;
}

// ------------------------------------------------------------------------------------------------ CSV
const HEAD = ['Id', 'Title', 'Kind', 'Reference', 'Party', 'Stage', 'Due', 'Status', 'Issue', 'Note'];
/** One row per deliverable; party and stage by name; a header row. */
export function listCsv(data, parties) {
  const pn = new Map(parties.map((p) => [p.id, p.name])), sn = new Map(data.stages.map((s) => [s.id, s.name]));
  const rows = [HEAD, ...data.deliverables.map((d) => [d.id, d.title, d.kind, d.ref, pn.get(d.party) || '', sn.get(d.stage) || '', d.due, d.status, d.issue ? [d.issue.name, d.issue.date].filter(Boolean).join(' ') : '', d.note])];
  return rows.map((r) => r.map(q).join(',')).join('\r\n') + '\r\n';
}
const unq = (s) => String(s ?? '').replace(/^'(?=[=+\-@\t\r])/, '');
/**
 * Rows from CSV text, columns matched by their header name. A row matches a deliverable by its Id, else by its title and kind; one that matches nothing is added; a party or stage
 * that is not known is added. Nothing is applied here: the result is the new data and parties with a `preview` { added, changed, same, newParties, newStages } and the bad rows said.
 */
export function readCsv(text, data, parties) {
  const out = copy(data), outParties = copy(parties), errors = [], seen = new Set();
  const preview = { added: 0, changed: 0, same: 0, newParties: [], newStages: [] };
  const fin = () => ({ data: out, parties: outParties, preview, errors });
  if (String(text).length > LIMITS.csv) { errors.push(err('dlv.err.csvbig')); return { ...fin(), data: copy(data), parties: copy(parties) }; }
  const rows = parseCsv(text);
  const bad = () => ({ data: copy(data), parties: copy(parties), preview: { added: 0, changed: 0, same: 0, newParties: [], newStages: [] }, errors });
  if (rows.length < 2) { errors.push(err('dlv.err.csvhead')); return bad(); }
  const head = rows[0].map((h) => h.trim().toLowerCase()), col = (n) => head.indexOf(n.toLowerCase());
  const c = Object.fromEntries(HEAD.map((h) => [h, col(h)]));
  if (c.Title < 0) { errors.push(err('dlv.err.csvhead')); return bad(); }
  const cell = (r, k) => (c[k] >= 0 ? unq(r[c[k]] ?? '').trim() : null);
  const sameName = (a, b) => a.toLowerCase() === b.toLowerCase();
  rows.slice(1).forEach((r, ri) => {
    const line = ri + 2, title = oneLine(cell(r, 'Title'), LIMITS.name);
    if (!title) { errors.push(err('dlv.err.csvtitle', { row: line })); return; }
    const id = cell(r, 'Id'), kindIn = cell(r, 'Kind');
    let d = id ? out.deliverables.find((x) => x.id === id) : null;
    if (!d) d = out.deliverables.find((x) => x.title === title && (kindIn === null || kindIn === '' || x.kind === kindIn) && !seen.has(x.id));
    const fresh = !d;
    if (fresh) {
      if (out.deliverables.length >= LIMITS.rows) { errors.push(err('dlv.err.toomany', { n: LIMITS.rows })); return; }
      d = { id: nextId(out.deliverables), title, kind: 'document', ref: '', party: '', stage: '', due: '', status: 'not started', issue: null, note: '' };   // i18n-ignore: a stored status value or a selector, not a word shown
    }
    const before = JSON.stringify(d), next = { ...d, title };
    if (kindIn) { if (KINDS.includes(kindIn)) next.kind = kindIn; else errors.push(err('dlv.err.csvkind', { row: line, value: kindIn.slice(0, 20) })); }
    const refIn = cell(r, 'Reference'); if (refIn) { if (REF_RE.test(refIn)) next.ref = refIn; }
    const pin = cell(r, 'Party');
    if (pin !== null) {
      if (!pin) next.party = '';
      else {
        let p = outParties.find((x) => sameName(x.name, pin));
        if (!p) { p = { id: newId(outParties, 'p'), name: oneLine(pin, LIMITS.name), role: '' }; outParties.push(p); preview.newParties.push(p.name); }
        next.party = p.id;
      }
    }
    const sin = cell(r, 'Stage');
    if (sin !== null) {
      if (!sin) next.stage = '';
      else {
        let s = out.stages.find((x) => sameName(x.name, sin));
        if (!s) { if (out.stages.length >= LIMITS.stages) { errors.push(err('dlv.err.toomanystages', { n: LIMITS.stages })); } else { s = { id: newId(out.stages, 's'), name: oneLine(sin, LIMITS.name) }; out.stages.push(s); preview.newStages.push(s.name); } }
        if (s) next.stage = s.id;
      }
    }
    const due = cell(r, 'Due');
    if (due !== null) { if (!due || validDate(due)) next.due = due; else errors.push(err('dlv.err.date', { title, value: due.slice(0, 20) })); }
    const st = cell(r, 'Status');
    if (st !== null && st) { if (STATUSES.includes(st.toLowerCase())) next.status = st.toLowerCase(); else errors.push(err('dlv.err.status', { title, value: st.slice(0, 20) })); }
    const note = cell(r, 'Note'); if (note !== null) next.note = oneLine(note, LIMITS.note);
    seen.add(next.id);
    if (fresh) { out.deliverables.push(next); preview.added++; }
    else if (JSON.stringify(next) !== before) { Object.assign(d, next); preview.changed++; }
    else preview.same++;
  });
  return fin();
}

// ------------------------------------------------------------------------------------------------ as tables (for a sheet)
export const MARK = { 'not started': '○', 'in work': '◔', 'for review': '◑', issued: '●', accepted: '✓' };
const sayStatus = (t, s) => t('dlv.status.' + s.replace(/ /g, ''));
/** A schedule-shaped table of the list (what a sheet places): { title, head, rows, total }. ctx = { t, today, sheets, schedules }. */
export function listTable(data, parties, { t, today: now = today(), sheets = [], schedules = null } = {}) {
  const pn = new Map(parties.map((p) => [p.id, p.name])), sn = new Map(data.stages.map((s) => [s.id, s.name]));
  const rows = data.deliverables.map((d) => {
    const live = liveOf(d, { sheets, schedules });
    return [live.label + (live.removed ? ' (' + t('dlv.removed') + ')' : ''), t('dlv.kind.' + d.kind), pn.get(d.party) || '', sn.get(d.stage) || '', d.due, sayStatus(t, d.status) + (isLate(d, now) ? ' (' + t('dlv.late') + ')' : ''), d.issue ? d.issue.name : ''];
  });
  const done = data.deliverables.filter(isDone).length;
  return { title: t('dlv.sch.list'), head: [t('dlv.col.title'), t('dlv.col.kind'), t('dlv.col.party'), t('dlv.col.stage'), t('dlv.col.due'), t('dlv.col.status'), t('dlv.col.issue')], rows, total: [t('dlv.total', { n: data.deliverables.length, done })] };
}
/** The matrix as a table: a row for each deliverable, a column for each stage (or party), the status mark where it is due, and a line of totals. */
export function matrixTable(data, parties, { t, today: now = today(), by = 'stage', sheets = [], schedules = null } = {}) {
  const m = matrix(data, parties, { by, group: 'kind', today: now });
  const cols = [...m.cols, ...(m.colTotals[''].n ? [{ id: '', name: t('dlv.none') }] : [])];
  const rows = [];
  for (const g of m.groups) for (const r of g.rows) {
    const live = liveOf(r.d, { sheets, schedules });
    rows.push([live.label, ...cols.map((c) => (c.id === r.col ? MARK[r.d.status] + (r.late ? '!' : '') : ''))]);
  }
  const tot = [t('dlv.total.col'), ...cols.map((c) => { const x = m.colTotals[c.id]; return x.n + ' · ' + m.share(x) + '%'; })];
  return { title: t(by === 'party' ? 'dlv.sch.matrix.party' : 'dlv.sch.matrix.stage'), head: [t('dlv.col.title'), ...cols.map((c) => c.name)], rows, total: tot };
}
/** For the model's schedule list (mui-schedules.js): the list and the matrix by stage, when the project has deliverables. */
export function deliverableSchedules(w, { t, now = today() } = {}) {
  const data = readDeliverables(w);
  if (!data.deliverables.length) return {};
  const parties = readResponsibilities(w).parties, sheets = readSheets(w);
  return { deliverables: listTable(data, parties, { t, today: now, sheets }), deliverablesmatrix: matrixTable(data, parties, { t, today: now, by: 'stage', sheets }) };
}
/** The schedules a row can be tied to: each model schedule with rows, but not the deliverables' own. */
export const tieableSchedules = (all, t) => Object.entries(all || {}).filter(([k, s]) => s && s.rows?.length && !k.startsWith('deliverables') && !k.startsWith('setup:')).map(([key, s]) => ({ key, title: s.title || t('model.sch.' + key) }));
