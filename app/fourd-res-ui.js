/* SPDX-License-Identifier: Apache-2.0 */
/**
 * fourd-res-ui.js — the "Crews, equipment and formwork" part of the 4D schedule panel (0.13 MW.114, lane 2). Called by fourd-ui.js's
 * renderFd under the Gantt chart. The resource list lives in ST.fdResources beside ST.fdTasks (a list typed or opened here; the 4D
 * schedule itself is saved only as a CSV download, so the resources are saved as their own CSV). The needs sit on the tasks.
 * ST.fdLevel is the levelling proposed and not yet applied; ST.fdUndo holds the dates before each applied levelling.
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { dayText } from './ifc-4d.js';
import { cleanResources, readResourcesCsv, writeResourcesCsv, parseNeeds, needsText, demand, shortages, level, histogramSvg, KINDS, MAX_RESOURCES } from './schedule-resources.js';

const idOf = (tk) => String(tk.uid ?? tk.name);

/** nodes for the panel. o: { ST, download, status, rerender, apply (repaint the model for ST.fdDay), range: { from, to }, width } */
export function resourcesPanel(o) {
  const { ST, download, status, rerender, apply, range, width } = o;
  const res = (ST.fdResources ||= []);
  const tasks = ST.fdTasks;
  const kids = [];
  const set = (list) => { ST.fdResources = cleanResources(list); ST.fdLevel = null; rerender(); };
  const edit = (i, patch) => set(res.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  // ---- the list of resources ----
  const rows = res.map((r, i) => {
    const name = el('input', { type: 'text', className: 'bc-input', value: r.name, maxLength: '80', 'data-res-name': '' });
    const kind = el('select', { className: 'select-cc', 'data-res-kind': '' }, KINDS.map((k) => el('option', { value: k, selected: k === r.kind }, t('fd.res.kind.' + k))));
    const count = el('input', { type: 'number', className: 'bc-input bc-num', min: '0', step: '1', value: String(r.count), 'data-res-count': '' });
    const cost = el('input', { type: 'number', className: 'bc-input bc-num', min: '0', step: 'any', value: String(r.cost), 'data-res-cost': '' });
    name.addEventListener('change', () => edit(i, { name: name.value }));
    kind.addEventListener('change', () => edit(i, { kind: kind.value }));
    count.addEventListener('change', () => edit(i, { count: count.value }));
    cost.addEventListener('change', () => edit(i, { cost: cost.value }));
    const f = (key, input, cls = '') => el('label', { className: 'bc-res-f ' + cls }, el('span', {}, t(key)), input);
    return el('li', { className: 'bc-res-row', 'data-res-row': '' }, f('fd.res.name', name, 'is-name'), f('fd.res.kind', kind), f('fd.res.count', count), f('fd.res.cost', cost),
      el('button', { type: 'button', className: 'bc-linkbtn', 'data-res-remove': '', 'aria-label': t('fd.res.remove', { name: r.name }), onClick: () => set(res.filter((_, j) => j !== i)) }, t('fd.res.remove.short')));
  });
  const picker = el('input', { type: 'file', accept: '.csv,text/csv', hidden: true, 'data-res-input': '' });
  picker.addEventListener('change', async () => {
    const f = picker.files[0]; picker.value = '';
    if (!f) return;
    let text = '';
    try { text = await f.text(); } catch (e) { status(t('fd.err.empty'), true); return; }
    const r = readResourcesCsv(text);
    ST.fdResErrors = r.errors;
    if (r.resources.length) { set(r.resources); status(t('fd.res.loaded', { file: f.name, n: r.resources.length }), false, true); } else rerender();
  });
  kids.push(el('h4', { className: 'bc-4d-h' }, t('fd.res.title')), el('p', { className: 'bc-muted' }, t('fd.res.intro')),
    el('ul', { className: 'bc-res-list', 'data-res-list': '' }, rows),
    el('div', { className: 'bc-find-row' },
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-res-add': '', disabled: res.length >= MAX_RESOURCES, onClick: () => { let n = res.length + 1; while (res.some((r) => r.name.toLowerCase() === t('fd.res.new', { n }).toLowerCase())) n++; set([...res, { name: t('fd.res.new', { n }), kind: 'crew', count: 1, cost: 0 }]); } }, t('fd.res.add')),
      el('button', { type: 'button', className: 'bc-linkbtn', 'data-res-open': '', onClick: () => picker.click() }, t('fd.res.open')),
      res.length ? el('button', { type: 'button', className: 'bc-linkbtn', 'data-res-save': '', onClick: () => { download('resources.csv', '﻿' + writeResourcesCsv(res), 'text/csv;charset=utf-8'); status(t('fd.template.done', { name: 'resources.csv' })); } }, t('fd.res.save')) : null, picker));
  if (ST.fdResErrors?.length) kids.push(el('ul', { className: 'bc-4d-errors', 'data-res-errors': '' }, ST.fdResErrors.slice(0, 10).map((e) => el('li', {}, t('fd.res.err.' + e.message, { line: e.line, name: e.task ?? '', text: e.text ?? '' })))));

  // ---- what each task needs ----
  kids.push(el('h4', { className: 'bc-4d-h' }, t('fd.res.needs')), el('p', { className: 'bc-muted' }, t('fd.res.needs.hint')),
    el('ul', { className: 'bc-res-needs', 'data-res-needs': '' }, tasks.map((tk) => {
      const inp = el('input', { type: 'text', className: 'bc-input', value: needsText(tk.needs), placeholder: t('fd.res.needs.ph'), 'aria-label': t('fd.res.needs.of', { task: tk.name }), 'data-res-need': '', 'data-task': tk.name });
      const msg = el('span', { className: 'bc-muted', 'data-res-need-msg': '', role: 'status' });
      inp.addEventListener('change', () => {
        const p = parseNeeds(inp.value);
        if (p.bad.length) { inp.setAttribute('aria-invalid', 'true'); msg.textContent = t('fd.res.needs.bad', { text: p.bad.join(', ') }); return; }   // nothing is changed until the text is right
        if (p.needs.length) tk.needs = p.needs; else delete tk.needs;
        ST.fdLevel = null; rerender();
      });
      return el('li', {}, el('span', { className: 'bc-res-task', title: tk.name }, tk.name), inp, msg);
    })));

  // ---- demand, charts, shortages ----
  const dm = demand(tasks, res, { dates: 'early' }), sh = shortages(dm, tasks, 'early');
  for (const p of dm.problems) kids.push(el('p', { className: 'bc-muted', 'data-res-unknown': '' }, t('fd.res.unknown', { name: p.name, tasks: p.tasks.join(', ') })));
  if (!res.length) kids.push(el('p', { className: 'bc-muted', 'data-res-empty': '' }, t('fd.res.none')));
  for (const r of dm.resources) {
    const chart = el('div', { className: 'bc-4d-hist-wrap', 'data-res-chart': r.name, style: 'overflow:auto' });
    chart.innerHTML = histogramSvg(r, { width, height: 84, from: range.from, to: range.to });   // the SVG escapes the names
    kids.push(chart, el('p', { className: 'bc-muted bc-res-sum', 'data-res-sum': r.name }, t('fd.res.sum', { n: r.overDays, name: r.name, peak: r.peak, count: r.count, days: r.overDays, cost: r.cost })));
  }
  if (res.length) {
    kids.push(el('h4', { className: 'bc-4d-h' }, t('fd.res.short')));
    kids.push(sh.length ? el('ul', { className: 'bc-res-short', 'data-res-short': '' }, sh.map((s) => el('li', {},
      el('button', { type: 'button', className: 'bc-linkbtn', 'data-res-goto': '', onClick: () => { ST.fdDay = s.from; apply(); } }, t('fd.res.short.item', { name: s.name, from: dayText(s.from), to: dayText(s.to), need: s.need, count: s.count })),
      el('span', { className: 'bc-muted' }, ' ' + t('fd.res.short.tasks', { tasks: s.tasks.join(', ') }))))) : el('p', { className: 'bc-muted', 'data-res-short-none': '' }, t('fd.res.short.none')));

    // ---- levelling ----
    const lv = ST.fdLevel;
    kids.push(el('div', { className: 'bc-find-row' },
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-res-level': '', disabled: !sh.length, onClick: () => { ST.fdLevel = level(tasks, res); rerender(); } }, t('fd.res.level')),
      ST.fdUndo?.length ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-res-undo': '', onClick: () => { const prev = ST.fdUndo.pop(); for (const tk of tasks) { const d = prev.get(idOf(tk)); if (d) { tk.start = d.start; tk.finish = d.finish; } } ST.fdLevel = null; ST.bimTotalsInvalidate(); status(t('fd.res.undone')); rerender(); apply(); } }, t('fd.res.undo')) : null));
    if (lv) {
      if (lv.errors?.length) kids.push(el('p', { className: 'bc-muted', 'data-res-level-note': '' }, t('fd.res.level.cycle')));
      else if (!lv.sameFinish) kids.push(el('p', { className: 'bc-muted', 'data-res-level-note': '' }, t('fd.res.level.finish')));
      else if (!lv.moves.length) kids.push(el('p', { className: 'bc-muted', 'data-res-level-note': '' }, t('fd.res.level.nomove')));
      else {
        kids.push(el('table', { className: 'bc-res-moves', 'data-res-moves': '' }, el('thead', {}, el('tr', {}, el('th', {}, t('fd.res.col.task')), el('th', {}, t('fd.res.col.from')), el('th', {}, t('fd.res.col.to')))),
          el('tbody', {}, lv.moves.map((m) => el('tr', { 'data-move': m.name }, el('td', {}, m.name), el('td', {}, dayText(m.from)), el('td', {}, dayText(m.to)))))),
          el('p', { className: 'bc-muted', 'data-res-level-finish': '' }, t('fd.res.level.same', { date: dayText(lv.finish) })));
      }
      if (lv.left?.length) kids.push(el('p', { className: 'bc-muted' }, t('fd.res.level.left')), el('ul', { className: 'bc-res-short', 'data-res-left': '' }, lv.left.map((s) => el('li', {}, t('fd.res.short.item', { name: s.name, from: dayText(s.from), to: dayText(s.to), need: s.need, count: s.count }) + ' ' + t('fd.res.short.tasks', { tasks: s.tasks.join(', ') })))));
      kids.push(el('div', { className: 'bc-find-row' },
        lv.moves.length && lv.sameFinish ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-res-apply': '', onClick: () => {
          const prev = new Map(tasks.map((tk) => [idOf(tk), { start: tk.start, finish: tk.finish }]));
          for (const m of lv.moves) { const tk = tasks.find((x) => idOf(x) === m.uid); if (tk) { const len = tk.finish - tk.start; tk.start = m.to; tk.finish = m.to + len; } }
          (ST.fdUndo ||= []).push(prev); ST.fdLevel = null; ST.bimTotalsInvalidate();
          status(t('fd.res.applied', { n: lv.moves.length })); rerender(); apply();
        } }, t('fd.res.apply')) : null,
        el('button', { type: 'button', className: 'bc-linkbtn', 'data-res-cancel': '', onClick: () => { ST.fdLevel = null; rerender(); } }, t('fd.res.cancel'))));
    }
  }
  kids.push(el('p', { className: 'bc-muted' }, t('fd.res.saved')));
  return kids;
}
