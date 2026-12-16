/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wall-stack-ui.js — stacked walls on the page (MW.823): the Wall row's "Stacked wall" list, the dialog that keeps the project's
 * stacked wall types, and the block in Properties of a picked stack (its type, Unstack). Through model-ui.js extend(); mounted by
 * wall-tools-ui.js. The rules are wall-stack.js, the changes wall-stack-model.js.
 * Test hook: window.bimcraftWallStack = { types, choose(id), edit(id) }.
 */
import { op, settleFor } from './model-ops.js';
import { readStackTypes, markStacksIn, saveStackTypeIn, deleteStackTypeIn, unstackIn, retypeStackIn } from './wall-stack-model.js';
import { ALIGNS, STEPS_MAX, NAME_MAX } from './wall-stack.js';
import { wallTypes, typeName } from './model-walls.js';
import { ModelWriter } from './model-write.js';
import { fmtLen, parseLen } from './model-units.js';
import { val } from './ifc-util.js';
import { el } from './ui-util.js';

export function mountWallStacks(modelUi) {
  let A = null, chosen = '', box = null, list = null;
  const t = (k, v) => A.t(k, v);
  const W = () => (A.ed() ? new ModelWriter(A.ed().W, A.ed().api, A.ed().mid) : null);
  const types = () => { const w = W(); try { return w ? readStackTypes(w) : []; } catch (e) { return []; } };
  const meta = (label, extra = {}) => ({ label, verb: t('model.verb.changed'), ...extra });

  const typeSelect = () => A.workspaceWallControls().type;
  function choose(id) {
    const type = types().find((x) => x.id === id);
    chosen = type ? type.id : '';
    const sel = typeSelect();
    if (type) { A.S.wall.typeKey = type.steps[0].typeKey; if ([...sel.options].some((o) => o.value === A.S.wall.typeKey)) sel.value = A.S.wall.typeKey; }
    sel.disabled = !!type;   // the stack type says what each step is
    sel.title = type ? t('stack.typeset') : '';
    if (list) list.value = chosen;
    if (type) A.host.status(t('stack.drawing', { name: type.name }));
  }
  /** The list on the Wall row, made once and filled again when the model changes. */
  function fill() {
    const sel = typeSelect();
    if (!sel) return;
    if (!box) {
      list = el('select', { className: 'bc-mb-select field-cc', 'data-model-wallstack': '', 'aria-label': t('stack.pick') });
      list.addEventListener('change', () => { if (list.value === '+') { list.value = chosen; dialog(chosen); } else choose(list.value); });
      box = el('label', {}, el('span', { className: 'visually-hidden' }, t('stack.pick')), list);
      (sel.closest('label') || sel).after(box);
    }
    const all = types();
    if (chosen && !all.some((x) => x.id === chosen)) { chosen = ''; sel.disabled = false; sel.title = ''; }
    const opts = [['', t('stack.none')], ...all.map((x) => [x.id, t('stack.option', { name: x.name })]), ['+', t('stack.edit')]];
    list.replaceChildren(...opts.map(([v, label]) => el('option', { value: v }, label)));
    list.value = chosen;
  }

  /** With a stack chosen: the walls `run` draws are marked as the lowest step and the steps above are built, in the same undo step. */
  function stackRun(run) {
    if (!chosen || !types().some((x) => x.id === chosen)) return undefined;
    const typeId = chosen;
    let guids = null, mark = null;
    return (editor) => {
      const r = run(editor);
      guids ??= [...(r.made?.keys() || [])];
      if (!guids.length) return r;
      mark ??= op((w) => { markStacksIn(w, guids, typeId); return { id: null, ids: [] }; });
      const r2 = mark(editor);
      return { ...r, journal: A.mergeJournals(r.journal, r2.journal) };
    };
  }

  // ---------------------------------------------------------------------------------------------- the dialog
  function dialog(startId = '') {
    const editor = A.ed();
    if (!editor) return;
    const all = types(), walls = wallTypes(W()).map((x) => [x.key, typeName(x)]);
    const L = (mm) => (mm === null || mm === undefined ? '' : fmtLen(mm, A.units()));
    let draft, fresh;
    const load = (id) => {
      const cur = all.find((x) => x.id === id);
      fresh = !cur;
      const has = (k) => walls.some((x) => x[0] === k);
      draft = cur ? { id: cur.id, name: cur.name, align: cur.align, steps: cur.steps.map((s) => ({ typeKey: s.typeKey, text: L(s.height) })) }
        : { id: '', name: '', align: 'exterior', steps: [{ typeKey: has('ext-300') ? 'ext-300' : walls[0][0], text: L(900) }, { typeKey: has('concrete-200') ? 'concrete-200' : walls[0][0], text: '' }] };
    };
    load(startId);
    const error = el('p', { className: 'bc-err', role: 'alert', 'data-stack-error': '' });
    const which = el('select', { className: 'bc-input', 'data-stack-which': '' }, el('option', { value: '' }, t('stack.new')), ...all.map((x) => el('option', { value: x.id }, x.name)));
    which.value = fresh ? '' : draft.id;
    const name = el('input', { className: 'bc-input', maxLength: NAME_MAX, 'data-stack-name': '' });
    const align = el('select', { className: 'bc-input', 'data-stack-align': '' }, ...ALIGNS.map((a) => el('option', { value: a }, t('stack.align.' + a))));
    const rows = el('ol', { className: 'bc-stack-steps', 'data-stack-steps': '' });
    const add = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-stack-add': '' }, t('stack.add'));
    const del = el('button', { type: 'button', className: 'btn-danger btn-sm-cc bc-stack-del', 'data-stack-delete': '' }, t('stack.delete'));
    const save = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-stack-save': '' }, t('stack.save'));
    const dlg = el('dialog', { className: 'bc-dialog bc-stack-dlg', 'aria-labelledby': 'bc-stack-h', 'data-stack-dialog': '' });
    function draw() {
      name.value = draft.name; align.value = draft.align; del.hidden = fresh; add.disabled = draft.steps.length >= STEPS_MAX; error.textContent = '';
      rows.replaceChildren(...draft.steps.map((s, i) => {
        const top = i === draft.steps.length - 1;
        const type = el('select', { className: 'bc-input', 'aria-label': t('stack.steptype', { n: i + 1 }), 'data-stack-type': String(i) }, ...walls.map(([k, label]) => el('option', { value: k }, label)));
        type.value = s.typeKey;
        type.addEventListener('change', () => { s.typeKey = type.value; });
        const h = el('input', { className: 'bc-input bc-num', size: 9, value: s.text, placeholder: top ? t('stack.rest') : '', 'aria-label': t('stack.stepheight', { n: i + 1 }), 'data-stack-height': String(i) });
        h.addEventListener('input', () => { s.text = h.value; });
        const rm = el('button', { type: 'button', className: 'shell-x', 'aria-label': t('stack.remove', { n: i + 1 }), title: t('stack.remove', { n: i + 1 }), disabled: draft.steps.length <= 2, 'data-stack-remove': String(i) }, '×');
        rm.addEventListener('click', () => { draft.steps.splice(i, 1); draw(); });
        return el('li', {}, type, h, rm);
      }));
    }
    which.addEventListener('change', () => { load(which.value); draw(); });
    name.addEventListener('input', () => { draft.name = name.value; });
    align.addEventListener('change', () => { draft.align = align.value; });
    // a step is added on top: the old top step needs a height of its own now
    add.addEventListener('click', () => { const top = draft.steps[draft.steps.length - 1]; if (!top.text) top.text = L(900); draft.steps.push({ typeKey: top.typeKey, text: '' }); draw(); });
    const run = (change, label, after) => {
      A.commit((ed) => { if (ed !== editor) throw new Error(t('stack.err.changed')); const r = change(ed); after?.(); return r; },
        { ...meta(label), onError: (e, why) => { error.textContent = why; save.disabled = false; } });
    };
    save.addEventListener('click', () => {
      const steps = [];
      for (const [i, s] of draft.steps.entries()) {
        const text = s.text.trim(), h = text ? parseLen(text, A.units()) : null;
        if (text ? !(h > 0) : i < draft.steps.length - 1) { error.textContent = t('stack.err.stepheight', { n: i + 1 }); return; }
        steps.push({ typeKey: s.typeKey, height: h });
      }
      if (!draft.name.trim()) { error.textContent = t('stack.err.noname'); return; }
      const id = draft.id || 'stack-' + val(W().guid());
      const input = { id, name: draft.name, align: draft.align, steps };
      save.disabled = true;
      run(op((w) => { saveStackTypeIn(w, input); return { id: null, ids: [] }; }), draft.name, () => { dlg.close(); queueMicrotask(() => { fill(); choose(id); A.renderProps(); }); });
    });
    del.addEventListener('click', () => run(op((w) => { deleteStackTypeIn(w, draft.id); return { id: null, ids: [] }; }), draft.name, () => { dlg.close(); queueMicrotask(fill); }));
    const field = (label, input) => el('label', { className: 'bc-dlg-field' }, el('span', {}, label), input);
    dlg.append(el('h2', { className: 'bc-h', id: 'bc-stack-h' }, t('stack.title')), field(t('stack.which'), which), field(t('stack.name'), name), field(t('stack.align'), align),
      el('p', { className: 'bc-stack-head' }, t('stack.steps')), rows, add, el('p', { className: 'bc-muted' }, t('stack.effect')), error,
      el('p', { className: 'bc-lib-actions' }, save, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-stack-cancel': '', onClick: () => dlg.close() }, t('stack.cancel')), del));
    dlg.addEventListener('close', () => dlg.remove());
    dlg.addEventListener('keydown', (e) => e.stopPropagation());
    A.root.append(dlg);
    draw();
    dlg.showModal();
    name.focus();
  }

  // ---------------------------------------------------------------------------------------------- Properties
  function block(walls) {
    if (!walls.length || !walls.every((x) => x.stack && x.stack.type === walls[0].stack?.type)) return null;
    const x = walls[0], all = types(), type = all.find((y) => y.id === x.stack.type);
    if (!type) return null;
    const guids = walls.map((y) => y.guid);
    const sel = el('select', { className: 'bc-input', 'data-mp-stacktype': '', 'aria-label': t('stack.pick') }, ...all.map((y) => el('option', { value: y.id }, y.name)));
    sel.value = type.id;
    sel.addEventListener('change', () => A.commit(op((w) => retypeStackIn(w, guids, sel.value)), meta(t('stack.title'))));
    const button = (label, attr, fn) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', [attr]: '', onClick: fn }, label);
    return el('section', { className: 'bc-stack-block', 'data-mp-stack': '' },
      el('p', {}, walls.length === 1 ? t('stack.of', { k: x.stack.k + 1, n: x.stack.n }) : t('stack.title')), sel,
      el('p', {}, button(t('stack.edit'), 'data-mp-stackedit', () => dialog(type.id)), ' ',
        button(t('stack.unstack'), 'data-mp-unstack', () => A.commit(op((w) => { const r = unstackIn(w, guids); settleFor(w, r.storeys); return { id: r.ids[0], ids: r.ids }; }), meta(t('stack.unstack'))))));
  }

  A = modelUi.extend({
    refresh() { fill(); },
    toolChanged(name) { if (name === 'wall') fill(); },
    stackRun(run) { return stackRun(run); },
    stackBlock(walls) { return block(walls); },
  });
  window.bimcraftWallStack = { types, choose, edit: dialog, get chosen() { return chosen; } };
  fill();
}
