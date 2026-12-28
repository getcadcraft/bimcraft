/* SPDX-License-Identifier: Apache-2.0 */
/**
 * deliverables-ui.js: the Deliverables dialog, beside Responsibilities (0.14 MW.339; the store is deliverables.js).
 *   mountDeliverables({ ST, el, t, status, afterEdit, renderChanges, download, schedules }) → { open(), read(), setView(v), csvPreview(text) }
 *   open()  dialog [data-dl-dialog]. View [data-dl-view] = list | stage | party (the matrix by stage or by party), Group [data-dl-group] = kind | party | stage (matrix rows).
 *     List: filters [data-dl-f-party] [data-dl-f-stage] [data-dl-f-status] [data-dl-f-kind]; sort: the heading buttons [data-dl-sort=key]; a row [data-dl-row=id] with
 *     [data-dl-title] [data-dl-kind] [data-dl-party] [data-dl-stage] [data-dl-due] [data-dl-status] [data-dl-note], tick [data-dl-sel], [data-dl-dup], [data-dl-del];
 *     for the ticked rows: [data-dl-bulk-party] [data-dl-bulk-stage] [data-dl-bulk-status]. Add: [data-dl-newtitle] [data-dl-newkind] [data-dl-add].
 *     Matrix: a cell [data-dl-cell] (data-id, data-col) holds the status mark of the row where it is due; clicking another cell of the row moves it there.
 *     Totals [data-dl-total] per group and column with the share done. A late row has data-late.
 *   [data-dl-fromsheets] adds a row for each sheet and schedule that has none. Parties and stages: [data-dl-party-name=id] [data-dl-newparty-in] [data-dl-stage-name=id] [data-dl-stage-del=id] [data-dl-newstage-in].
 *   Out: [data-dl-place] (sheet [data-dl-place-sheet], form [data-dl-place-form]), CSV [data-dl-csv], [data-dl-csvin] with a preview [data-dl-preview] and [data-dl-csv-apply] / [data-dl-csv-cancel].
 *   Each change is one undo step; Ctrl+Z / Ctrl+Y work in the dialog. Nothing is sent to anyone.
 */
import { ModelWriter } from './model-write.js';
import { ids } from './ifc-util.js';
import { readSheets, saveSheet } from './views-model.js';
import { readProjectInfo } from './project-info.js';
import { readIssues } from './issue-set.js';
import { readResponsibilities, newId } from './responsibilities.js';
import { KINDS, STATUSES, LIMITS, MARK, readDeliverables, saveOp, today, isLate, isDone, addFromModel, liveOf, matrix, moveTo, listCsv, readCsv, firstStages, firstParties, tieableSchedules } from './deliverables.js';
import { mountDateSchedules } from './date-schedules-ui.js';   // MW.1417

const sayStatus = (t, s) => t('dlv.status.' + s.replace(/ /g, ''));

export function mountDeliverables({ ST, el, t, status, afterEdit = () => {}, renderChanges = () => {}, download, schedules = () => ({}) }) {
  const editor = () => (ST.mode === 'ifc' && ST.model && ST.editor?.mid != null ? ST.editor : null);
  const writer = () => { const e = editor(); return e ? new ModelWriter(e.W, e.api, e.mid) : null; };
  let dlg = null, data = { stages: [], deliverables: [] }, parties = [], view = 'list', group = 'kind', say = null, focusSel = null, pending = null;
  const filter = { party: '', stage: '', status: '', kind: '' }, sort = { key: '', dir: 1 }, picked = new Set();
  const load = () => { const w = writer(); if (w) { data = readDeliverables(w); parties = readResponsibilities(w).parties; } else { data = { stages: [], deliverables: [] }; parties = []; } };
  const read = () => { load(); return JSON.parse(JSON.stringify({ ...data, parties })); };
  const sheetsNow = () => { const w = writer(); return w ? readSheets(w).map((s) => ({ id: s.id, number: s.number, title: s.title })) : []; };
  const schedsNow = () => { try { return tieableSchedules(schedules(), t); } catch (e) { return []; } };
  const ctx = () => ({ sheets: sheetsNow(), schedules: schedsNow() });
  const sayText = (s) => { if (say) say.replaceChildren(String(s || '')); };
  const sayErr = (e) => sayText(e?.key ? t(e.key, e.fill || {}) : String(e?.message || e));
  const copy = (x) => JSON.parse(JSON.stringify(x));

  /** Save as one undo step (the Responsibilities parties too when `nextParties`); the dialog then shows what the model holds. */
  function commit(next, verb, nextParties = null, focus = null) {
    const e = editor();
    if (!e) { status(t('model.needs.ifc'), true); return false; }
    const first = !data.deliverables.length && !data.stages.length;
    if (first && !next.stages.length) {   // the first fill: stages from the names of the issues, else the plain starter list; parties from the roles when there are none
      const w = writer();
      let names = []; try { names = readIssues(w).issues.map((i) => i.name).filter(Boolean); } catch (x) { names = []; }
      next.stages = firstStages(names, t);
      if (!parties.length && !nextParties) {
        let roles = []; try { const pi = readProjectInfo(w, { t: (k, en) => t(k) || en }); const keys = ['designteam.architect', 'designteam.structure', 'designteam.services'];
          roles = keys.filter((k) => (pi.groups || []).flatMap((g) => g.fields).some((f) => f.key === k && f.value)).map((k) => (pi.groups || []).flatMap((g) => g.fields).find((f) => f.key === k).name); } catch (x) { roles = []; }
        const fill = firstParties(parties, roles);
        if (fill.length) nextParties = fill;
      }
    }
    try { e.modelChange(saveOp(next, { parties: nextParties }), { label: t('dlv.label'), verb }); }
    catch (err) { sayErr(err); load(); render(); return false; }
    renderChanges(); afterEdit();
    load(); sayText('');
    if (focus) focusSel = focus;
    render();
    return true;
  }
  const mk = (title, kind = 'document') => ({ id: '', title, kind, ref: '', party: '', stage: '', due: '', status: 'not started', issue: null, note: '' });   // i18n-ignore: a stored status value or a selector, not a word shown
  const freshId = (list) => { const used = new Set(list.map((x) => x.id)); let n = list.length + 1; while (used.has('d' + n)) n++; return 'd' + n; };
  const row = (c, id) => c.deliverables.find((d) => d.id === id);

  // ---- the changes
  function setField(id, key, value) {
    const c = copy(data), d = row(c, id);
    if (!d || d[key] === value) return;
    d[key] = value;
    commit(c, t('dlv.verb.set'), null, '[data-dl-row="' + id + '"] [data-dl-' + key + ']');   // i18n-ignore: a stored status value or a selector, not a word shown
  }
  function addRow(input, kindSel) {
    const n = input.value.trim();
    if (!n) { sayErr({ key: 'dlv.err.title' }); return; }
    if (data.deliverables.length >= LIMITS.rows) { sayErr({ key: 'dlv.err.toomany', fill: { n: LIMITS.rows } }); return; }
    const c = copy(data), d = mk(n, kindSel.value); d.id = freshId(c.deliverables); c.deliverables.push(d);
    if (commit(c, t('dlv.verb.add'), null, '[data-dl-newtitle]')) input.value = '';
  }
  function dup(id) {
    const c = copy(data), at = c.deliverables.findIndex((d) => d.id === id);
    if (at < 0 || c.deliverables.length >= LIMITS.rows) return;
    const d = { ...copy(c.deliverables[at]), id: freshId(c.deliverables), ref: '', issue: null, status: 'not started', title: c.deliverables[at].title };   // i18n-ignore: a stored status value or a selector, not a word shown
    c.deliverables.splice(at + 1, 0, d);
    commit(c, t('dlv.verb.add'));
  }
  function del(id) { const c = copy(data); c.deliverables = c.deliverables.filter((d) => d.id !== id); picked.delete(id); commit(c, t('dlv.verb.del')); }
  function bulk(key, value) {
    if (!picked.size) { sayErr({ key: 'dlv.err.nopick' }); return; }
    const c = copy(data);
    for (const d of c.deliverables) if (picked.has(d.id)) d[key] = value;
    commit(c, t('dlv.verb.bulk', { n: picked.size }));
  }
  function fromModel() {
    const r = addFromModel(data, ctx());
    if (!r.added) { sayText(t('dlv.fromsheets.none')); return; }
    if (commit(r.data, t('dlv.verb.fromsheets'))) sayText(t('dlv.fromsheets.done', { n: r.added }));
  }
  function addParty(input) {
    const n = input.value.trim();
    if (!n) { sayErr({ key: 'dlv.err.partyname' }); return; }
    if (parties.some((p) => p.name.toLowerCase() === n.toLowerCase())) { sayErr({ key: 'dlv.err.partydup', fill: { name: n } }); return; }
    const next = [...parties, { id: newId(parties, 'p'), name: n, role: '' }];
    if (commit(copy(data), t('dlv.verb.add'), next, '[data-dl-newparty-in]')) input.value = '';
  }
  function renameParty(id, value) {
    const n = value.trim();
    if (!n) { sayErr({ key: 'dlv.err.partyname' }); render(); return; }
    if (parties.some((p) => p.id !== id && p.name.toLowerCase() === n.toLowerCase())) { sayErr({ key: 'dlv.err.partydup', fill: { name: n } }); render(); return; }
    commit(copy(data), t('dlv.verb.rename'), parties.map((p) => (p.id === id ? { ...p, name: n } : p)));
  }
  function addStage(input) {
    const n = input.value.trim();
    if (!n) { sayErr({ key: 'dlv.err.stagename' }); return; }
    if (data.stages.some((s) => s.name.toLowerCase() === n.toLowerCase())) { sayErr({ key: 'dlv.err.stagedup', fill: { name: n } }); return; }
    const c = copy(data); c.stages.push({ id: newId(c.stages, 's'), name: n });
    if (commit(c, t('dlv.verb.add'), null, '[data-dl-newstage-in]')) input.value = '';
  }
  function editStage(id, key, value) {
    const c = copy(data), s = c.stages.find((x) => x.id === id);
    if (!s) return;
    if (key === 'name') {
      const n = value.trim();
      if (!n) { sayErr({ key: 'dlv.err.stagename' }); render(); return; }
      if (c.stages.some((x) => x.id !== id && x.name.toLowerCase() === n.toLowerCase())) { sayErr({ key: 'dlv.err.stagedup', fill: { name: n } }); render(); return; }
      s.name = n;
    } else if (value) s.date = value; else delete s.date;
    commit(c, t('dlv.verb.rename'));
  }
  function delStage(id) { const c = copy(data); c.stages = c.stages.filter((s) => s.id !== id); for (const d of c.deliverables) if (d.stage === id) d.stage = ''; if (filter.stage === id) filter.stage = ''; commit(c, t('dlv.verb.del')); }
  function undoRedo(which) {
    const e = editor(); if (!e) return;
    try { which === 'undo' ? e.undo() : e.redo(); } catch (err) { sayErr(err); return; }
    renderChanges(); afterEdit(); load(); sayText(''); render();
  }

  // ---- parts of the page
  const field = (cls, attr, props) => el('input', { className: 'bc-input ' + cls, [attr]: '', autocomplete: 'off', ...props });
  const bytext = (input, fn) => { input.addEventListener('change', () => fn(input.value)); input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } }); return input; };
  const choice = (attr, label, options, value, fn, extra = {}) => {
    const s = el('select', { className: 'select-cc bc-dl-sel', [attr]: '', 'aria-label': label, ...extra }, ...options.map(([v, text]) => el('option', { value: v }, text)));
    s.value = value; s.addEventListener('change', () => fn(s.value)); return s;
  };
  const btn = (attr, label, fn, cls = 'btn-line btn-sm-cc') => el('button', { type: 'button', className: cls, [attr]: '', onClick: fn }, label);
  const partyOpts = (blank) => [['', blank], ...parties.map((p) => [p.id, p.name])];
  const stageOpts = (blank) => [['', blank], ...data.stages.map((s) => [s.id, s.name])];
  const statusOpts = (blank) => [...(blank ? [['', blank]] : []), ...STATUSES.map((s) => [s, sayStatus(t, s)])];
  const kindOpts = (blank) => [...(blank ? [['', blank]] : []), ...KINDS.map((k) => [k, t('dlv.kind.' + k)])];

  const body = el('div', { className: 'bc-dl-body', 'data-dl-body': '' });
  const dates = mountDateSchedules({ el, t, download, writer, editor, sayText, sayErr, ifcName: () => ST.ifcName || '',   // MW.1417: the Date schedules view
    changed: () => { renderChanges(); afterEdit(); load(); }, rerender: (focus = null) => { if (focus) focusSel = focus; render(); } });
  const projectSeed = () => { const w = writer(); if (!w) return ''; const id = ids(w.api, w.mid, 'IFCPROJECT')[0]; return id === undefined ? '' : String(w.api.GetLine(w.mid, id)?.GlobalId?.value || ''); };

  function listView(now, live) {
    let rows = data.deliverables.filter((d) => (!filter.party || d.party === filter.party) && (!filter.stage || d.stage === filter.stage) && (!filter.status || d.status === filter.status) && (!filter.kind || d.kind === filter.kind));
    const pn = new Map(parties.map((p) => [p.id, p.name])), sn = new Map(data.stages.map((s) => [s.id, s.name]));
    const keyOf = { title: (d) => live(d).label.toLowerCase(), kind: (d) => d.kind, party: (d) => pn.get(d.party) || '￿', stage: (d) => data.stages.findIndex((s) => s.id === d.stage) + 1 || 1e6, due: (d) => d.due || '￿', status: (d) => STATUSES.indexOf(d.status) }[sort.key];
    if (keyOf) rows = rows.map((d, i) => [d, i]).sort((a, b) => { const x = keyOf(a[0]), y = keyOf(b[0]); return (x < y ? -1 : x > y ? 1 : 0) * sort.dir || a[1] - b[1]; }).map((x) => x[0]);
    const th = (key, label) => el('th', { scope: 'col', 'aria-sort': sort.key === key ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none' },
      el('button', { type: 'button', className: 'bc-dl-sortbtn', 'data-dl-sort': key, onClick: () => { sort.dir = sort.key === key ? -sort.dir : 1; sort.key = key; render(); } }, label + (sort.key === key ? (sort.dir > 0 ? ' ▲' : ' ▼') : '')));
    const head = el('tr', {}, el('th', { scope: 'col' }, ''), th('title', t('dlv.col.title')), th('kind', t('dlv.col.kind')), th('party', t('dlv.col.party')), th('stage', t('dlv.col.stage')), th('due', t('dlv.col.due')), th('status', t('dlv.col.status')),
      el('th', { scope: 'col' }, t('dlv.col.issue')), el('th', { scope: 'col' }, t('dlv.col.note')), el('th', { scope: 'col' }, ''));
    const trs = rows.map((d) => {
      const lv = live(d), late = isLate(d, now), tied = !!d.ref && (d.kind === 'sheet' || d.kind === 'schedule');
      const sel = el('input', { type: 'checkbox', 'data-dl-sel': '', 'aria-label': t('dlv.sel', { title: lv.label }) }); sel.checked = picked.has(d.id);
      sel.addEventListener('change', () => { sel.checked ? picked.add(d.id) : picked.delete(d.id); sayText(''); });
      const titleCell = tied
        ? el('td', { className: 'bc-dl-tied' }, el('span', { 'data-dl-label': '' }, lv.label), lv.removed ? el('span', { className: 'bc-dl-flag', 'data-dl-removed': '' }, ' ' + t(d.kind === 'sheet' ? 'dlv.removed' : 'dlv.removed.sched')) : null)
        : el('td', {}, bytext(field('bc-dl-title', 'data-dl-title', { type: 'text', value: d.title, maxLength: LIMITS.name, 'aria-label': t('dlv.col.title') + ': ' + d.title }), (v) => (v.trim() ? setField(d.id, 'title', v.trim()) : (sayErr({ key: 'dlv.err.title' }), render()))));
      const due = field('bc-dl-due', 'data-dl-due', { type: 'date', value: d.due, 'aria-label': t('dlv.col.due') + ': ' + lv.label }); due.addEventListener('change', () => setField(d.id, 'due', due.value));
      return el('tr', { className: 'bc-dl-trow' + (late ? ' is-late' : '') + (lv.removed ? ' is-removed' : ''), 'data-dl-row': d.id, ...(late ? { 'data-late': '' } : {}) },
        el('td', {}, sel), titleCell,
        el('td', {}, d.ref ? el('span', {}, t('dlv.kind.' + d.kind)) : choice('data-dl-kind', t('dlv.col.kind'), kindOpts(), d.kind, (v) => setField(d.id, 'kind', v))),
        el('td', {}, choice('data-dl-party', t('dlv.col.party') + ': ' + lv.label, partyOpts(t('dlv.none')), d.party, (v) => setField(d.id, 'party', v))),
        el('td', {}, choice('data-dl-stage', t('dlv.col.stage') + ': ' + lv.label, stageOpts(t('dlv.none')), d.stage, (v) => setField(d.id, 'stage', v))),
        el('td', {}, due),
        el('td', {}, choice('data-dl-status', t('dlv.col.status') + ': ' + lv.label, statusOpts(), d.status, (v) => setField(d.id, 'status', v)), late ? el('span', { className: 'bc-dl-flag', 'data-dl-latemark': '' }, ' ' + t('dlv.late')) : null),
        el('td', { className: 'bc-muted', 'data-dl-issue': '' }, d.issue ? [d.issue.name, d.issue.date].filter(Boolean).join(' · ') : ''),
        el('td', {}, bytext(field('bc-dl-note', 'data-dl-note', { type: 'text', value: d.note, maxLength: LIMITS.note, 'aria-label': t('dlv.col.note') + ': ' + lv.label }), (v) => setField(d.id, 'note', v))),
        el('td', {}, btn('data-dl-dup', '⧉', () => dup(d.id), 'btn-line btn-sm-cc bc-dl-ib'), btn('data-dl-del', '✕', () => del(d.id), 'btn-line btn-sm-cc bc-dl-ib')));
      });
    const f = (attr, label, opts, key) => el('label', { className: 'bc-dl-flt' }, el('span', {}, label + ' '), choice(attr, label, opts, filter[key], (v) => { filter[key] = v; render(); }));
    const bar = el('div', { className: 'bc-dl-bar' },
      f('data-dl-f-party', t('dlv.col.party'), partyOpts(t('dlv.all')), 'party'), f('data-dl-f-stage', t('dlv.col.stage'), stageOpts(t('dlv.all')), 'stage'),
      f('data-dl-f-status', t('dlv.col.status'), statusOpts(t('dlv.all')), 'status'), f('data-dl-f-kind', t('dlv.col.kind'), kindOpts(t('dlv.all')), 'kind'),
      el('span', { className: 'bc-dl-bulk' }, t('dlv.bulk'), ' ',
        choice('data-dl-bulk-party', t('dlv.bulk.party'), [['@', t('dlv.bulk.party')], ...partyOpts(t('dlv.none')).map(([v, x]) => [v === '' ? '' : v, x])], '@', (v) => { if (v !== '@') bulk('party', v); }),
        choice('data-dl-bulk-stage', t('dlv.bulk.stage'), [['@', t('dlv.bulk.stage')], ...stageOpts(t('dlv.none'))], '@', (v) => { if (v !== '@') bulk('stage', v); }),
        choice('data-dl-bulk-status', t('dlv.bulk.status'), [['@', t('dlv.bulk.status')], ...statusOpts()], '@', (v) => { if (v !== '@') bulk('status', v); })));
    const nt = field('bc-dl-newtitle', 'data-dl-newtitle', { type: 'text', maxLength: LIMITS.name, placeholder: t('dlv.new.ph'), 'aria-label': t('dlv.new') });
    const nk = choice('data-dl-newkind', t('dlv.col.kind'), kindOpts(), 'document', () => {});
    nt.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addRow(nt, nk); } });
    const empty = !data.deliverables.length ? el('p', { className: 'bc-muted', 'data-dl-empty': '' }, t('dlv.empty')) : (!rows.length ? el('p', { className: 'bc-muted', 'data-dl-nonematch': '' }, t('dlv.nomatch')) : null);
    return [bar, empty, el('div', { className: 'bc-dl-scroll' }, el('table', { className: 'bc-dl-table', 'data-dl-table': '' }, el('thead', {}, head), el('tbody', {}, ...trs))),
      el('div', { className: 'bc-pi-add' }, nt, nk, btn('data-dl-add', t('dlv.add'), () => addRow(nt, nk)))];
  }

  function matrixView(now, live) {
    const by = view === 'party' ? 'party' : 'stage';
    const m = matrix(data, parties, { by, group, today: now });
    const cols = [...m.cols, ...(m.colTotals[''].n ? [{ id: '', name: t('dlv.none') }] : [])];
    const pct = (x) => x.n + ' · ' + m.share(x) + '%';
    const gname = (g) => (group === 'kind' ? t('dlv.kind.' + g.id) : g.name || t('dlv.none'));
    const head = el('tr', {}, el('th', { scope: 'col', className: 'bc-dl-first' }, t('dlv.col.title')), ...cols.map((c) => el('th', { scope: 'col', 'data-dl-col': c.id }, c.name)), el('th', { scope: 'col' }, t('dlv.total.col')));
    const trs = [];
    for (const g of m.groups) {
      trs.push(el('tr', { className: 'bc-dl-grow', 'data-dl-group-row': g.id }, el('th', { scope: 'rowgroup', className: 'bc-dl-first' }, gname(g)),
        ...cols.map((c) => el('td', { 'data-dl-total': 'group-col', 'data-col': c.id }, g.perCol[c.id].n ? pct(g.perCol[c.id]) : '')), el('td', { 'data-dl-total': 'group' }, pct(g.total))));
      for (const r of g.rows) {
        const lv = live(r.d);
        trs.push(el('tr', { className: 'bc-dl-trow' + (r.late ? ' is-late' : ''), 'data-dl-row': r.d.id, ...(r.late ? { 'data-late': '' } : {}) },
          el('th', { scope: 'row', className: 'bc-dl-first' }, lv.label, lv.removed ? el('span', { className: 'bc-dl-flag' }, ' ' + t(r.d.kind === 'sheet' ? 'dlv.removed' : 'dlv.removed.sched')) : null),
          ...cols.map((c) => {
            const here = c.id === r.col;
            const b = el('button', { type: 'button', className: 'bc-dl-cellbtn' + (here ? ' is-here' : ''), 'data-dl-cell': '', 'data-id': r.d.id, 'data-col': c.id, ...(here ? { 'data-status': r.d.status } : {}),
              'aria-label': here ? t('dlv.cell.here', { title: lv.label, col: c.name || t('dlv.none'), status: sayStatus(t, r.d.status) }) : t('dlv.cell.move', { title: lv.label, col: c.name || t('dlv.none') }), onClick: () => { if (!here) commit(moveTo(data, r.d.id, by, c.id), t('dlv.verb.move'), null, '[data-dl-cell][data-id="' + r.d.id + '"][data-col="' + c.id + '"]'); } }, here ? MARK[r.d.status] + (r.late ? '!' : '') : '');
            return el('td', { className: 'bc-dl-cell' }, b);
          }), el('td', {}, sayStatus(t, r.d.status))));
      }
    }
    trs.push(el('tr', { className: 'bc-dl-trow bc-dl-foot', 'data-dl-foot': '' }, el('th', { scope: 'row', className: 'bc-dl-first' }, t('dlv.total.col')),
      ...cols.map((c) => el('td', { 'data-dl-total': 'col', 'data-col': c.id }, m.colTotals[c.id].n ? pct(m.colTotals[c.id]) : '')), el('td', { 'data-dl-total': 'all' }, pct(m.total))));
    const key = el('p', { className: 'bc-muted', 'data-dl-key': '' }, t('dlv.key', { marks: STATUSES.map((s) => MARK[s] + ' ' + sayStatus(t, s)).join(' · ') }));
    const g = choice('data-dl-group', t('dlv.group'), [['kind', t('dlv.group.kind')], ['party', t('dlv.group.party')], ['stage', t('dlv.group.stage')]], group, (v) => { group = v; render(); });
    return [el('div', { className: 'bc-dl-bar' }, el('label', { className: 'bc-dl-flt' }, el('span', {}, t('dlv.group') + ' '), g)),
      data.deliverables.length ? null : el('p', { className: 'bc-muted', 'data-dl-empty': '' }, t('dlv.empty')),
      el('div', { className: 'bc-dl-scroll' }, el('table', { className: 'bc-dl-table bc-dl-matrix', 'data-dl-matrix': by }, el('thead', {}, head), el('tbody', {}, ...trs))), key];
  }

  function setsLists() {
    const pe = parties.map((p) => bytext(field('bc-dl-pn', 'data-dl-party-name', { type: 'text', value: p.name, maxLength: LIMITS.name, 'aria-label': t('dlv.party.name') + ': ' + p.name, 'data-id': p.id }), (v) => renameParty(p.id, v)));
    const np = field('bc-dl-np', 'data-dl-newparty-in', { type: 'text', maxLength: LIMITS.name, placeholder: t('dlv.newparty.ph'), 'aria-label': t('dlv.newparty') });
    np.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addParty(np); } });
    const se = data.stages.map((s) => {
      const dt = field('bc-dl-sd', 'data-dl-stage-date', { type: 'date', value: s.date || '', 'aria-label': t('dlv.stage.date') + ': ' + s.name }); dt.addEventListener('change', () => editStage(s.id, 'date', dt.value));
      return el('span', { className: 'bc-dl-item', 'data-dl-stage-item': s.id }, bytext(field('bc-dl-sn', 'data-dl-stage-name', { type: 'text', value: s.name, maxLength: LIMITS.name, 'aria-label': t('dlv.stage.name') + ': ' + s.name, 'data-id': s.id }), (v) => editStage(s.id, 'name', v)), dt,
        btn('data-dl-stage-del', '✕', () => delStage(s.id), 'btn-line btn-sm-cc bc-dl-ib'));
    });
    const ns = field('bc-dl-ns', 'data-dl-newstage-in', { type: 'text', maxLength: LIMITS.name, placeholder: t('dlv.newstage.ph'), 'aria-label': t('dlv.newstage') });
    ns.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addStage(ns); } });
    return el('details', { className: 'bc-dl-sets', 'data-dl-sets': '' }, el('summary', {}, t('dlv.sets')),
      el('p', { className: 'bc-muted' }, t('dlv.sets.note')),
      el('div', { className: 'bc-dl-setrow' }, el('strong', {}, t('dlv.parties')), ...pe, np, btn('data-dl-addparty', t('dlv.addparty'), () => addParty(np))),
      el('div', { className: 'bc-dl-setrow' }, el('strong', {}, t('dlv.stages')), ...se, ns, btn('data-dl-addstage', t('dlv.addstage'), () => addStage(ns))));
  }

  function previewBox() {
    if (!pending) return null;
    const p = pending.preview;
    const lines = [t('dlv.csv.counts', { added: p.added, changed: p.changed, same: p.same }),
      ...(p.newParties.length ? [t('dlv.csv.newparties', { list: p.newParties.join(', ') })] : []), ...(p.newStages.length ? [t('dlv.csv.newstages', { list: p.newStages.join(', ') })] : []),
      ...pending.errors.slice(0, 6).map((e) => t(e.key, e.fill || {}))];
    const none = !p.added && !p.changed && !p.newParties.length && !p.newStages.length;
    return el('div', { className: 'bc-dl-preview', 'data-dl-preview': '', role: 'status' }, ...lines.map((x) => el('p', {}, x)),
      btn('data-dl-csv-apply', t('dlv.csv.apply'), () => applyCsv(), 'btn-plot btn-sm-cc'), btn('data-dl-csv-cancel', t('dlv.csv.cancel'), () => { pending = null; render(); }), none ? el('span', { className: 'bc-muted' }, ' ' + t('dlv.csv.nothing')) : null);
  }
  function csvPreview(text) {
    load();
    const r = readCsv(text, data, parties);
    pending = r; render();
    return { preview: r.preview, errors: r.errors };
  }
  function applyCsv() {
    if (!pending) return;
    const r = pending; pending = null;
    const partiesChanged = r.preview.newParties.length ? r.parties : null;
    if (commit(r.data, t('dlv.verb.csv'), partiesChanged)) sayText(t('dlv.csv.done', { n: r.preview.added + r.preview.changed }));
  }
  async function csvIn(file) {
    const text = await file.text();
    csvPreview(text);
  }

  function place(sheetSel, formSel) {
    const w = writer(), e = editor();
    if (!w || !e) return;
    const list = readSheets(w);
    const ref = formSel.value === 'matrix' ? 'deliverablesmatrix' : 'deliverables';
    if (!data.deliverables.length) { sayErr({ key: 'dlv.err.nothing' }); return; }
    let sheet = list.find((s) => s.id === sheetSel.value);
    const spec = sheet ? { ...sheet, views: [...sheet.views] } : { number: 'A-901', title: t('dlv.title'), paper: list[0]?.paper || 'a3', views: [] };
    if (spec.views.some((v) => v.kind === 'schedule' && v.ref === ref)) { sayText(t('dlv.place.already')); return; }
    spec.views.push({ kind: 'schedule', ref, x: 150, y: 110, ratio: 0 });
    try { e.modelChange(saveSheet(spec), { label: t('dlv.label'), verb: t('dlv.verb.place') }); } catch (err) { sayErr(err); return; }
    renderChanges(); afterEdit(); load(); render();
    sayText(t('dlv.place.done', { sheet: spec.number || spec.title }));
  }

  const lines = { count: null };
  function render() {
    if (!dlg) return;
    const now = today(), cx = ctx(), live = (d) => liveOf(d, cx);
    const sc = dlg.querySelector('.bc-dl-scrollhost'), keepY = body.querySelector('.bc-dl-scroll')?.scrollTop || 0, keepX = body.querySelector('.bc-dl-scroll')?.scrollLeft || 0;
    const isDates = view === 'dates';
    body.replaceChildren(...(isDates ? dates.view({ deliverables: data.deliverables, parties, now, seed: projectSeed(), labelOf: (d) => live(d).label }) : view === 'list' ? listView(now, live) : matrixView(now, live)).filter(Boolean));
    for (const n of dlg.querySelectorAll('[data-dl-csv], [data-dl-csvin], .bc-dl-placebar')) n.hidden = isDates;   // these three work on the list of deliverables, not on a schedule
    const n = data.deliverables.length, done = data.deliverables.filter(isDone).length, late = data.deliverables.filter((d) => isLate(d, now)).length;
    lines.count.textContent = t('dlv.count', { n, done, late });
    lines.count.classList.toggle('is-alert', late > 0);
    dlg.querySelector('[data-dl-view]').value = view;
    const setsHost = dlg.querySelector('[data-dl-sets-host]'); const open = setsHost.querySelector('details')?.open;
    setsHost.replaceChildren(setsLists()); if (open) setsHost.querySelector('details').open = true;
    const pv = dlg.querySelector('[data-dl-preview-host]'); pv.replaceChildren(...[previewBox()].filter(Boolean));
    const ps = dlg.querySelector('[data-dl-place-sheet]'), keepSheet = ps.value;
    ps.replaceChildren(el('option', { value: '' }, t('dlv.place.new')), ...readSheetsList().map((s) => el('option', { value: s.id }, ((s.number || '') + ' ' + (s.title || '')).trim()))); ps.value = [...ps.options].some((o) => o.value === keepSheet) ? keepSheet : '';
    const sb = body.querySelector('.bc-dl-scroll'); if (sb) { sb.scrollTop = keepY; sb.scrollLeft = keepX; }
    if (focusSel) { dlg.querySelector(focusSel)?.focus?.({ preventScroll: true }); focusSel = null; }
    if (!dlg.contains(document.activeElement)) dlg.querySelector('[data-dl-view]')?.focus?.({ preventScroll: true });   // a button that was pressed is gone: keep the keys (Ctrl+Z) in the dialog
    const e = editor();
    dlg.querySelector('[data-dl-undo]').disabled = !e || !(e.changes?.length > 0);
    dlg.querySelector('[data-dl-redo]').disabled = !e || !e.canRedo;
  }
  const readSheetsList = () => sheetsNow();

  function open() {
    if (!editor()) { status(t('model.needs.ifc'), true); return null; }
    if (dlg) return dlg;
    load(); view = 'list'; pending = null; picked.clear(); dates.reset();
    say = el('p', { className: 'bc-input-err', role: 'alert', 'data-dl-say': '' });
    lines.count = el('p', { className: 'bc-dl-count', role: 'status', 'data-dl-count': '' });
    const file = el('input', { type: 'file', accept: '.csv,text/csv', hidden: true, 'data-dl-csvfile': '' });
    file.addEventListener('change', () => { if (file.files?.[0]) csvIn(file.files[0]); file.value = ''; });
    const viewSel = choice('data-dl-view', t('dlv.view'), [['list', t('dlv.view.list')], ['stage', t('dlv.view.stage')], ['party', t('dlv.view.party')], ['dates', t('dlv.view.dates')]], 'list', (v) => { view = v; render(); });
    const placeSheet = el('select', { className: 'select-cc', 'data-dl-place-sheet': '', 'aria-label': t('dlv.place.sheet') });
    const placeForm = choice('data-dl-place-form', t('dlv.place.form'), [['list', t('dlv.place.list')], ['matrix', t('dlv.place.matrix')]], 'list', () => {});
    dlg = el('dialog', { className: 'bc-dialog bc-dl-dialog', 'data-dl-dialog': '', 'aria-labelledby': 'bc-dl-h' },
      el('h2', { className: 'bc-h', id: 'bc-dl-h' }, t('dlv.title')), el('p', { className: 'bc-muted' }, t('dlv.lede')),
      el('div', { className: 'bc-dl-top' }, lines.count, el('label', { className: 'bc-dl-flt' }, el('span', {}, t('dlv.view') + ' '), viewSel), btn('data-dl-fromsheets', t('dlv.fromsheets'), fromModel)),
      el('div', { 'data-dl-sets-host': '' }), body, el('div', { 'data-dl-preview-host': '' }), say, el('p', { className: 'bc-muted' }, t('dlv.note')),
      el('p', { className: 'bc-lib-actions' }, btn('data-dl-undo', t('dlv.undo'), () => undoRedo('undo')), btn('data-dl-redo', t('dlv.redo'), () => undoRedo('redo')),
        btn('data-dl-csv', t('dlv.csv.out'), () => download('deliverables.csv', new TextEncoder().encode(listCsv(data, parties)), 'text/csv')),   // i18n-ignore: a file name
        btn('data-dl-csvin', t('dlv.csv.in'), () => file.click()), file,
        el('span', { className: 'bc-dl-placebar' }, el('span', {}, t('dlv.place') + ' '), placeSheet, placeForm, btn('data-dl-place', t('dlv.place.go'), () => place(placeSheet, placeForm))),
        el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-dl-close': '', onClick: () => dlg.close() }, t('dlv.close'))));
    dlg.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k !== 'z' && k !== 'y') return;
      const tg = e.target;
      if (tg instanceof HTMLInputElement && (tg.type === 'text') && tg.value !== (tg.getAttribute('value') ?? '') && tg.dataset.dlOrig !== undefined && tg.value !== tg.dataset.dlOrig) return;
      e.preventDefault(); e.stopPropagation();
      undoRedo(k === 'y' || e.shiftKey ? 'redo' : 'undo');
    });
    dlg.addEventListener('focusin', (e) => { if (e.target instanceof HTMLInputElement && e.target.type === 'text') e.target.dataset.dlOrig = e.target.value; });
    dlg.addEventListener('close', () => { dlg.remove(); dlg = null; });
    document.body.append(dlg);
    render();
    dlg.showModal();
    return dlg;
  }
  return { open, read, csvPreview, setView: (v) => { view = v; render(); }, datesPrintHtml: (which) => dates.printHtml(which), setDatesPrintHook: (fn) => dates.setPrintHook(fn) };
}
