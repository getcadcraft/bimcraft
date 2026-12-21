/* SPDX-License-Identifier: Apache-2.0 */
/**
 * keynote-ui.js (MW.1093): the Keynote line of Properties for any pick. A box with a list under it: typing narrows the project's keynote table
 * (keynote-table.js findKeynotes: only the first 30 lines are ever drawn, so a table of 5,000 stays quick); Enter or a click sets the key on every
 * picked element in one undo step; an empty box clears it; elements that differ show "varies". With no table in the project the line offers
 * "Load a keynote file…", which saves the table in the model. mui-props.js decorate() draws this block.
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { ModelWriter } from './model-write.js';
import { val } from './ifc-util.js';
import { parseKeynoteFile } from './keynotes.js';
import { readKeynoteTable, saveKeynoteTableOp, keynoteOp, keynoteOf, findKeynotes } from './keynote-table.js';

/** The file chooser that loads a keynote file into the project (also the sheet editor's way: the same reader). */
export function loadKeynoteFile({ commit, host, e, after }) {
  const input = el('input', { type: 'file', accept: '.txt,.csv,.tsv,.tab,text/plain,text/csv', hidden: true, 'data-keynote-file': '' });
  input.addEventListener('change', async () => {
    const f = input.files[0]; if (!f) return;
    const parsed = parseKeynoteFile(await f.text());
    if (!parsed.rows) { host.status(t('model.sh.legend.badfile'), true); return; }
    let told = false;
    commit((editor) => {
      const r = saveKeynoteTableOp(parsed, f.name)(editor);
      if (!told) { told = true; queueMicrotask(() => { host.status(t('keynote.loaded', { n: parsed.rows, name: f.name }) + (parsed.bad ? ' ' + t('keynote.bad', { n: parsed.bad }) : '')); after?.(); }); }
      return r;
    }, { label: t('keynote.what', { name: f.name }), verb: t('model.verb.changed'), onError: (err, why) => host.status(why, true) });
  });
  return input;
}

export function keynoteBlock(ctx) {
  const { ed, kb, commit, selectedKeys, host } = ctx;
  const keys = selectedKeys();
  if (!keys.length) return null;
  const e = ed();
  if (!e?.api) return null;
  const w = new ModelWriter(e.W, e.api, e.mid);
  // the elements a mark can be put on: not a mark or other annotation, a grid, a space, a level or the project itself
  const takes = (x) => { try { return !/^IFC(ANNOTATION|GRID|SPACE|BUILDINGSTOREY|BUILDING|SITE|PROJECT|OPENINGELEMENT|VIRTUALELEMENT)/.test(String(e.api.GetNameFromTypeCode(x.line.type) || '').toUpperCase()); } catch (err) { return true; } };
  const picked = keys.map((k) => ({ id: k - kb(), line: e.api.GetLine(e.mid, k - kb(), false) })).filter((x) => x.line?.GlobalId && takes(x));
  if (!picked.length) return null;
  const guids = picked.map((x) => val(x.line.GlobalId));
  let table = { rows: [], source: '' };
  try { table = readKeynoteTable(w); } catch (err) { console.error(err); }
  const have = [...new Set(picked.map((x) => keynoteOf(w, x.id)))];
  const row = (label, ...c) => el('div', { style: 'display:flex;flex-wrap:wrap;gap:.35rem;align-items:center;margin:.25rem 0' }, el('span', { className: 'bc-sub' }, label), ...c);   // i18n-ignore: CSS
  const say = (text, bad) => host.status(text, bad);
  const file = loadKeynoteFile({ commit, host, e });
  const loadBtn = (label) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-keynote-load': '', title: t('keynote.load.title'), onClick: () => file.click() }, label);
  if (!table.rows.length) {
    return el('div', { 'data-model-keynote': '', style: 'margin:.5rem 0' }, el('strong', {}, t('keynote.title')), row(t('keynote.prop'), loadBtn(t('keynote.load')), file));   // i18n-ignore: CSS
  }
  const input = el('input', { type: 'text', className: 'bc-input', 'data-keynote-input': '', autocomplete: 'off', role: 'combobox', 'aria-expanded': 'false', 'aria-label': t('keynote.prop'), placeholder: have.length > 1 ? t('keynote.varies') : t('keynote.type'), value: have.length === 1 ? have[0] : '' });
  const list = el('ul', { 'data-keynote-list': '', role: 'listbox', hidden: true, style: 'list-style:none;margin:.15rem 0;padding:0;max-height:12rem;overflow:auto;border:1px solid var(--line,#ccc);width:100%' });   // i18n-ignore: CSS
  const words = el('span', { className: 'bc-muted', 'data-keynote-words': '' }, have.length === 1 && have[0] ? (table.rows.find((r) => r.key.toLowerCase() === have[0].toLowerCase())?.text || '') : '');
  let shown = [], at = -1;
  const draw = () => {
    shown = findKeynotes(table.rows, input.value, 30);
    list.replaceChildren(...shown.map((r, i) => el('li', { role: 'option', 'data-keynote-option': r.key, 'aria-selected': String(i === at), style: 'padding:.15rem .4rem;cursor:pointer' + (i === at ? ';background:var(--accent-soft,#dde)' : '') },   // i18n-ignore: CSS
      el('strong', {}, r.key), ' ' + r.text)));
    list.hidden = !shown.length; input.setAttribute('aria-expanded', String(!list.hidden));
    for (const li of list.children) li.addEventListener('mousedown', (ev) => { ev.preventDefault(); choose(li.getAttribute('data-keynote-option')); });
  };
  const apply = (key) => {
    let told = false;
    commit((editor) => {
      const r = keynoteOp(guids, key)(editor);
      if (!told) { told = true; queueMicrotask(() => say(key ? t('keynote.set', { key, n: r.counts.set }) : t('keynote.cleared', { n: r.counts.cleared }))); }
      return r;
    }, { label: key ? t('keynote.label.set', { key, n: guids.length }) : t('keynote.label.clear', { n: guids.length }), verb: t('model.verb.changed'), onError: (err, why) => say(why, true) });
  };
  const choose = (key) => { list.hidden = true; input.value = key; apply(key); };
  input.addEventListener('input', () => { at = -1; draw(); });
  input.addEventListener('focus', draw);
  input.addEventListener('blur', () => setTimeout(() => { list.hidden = true; }, 120));
  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); if (list.hidden) draw(); at = Math.max(-1, Math.min(shown.length - 1, at + (ev.key === 'ArrowDown' ? 1 : -1))); draw(); return; }
    if (ev.key === 'Escape') { list.hidden = true; return; }
    if (ev.key !== 'Enter') return;
    ev.preventDefault();
    const typed = input.value.trim();
    if (!typed) { if (have.some(Boolean)) apply(null); return; }
    const exact = table.rows.find((r) => r.key.toLowerCase() === typed.toLowerCase());
    const pick = at >= 0 ? shown[at] : exact || (shown.length === 1 ? shown[0] : null);
    if (pick) choose(pick.key); else say(t('model.err.keynote.notin', { key: typed }), true);
  });
  return el('div', { 'data-model-keynote': '', style: 'margin:.5rem 0' }, el('strong', {}, t('keynote.title')), row(t('keynote.prop'), input, words), list,   // i18n-ignore: CSS
    row(t('keynote.file'), el('span', { className: 'bc-muted' }, t('keynote.source', { n: table.rows.length, name: table.source || '-' })), loadBtn(t('keynote.replace')), file));
}
