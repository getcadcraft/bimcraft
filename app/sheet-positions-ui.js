/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-positions-ui.js : MW.298, the dialogs for saved view positions (the data is sheet-positions.js, kept by views-model.js).
 * views-ui.js hands in what it owns (ctx): el, t, icon, dialog, btn, field, W (the model writer), run (commit an op → message | null), status.
 *   savePositionDialog(ctx, { views, area, onSaved })   asks a name and the anchor; saves one slot per placed view (same name = replaces that one)
 *   applyPositionDialog(ctx, { sheets: [{ id, label }] | null, apply(position, sheetIds) → { text, error } })   the list of saved positions (apply, rename, delete);
 *        sheets given (the Project browser): tick the sheets it goes on
 *   slotMenuItems(ctx, position list, onPick)           helper for "Move to saved position"
 *   resultText(t, name, { moved, skipped, off: [labels] }) → the one result line
 */
import { ANCHORS, makePosition } from './sheet-positions.js';
import { readSheetPositions, saveSheetPositions } from './views-model.js';

export function resultText(t, name, { moved = 0, skipped = 0, off = [], sheets = 1 }) {
  const parts = [t('model.sp.applied', { name, moved, sheets })];
  if (skipped) parts.push(t(skipped === 1 ? 'model.sp.skipped.one' : 'model.sp.skipped.many', { n: skipped }));
  if (off.length) parts.push(t(off.length === 1 ? 'model.sp.off.one' : 'model.sp.off.many', { sheets: off.join(', ') }));
  return parts.join(' ');
}

export function savePositionDialog(ctx, { views, area, onSaved }) {
  const { el, t, dialog, btn, field, W, run, status } = ctx;
  if (!views.length) { status(t('model.sp.noviews'), true); return; }
  const name = el('input', { type: 'text', className: 'bc-input', 'data-svp-name': '', maxLength: 60, value: '' });
  const anchor = el('select', { className: 'select-cc', 'data-svp-anchor': '' }, ...ANCHORS.map((a) => el('option', { value: a }, t('model.sp.anchor.' + a))));
  dialog({ 'data-svp-save-dialog': '' }, t('model.sp.save.title'), [el('p', { className: 'bc-muted' }, t('model.sp.save.note', { n: views.length })), field(t('model.sp.name'), name), field(t('model.sp.anchor'), anchor)],
    [btn('ok', t('model.sp.save'), { 'data-svp-save-ok': '' }, true), btn('cancel', t('model.gp.cancel'))], (what) => {
      if (what !== 'ok') return null;
      const nm = name.value.replace(/\s+/g, ' ').trim();
      if (!nm) return t('model.sp.err.name');
      const list = readSheetPositions(W()), have = list.find((p) => p.name.toLowerCase() === nm.toLowerCase());
      if (!have && list.length >= 40) return t('model.sp.err.many');
      const p = makePosition({ name: nm, anchor: anchor.value, views, area, id: have?.id || null });
      const why = run(saveSheetPositions(have ? list.map((x) => (x.id === have.id ? p : x)) : [...list, p]), { label: nm, verb: t('model.verb.changed') });
      if (!why) { status(t('model.sp.saved', { name: nm, n: p.slots.length })); onSaved?.(p); }
      return why;
    });
}

export function applyPositionDialog(ctx, { sheets, apply }) {
  const { el, t, dialog, btn, field, W, run, status } = ctx;
  const pick = el('select', { className: 'select-cc', 'data-svp-pick': '' });
  const nm = el('input', { type: 'text', className: 'bc-input', 'data-svp-rename': '', maxLength: 60 });
  const out = el('p', { className: 'bc-sh-sel', 'data-svp-result': '', role: 'status' });
  const checks = (sheets || []).map((s) => { const c = el('input', { type: 'checkbox', 'data-svp-sheet': s.id, checked: !!s.on }); return { s, c }; });
  const fill = (keep) => {
    const list = readSheetPositions(W());
    pick.replaceChildren(...list.map((p) => el('option', { value: p.id }, `${p.name} · ${t('model.sp.anchor.' + p.anchor)} · ${p.slots.length}`)));
    if (keep && list.some((p) => p.id === keep)) pick.value = keep;
    nm.value = list.find((p) => p.id === pick.value)?.name || '';
    for (const b of [applyBtn, renBtn, delBtn]) b.disabled = !list.length;
    if (!list.length) out.textContent = t('model.sp.none');
  };
  const cur = () => readSheetPositions(W()).find((p) => p.id === pick.value) || null;
  const mk = (label, attrs, fn) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', ...attrs, onClick: fn }, label);
  const applyBtn = mk(t('model.sp.apply'), { 'data-svp-apply': '' }, () => {
    const p = cur(); if (!p) return;
    const ids = sheets ? checks.filter((x) => x.c.checked).map((x) => x.s.id) : null;
    if (sheets && !ids.length) { out.textContent = t('model.sp.err.nosheets'); return; }
    const r = apply(p, ids);
    out.textContent = r.error || r.text; status(r.error || r.text, !!r.error);
  });
  const renBtn = mk(t('model.sp.rename'), { 'data-svp-rename-btn': '' }, () => {
    const p = cur(), n = nm.value.replace(/\s+/g, ' ').trim(); if (!p) return;
    if (!n) { out.textContent = t('model.sp.err.name'); return; }
    const why = run(saveSheetPositions(readSheetPositions(W()).map((x) => (x.id === p.id ? { ...x, name: n } : x))), { label: n, verb: t('model.verb.changed') });
    out.textContent = why || t('model.sp.renamed', { name: n }); fill(p.id);
  });
  const delBtn = mk(t('model.sp.delete'), { 'data-svp-delete': '' }, () => {
    const p = cur(); if (!p) return;
    const why = run(saveSheetPositions(readSheetPositions(W()).filter((x) => x.id !== p.id)), { label: p.name, verb: t('model.verb.deleted') });
    out.textContent = why || t('model.sp.deleted', { name: p.name }); fill();
  });
  pick.addEventListener('change', () => { nm.value = cur()?.name || ''; });
  fill();
  dialog({ 'data-svp-apply-dialog': '' }, t('model.sp.apply.title'),
    [el('p', { className: 'bc-muted' }, t(sheets ? 'model.sp.apply.note.sheets' : 'model.sp.apply.note')), field(t('model.sp.pick'), pick),
      ...(sheets ? [el('fieldset', { className: 'bc-sh-sel', 'data-svp-sheets': '' }, el('legend', {}, t('model.sp.sheets')), ...checks.map(({ s, c }) => el('label', {}, c, ' ' + s.label)))] : []),
      el('div', { className: 'bc-sh-sel' }, applyBtn), field(t('model.sp.name'), nm), el('div', { className: 'bc-sh-sel' }, renBtn, delBtn), out],
    [btn('close', t('model.sp.close'))], () => null);
}
