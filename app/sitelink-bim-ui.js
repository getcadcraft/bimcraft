/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sitelink-bim-ui.js — the site link in BimCraft (0.13 FX.720, lane site-link): takes CivilCraft's site as real objects. A package comes by hand-off
 * (CivilCraft's "Start a link"), as a dropped or opened `.ccsitelink.json`, or live (IndexedDB + BroadcastChannel, two tabs of one origin).
 * A first package is applied at once; a newer one shows the Update bar ("Site changed in CivilCraft: 3 changed, 1 new, 0 removed"), and Update applies it in
 * ONE undo step. The logic is sitelink-bim.js and cc-sitelink; this file is DOM only.
 *
 *   mountSiteLink(ctx) → { receive(file) → Promise<boolean>, refresh(), update(), card(), state() }       window.bimcraftSiteLink
 *     ctx = what files-wire-2.js has: ST, status, openIfc (getter) …
 */
import * as SL from './sitelink.js';
import * as SB from './sitelink-bim.js';
import { newBuilding, stackLevels } from './new-model.js';
import { loadTin } from './res-terrain.js';
import { createOwned } from './sitelink-bim-card.js';
import { mountSiteProps } from './sitelink-bim-props.js';
import { t } from './i18n.js';

const STYLE = '.bc-sl-bar{position:fixed;top:3.25rem;right:1rem;z-index:1070;width:min(36rem,calc(100vw - 2rem));margin:0}.bc-sl-bar .bc-sl-row{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;margin-top:.5rem}.bc-sl-dlg{position:fixed;top:4.5rem;left:50%;transform:translateX(-50%);width:min(42rem,calc(100vw - 2rem));max-height:calc(100vh - 6rem);overflow:auto;z-index:1065;margin:0;padding:1rem 1.25rem;border:1px solid var(--bs-border-color,#bbb);background:var(--bs-body-bg,#fff);color:var(--bs-body-color,#222);box-shadow:0 .5rem 1.5rem rgba(0,0,0,.3)}.bc-sl-list{list-style:none;padding:0;margin:.5rem 0}.bc-sl-list li{padding:.25rem 0;border-bottom:1px solid var(--bs-border-color,#ddd)}';

export function mountSiteLink(ctx) {
  const { ST, status } = ctx;
  const store = SL.idbStore(globalThis.indexedDB), channel = SL.openChannel();
  let book = new SL.SiteBook([], { link: '' }), bookFile = null, pending = null, bar = null, dlg = null, busy = false;
  const words = (e) => (e && e.code ? t(e.code, e.vars) : String((e && e.message) || e));
  const lastData = new Map();   // object id -> its data in the last package taken (the card's controls start from it)
  const owned = createOwned({ el: (...a) => el(...a), t, store, channel, status, book: () => book, ed: () => ed(), redraw: () => renderCard(), persist: () => persist() });
  /** The link rows (a change waiting, lost changes, a refusal) go into the file: one undo step, so a reopened model still shows them. */
  function persist() { const a = A(); if (a && ed() && book.meta.link) a.commit(SB.writeLinkOp(book.meta, book.list()), { label: t('sl.b.undo.rows'), verb: t('model.verb.changed') }); }
  let aCache = null;
  const A = () => (ST.modelUi ? (aCache && aCache.m === ST.modelUi ? aCache.a : (aCache = { m: ST.modelUi, a: ST.modelUi.extend({}) }).a) : null);
  let propsFor = null, siteProps = null;   // the model UI the Properties / plan extension is mounted on
  function mountProps() {
    if (!ST.modelUi || propsFor === ST.modelUi) return;
    propsFor = ST.modelUi;
    siteProps = mountSiteProps({ A, extend: (x) => ST.modelUi.extend(x), book: () => book, ed: () => ed(), owned, lastData, t, UNIT_MM: SB.UNIT_MM });
  }
  const ed = () => ST.editor || null;
  const wait = async (fn, ms = 40000) => { const t0 = Date.now(); for (;;) { const v = fn(); if (v) return v; if (Date.now() - t0 > ms) return null; await new Promise((r) => setTimeout(r, 150)); } };
  const style = document.createElement('style'); style.dataset.slStyle = ''; style.textContent = STYLE; document.head.append(style);
  const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (k === 'className') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2).toLowerCase(), v); else if (v === true) n.setAttribute(k, ''); else if (v !== false && v != null) n.setAttribute(k, v); } n.append(...kids.filter((x) => x != null)); return n; };

  /** A model is open, with its ready editor; a blank one (one level, a site) is made when there is none. */
  async function ensureModel() {
    if (ST.editor && ST.modelUi) return true;
    if (!ST.editor) {
      const bytes = new TextEncoder().encode(newBuilding({ name: t('sl.b.model'), siteName: t('sl.b.model'), levels: stackLevels(1, 3000, () => t('sl.b.level')), fileName: 'site.ifc', now: new Date() }));
      await ctx.openIfc(bytes, new File([bytes], 'site.ifc', { type: 'application/x-step' }));
    }
    return !!(await wait(() => ST.editor && ST.modelUi && ST.mode === 'ifc'));
  }
  /** This file's own link, read from its property sets (a reopened file knows its link). */
  function loadBook() {
    const name = ST.ifcName || '';
    if (bookFile === name && ed()) { mountProps(); return book; }
    bookFile = name;
    mountProps();
    const got = ed() ? SB.readLinkOf(ed()) : null;
    book = got ? new SL.SiteBook(got.rows, got.meta) : new SL.SiteBook([], { link: '' });
    return book;
  }

  // ---------------------------------------------------------------- the bar
  const closeBar = () => { bar?.remove(); bar = null; };
  function showBar() {
    closeBar();
    if (!pending) return;
    const s = book.summary();
    bar = el('div', { className: 'alert alert-info shadow bc-sl-bar', role: 'status', 'data-sl-bar': true },
      el('strong', {}, t('sl.b.bar', { app: t('sl.b.civil'), changed: s.changed, added: s.added, removed: s.removed })),
      el('div', { className: 'bc-sl-row' },
        el('button', { type: 'button', className: 'btn btn-sm btn-primary', 'data-sl-update': true, onClick: () => update() }, t('sl.b.update')),
        el('button', { type: 'button', className: 'btn btn-sm btn-outline-secondary', 'data-sl-show': true, onClick: () => card() }, t('sl.b.show')),
        el('label', { className: 'form-check-label' }, el('input', { type: 'checkbox', className: 'form-check-input me-1', 'data-sl-auto': true, checked: !!book.meta.auto, onChange: (e) => setAuto(e.target.checked) }), t('sl.b.auto'))));
    document.body.append(bar);
  }

  // ---------------------------------------------------------------- taking a package
  /** A package came (file, store or hand-off). → true when it was taken. */
  async function incoming(pkg, { fresh = false } = {}) {
    if (!(await ensureModel())) { status(t('sl.b.nomodel'), true); return false; }
    loadBook();
    if (book.meta.link && book.meta.link !== pkg.link) { status(t('sl.err.otherlink'), true); return false; }
    if (!book.meta.link) book.meta = { ...book.meta, link: pkg.link, rev: 0, units: pkg.units, origin: pkg.origin, from: pkg.from };
    const first = !book.list().length;
    const r = book.receive(pkg);
    if (book.count('conflict')) persist();   // a refusal is kept in the file
    if (!r || !(r.added || r.changed || r.removed)) return true;   // nothing newer, or nothing different
    pending = pkg;
    if (first || fresh || book.meta.auto) { await update(); return true; }
    showBar();
    try { await store.put('book', pkg.link, { rows: book.list(), meta: book.meta }); } catch { /* the file keeps the link */ }
    renderCard();
    return true;
  }
  /** Apply the waiting package: one undo step. */
  async function update() {
    const pkg = pending, a = A();
    if (!pkg || !a || busy) return false;
    busy = true;
    try {
      await loadTin();
      const meta = { ...book.meta, from: pkg.from };
      const run = SB.applyPackageOp(pkg, meta, { rows: new Map(book.list().filter((r) => r.local).map((r) => [r.id, r.local])), bookRows: new Map(book.list().map((r) => [r.id, r])) });
      const done = new Promise((resolve, reject) => {
        a.commit((e) => { try { const r = run(e); resolve(r); return r; } catch (err) { reject(err); throw err; } }, { label: t('sl.b.undo'), verb: t('model.verb.placed') });
        setTimeout(() => reject(new Error('timeout')), 120000);
      });
      const r = await done;
      book.applied(pkg, r.local);
      for (const o of pkg.objects) lastData.set(o.id, o.data);
      owned.sendMine({ quiet: true });
      book.meta.rev = Math.max(book.meta.rev || 0, pkg.rev);
      pending = null; closeBar();
      status(t('sl.b.applied', { n: pkg.objects.length, app: t('sl.b.civil') }), false, true);
      try { await store.put('book', pkg.link, { rows: book.list(), meta: book.meta }); } catch { /* ok */ }
      renderCard();
      return true;
    } catch (e) { status(t('sl.b.failed', { error: words(e) }), true); return false; } finally { busy = false; }
  }
  function setAuto(on) {
    book.meta.auto = !!on;
    try { localStorage.setItem('bimcraft.sitelink.auto.' + book.meta.link, on ? '1' : '0'); } catch { /* this visit only */ }
    const a = A();
    if (a && ed() && book.meta.link) a.commit(SB.writeLinkOp(book.meta, book.list()), { label: t('sl.b.undo.auto'), verb: t('model.verb.placed') });
    if (on && pending) update();
  }

  /** The hand-off and the file route: a `.ccsitelink.json`. → true when it was one (handled here). */
  async function receive(file) {
    if (!SL.isSiteLinkFile(file)) return false;
    let pkg;
    try { pkg = SL.readPackage(await file.text()); } catch (e) { status(t('sl.b.bad', { error: words(e) }), true); return true; }
    try { await store.put('package', SL.packageKey(pkg.link, pkg.from), JSON.parse(SL.packageText(pkg))); } catch { /* the file carried it */ }
    await incoming(pkg, { fresh: true });
    return true;
  }
  /** The live route: newest package waiting in the store for a link this file knows (or has none yet and the person opened the card). */
  async function refresh() {
    if (!ST.editor || !ST.modelUi) return;
    if (ed()?.mid == null) return;   // a focus while the model reloads (mid null): nothing open to read yet; the next focus or package reads it ("No IFC model is open with id null", FX.796)
    loadBook();
    const link = book.meta.link;
    if (!link) return;
    let raw = null;
    try { raw = await store.get('package', SL.packageKey(link, 'civilcraft')); } catch { return; }
    if (!raw) return;
    try { await incoming(SL.readPackage(raw)); } catch { /* a damaged package is left */ }
  }
  channel.on((m) => { if (m && m.type === 'package') refresh(); });
  globalThis.addEventListener('focus', () => { refresh(); });

  // the file route: a dropped file or the Open box
  window.addEventListener('drop', async (e) => {
    const f = [...(e.dataTransfer?.files || [])].find((x) => SL.isSiteLinkFile(x));
    if (!f) return;
    e.preventDefault(); e.stopImmediatePropagation();
    await receive(f);
  }, true);
  document.addEventListener('change', async (e) => {
    const inp = e.target;
    if (!inp || !inp.matches?.('[data-file]')) return;
    const f = [...(inp.files || [])].find((x) => SL.isSiteLinkFile(x));
    if (!f) return;
    e.stopImmediatePropagation(); inp.value = '';
    await receive(f);
  }, true);

  // ---------------------------------------------------------------- the card
  function renderCard() {
    if (!dlg) return;
    const body = dlg.querySelector('[data-sl-body]');
    loadBook();
    const rows = book.list();
    body.replaceChildren(...[
      el('p', {}, rows.length ? t('sl.b.lead', { app: t('sl.b.civil') }) : t('sl.b.nolink', { app: t('sl.b.civil') })),
      rows.length ? el('ul', { className: 'bc-sl-list', 'data-sl-list': true }, ...rows.map((r) => el('li', { 'data-sl-row': r.id, 'data-sl-state': r.state },
        el('strong', {}, t('sl.b.kind.' + r.kind)), ' ', el('span', { className: 'text-muted' }, t('sl.b.state.' + r.state)), r.lost?.length ? el('span', { className: 'text-warning' }, ' ' + t('sl.b.lost', { n: r.lost.length })) : null,
        r.state === 'conflict' ? el('span', { className: 'text-danger' }, ' ' + t('sl.b.refused', { app: t('sl.b.civil'), code: r.pending?.problem || '' })) : null,
        r.lost?.length ? el('button', { type: 'button', className: 'btn btn-sm btn-outline-secondary ms-2', 'data-sl-restore': true, onClick: () => owned.restore(r.id) }, t('sl.b.restore')) : null,
        el('div', {}, owned.controls(r, lastData.get(r.id)))))) : null,
      pending ? el('button', { type: 'button', className: 'btn btn-sm btn-primary', onClick: () => update() }, t('sl.b.update')) : null,
      rows.length ? el('p', {}, el('button', { type: 'button', className: 'btn btn-sm btn-outline-primary', 'data-sl-sendmine': true, onClick: () => owned.sendMine() }, t('sl.b.sendmine', { app: t('sl.b.civil') }))) : null].filter(Boolean));
  }
  function card() {
    if (!dlg) {
      dlg = el('dialog', { className: 'bc-sl-dlg', 'aria-labelledby': 'bc-sl-h', 'data-sitelink-dialog': true },
        el('form', { method: 'dialog' }, el('h2', { className: 'bc-h', id: 'bc-sl-h' }, t('sl.b.title')), el('div', { 'data-sl-body': true }),
          el('p', { className: 'bc-lib-actions' }, el('button', { type: 'submit', className: 'btn-line btn-sm-cc' }, t('sl.b.close')))));
      dlg.addEventListener('close', () => { dlg.remove(); dlg = null; });
      document.body.append(dlg);
    }
    renderCard();
    if (!dlg.open) dlg.show();
  }
  // a toolbar button beside the others
  const anchor = document.querySelector('[data-part-link]') || document.querySelector('[data-pick]');
  if (anchor && !document.querySelector('[data-sitelink-button]')) {
    const b = el('button', { type: 'button', className: anchor.className, 'data-sitelink-button': true, title: t('sl.b.button.title', { app: t('sl.b.civil') }) }, el('i', { className: 'bi bi-diagram-3', 'aria-hidden': 'true' }), el('span', {}, t('sl.b.button')));
    b.addEventListener('click', card);
    anchor.after(b);
  }

  const api = { receive, refresh, update, card, persist, owned, lastData, amber: () => (siteProps ? siteProps.amber() : []), state: () => ({ link: book.meta.link, rev: book.meta.rev, rows: book.list(), pending: !!pending, summary: book.summary(), auto: !!book.meta.auto }), book: () => book };
  window.bimcraftSiteLink = api;
  setTimeout(() => refresh(), 1500);
  return api;
}
