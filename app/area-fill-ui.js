/* SPDX-License-Identifier: Apache-2.0 */
/**
 * area-fill-ui.js — the "Area schemes and color fill" dialog and the color fill of a floor plan (MW.1024), mounted by spaces-ui.js.
 * Scheme and category names come from people and from files: they are written as text nodes and input values only.
 * The dialog commits each change at once (one undo step each) and is drawn again from the model.
 */
import { el } from './ui-util.js';
import { useColors, NO_USE_COLOR, PALETTE, MAX_CATEGORIES, MAX_OWN, MAX_NAME, MAX_CODE } from './area-schemes.js';
import * as OP from './spaces-ops.js';

/** A scheme as the person reads it: the two ready ones by their words, an own one by its name, one the list lacks by its id. */
export const schemeLabel = (t, schemes, id) => { const s = schemes.find((x) => x.id === id); return !s ? id : s.ready ? t('scheme.' + id) : s.name; };
/** The schemes to offer: the list, then ids that areas or boundaries of the model carry and the list does not. */
export function schemeChoices(R, t) {
  const out = R.schemes.map((s) => [s.id, schemeLabel(t, R.schemes, s.id)]);
  for (const x of [...R.areas, ...R.bounds]) if (x.scheme && !out.some((o) => o[0] === x.scheme)) out.push([x.scheme, x.scheme]);
  return out;
}

/**
 * The fills and the legend of a level. ctx: { choice ('use' | 'scheme:<id>'), t, fmtArea, schemes, useColors (chosen: Map),
 * rooms: [{ use, loop }] (the level's rooms), allUses: [every use in the model], areas: [area + loop] of the level }.
 */
export function fillsOf(ctx) {
  const { choice, t } = ctx, fills = [], rows = new Map();
  const add = (key, row, loop) => {
    if (!rows.has(key)) rows.set(key, { ...row, mm2: 0 });
    rows.get(key).mm2 += loop.area;
    fills.push({ poly: loop.poly, holes: loop.holes || [], color: rows.get(key).color });
  };
  let title = '';
  if (choice === 'use') {
    title = t('fill.use');
    const colors = useColors(ctx.allUses, ctx.useColors);
    for (const r of ctx.rooms) add(r.use, { color: r.use ? colors.get(r.use) : NO_USE_COLOR, code: '', name: r.use || t('use.none'), order: r.use ? '0' + r.use : '1' }, r.loop);
  } else if (choice.startsWith('scheme:')) {
    const id = choice.slice(7), s = ctx.schemes.find((x) => x.id === id);
    title = schemeLabel(t, ctx.schemes, id);
    const cats = new Map((s?.categories || []).map((c, i) => [c.code, { ...c, i }]));
    const types = useColors(ctx.areas.map((a) => a.type));   // a scheme with no list: its typed types, one color each
    for (const a of ctx.areas) {
      const c = cats.get(a.category);
      if (c) add('c' + c.code, { color: c.color, code: c.code, name: c.name, order: '0' + String(c.i).padStart(3, '0') }, a.loop);
      else if (!cats.size) add('t' + a.type, { color: types.get(a.type) || PALETTE[0], code: '', name: a.type, order: '0' + a.type }, a.loop);
      else add('', { color: NO_USE_COLOR, code: '', name: t('cat.none'), order: '1' }, a.loop);
    }
  }
  const list = [...rows.values()].sort((a, b) => a.order.localeCompare(b.order, undefined, { numeric: true }));
  return { fills, legend: list.length ? { title, rows: list.map((r) => ({ color: r.color, code: r.code, name: r.name, area: ctx.fmtArea(r.mm2) })) } : null };
}

/** ctx: { A (model-ui), R (spaces-ui state), t, read() (read the model again), level(), meta(label, verb) } */
export function openAreaDialog(ctx) {
  const { A, R, t } = ctx;
  document.querySelector('[data-af-dialog]')?.remove();
  const d = el('dialog', { className: 'bc-dialog bc-areafill', 'data-af-dialog': '', 'aria-label': t('dlg.title') });
  let picked = R.area.scheme;
  const commit = (op, what, verb = 'changed') => { A.commit(op, ctx.meta(what, verb)); ctx.read(); render(); };
  const button = (label, attr, fn, cls = 'btn-line btn-sm-cc') => el('button', { type: 'button', className: cls, [attr]: '', onClick: fn }, label);
  const field = (label, node) => el('label', { className: 'bc-mb-field' }, el('span', {}, label + ' '), node);
  const input = (value, attr, label, fn, extra = {}) => {
    const i = el('input', { type: 'text', className: 'bc-input', value, [attr]: '', 'aria-label': label, ...extra });
    i.addEventListener('change', () => fn(i.value));
    return i;
  };
  const color = (value, attr, label, fn) => { const i = el('input', { type: 'color', className: 'bc-input', value, [attr]: '', 'aria-label': label, style: 'width:3rem;padding:0' }); i.addEventListener('change', () => fn(i.value)); return i; };   // i18n-ignore: CSS

  function fillBlock() {
    const lv = ctx.level(), cur = R.fill.get(lv?.id) || '';
    const here = [...new Set(R.areas.filter((a) => a.storey === lv?.id).map((a) => a.scheme))];
    const opts = [['', t('fill.off')], ['use', t('fill.use')], ...schemeChoices(R, t).filter((o) => here.includes(o[0]) || cur === 'scheme:' + o[0]).map(([id, l]) => ['scheme:' + id, l])];
    const s = el('select', { className: 'bc-mb-select field-cc', 'data-af-fill': '', 'aria-label': t('fill.label') }, ...opts.map(([v, l]) => el('option', { value: v }, l)));
    s.value = cur;
    s.addEventListener('change', () => commit(OP.colorFillOp(lv.guid, s.value), 'fill.what'));
    return el('p', {}, field(t('fill.on', { level: lv?.name || '' }), s));
  }
  function schemeBlock() {
    const choices = schemeChoices(R, t);
    if (!choices.some((o) => o[0] === picked)) picked = choices[0]?.[0] || 'gross';
    const sel = el('select', { className: 'bc-mb-select field-cc', 'data-af-scheme': '', 'aria-label': t('f.scheme') }, ...choices.map(([v, l]) => el('option', { value: v }, l)));
    sel.value = picked;
    sel.addEventListener('change', () => { picked = sel.value; render(); });
    const s = R.schemes.find((x) => x.id === picked);
    const save = (ch) => commit(OP.saveSchemeOp({ id: s.id, name: s.name, total: s.total, categories: s.categories, ...ch }), 'scheme.what');
    const setCat = (i, ch) => save({ categories: s.categories.map((c, j) => (j === i ? { ...c, ...ch, was: c.code } : c)) });
    const out = [el('h3', { className: 'fa-head' }, t('dlg.schemes')), el('p', {}, field(t('f.scheme'), sel), ' ',
      button(t('dlg.add'), 'data-af-new', () => { let n = 1; while (R.schemes.some((x) => x.name === t('dlg.newname', { n }))) n++; A.commit(OP.saveSchemeOp({ name: t('dlg.newname', { n }), categories: [] }), ctx.meta('scheme.what', 'added')); ctx.read(); picked = R.schemes.at(-1).id; render(); }), ' ',
      button(t('dlg.ready'), 'data-af-ready', () => { const name = 'Use areas'; const have = R.schemes.find((x) => x.name === name);   // i18n-ignore: the starter scheme's name is the person's own data
        if (have) { picked = have.id; render(); return; } A.commit(OP.addReadySchemeOp(), ctx.meta('scheme.what', 'added')); ctx.read(); picked = R.schemes.find((x) => x.name === name)?.id || picked; render(); }))];
    if (!s) return [...out, el('p', { className: 'bc-muted' }, t('dlg.unknown', { id: picked }))];
    if (!s.ready) out.push(el('p', {}, field(t('f.name'), input(s.name, 'data-af-name', t('f.name'), (v) => save({ name: v }), { maxlength: String(MAX_NAME) })), ' ',
      button(t('dlg.delete'), 'data-af-delete', () => commit(OP.deleteSchemeOp(s.id), 'scheme.what', 'deleted'))));
    const head = el('tr', {}, ...[t('dlg.code'), t('f.name'), t('dlg.color'), t('dlg.group'), ''].map((h) => el('th', {}, h)));
    const rows = s.categories.map((c, i) => el('tr', { 'data-af-cat': c.code },
      el('td', {}, input(c.code, 'data-af-ccode', t('dlg.code'), (v) => (v.trim() ? setCat(i, { code: v }) : render()), { maxlength: String(MAX_CODE), size: 7 })),
      el('td', {}, input(c.name, 'data-af-cname', t('f.name'), (v) => setCat(i, { name: v }), { maxlength: String(MAX_NAME), size: 30 })),
      el('td', {}, color(c.color, 'data-af-ccolor', t('dlg.color'), (v) => setCat(i, { color: v }))),
      el('td', {}, input(c.group, 'data-af-cgroup', t('dlg.group'), (v) => setCat(i, { group: v }), { maxlength: String(MAX_CODE), size: 6 })),
      el('td', {}, el('button', { type: 'button', className: 'btn-close', 'data-af-cdel': '', 'aria-label': t('dlg.remove', { code: c.code }), style: 'font-size:.7rem', onClick: () => save({ categories: s.categories.filter((x, j) => j !== i) }) }))));   // i18n-ignore: CSS
    if (rows.length) out.push(el('table', { className: 'bc-table', 'data-af-cats': '' }, el('thead', {}, head), el('tbody', {}, ...rows)));
    else out.push(el('p', { className: 'bc-muted' }, t('dlg.nocats')));
    if (s.categories.length < MAX_CATEGORIES) out.push(el('p', {}, button(t('dlg.addcat'), 'data-af-addcat', () => { let n = s.categories.length + 1; while (s.categories.some((c) => c.code === 'C' + n)) n++; save({ categories: [...s.categories, { code: 'C' + n, name: t('dlg.newcat', { n }), color: PALETTE[s.categories.length % PALETTE.length], group: '' }] }); })));
    if (R.schemes.filter((x) => !x.ready).length >= MAX_OWN) out.push(el('p', { className: 'bc-muted' }, t('scheme.err.max')));
    return out;
  }
  function useBlock() {
    if (!R.useList.length) return [];
    const colors = useColors(R.useList, R.data.uses);
    return [el('h3', { className: 'fa-head' }, t('dlg.uses')), el('table', { className: 'bc-table', 'data-af-uses': '' }, el('tbody', {}, ...[...colors].map(([u, c]) =>
      el('tr', {}, el('td', {}, u), el('td', {}, color(c, 'data-af-ucolor', t('dlg.colorof', { name: u }), (v) => commit(OP.useColorOp(u, v), 'fill.what'))))))) ];
  }
  function render() {
    const at = d.scrollTop;
    d.replaceChildren(el('h2', { className: 'bc-dialog-title' }, t('dlg.title')), fillBlock(), ...schemeBlock(), ...useBlock(),
      el('p', { className: 'text-end' }, button(t('dlg.close'), 'data-af-close', () => d.close(), 'btn-cc')));
    d.scrollTop = at;
  }
  d.addEventListener('close', () => d.remove());
  d.addEventListener('keydown', (e) => e.stopPropagation());
  document.body.append(d);
  ctx.read(); render();
  d.showModal();
  return d;
}
