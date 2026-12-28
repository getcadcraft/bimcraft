/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sun-suns-ui.js (MW.1411): the Suns window of the Sun shadows control: the project's named suns, each a date and a time of day. Add one (from the
 * date and time the bar shows), rename it, change its date or time, remove it. Every change is one undo step; a removed sun that views used puts
 * them back on the project sun and the window says how many. The list is sun-shadows-state.js; this file only shows and changes it.
 *   openSuns(A, { at, keep, countPlaced }) → the dialog. at() → { date, minutes } for a new sun; keep(keys, opt) writes the file
 */
import { sunList, addSun, changeSun, removeSun, sunUsers, MAX_SUNS, MAX_SUN_NAME } from './sun-shadows-state.js';

const hhmm = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const minutesOf = (v) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(v)); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };

export function openSuns(A, { at, keep, countPlaced }) {
  const t = (k, v) => A.t('sun.suns.' + k, v);
  const el = (tag, attrs = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === 'className') n.className = v; else n.setAttribute(k, v === true ? '' : v); } n.append(...kids.filter((x) => x != null)); return n; };
  const note = el('p', { className: 'bc-muted', role: 'status', 'data-suns-note': '' });
  const rows = el('div', { 'data-suns-rows': '' });
  const name = el('input', { type: 'text', className: 'input-cc', maxlength: String(MAX_SUN_NAME), 'data-suns-new': '', 'aria-label': t('name'), placeholder: t('name') });
  const add = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-suns-add': '' }, t('add'));
  const close = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-suns-close': '' }, t('close'));
  const dlg = el('dialog', { className: 'bc-new bc-suns', 'aria-label': t('title'), 'data-suns': '', style: 'max-width:min(40rem,95vw)' },
    el('h2', { className: 'bc-h' }, t('title')), el('p', { className: 'bc-muted' }, t('intro')), rows,
    el('p', { className: 'bc-lib-actions' }, name, add), note, el('p', { className: 'bc-lib-actions' }, close));
  const fail = (error) => { note.textContent = t('err.' + error, { n: error === 'full' ? MAX_SUNS : MAX_SUN_NAME }); };
  function paint() {
    const list = sunList();
    rows.replaceChildren(...(list.length ? list.map(row) : [el('p', { className: 'bc-muted' }, t('none'))]));
  }
  function row(s) {
    const nm = el('input', { type: 'text', className: 'input-cc', value: s.name, maxlength: String(MAX_SUN_NAME), 'data-suns-name': s.id, 'aria-label': t('name') });
    const date = el('input', { type: 'date', className: 'input-cc', value: s.date, 'data-suns-date': s.id, 'aria-label': t('date') });
    const time = el('input', { type: 'time', className: 'input-cc', value: hhmm(s.minutes), 'data-suns-time': s.id, 'aria-label': t('time') });
    const rm = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-suns-remove': s.id, 'aria-label': t('remove', { name: s.name }) }, el('i', { className: 'bi bi-x-lg', 'aria-hidden': 'true' }));
    const change = (patch) => {
      const r = changeSun(s.id, patch);
      if (r.error) { fail(r.error); paint(); return; }
      note.textContent = ''; keep(sunUsers(s.id)); paint();
    };
    nm.addEventListener('change', () => change({ name: nm.value }));
    date.addEventListener('change', () => change({ date: date.value }));
    time.addEventListener('change', () => { const m = minutesOf(time.value); if (Number.isFinite(m)) change({ minutes: m }); else paint(); });
    rm.addEventListener('click', () => {
      const placed = countPlaced(s.id), reset = removeSun(s.id), n = reset.length + placed;
      keep(reset, { removed: s.id });
      note.textContent = n ? t('removed', { name: s.name, n }) : t('removed.unused', { name: s.name });
      A.host.status(note.textContent);
      paint();
    });
    return el('div', { className: 'bc-lib-actions', 'data-suns-row': s.id }, nm, date, time, rm);
  }
  add.addEventListener('click', () => {
    const r = addSun(name.value, at());
    if (r.error) { fail(r.error); name.focus(); return; }
    name.value = ''; note.textContent = t('added', { name: r.sun.name }); keep([]); paint();
  });
  name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add.click(); } });
  close.addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => dlg.remove());
  paint();
  A.root.append(dlg);
  dlg.showModal();
  return dlg;
}
