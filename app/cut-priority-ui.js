/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cut-priority-ui.js — the Cut priority row of the Properties panel and the project's table of start values (0.14 MW.495, lane 2).
 * cutPriorityBlock({ editor, id, cls, afterEdit, status }) → node | null (null for a class a section never cuts, or no editor)
 * Words come from the lang file; the work is cut-priority.js (one undo step each, through IfcEditor.modelChange).
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { ModelWriter } from './model-write.js';
import { CATEGORY_PRIORITY, categoryOfClass, PRIORITY_MAX } from './section-cut-priority.js';
import { readOwnPriorities, readCategoryTable, setCutPriorityOp, setCategoryOp, CATEGORY_PROPS, typeOfMap, readTypePriority, setTypePriorityOp } from './cut-priority.js';

const catKey = (c) => 'cutpri.cat.' + c.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
const CUT_CLASS = /^Ifc(Wall|Slab|Column|Beam|Member|Covering|Roof|Footing|Plate)/;

export function cutPriorityBlock({ editor, id, cls, afterEdit, status }) {
  const e = editor?.();
  if (!e || !CUT_CLASS.test(cls || '')) return null;
  const w = new ModelWriter(e.W, e.api, e.mid);
  let own = null, table = null, tid = null, typeVal = null;
  try { own = readOwnPriorities(w).get(id) ?? null; table = readCategoryTable(w); tid = typeOfMap(w).get(id) ?? null; if (tid !== null) typeVal = readTypePriority(w, tid); } catch (err) { return null; }
  const cat = categoryOfClass(cls), start = table[cat] ?? CATEGORY_PRIORITY[cat];
  const field = (value, attrs) => el('input', { type: 'number', min: 0, max: PRIORITY_MAX, step: 1, className: 'bc-input', value: value === null ? '' : String(value), ...attrs });
  const change = (op, done) => {
    try { e.modelChange(op, { label: t('cutpri.label'), verb: t('cutpri.verb') }); } catch (err) { status(err.message, true); return; }
    afterEdit(); status(done);
  };
  const input = field(own, { 'data-cutpri': '', placeholder: String(start), 'aria-label': t('cutpri.label') });
  const apply = () => {
    const raw = input.value.trim();
    if (raw !== '' && !(Number.isInteger(Number(raw)) && Number(raw) >= 0 && Number(raw) <= PRIORITY_MAX)) { status(t('cutpri.err'), true); return; }
    change(setCutPriorityOp([id], raw === '' ? null : Number(raw)), t('cutpri.done'));
  };
  input.addEventListener('change', apply);
  const tInput = tid === null ? null : field(typeVal, { 'data-cutpri-type': '', placeholder: String(start), 'aria-label': t('cutpri.type') });
  tInput?.addEventListener('change', () => {
    const raw = tInput.value.trim();
    if (raw !== '' && !(Number.isInteger(Number(raw)) && Number(raw) >= 0 && Number(raw) <= PRIORITY_MAX)) { status(t('cutpri.err'), true); return; }
    change(setTypePriorityOp(tid, raw === '' ? null : Number(raw)), t('cutpri.type.done'));
  });
  const cells = Object.entries(CATEGORY_PROPS).map(([c]) => [c, field(table[c], { 'data-cutpri-cat': c, 'aria-label': t(catKey(c)) })]);
  const save = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-cutpri-save': '', onClick: () => {
    const next = {};
    for (const [c, i] of cells) { const n = Number(i.value); if (!Number.isInteger(n) || n < 0 || n > PRIORITY_MAX) { status(t('cutpri.err'), true); return; } next[c] = n; }
    change(setCategoryOp(next), t('cutpri.table.done'));
  } }, t('cutpri.table.save'));
  return el('div', { className: 'bc-cutpri', 'data-cutpri-block': '' },
    el('label', {}, el('span', {}, t('cutpri.label') + ' '), input),
    tInput ? el('label', {}, el('span', {}, t('cutpri.type') + ' '), tInput) : null,
    el('p', { className: 'bc-muted' }, t('cutpri.hint', { start, cat: t(catKey(cat)) })),
    el('details', {}, el('summary', {}, t('cutpri.table')),
      el('p', { className: 'bc-muted' }, t('cutpri.table.hint')),
      ...cells.map(([c, i]) => el('label', { className: 'd-block' }, el('span', {}, t(catKey(c)) + ' '), i)), save));
}
