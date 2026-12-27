/* SPDX-License-Identifier: Apache-2.0 */
/**
 * envelope-schedule-ui.js — the Envelope schedule inside the Schedules panel (0.14 MW.326): the filters (level, kind, facing, room), the line that
 * counts rows with no U-value, a U-value cell that can be typed (written into the element, one undo step; the loads follow) or cleared, and the totals
 * per facing (with the window share) and per room. The rows come from envelope-schedule.js, which reads the loads' own rows.
 *
 *   ENV = { filter: { level, kind, facing, room }, showUa }     what the panel shows (this visit)
 *   envelopeFor(host, { fmtArea, levelName?, units }) → the schedule for scheduleData(): rows when the loads were worked out, else an empty one with `noloads`
 *   decorateEnvelope(sc, root, { host, fmtArea, rerender }) → adds to what the panel drew in `root`: filters, the missing line, typed U cells, totals,
 *       and the button that opens Junction heat loss (psi-junction-ui.js, FX.854)
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { envelopeInput, setEnvelopeU, setEnvelopeUs, loadsGoButton } from './energy-bim-ui.js';
import { envelopeSchedule } from './envelope-schedule.js';
import { openJunction } from './psi-junction-ui.js';   // FX.854

export const ENV = { filter: { level: '', kind: '', facing: '', room: '' }, showUa: false };

export function envelopeFor(host, { fmtArea }) {
  const src = envelopeInput(host);
  if (!src) return { key: 'envelope', title: t('env.title'), head: [], rows: [], total: null, ids: [], nums: [], noloads: true, note: t('env.none') };
  return envelopeSchedule(src.rooms, { t, fmtArea, levelName: src.levelName, northDeg: src.northDeg, filter: ENV.filter, showUa: ENV.showUa });
}

const junctionButton = (host) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-psi-open': '', onclick: () => openJunction(host) }, t('env.psi.btn'));   // FX.854: needs no loads

export function decorateEnvelope(sc, root, { host, fmtArea, rerender }) {
  if (sc.noloads) { root.replaceChildren(el('p', { className: 'bc-muted', 'data-env-none': '' }, sc.note), loadsGoButton(), junctionButton(host)); return; }
  const pick = (name, label, values) => el('label', { className: 'bc-lv-units' }, el('span', { className: 'visually-hidden' }, label),
    el('select', { className: 'bc-mb-select field-cc', 'data-env-filter': name, 'aria-label': label, onchange: (ev) => { ENV.filter[name] = ev.target.value; rerender(); } },
      el('option', { value: '' }, label), ...values.map(([v, text]) => el('option', { value: v, selected: String(ENV.filter[name]) === String(v) }, text))));
  const o = sc.options;
  const bar = el('div', { className: 'bc-mb-row', 'data-env-bar': '' },
    pick('level', t('env.f.level'), o.levels.map((x) => [x, x])), pick('kind', t('env.f.kind'), o.kinds.map((x) => [x, t('env.kind.' + x)])),
    pick('facing', t('env.f.facing'), o.facings.map((x) => [x, x])), pick('room', t('env.f.room'), o.rooms.map((r) => [String(r.id), r.name])),
    el('label', { className: 'bc-check' }, el('input', { type: 'checkbox', 'data-env-ua': '', checked: ENV.showUa, onchange: (ev) => { ENV.showUa = ev.target.checked; rerender(); } }), ' ' + t('env.show-ua')), junctionButton(host));
  // the table is whatever the panel drew (the plain one or the laid-out one of the schedule layouts): its U-value column becomes a box
  const tbl = root.querySelector('table');
  if (tbl) {
    const heads = [...tbl.querySelectorAll('thead th')].map((x) => x.textContent), uCol = heads.indexOf(t('env.col.u')), srcCol = heads.indexOf(t('env.col.source'));
    for (const tr of tbl.querySelectorAll('tbody tr[data-msched-row]')) {
      const d = sc.data[Number(tr.dataset.mschedRow)];
      if (!d) continue;
      tr.dataset.envId = String(d.id); if (d.missing) tr.setAttribute('data-env-missing', '');
      if (srcCol >= 0 && d.missing) tr.cells[srcCol]?.classList.add('fa-warn');
      if (uCol >= 0 && tr.cells[uCol]) {
        const u = el('input', { type: 'number', step: '0.01', min: '0.01', className: 'bc-input fa-input', value: d.missing ? '' : String(Math.round(d.u * 1000) / 1000), placeholder: String(Math.round(d.u * 1000) / 1000), 'data-env-u': String(d.id), 'aria-label': t('energy.u.edit', { name: d.name || '' }),
          onclick: (ev) => ev.stopPropagation(),
          onchange: (ev) => { setEnvelopeU(host, d.id, ev.target.value); rerender(); },
          onpaste: (ev) => {   // 0.15 MW.617: a column of values from a spreadsheet goes down from this row: one undo step
            const text = ev.clipboardData?.getData('text/plain') || '';
            if (!/\n/.test(text.trim())) return;
            ev.preventDefault();
            const lines = text.replace(/\r/g, '').replace(/\n$/, '').split('\n').map((l) => l.split('\t')[0].trim().replace(',', '.'));
            const at = Number(tr.dataset.mschedRow), list = lines.map((txt, k) => ({ id: sc.data[at + k]?.id, text: txt })).filter((x) => x.id !== undefined);
            if (list.length) { setEnvelopeUs(host, list); rerender(); }
          } });
        tr.cells[uCol].replaceChildren(u);
      }
    }
  }
  const A = (m2) => fmtArea(m2 * 1e6);
  const totals = (title, rows, first) => el('div', { className: 'fa-wrap' }, el('table', { className: 'bc-qto-table fa-table', 'data-env-totals': title },
    el('thead', {}, el('tr', {}, el('th', {}, first), el('th', {}, t('env.col.net')), el('th', {}, t('env.col.ua')), el('th', {}, t('env.col.u')), el('th', {}, t('env.share')))),
    el('tbody', {}, ...rows.map((r) => el('tr', { 'data-env-total-row': r.key }, el('td', {}, r.label), el('td', {}, A(r.area)), el('td', {}, r.ua.toFixed(2)), el('td', {}, r.u.toFixed(3)), el('td', {}, (r.share * 100).toFixed(1) + ' %'))))));
  if (tbl) tbl.setAttribute('data-env-table', '');
  root.prepend(bar, ...(sc.line ? [el('p', { className: 'fa-warn', 'data-env-missing-line': '' }, sc.line)] : []));
  root.append(...(sc.byFacing.length ? [el('h4', { className: 'bc-h fa-h3' }, t('env.h.facing')), totals('facing', sc.byFacing, t('env.col.facing'))] : []),
    ...(sc.byRoom.length ? [el('h4', { className: 'bc-h fa-h3' }, t('env.h.room')), totals('room', sc.byRoom, t('env.col.room'))] : []));
}
