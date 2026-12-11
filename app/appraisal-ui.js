/* SPDX-License-Identifier: Apache-2.0 */
/**
 * appraisal-ui.js (0.14 MW.132): the Development appraisal panel (appraisal.js does the sums). Opened from Tools › Development
 * appraisal and from a massing option's row (mass-options-ui.js). The areas are a kept massing option's, or the open model's by use.
 * The figures are the person's own and are kept in this browser only (localStorage "bimcraft.appraisal"): never in the model, the
 * autosave, a shared session or the settings export; this module has no op and never calls modelChange. Nothing is sent anywhere.
 * mountAppraisal(host): host = bimcraft.js designHost + { programUi }. Test hook: window.bimcraftAppraisal = { open(id?), close(), changed(), results() }.
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { ModelWriter } from './model-write.js';
import { readOptionSets, DEFAULT_SET } from './mass-options.js';
import { parseProgram, cleanProgram } from './program-mass.js';
import { appraise, parseFigure, optionAreas, modelAreas, readModelAreas, ratesToCsv, ratesFromCsv, reportRows, reportCsv, useKey, cleanUse, RATE_FIELDS, DEAL_FIELDS, RESULT_LINES } from './appraisal.js';

export const STORE_KEY = 'bimcraft.appraisal';
const clone = () => ({ rates: {}, deal: {}, currency: '', share: '', split: false, uses: {} });

export function mountAppraisal(host) {
  if (!host.root) return null;
  const S = { open: false, pick: '', other: '', kept: clone(), sources: [], storage: true, note: '' };
  let panel = null, frame = null;

  // ---- what is kept (this browser only)
  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      const k = clone();
      if (raw && typeof raw === 'object') {
        for (const f of ['rates', 'deal', 'uses']) if (raw[f] && typeof raw[f] === 'object') k[f] = raw[f];
        k.currency = String(raw.currency || '').slice(0, 12);
        k.share = String(raw.share || '').slice(0, 8);
        k.split = raw.split === true;
      }
      S.kept = k;
    } catch (e) { S.storage = false; }
  }
  function keep() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S.kept)); S.storage = true; }
    catch (e) { S.storage = false; }   // blocked or full: the figures stay while the page is open
  }

  // ---- areas
  const program = () => { const text = host.programUi?.state?.text || ''; return cleanProgram(parseProgram(text)).rows; };
  const shareText = () => (S.kept.share !== '' ? S.kept.share : String(host.programUi?.state?.eff ?? ''));
  const share = () => { const n = parseFigure(shareText()); return n > 0 && n <= 100 ? n : null; };
  function readSources() {
    const out = [];
    const e = host.editor();
    if (e) {
      try {
        const w = new ModelWriter(e.W, e.api, e.mid), sets = readOptionSets(w);
        const rooms = S.kept.split ? program() : [];
        for (const s of sets) {
          for (const o of s.options) {
            const set = s.set === DEFAULT_SET ? t('massopt.set.default') : s.set;
            out.push({ id: 'opt:' + o.guid, current: o.current, name: sets.length > 1 ? set + ' · ' + o.option : o.option, areas: optionAreas(o, { share_pct: share(), split: S.kept.split, rooms, uses: S.kept.uses, fallback: t('appr.use.building') }) });
          }
        }
        const m = modelAreas(readModelAreas(w), { share_pct: share(), fallback: t('appr.use.building') });
        if (m.rows.length) out.push({ id: 'model', name: t(m.from === 'areas' ? 'appr.source.areas' : 'appr.source.rooms'), from: m.from, areas: m.rows });
      } catch (err) { console.warn(err); }
    }
    S.sources = out;
    if (!out.some((s) => s.id === S.pick)) S.pick = (out.find((s) => s.current) || out[0])?.id || '';
    if (S.other === S.pick || !out.some((s) => s.id === S.other)) S.other = '';
  }
  const chosen = () => [S.pick, S.other].map((id) => S.sources.find((s) => s.id === id)).filter(Boolean);

  // ---- the sums
  const deal = () => Object.fromEntries(DEAL_FIELDS.map((f) => [f, parseFigure(S.kept.deal[f]) ?? null]));
  const ratesName = (use) => Object.keys(S.kept.rates).find((k) => useKey(k) === useKey(use));
  const columns = () => chosen().map((s) => ({ name: s.name, source: s.id, areas: s.areas, deal: deal(), rates: S.kept.rates, share_pct: share(), result: appraise({ areas: s.areas, rates: S.kept.rates, ...deal() }) }));

  // ---- words for figures
  const clean0 = (n) => (Math.abs(n) < 0.005 ? 0 : n);   // never "-0"
  const money = (n) => (n === null || n === undefined ? '–' : clean0(n).toLocaleString('en-US', { maximumFractionDigits: 2 }) + (S.kept.currency ? ' ' + S.kept.currency : ''));
  const area = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  const pct = (n) => clean0(n).toLocaleString('en-US', { maximumFractionDigits: 1 }) + ' %';

  function input(value, label, attrs, onText) {
    const i = el('input', { type: 'text', inputMode: 'decimal', className: 'bc-fee-in field-cc', value: value ?? '', 'aria-label': label, autocomplete: 'off', ...attrs });
    const mark = () => { if (attrs.inputMode !== 'text' && parseFigure(i.value) === undefined) i.setAttribute('aria-invalid', 'true'); else i.removeAttribute('aria-invalid'); };
    i.addEventListener('input', () => { mark(); onText(i.value); keep(); update(); });
    mark();
    return i;
  }
  const button = (key, attr, fn, off) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', [attr]: '', onClick: fn, disabled: !!off }, t(key));
  const sourceSelect = (value, attr, label, none, onPick) => {
    const s = el('select', { className: 'select-cc', [attr]: '', 'aria-label': label }, [...(none ? [el('option', { value: '' }, none)] : []), ...S.sources.filter((x) => !none || x.id !== S.pick).map((x) => el('option', { value: x.id }, x.name))]);
    s.value = value;
    s.addEventListener('change', () => { onPick(s.value); build(); });
    return s;
  };
  const useList = () => {
    const m = new Map();
    for (const s of chosen()) for (const a of s.areas) if (!m.has(useKey(a.use))) m.set(useKey(a.use), a.use);
    return [...m.values()];
  };

  function build() {
    if (!panel || !S.open) return;
    readSources();
    const head = el('div', { className: 'bc-fee-head' }, el('strong', {}, t('appr.title')), el('button', { type: 'button', className: 'bc-linkbtn', 'data-appr-close': '', onClick: close }, t('appr.close')));
    const kids = [head, el('p', { className: 'bc-muted' }, t('appr.sentence')), el('p', { className: 'bc-muted', 'data-appr-kept': '' }, t(S.storage ? 'appr.kept' : 'appr.kept.blocked'))];
    if (!S.sources.length) { panel.replaceChildren(...kids, el('p', { 'data-appr-none': '' }, t('appr.none'))); return; }

    kids.push(el('div', { className: 'bc-find-row' },
      el('label', {}, t('appr.areas') + ' ', sourceSelect(S.pick, 'data-appr-source', t('appr.areas'), '', (v) => { S.pick = v; })),
      S.sources.length > 1 ? el('label', {}, t('appr.compare') + ' ', sourceSelect(S.other, 'data-appr-compare', t('appr.compare'), t('appr.compare.none'), (v) => { S.other = v; })) : null,
      el('label', {}, t('appr.share') + ' ', (() => { const i = input(shareText(), t('appr.share'), { 'data-appr-share': '', className: 'bc-fee-in field-cc bc-fee-short' }, (v) => { S.kept.share = v; }); i.addEventListener('change', build); return i; })())));
    if (share() === null) kids.push(el('p', { className: 'bc-note', 'data-appr-noshare': '' }, t('appr.share.none')));

    const split = el('input', { type: 'checkbox', 'data-appr-split': '' });
    split.checked = S.kept.split;
    split.addEventListener('change', () => { S.kept.split = split.checked; keep(); build(); });
    kids.push(el('label', { className: 'bc-check' }, split, ' ' + t('appr.split')));
    if (S.kept.split) {
      const names = [...new Map(program().map((r) => [useKey(r.name), r.name])).values()];
      kids.push(el('p', { className: 'bc-muted' }, t(names.length ? 'appr.split.note' : 'appr.split.none')));
      if (names.length) {
        kids.push(el('div', { className: 'bc-find-row bc-appr-roomuses' }, names.map((n) => {
          const given = Object.keys(S.kept.uses).find((k) => useKey(k) === useKey(n));
          const i = input(given ? S.kept.uses[given] : '', t('appr.split.use', { room: n }), { 'data-appr-roomuse': n, inputMode: 'text', maxLength: 60 }, (v) => { delete S.kept.uses[given || n]; if (cleanUse(v)) S.kept.uses[n] = cleanUse(v); });
          i.addEventListener('change', build);
          return el('label', {}, n + ' ', i);
        })));
      }
    }

    // the uses: areas and the person's rates
    const rows = useList().map((use) => {
      const have = ratesName(use);
      const cell = (f) => el('td', {}, input(have ? S.kept.rates[have][f + '_text'] ?? S.kept.rates[have][f] ?? '' : '', t('appr.rate.of', { rate: t('appr.rate.' + f), use }), { ['data-appr-rate']: f, 'data-use': use }, (v) => {
        const k = ratesName(use) || use;
        const r = (S.kept.rates[k] ||= {});
        r[f] = parseFigure(v) ?? null;
        r[f + '_text'] = v;
        if (RATE_FIELDS.every((x) => !String(r[x + '_text'] ?? r[x] ?? '').trim())) delete S.kept.rates[k];
      }));
      return el('tr', { 'data-appr-use': use }, el('th', { scope: 'row' }, use), el('td', { className: 'n', 'data-appr-gross': '' }), el('td', { className: 'n', 'data-appr-net': '' }), el('td', { className: 'n', 'data-appr-eff': '' }), ...RATE_FIELDS.map(cell));
    });
    kids.push(el('div', { className: 'bc-fee-scroll' }, el('table', { className: 'bc-fee-table', 'data-appr-uses': '' },
      el('thead', {}, el('tr', {}, ...['use', 'gross', 'net', 'eff'].map((c) => el('th', { scope: 'col' }, t('appr.col.' + c))), ...RATE_FIELDS.map((f) => el('th', { scope: 'col' }, t('appr.rate.' + f))))),
      el('tbody', {}, rows))));
    if (S.other) kids.push(el('p', { className: 'bc-muted' }, t('appr.areas.first', { name: chosen()[0].name })));
    if (chosen().some((s) => s.areas.some((a) => a.derived))) kids.push(el('p', { className: 'bc-muted', 'data-appr-derived': '' }, t('appr.derived')));

    // the deal
    const cur = input(S.kept.currency, t('appr.currency'), { 'data-appr-currency': '', inputMode: 'text', maxLength: 12, className: 'bc-fee-in field-cc bc-fee-short' }, (v) => { S.kept.currency = v.trim().slice(0, 12); });
    kids.push(el('div', { className: 'bc-appr-deal' },
      ...DEAL_FIELDS.map((f) => el('label', {}, el('span', {}, t('appr.deal.' + f)), input(S.kept.deal[f] ?? '', t('appr.deal.' + f), { 'data-appr-deal': f }, (v) => { S.kept.deal[f] = v; }))),
      el('label', {}, el('span', {}, t('appr.currency')), cur)));

    // the result
    kids.push(el('div', { className: 'bc-fee-scroll' }, el('table', { className: 'bc-fee-table bc-appr-result', 'data-appr-result': '' },
      el('thead', {}, el('tr', {}, el('th', {}, ''), ...chosen().map((s) => el('th', { scope: 'col', className: 'n' }, s.name)))),
      el('tbody', {}, RESULT_LINES.map((k) => el('tr', { 'data-appr-line': k, className: ['cost', 'profit', 'breakeven_land'].includes(k) ? 'is-current' : '' }, el('th', { scope: 'row' }, t('appr.line.' + k)), ...chosen().map(() => el('td', { className: 'n' }))))))),
      el('div', { 'data-appr-notes': '', role: 'status' }),
      el('ul', { className: 'bc-muted bc-appr-rules' }, ['build', 'value', 'share', 'finance', 'breakeven'].map((k) => el('li', {}, t('appr.rule.' + k)))));

    const file = el('input', { type: 'file', accept: '.csv,text/csv', hidden: true, 'data-appr-file': '' });
    file.addEventListener('change', async () => {
      const f = file.files?.[0]; file.value = '';
      if (!f) return;
      const r = ratesFromCsv(await f.text());
      if (!r) { host.status(t('appr.rates.bad', { file: f.name }), true); return; }
      for (const [use, v] of Object.entries(r.rates)) { delete S.kept.rates[ratesName(use) || use]; S.kept.rates[use] = v; }
      keep(); build();
      host.status(t(r.bad ? 'appr.rates.loaded.some' : 'appr.rates.loaded', { n: Object.keys(r.rates).length, bad: r.bad, file: f.name }), !!r.bad);
    });
    const none = !Object.keys(S.kept.rates).length;
    kids.push(
      el('div', { className: 'bc-find-row' },
        button('appr.rates.save', 'data-appr-rates-save', () => { const name = 'appraisal-rates.csv'; host.download(name, ratesToCsv(S.kept.rates), 'text/csv'); }),
        button('appr.rates.load', 'data-appr-rates-load', () => file.click()),
        button('appr.rates.clear', 'data-appr-rates-clear', () => { S.kept.rates = {}; keep(); build(); host.status(t('appr.rates.cleared')); }), file),
      el('p', { className: 'bc-muted' }, t(none ? 'appr.rates.empty' : 'appr.rates.note')),
      el('div', { className: 'bc-find-row' },
        button('appr.print', 'data-appr-print', print),
        button('appr.csv', 'data-appr-csv', () => host.download(baseName() + '-appraisal.csv', reportCsv(report(true)), 'text/csv'))));
    panel.replaceChildren(...kids);
    update();
  }

  /** The figures, without rebuilding the boxes: a box being typed in keeps its text and the caret. */
  function update() {
    if (!panel || !S.open) return;
    const cols = columns();
    if (!cols.length) return;
    const first = new Map(cols[0].result.lines.map((l) => [useKey(l.use), l]));
    for (const tr of panel.querySelectorAll('[data-appr-use]')) {
      const l = first.get(useKey(tr.dataset.apprUse));
      tr.querySelector('[data-appr-gross]').textContent = l ? area(l.gross_m2) : '–';
      tr.querySelector('[data-appr-net]').textContent = l ? area(l.net_m2) : '–';
      tr.querySelector('[data-appr-eff]').textContent = l && l.efficiency !== null ? pct(l.efficiency * 100) : '–';
    }
    for (const tr of panel.querySelectorAll('[data-appr-line]')) {
      const k = tr.dataset.apprLine;
      tr.querySelectorAll('td').forEach((td, i) => { const v = cols[i]?.result[k] ?? null; td.textContent = k === 'profit_on_cost_pct' ? (v === null ? '–' : pct(v)) : money(v); });
    }
    const notes = [];
    for (const c of cols) {
      const R = c.result;
      if (R.missing.length) notes.push(el('p', { className: 'bc-note', 'data-appr-missing': '' }, t('appr.missing', { name: c.name, uses: R.missing.map((u) => (u + ' (' + R.lacks[u].map((x) => t('appr.lacks.' + x)).join(', ') + ')')).join('; ') })));
      if (R.breakeven_land !== null && R.breakeven_land < 0) notes.push(el('p', { className: 'bc-note', 'data-appr-negative': '' }, t('appr.breakeven.negative', { name: c.name })));
    }
    const R = cols[0].result;
    if (R.land === null) notes.push(el('p', { className: 'bc-muted', 'data-appr-noland': '' }, t('appr.noland')));
    if (R.notTyped.length) notes.push(el('p', { className: 'bc-muted', 'data-appr-nottyped': '' }, t('appr.counted.nothing', { list: R.notTyped.map((f) => t('appr.deal.' + f)).join('; ') })));
    panel.querySelector('[data-appr-notes]')?.replaceChildren(...notes);
  }

  // ---- print and CSV
  const baseName = () => String(host.fileName() || 'model').replace(/\.ifc$/i, '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').slice(0, 80) || 'model';
  /** forFile: plain numbers (a spreadsheet reads them); on paper they are grouped. */
  function report(forFile) {
    const plain = (n) => (n === null || n === undefined ? '–' : String(Math.round(clean0(n) * 100) / 100));
    return reportRows(columns(), {
      t, currency: S.kept.currency,
      money: forFile ? plain : (n) => money(n),
      area: forFile ? plain : area,
      pct: forFile ? (n) => plain(n) + ' %' : pct,
    });
  }
  function print() {
    frame?.remove();
    frame = el('iframe', { className: 'bc-appr-print', 'data-appr-printframe': '', 'aria-hidden': 'true', tabIndex: -1 });
    document.body.append(frame);
    const d = frame.contentDocument;
    d.title = t('appr.title') + ' · ' + baseName();
    d.body.style.cssText = 'font:11px/1.4 sans-serif;color:#000;background:#fff;margin:12mm';
    let table = null;
    for (const r of report(false)) {
      if (!r.length) { table = null; d.body.appendChild(d.createElement('br')); continue; }
      if (r.length === 1) { table = null; const p = d.createElement('div'); p.textContent = r[0]; d.body.appendChild(p); continue; }
      if (!table) { table = d.createElement('table'); table.style.borderCollapse = 'collapse'; d.body.appendChild(table); }
      const tr = table.insertRow();
      for (const c of r) { const td = tr.insertCell(); td.textContent = c; td.style.cssText = 'border:1px solid #999;padding:2px 6px;text-align:left'; }
    }
    frame.contentWindow.focus();
    frame.contentWindow.print();
  }

  // ---- open and close
  function open(id) {
    S.open = true;
    load();
    if (id) { S.pick = id; if (S.other === id) S.other = ''; }
    if (!panel) {
      panel = el('aside', { className: 'bc-fee-panel bc-appr-panel', 'data-appr': '', role: 'dialog', 'aria-label': t('appr.title') });
      panel.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') close(); });   // letters typed here are not tool keys
      host.root.appendChild(panel);
    }
    panel.hidden = false;
    build();
  }
  function close() { S.open = false; if (panel) panel.hidden = true; }
  /** An edit, undo or another model: the areas are read again. A box being typed in is left alone. */
  function changed() { if (S.open && !panel?.contains(document.activeElement)) build(); }

  // not [hidden]: the command registry refuses a hidden button (input-bimcraft.js why), so the opener is only not displayed
  const opener = el('button', { type: 'button', className: 'bc-appr-opener', tabIndex: -1, 'data-appr-open': '', 'aria-hidden': 'true', onClick: () => (S.open ? close() : open()) });
  host.root.appendChild(opener);
  const api = { open, close, changed, results: () => columns().map((c) => ({ name: c.name, source: c.source, areas: c.areas, result: c.result })) };
  if (typeof window !== 'undefined') window.bimcraftAppraisal = api;
  return api;
}
