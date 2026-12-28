/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ventilation-uses-ui.js : the two boxes of the Ventilation tab's list of space uses (MW.1418): Give to rooms (tick rooms, one use, one undo step)
 * and the question before a read list changes the table. The rooms are ventilation-model.js readRooms; a room with no space of its own is listed
 * but cannot be ticked, because the use is kept on the space.
 *
 *   askRooms({ use, rooms: [{ name, levelName, level, use, ok }] }) → Promise<rooms ticked | null>
 *   askRead({ changed, added }) → Promise<boolean>
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';

function box(attrs, title, answerOf, ...body) {
  return new Promise((resolve) => {
    let yes = false;
    const okBtn = el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', 'data-vent-ok': '' }, t('vent.dlg.ok'));
    const dlg = el('dialog', { className: 'bc-dialog', 'aria-labelledby': 'bc-vent-h', ...attrs },
      el('form', { onsubmit: (ev) => { ev.preventDefault(); if (okBtn.disabled) return; yes = true; dlg.close(); } },
        el('h2', { id: 'bc-vent-h' }, title), ...body,
        el('p', { className: 'bc-lib-actions' }, okBtn, ' ', el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-vent-cancel': '', onclick: () => dlg.close() }, t('vent.dlg.cancel')))));
    dlg.addEventListener('keydown', (ev) => ev.stopPropagation());
    dlg.addEventListener('close', () => { dlg.remove(); resolve(answerOf(yes)); });
    document.body.append(dlg);
    answerOf.ready?.(okBtn);
    dlg.showModal();
  });
}

export function askRooms({ use, rooms }) {
  const ticked = new Set();
  let ok = null;
  const count = el('p', { className: 'bc-muted', 'data-vent-ticked': '', 'aria-live': 'polite' });
  const sync = () => { count.textContent = t('vent.give.ticked', { n: ticked.size }); if (ok) ok.disabled = !ticked.size; };
  const rows = rooms.map((r) => {
    const tick = el('input', { type: 'checkbox', disabled: !r.ok, 'data-vent-tick': r.name, 'aria-label': r.name + ' ' + r.levelName });
    tick.addEventListener('change', () => { if (tick.checked) ticked.add(r); else ticked.delete(r); sync(); });
    const tr = el('tr', { 'data-vent-give-room': r.name }, el('td', {}, tick), el('td', {}, r.name, r.ok ? null : el('div', { className: 'bc-muted' }, t('vent.give.nospace'))), el('td', {}, r.levelName), el('td', {}, r.use || t('vent.give.nouse')));
    return { r, tr };
  });
  const levels = [...new Map(rooms.map((r) => [String(r.level), r.levelName])).entries()];
  const level = el('select', { className: 'bc-input', 'data-vent-give-level': '' }, el('option', { value: '' }, t('vent.give.alllevels')), ...levels.map(([v, name]) => el('option', { value: v }, name)));
  const text = el('input', { type: 'search', className: 'bc-input', 'data-vent-give-text': '' });
  const filter = () => { const q = text.value.trim().toLowerCase(); for (const { r, tr } of rows) tr.hidden = (level.value !== '' && String(r.level) !== level.value) || (!!q && !r.name.toLowerCase().includes(q)); };
  level.addEventListener('change', filter);
  text.addEventListener('input', filter);
  text.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') ev.preventDefault(); });   // Enter in the filter is not OK
  const answer = (yes) => (yes ? [...ticked] : null);
  answer.ready = (b) => { ok = b; sync(); };
  return box({ 'data-vent-give-dialog': '' }, t('vent.give.title', { use }), answer,
    el('p', {}, t('vent.give.side')),
    el('p', {}, el('label', { className: 'fa-field' }, el('span', {}, t('vent.give.level')), level), ' ', el('label', { className: 'fa-field' }, el('span', {}, t('vent.give.text')), text)),
    el('div', { style: 'max-height:40vh;overflow:auto' }, el('table', { style: 'width:100%;border-collapse:collapse' }, el('thead', {}, el('tr', {}, ...t('vent.give.head').split('|').map((h) => el('th', { style: 'text-align:start' }, h)))), el('tbody', {}, ...rows.map((x) => x.tr)))),
    count);
}

export function askRead({ changed, added }) {
  return box({ 'data-vent-read-dialog': '' }, t('vent.list.read'), (yes) => yes, el('p', { 'data-vent-read-counts': '' }, t('vent.list.confirm', { changed, added })));
}
