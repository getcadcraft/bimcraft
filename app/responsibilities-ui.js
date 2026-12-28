/* SPDX-License-Identifier: Apache-2.0 */
/**
 * responsibilities-ui.js — the responsibilities table: who does, approves, is asked and is told for each task (0.14 MW.406, lane 2; the store is responsibilities.js).
 *   mountResponsibilities({ ST, el, t, status, afterEdit, renderChanges, download }) → { open(), read(), printHtml() }
 *   open()   dialog [data-rs-dialog]: a table with a sticky heading row and first column. A party is a column [data-rs-party=id] (name [data-rs-pname], role [data-rs-prole]),
 *            a heading is a row [data-rs-group=id] (name [data-rs-gname]), a task is a row [data-rs-task=id] (name [data-rs-tname]); a cell is a choice
 *            [data-rs-cell] (data-task, data-party) that takes the keys R, A, C, I (and the letters the language shows), Delete, and the arrow keys.
 *            Add: [data-rs-addparty] [data-rs-addgroup] [data-rs-addtask]; delete: [data-rs-delparty] [data-rs-delgroup] [data-rs-deltask]; move: grips [data-rs-grip]
 *            (drag) and the arrow buttons [data-rs-up] [data-rs-down] [data-rs-left] [data-rs-right]. Show [data-rs-show]; marked count [data-rs-count];
 *            starter list [data-rs-starter] (asks first: [data-rs-starter-yes] / [data-rs-starter-no]); CSV [data-rs-csv] [data-rs-csvin]; Print [data-rs-print];
 *            Undo / Redo [data-rs-undo] [data-rs-redo]. Each change is saved at once as one undo step (saveOp); Ctrl+Z / Ctrl+Y work in the dialog.
 *   Print: the browser's print of a clean page (a hidden frame) with the table and a key; printHtml() is that page's text (a test reads it).
 * No sign-in, no mail, no server call. Never sent to an assistant.
 */
import { readMyParty, writeMyParty } from './party-private.js';   // MW.1639
import { tw } from './party-words.js';
import { ModelWriter } from './model-write.js';
import { readResponsibilities, saveOp, tableCsv, readTableCsv, starterTable, issues, filterByParty, newId, cleanTable, LETTERS, LIMITS } from './responsibilities.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function mountResponsibilities({ ST, el, t, status, afterEdit = () => {}, renderChanges = () => {}, download }) {
  const editor = () => (ST.mode === 'ifc' && ST.model && ST.editor?.mid != null ? ST.editor : null);
  const writer = () => { const e = editor(); return e ? new ModelWriter(e.W, e.api, e.mid) : null; };
  const read = () => { const w = writer(); return w ? readResponsibilities(w) : { parties: [], groups: [] }; };
  const letter = (L) => t('resp.letter.' + L.toLowerCase());
  const word = (L) => t('resp.word.' + L.toLowerCase());

  let dlg = null, tb = { parties: [], groups: [] }, say = null, focusSel = null, show = '';
  const sayText = (s) => { if (say) say.replaceChildren(String(s || '')); };
  const sayErr = (e) => sayText(e?.key ? t(e.key, e.fill || {}) : String(e?.message || e));
  const hook = { print: null };

  /** Save `next` as one undo step; the table then shows what the model holds. */
  function commit(next, verb) {
    const e = editor();
    if (!e) { status(t('model.needs.ifc'), true); return false; }
    try { e.modelChange(saveOp(next), { label: t('resp.label'), verb }); }
    catch (err) { sayErr(err); tb = read(); render(); return false; }
    renderChanges(); afterEdit();
    tb = read();
    sayText('');
    render();
    return true;
  }
  const copy = () => JSON.parse(JSON.stringify(tb));
  const findTask = (c, id) => { for (const g of c.groups) { const i = g.tasks.findIndex((k) => k.id === id); if (i >= 0) return { g, i, k: g.tasks[i] }; } return null; };
  const taskCount = (c) => c.groups.reduce((n, g) => n + g.tasks.length, 0);
  const move = (arr, from, to) => { if (from < 0 || to < 0 || to >= arr.length || from === to) return false; const [x] = arr.splice(from, 1); arr.splice(to, 0, x); return true; };

  // ---- the changes
  function setCell(taskId, partyId, L) {
    const c = copy(), at = findTask(c, taskId);
    if (!at) return;
    if ((at.k.cells[partyId] || '') === (L || '')) return;
    if (L) at.k.cells[partyId] = L; else delete at.k.cells[partyId];
    focusSel = '[data-rs-cell][data-task="' + taskId + '"][data-party="' + partyId + '"]';
    commit(c, t('resp.verb.set'));
  }
  function addParty(input) {
    const n = input.value.trim();
    if (!n) { sayErr({ key: 'resp.err.partyname' }); return; }
    if (tb.parties.some((p) => p.name.toLowerCase() === n.toLowerCase())) { sayErr({ key: 'resp.err.partydup', fill: { name: n } }); return; }
    if (tb.parties.length >= LIMITS.parties) { sayErr({ key: 'resp.err.toomanyparties', fill: { n: LIMITS.parties } }); return; }
    const c = copy(); const id = newId(c.parties, 'p');
    c.parties.push({ id, name: n, role: '' });
    focusSel = '[data-rs-newparty]';
    if (commit(c, t('resp.verb.add'))) input.value = '';
  }
  function addGroup(input) {
    const n = input.value.trim();
    if (!n) { sayErr({ key: 'resp.err.groupname' }); return; }
    const c = copy(); c.groups.push({ id: newId(c.groups, 'g'), name: n, tasks: [] });
    focusSel = '[data-rs-newgroup]';
    commit(c, t('resp.verb.add'));
  }
  function addTask(gid, input) {
    const n = input.value.trim();
    if (!n) { sayErr({ key: 'resp.err.taskname', fill: { group: c0(gid) } }); return; }
    if (taskCount(tb) >= LIMITS.tasks) { sayErr({ key: 'resp.err.toomanytasks', fill: { n: LIMITS.tasks } }); return; }
    const c = copy(), g = c.groups.find((x) => x.id === gid);
    if (!g) return;
    const all = c.groups.flatMap((x) => x.tasks); let m = all.length + 1; while (all.some((k) => k.id === 't' + m)) m++;
    g.tasks.push({ id: 't' + m, name: n, note: '', cells: {} });
    focusSel = '[data-rs-group-new="' + gid + '"] [data-rs-newtask]';
    commit(c, t('resp.verb.add'));
  }
  const c0 = (gid) => tb.groups.find((g) => g.id === gid)?.name || '';
  function rename(kind, id, value) {
    const c = copy(); const n = value.trim();
    if (kind === 'party') {
      const p = c.parties.find((x) => x.id === id);
      if (!p) return;
      if (!n) { sayErr({ key: 'resp.err.partyname' }); render(); return; }
      if (c.parties.some((x) => x.id !== id && x.name.toLowerCase() === n.toLowerCase())) { sayErr({ key: 'resp.err.partydup', fill: { name: n } }); render(); return; }
      p.name = n; focusSel = '[data-rs-party="' + id + '"] [data-rs-pname]';
    } else if (kind === 'role') {
      const p = c.parties.find((x) => x.id === id); if (!p) return; p.role = value; focusSel = '[data-rs-party="' + id + '"] [data-rs-prole]';
    } else if (kind === 'group') {
      const g = c.groups.find((x) => x.id === id); if (!g) return;
      if (!n) { sayErr({ key: 'resp.err.groupname' }); render(); return; }
      g.name = n; focusSel = '[data-rs-group="' + id + '"] [data-rs-gname]';
    } else {
      const at = findTask(c, id); if (!at) return;
      if (!n) { sayErr({ key: 'resp.err.taskname', fill: { group: at.g.name } }); render(); return; }
      at.k.name = n; focusSel = '[data-rs-task="' + id + '"] [data-rs-tname]';
    }
    commit(c, t('resp.verb.rename'));
  }
  function remove(kind, id) {
    const c = copy();
    if (kind === 'party') { c.parties = c.parties.filter((p) => p.id !== id); for (const g of c.groups) for (const k of g.tasks) delete k.cells[id]; if (show === id) show = ''; }
    else if (kind === 'group') c.groups = c.groups.filter((g) => g.id !== id);
    else { const at = findTask(c, id); if (!at) return; at.g.tasks.splice(at.i, 1); }
    commit(c, t('resp.verb.del'));
  }
  /** Move a task (to a heading, before another task or at the start), a heading (before another) or a party (before another). `d` = a step instead of a place. */
  function moveItem(kind, id, { beforeTask = null, toGroup = null, beforeId = null, d = 0 } = {}) {
    const c = copy();
    if (kind === 'task') {
      const at = findTask(c, id); if (!at) return;
      if (d) { const j = at.i + d; if (j < 0 || j >= at.g.tasks.length) return; move(at.g.tasks, at.i, j); }
      else {
        const [k] = at.g.tasks.splice(at.i, 1);
        let g = toGroup ? c.groups.find((x) => x.id === toGroup) : null, idx = 0;
        if (beforeTask) { const to = findTask(c, beforeTask); if (!to) return; g = to.g; idx = to.i; }
        if (!g) return;
        if (!toGroup && !beforeTask) return;
        g.tasks.splice(idx, 0, k);
      }
      focusSel = '[data-rs-task="' + id + '"] [data-rs-grip]';
    } else if (kind === 'group') {
      const i = c.groups.findIndex((g) => g.id === id); if (i < 0) return;
      const j = d ? i + d : c.groups.findIndex((g) => g.id === beforeId);
      if (j < 0 || !move(c.groups, i, j)) return;
      focusSel = '[data-rs-group="' + id + '"] [data-rs-grip]';
    } else {
      const i = c.parties.findIndex((p) => p.id === id); if (i < 0) return;
      const j = d ? i + d : c.parties.findIndex((p) => p.id === beforeId);
      if (j < 0 || !move(c.parties, i, j)) return;
      focusSel = '[data-rs-party="' + id + '"] [data-rs-grip]';
    }
    commit(c, t('resp.verb.move'));
  }

  // ---- the table
  function cellChoice(k, p, ri) {
    const L = k.cells[p.id] || '';
    const sel = el('select', { className: 'select-cc bc-rs-cell', 'data-rs-cell': '', 'data-task': k.id, 'data-party': p.id, 'data-letter': L,
      title: t('resp.cell.keys'), 'aria-label': t('resp.cell', { task: k.name, party: p.name, value: L ? word(L) : t('resp.word.none') }) },
      el('option', { value: '' }, ''), ...LETTERS.map((x) => el('option', { value: x }, letter(x) + ' · ' + word(x))));
    sel.value = L;
    sel.addEventListener('change', () => setCell(k.id, p.id, sel.value));
    sel.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key;
      const hit = key.length === 1 ? LETTERS.find((x) => x === key.toUpperCase() || letter(x).toUpperCase() === key.toUpperCase()) : null;
      if (hit) { e.preventDefault(); setCell(k.id, p.id, hit); return; }
      if (key === 'Delete' || key === 'Backspace') { e.preventDefault(); setCell(k.id, p.id, ''); return; }
      const arrows = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[key];
      if (!arrows) return;
      e.preventDefault();
      const rows = [...body.querySelectorAll('tr[data-rs-task]')];
      const r = rows.findIndex((x) => x.getAttribute('data-rs-task') === k.id);
      const cells = (row) => [...(row?.querySelectorAll('[data-rs-cell]') || [])];
      const c = cells(rows[r]).indexOf(sel);
      const tr = rows[r + arrows[0]];
      const target = arrows[0] ? cells(tr)[c] : cells(rows[r])[c + arrows[1]];
      target?.focus();
    });
    return sel;
  }
  const iconBtn = (attr, label, glyph, fn, off, extra = {}) => el('button', { type: 'button', className: 'btn-line btn-sm-cc bc-rs-btn', [attr]: '', title: label, 'aria-label': label, disabled: off ? '' : null, onClick: fn, ...extra }, glyph);
  const grip = (kind, id) => {
    const g = el('span', { className: 'bc-rs-grip', 'data-rs-grip': '', draggable: 'true', title: t('resp.grip.title'), 'aria-hidden': 'true' }, '⠿');
    g.addEventListener('dragstart', (e) => { e.dataTransfer?.setData('text/x-cadcraft-rs', kind + ':' + id); e.dataTransfer?.setData('text/plain', kind + ':' + id); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; });
    return g;
  };
  const dropOn = (node, accept, fn) => {
    node.addEventListener('dragover', (e) => { if (accept(e)) { e.preventDefault(); node.classList.add('is-over'); } });
    node.addEventListener('dragleave', () => node.classList.remove('is-over'));
    node.addEventListener('drop', (e) => { node.classList.remove('is-over'); const v = e.dataTransfer?.getData('text/x-cadcraft-rs') || ''; if (!v) return; e.preventDefault(); e.stopPropagation(); const [kind, id] = v.split(':'); fn(kind, id); });
  };
  const isKind = (...kinds) => (e) => { const ty = [...(e.dataTransfer?.types || [])]; return ty.includes('text/x-cadcraft-rs') || ty.includes('text/plain') ? true : kinds.length === 0; };
  const bytext = (input, fn) => { input.addEventListener('change', () => fn(input.value)); input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } }); return input; };
  const textBox = (cls, attr, value, label, max, extra = {}) => el('input', { type: 'text', className: 'bc-input ' + cls, [attr]: '', value, maxLength: max, 'aria-label': label, autocomplete: 'off', ...extra });

  const body = el('tbody', { 'data-rs-body': '' });
  const headRow = el('tr', {});
  const thead = el('thead', {}, headRow);
  const grid = el('table', { className: 'bc-rs-table', 'data-rs-table': '' }, thead, body);

  function render() {
    if (!dlg) return;
    const sc = dlg.querySelector('.bc-rs-scroll'), keepY = sc?.scrollTop || 0, keepX = sc?.scrollLeft || 0;
    const marks = issues(tb), markOf = new Map(marks.map((m) => [m.task, m.kinds]));
    const view = show && tb.parties.some((p) => p.id === show) ? filterByParty(tb, show) : tb;
    // heading row: the first column, then one column a party
    const first = el('th', { scope: 'col', className: 'bc-rs-first' }, t('resp.col.task'));
    headRow.replaceChildren(first, ...tb.parties.map((p, i) => {
      const th = el('th', { scope: 'col', className: 'bc-rs-party', 'data-rs-party': p.id });
      const nm = bytext(textBox('bc-rs-pname', 'data-rs-pname', p.name, t('resp.party.name') + ': ' + p.name, LIMITS.name), (v) => rename('party', p.id, v));
      const rl = bytext(textBox('bc-rs-prole', 'data-rs-prole', p.role || '', t('resp.party.role') + ': ' + p.name, LIMITS.name, { placeholder: t('resp.party.role.ph') }), (v) => rename('role', p.id, v));
      th.append(el('div', { className: 'bc-rs-pbar' }, grip('party', p.id), iconBtn('data-rs-left', t('resp.left') + ': ' + p.name, '←', () => moveItem('party', p.id, { d: -1 }), i === 0),
        iconBtn('data-rs-right', t('resp.right') + ': ' + p.name, '→', () => moveItem('party', p.id, { d: 1 }), i === tb.parties.length - 1),
        iconBtn('data-rs-delparty', t('resp.del.party') + ': ' + p.name, '✕', () => remove('party', p.id))), nm, rl);
      dropOn(th, isKind(), (kind, id) => { if (kind === 'party' && id !== p.id) moveItem('party', id, { beforeId: p.id }); });
      return th;
    }));
    const rows = [];
    const ncol = tb.parties.length;
    for (const [gi, g] of view.groups.entries()) {
      const real = tb.groups.findIndex((x) => x.id === g.id);
      const gh = el('tr', { className: 'bc-rs-grow', 'data-rs-group': g.id });
      const gn = bytext(textBox('bc-rs-gname', 'data-rs-gname', g.name, t('resp.group.name') + ': ' + g.name, LIMITS.name), (v) => rename('group', g.id, v));
      gh.append(el('th', { scope: 'rowgroup', className: 'bc-rs-first bc-rs-gfirst' }, el('div', { className: 'bc-rs-line' }, grip('group', g.id), gn,
        iconBtn('data-rs-up', t('resp.up') + ': ' + g.name, '↑', () => moveItem('group', g.id, { d: -1 }), real === 0),
        iconBtn('data-rs-down', t('resp.down') + ': ' + g.name, '↓', () => moveItem('group', g.id, { d: 1 }), real === tb.groups.length - 1),
        iconBtn('data-rs-delgroup', t('resp.del.group') + ': ' + g.name, '✕', () => remove('group', g.id)))),
        el('td', { colspan: Math.max(1, ncol), className: 'bc-rs-gfill' }));
      dropOn(gh, isKind(), (kind, id) => { if (kind === 'group' && id !== g.id) moveItem('group', id, { beforeId: g.id }); else if (kind === 'task') moveItem('task', id, { toGroup: g.id }); });
      rows.push(gh);
      for (const k of g.tasks) {
        const r = el('tr', { className: 'bc-rs-trow' + (markOf.has(k.id) ? ' is-marked' : ''), 'data-rs-task': k.id });
        const kinds = markOf.get(k.id) || [];
        const tn = bytext(textBox('bc-rs-tname', 'data-rs-tname', k.name, t('resp.task.name') + ': ' + k.name, LIMITS.name), (v) => rename('task', k.id, v));
        const idx = g.tasks.indexOf(k);
        r.append(el('th', { scope: 'row', className: 'bc-rs-first' }, el('div', { className: 'bc-rs-line' }, grip('task', k.id), tn,
          iconBtn('data-rs-up', t('resp.up') + ': ' + k.name, '↑', () => moveItem('task', k.id, { d: -1 }), idx === 0 || view !== tb),
          iconBtn('data-rs-down', t('resp.down') + ': ' + k.name, '↓', () => moveItem('task', k.id, { d: 1 }), idx === g.tasks.length - 1 || view !== tb),
          iconBtn('data-rs-deltask', t('resp.del.task') + ': ' + k.name, '✕', () => remove('task', k.id))),
          kinds.length ? el('div', { className: 'bc-rs-mark', 'data-rs-mark': kinds.join(' ') }, kinds.map((x) => t('resp.issue.' + x.toLowerCase())).join('; ')) : null),
          ...tb.parties.map((p) => el('td', { className: 'bc-rs-td' }, cellChoice(k, p))));
        dropOn(r, isKind(), (kind, id) => { if (kind === 'task' && id !== k.id) moveItem('task', id, { beforeTask: k.id }); });
        rows.push(r);
      }
      // a new task at the end of the heading
      const nt = el('input', { type: 'text', className: 'bc-input bc-rs-newtask', 'data-rs-newtask': '', maxLength: LIMITS.name, placeholder: t('resp.newtask.ph'), 'aria-label': t('resp.newtask', { group: g.name }), autocomplete: 'off' });
      const doAdd = () => addTask(g.id, nt);
      nt.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doAdd(); } });
      const nr = el('tr', { className: 'bc-rs-nrow', 'data-rs-group-new': g.id }, el('th', { scope: 'row', className: 'bc-rs-first' }, el('div', { className: 'bc-rs-line' }, nt, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-rs-addtask': '', onClick: doAdd }, t('resp.addtask')))), el('td', { colspan: Math.max(1, ncol) }));
      dropOn(nr, isKind(), (kind, id) => { if (kind === 'task') moveItem('task', id, { toGroup: g.id, beforeTask: null }); });
      rows.push(nr);
    }
    body.replaceChildren(...rows);
    // the lines above and below
    const empty = dlg.querySelector('[data-rs-empty]');
    empty.hidden = taskCount(tb) > 0 || tb.parties.length > 0;
    const cnt = dlg.querySelector('[data-rs-count]');
    cnt.textContent = t('resp.marked', { n: marks.length });
    {   // MW.1639: which party this computer works for (kept here, never in the file)
      const slot = dlg.querySelector('[data-party-mineslot]'), w = writer(), mine = w ? readMyParty(w) : '';
      const sel = el('select', { className: 'select-cc', 'data-party-mine': '', title: tw('party.mine.title') }, el('option', { value: '' }, tw('party.mine.none')), ...tb.parties.map((x) => el('option', { value: x.id }, x.name)));
      sel.value = mine;
      sel.addEventListener('change', () => { writeMyParty(writer(), sel.value); afterEdit(); });
      slot.replaceChildren(...(tb.parties.length ? [el('label', {}, el('span', {}, tw('party.mine') + ' '), sel)] : []));
    }
    cnt.classList.toggle('is-alert', marks.length > 0);
    const none = dlg.querySelector('[data-rs-showempty]');
    const p = tb.parties.find((x) => x.id === show);
    none.hidden = !(p && view.groups.length === 0);
    if (p) none.textContent = t('resp.show.none', { party: p.name });
    const sh = dlg.querySelector('[data-rs-show]');
    sh.replaceChildren(el('option', { value: '' }, t('resp.show.all')), ...tb.parties.map((x) => el('option', { value: x.id }, x.name)));
    sh.value = tb.parties.some((x) => x.id === show) ? show : '';
    grid.hidden = !tb.parties.length && !tb.groups.length;
    if (sc) { sc.scrollTop = keepY; sc.scrollLeft = keepX; }
    if (focusSel) { dlg.querySelector(focusSel)?.focus?.({ preventScroll: true }); focusSel = null; }
    const e = editor();
    dlg.querySelector('[data-rs-undo]').disabled = !e || !(e.changes?.length > 0);
    dlg.querySelector('[data-rs-redo]').disabled = !e || !e.canRedo;
  }

  function undoRedo(which) {
    const e = editor();
    if (!e) return;
    try { which === 'undo' ? e.undo() : e.redo(); } catch (err) { sayErr(err); return; }
    renderChanges(); afterEdit();
    tb = read();
    render();
  }

  function loadStarter() {
    const next = starterTable((k) => t(k), tb);
    commit(next, t('resp.verb.starter'));
  }
  function askStarter() {
    if (!tb.groups.length) { loadStarter(); return; }
    say.replaceChildren(t('resp.starter.ask') + ' ',
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-rs-starter-yes': '', onClick: () => { sayText(''); loadStarter(); } }, t('resp.starter.yes')), ' ',
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-rs-starter-no': '', onClick: () => sayText('') }, t('resp.starter.no')));
    say.querySelector('[data-rs-starter-no]').focus();
  }

  function csvIn(file) {
    file.text().then((text) => {
      const r = readTableCsv(text, tb);
      const list = r.errors.slice(0, 6).map((x) => t(x.key, x.fill)).join('; ') + (r.errors.length > 6 ? '…' : '');
      if (!r.changed) { sayText(r.errors.length ? (r.errors[0].key === 'resp.err.csvhead' || r.errors[0].key === 'resp.err.csvbig' ? t(r.errors[0].key) : t('resp.csv.notread', { list })) : t('resp.csv.none')); return; }
      if (commit(r.table, t('resp.verb.csv'))) sayText(t('resp.csv.done', { n: r.changed }) + (r.errors.length ? ' ' + t('resp.csv.notread', { list }) : ''));
    }).catch((e) => sayErr(e));
  }

  /** The page the browser prints: the table (as shown) and a key, and nothing of the app. */
  function printHtml() {
    const view = show && tb.parties.some((p) => p.id === show) ? filterByParty(tb, show) : tb;
    const marks = new Map(issues(tb).map((m) => [m.task, m.kinds]));
    const head = '<tr><th>' + esc(t('resp.col.task')) + '</th>' + tb.parties.map((p) => '<th>' + esc(p.name) + (p.role ? '<small>' + esc(p.role) + '</small>' : '') + '</th>').join('') + '</tr>';
    const rows = view.groups.map((g) => '<tr class="g"><th colspan="' + (tb.parties.length + 1) + '">' + esc(g.name) + '</th></tr>' + g.tasks.map((k) =>
      '<tr' + (marks.has(k.id) ? ' class="m"' : '') + '><th>' + esc(k.name) + (marks.has(k.id) ? '<small>' + esc(marks.get(k.id).map((x) => t('resp.issue.' + x.toLowerCase())).join('; ')) + '</small>' : '') + '</th>' +
      tb.parties.map((p) => '<td>' + esc(k.cells[p.id] ? letter(k.cells[p.id]) : '') + '</td>').join('') + '</tr>').join('')).join('');
    const key = LETTERS.map((L) => '<li><b>' + esc(letter(L)) + '</b> ' + esc(word(L)) + '</li>').join('');
    const name = ST.ifcName ? '<p class="n">' + esc(ST.ifcName) + '</p>' : '';
    return '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(t('resp.title')) + '</title><style>'
      + 'body{font:11pt/1.35 system-ui,sans-serif;margin:12mm;color:#000}h1{font-size:16pt;margin:0 0 2mm}.n{margin:0 0 4mm;color:#444}'
      + 'table{border-collapse:collapse;width:100%}th,td{border:1px solid #777;padding:1.2mm 2mm;text-align:left;vertical-align:top}td{text-align:center;width:1%;white-space:nowrap}'
      + 'thead th{background:#eee}th small{display:block;font-weight:400;color:#444}tr.g th{background:#ddd}tr.m th small{color:#000;font-weight:700}tr{break-inside:avoid}'
      + 'h2{font-size:12pt;margin:6mm 0 1mm}ul{list-style:none;padding:0;margin:0;display:flex;gap:6mm;flex-wrap:wrap}li b{display:inline-block;min-width:6mm;border:1px solid #777;text-align:center;margin-right:1.5mm}'
      + '</style></head><body><h1>' + esc(t('resp.title')) + '</h1>' + name
      + (view.groups.length ? '<table><thead>' + head + '</thead><tbody>' + rows + '</tbody></table>' : '<p>' + esc(t('resp.print.empty')) + '</p>')
      + '<h2>' + esc(t('resp.print.key')) + '</h2><ul>' + key + '</ul></body></html>';
  }
  function print() {
    const html = printHtml();
    if (hook.print) { hook.print(html); return; }
    const f = el('iframe', { className: 'bc-rs-printframe', title: t('resp.print'), 'aria-hidden': 'true', tabindex: '-1' });
    f.style.cssText = 'position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0;visibility:hidden';
    f.addEventListener('load', () => {
      const w = f.contentWindow;
      const done = () => setTimeout(() => f.remove(), 500);
      w.addEventListener('afterprint', done);
      w.focus(); w.print();
      setTimeout(done, 60000);
    }, { once: true });
    f.srcdoc = html;
    document.body.append(f);
  }

  function open() {
    if (!editor()) { status(t('model.needs.ifc'), true); return null; }
    if (dlg) return dlg;
    tb = read(); show = '';
    say = el('p', { className: 'bc-input-err', role: 'alert', 'data-rs-say': '' });
    const np = el('input', { type: 'text', className: 'bc-input', 'data-rs-newparty': '', maxLength: LIMITS.name, placeholder: t('resp.newparty.ph'), 'aria-label': t('resp.newparty'), autocomplete: 'off' });
    np.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addParty(np); } });
    const ng = el('input', { type: 'text', className: 'bc-input', 'data-rs-newgroup': '', maxLength: LIMITS.name, placeholder: t('resp.newgroup.ph'), 'aria-label': t('resp.newgroup'), autocomplete: 'off' });
    ng.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addGroup(ng); } });
    const file = el('input', { type: 'file', accept: '.csv,text/csv', hidden: true, 'data-rs-csvfile': '' });
    file.addEventListener('change', () => { if (file.files?.[0]) csvIn(file.files[0]); file.value = ''; });
    const b = (attr, label, fn, cls = 'btn-line btn-sm-cc') => el('button', { type: 'button', className: cls, [attr]: '', onClick: fn }, label);
    const showSel = el('select', { className: 'select-cc', 'data-rs-show': '', 'aria-label': t('resp.show') });
    showSel.addEventListener('change', () => { show = showSel.value; render(); });
    dlg = el('dialog', { className: 'bc-dialog bc-rs-dialog', 'data-rs-dialog': '', 'aria-labelledby': 'bc-rs-h' },
      el('h2', { className: 'bc-h', id: 'bc-rs-h' }, t('resp.title')), el('p', { className: 'bc-muted' }, t('resp.lede')),
      el('div', { className: 'bc-rs-top' },
        el('p', { className: 'bc-rs-count', role: 'status', 'data-rs-count': '' }),
        el('label', { className: 'bc-rs-showlbl' }, el('span', {}, t('resp.show') + ' '), showSel)),
      el('p', { 'data-party-mineslot': '' }),
      el('p', { className: 'bc-muted', 'data-rs-empty': '' }, t('resp.empty')),
      el('p', { className: 'bc-muted', 'data-rs-showempty': '', hidden: true }),
      el('div', { className: 'bc-rs-scroll' }, grid),
      el('div', { className: 'bc-pi-add' }, np, b('data-rs-addparty', t('resp.addparty'), () => addParty(np)), ng, b('data-rs-addgroup', t('resp.addgroup'), () => addGroup(ng))),
      say, el('p', { className: 'bc-muted' }, t('resp.note')),
      el('p', { className: 'bc-lib-actions' }, b('data-rs-undo', t('resp.undo'), () => undoRedo('undo')), b('data-rs-redo', t('resp.redo'), () => undoRedo('redo')),
        b('data-rs-starter', t('resp.starter'), askStarter),
        b('data-rs-csv', t('resp.csv.out'), () => download('responsibilities.csv', new TextEncoder().encode(tableCsv(tb)), 'text/csv')),   // i18n-ignore: a file name
        b('data-rs-csvin', t('resp.csv.in'), () => file.click()), file,
        b('data-rs-print', t('resp.print'), print),
        el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-rs-close': '', onClick: () => dlg.close() }, t('resp.close'))));
    // Ctrl+Z / Ctrl+Y undo and redo the table's own changes; in a box with text not yet saved the browser's own undo stays
    dlg.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k !== 'z' && k !== 'y') return;
      const tg = e.target;
      if (tg instanceof HTMLInputElement && tg.type === 'text' && tg.value !== (tg.getAttribute('value') ?? '') && tg.dataset.rsOrig !== undefined && tg.value !== tg.dataset.rsOrig) return;
      e.preventDefault(); e.stopPropagation();
      undoRedo(k === 'y' || e.shiftKey ? 'redo' : 'undo');
    });
    dlg.addEventListener('focusin', (e) => { if (e.target instanceof HTMLInputElement && e.target.type === 'text') e.target.dataset.rsOrig = e.target.value; });
    dlg.addEventListener('close', () => { dlg.remove(); dlg = null; });
    document.body.append(dlg);
    render();
    dlg.showModal();
    return dlg;
  }
  return { open, read, printHtml, setPrintHook: (fn) => { hook.print = fn; }, clean: cleanTable };
}
