/* SPDX-License-Identifier: Apache-2.0 */
/**
 * project-overview-ui.js: the window "Project overview" (MW.1638; the data is project-overview.js).
 *   mountProjectOverview(host) → { open(), read(), refresh(), pdf(), printHtml(), setPrintHook(fn), lastMs }
 *   host = { ST, root, status, download, models, showTab(name), revealRightPanel(), revealPaletteOf(node), renderClash() }
 *   dialog [data-po-dialog]; a card [data-po-card=id] with [data-po-line] (data-tone) and its one button [data-po-go=id];
 *   [data-po-refresh] [data-po-print] [data-po-pdf] [data-po-close]. It only reads: no check is run from here.
 */
import './project-overview-words.js';
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { ModelWriter } from './model-write.js';
import { overview, overviewFiles } from './project-overview.js';
import { docPdf } from './doc-pdf.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function mountProjectOverview(host) {
  const { ST, root, status, download } = host;
  let dlg = null, data = null, files = [], grid = null, lede = null, hook = null, turn = 0;
  const editor = () => (ST.mode === 'ifc' && ST.model && ST.editor?.mid != null ? ST.editor : null);

  function context() {
    const e = editor(), r = ST.idsUi?.session?.state;
    return {
      w: e ? new ModelWriter(e.W, e.api, e.mid) : null,
      models: ST.mode === 'ifc' ? host.models : [],
      active: ST.mode === 'ifc' ? ST.ifcName : '',
      issues: ST.issues || [],
      requirements: r?.result?.counts ? { ...r.result.counts, name: r.ids?.info?.title || r.record?.name || '' } : null,
      changes: e ? { unsaved: e.unsavedSteps, isNew: e.isNew, recovered: e.recovered } : null,
    };
  }
  /** The cards as they are now; the two that read files are filled in by readFiles. */
  function collect() {
    data = overview(context());
    for (const f of files) data.cards[data.cards.findIndex((c) => c.id === f.id)] = f;
    return data;
  }
  async function vaultNow() {
    const S = ST.vaultUi?.state, ref = ST.vaultRef;
    if (!editor() || !S?.vault || !ref || ref.tag !== ST.modelTag || S.folder !== ref.folder) return null;
    return { fs: S.vault.fs, id: ref.id, rec: await S.vault.file(ref.id) };
  }
  async function readFiles() {
    const mine = ++turn;
    let vault = null; try { vault = await vaultNow(); } catch (e) { console.warn('project overview: documents', e); }   // i18n-ignore: console
    const got = await overviewFiles({ vault, folder: ST.folder?.scan || null });
    if (mine !== turn) return;
    files = got;
    for (const f of files) {
      data.cards[data.cards.findIndex((c) => c.id === f.id)] = f;
      grid?.querySelector('[data-po-card="' + f.id + '"]')?.replaceWith(cardNode(f));
    }
  }

  // ---- the tools the cards open
  const q = (sel) => root.querySelector(sel) || document.querySelector(sel);
  const press = (sel) => { const b = q(sel); if (!b) return false; b.click(); return true; };
  function show(node) {
    if (!node) return false;
    const side = node.closest('.bc-left') ? 'left' : node.closest('.bc-right') ? 'right' : '';
    const sp = window.ccShellPanels;
    if (side && sp?.panels) { const p = sp.panels().find((x) => x.id === side); if (p?.hidden) sp.show(side); if (p?.showing === false) sp.activate(side); }
    for (let n = node; n; n = n.parentElement) if (n.tagName === 'DETAILS') n.open = true;
    host.revealPaletteOf?.(node);
    node.scrollIntoView({ block: 'nearest' });
    (node.querySelector('summary, select, button, input, a[href]') || node).focus?.({ preventScroll: true });
    return true;
  }
  async function drawOn() {
    const b = q('[data-model-toggle]');
    if (b && b.getAttribute('aria-pressed') !== 'true') b.click();
    for (let i = 0; i < 100 && q('[data-msched-sec]')?.hidden; i++) await new Promise((ok) => setTimeout(ok, 50));
  }
  const tab = (name) => { host.revealRightPanel(); host.showTab(name); return show(q('[data-rpane="' + name + '"]')); };
  const GO = {
    projectinfo: () => ST.projectInfoUi?.open(),
    models: () => show(q('[data-models-sec]')),
    sheets: async () => { await drawOn(); press('[data-res-sheetsopen]'); },   // the drawing set needs Draw, as File › Sheets does
    schedules: async () => { await drawOn(); show(q('[data-msched-sec]')); },
    deliverables: () => window.bimcraftDeliverables?.open(),
    dates: () => { window.bimcraftDeliverables?.open(); window.bimcraftDeliverables?.setView('dates'); },
    parties: () => ST.responsibilitiesUi?.open(),
    issues: () => tab('issues'),
    clash: () => { const d = q('[data-clash-details]'); if (d) { show(d); host.renderClash?.(); } },
    requirements: () => { press('[data-ids-open]'); show(q('[data-ids-details]')); },
    designchecks: () => { const b = document.querySelector('[data-rtab="design"]'); if (b) b.hidden = false; tab('design'); },
    options: () => show(q('[data-mw286-details]')),
    changes: () => show(q('[data-changes]')),
    documents: () => press('[data-vault-open]'),
    folder: () => press('.bc-left [data-pick-folder]'),
    dashboard: () => (ST.dashUi ? ST.dashUi.open() : press('[data-dash-open]')),
  };
  async function go(id) {
    dlg?.close();
    try { await GO[id]?.(); } catch (e) { status(String(e?.message || e), true); }
  }

  // ---- the window
  const lineNodes = (c) => (c.lines.length ? [el('dl', { className: 'bc-po-lines' }, ...c.lines.map((l) => el('div', { 'data-po-line': '', ...(l.tone ? { 'data-tone': l.tone } : {}) },
    el('dt', {}, l.label), el('dd', {}, l.value))))] : []);
  function cardNode(c) {
    const words = c.loading ? t('po.loading') : c.empty || c.note || '';
    return el('section', { className: 'bc-po-card', 'data-po-card': c.id, 'aria-labelledby': 'bc-po-h-' + c.id, ...(c.empty ? { 'data-po-empty': '' } : {}) },
      el('h3', { id: 'bc-po-h-' + c.id }, c.title), ...lineNodes(c), ...(words ? [el('p', { className: 'bc-muted' }, words)] : []),
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-po-go': c.opens, onClick: () => go(c.opens) }, t('po.go.' + c.opens)));
  }
  function render() {
    lede.textContent = data.model ? t('po.lede', { name: data.model }) : t('po.nomodel');
    grid.replaceChildren(...data.cards.map(cardNode));
  }
  function refresh() {
    if (!dlg) return Promise.resolve();
    files = []; collect(); render();
    return readFiles();
  }

  // ---- out: the same list on paper
  const title = () => t('po.title') + (data.model ? ': ' + data.model : '');
  const textLines = (c) => [...c.lines.map((l) => ({ label: l.label, value: l.value, bold: l.tone === 'alert' })), ...(c.empty || c.note ? [{ label: '', value: c.empty || c.note, bold: false }] : [])];
  function blocks() {
    const run = (s, b = false) => [{ s: String(s), b }];
    const out = [{ t: 'h', level: 1, runs: run(title()) }, { t: 'p', runs: run(t('po.print.made', { date: data.date })) }];
    for (const c of data.cards) {
      if (c.loading) continue;
      out.push({ t: 'h', level: 2, runs: run(c.title) });
      const rows = textLines(c);
      if (rows.length) out.push({ t: 'table', head: [run(''), run('')], rows: rows.map((r) => [run(r.label), run(r.value, r.bold)]), align: ['l', 'l'] });
    }
    return out;
  }
  function printHtml() {
    if (!data) collect();
    return '<!doctype html><meta charset="utf-8"><title>' + esc(title()) + '</title><style>body{font:10pt system-ui,sans-serif;margin:12mm}h1{font-size:15pt}h2{font-size:11.5pt;margin:10px 0 3px;break-after:avoid}table{border-collapse:collapse;width:100%;break-inside:avoid}td{padding:1px 6px 1px 0;vertical-align:top}td:first-child{width:28%;color:#555}tr.a td{font-weight:700;color:#a00}</style><h1>' + esc(title()) + '</h1><p>' + esc(t('po.print.made', { date: data.date })) + '</p>'
      + data.cards.filter((c) => !c.loading).map((c) => '<h2>' + esc(c.title) + '</h2><table>' + textLines(c).map((r) => '<tr' + (r.bold ? ' class="a"' : '') + '><td>' + esc(r.label) + '</td><td>' + esc(r.value) + '</td></tr>').join('') + '</table>').join('');
  }
  function print() {
    const html = printHtml();
    if (hook) { hook(html); return; }
    const f = el('iframe', { className: 'bc-po-printframe', title: t('po.print'), 'aria-hidden': 'true', tabindex: '-1' });
    f.style.cssText = 'position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0;visibility:hidden';
    f.addEventListener('load', () => {
      const w = f.contentWindow;
      const done = () => setTimeout(() => f.remove(), 500);
      w.addEventListener('afterprint', done);
      w.focus(); w.print();
      setTimeout(done, 60000);
    }, { once: true });
    f.srcdoc = html;
    document.body.append(f);
  }
  function pdf() {
    if (!data) collect();
    const name = ((data.model || 'model').replace(/\.ifc$/i, '') + ' project overview.pdf').replace(/[\\/:*?"<>|]/g, ' ');   // i18n-ignore: a file name
    const out = docPdf(blocks(), { title: title(), footer: title(), page: (n, of) => n + ' / ' + of });
    download(name, out.bytes, 'application/pdf');
    status(t('po.pdf.saved', { name }));
    return out;
  }

  const api = {
    lastMs: 0,
    open() {
      if (dlg?.open) return dlg;
      dlg?.remove();   // closed a moment ago: its close event has not run yet
      const t0 = performance.now();
      files = []; collect();
      lede = el('p', { className: 'bc-muted', 'data-po-lede': '' });
      grid = el('div', { className: 'bc-po-grid' });
      const btn = (attr, key, fn) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', [attr]: '', onClick: fn }, t(key));
      dlg = el('dialog', { className: 'bc-dialog bc-po-dialog', 'data-po-dialog': '', 'aria-labelledby': 'bc-po-h' },
        el('h2', { className: 'bc-h', id: 'bc-po-h', tabindex: '-1' }, t('po.title')), lede, grid,
        el('p', { className: 'bc-lib-actions' }, btn('data-po-refresh', 'po.refresh', () => refresh()), btn('data-po-print', 'po.print', print), btn('data-po-pdf', 'po.pdf', pdf),
          el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-po-close': '', onClick: () => dlg.close() }, t('po.close'))));
      const made = dlg;
      made.addEventListener('close', () => { made.remove(); if (dlg === made) { turn++; dlg = null; grid = null; } });
      document.body.append(dlg);
      render();
      dlg.showModal();
      dlg.querySelector('#bc-po-h').focus();
      api.lastMs = performance.now() - t0;
      readFiles();
      return dlg;
    },
    read() { return JSON.parse(JSON.stringify(data || collect())); },
    /** The same data without opening the window (the assistant's tool). */
    async data() {
      const out = overview(context());
      let vault = null; try { vault = await vaultNow(); } catch (e) { vault = null; }
      for (const f of await overviewFiles({ vault, folder: ST.folder?.scan || null })) out.cards[out.cards.findIndex((c) => c.id === f.id)] = f;
      return out;
    },
    refresh, pdf, printHtml, setPrintHook: (fn) => { hook = fn; },
  };
  for (const b of root.querySelectorAll('[data-po-open]')) {
    b.title = t('po.open.title');
    const label = b.querySelector('span'); if (label) label.textContent = t('po.title');
    b.addEventListener('click', () => { try { api.open(); } catch (e) { status(String(e?.message || e), true); } });
  }
  return api;
}
