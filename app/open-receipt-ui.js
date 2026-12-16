/* SPDX-License-Identifier: Apache-2.0 */
/**
 * open-receipt-ui.js — the opening receipt on screen (0.14 MW.123; the counting is open-receipt.js). mountOpenReceipt(ctx) is called once by init().
 * ctx: { root, ST, cur() → the active model's entry, status, download(name, bytes, type), select(keys) → picks them in the 3D view and the tree }
 *   → { opened(), open(), close(), stage(which) }
 *   opened()  a file has just been opened (ifc-open-ui.js): the panel of another file goes; a model with a wall BimCraft did not write shows its
 *             receipt once, after the open has finished
 *   open()    File › Opening receipt: the receipt of the active model, counted again
 * Each count is a button [data-rcpt-n="<part>.<group>"]; it picks those elements and lists the first of them under its row. Nothing is written into
 * the model. Test hook: window.bimcraftReceipt.
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { receipt, receiptText, receiptCsv, wordKey, WALL_GROUPS, WALL_WHY, OPENING_GROUPS, FILL_GROUPS } from './open-receipt.js';

const LIST = 30;   // elements named under a clicked row; the CSV holds them all

export function mountOpenReceipt(ctx) {
  const { root, ST, cur, status, download, select } = ctx;
  const S = { r: null, model: null, stamp: '', file: '', chosen: '', timer: 0 };
  let panel = null;

  const entry = () => (ST.mode === 'ifc' ? cur() : null);
  const stampOf = (ent) => (ent.editor?.changes?.length || 0) + ':' + (ent.model.batches?.length || 0) + ':' + (ent.model.triangles || 0);
  function count(ent) {
    S.r = receipt(ent.ifc.api, ent.model.modelID, ent.model);
    S.model = ent.model; S.stamp = stampOf(ent); S.file = ent.name || ST.ifcName || '';
  }

  // ---- rows
  const numberButton = (id, label, list) => el('button', { type: 'button', className: 'bc-rcpt-n btn-line btn-xs-cc' + (S.chosen === id ? ' is-chosen' : ''), 'data-rcpt-n': id, disabled: !list.length,
    'aria-label': label + ': ' + list.length, 'aria-pressed': S.chosen === id ? 'true' : 'false', onClick: () => pick(id) }, String(list.length));
  function row(id, label, list, { sub = false, head = false, mean = '' } = {}) {
    const out = [el('div', { className: 'bc-rcpt-row' + (sub ? ' is-sub' : '') + (head ? ' is-head' : ''), 'data-rcpt-row': id }, numberButton(id, label, list), el('span', {}, label))];
    if (mean && list.length) out.push(el('p', { className: 'bc-muted bc-rcpt-mean' }, mean));
    if (S.chosen === id && list.length) out.push(named(list));
    return out;
  }
  function named(list) {
    const byId = new Map(S.r.items.map((x) => [x.id, x.name]));
    return el('ul', { className: 'bc-rcpt-list', 'data-rcpt-list': '' }, list.slice(0, LIST).map((id) => el('li', {}, '#' + id + (byId.get(id) ? ' · ' + byId.get(id) : ''))),
      list.length > LIST ? el('li', {}, t('rcpt.list.more', { n: list.length - LIST })) : null);
  }
  /** The list a row counts, by its id "<part>.<group>". */
  function listOf(id) {
    const [part, group] = id.split('.'), r = S.r;
    if (part === 'walls') return group === 'all' ? r.walls.ids : group === 'layered' || group === 'curved' ? r.walls[group] : r.walls.groups[group] || r.walls.why[group] || [];
    if (part === 'openings') return group === 'all' ? r.openings.ids : r.openings.groups[group] || [];
    const p = r[part];
    return group === 'all' ? p.ids : group === 'hostNoShape' ? p.hostNoShape : p.groups[group] || [];
  }

  function pick(id) {
    const ent = entry();
    if (!ent) { close(); status(t('rcpt.needs'), true); return; }
    if (ent.model !== S.model || stampOf(ent) !== S.stamp) count(ent);   // edited or another model made active: count again
    const [part, group] = id.split('.'), list = listOf(id);
    S.chosen = id;
    let chosen = list, said;
    if (part === 'openings') {
      const show = S.r.openings.show;
      chosen = group === 'all' ? [...new Set(OPENING_GROUPS.flatMap((g) => show[g]))] : show[group] || [];
      said = !chosen.length ? 'rcpt.selected.none' : group === 'filled' ? 'rcpt.selected.fills' : 'rcpt.selected.hosts';
      if (group === 'all') said = '';
    } else said = 'rcpt.selected.' + part;
    select(chosen.map((x) => (ent.model.keyBase || 0) + x));
    // the openings' total picks what stands for all of them: the status line of the pick itself says how many
    if (said) status(t(said, { n: list.length, m: chosen.length }));
    render();
    panel.querySelector(`[data-rcpt-n="${id}"]`)?.focus();
  }

  // ---- saving
  function save(kind) {
    const stem = (S.file || 'model').replace(/\.[^.]*$/, '').replace(/[^\p{L}\p{N}_.-]+/gu, '_');
    const name = stem + '-receipt.' + (kind === 'csv' ? 'csv' : 'txt');
    const text = kind === 'csv' ? '﻿' + receiptCsv(S.r, t) : receiptText(S.r, t, { file: S.file });
    download(name, new TextEncoder().encode(text), kind === 'csv' ? 'text/csv;charset=utf-8' : 'text/plain;charset=utf-8');
    status(t('rcpt.saved', { name }));
  }

  // ---- the panel
  function render() {
    if (!panel || panel.hidden || !S.r) return;
    const r = S.r, top = panel.scrollTop;
    const walls = [...row('walls.all', t('rcpt.walls'), r.walls.ids, { head: true })];
    for (const g of WALL_GROUPS) {
      walls.push(...row('walls.' + g, t(wordKey('rcpt.w.', g)), r.walls.groups[g], { mean: t(wordKey('rcpt.mean.w.', g)) }));
      if (g !== 'editable') for (const w of WALL_WHY) if ((w === 'parts') === (g === 'noShape') && r.walls.why[w].length) walls.push(...row('walls.' + w, t(wordKey('rcpt.why.', w)), r.walls.why[w], { sub: true }));
    }
    walls.push(...row('walls.layered', t('rcpt.layered'), r.walls.layered), ...row('walls.curved', t('rcpt.curved'), r.walls.curved));
    const openings = [...row('openings.all', t('rcpt.openings'), r.openings.ids, { head: true })];
    for (const g of OPENING_GROUPS) openings.push(...row('openings.' + g, t(wordKey('rcpt.o.', g)), r.openings.groups[g], { mean: t(wordKey('rcpt.mean.o.', g)) }));
    const fills = ['doors', 'windows'].map((part) => {
      const p = r[part], out = [...row(part + '.all', t('rcpt.' + part), p.ids, { head: true })];
      if (p.total) for (const g of FILL_GROUPS) out.push(...row(part + '.' + g, t(wordKey('rcpt.f.', g)), p.groups[g], { mean: t(wordKey('rcpt.mean.f.', g)) }));
      if (p.hostNoShape.length) out.push(...row(part + '.hostNoShape', t('rcpt.f.host-no-shape'), p.hostNoShape, { sub: true }));
      return el('section', { 'data-rcpt-part': part }, out);
    });
    panel.replaceChildren(
      el('div', { className: 'bc-rcpt-head' }, el('strong', {}, t('rcpt.title')), el('button', { type: 'button', className: 'bc-linkbtn', 'data-rcpt-close': '', onClick: close }, t('rcpt.close'))),
      el('p', { className: 'bc-muted' }, t('rcpt.lead', { file: S.file })),
      el('section', { 'data-rcpt-part': 'walls' }, walls), el('section', { 'data-rcpt-part': 'openings' }, openings), ...fills,
      el('p', { className: 'bc-muted' }, t('rcpt.note')),
      el('div', { className: 'bc-find-row' },
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-rcpt-text': '', onClick: () => save('txt') }, t('rcpt.save.text')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-rcpt-csv': '', onClick: () => save('csv') }, t('rcpt.save.csv'))));
    panel.scrollTop = top;
  }
  /** Over the top left corner of the 3D view (under the toolbars), so the Properties and the tree stay readable. */
  function place() {
    if (!panel || panel.hidden) return;
    const view = ST.viewer?.renderer?.domElement?.getBoundingClientRect();
    const r = view?.width ? view : root.querySelector('.bc-stage')?.getBoundingClientRect();
    if (!r) return;
    // the toolbar and the model bar float over the top of the view
    const under = Math.max(r.top, ...[...root.querySelectorAll('[data-toolbar], [data-modelbar]')].map((b) => b.getBoundingClientRect()).filter((b) => b.height && b.top < r.top + r.height / 2).map((b) => b.bottom));
    const x = Math.max(8, Math.min(r.left + 8, window.innerWidth - panel.offsetWidth - 8)), y = Math.max(8, Math.min(under + 8, window.innerHeight - 280));
    panel.style.left = x + 'px'; panel.style.top = y + 'px';
    panel.style.maxHeight = Math.max(220, Math.min(window.innerHeight - y - 56, window.innerHeight - 16)) + 'px';   // clear of the status line
  }
  function show() {
    if (!panel) {
      panel = el('aside', { className: 'bc-rcpt', 'data-rcpt': '', role: 'dialog', 'aria-label': t('rcpt.title') });
      panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
      root.appendChild(panel);
      window.addEventListener('resize', place);
    }
    panel.hidden = false;
    render(); place();
    requestAnimationFrame(place);   // the toolbars settle their height a frame after a file opens
  }
  function open() {
    const ent = entry();
    if (!ent) { status(t('rcpt.needs'), true); return; }
    clearTimeout(S.timer);
    S.chosen = '';
    count(ent);
    show();
    panel.scrollTop = 0;
  }
  function close() { clearTimeout(S.timer); if (panel) panel.hidden = true; }
  function opened() {
    close();
    S.r = null; S.model = null; S.chosen = '';
    const model = ST.model;
    S.timer = setTimeout(() => {   // after the open has drawn and said what it opened
      const ent = entry();
      if (!ent || ent.model !== model) return;
      try { count(ent); } catch (e) { console.warn('opening receipt:', e); return; }   // i18n-ignore: a console note
      if (S.r.foreign) show();
    }, 600);
  }
  const stage = (which) => { if (which !== 'ifc') close(); };

  /** Count and show again, when it is open (walls were made editable). */
  function refresh() { const ent = entry(); if (!ent || !panel || panel.hidden) return; setTimeout(() => { if (!panel.hidden && entry() === ent) { count(ent); render(); } }, 1200); }

  const api = { opened, open, close, stage, refresh, state: () => ({ open: !!panel && !panel.hidden, r: S.r }) };
  window.bimcraftReceipt = api;   // for tests
  return api;
}
