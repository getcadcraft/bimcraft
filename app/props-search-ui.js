/* SPDX-License-Identifier: Apache-2.0 */
/**
 * props-search-ui.js: the search boxes of MW.76. Matching rules: props-search-core.js.
 *   propSearchBar(host, grid)   the box above the Properties grid: narrows the rows to those whose set, name or value holds every word,
 *                               marks the match, shows "4 of 212", opens the sets that have a match (nothing is saved of that), Esc / clear
 *                               brings all rows back, Ctrl+F with the pointer over the panel comes here. Rows keep working (edit as before).
 *   mountToolSearch(root)       the same box in the options of the wall, door, window, slab, roof and stair tools once the tool has more
 *                               than eight settings; it narrows the settings and marks the name.
 * The text is one value for the page session (kept while you click from element to element and tool to tool); it is never put in a file.
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { words, matchRow, markRanges, cleanQuery } from './props-search-core.js';

let typed = '';   // the text of the box, kept while the person clicks from element to element (not in the file)
const MAX_PLAIN = 8;   // a tool bar gets the box above this many settings
const TOOLS = ['wall', 'door', 'window', 'floor', 'drawfloor', 'roof', 'stair'];

/** Put the text into `node` with the matching letters in <mark>; the first call keeps the plain text to start from. */
function markInto(node, ws) {
  if (node.dataset.psOrig === undefined) node.dataset.psOrig = node.textContent;
  const text = node.dataset.psOrig;
  const ranges = markRanges(text, ws);
  if (!ranges.length) { if (node.textContent !== text) node.textContent = text; return false; }
  const kids = [];
  let p = 0;
  for (const [a, b] of ranges) {
    if (a > p) kids.push(document.createTextNode(text.slice(p, a)));
    kids.push(el('mark', { className: 'bc-psearch-mark' }, text.slice(a, b)));
    p = b;
  }
  if (p < text.length) kids.push(document.createTextNode(text.slice(p)));
  node.replaceChildren(...kids);
  return true;
}
const unmark = (node) => { if (node.dataset.psOrig !== undefined && node.textContent !== node.dataset.psOrig) node.textContent = node.dataset.psOrig; };

/** The box: input, clear button, count. onText(words, raw) runs on every change; returns { node, input, count, set }. */
function box(onText, label, ph) {
  const input = el('input', { type: 'text', className: 'field-cc bc-psearch-input', placeholder: ph || t('psearch.ph'), 'aria-label': label, autocomplete: 'off', spellcheck: false, maxLength: 200, 'data-psearch-input': '' });
  const clear = el('button', { type: 'button', className: 'btn-icon-cc bc-psearch-clear', title: t('psearch.clear'), 'aria-label': t('psearch.clear'), hidden: true, 'data-psearch-clear': '' }, el('i', { className: 'bi bi-x-lg', 'aria-hidden': 'true' }));
  const count = el('span', { className: 'bc-psearch-count', role: 'status', 'aria-live': 'polite', 'data-psearch-count': '' });
  const node = el('div', { className: 'bc-psearch', role: 'search' }, input, clear, count);
  const set = (v, silent) => {
    typed = cleanQuery(v);
    if (input.value !== typed) input.value = typed;
    clear.hidden = !typed;
    if (!silent) onText(words(typed), typed);
  };
  input.addEventListener('input', () => set(input.value));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && input.value) { e.preventDefault(); e.stopPropagation(); set(''); }
  });
  clear.addEventListener('click', () => { set(''); input.focus(); });
  input.value = typed; clear.hidden = !typed;
  return { node, input, count, set };
}

/* ------------------------------------------------------------------------------------------------ the Properties panel */
export function propSearchBar(host, grid) {
  const rowText = (row) => {
    const c = row.querySelector('.pg-value');
    const f = c && c.querySelector('input:not([type="checkbox"]),select,textarea,.pg-ro');
    if (!f) return '';
    if (f.tagName === 'SELECT') return f.selectedOptions[0] ? f.selectedOptions[0].textContent : '';
    if (f.classList.contains('pg-ro')) return f.textContent;
    return f.value || '';
  };
  const catOf = (row) => row.closest('section.pg-cat')?.querySelector('.pg-cat-n')?.textContent || '';
  let shownOnly = false;   // true while the grid is drawn from our narrowing (a rebuild by the grid itself puts it right again)
  const none = el('p', { className: 'bc-psearch-none', hidden: true }, t('psearch.none'));

  function apply() {
    const ws = words(typed);
    const rows = [...host.querySelectorAll('.pg-row')];
    for (const r of rows) {
      const lb = r.querySelector('.pg-label');
      r.hidden = false; r.classList.remove('bc-psearch-hit');
      if (lb) unmark(lb);
      const val = r.querySelector('.pg-ro'); if (val) unmark(val);
    }
    for (const n of host.querySelectorAll('.pg-cat-n')) unmark(n);
    for (const s of host.querySelectorAll('section.pg-cat')) s.hidden = false;
    if (!ws.length) {
      ui.count.textContent = '';
      none.hidden = true;
      if (shownOnly) { shownOnly = false; try { grid.sort(grid.sort()); } catch (e) { /* the grid is gone */ } }   // the grid's own open and closed sets come back
      return;
    }
    shownOnly = true;
    let n = 0;
    const open = new Set();
    for (const r of rows) {
      const lb = r.querySelector('.pg-label'), val = rowText(r), cat = catOf(r);
      const hit = matchRow([cat, lb ? lb.dataset.psOrig ?? lb.textContent : '', val], ws);
      r.hidden = !hit;
      if (!hit) continue;
      n++;
      if (lb) markInto(lb, ws);
      const ro = r.querySelector('.pg-ro');
      if (ro) markInto(ro, ws);
      if (matchRow([val], ws) || (ro && markRanges(ro.textContent, ws).length)) r.classList.add('bc-psearch-hit');   // a typed value is a box: the row carries the sign
      const sec = r.closest('section.pg-cat'); if (sec) open.add(sec);
    }
    for (const s of host.querySelectorAll('section.pg-cat')) {
      if (!open.has(s)) { s.hidden = true; continue; }
      const b = s.querySelector('.pg-cat-b'), body = s.querySelector('.pg-rows');
      if (b) { b.setAttribute('aria-expanded', 'true'); const ic = b.querySelector('i'); if (ic) ic.className = 'bi bi-chevron-down'; markInto(b.querySelector('.pg-cat-n'), ws); }
      if (body) body.hidden = false;
    }
    ui.count.textContent = t('psearch.count', { n, total: rows.length });
    none.hidden = n > 0;
  }
  const ui = box(apply, t('psearch.props.label'));
  // a click on a set head, a sort button or the grid's own box rebuilds the grid; put the narrowing back right after
  const again = () => { if (typed) queueMicrotask(apply); };
  host.addEventListener('click', again);
  host.addEventListener('keydown', again);
  host.addEventListener('change', again);
  if (typed) queueMicrotask(apply); else ui.count.textContent = '';
  return { node: el('div', { className: 'bc-psearch-wrap', 'data-bc-psearch': 'props' }, ui.node, none), input: ui.input, apply };
}

/** Ctrl+F (or Cmd+F) with the pointer over the Properties panel goes to its box; anywhere else the key is left alone. */
export function mountPropSearchKey(panel) {
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || (e.key !== 'f' && e.key !== 'F')) return;
    if (!panel.matches(':hover')) return;
    const i = panel.querySelector('[data-psearch-input]');
    if (!i) return;
    e.preventDefault(); e.stopPropagation();
    i.focus(); i.select();
  }, true);
}

/* ------------------------------------------------------------------------------------------------ tool settings */
const CONTROLS = 'select, input:not([type="hidden"]), textarea';

/** The settings of a row: its direct children that hold a control (a label with a box, or a box on its own). `all` also counts the ones the tool
 *  keeps hidden for another mode (a tool "has" them); without it only the settings in view, including those our own narrowing hides. */
export function settingItems(row, all) {
  return [...row.children].filter((c) => !c.hasAttribute('data-bc-psearch') && (all || !c.hidden || c.dataset.psHidden !== undefined) && (c.matches(CONTROLS) || c.querySelector(CONTROLS)));
}
function itemParts(item) {
  const c = item.matches(CONTROLS) ? item : item.querySelector(CONTROLS);
  const names = [...item.querySelectorAll('span')].filter((s) => !s.closest('select')).map((s) => s.dataset.psOrig ?? s.textContent);
  const parts = [...names, c?.getAttribute('aria-label') || '', c?.getAttribute('title') || ''];
  if (c) parts.push(c.tagName === 'SELECT' ? (c.selectedOptions[0]?.textContent || '') : (c.value || ''));
  return parts;
}

export function mountToolSearch(root) {
  const rows = TOOLS.map((k) => root.querySelector('[data-mopts="' + k + '"]')).filter(Boolean);
  const boxes = new Map();   // row → { wrap, ui }
  function applyRow(row) {
    const ws = words(typed), items = settingItems(row), b = boxes.get(row);
    let n = 0;
    for (const it of items) {
      const lbl = [...it.querySelectorAll('span')].filter((s) => !s.closest('select') && !s.classList.contains('visually-hidden'));
      lbl.forEach(unmark); it.classList.remove('bc-psearch-hit');
      if (it.hidden && it.dataset.psHidden === undefined) continue;   // not in this mode: the tool's own business
      const hit = matchRow(itemParts(it), ws);
      it.hidden = !hit;
      if (hit) delete it.dataset.psHidden; else it.dataset.psHidden = '1';
      if (hit) { n++; if (ws.length) { it.classList.add('bc-psearch-hit'); lbl.forEach((s) => markInto(s, ws)); } }
    }
    if (b) b.ui.count.textContent = ws.length ? t('psearch.count', { n, total: items.length }) : '';
  }
  function sync(row) {
    if (row.hidden) return;
    const b = boxes.get(row);
    const want = settingItems(row, true).length > MAX_PLAIN;
    if (want && !b) {
      const ui = box(() => boxes.forEach((_, r) => applyRow(r)), t('psearch.tool.label'), t('psearch.tool.ph'));
      const wrap = el('div', { className: 'bc-psearch-wrap bc-psearch-tool', 'data-bc-psearch': 'tool' }, ui.node);
      boxes.set(row, { wrap, ui });
      row.insertBefore(wrap, row.firstChild);
    } else if (!want && b) { b.wrap.remove(); boxes.delete(row); for (const c of row.children) if (c.dataset.psHidden !== undefined) { c.hidden = false; delete c.dataset.psHidden; c.classList.remove('bc-psearch-hit'); } return; }
    if (want) { const bx = boxes.get(row); if (bx.wrap.parentElement !== row) row.insertBefore(bx.wrap, row.firstChild); if (bx.ui.input.value !== typed) bx.ui.set(typed, true); applyRow(row); }
  }
  let busy = false;
  const run = () => { if (busy) return; busy = true; try { rows.forEach(sync); } finally { busy = false; } };
  const mo = new MutationObserver(() => { if (!busy) queueMicrotask(run); });
  for (const r of rows) mo.observe(r, { childList: true, attributes: true, attributeFilter: ['hidden'] });
  run();
  return { run, rows: () => rows, stop: () => mo.disconnect() };
}

export const searchText = () => typed;
export const setSearchText = (v) => { typed = cleanQuery(v); };
