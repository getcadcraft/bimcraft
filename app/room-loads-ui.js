/* SPDX-License-Identifier: Apache-2.0 */
/**
 * room-loads-ui.js — the Room loads schedule inside the Schedules panel (0.15 MW.617): the six inputs of each room are boxes in the table (typed, or pasted from a
 * spreadsheet: a block of cells goes down and across from the cell pasted on), a room with no value of its own shows the project's greyed (a blank box goes back to
 * it), and the heat loss and cooling peak next to them are read only. Every typing or paste is one undo step. The rows come from room-loads-schedule.js.
 *
 *   roomLoadsFor(host, { fmtArea }) → the schedule for scheduleData(): rows when the loads were worked out, else an empty one with `noloads`
 *   decorateRoomLoads(sc, root, { host, rerender }) → turns the input cells of what the panel drew in `root` into boxes
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { roomLoadsInput, setRoomInputs, loadsGoButton } from './energy-bim-ui.js';
import { roomLoadsSchedule } from './room-loads-schedule.js';
import { linkRoomInputs } from './room-loads-link.js';

export function roomLoadsFor(host, { fmtArea, fahrenheit = false }) {
  const src = roomLoadsInput(host);
  if (!src) return { key: 'roomloads', title: t('rl.title'), head: [], rows: [], total: null, ids: [], nums: [], noloads: true, note: t('rl.none') };
  let linked = [];
  try { linked = linkRoomInputs(host); } catch (e) { console.error(e); }   // rooms of the loaded linked models, read only
  return roomLoadsSchedule(src.rooms, { t, fmtArea, levelName: src.levelName, fahrenheit, linked, project: src.project });
}

/** What a box holds, as the file keeps it (Celsius): '' stays '' (back to the project's); a number out of the limits goes on as it is, so the refusal says so. */
function boxToFile(c, text) { const x = Number(text); return text === '' || !Number.isFinite(x) ? text : c.fromBox(x); }

export function decorateRoomLoads(sc, root, { host, rerender }) {
  if (sc.noloads) { root.replaceChildren(el('p', { className: 'bc-muted', 'data-rl-none': '' }, sc.note), loadsGoButton()); return; }
  const tbl = root.querySelector('table');
  if (!tbl) return;
  tbl.setAttribute('data-rl-table', '');
  const boxes = [];   // [row][input index] → the box
  for (const tr of tbl.querySelectorAll('tbody tr[data-msched-row]')) {
    const i = Number(tr.dataset.mschedRow), d = sc.data[i];
    if (!d) continue;
    if (d.link) { tr.dataset.rlLink = d.link; tr.title = t('rl.link.row', { link: d.link }); sc.inputCols.forEach((c) => { const cell = tr.cells[c.col]; if (cell && !d.own.includes(c.key)) cell.style.opacity = '.55'; }); continue; }   // i18n-ignore: CSS (the project's value, grayed)
    tr.dataset.rlRoom = String(d.id);
    boxes[i] = [];
    sc.inputCols.forEach((c, k) => {
      const cell = tr.cells[c.col];
      if (!cell) return;
      const own = d.own.includes(c.key), v = Math.round(c.toBox(d.inputs[c.key]) * 100) / 100;
      const box = el('input', { type: 'number', step: String(c.step), min: String(c.lim[0]), max: String(c.lim[1]), className: 'bc-input fa-input' + (own ? '' : ' is-project'), value: own ? String(v) : '', placeholder: String(v),
        'data-rl-in': c.key, 'data-rl-room': d.guid, 'aria-label': t('rl.col.' + c.key) + ' ' + d.name, title: own ? t('rl.own') : t('rl.project'),
        style: own ? '' : 'opacity:.55',   // i18n-ignore: CSS (the project's value, greyed)
        onclick: (ev) => ev.stopPropagation(),
        onchange: (ev) => { setRoomInputs(host, [{ guid: d.guid, key: c.key, value: boxToFile(c, ev.target.value.trim()) }]); rerender(); },
        onpaste: (ev) => {
          const text = ev.clipboardData?.getData('text/plain') || '';
          if (!/[\t\n]/.test(text.trim())) return;   // one value: the box takes it as typed
          ev.preventDefault();
          const grid = text.replace(/\r/g, '').replace(/\n$/, '').split('\n').map((l) => l.split('\t'));
          const edits = [];
          grid.forEach((line, dy) => line.forEach((txt, dx) => {
            const r = sc.data[i + dy], col = sc.inputCols[k + dx];
            if (r && col) if (r.guid) edits.push({ guid: r.guid, key: col.key, value: boxToFile(col, txt.trim().replace(',', '.')) });
          }));
          if (edits.length) { setRoomInputs(host, edits); rerender(); }
        } });
      boxes[i][k] = box;
      cell.replaceChildren(box);
    });
  }
}
