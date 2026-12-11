/* SPDX-License-Identifier: Apache-2.0 */
/**
 * fee-time-ui.js (0.13 MW.115): the "Time against the fee" panel. mountFeeTime(ctx) is called once by init().
 * ctx: { root, status, project() → { id, name, fromFile } | null }. The record stays in this browser (localStorage, key
 * bimcraft.feeTime.<project>): never in the model, the saved project file, the IFC or the cloud copy; nothing is sent anywhere.
 * Counting: a tick every 15 s (and on visibilitychange, focus, blur) adds the time to the current stage only while a project is open,
 * the page is visible and focused and there was input in the last idle limit (fee-time.js Clock). Input is three passive listeners
 * (pointerdown, keydown, wheel) that set one timestamp.
 * Writes: at most every 15 s while counting, and at once on pagehide, visibilitychange and when a figure is changed. Before each write
 * the stored record is read and the larger seconds of each day and stage are taken (two tabs lose nothing).
 * Test hook: window.bimcraftFeeTime = { tick(now?), state(), open(), save(), reload() }.
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { Clock, newRecord, cleanRecord, totals, byDay, addEdit, toCsv, fromCsv, mergeRecords, storageKey, dayOf } from './fee-time.js';

const TICK_MS = 15000, WRITE_MS = 15000;

export function mountFeeTime(ctx) {
  const { root, status } = ctx;
  const S = { rec: null, id: null, name: '', clock: new Clock(), lastInput: Date.now(), running: false, why: 'no-project', lastWrite: 0, dirty: false, storage: 'ok', open: false, listOpen: false, ask: '', error: '', note: '', fromFile: false };
  let panel = null, timer = 0;
  const T = (k, v) => t('fee.' + k, v);
  const stageName = (s) => (/^fee\.stage\.\d$/.test(s.name) ? t(s.name) : s.name || s.id);

  // ---- storage
  const readStored = (id) => { try { const raw = localStorage.getItem(storageKey(id)); S.storage = 'ok'; return raw ? JSON.parse(raw) : null; } catch (e) { S.storage = 'blocked'; return null; } };
  function save(force = false) {
    if (!S.rec || S.id === null) return;
    const now = Date.now();
    if (!force && now - S.lastWrite < WRITE_MS) return;
    S.lastWrite = now;
    try {
      mergeRecords(readStored(S.id), S.rec);   // two tabs: neither loses the other's time
      localStorage.setItem(storageKey(S.id), JSON.stringify(S.rec));
      S.storage = 'ok'; S.dirty = false;
    } catch (e) { S.storage = 'blocked'; }   // full or blocked: keep counting in memory
  }
  function load(project) {
    if (S.rec) save(true);
    S.id = project ? project.id : null; S.name = project ? project.name : ''; S.fromFile = !!(project && project.fromFile);
    S.rec = project ? (() => { const raw = readStored(project.id); return raw ? cleanRecord({ ...raw, project: raw.project || project.name }) : newRecord(project.name); })() : null;
    S.clock.reset(); S.dirty = false; S.ask = ''; S.error = '';
    if (!project) { S.running = false; S.why = 'no-project'; }
  }

  // ---- counting
  const input = () => { S.lastInput = Date.now(); };
  function tick(now = Date.now()) {
    const p = ctx.project();
    if ((p ? p.id : null) !== S.id) { load(p); build(); }   // another project: its own record, the inputs follow
    if (!S.rec) { S.running = false; S.why = 'no-project'; S.clock.reset(); update(); return; }
    const r = S.clock.tick(S.rec, now, { visible: !document.hidden, focused: document.hasFocus(), lastInput: S.lastInput, open: true });
    S.running = r.running; S.why = r.why;
    if (r.running) S.dirty = true;
    save();
    update();
  }

  // ---- the panel
  const num = (v) => { const s = String(v ?? '').trim().replace(',', '.'); if (s === '') return null; const n = Number(s); return Number.isFinite(n) && n >= 0 ? n : undefined; };
  const fmt = (n, d = 2) => (n === null || n === undefined ? '–' : String(Math.round(n * 10 ** d) / 10 ** d).replace('-', '−'));
  const money = (n) => (n === null ? '–' : fmt(n) + (S.rec.currency ? ' ' + S.rec.currency : ''));
  const stateText = () => {
    const cur = S.rec ? S.rec.stages.find((s) => s.id === S.rec.current) : null;
    if (S.why === 'running') return T('state.running', { stage: cur ? stageName(cur) : '' });
    if (S.why === 'idle') return T('state.idle', { n: S.rec.idleMin });
    return T('state.' + S.why);
  };
  const changed = () => { S.dirty = true; save(true); update(); };

  function field(label, value, onSet, extra = {}) {
    const i = el('input', { type: 'text', inputMode: 'decimal', value: value === null || value === undefined ? '' : String(value), 'aria-label': label, className: 'bc-fee-in field-cc', ...extra });
    i.addEventListener('change', () => {
      const n = num(i.value);
      if (n === undefined) { i.setAttribute('aria-invalid', 'true'); return; }
      i.removeAttribute('aria-invalid'); onSet(n); changed();
    });
    return i;
  }

  const radio = (s, i) => { i.addEventListener('change', () => { S.rec.current = s.id; S.clock.reset(); changed(); }); return i; };
  const replaceRec = (next) => { Object.keys(S.rec).forEach((k) => delete S.rec[k]); Object.assign(S.rec, next); S.clock.reset(); S.lastWrite = 0; save(true); };

  function build() {
    if (!panel || !S.open) return;
    const rec = S.rec;
    if (!rec) { panel.replaceChildren(head(), el('p', { className: 'bc-muted', 'data-fee-state': '' }, T('state.no-project'))); return; }
    const rows = rec.stages.map((s) => el('tr', { 'data-fee-row': s.id },
      el('td', {}, radio(s, el('input', { type: 'radio', name: 'fee-current', value: s.id, checked: rec.current === s.id, 'aria-label': T('current', { stage: stageName(s) }), 'data-fee-current': s.id }))),
      el('td', {}, (() => { const i = el('input', { type: 'text', value: stageName(s), 'aria-label': T('col.name'), className: 'bc-fee-in field-cc bc-fee-name', 'data-fee-name': s.id }); i.addEventListener('change', () => { s.name = i.value.trim().slice(0, 60) || s.id; changed(); }); return i; })()),
      el('td', {}, field(T('col.fee'), s.fee, (n) => { s.fee = n; }, { 'data-fee-fee': s.id })),
      el('td', {}, field(T('col.budget'), s.hours, (n) => { s.hours = n; }, { 'data-fee-budget': s.id })),
      el('td', {}, field(T('col.rate'), s.rate, (n) => { s.rate = n; }, { 'data-fee-rate': s.id })),
      el('td', { className: 'n', 'data-fee-hours': s.id }), el('td', { className: 'n', 'data-fee-pct': s.id }),
      el('td', {}, el('span', { className: 'bc-fee-bar', 'data-fee-bar': s.id }, el('span', { className: 'bc-fee-fill' }))),
      el('td', { className: 'n', 'data-fee-cost': s.id }), el('td', { className: 'n', 'data-fee-left': s.id })));
    const table = el('table', { className: 'bc-fee-table', 'data-fee-table': '' },
      el('thead', {}, el('tr', {}, el('th', {}, ''), ...['name', 'fee', 'budget', 'rate', 'hours', 'pct', 'bar', 'cost', 'left'].map((c) => el('th', {}, T('col.' + c))))),
      el('tbody', {}, rows),
      el('tfoot', {}, el('tr', { 'data-fee-total': '' }, el('td', {}), el('td', {}, T('total')), el('td', { className: 'n', 'data-fee-t-fee': '' }), el('td', { className: 'n', 'data-fee-t-budget': '' }), el('td', {}),
        el('td', { className: 'n', 'data-fee-t-hours': '' }), el('td', { className: 'n', 'data-fee-t-pct': '' }), el('td', {}), el('td', { className: 'n', 'data-fee-t-cost': '' }), el('td', { className: 'n', 'data-fee-t-left': '' }))));
    const cur = el('input', { type: 'text', value: rec.currency, maxLength: 12, 'aria-label': T('currency'), className: 'bc-fee-in field-cc', 'data-fee-currency': '' });
    cur.addEventListener('change', () => { rec.currency = cur.value.trim().slice(0, 12); changed(); });
    const idle = el('input', { type: 'number', min: '1', max: '120', step: '1', value: String(rec.idleMin), 'aria-label': T('idle'), className: 'bc-fee-in field-cc bc-fee-short', 'data-fee-idle': '' });
    idle.addEventListener('change', () => { const n = Math.round(Number(idle.value)); rec.idleMin = Number.isFinite(n) ? Math.min(120, Math.max(1, n)) : 5; idle.value = String(rec.idleMin); changed(); });
    const editDay = el('input', { type: 'date', className: 'field-cc', value: dayOf(Date.now()), 'aria-label': T('edit.day'), 'data-fee-edit-day': '' });
    const editStage = el('select', { className: 'select-cc', 'aria-label': T('edit.stage'), 'data-fee-edit-stage': '' }, rec.stages.map((s) => el('option', { value: s.id, selected: s.id === rec.current }, stageName(s))));
    const editHours = el('input', { type: 'text', inputMode: 'decimal', placeholder: T('edit.hours'), 'aria-label': T('edit.hours'), className: 'bc-fee-in field-cc bc-fee-short', 'data-fee-edit-hours': '' });
    const editNote = el('input', { type: 'text', placeholder: T('edit.note'), 'aria-label': T('edit.note'), maxLength: 200, className: 'bc-fee-in field-cc', 'data-fee-edit-note': '' });
    const book = () => {
      const r = addEdit(rec, { day: editDay.value, stage: editStage.value, hours: editHours.value, note: editNote.value, at: Date.now() });
      S.error = r.ok ? '' : T('err.' + r.error, { n: fmt(r.have ?? 0) });
      if (r.ok) { editHours.value = ''; editNote.value = ''; S.dirty = true; save(true); }
      update(); build();
    };
    const file = el('input', { type: 'file', accept: '.csv,text/csv', hidden: true, 'data-fee-csv-input': '' });
    file.addEventListener('change', async () => {
      const f = file.files && file.files[0]; file.value = '';
      if (!f) return;
      const r = fromCsv(await f.text());
      if (!r) { S.error = T('err.csv'); build(); return; }
      S.ask = 'open'; S.pending = r; S.error = ''; build();
    });
    const days = byDay(rec);
    const list = el('details', { 'data-fee-days': '', open: S.listOpen }, el('summary', {}, T('days', { n: days.length })),
      el('ul', { className: 'bc-fee-days' }, days.slice(0, 60).map((d) => el('li', { 'data-fee-day': d.day }, d.day + ' · ' + fmt(d.seconds / 3600) + ' h — ' + d.rows.map((r) => stageName(rec.stages.find((s) => s.id === r.stage) || { id: r.stage, name: '' }) + ' ' + fmt(r.seconds / 3600)).join(', ')))));
    list.addEventListener('toggle', () => { S.listOpen = list.open; });
    const ask = S.ask ? el('div', { className: 'bc-find-row', 'data-fee-ask': '', role: 'alert' },
      el('span', {}, T(S.ask === 'clear' ? 'ask.clear' : 'ask.open')),
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-fee-yes': '', onClick: () => {
        if (S.ask === 'clear') { try { localStorage.removeItem(storageKey(S.id)); } catch (e) { /* blocked */ } replaceRec(newRecord(S.name)); }
        else if (S.pending) { replaceRec({ ...S.pending, project: S.name }); S.pending = null; }
        S.ask = ''; build(); update();
      } }, T('yes')),
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-fee-no': '', onClick: () => { S.ask = ''; S.pending = null; build(); } }, T('cancel'))) : null;
    panel.replaceChildren(head(),
      el('p', { className: 'bc-muted', 'data-fee-kept': '' }, T('kept')),
      S.fromFile ? el('p', { className: 'bc-muted', 'data-fee-name-note': '' }, T('kept.file', { name: S.name })) : null,
      el('p', { className: 'bc-fee-state', 'data-fee-state': '', role: 'status' }),
      el('p', { className: 'bc-muted', 'data-fee-storage': '', hidden: true }, T('storage.blocked')),
      el('div', { className: 'bc-fee-scroll' }, table),
      el('div', { className: 'bc-find-row' }, el('label', {}, T('currency') + ' ', cur), el('label', {}, T('idle') + ' ', idle), el('span', { className: 'bc-muted' }, T('idle.unit'))),
      el('fieldset', { className: 'bc-fee-edit', 'data-fee-edit': '' }, el('legend', {}, T('edit')), el('div', { className: 'bc-find-row' }, editDay, editStage, editHours, editNote,
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-fee-edit-add': '', onClick: book }, T('edit.add'))),
        el('p', { className: 'bc-muted', 'data-fee-error': '', role: 'alert', hidden: !S.error }, S.error)),
      list,
      el('div', { className: 'bc-find-row' },
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-fee-save-csv': '', onClick: saveCsv }, T('csv.save')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-fee-open-csv': '', onClick: () => file.click() }, T('csv.open')),
        el('button', { type: 'button', className: 'btn-line btn-danger btn-sm-cc', 'data-fee-clear': '', onClick: () => { S.ask = 'clear'; build(); } }, T('clear')), file),
      ask);
    update();
  }
  function head() {
    return el('div', { className: 'bc-fee-head' }, el('strong', {}, T('title')), el('button', { type: 'button', className: 'bc-linkbtn', 'data-fee-close': '', onClick: close }, T('close')));
  }
  function saveCsv() {
    if (!S.rec) return;
    const blob = new Blob(['﻿' + toCsv(S.rec)], { type: 'text/csv;charset=utf-8' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = (S.name || 'project').replace(/\.[^.]*$/, '').replace(/[^\w.-]+/g, '_') + '-time.csv';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    status(T('csv.saved', { name: a.download }));
  }

  /** Refresh the figures without rebuilding the inputs (a field being typed in keeps its text). */
  function update() {
    if (!panel || !S.open || !S.rec) return;
    const q = (sel) => panel.querySelector(sel), set = (sel, text) => { const e = q(sel); if (e && e.textContent !== text) e.textContent = text; };
    const st = q('[data-fee-state]'); if (st) { st.textContent = stateText(); st.dataset.why = S.why; st.classList.toggle('is-stopped', !S.running); }
    const sb = q('[data-fee-storage]'); if (sb) sb.hidden = S.storage === 'ok';
    const tt = totals(S.rec);
    for (const s of tt.stages) {
      set(`[data-fee-hours="${s.id}"]`, fmt(s.hours)); set(`[data-fee-pct="${s.id}"]`, s.pct === null ? '–' : fmt(s.pct, 0) + ' %');
      set(`[data-fee-cost="${s.id}"]`, money(s.cost)); set(`[data-fee-left="${s.id}"]`, money(s.left));
      const bar = q(`[data-fee-bar="${s.id}"]`);
      if (bar) { bar.classList.toggle('is-over', s.over); bar.firstChild.style.width = s.pct === null ? '0%' : Math.min(100, s.pct) + '%'; bar.dataset.over = s.over ? '1' : '0'; bar.dataset.pct = s.pct === null ? '' : String(Math.round(s.pct * 10) / 10); }
      const row = q(`[data-fee-row="${s.id}"]`); if (row) row.classList.toggle('is-current', s.id === S.rec.current);
    }
    const u = tt.sum;
    set('[data-fee-t-fee]', money(S.rec.stages.some((s) => s.fee !== null) ? u.fee : null)); set('[data-fee-t-budget]', u.budget ? fmt(u.budget) : '–'); set('[data-fee-t-hours]', fmt(u.hours));
    set('[data-fee-t-pct]', u.pct === null ? '–' : fmt(u.pct, 0) + ' %'); set('[data-fee-t-cost]', money(S.rec.stages.some((s) => s.rate !== null) ? u.cost : null)); set('[data-fee-t-left]', money(u.left));
  }

  function open() {
    S.open = true;
    if (!panel) {
      panel = el('aside', { className: 'bc-fee-panel', 'data-fee': '', role: 'dialog', 'aria-label': T('title') });
      root.appendChild(panel);
    }
    panel.hidden = false;
    tick(); build();
  }
  function close() { S.open = false; if (panel) panel.hidden = true; }

  // ---- wiring
  const opener = el('button', { type: 'button', hidden: true, tabIndex: -1, 'data-fee-open': '', 'aria-hidden': 'true', onClick: () => (S.open ? close() : open()) });
  root.appendChild(opener);
  for (const ev of ['pointerdown', 'keydown', 'wheel']) document.addEventListener(ev, input, { passive: true, capture: true });
  const now = () => { tick(); };
  document.addEventListener('visibilitychange', () => { now(); if (document.hidden) save(true); });
  window.addEventListener('focus', now); window.addEventListener('blur', now);
  window.addEventListener('pagehide', () => { save(true); });
  timer = setInterval(() => tick(), TICK_MS);
  setTimeout(() => tick(), 1500);
  const api = { tick, state: () => ({ rec: S.rec, id: S.id, running: S.running, why: S.why, storage: S.storage, open: S.open }), open, close, save: () => save(true), reload: () => { S.id = null; S.rec = null; tick(); build(); }, stop: () => clearInterval(timer) };
  if (typeof window !== 'undefined') window.bimcraftFeeTime = api;
  return api;
}
