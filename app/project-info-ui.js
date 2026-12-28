/* SPDX-License-Identifier: Apache-2.0 */
/**
 * project-info-ui.js — File › Project information: the form for the project's fields and groups (0.13 MW.83, lane 2; the store is project-info.js).
 *   mountProjectInfo({ ST, el, t, status, afterEdit, renderChanges, download }) → { open(), read() }
 *   open()   dialog [data-pi-dialog]: one block a group [data-pi-group=id] with its fields [data-pi-field=key] (value [data-pi-value], name [data-pi-fname],
 *            kind [data-pi-kind]); each change is saved at once, one undo step each (saveInfoOp). Move up [data-pi-up] / Move down [data-pi-down] /
 *            Move to another group [data-pi-moveto] on a field, [data-pi-gup] / [data-pi-gdown] on a group; the same by dragging a field's grip
 *            [data-pi-grip]. Add a field [data-pi-addfield] / a group [data-pi-addgroup], delete [data-pi-del] / [data-pi-gdel], CSV out [data-pi-csv]
 *            and in [data-pi-csvin], Undo [data-pi-undo] / Redo [data-pi-redo].
 *   Documents: the document field {{project <key>}} prints a field's value (doc-fields.js); title blocks and schedule headings take theirs through
 *   project-info.js infoMap (rsu-sheets.js, schedule-layouts-ui.js).
 * Never sent to an assistant: nothing here, and nothing agents.js reads, includes project information (bimcraft-test project-info-test.mjs checks it).
 */
import { readMyParty, partyName } from './party-private.js';   // MW.1639
import { tw } from './party-words.js';
import { ModelWriter } from './model-write.js';
import { readProjectInfo, saveInfoOp, infoCsv, readInfoCsv, newKey, newGroupId, infoText, codesText, KINDS, LIMITS, CODE_LIMITS } from './project-info.js';
import { registerDocField, mdEscape } from './doc-fields.js';
import { readDrawStd, COUNTRIES, cleanCountry } from './drawing-standard.js';   // MW.1687
import { dt, countryName } from './drawing-standard-words.js';

const CORE = new Set(['project.name', 'project.longname', 'project.phase']);

export function mountProjectInfo({ ST, el, t, status, afterEdit = () => {}, renderChanges = () => {}, download }) {
  const editor = () => (ST.mode === 'ifc' && ST.model && ST.editor?.mid != null ? ST.editor : null);
  const writer = () => { const e = editor(); return e ? new ModelWriter(e.W, e.api, e.mid) : null; };
  const words = () => ({ yes: t('pi.yes'), no: t('pi.no') });
  const read = () => { const w = writer(); return w ? readProjectInfo(w, { t: (k) => t(k) }) : { groups: [] }; };

  // Documents: {{project client.name}} — the value of that field (its stable key), escaped; '' for an empty field, null (not available) with no model or no such field
  registerDocField('project', (arg) => {
    const w = writer();
    if (!w) return null;
    const key = String(arg || '').trim().toLowerCase();
    const info = readProjectInfo(w, { t: (k) => t(k) });
    if (key === 'codes') return mdEscape(codesText(info.codes));
    if (!info.groups.some((g) => g.fields.some((f) => f.key === key))) return null;
    return mdEscape(infoText(info, key, words()));
  });

  let dlg = null, info = { groups: [] }, say = null, focusKey = null;
  const sayErr = (e) => { const k = e?.key; if (say) say.textContent = k ? t(k, e.fill || {}) : String(e?.message || e); };

  /** Save `next` as one undo step; the form then shows what the model holds. */
  function commit(next, verb) {
    const e = editor();
    if (!e) { status(t('model.needs.ifc'), true); return false; }
    try { e.modelChange(saveInfoOp(next), { label: t('pi.label'), verb }); }
    catch (err) { sayErr(err); info = read(); render(); return false; }
    renderChanges(); afterEdit();
    info = read();
    if (say) say.textContent = '';
    render();
    return true;
  }
  const copy = () => JSON.parse(JSON.stringify(info));
  const find = (c, key) => { for (const g of c.groups) { const i = g.fields.findIndex((f) => f.key === key); if (i >= 0) return { g, i, f: g.fields[i] }; } return null; };
  const foreignGroup = (g) => !!g.foreign;

  function moveField(key, toGroupId, toIndex, verb) {
    const c = copy(), at = find(c, key);
    if (!at) return;
    const to = c.groups.find((g) => g.id === toGroupId);
    if (!to || foreignGroup(to) || foreignGroup(at.g) || CORE.has(key)) return;
    if (to.fields.length >= LIMITS.fields) return;
    const [f] = at.g.fields.splice(at.i, 1);
    if (to.fields.some((x) => x.name.toLowerCase() === f.name.toLowerCase())) { sayErr({ key: 'pi.err.fielddup', fill: { name: f.name, group: to.name } }); return; }
    const idx = toIndex === null || toIndex === undefined ? to.fields.length : Math.max(0, Math.min(toIndex, to.fields.length));
    to.fields.splice(idx, 0, f);
    focusKey = key;
    commit(c, verb || t('pi.verb.move'));
  }
  function step(key, d) {
    const c = copy(), at = find(c, key);
    if (!at || foreignGroup(at.g) || CORE.has(key)) return;
    const j = at.i + d;
    // the Project group's three attribute fields stay first
    const floor = at.g.id === 'project' ? [...at.g.fields].filter((f) => CORE.has(f.key)).length : 0;
    if (j < floor || j >= at.g.fields.length) return;
    [at.g.fields[at.i], at.g.fields[j]] = [at.g.fields[j], at.g.fields[at.i]];
    focusKey = key;
    commit(c, t('pi.verb.move'));
  }
  function stepGroup(id, d) {
    const c = copy(), i = c.groups.findIndex((g) => g.id === id), j = i + d;
    if (i < 0 || j < 0 || j >= c.groups.length) return;
    [c.groups[i], c.groups[j]] = [c.groups[j], c.groups[i]];
    commit(c, t('pi.verb.move'));
  }

  function valueInput(g, f) {
    const common = { 'data-pi-value': '', 'aria-label': f.name };
    const put = (v) => { const c = copy(), at = find(c, f.key); if (!at) return; at.f.value = v; focusKey = f.key; commit(c, t('pi.verb.value')); };
    let inp;
    if (f.kind === 'yesno') {
      inp = el('select', { ...common, className: 'select-cc' }, el('option', { value: '' }, ''), el('option', { value: 'yes' }, t('pi.yes')), el('option', { value: 'no' }, t('pi.no')));
      inp.value = f.value === true ? 'yes' : f.value === false ? 'no' : '';
      inp.addEventListener('change', () => put(inp.value === '' ? null : inp.value === 'yes'));
      return inp;
    }
    if (f.kind === 'longtext') inp = el('textarea', { ...common, className: 'bc-input', rows: 2, maxLength: LIMITS.longtext });
    else inp = el('input', { ...common, className: 'bc-input', type: f.kind === 'date' ? 'date' : 'text', maxLength: f.kind === 'link' ? LIMITS.link : LIMITS.text, inputmode: f.kind === 'number' ? 'decimal' : null, autocomplete: 'off' });
    inp.value = f.value === null || f.value === undefined ? '' : String(f.value);
    inp.addEventListener('change', () => put(inp.value.trim() === '' ? null : inp.value));
    return inp;
  }

  function fieldRow(g, f, idx) {
    const locked = foreignGroup(g), core = CORE.has(f.key);
    const row = el('div', { className: 'bc-pi-field', 'data-pi-field': f.key, draggable: locked || core ? null : 'true' });
    const grip = el('span', { className: 'bc-pi-grip', 'data-pi-grip': '', title: t('pi.grip.title'), 'aria-hidden': 'true' }, locked || core ? '' : '⠿');
    const name = el('input', { type: 'text', className: 'bc-input bc-pi-fname', 'data-pi-fname': '', value: f.name, maxLength: LIMITS.name, 'aria-label': t('pi.fname'), disabled: locked || core ? '' : null, autocomplete: 'off' });
    name.addEventListener('change', () => { const c = copy(), at = find(c, f.key); if (!at) return; at.f.name = name.value; focusKey = f.key; commit(c, t('pi.verb.rename')); });
    const kind = el('select', { className: 'select-cc bc-pi-kind', 'data-pi-kind': '', 'aria-label': t('pi.kind'), disabled: locked || core ? '' : null }, ...KINDS.map((k) => el('option', { value: k }, t('pi.kind.' + k))));
    kind.value = f.kind;
    kind.addEventListener('change', () => { const c = copy(), at = find(c, f.key); if (!at) return; at.f.kind = kind.value; focusKey = f.key; commit(c, t('pi.verb.kind')); });
    const btn = (attr, label, glyph, fn, off) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', [attr]: '', title: label, 'aria-label': label + ': ' + f.name, disabled: off ? '' : null, onClick: fn }, glyph);
    const first = idx === 0, last = idx === g.fields.length - 1;
    const moveTo = el('select', { className: 'select-cc bc-pi-moveto', 'data-pi-moveto': '', 'aria-label': t('pi.moveto') + ': ' + f.name, disabled: locked || core ? '' : null },
      el('option', { value: '' }, t('pi.moveto')), ...info.groups.filter((x) => x.id !== g.id && !foreignGroup(x)).map((x) => el('option', { value: x.id }, x.name)));
    moveTo.addEventListener('change', () => { if (moveTo.value) moveField(f.key, moveTo.value, null, t('pi.verb.move')); });
    row.append(grip, name, kind, valueInput(g, f), el('span', { className: 'bc-pi-acts' },
      btn('data-pi-up', t('pi.up'), '↑', () => step(f.key, -1), locked || core || first),
      btn('data-pi-down', t('pi.down'), '↓', () => step(f.key, 1), locked || core || last), moveTo,
      btn('data-pi-del', t('pi.del'), '✕', () => { const c = copy(), at = find(c, f.key); if (!at) return; at.g.fields.splice(at.i, 1); commit(c, t('pi.verb.del')); }, locked || core)));
    row.addEventListener('dragstart', (e) => { e.dataTransfer?.setData('text/x-cadcraft-pi-field', f.key); e.dataTransfer?.setData('text/plain', f.key); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; row.classList.add('is-drag'); });
    row.addEventListener('dragend', () => row.classList.remove('is-drag'));
    row.addEventListener('dragover', (e) => { if (!locked) { e.preventDefault(); row.classList.add('is-over'); } });
    row.addEventListener('dragleave', () => row.classList.remove('is-over'));
    row.addEventListener('drop', (e) => {
      e.preventDefault(); e.stopPropagation(); row.classList.remove('is-over');
      const key = e.dataTransfer?.getData('text/x-cadcraft-pi-field') || e.dataTransfer?.getData('text/plain');
      if (!key || key === f.key || locked) return;
      moveField(key, g.id, idx, t('pi.verb.move'));
    });
    return row;
  }

  /** MW.1687: the project's country, typed by the person; a ticked regulation pack's country is offered while it is empty. */
  function countryRow() {
    const w = writer(), code = w ? readDrawStd(w).country : '';
    const sel = el('select', { className: 'select-cc', 'data-pi-country': '', 'aria-label': dt('model.ds.country') }, el('option', { value: '' }, dt('model.ds.country.none')),
      ...COUNTRIES.map((c) => [countryName(c), c]).sort((a, b) => a[0].localeCompare(b[0])).map(([n, c]) => el('option', { value: c }, n)));
    sel.value = code;
    const box = el('div', { className: 'bc-pi-field', 'data-pi-countryrow': '' }, el('span', { 'aria-hidden': 'true' }), el('span', {}, dt('model.ds.country')), sel);
    const set = (v) => { if (window.bimcraftDrawStd?.setCountry(v)) { sel.value = v; box.querySelector('[data-pi-countryoffer]')?.remove(); renderChanges(); afterEdit(); } };
    sel.addEventListener('change', () => set(sel.value));
    if (!code && w) regsCountry(w).then((c) => {
      if (!c || sel.value) return;
      box.append(el('span', { 'data-pi-countryoffer': c }, el('span', { className: 'bc-muted' }, dt('model.ds.country.offered', { name: countryName(c) })), ' ',
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', onClick: () => set(c) }, dt('model.ds.country.take', { name: countryName(c) }))));
    });
    return box;
  }
  async function regsCountry(w) {
    try {
      const pid = w.api.GetLineIDsWithType(w.mid, w.W.IFCPROJECT).get(0);
      const picked = JSON.parse((w.readPset(pid, 'CadCraft_Regulations') || {}).Settings || 'null')?.packs;
      if (!Array.isArray(picked) || !picked.length) return '';
      const regs = await import('./addons/regs/lib/active.js');
      let list = regs.listPacks({ all: true, local: true });
      if (!list.length) { await regs.loadPacks(); list = regs.listPacks({ all: true, local: true }); }
      for (const id of picked) { const c = cleanCountry(list.find((p) => p.id === (id?.id || id))?.jurisdiction?.country); if (c) return c; }
    } catch (e) { /* no pack to read: nothing is offered */ }
    return '';
  }

  function groupBlock(g, gi) {
    const locked = foreignGroup(g), core = g.id === 'project';
    const box = el('section', { className: 'bc-pi-group', 'data-pi-group': g.id });
    const gname = el('input', { type: 'text', className: 'bc-input bc-pi-gname', 'data-pi-gname': '', value: g.name, maxLength: LIMITS.name, 'aria-label': t('pi.gname'), disabled: locked ? '' : null, autocomplete: 'off' });
    gname.addEventListener('change', () => { const c = copy(), x = c.groups.find((y) => y.id === g.id); if (!x) return; x.name = gname.value; commit(c, t('pi.verb.rename')); });
    const gb = (attr, label, glyph, fn, off) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', [attr]: '', title: label, 'aria-label': label + ': ' + g.name, disabled: off ? '' : null, onClick: fn }, glyph);
    const head = el('div', { className: 'bc-pi-ghead' }, gname,
      gb('data-pi-gup', t('pi.gup'), '↑', () => stepGroup(g.id, -1), gi === 0),
      gb('data-pi-gdown', t('pi.gdown'), '↓', () => stepGroup(g.id, 1), gi === info.groups.length - 1),
      gb('data-pi-gdel', t('pi.gdel'), '✕', () => { const c = copy(); c.groups = c.groups.filter((y) => y.id !== g.id); commit(c, t('pi.verb.del')); }, locked || core));
    if (locked) head.append(el('span', { className: 'bc-muted' }, t('pi.foreign')));
    const list = el('div', { className: 'bc-pi-fields' }, ...g.fields.map((f, i) => fieldRow(g, f, i)));
    if (g.id === 'site') list.append(countryRow());
    list.addEventListener('dragover', (e) => { if (!locked) e.preventDefault(); });
    list.addEventListener('drop', (e) => {   // dropped on the empty part: the end of this group
      e.preventDefault();
      const key = e.dataTransfer?.getData('text/x-cadcraft-pi-field') || e.dataTransfer?.getData('text/plain');
      if (key && !locked) moveField(key, g.id, null, t('pi.verb.move'));
    });
    box.append(head, list);
    if (!locked) {
      const nm = el('input', { type: 'text', className: 'bc-input', 'data-pi-newfield': '', maxLength: LIMITS.name, placeholder: t('pi.newfield.ph'), 'aria-label': t('pi.newfield') + ': ' + g.name, autocomplete: 'off' });
      const kd = el('select', { className: 'select-cc', 'data-pi-newkind': '', 'aria-label': t('pi.kind') }, ...KINDS.map((k) => el('option', { value: k }, t('pi.kind.' + k))));
      const add = () => {
        const n = nm.value.trim();
        if (!n) { sayErr({ key: 'pi.err.fieldname', fill: { group: g.name } }); return; }
        const c = copy(), x = c.groups.find((y) => y.id === g.id);
        if (!x) return;
        const key = newKey(c, x.id, n);
        x.fields.push({ key, name: n, kind: kd.value, value: null });
        focusKey = key;
        commit(c, t('pi.verb.add'));
      };
      nm.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
      box.append(el('div', { className: 'bc-pi-add' }, nm, kd, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-pi-addfield': '', onClick: add }, t('pi.addfield'))));
    }
    return box;
  }

  // ---- MW.1259 Codes adopted: one line a code; add, remove and reorder by buttons, each change one undo step
  const CODE_COLS = [['name', 'text', CODE_LIMITS.name], ['edition', 'text', CODE_LIMITS.edition], ['adopted', 'date', 10], ['note', 'text', CODE_LIMITS.note]];
  const codeInput = ([col, type, max], value, label) => el('input', { type, className: 'bc-input', ['data-pi-code-' + col]: '', maxLength: max, value, 'aria-label': label, placeholder: t(col === 'note' ? 'pi.codes.rownote' : 'pi.codes.' + col), autocomplete: 'off' });
  let codeDraft = {};
  function codesBlock() {
    const rows = info.codes || [];
    const change = (fn, verb) => { const c = copy(); c.codes = c.codes || []; fn(c.codes); commit(c, verb); };
    const list = rows.map((r, i) => {
      const inputs = CODE_COLS.map((col) => {
        const inp = codeInput(col, r[col[0]], t(col[0] === 'note' ? 'pi.codes.rownote' : 'pi.codes.' + col[0]) + ': ' + (r.name || i + 1));
        inp.addEventListener('change', () => change((c) => { c[i][col[0]] = inp.value; }, t('pi.verb.value')));
        return inp;
      });
      const btn = (attr, label, glyph, fn, off) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', [attr]: '', title: label, 'aria-label': label + ': ' + (r.name || i + 1), disabled: off ? '' : null, onClick: fn }, glyph);
      const swap = (d) => change((c) => { [c[i], c[i + d]] = [c[i + d], c[i]]; }, t('pi.verb.move'));
      return el('div', { className: 'bc-pi-code', 'data-pi-code': String(i) }, ...inputs, el('span', { className: 'bc-pi-acts' },
        btn('data-pi-code-up', t('pi.up'), '↑', () => swap(-1), i === 0), btn('data-pi-code-down', t('pi.down'), '↓', () => swap(1), i === rows.length - 1),
        btn('data-pi-code-del', t('pi.del'), '✕', () => change((c) => c.splice(i, 1), t('pi.verb.del')))));
    });
    const fresh = CODE_COLS.map((col) => {
      const inp = codeInput(col, codeDraft[col[0]] || '', t('pi.codes.new') + ': ' + t(col[0] === 'note' ? 'pi.codes.rownote' : 'pi.codes.' + col[0]));
      inp.addEventListener('input', () => { codeDraft[col[0]] = inp.value; });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
      return inp;
    });
    const add = () => {
      const row = Object.fromEntries(CODE_COLS.map((col, n) => [col[0], fresh[n].value.trim()]));
      if (!row.name) { sayErr({ key: 'pi.err.codename' }); fresh[0].focus(); return; }
      if (rows.length >= CODE_LIMITS.rows) { sayErr({ key: 'pi.err.codesfull', fill: { n: CODE_LIMITS.rows } }); return; }
      codeDraft = {};
      change((c) => c.push(row), t('pi.verb.add'));
    };
    return el('section', { className: 'bc-pi-group', 'data-pi-codes': '' }, el('div', { className: 'bc-pi-ghead' }, el('strong', {}, t('pi.codes'))),
      el('p', { className: 'bc-muted' }, t('pi.codes.note')), ...list,
      el('div', { className: 'bc-pi-code bc-pi-add', 'data-pi-code-new': '' }, ...fresh, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-pi-code-add': '', onClick: add }, t('pi.codes.add'))));
  }

  const body = el('div', { className: 'bc-pi-body', 'data-pi-body': '' });
  function render() {
    if (!dlg) return;
    const keep = dlg.querySelector('.bc-pi-scroll')?.scrollTop || 0;
    const pw = writer(), mine = pw ? readMyParty(pw) : '';   // MW.1639
    body.replaceChildren(...(mine ? [el('p', { className: 'bc-muted', 'data-party-mineline': '' }, tw('party.mine.line', { name: partyName(pw, mine) }))] : []), ...info.groups.map((g, i) => groupBlock(g, i)), codesBlock());
    const sc = dlg.querySelector('.bc-pi-scroll'); if (sc) sc.scrollTop = keep;
    if (focusKey) { body.querySelector('[data-pi-field="' + focusKey + '"] [data-pi-value]')?.focus?.({ preventScroll: true }); focusKey = null; } // i18n-ignore: CSS selector
    const e = editor();
    dlg.querySelector('[data-pi-undo]').disabled = !e || !(e.changes?.length > 0);
    dlg.querySelector('[data-pi-redo]').disabled = !e || !e.canRedo;
  }

  function undoRedo(which) {
    const e = editor();
    if (!e) return;
    try { which === 'undo' ? e.undo() : e.redo(); } catch (err) { sayErr(err); return; }
    renderChanges(); afterEdit();
    info = read();
    render();
  }

  function csvIn(file) {
    file.text().then((text) => {
      const r = readInfoCsv(text, info);
      if (r.errors.length && !r.changed) { sayErr(r.errors[0]); return; }
      if (!r.changed) { if (say) say.textContent = t('pi.csv.none'); return; }
      if (commit(r.info, t('pi.verb.csv'))) {
        if (say) say.textContent = t('pi.csv.done', { n: r.changed }) + (r.errors.length ? ' ' + t(r.errors[0].key, r.errors[0].fill) : '');
      }
    }).catch((e) => sayErr(e));
  }

  function open() {
    if (!editor()) { status(t('model.needs.ifc'), true); return null; }
    if (dlg) return dlg;
    info = read();
    say = el('p', { className: 'bc-input-err', role: 'alert', 'data-pi-say': '' });
    const addName = el('input', { type: 'text', className: 'bc-input', 'data-pi-newgroup': '', maxLength: LIMITS.name, placeholder: t('pi.newgroup.ph'), 'aria-label': t('pi.newgroup'), autocomplete: 'off' });
    const addGroup = () => {
      const n = addName.value.trim();
      if (!n) { sayErr({ key: 'pi.err.groupname' }); return; }
      const c = copy();
      if (c.groups.some((g) => g.name.toLowerCase() === n.toLowerCase())) { sayErr({ key: 'pi.err.groupdup', fill: { name: n } }); return; }
      c.groups.push({ id: newGroupId(c, n), name: n, fields: [] });
      commit(c, t('pi.verb.add'));
      addName.value = '';
    };
    addName.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addGroup(); } });
    const file = el('input', { type: 'file', accept: '.csv,text/csv', hidden: true, 'data-pi-csvfile': '' });
    file.addEventListener('change', () => { if (file.files?.[0]) csvIn(file.files[0]); file.value = ''; });
    const b = (attr, label, fn, cls = 'btn-line btn-sm-cc') => el('button', { type: 'button', className: cls, [attr]: '', onClick: fn }, label);
    dlg = el('dialog', { className: 'bc-dialog bc-pi-dialog', 'data-pi-dialog': '', 'aria-labelledby': 'bc-pi-h' },
      el('h2', { className: 'bc-h', id: 'bc-pi-h' }, t('pi.title')), el('p', { className: 'bc-muted' }, t('pi.lede')),
      el('div', { className: 'bc-pi-scroll' }, body),
      el('div', { className: 'bc-pi-add' }, addName, b('data-pi-addgroup', t('pi.addgroup'), addGroup)),
      say, el('p', { className: 'bc-muted' }, t('pi.note')),
      el('p', { className: 'bc-lib-actions' }, b('data-pi-undo', t('pi.undo'), () => undoRedo('undo')), b('data-pi-redo', t('pi.redo'), () => undoRedo('redo')),
        b('data-pi-csv', t('pi.csv.out'), () => download('project-information.csv', new TextEncoder().encode(infoCsv(info)), 'text/csv')),   // i18n-ignore: a file name
        b('data-pi-csvin', t('pi.csv.in'), () => file.click()), file,
        el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-pi-close': '', onClick: () => dlg.close() }, t('pi.close'))));
    dlg.addEventListener('close', () => { dlg.remove(); dlg = null; });
    document.body.append(dlg);
    render();
    dlg.showModal();
    return dlg;
  }
  return { open, read };
}
