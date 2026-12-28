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
import { roomLoadsInput, setRoomInputs, loadsGoButton, linkedLoadsNow, outdoorAirNow, ENERGY } from './energy-bim-ui.js';
import { setLinkRoomInput } from './energy-link-ui.js';   // 0.16: values typed for a linked room
import { roomLoadsSchedule, roomLoadsDetail } from './room-loads-schedule.js';
import { linkRoomInputs } from './room-loads-link.js';
import { roomCheck, roomCheckBlock } from './room-check-ui.js';   // MW.1473

export function roomLoadsFor(host, { fmtArea, fahrenheit = false }) {
  const src = roomLoadsInput(host);
  if (!src) return { key: 'roomloads', title: t('rl.title'), head: [], rows: [], total: null, ids: [], nums: [], noloads: true, note: t('rl.none') };
  let linked = [];
  try { linked = linkRoomInputs(host); } catch (e) { console.error(e); }   // rooms of the loaded linked models, read only
  if (linked.length && ENERGY.includeLinked) {   // 0.16: their loads, worked out from each linked model's own elements
    try {
      const now = linkedLoadsNow(host);
      const have = new Map(now.groups.flatMap((g) => g.rooms.map((r) => [g.id + '|' + r.guid, r]))), done = new Set(now.groups.map((g) => g.id));
      linked = linked.map((l) => {
        const r = l.guid ? have.get(l.linkId + '|' + l.guid) : null;
        if (r) return { ...l, live: true, over: r.over, loads: { heat: r.heat.total, cool: r.cool.total } };
        return l.guid && now.pending && !done.has(l.linkId) ? { ...l, pending: true } : l;
      });
    } catch (e) { console.error(e); }
  }
  const sc = roomLoadsSchedule(src.rooms, { t, fmtArea, levelName: src.levelName, fahrenheit, linked, project: src.project });
  sc.lead = roomCheck(host).view(src.rooms.length ? { rooms: src.rooms, key: src.rooms } : null).line;   // MW.1473: at the top of the sheet and the CSV
  return outdoorAirLines(host, sc, sc.nums.reduce((s, n) => s + (n[n.length - 2] || 0), 0));
}

/** MW.1562: the outdoor air at units on the sheet and in the CSV, with the plant total (the rooms' totals are unchanged). `roomHeat`: this sheet's heat total. */
function outdoorAirLines(host, sc, roomHeat) {
  const oa = outdoorAirNow(host);
  if (!oa) return sc;
  const text = [t('energy.oa.line', { w: Math.round(oa.total), kw: (oa.total / 1000).toFixed(1) }), t('energy.oa.plant', { w: Math.round(roomHeat + oa.total), kw: ((roomHeat + oa.total) / 1000).toFixed(1) }),
    ...(oa.doubleCount ? [t('energy.oa.twice')] : []), t('energy.oa.designer')].join(' ');
  sc.note = sc.note + ' ' + text;
  sc.lead = [sc.lead, text].filter(Boolean).join(' · ');   // i18n-ignore: separator
  return sc;
}

/** MW.1288: the Room loads in detail schedule, from the same rows (read only); empty with `noloads` before the loads were worked out. */
export function roomLoadsDetailFor(host) {
  const src = roomLoadsInput(host);
  if (!src) return { key: 'roomloadsdetail', title: t('rl.detail.title'), head: [], rows: [], total: null, ids: [], nums: [], noloads: true, note: t('rl.none') };
  const sc = roomLoadsDetail(src.rooms, { t, levelName: src.levelName });
  sc.lead = roomCheck(host).view(src.rooms.length ? { rooms: src.rooms, key: src.rooms } : null).line;
  return outdoorAirLines(host, sc, src.rooms.reduce((s, r) => s + r.heat.total, 0));
}

/** What a box holds, as the file keeps it (Celsius): '' stays '' (back to the project's); a number out of the limits goes on as it is, so the refusal says so. */
function boxToFile(c, text) { const x = Number(text); return text === '' || !Number.isFinite(x) ? text : c.fromBox(x); }

export function decorateRoomLoads(sc, root, { host, rerender }) {
  if (sc.noloads) { root.replaceChildren(el('p', { className: 'bc-muted', 'data-rl-none': '' }, sc.note), loadsGoButton(), ...(roomCheck(host).view(null).marked ? [roomCheckBlock(host, null, rerender)] : [])); return; }
  if (sc.key === 'roomloadsdetail') { root.querySelector('table')?.setAttribute('data-rl-detail', ''); return; }   // MW.1288: nothing to type
  const tbl = root.querySelector('table');
  if (!tbl) return;
  tbl.setAttribute('data-rl-table', '');
  const src = roomLoadsInput(host);   // MW.1473: the checked mark under the table
  if (src) root.after(roomCheckBlock(host, src.rooms.length ? src.rooms : null, rerender));   // under the schedule's own scrolling box, so it is always in sight (mui-schedules.js takes it off before the next schedule)
  const boxes = [];   // [row][input index] → the box
  for (const tr of tbl.querySelectorAll('tbody tr[data-msched-row]')) {
    const i = Number(tr.dataset.mschedRow), d = sc.data[i];
    if (!d) continue;
    if (d.live) { linkRow(sc, tr, d, i, { host, rerender }); continue; }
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

/** 0.16: a linked room's six inputs as boxes: what is typed is kept in the OPEN model; a blank box goes back to the linked file's value, else the project's. */
function linkRow(sc, tr, d, i, { host, rerender }) {
  tr.dataset.rlLink = d.link; tr.dataset.rlLinkRoom = d.lguid; tr.title = t('rl.link.row.loads', { link: d.link });
  const write = (edits) => { setLinkRoomInput(host, edits); rerender(); };
  sc.inputCols.forEach((c, k) => {
    const cell = tr.cells[c.col];
    if (!cell) return;
    const mine = d.over.includes(c.key), file = d.own.includes(c.key), has = Number.isFinite(d.inputs[c.key]), v = has ? Math.round(c.toBox(d.inputs[c.key]) * 100) / 100 : '';
    cell.replaceChildren(el('input', { type: 'number', step: String(c.step), min: String(c.lim[0]), max: String(c.lim[1]), className: 'bc-input fa-input' + (mine ? '' : ' is-project'), value: mine ? String(v) : '', placeholder: String(v),
      'data-rl-in': c.key, 'data-rl-room': d.lguid, 'aria-label': t('rl.col.' + c.key) + ' ' + d.name, title: mine ? t('rl.link.mine') : file ? t('rl.link.file') : t('rl.project'),
      style: mine || file ? '' : 'opacity:.55',   // i18n-ignore: CSS (the project's value, grayed)
      onclick: (ev) => ev.stopPropagation(),
      onchange: (ev) => write([{ link: d.linkId, guid: d.lguid, key: c.key, value: boxToFile(c, ev.target.value.trim()) }]),
      onpaste: (ev) => {
        const text = ev.clipboardData?.getData('text/plain') || '';
        if (!/[\t\n]/.test(text.trim())) return;
        ev.preventDefault();
        const edits = [];
        text.replace(/\r/g, '').replace(/\n$/, '').split('\n').map((l) => l.split('\t')).forEach((line, dy) => line.forEach((txt, dx) => {
          const r = sc.data[i + dy], col = sc.inputCols[k + dx];
          if (r?.live && col) edits.push({ link: r.linkId, guid: r.lguid, key: col.key, value: boxToFile(col, txt.trim().replace(',', '.')) });
        }));
        if (edits.length) write(edits);
      } }));
  });
}
