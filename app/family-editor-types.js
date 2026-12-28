/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-editor-types.js — two panels of the family editor (family-editor.js), built like family-editor-more.js's from the
 * editor's own helpers `c` ({ E, t, FE, el, input, select, btn, change, L, units, materials, valueControl, parseLen, say }):
 *   typesPanel(c)   Types [data-fe-tab="types"]: the family's sizes as a table (name, then each size parameter); cells edit,
 *                   rows add and remove (not a size elements use), cells paste from the clipboard at the picked cell
 *   planesPanel(c)  Reference planes [data-fe-tab="planes"]: named offsets along x, y or z that box faces and starts may name
 *   planePick(c, s, field) → element | null    under a solid's field: the list of the planes it may name
 * E.sizes is the table being edited ([{ guid, name, values, count, was }]); tableChanges(E) is what Save hands to
 * family-ops.js saveFamily. Pasting is family-csv.js pasteSizes; plane edits are family-edit.js.
 */
import { pasteSizes } from './family-csv.js';
import { sizeParams, sizeValues, evaluateFamily, fieldAxis, planeNames } from './family-model.js';
import { literal, formatNumber } from './expr.js';

/** The editor's copy of the sizes: `was` is what each had when the editor opened. */
export const tableOf = (sizes = []) => sizes.filter((z) => z.guid).map((z) => ({ guid: z.guid, name: z.name, values: { ...z.values }, count: z.count || 0, was: { name: z.name, values: { ...z.values } } }));

/** What Save changes: only the rows edited, added or removed. null when nothing did. */
export function tableChanges(E) {
  const rows = E.sizes || [], keep = new Set(rows.map((z) => z.guid).filter(Boolean));
  const out = {
    update: rows.filter((z) => z.guid && (z.name !== z.was.name || JSON.stringify(z.values) !== JSON.stringify(z.was.values))).map((z) => ({ guid: z.guid, name: z.name, values: z.values, was: z.was })),
    add: rows.filter((z) => !z.guid).map((z) => ({ name: z.name, values: z.values })),
    remove: (E.sizes0 || []).filter((g) => !keep.has(g)),
  };
  return out.update.length || out.add.length || out.remove.length ? out : null;
}

/** A parameter renamed in the editor keeps its values in the table. */
export const renameColumn = (rows, from, to) => rows.map((z) => {
  if (!(from in z.values) || from === to) return z;
  const values = { ...z.values, [to]: z.values[from] };
  delete values[from];
  return { ...z, values };
});

export function typesPanel(c) {
  const { E, t, el, btn, change, L, units, parseLen, materials, valueControl, say } = c;
  const params = sizeParams(E.fam);
  const put = (sizes) => change({ ok: true, fam: E.fam }, { sizes });
  const setRow = (i, patch) => put(E.sizes.map((z, k) => (k === i ? { ...z, ...patch } : z)));
  const colName = (j) => (j ? params[j - 1].label || params[j - 1].key : t('fam.ed.types.name'));
  const cellAttrs = (i, j) => ({ 'data-fe-cell': i + ':' + j, 'aria-label': t('fam.ed.types.cell', { column: colName(j), n: i + 1 }) });
  const rows = E.sizes.map((z, i) => {
    const values = sizeValues(E.fam, z.values);
    const name = el('input', { type: 'text', className: 'bc-input', size: 12, maxLength: 80, placeholder: t('fam.ed.types.autoname'), ...cellAttrs(i, 0) });
    name.value = z.name;
    name.addEventListener('change', () => setRow(i, { name: name.value.replace(/\s+/g, ' ').trim().slice(0, 80) }));
    const rm = btn({ 'data-fe-typerm': String(i), title: z.count ? t('fam.ed.types.inuse') : t('fam.ed.types.remove'), 'aria-label': t('fam.ed.types.remove') }, '', () => { E.pick = null; put(E.sizes.filter((x, k) => k !== i)); }, 'bi-x-lg');
    rm.disabled = !!z.count;
    return el('tr', { 'data-fe-type': String(i) }, el('td', {}, name),
      ...params.map((p, j) => el('td', {}, valueControl({ p, value: values[p.key], L, units, parseLen, t, materials, attrs: cellAttrs(i, j + 1), onChange: (v) => {
        if (v === null) { say(t('fam.err.cell', { column: colName(j + 1), n: i + 1 })); return; }
        setRow(i, { values: { ...z.values, [p.key]: v } });
      } }))),
      el('td', { className: 'bc-muted' }, String(z.count)), el('td', {}, rm));
  });
  const table = el('table', { 'data-fe-types': '' }, el('thead', {}, el('tr', {}, el('th', {}, t('fam.ed.types.name')), ...params.map((p) => el('th', {}, p.label || p.key)), el('th', {}, t('fam.ed.types.placed')), el('th', {}, ''))), el('tbody', {}, ...rows));
  const mark = () => {
    for (const td of table.querySelectorAll('td[aria-current]')) td.removeAttribute('aria-current');
    if (E.pick) table.querySelector(`[data-fe-cell="${E.pick.row}:${E.pick.col}"]`)?.closest('td')?.setAttribute('aria-current', 'true');
  };
  table.addEventListener('focusin', (e) => {
    const at = e.target.getAttribute?.('data-fe-cell');
    if (!at) return;
    const [row, col] = at.split(':').map(Number);
    if (E.pick?.row !== row && E.sizes[row]) c.showType?.(E.sizes[row].values);
    E.pick = { row, col };
    mark();
  });
  mark();
  /** Cells from the clipboard into the table at the picked cell (after the last row when none is picked): all or nothing. */
  const paste = (text) => {
    const r = pasteSizes(E.fam, E.sizes, text, { row: E.pick?.row ?? E.sizes.length, col: E.pick?.col ?? 0, units: units(), materials });
    if (!r.ok) { say(r.errors.slice(0, 3).map((e) => t(e.key, e.fill)).join(' ')); return false; }
    E.pasteOpen = false;
    put(r.table);
    E.typesNote = [t('fam.ed.types.pasted', { n: r.pasted }), ...r.notes.map((n) => t(n.key, n.fill))].join(' ');
    c.render();
    return true;
  };
  // Ctrl+V in a cell: text with several cells fills the table; one value is pasted into the box as usual
  table.addEventListener('paste', (e) => {
    const text = e.clipboardData?.getData('text/plain') || '';
    if (!/[\t\n]/.test(text.replace(/[\r\n]+$/, '')) && e.target.matches?.('input[type="text"]')) return;
    e.preventDefault();
    paste(text);
  });
  const askBox = () => { E.pasteOpen = true; c.render(); table.getRootNode().querySelector('[data-fe-typepastebox]')?.focus(); };
  const out = [el('p', { className: 'bc-muted' }, t('fam.ed.types.note')),
    E.sizes.length ? table : el('p', { className: 'bc-muted', 'data-fe-typesnone': '' }, t('fam.ed.types.none')),
    el('p', { className: 'bc-fe-row' },
      btn({ 'data-fe-typeadd': '' }, t('fam.ed.types.add'), () => { E.pick = { row: E.sizes.length, col: 0 }; put([...E.sizes, { guid: null, name: '', values: sizeValues(E.fam, E.values), count: 0, was: null }]); }, 'bi-plus-lg'),
      btn({ 'data-fe-typepaste': '' }, t('fam.ed.types.paste'), async () => {
        let text = null;
        try { text = await navigator.clipboard.readText(); } catch (e) { text = null; }   // not allowed here: a box to paste into instead
        if (text) paste(text); else askBox();
      }, 'bi-clipboard'))];
  if (E.pasteOpen) {
    const box = el('textarea', { className: 'bc-input', rows: 4, 'data-fe-typepastebox': '', 'aria-label': t('fam.ed.types.pastebox'), placeholder: t('fam.ed.types.pastebox') });
    out.push(box, el('p', { className: 'bc-fe-row' }, btn({ 'data-fe-typepasteput': '' }, t('fam.ed.types.pasteput'), () => paste(box.value), 'bi-check-lg')));
  }
  if (E.typesNote) out.push(el('p', { className: 'bc-muted', role: 'status', 'data-fe-typesnote': '' }, E.typesNote));
  return out;
}

export function planesPanel(c) {
  const { E, t, FE, el, input, select, btn, change, L } = c;
  const planes = E.fam.planes || [];
  const ev = evaluateFamily(E.fam, E.values, { wallThickness: E.wall });
  const at = new Map((ev.ok ? ev.planes : []).map((p) => [p.name, p.at]));
  const axes = [['x', 'x'], ['y', 'y'], ['z', 'z']];
  const rows = planes.map((p) => el('tr', { 'data-fe-plane': p.name },
    el('td', {}, input({ 'data-fe-planename': p.name, 'aria-label': t('fam.ed.planes.name') }, p.name, (v, i) => { if (!change(FE.setPlane(E.fam, p.name, { name: v }))) i.value = p.name; }, 8)),
    el('td', {}, select({ 'data-fe-planeaxis': p.name, 'aria-label': t('fam.ed.planes.axis') }, axes, p.axis, (v) => change(FE.setPlane(E.fam, p.name, { axis: v })))),
    el('td', {}, input({ 'data-fe-planeoffset': p.name, 'aria-label': t('fam.ed.planes.offset') }, p.offset, (v, i) => { if (!change(FE.setPlane(E.fam, p.name, { offset: v }))) i.value = p.offset; }, 9),
      at.has(p.name) && literal(p.offset) === null ? el('span', { className: 'bc-fe-driven', 'data-fe-planeat': p.name }, ' = ' + L(at.get(p.name))) : null),   // i18n-ignore: an equals sign
    el('td', { className: 'bc-muted' }, FE.planeUses(E.fam, p.name).join(', ')),
    el('td', {}, btn({ 'data-fe-planerm': p.name, title: t('fam.ed.planes.remove'), 'aria-label': t('fam.ed.planes.remove') }, '', () => change(FE.removePlane(E.fam, p.name)), 'bi-x-lg'))));
  const axis = select({ 'data-fe-planeaddaxis': '', 'aria-label': t('fam.ed.planes.axis') }, axes, 'z', () => {});
  return [el('p', { className: 'bc-muted' }, t('fam.ed.planes.note')),
    planes.length ? el('table', { 'data-fe-planes': '' }, el('thead', {}, el('tr', {}, el('th', {}, t('fam.ed.planes.name')), el('th', {}, t('fam.ed.planes.axis')), el('th', {}, t('fam.ed.planes.offset')), el('th', {}, t('fam.ed.planes.uses')), el('th', {}, ''))), el('tbody', {}, ...rows))
      : el('p', { className: 'bc-muted', 'data-fe-planesnone': '' }, t('fam.ed.planes.none')),
    el('p', { className: 'bc-fe-row' }, axis, btn({ 'data-fe-planeadd': '' }, t('fam.ed.planes.add'), () => change(FE.addPlane(E.fam, { axis: axis.value })), 'bi-plus-lg'))];
}

/** The planes a solid's field may name, as a list under its box; null when there is none on that axis. */
export function planePick(c, s, field) {
  const { E, t, FE, select, change } = c;
  const names = planeNames(E.fam, fieldAxis(s, field));
  if (!names.length) return null;
  const cur = names.includes(s[field]) ? s[field] : '';
  return select({ 'data-fe-fplane': field, 'aria-label': t('fam.ed.planes.pick', { field }) }, [['', t('fam.ed.planes.typed')], ...names.map((n) => [n, n])], cur, (v) => {
    if (v) { change(FE.setSolid(E.fam, s.id, { [field]: v })); return; }
    // off the plane: the number it stood at, so the face stays where it is
    const ev = evaluateFamily(E.fam, E.values, { wallThickness: E.wall }), p = ev.ok ? ev.planes.find((x) => x.name === cur) : null;
    if (p) change(FE.setSolid(E.fam, s.id, { [field]: formatNumber(p.at) }));
  });
}
