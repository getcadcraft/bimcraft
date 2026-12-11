/* SPDX-License-Identifier: Apache-2.0 */
/**
 * opening-styles-ui.js: named door and window styles (0.14 MW.563) in the Door and Window tools' options row, in Properties of
 * one or many doors or windows, and the Styles dialog (list with uses, rename, copy, delete, edit the settings, save and read a
 * style file). The engine is opening-styles.js; the changes are model-ops.js (saveOpeningStyle ... importOpeningStyles).
 * mountOpeningStyles(modelUi) adds the extension; mui-props.js asks it (openingsProps) for any picked doors or windows.
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { fmtLen, parseLen } from './model-units.js';
import { ModelWriter } from './model-write.js';
import { openingType, openingTypeName } from './opening-types.js';
import { readStyles, styleFileText, parseStyleFile, STYLES_MAX } from './opening-styles.js';
import { fieldsOf } from './opening-kinds-ui.js';
import { saveOpeningStyle, editOpeningStyle, copyOpeningStyle, deleteOpeningStyle, importOpeningStyles, changeOpenings } from './model-ops.js';

export function mountOpeningStyles(modelUi) {
  let A = null, cache = null, dlg = null, draw = null, note = '';
  const L = (mm) => fmtLen(mm, A.units());

  /** The project's styles with how many doors and windows follow each: [{ ...style, uses }]. */
  function styles() {
    const e = A?.ed();
    if (!e || !A.S.data) return [];
    if (cache?.data !== A.S.data) {
      let list = [];
      try { list = readStyles(new ModelWriter(e.W, e.api, e.mid)); } catch (err) { console.error(err); }
      const uses = new Map();
      for (const o of A.S.data.openings || []) if (o.style) uses.set(o.style, (uses.get(o.style) || 0) + 1);
      cache = { data: A.S.data, list: list.map((s) => ({ ...s, uses: uses.get(s.id) || 0 })) };
    }
    return cache.list;
  }
  const say = (m, bad) => A.host.status(m, bad);
  const failMsg = (err) => say(err?.key ? t(err.key) : String(err?.message || err), true);
  /** Run a change; an error from the model says its reason. */
  function run(opFn, label, verb, select) {
    try { A.commit(opFn, { label, verb, select }); } catch (err) { failMsg(err); }
  }

  /** A small question with a text box → the text, or null. */
  function ask(title, label, value, okLabel) {
    return new Promise((resolve) => {
      let answer = null;
      const input = el('input', { type: 'text', className: 'bc-input', size: 24, maxlength: 60, value, 'data-ostyle-ask-name': '', 'aria-label': label });
      const d = el('dialog', { className: 'bc-dialog', 'data-ostyle-ask': '', 'aria-labelledby': 'bc-ostyle-qh' },
        el('h2', { className: 'bc-h', id: 'bc-ostyle-qh' }, title), el('label', {}, el('span', {}, label), ' ', input),
        el('p', { className: 'bc-lib-actions' },
          el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-ostyle-ask-ok': '', onClick: () => { answer = input.value; d.close(); } }, okLabel),
          el('button', { type: 'button', className: 'btn-line btn-sm-cc', onClick: () => d.close() }, t('ostyle.cancel'))));
      input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); answer = input.value; d.close(); } });
      d.addEventListener('close', () => { d.remove(); resolve(answer); });
      A.root.append(d); d.showModal(); input.focus(); input.select();
    });
  }

  /** The settings of a style as inputs: { settings of its kind, start sizes }. */
  function numberInput(f, value, set) {
    if (f.kind === 'choice') {
      const s = el('select', { className: 'bc-mb-select field-cc', 'data-ostyle-f': f.k, 'aria-label': t(f.label) }, ...f.options.map(([v, k]) => el('option', { value: String(v), selected: String(v) === String(value ?? f.start) }, /^okind\./.test(k) ? t(k) : k)));
      s.addEventListener('change', () => set(typeof f.start === 'number' ? Number(s.value) : s.value));
      return s;
    }
    const v = value ?? f.start;
    const i = el('input', { type: 'text', className: 'bc-input bc-num', size: 6, value: f.kind === 'len' ? L(v) : String(v), 'data-ostyle-f': f.k, 'aria-label': t(f.label) });
    i.addEventListener('change', () => {
      const n = f.kind === 'len' ? parseLen(i.value, A.units()) : Number(i.value.trim() === '' ? NaN : i.value);
      if (!Number.isFinite(n) || n < (f.min ?? 0) || n > (f.max ?? 1e5) || (f.kind === 'count' && !Number.isInteger(n))) { say(t('model.err.length'), true); i.value = i.defaultValue; return; }
      i.defaultValue = i.value; set(n);
    });
    i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); i.blur(); } });
    return i;
  }
  function sizeInput(key, s, name) {
    const i = el('input', { type: 'text', className: 'bc-input bc-num', size: 7, value: s[key] ? L(s[key]) : '', placeholder: t('ostyle.size.none'), 'data-ostyle-size': key, 'aria-label': name });
    i.addEventListener('change', () => {
      if (i.value.trim() === '') { run(editOpeningStyle(s.id, { [key]: null }), s.name, t('model.verb.changed')); return; }
      const mm = parseLen(i.value, A.units());
      if (!(mm >= (key === 'sill' ? 0 : 100))) { say(t('model.err.length'), true); i.value = i.defaultValue; return; }
      run(editOpeningStyle(s.id, { [key]: mm }), s.name, t('model.verb.changed'));
    });
    return i;
  }

  // ---------------------------------------------------------------------------------------- the Styles dialog
  function confirmDelete(s) {
    return new Promise((resolve) => {
      let yes = false;
      const d = el('dialog', { className: 'bc-dialog', 'data-ostyle-del': '', 'aria-labelledby': 'bc-ostyle-dh' },
        el('h2', { className: 'bc-h', id: 'bc-ostyle-dh' }, t('ostyle.delete')), el('p', { 'data-ostyle-del-q': '' }, t('ostyle.delete.q', { name: s.name, n: s.uses })),
        el('p', { className: 'bc-lib-actions' },
          el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-ostyle-del-ok': '', onClick: () => { yes = true; d.close(); } }, t('ostyle.delete')),
          el('button', { type: 'button', className: 'btn-line btn-sm-cc', onClick: () => d.close() }, t('ostyle.cancel'))));
      d.addEventListener('close', () => { d.remove(); resolve(yes); });
      A.root.append(d); d.showModal();
    });
  }
  async function readFile(file) {
    if (!file) return;
    const text = await file.text(), r = parseStyleFile(text);
    if (!r.ok) { note = t(r.reason); draw?.(); say(note, true); return; }
    const have = new Set(styles().map((s) => s.name.toLowerCase())), used = r.styles.filter((s) => have.has(s.name.toLowerCase()));
    let mode = 'both';
    if (used.length) {
      mode = await new Promise((resolve) => {
        let pick = null;
        const d = el('dialog', { className: 'bc-dialog', 'data-ostyle-used': '', 'aria-labelledby': 'bc-ostyle-uh' },
          el('h2', { className: 'bc-h', id: 'bc-ostyle-uh' }, t('ostyle.file.read')), el('p', {}, t('ostyle.read.used', { n: used.length, names: used.map((s) => s.name).join(', ') })),
          el('p', { className: 'bc-lib-actions' },
            el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-ostyle-used-both': '', onClick: () => { pick = 'both'; d.close(); } }, t('ostyle.read.both')),
            el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ostyle-used-replace': '', onClick: () => { pick = 'replace'; d.close(); } }, t('ostyle.read.replace')),
            el('button', { type: 'button', className: 'btn-line btn-sm-cc', onClick: () => d.close() }, t('ostyle.cancel'))));
        d.addEventListener('close', () => { d.remove(); resolve(pick); });
        A.root.append(d); d.showModal();
      });
      if (!mode) return;
    }
    if (styles().length + r.styles.length > STYLES_MAX) { note = t('ostyle.err.many'); draw?.(); say(note, true); return; }
    note = t('ostyle.read.done', { n: r.styles.length }) + (r.refused.length ? ' ' + t('ostyle.read.refused', { n: r.refused.length, why: [...new Set(r.refused.map((x) => t(x.why)))].join(' ') }) : '');
    run(importOpeningStyles(r.styles, mode), t('ostyle.file.read'), t('model.verb.changed'));
    say(note);
  }
  function openDialog(focusId = '') {
    if (dlg) { dlg.remove(); dlg = null; }
    const body = el('div', { 'data-ostyle-body': '' }), msg = el('p', { className: 'bc-sub', 'data-ostyle-note': '', role: 'status' });
    const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, 'data-ostyle-file': '', onchange: (ev) => { const f = ev.target.files?.[0]; ev.target.value = ''; readFile(f); } });
    dlg = el('dialog', { className: 'bc-dialog bc-dialog-wide', 'data-ostyle-dialog': '', 'aria-labelledby': 'bc-ostyle-h', style: 'max-height:92vh;overflow:auto' },
      el('h2', { className: 'bc-h', id: 'bc-ostyle-h' }, t('ostyle.dlg.title')), el('p', { className: 'bc-sub' }, t('ostyle.dlg.note')), body, msg,
      el('p', { className: 'bc-lib-actions' },
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ostyle-save-file': '', onClick: () => { const l = styles(); if (!l.length) { note = t('ostyle.dlg.empty'); draw(); return; } A.host.download(t('ostyle.file.name'), styleFileText(l), 'application/json'); } }, t('ostyle.file.save')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ostyle-read-file': '', onClick: () => file.click() }, t('ostyle.file.read')), file,
        el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-ostyle-close': '', onClick: () => dlg.close() }, t('ostyle.close'))));
    draw = () => {
      const list = styles();
      msg.textContent = note;
      if (!list.length) { body.replaceChildren(el('p', { 'data-ostyle-empty': '' }, t('ostyle.dlg.empty'))); return; }
      body.replaceChildren(...list.map((s) => {
        const type = openingType(s.typeKey);
        const name = el('input', { type: 'text', className: 'bc-input', size: 18, maxlength: 60, value: s.name, 'data-ostyle-name': s.id, 'aria-label': t('ostyle.name') });
        name.addEventListener('change', () => run(editOpeningStyle(s.id, { name: name.value }), name.value, t('model.verb.changed')));
        const fields = fieldsOf(type).filter((f) => f.k !== 'barWidth' || s.detail?.barsAcross || s.detail?.barsUp).map((f) => el('label', {}, el('span', {}, t(f.label)), ' ', numberInput(f, s.detail?.[f.k], (v) => run(editOpeningStyle(s.id, { detail: { [f.k]: v } }), s.name, t('model.verb.changed')))));
        return el('fieldset', { className: 'bc-ostyle', 'data-ostyle-row': s.id, style: focusId === s.id ? 'outline:2px solid currentColor' : '' },
          el('legend', {}, s.name), el('p', {}, el('label', {}, el('span', {}, t('ostyle.name')), ' ', name), ' ', el('span', { className: 'bc-sub' }, openingTypeName(type) + ' · '), el('span', { 'data-ostyle-uses': '' }, t('ostyle.uses', { n: s.uses }))),
          el('p', { className: 'bc-opts' }, ...fields),
          el('p', { className: 'bc-opts' }, el('label', {}, el('span', {}, t('model.ot.width')), ' ', sizeInput('width', s, t('ostyle.size.w'))), el('label', {}, el('span', {}, t('model.ot.height')), ' ', sizeInput('height', s, t('ostyle.size.h'))), s.kind === 'window' ? el('label', {}, el('span', {}, t('model.ot.sill')), ' ', sizeInput('sill', s, t('ostyle.size.s'))) : null, el('span', { className: 'bc-sub' }, ' ' + t('ostyle.size.note'))),
          el('p', { className: 'bc-lib-actions' },
            el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ostyle-copy': s.id, onClick: () => run(copyOpeningStyle(s.id), s.name, t('model.verb.placed')) }, t('ostyle.copy')),
            el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ostyle-delete': s.id, onClick: async () => { if (await confirmDelete(s)) run(deleteOpeningStyle(s.id), s.name, t('model.verb.deleted')); } }, t('ostyle.delete'))));
      }));
    };
    dlg.addEventListener('close', () => { dlg?.remove(); dlg = null; draw = null; note = ''; });
    A.root.append(dlg); draw(); dlg.showModal();
  }

  // ---------------------------------------------------------------------------------------- Door and Window tools' options row
  function toolRow(kind) {
    const row = A.root.querySelector(`[data-mopts="${kind}"]`) || document.querySelector(`[data-mopts="${kind}"]`), o = A.S.open[kind];
    if (!row || !o) return;
    let box = row.querySelector('[data-ostyle-row-tool]');
    if (!box) {
      box = el('span', { className: 'bc-ostyle-tool', 'data-ostyle-row-tool': kind });
      box.style.display = 'contents';
      row.append(box);
      // a change of the type or of a setting by hand puts the style down (the Style list says so); sizes are start values only
      row.addEventListener('change', (e) => { if (!e.target.closest('[data-ostyle-pick]') && o.style && e.target.matches('[data-model-otype], [data-okind]')) { o.style = null; toolRow(kind); } });
    }
    const here = styles().filter((s) => s.kind === kind), sel = el('select', { className: 'bc-mb-select field-cc', 'data-ostyle-pick': kind, 'aria-label': t('ostyle.field'), title: t('ostyle.apply.note') },
      el('option', { value: '' }, t('ostyle.none')), ...here.map((s) => el('option', { value: s.id, selected: s.id === o.style }, s.name)));
    sel.addEventListener('change', () => {
      const s = here.find((x) => x.id === sel.value);
      if (!s) { o.style = null; return; }
      const list = row.querySelector('[data-model-otype]');
      if (list && !o.lib) { list.value = s.typeKey; list.dispatchEvent(new Event('change', { bubbles: true })); }
      const type = openingType(s.typeKey);
      Object.assign(o, { typeKey: s.typeKey, family: s.typeKey, values: {}, detail: s.detail ? { ...s.detail } : undefined, style: s.id, width: s.width ?? type.width, height: s.height ?? type.height });
      delete o.lib;
      if (kind === 'window') o.sill = s.sill ?? type.sill;
      const set = (q, mm) => { const x = row.querySelector(q) || document.querySelector(q); if (x) x.value = L(mm); };
      set(`[data-model-ow="${kind}"]`, o.width); set(`[data-model-oh="${kind}"]`, o.height); if (kind === 'window') set('[data-model-osill]', o.sill);
      toolRow(kind); A.drawOverlay();
    });
    box.replaceChildren(el('label', {}, el('span', {}, t('ostyle.field')), ' ', sel), el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ostyle-open': kind, onClick: () => openDialog(o.style || '') }, t('ostyle.open')));
  }

  A = modelUi.extend({
    toolChanged(name) { if (name === 'door' || name === 'window') toolRow(name); },
    refresh() { cache = null; if (A.S.tool === 'door' || A.S.tool === 'window') toolRow(A.S.tool); if (dlg && draw) draw(); },
    /** Properties of any picked doors or windows (all of one kind): the Style row. */
    openingsProps(ops, kit) {
      if (ops.some((o) => o.library)) return;
      const kind = ops[0].kind, list = styles().filter((s) => s.kind === kind), ids = [...new Set(ops.map((o) => o.style || ''))];
      const cur = ids.length === 1 ? ids[0] : '__mixed', sty = list.find((s) => s.id === ids[0]);
      const opts = [...(cur === '__mixed' ? [['__mixed', t('ostyle.mixed')]] : []), ['', t('ostyle.none')], ...list.map((s) => [s.id, s.name + ' (' + s.uses + ')'])];
      kit.rows.push(el('dt', { className: 'bc-mp-wide bc-mp-head', 'data-mp-ostyle-head': '' }, t('ostyle.title')), el('dd', { className: 'bc-mp-wide' }, ''));
      kit.field(t('ostyle.field'), kit.select(opts, cur, 'data-mp-ostyle', (v) => {
        if (v === '__mixed') return;
        run(v ? changeOpenings(ops.map((o) => o.guid), { style: v }) : changeOpenings(ops.map((o) => o.guid), { style: null }), t('ostyle.field'), t('model.verb.changed'));
      }));
      const btns = [];
      if (ops.length === 1 && !sty) btns.push(kit.button(t('ostyle.save'), 'data-mp-ostyle-save', async () => {
        const name = await ask(t('ostyle.save.title'), t('ostyle.save.name'), '', t('ostyle.save.ok'));
        if (name !== null) run(saveOpeningStyle(ops[0].guid, name), t('ostyle.field'), t('model.verb.changed'));
      }));
      if (sty) btns.push(kit.button(t('ostyle.edit'), 'data-mp-ostyle-edit', () => openDialog(sty.id)), kit.button(t('ostyle.free'), 'data-mp-ostyle-free', () => run(changeOpenings(ops.map((o) => o.guid), { style: null }), t('ostyle.field'), t('model.verb.changed'))));
      btns.push(kit.button(t('ostyle.open'), 'data-mp-ostyle-open', () => openDialog('')));
      kit.field('', el('span', {}, ...btns));
    },
  });
  return { openDialog };
}
