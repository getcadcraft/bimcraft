/* SPDX-License-Identifier: Apache-2.0 */
/**
 * work-status-ui.js (MW.1665): Tools › Status and cost. Color the model by work status, cost or dates on a day, from a status file
 * (work-status.js) or from the model's own Site progress marks, 4D schedule and prices. It paints the 3D view and the open plan while the
 * panel is open and gives the earlier colors back when it closes. Nothing it paints is saved.
 *
 *   mountWorkStatus({ modelUi, root, ST, status, index, treeView, syncVis }) → window.bimcraftWorkStatus
 *     { open(), close(), holds(), show({ mode, source, day, min, max }), state(), importFile(file, opts), update() }
 */
import './work-status-strings.js';
import { t } from './i18n.js';
import { el, num } from './ui-util.js';
import { ModelWriter } from './model-write.js';
import { parseDay, dayText } from './ifc-4d.js';
import { readElements } from './carbon-calc.js';
import { calcCost5d } from './cost5d.js';
import { costPlan } from './cost5d-ifc.js';
import { LIMITS } from './interop/tabular.js';
import { readStatusFile, guessMapping, planStatus, writeStatusOp, readWorkStatus, readSource, viewOf, daySpan, guessState, wordKey, FIELDS, STATES } from './work-status.js';

const ACCEPT = '.csv,.xlsx,.json,.tsv,.txt';
const today = () => new Date().toISOString().slice(0, 10);

export function mountWorkStatus({ modelUi, root, ST, status, index, treeView, syncVis = () => {} }) {
  let A = null, panel = null, parts = null;
  const T = (k, v) => t('wstat.' + k, v);
  const R = { on: false, mode: 'status', source: '', day: null, min: null, max: null, pick: '', play: 0, records: new Map(), span: null, view: null, cost: null, info: null, saved: null, handle: null };
  const paint = { ours: null, was: null, vis: null, touched: false, fd: false };
  let refreshedAt = 0;
  const ed = () => A?.ed() || null;
  const W = () => (ed() ? new ModelWriter(ed().W, ed().api, ed().mid) : null);
  const money = (n) => num(Math.round(n * 100) / 100) + (R.cost?.currency ? ' ' + R.cost.currency : '');

  // ---- the records of the chosen source ----
  const taskDays = () => {
    const out = new Map();
    for (const tk of ST.fdTasks || []) for (const k of tk.keys) {
      const d = out.get(k);
      if (!d) out.set(k, [tk.start, tk.finish]); else { d[0] = Math.min(d[0], tk.start); d[1] = Math.max(d[1], tk.finish); }
    }
    return out;
  };
  function priced() {
    if (R.cost) return R.cost;
    let byKey = new Map(), currency = '';
    try {
      const w = W(), set = costPlan(w);
      if (set.rows.length || set.fixed.length) byKey = new Map([...calcCost5d(readElements(w), set.rows, [], { time: set.time, fixed: set.fixed }).byId].map(([id, c]) => [A.kb() + id, c]));
      currency = set.shownIn || set.currency || '';
    } catch (e) { console.warn('status and cost: prices', e); }
    return (R.cost = { byKey, currency });
  }
  function load() {
    R.records = new Map(); R.info = null;
    const w = W();
    if (!w) return;
    const k = A.kb();
    let list = [], src = null;
    try { list = readWorkStatus(w); src = readSource(w); } catch (e) { console.warn('status and cost', e); }
    R.saved = src;
    if (!R.source) R.source = list.length ? 'file' : 'model';
    const days = taskDays();
    if (R.source === 'file') {
      for (const x of list) {
        const key = k + x.id, d = days.get(key);
        R.records.set(key, { ...x.record, ...(d ? { planFinish: dayText(d[1]) } : {}) });
      }
      R.info = { n: list.length };
      if (R.mode === 'cost') R.cost = { byKey: null, currency: '' };
    } else {
      R.cost = null;
      const marks = ST.siteUi?.marks() || new Map();
      const cost = R.mode === 'cost' ? priced().byKey : new Map();
      for (const key of new Set([...marks.keys(), ...days.keys(), ...cost.keys()])) {
        const m = marks.get(key), d = days.get(key);
        const rec = { status: '', cost: cost.get(key) ?? null, start: d ? dayText(d[0]) : '', finish: d ? dayText(d[1]) : '' };
        if (d) rec.planFinish = rec.finish;
        if (m) { rec.mark = { state: m.state, on: dayText(m.on) }; if (m.state === 'done') rec.finish = rec.mark.on; }
        if (rec.start && rec.finish && rec.finish < rec.start) rec.start = rec.finish;
        R.records.set(key, rec);
      }
      R.info = { marks: marks.size, tasks: days.size, priced: R.mode === 'cost' ? cost.size : priced().byKey.size };
    }
    R.span = daySpan(R.records);
    if (R.span) { if (R.day === null || R.day < R.span.first - 1 || R.day > R.span.last + 1) R.day = R.span.first; }
    else R.day = null;
  }

  // ---- painting ----
  const viewer = () => ST.viewer;
  const plan = () => window.bimcraftPlan?.view || null;
  let hooked = null;
  function planHook() {
    const pv = plan();
    if (!pv || hooked === pv) return;
    const base = pv.lookOf;
    pv.lookOf = () => (R.on && paint.ours && (!viewer()?.baseColors || viewer().baseColors === paint.ours) ? { look: 'wstat', colorOf: paint.ours, keepPicked: true } : base?.());
    hooked = pv;
  }
  const shownView = () => viewOf({ mode: R.mode, records: R.records, day: R.day ?? parseDay(today()), keys: [...(viewer()?.allKeys() || [])], min: R.min ?? undefined, max: R.max ?? undefined });
  function setVis(keys) {
    const v = viewer();
    if (keys) { v.vis.isolate(keys, { ghost: true }); paint.touched = true; }
    else if (paint.touched || paint.fd) { if (paint.fd) v.vis.showAll(); else v.vis.load(paint.vis); }
    else return;
    v.applyVisibility(); treeView?.sync(); syncVis();
  }
  function repaint() {
    const v = viewer();
    if (!R.on || !v) return;
    planHook();
    if (paint.ours && v.baseColors && v.baseColors !== paint.ours) {
      // the view's own colors come back after an edit: keep them to give back later; anything else is a person choosing another painter
      if (performance.now() - refreshedAt < 2500) paint.was = v.baseColors; else { drop(); return; }
    }
    R.view = shownView();
    const map = new Map(R.view.colors);
    v.setColors(map);
    paint.ours = map;
    const row = R.view.legend.find((l) => l.id === R.pick);
    setVis(row && row.count ? row.keys : null);
    plan()?.render();
    drawDay();
  }
  function start() {
    const v = viewer();
    if (R.on || !v) return;
    R.on = true;
    paint.was = v.baseColors || null; paint.ours = null; paint.vis = v.vis.toJSON(); paint.touched = false; paint.fd = !!ST.fdOn;
    if (paint.fd) { v.vis.showAll(); v.applyVisibility(); treeView?.sync(); syncVis(); }   // 4D's see-through parts would hide our colors
  }
  function stopPlay() { if (R.play) { clearInterval(R.play); R.play = 0; } }
  /** Take our colors off and put back what was there. */
  function off() {
    stopPlay();
    if (!R.on) return;
    const v = viewer(), mine = v && (!v.baseColors || v.baseColors === paint.ours);
    R.on = false; R.pick = '';
    if (v && mine) {
      if (paint.fd && ST.fdOn) ST.fdApplyNow?.();   // the 4D schedule draws its day again
      else {
        v.setColors(paint.was);
        if (paint.touched || paint.fd) { v.vis.load(paint.vis); v.applyVisibility(); treeView?.sync(); syncVis(); }
      }
    }
    paint.ours = null; paint.was = null;
    plan()?.render();
  }
  /** Another painter took the model: their colors stay. */
  function drop() {
    stopPlay();
    const v = viewer();
    R.on = false; R.pick = '';
    if (v && paint.touched) { v.vis.showAll(); v.applyVisibility(); treeView?.sync(); syncVis(); }
    paint.ours = null; paint.was = null;
    plan()?.render();
    status(T('taken'));
    close();
  }
  window.addEventListener('bimcraft-look', () => setTimeout(() => { if (R.on && paint.ours && viewer()?.baseColors && viewer().baseColors !== paint.ours) repaint(); }, 0));

  // ---- the panel ----
  const isOpen = () => !!panel && !panel.hidden;
  const select = (attr, label, options, value, onChange) => {
    const s = el('select', { className: 'select-cc', [attr]: '', 'aria-label': label }, options.map(([v, text]) => el('option', { value: v, selected: v === value }, text)));
    s.addEventListener('change', () => onChange(s.value));
    return el('label', {}, label, ' ', s);
  };
  function reload() { load(); if (R.on) repaint(); else { R.view = shownView(); } build(); }
  function build() {
    if (!isOpen()) return;
    const head = el('div', { className: 'bc-fee-head' }, el('strong', {}, T('title')), el('button', { type: 'button', className: 'bc-linkbtn', 'data-wstat-close': '', onClick: close }, T('close')));
    if (!ed()) { panel.replaceChildren(head, el('p', { className: 'bc-muted' }, T('needs.ifc'))); parts = null; return; }
    parts = { date: el('span', { className: 'bc-4d-date', 'data-wstat-date': '' }), slider: null, total: el('p', { 'data-wstat-total': '' }), notes: el('p', { className: 'bc-muted', 'data-wstat-notes': '' }), legend: el('ul', { className: 'bc-4d-legend', 'data-wstat-legend': '' }) };
    const file = el('input', { type: 'file', accept: ACCEPT, hidden: true, 'data-wstat-input': '' });
    file.addEventListener('change', () => { const f = file.files?.[0], quiet = file.dataset.update === '1'; file.value = ''; if (f) importFile(f, { quiet }); });
    parts.input = file;
    const kids = [head, el('p', { className: 'bc-muted' }, T('intro')),
      el('div', { className: 'bc-find-row' },
        select('data-wstat-source', T('source'), [['file', T('source.file')], ['model', T('source.model')]], R.source, (v) => { R.source = v; R.pick = ''; reload(); }),
        select('data-wstat-mode', T('mode'), [['status', T('mode.status')], ['cost', T('mode.cost')], ['dates', T('mode.dates')]], R.mode, (v) => { R.mode = v; R.pick = ''; reload(); })),
      el('div', { className: 'bc-find-row' },
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-wstat-open-file': '', title: T('open.title'), onClick: () => choose(false) }, el('i', { className: 'bi bi-folder2-open', 'aria-hidden': 'true' }), ' ', T('open')),
        R.saved ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-wstat-update': '', title: T('update.title'), onClick: update }, el('i', { className: 'bi bi-arrow-repeat', 'aria-hidden': 'true' }), ' ', T('update')) : null, file),
      el('p', { className: 'bc-muted', 'data-wstat-info': '' }, R.source === 'file' ? (R.saved ? T('file.have', { file: R.saved.file, date: R.saved.readOn, n: R.info?.n ?? 0 }) : T('file.none')) : T('model.have', R.info || { marks: 0, tasks: 0, priced: 0 }))];
    if (R.span) {
      const slider = el('input', { type: 'range', min: String(R.span.first - 1), max: String(R.span.last + 1), step: '1', value: String(R.day), 'aria-label': T('date'), 'data-wstat-day': '' });
      slider.addEventListener('input', () => { R.day = Number(slider.value); repaint(); });
      parts.slider = slider;
      parts.play = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-wstat-play': '', onClick: toggle });
      kids.push(el('div', { className: 'bc-4d-day' }, parts.date, slider), el('div', { className: 'bc-find-row' }, parts.play));
    } else if (R.records.size) kids.push(el('p', { className: 'bc-muted' }, T('date.none')));
    if (R.mode === 'cost') {
      const end = (name, value) => {
        const i = el('input', { type: 'number', min: '0', step: 'any', className: 'bc-input bc-num', ['data-wstat-' + name]: '', value: value ?? '', size: '10' });
        i.addEventListener('change', () => { const n = i.value === '' ? null : Number(i.value); R[name] = Number.isFinite(n) ? n : null; repaint(); });
        parts[name] = i;
        return el('label', {}, T(name), ' ', i);
      };
      kids.push(el('div', { className: 'bc-find-row' }, end('min', R.min), end('max', R.max)), el('p', { className: 'bc-muted' }, T('ends.about')), parts.total);
    }
    kids.push(parts.legend, parts.notes, el('p', { className: 'bc-muted' }, T('legend.about')), el('p', { className: 'bc-muted' }, T('about')));
    panel.replaceChildren(...kids);
    drawDay();
  }
  function drawDay() {
    if (!parts || !isOpen() || !R.view) return;
    if (parts.slider) {
      parts.date.textContent = dayText(R.day);
      parts.slider.value = String(R.day);
      parts.play.replaceChildren(el('i', { className: 'bi ' + (R.play ? 'bi-pause-fill' : 'bi-play-fill'), 'aria-hidden': 'true' }), ' ', T(R.play ? 'pause' : 'play'));
      parts.play.setAttribute('aria-pressed', R.play ? 'true' : 'false');
    }
    const v = R.view;
    const label = (l) => (STATES.includes(l.id) ? T('state.' + l.id) : l.id === 'grey' ? T('grey') : l.id === 'late' ? T('late') : R.mode === 'dates' ? dayText(Math.round(l.from)) + ' – ' + dayText(Math.round(l.to)) : money(l.from) + ' – ' + money(l.to));
    if (R.mode === 'cost') {
      parts.total.textContent = T('total', { done: money(v.total), all: money(v.costAll) });
      parts.total.dataset.total = String(v.total);
      if (parts.min) parts.min.placeholder = String(Math.round(v.min * 100) / 100);
      if (parts.max) parts.max.placeholder = String(Math.round(v.max * 100) / 100);
    }
    parts.notes.textContent = !R.records.size || !v.legend.some((l) => l.count) ? T('nothing') : R.mode === 'cost' && v.undated ? T('undated', { n: v.undated }) : '';
    parts.legend.replaceChildren(...v.legend.map((l) => el('li', { 'data-wstat-row': l.id, 'data-count': String(l.count), 'data-color': l.color },
      el('span', { className: 'bc-sw', style: 'background:' + l.color, 'aria-hidden': 'true' }),
      el('button', { type: 'button', className: 'bc-linkbtn', 'aria-pressed': R.pick === l.id ? 'true' : 'false', disabled: !l.count, onClick: () => { R.pick = R.pick === l.id ? '' : l.id; repaint(); } }, label(l)),
      el('span', { className: 'n' }, String(l.count)))));
  }
  function toggle() {
    if (R.play) { stopPlay(); drawDay(); return; }
    if (!R.span) return;
    if (R.day > R.span.last) R.day = R.span.first - 1;
    const step = Math.max(1, Math.ceil((R.span.last - R.span.first) / 200));
    R.play = setInterval(() => {
      if (!R.on || R.day > R.span.last) { stopPlay(); drawDay(); return; }
      R.day = Math.min(R.span.last + 1, R.day + step);
      repaint();
    }, 150);
    drawDay();
  }
  function open() {
    if (!panel) {
      panel = el('aside', { className: 'bc-fee-panel', 'data-wstat': '', role: 'dialog', 'aria-label': T('title') });
      panel.style.width = 'min(32rem, calc(100vw - 1.5rem))';   // narrow: the model it colors stays in sight
      panel.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') close(); });
      root.appendChild(panel);
    }
    panel.hidden = false;
    if (ed()) { load(); start(); repaint(); }
    build();
  }
  function close() { if (panel) panel.hidden = true; off(); }

  // ---- the file ----
  async function choose(quiet) {
    if (window.showOpenFilePicker) {
      try {
        const [h] = await window.showOpenFilePicker({ types: [{ accept: { 'text/plain': ACCEPT.split(',') } }] });
        R.handle = h;
        await importFile(await h.getFile(), { quiet });
      } catch (e) { if (e?.name !== 'AbortError') { console.warn(e); R.handle = null; parts.input.dataset.update = quiet ? '1' : ''; parts.input.click(); } }
      return;
    }
    parts.input.dataset.update = quiet ? '1' : '';
    parts.input.click();
  }
  /** Read the file again: the handle kept from this visit, else the person picks it; the column choices are the saved ones. */
  async function update() {
    if (R.handle && R.handle.name === R.saved?.file) {
      try { await importFile(await R.handle.getFile(), { quiet: true }); return; } catch (e) { console.warn(e); R.handle = null; }
    }
    await choose(true);
  }
  function write(planned, fileName, mapping) {
    let why = null;
    A.commit(writeStatusOp(planned, { file: fileName, mapping, readOn: today() }), { label: T('undo'), verb: t('model.verb.changed'), select: A.selectedKeys(), onError: (e, text) => { why = text || e.message; } });
    if (why) { status(why, true); return false; }
    R.source = 'file'; R.day = null;
    reload();
    return true;
  }
  async function importFile(f, { quiet = false } = {}) {
    if (!ed()) { status(T('needs.ifc'), true); return null; }
    if (f.size > LIMITS.bytes) { status(T('toobig'), true); return null; }
    let file;
    try { file = await readStatusFile(new Uint8Array(await f.arrayBuffer()), f.name); } catch (e) { console.warn('status file', e); status(T('unread', { why: e.code || e.message }), true); return null; }
    const saved = readSource(W());
    if (quiet && saved) {
      const gone = FIELDS.some((x) => saved.mapping.columns[x] && !file.columns.includes(saved.mapping.columns[x]));
      if (!gone) {
        const p = planStatus(ed(), file, saved.mapping);
        if (!p.changes.length && saved.file === f.name) status(T('same', { file: f.name }));
        else if (write(p, f.name, saved.mapping)) status(T('updated', { n: p.changes.length, file: f.name, unmatched: p.unmatched.length, bad: p.bad.length }) + (p.unknownWords.length ? ' ' + T('rep.words', { list: p.unknownWords.join(', ') }) : ''));
        return p;
      }
      status(T('columns.gone'), true);
    }
    dialog(file, f.name, saved);
    return file;
  }
  function dialog(file, fileName, saved) {
    const mapping = guessMapping(file);
    if (saved && FIELDS.every((x) => !saved.mapping.columns[x] || file.columns.includes(saved.mapping.columns[x]))) Object.assign(mapping, { columns: { ...saved.mapping.columns }, words: { ...mapping.words, ...saved.mapping.words }, dateOrder: saved.mapping.dateOrder, decimal: saved.mapping.decimal });
    let planned = null;
    const dlg = el('dialog', { className: 'bc-dialog bc-dialog-wide bc-propsheet bc-dlg-parts', 'data-wstat-dialog': '', 'aria-label': T('dlg.title') });
    const body = el('div', {}), report = el('div', { 'data-wstat-report': '' });
    const bring = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-wstat-bring': '' }, T('bring'));
    const columns = el('div', { className: 'bc-find-row' }, FIELDS.map((field) => select('data-wstat-col-' + field, T('field.' + field), [['', T('col.none')], ...file.columns.map((c) => [c, c])], mapping.columns[field], (v) => {
      mapping.columns[field] = v;
      if (field === 'status') { mapping.words = {}; for (const r of file.rows) { const w = r.cells[v]; if (w) mapping.words[wordKey(w)] = guessState(w); } drawWords(); }
      again();
    })));
    const words = el('div', {});
    function drawWords() {
      const list = Object.keys(mapping.words).slice(0, 40);
      words.replaceChildren(...(list.length ? [el('p', { className: 'bc-h' }, T('dlg.words')), el('div', { className: 'bc-find-row' }, list.map((w) =>
        select('data-wstat-word', w, [['', T('word.ignore')], ...STATES.map((s) => [s, T('state.' + s)])], mapping.words[w], (v) => { mapping.words[w] = v; again(); })))] : []));
    }
    const formats = el('div', { className: 'bc-find-row' },
      select('data-wstat-dates', T('dlg.dates'), [['dmy', T('dlg.dates.dmy')], ['mdy', T('dlg.dates.mdy')]], mapping.dateOrder, (v) => { mapping.dateOrder = v; again(); }),
      select('data-wstat-decimal', T('dlg.decimal'), [['.', T('dlg.decimal.point')], [',', T('dlg.decimal.comma')]], mapping.decimal, (v) => { mapping.decimal = v; again(); }));
    const list = (attr, title, rows) => (rows.length ? el('div', { [attr]: String(rows.length) }, el('p', { className: 'bc-h' }, title), el('ul', { className: 'bc-counts' }, rows.slice(0, 50).map((x) => el('li', {}, x))), rows.length > 50 ? el('p', { className: 'bc-muted' }, T('rep.more', { n: rows.length - 50 })) : null) : null);
    function again() {
      planned = null;
      if (!mapping.columns.key) { report.replaceChildren(el('p', { role: 'alert' }, T('rep.pick'))); bring.disabled = true; return; }
      planned = planStatus(ed(), file, mapping);
      report.replaceChildren(...[
        el('p', { 'data-wstat-counts': '', 'data-rows': String(planned.rows), 'data-matched': String(planned.matched), 'data-changes': String(planned.changes.length) }, T('rep.counts', { rows: planned.rows, matched: planned.matched, changes: planned.changes.length, same: planned.same })),
        list('data-wstat-unmatched', T('rep.unmatched', { n: planned.unmatched.length }), planned.unmatched.map((u) => T('rep.line', { line: u.line, text: u.key || T('rep.nokey') }))),
        list('data-wstat-dup', T('rep.dup', { n: planned.duplicates.length }), planned.duplicates.map((d) => d.key + ' (' + d.lines.join(', ') + ')')),
        list('data-wstat-bad', T('rep.bad', { n: planned.bad.length }), planned.bad.map((b) => T('rep.line', { line: b.line, text: T('rep.' + b.what, { column: b.column, value: b.value }) }))),
        planned.unknownWords.length ? el('p', { 'data-wstat-unknown': '' }, T('rep.words', { list: planned.unknownWords.join(', ') })) : null,
      ].filter(Boolean));
      bring.disabled = !planned.changes.length;
    }
    bring.addEventListener('click', () => {
      const p = planned;
      dlg.close();
      if (p && write(p, fileName, mapping)) status(T('done', { n: p.changes.length, file: fileName }));
    });
    body.append(el('p', { className: 'bc-muted' }, fileName), el('p', { className: 'bc-h' }, T('dlg.columns')), columns, words, formats, report, el('p', { className: 'bc-muted' }, T('rep.sets')));
    dlg.append(el('div', { className: 'dlg-head-cc' }, el('h2', { className: 'bc-h' }, T('dlg.title')), el('button', { type: 'button', className: 'btn-icon-cc', 'aria-label': T('cancel'), onClick: () => dlg.close() }, el('i', { className: 'bi bi-x-lg', 'aria-hidden': 'true' }))),
      el('div', { className: 'dlg-body-cc' }, body),
      el('div', { className: 'dlg-foot-cc' }, bring, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-wstat-cancel': '', onClick: () => dlg.close() }, T('cancel'))));
    dlg.addEventListener('close', () => dlg.remove());
    document.body.append(dlg);
    drawWords(); again();
    dlg.showModal();
  }

  // ---- the model changed ----
  A = modelUi.extend({
    refresh() {
      refreshedAt = performance.now();
      R.cost = null;
      if (!isOpen()) return;
      if (!ed()) { off(); build(); return; }
      load();
      if (!R.on) start();
      repaint(); build();
      setTimeout(repaint, 600);   // an edit rebuilds the 3D view a moment later: new elements get their color then
    },
  });
  root.appendChild(el('button', { type: 'button', className: 'bc-site-opener', tabIndex: -1, 'data-wstat-open': '', 'aria-hidden': 'true', onClick: () => (isOpen() ? close() : open()) }));

  const api = {
    open, close, importFile, update,
    /** True while the panel's colors are on the model: Site progress and the 4D schedule do not paint over them by themselves. */
    holds: () => R.on,
    show({ mode, source, day, min, max } = {}) {
      if (mode) R.mode = mode;
      if (source) R.source = source;
      if (min !== undefined) R.min = min;
      if (max !== undefined) R.max = max;
      if (!isOpen()) open(); else { load(); if (!R.on) start(); }
      if (day !== undefined && day !== null && R.span) R.day = Math.max(R.span.first - 1, Math.min(R.span.last + 1, day));
      reload();
      return api.state();
    },
    state: () => ({ on: R.on, mode: R.mode, source: R.source, day: R.day === null ? '' : dayText(R.day), span: R.span && { first: dayText(R.span.first), last: dayText(R.span.last) }, elements: R.records.size, total: R.view?.total ?? 0, costAll: R.view?.costAll ?? 0,
      legend: (R.view?.legend || []).map((l) => ({ id: l.id, color: l.color, count: l.count })), colors: paint.ours ? Object.fromEntries(paint.ours) : null }),
  };
  window.bimcraftWorkStatus = api;
  return api;
}
