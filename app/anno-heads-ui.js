/* SPDX-License-Identifier: Apache-2.0 */
/**
 * anno-heads-ui.js — the Head types dialog (MW.698): grid, level and section types (which head stands at each end; for grids also
 * the line pattern, color and middle gap), and which grid line, level and section line uses which. Logic: anno-heads.js.
 *   openHeadTypes(A, { kind })   A = the model UI's extension API (model-ui.js extend)   [data-head-dialog]
 *   useOptions(t, book, kind)    → [[typeId, name]] for a type select, the built-in heads first
 */
import { headBook, headFamilies, saveHeadType, removeHeadType, setHeadUse, defaultType, HEAD_KINDS, PATTERNS } from './anno-heads.js';
import { readGrids } from './model-grids.js';
import { readSectionLines, sectionTitle } from './res-sheets.js';
import { ModelWriter } from './model-write.js';
import { el } from './ui-util.js';
import { lenBox } from './render/len-box.js';
import { boxReader } from './model-units.js';

export const useOptions = (t, book, kind) => [['', t('heads.type.builtin')], ...book.types.filter((x) => x.kind === kind).map((x) => [x.id, x.name])];
export const writerOf = (A) => new ModelWriter(A.ed().W, A.ed().api, A.ed().mid);

export function openHeadTypes(A, { kind = 'grid' } = {}) {
  const t = (...a) => A.t(...a);
  if (!A.ed()) return;
  let cur = kind, sel = null, draft = null;
  const err = el('p', { className: 'bc-input-err', role: 'alert', 'data-head-err': '' });
  const body = el('div', { 'data-head-body': '' });
  const dlg = el('dialog', { className: 'bc-dialog', 'data-head-dialog': '' },
    el('form', { method: 'dialog' }, el('h2', { className: 'bc-h' }, t('heads.title')), el('p', { className: 'bc-muted' }, t('heads.note')), body, err,
      el('p', { className: 'bc-lib-actions' }, el('button', { type: 'submit', className: 'btn-line btn-sm-cc', 'data-head-close': '' }, t('model.sh.close')))));
  const select = (attrs, opts, value, onChange) => {
    const s = el('select', { className: 'select-cc', ...attrs }, ...opts.map(([v, label]) => el('option', { value: v, selected: v === value }, label)));
    if (onChange) s.addEventListener('change', () => onChange(s.value));
    return s;
  };
  const button = (attrs, label, onClick) => { const b = el('button', { type: 'button', className: 'btn-line btn-sm-cc', ...attrs }, label); b.addEventListener('click', onClick); return b; };
  const field = (label, control) => el('label', { className: 'bc-dlg-field' }, el('span', {}, label), control);
  function run(op, after) {
    err.textContent = '';
    A.commit(op, { label: t('heads.title'), verb: t('model.verb.changed'), onError: (e) => { err.textContent = t(e?.key || String(e?.message || e)); } });
    after?.();
    draw();
    setTimeout(draw, 400);   // a change that waited for the model to reload
  }
  /** What can use a type of this kind: [[key, name]]. */
  function users(w) {
    if (cur === 'grid') return readGrids(w).filter((g) => g.own).flatMap((g) => g.axes.map((x) => [x.tag, t('model.grid.line', { tag: x.tag })]));
    if (cur === 'level') return (A.S.data?.levels || []).map((l) => [l.guid, l.name]);
    return readSectionLines(w).map((s) => [s.guid, sectionTitle(s)]);
  }
  function draw() {
    if (!dlg.isConnected || !A.ed()) return;
    const w = writerOf(A), book = headBook(w), mine = book.types.filter((x) => x.kind === cur);
    if (sel !== '' && !mine.some((x) => x.id === sel)) sel = mine[0]?.id || '';
    if (!draft || draft.kind !== cur || draft.id !== sel) draft = { ...defaultType(cur), ...(mine.find((x) => x.id === sel) || {}) };
    const fams = headFamilies(w), heads = [['builtin', t('heads.head.builtin')], ['none', t('heads.head.none')], ...fams.map((f) => [f.key, f.name])];
    const withMissing = (v) => (heads.some(([k]) => k === v) ? heads : [...heads, [v, t('heads.head.gone')]]);
    const nm = el('input', { type: 'text', className: 'bc-input', maxLength: 60, 'data-head-name': '', value: draft.name });
    nm.addEventListener('input', () => { draft.name = nm.value; });
    nm.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
    const form = el('div', { className: 'bc-fam-grid', 'data-head-form': '' }, field(t('heads.name'), nm),
      field(t(cur === 'level' ? 'heads.left' : 'heads.start'), select({ 'data-head-start': '' }, withMissing(draft.start), draft.start, (v) => { draft.start = v; })),
      field(t(cur === 'level' ? 'heads.right' : 'heads.end'), select({ 'data-head-end': '' }, withMissing(draft.end), draft.end, (v) => { draft.end = v; })));
    if (cur === 'grid') {
      const color = el('input', { type: 'color', className: 'bc-input', 'data-head-color': '', value: draft.color || '#000000' });
      color.addEventListener('input', () => { draft.color = color.value; own.checked = true; });
      const own = el('input', { type: 'checkbox', 'data-head-colored': '' });
      own.checked = !!draft.color;
      own.addEventListener('change', () => { draft.color = own.checked ? color.value : ''; });
      const gap = el('input', { type: 'number', className: 'bc-input', min: '0', max: '10000', step: 'any', 'data-head-gap': '', value: String(draft.gap || 0) });
      lenBox(gap, { read: boxReader(t), unit: 'mm', refuse: (why) => { gap.title = why; } });   // MW.1780
      gap.addEventListener('input', () => { draft.gap = Number(gap.value) || 0; });
      form.append(field(t('heads.pattern'), select({ 'data-head-pattern': '' }, Object.keys(PATTERNS).map((k) => [k, t('heads.pattern.' + k)]), draft.pattern, (v) => { draft.pattern = v; })),
        el('label', { className: 'bc-fam-yn' }, own, t('heads.color')), field(t('heads.color.pick'), color), field(t('heads.gap'), gap));
    }
    const save = () => {
      const name = draft.name.trim(), kind0 = cur;
      run(saveHeadType({ ...draft, name }), () => {
        const made = headBook(writerOf(A)).types.find((x) => x.kind === kind0 && x.name === name.slice(0, 60));
        if (made) { sel = made.id; draft = null; }
      });
    };
    const list = users(w), opts = useOptions(t, book, cur);
    const all = select({ 'data-head-useall': '', 'aria-label': t('heads.useall') }, [['-', t('heads.useall')], ...opts], '-', (v) => { if (v !== '-') run(setHeadUse(cur, list.map(([k]) => k), v)); });
    body.replaceChildren(...[
      el('p', { className: 'bc-fam-acts', role: 'tablist' }, ...HEAD_KINDS.map((k) => button({ role: 'tab', 'data-head-kind': k, 'aria-selected': k === cur ? 'true' : 'false', 'aria-pressed': k === cur ? 'true' : 'false' }, t('heads.kind.' + k), () => { cur = k; sel = null; draft = null; err.textContent = ''; draw(); }))),
      field(t('heads.type'), select({ 'data-head-type': '' }, [...mine.map((x) => [x.id, x.name]), ['', t('heads.type.new')]], sel, (v) => { sel = v; draft = null; draw(); })),
      form,
      el('p', { className: 'bc-fam-acts' }, button({ 'data-head-save': '' }, t(sel ? 'heads.save' : 'heads.make'), save),
        sel ? button({ 'data-head-del': '' }, t('heads.delete'), () => run(removeHeadType(sel), () => { sel = null; draft = null; })) : null),
      fams.length ? null : el('p', { className: 'bc-muted', 'data-head-nofam': '' }, t('heads.nofam')),
      el('h3', {}, t('heads.users.' + cur)),
      list.length ? el('div', {}, all, el('table', { 'data-head-users': '' }, el('tbody', {}, ...list.map(([key, name]) => el('tr', {}, el('td', {}, name),
        el('td', {}, select({ 'data-head-use': key, 'aria-label': name }, opts, Object.hasOwn(book.use[cur], key) ? book.use[cur][key] : '', (v) => run(setHeadUse(cur, [key], v)))))))))
        : el('p', { className: 'bc-muted' }, t('heads.users.none'))].filter(Boolean));
  }
  dlg.addEventListener('close', () => dlg.remove());
  A.root.append(dlg);
  dlg.showModal();
  draw();
}
