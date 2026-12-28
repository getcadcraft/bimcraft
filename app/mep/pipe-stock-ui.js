/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/pipe-stock-ui.js — Build › Pipe cut plan (suggestion s-3359), through mep-ui.js. The stock lengths, joints and workshop
 * offcuts per material and size; the purchasing list; the cutting plan drawn stock length by stock length; CSV of both lists.
 * The figures follow the typing; Save writes the settings into the model as one undo step (mep/pipe-stock.js). The model's
 * geometry is not changed. Test hook: window.bimcraftPipeStock = { open(), plan() }.
 */
import { gatherModel, planStock, readSettings, saveSettings, rowFor, cleanSettings, purchaseRows, cutRows, STOCK_JOINTS } from './pipe-stock.js';
import { modelSpecs, specOfMaterial, isSpecMaterial } from './pipe-specs.js';
import { syncMepData } from './pipe-specs-model.js';
import { csvOf } from './spools.js';
import { systemLabel } from '../mep-model.js';
import { parseLen, fmtLen } from '../model-units.js';
import { ModelWriter } from '../model-write.js';
import { el } from '../ui-util.js';

/** How many stock lengths are drawn (the lists and the CSV always have all of them). */
const DRAWN = 80;

export function mountPipeStock(modelUi, A) {
  const t = (...a) => A.t(...a);
  let last = null;

  function open() {
    if (!A.ed()) { A.host.status(t('mep.spec.err.nomodel'), true); return; }
    A.root.querySelector('[data-pstk-dialog]')?.remove();
    let gathered, saved;
    try {
      const w = new ModelWriter(A.ed().W, A.ed().api, A.ed().mid);
      syncMepData(w);
      gathered = gatherModel(w, new Map(modelSpecs().map((s) => [s.id, s.joint])));
      saved = readSettings(w);
    } catch (e) { console.error(e); A.host.status(t(e.key || 'model.err.failed', { why: e.message }), true); return; }
    if (!gathered.groups.length) { A.host.status(t('mep.stk.none'), true); return; }

    const L = (mm) => fmtLen(mm, A.units());
    const material = (g) => { const s = specOfMaterial(g.mat); return s ? t('mep.spec.mat', { name: s.name }) : isSpecMaterial(g.mat) ? t('mep.spec.gone') : t('mep.mat.' + g.mat) + (g.cls ? ' ' + g.cls : ''); };
    const words = { col: (k) => t('mep.stk.col.' + k), material, joint: (k) => t('mep.stk.joint.' + k), item: (k) => t('mep.stk.item.' + k), valve: (k) => t('mep.valve.' + k), source: (k) => t('mep.stk.source.' + k), system: (k) => systemLabel('pipe', k), yes: t('mep.stk.yes'), no: t('mep.stk.no') };
    const bad = new Set();

    const input = (value, attr, label, size = 7) => el('input', { type: 'text', className: 'bc-input bc-num', value, size, [attr]: '', 'aria-label': label });
    const list = (values) => values.map(L).join('; ');
    const readList = (inp) => {
      const out = [];
      let wrong = false;
      for (const part of inp.value.split(/;|,(?=\s)/)) { if (!part.trim()) continue; const v = parseLen(part.trim(), A.units()); if (Number.isFinite(v) && v > 0) out.push(v); else wrong = true; }
      inp.classList.toggle('is-invalid', wrong);
      if (wrong) bad.add(inp); else bad.delete(inp);
      return out;
    };

    const glob = {};
    const globals = el('div', { className: 'bc-pstk-globals' }, ...['kerf', 'trim', 'end', 'keep', 'min'].map((k) => {
      glob[k] = input(L(saved[k]), 'data-pstk-' + k, t('mep.stk.g.' + k));
      return el('label', { className: 'bc-pspec-f', title: t('mep.stk.g.' + k + '.title') }, el('span', {}, t('mep.stk.g.' + k)), glob[k]);
    }));

    const rows = gathered.groups.map((g) => {
      const row = rowFor(saved, g), name = material(g) + ' ' + g.label;
      const stock = input(list(row.stock), 'data-pstk-stock', t('mep.stk.c.stock') + ': ' + name, 14);
      const offcuts = input(list(row.offcuts), 'data-pstk-offcuts', t('mep.stk.c.offcuts') + ': ' + name, 18);
      const joint = el('select', { className: 'bc-mb-select field-cc', 'data-pstk-joint': '', 'aria-label': t('mep.stk.c.joint') + ': ' + name }, ...STOCK_JOINTS.map((j) => el('option', { value: j, selected: j === row.joint }, t('mep.stk.joint.' + j))));
      const len = g.pieces.reduce((s, p) => s + p.length, 0);
      return { g, stock, offcuts, joint, tr: el('tr', { 'data-pstk-group': g.key }, el('th', { scope: 'row' }, name), el('td', { className: 'bc-num' }, L(len)), el('td', {}, stock), el('td', {}, joint), el('td', {}, offcuts)) };
    });

    // settings the model holds for sizes that are not drawn now are kept
    function settings() {
      const s = { rows: { ...saved.rows } };
      for (const k of Object.keys(glob)) {
        const v = parseLen(glob[k].value, A.units()), ok = Number.isFinite(v) && (k === 'end' || v >= 0);
        glob[k].classList.toggle('is-invalid', !ok);
        if (ok) { s[k] = v; bad.delete(glob[k]); } else { s[k] = saved[k]; bad.add(glob[k]); }
      }
      for (const r of rows) {
        const stock = readList(r.stock);
        s.rows[r.g.key] = { stock, joint: r.joint.value, offcuts: readList(r.offcuts) };
      }
      return cleanSettings(s);
    }

    const out = el('div', { className: 'bc-pstk-out', 'data-pstk-out': '' });
    const table = (data, attr) => el('div', { className: 'bc-pspec-scroll' }, el('table', { className: 'bc-table', [attr]: '' },
      el('thead', {}, el('tr', {}, ...data[0].map((c) => el('th', { scope: 'col' }, String(c))))),
      el('tbody', {}, ...data.slice(1).map((r) => el('tr', {}, ...r.map((c) => el('td', {}, String(c))))))));

    function bar(g, b) {
      const pct = (v) => (100 * v / b.stock) + '%';
      const seg = (cls, len, text, title) => { const s = el('span', { className: 'bc-pstk-seg ' + cls, title }, text); s.style.width = pct(len); return s; };
      const kids = b.cuts.map((c) => seg('is-cut', c.cut, c.id, c.id + ' · ' + L(c.cut)));
      if (b.drop > 0) kids.push(seg(b.reusable ? 'is-keep' : 'is-waste', b.drop, b.reusable ? L(b.drop) : '', t(b.reusable ? 'mep.stk.offcut' : 'mep.stk.waste') + ' · ' + L(b.drop)));
      return el('li', { 'data-pstk-bar': b.id },
        el('span', { className: 'bc-pstk-name' }, b.id + ' · ' + g.label + ' · ' + L(b.stock) + (b.source === 'offcut' ? ' · ' + t('mep.stk.source.offcut') : '')),
        el('span', { className: 'bc-pstk-bar' }, ...kids),
        el('span', { className: 'bc-sub bc-pstk-cuts' }, b.cuts.map((c) => c.id + ' ' + L(c.cut)).join(' + ') + (b.drop > 0 ? ' · ' + t(b.reusable ? 'mep.stk.offcut' : 'mep.stk.waste') + ' ' + L(b.drop) : '')));
    }

    function draw() {
      const plan = planStock(gathered, settings());
      last = plan;
      const T = plan.totals;
      const buy = purchaseRows(plan, words).map((r, i) => (i && typeof r[4] === 'number' ? [...r.slice(0, 4), L(r[4]), r[5]] : r));
      const bars = [];
      let n = 0, total = 0;
      for (const g of plan.groups) { total += g.bars.length; const show = g.bars.slice(0, Math.max(0, DRAWN - n)); n += show.length; if (show.length) bars.push(el('h4', { className: 'bc-pstk-h' }, material(g) + ' ' + g.label), el('ul', { className: 'bc-pstk-bars' }, ...show.map((b) => bar(g, b)))); }
      out.replaceChildren(...[
        ...plan.problems.map((p) => el('p', { className: 'bc-input-err', role: 'alert', 'data-pstk-problem': p.problem }, t('mep.stk.problem.' + p.problem, { what: material(p) + ' ' + p.label }))),
        el('p', { 'data-pstk-totals': '' }, t('mep.stk.totals', { installed: L(T.installed), pieces: T.pieces, bars: T.newBars, bought: L(T.bought), offcuts: T.offcutsUsed, joints: T.joints, keep: L(T.reusable), waste: L(T.waste) })),
        el('h3', { className: 'bc-h bc-pstk-h' }, t('mep.stk.buy')), table(buy, 'data-pstk-buy'),
        el('h3', { className: 'bc-h bc-pstk-h' }, t('mep.stk.plan')),
        el('p', { className: 'bc-sub bc-pstk-key' }, ...['is-cut', 'is-keep', 'is-waste'].flatMap((c, i) => [el('span', { className: 'bc-pstk-chip ' + c, 'aria-hidden': 'true' }), t(['mep.stk.piece', 'mep.stk.offcut', 'mep.stk.waste'][i]) + '  '])),
        ...bars,
        total > n ? el('p', { className: 'bc-sub' }, t('mep.stk.more', { n: total - n })) : null,
      ].filter(Boolean));
    }

    let timer = 0;
    const later = () => { clearTimeout(timer); timer = setTimeout(draw, 250); };
    const base = () => String(A.host.fileName?.() || 'model').replace(/\.[^.]+$/, '');
    const csvButton = (key, attr, make, file) => {
      const b = el('button', { type: 'button', className: 'btn-line btn-sm-cc', [attr]: '' }, t(key));
      b.addEventListener('click', () => { draw(); A.host.download(base() + file, '\ufeff' + csvOf(make(last, words)), 'text/csv'); });
      return b;
    };
    const dlg = el('dialog', { className: 'bc-dialog bc-dialog-wide bc-pstk', 'aria-labelledby': 'bc-pstk-h', 'data-pstk-dialog': '' },
      el('form', { method: 'dialog' },
        el('h2', { className: 'bc-h', id: 'bc-pstk-h' }, t('mep.stk.title')),
        el('p', { className: 'bc-muted' }, t('mep.stk.note')),
        globals,
        el('div', { className: 'bc-pspec-scroll' }, el('table', { className: 'bc-table', 'data-pstk-settings': '' },
          el('thead', {}, el('tr', {}, ...['pipe', 'total', 'stock', 'joint', 'offcuts'].map((k) => el('th', { scope: 'col' }, t('mep.stk.c.' + k))))),
          el('tbody', {}, ...rows.map((r) => r.tr)))),
        el('p', { className: 'bc-sub' }, t('mep.stk.listhint')),
        out,
        el('p', { className: 'bc-lib-actions' },
          csvButton('mep.stk.csv.buy', 'data-pstk-csvbuy', purchaseRows, '-pipe-purchasing.csv'),
          csvButton('mep.stk.csv.cut', 'data-pstk-csvcut', cutRows, '-pipe-cut-list.csv'),
          el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', value: 'ok', 'data-pstk-save': '' }, t('mep.stk.save')),
          el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'cancel', formnovalidate: true, 'data-pstk-close': '' }, t('mep.stk.close')))));
    dlg.addEventListener('input', later);
    dlg.addEventListener('change', later);
    dlg.querySelector('form').addEventListener('submit', (e) => {
      if (e.submitter?.value !== 'ok') return;
      const s = settings();
      if (bad.size) { e.preventDefault(); [...bad][0].focus(); return; }
      A.commit(saveSettings(s), { label: t('mep.stk.title'), verb: t('model.verb.changed') });
      A.host.status(t('mep.stk.saved'));
    });
    dlg.addEventListener('close', () => { clearTimeout(timer); dlg.remove(); });
    A.root.append(dlg);
    draw();
    dlg.showModal();
  }

  for (const b of A.root.querySelectorAll('[data-pstk-open]')) if (!b.dataset.bound) { b.dataset.bound = '1'; b.addEventListener('click', () => { const m = b.closest('details'); if (m) m.open = false; open(); }); }
  const api = { open, plan: () => last };
  if (typeof window !== 'undefined') window.bimcraftPipeStock = api;   // for tests
  return api;
}
