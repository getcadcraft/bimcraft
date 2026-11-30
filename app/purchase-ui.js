/* SPDX-License-Identifier: Apache-2.0 */
/**
 * purchase-ui.js — purchase data in the page (0.12 SU.1813, /suggest #1813), through model-ui.js `extend()`; draw-wire.js mounts it.
 *
 *   mountPurchase({ modelUi, t, status }) → { decorate(container, ids), entries(), list() }
 *
 * Where a person finds it:
 *   Properties › Purchase [data-purchase] (a placed Library object, MEP equipment, or anything already carrying CadCraft_Purchase):
 *     supplier [data-purchase-supplier], part number [data-purchase-partno], unit price [data-purchase-price], currency
 *     [data-purchase-currency], lead time in days [data-purchase-lead], product page [data-purchase-link], quote date
 *     [data-purchase-quoted], note [data-purchase-note]; Save [data-purchase-save], Clear [data-purchase-clear]; "Same for every
 *     placement of this object" [data-purchase-all]. One undo step. An in-line manufacturer's family (a valve on a run) keeps its
 *     data on the family, so every one of them in the model has it [data-purchase-family].
 *   Schedules › Purchase list [value=purchase]: one line per product (quantity, unit price, line total, lead time, supplier, part
 *     number, link), totals per currency; a line picks its elements. CSV like every schedule.
 * The figures are the person's own (or what the object's own file said): nothing is looked up anywhere.
 * Test hook: window.bimcraftPurchase = { entries(), list(), set(ids, raw) }.
 */
import { el } from './ui-util.js';
import { ModelWriter } from './model-write.js';
import { PURCHASE_FIELDS, cleanPurchase, purchaseList } from './purchase.js';
import { setPurchaseOp, purchaseEntries, readPurchaseOf } from './purchase-model.js';
import { familyById } from './mep/oem-families.js';
import { saveFamily } from './mep/pipe-specs-model.js';

const FIELD_ATTR = { supplier: 'supplier', partNo: 'partno', price: 'price', currency: 'currency', leadDays: 'lead', link: 'link', quoted: 'quoted', note: 'note' };
const KEY = 'bimcraft.purchase';

export function mountPurchase({ modelUi, t, status }) {
  let A = null;
  const R = { list: [], sched: null };
  let last = { container: null, ids: [] }, userOpen = null;
  let remembered = {};
  try { remembered = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { remembered = {}; }
  const W = () => (A.ed() && A.ed().mid != null ? new ModelWriter(A.ed().W, A.ed().api, A.ed().mid) : null);
  const valveName = (k) => { const s = t('mep.valve.' + k); return s === 'mep.valve.' + k ? k : s; };

  function entries() {
    const w = W();
    if (!w) return [];
    try { return purchaseEntries(w).map((e) => (e.kind === 'generic' ? { ...e, name: t('purchase.generic', { kind: valveName(e.valveKind), size: e.size }) } : e)); } catch (e) { console.error(e); return []; }
  }
  function list() { return purchaseList(entries(), { t }); }

  /** What one picked element is, for the Purchase block: { kind: 'element' | 'family', guid, purchase, family?, same: [guids of the same object] }. */
  function what(w, id) {
    const v = w.readPset(id, 'CadCraft_Valve');
    if (v) { const fam = v.Kind === 'oem' ? familyById(v.FamilyId) : null; return fam ? { kind: 'family', family: fam, purchase: fam.purchase || null } : null; }
    const isProduct = w.readPset(id, 'CadCraft_Placement') || w.readPset(id, 'CadCraft_MepEquipment') || w.readPset(id, 'CadCraft_Purchase');
    if (!isProduct) return null;
    const guid = w.guidOf(id) || null;
    // the other placements of the same object: same Library item (uuid@version, else sha256), or the same MEP kind + values
    const lib = w.readPset(id, 'CadCraft_LibraryItem') || {}, mep = w.readPset(id, 'CadCraft_MepEquipment');
    const keyOf = (x) => { const l = w.readPset(x, 'CadCraft_LibraryItem') || {}, m = w.readPset(x, 'CadCraft_MepEquipment'); return m ? 'mep:' + m.Kind + ':' + m.Values : l.ItemUuid ? l.ItemUuid + '@' + l.ItemVersion + '#' + (l.Variant || '') : l.ItemSha256 ? 'sha:' + l.ItemSha256 : ''; };
    const key = mep ? 'mep:' + mep.Kind + ':' + mep.Values : lib.ItemUuid ? lib.ItemUuid + '@' + lib.ItemVersion + '#' + (lib.Variant || '') : lib.ItemSha256 ? 'sha:' + lib.ItemSha256 : '';
    const same = key ? R.list.flatMap((e) => e.ids).filter((x) => x !== id && keyOf(x) === key).map((x) => w.guidOf(x)).filter(Boolean) : [];
    return { kind: 'element', guid, purchase: readPurchaseOf(w, id), same };
  }

  function form(cur, attrPrefix = 'data-purchase-') {
    const f = {};
    const rows = [];
    for (const k of Object.keys(PURCHASE_FIELDS)) {
      const type = k === 'quoted' ? 'date' : k === 'link' ? 'url' : 'text';
      const ph = k === 'currency' ? (remembered.currency || 'USD') : k === 'leadDays' ? t('purchase.lead.hint') : k === 'price' ? '0.00' : k === 'link' ? 'https://' : '';
      const i = el('input', { type, className: 'bc-input', value: cur?.[k] || (k === 'currency' && !cur ? remembered.currency || '' : ''), [attrPrefix + FIELD_ATTR[k]]: '', 'aria-label': t('purchase.f.' + FIELD_ATTR[k]), ...(ph ? { placeholder: ph } : {}), size: k === 'currency' ? 4 : k === 'price' || k === 'leadDays' ? 8 : 16 });
      f[k] = i;
      rows.push(el('dt', {}, t('purchase.f.' + FIELD_ATTR[k])), el('dd', {}, i));
    }
    return { f, rows, read: () => Object.fromEntries(Object.entries(f).map(([k, i]) => [k, i.value])) };
  }

  function decorate(container, ids) {
    last = { container, ids };
    container.querySelector('[data-purchase]')?.remove();
    const w = W();
    if (!w || !ids || !ids.length) return;
    let ws;
    try { R.list = purchaseEntries(w); ws = ids.map((id) => what(w, id)); } catch (e) { console.error(e); return; }
    if (ws.some((x) => !x)) return;   // only when every picked element is a product
    const fam = ws.length === 1 && ws[0].kind === 'family' ? ws[0].family : null;
    if (ws.some((x) => x.kind === 'family') && !fam) return;
    const cur = ws.length === 1 ? ws[0].purchase : (ws.every((x) => JSON.stringify(x.purchase) === JSON.stringify(ws[0].purchase)) ? ws[0].purchase : null);
    const { rows, read } = form(cur);
    const same = !fam && ws.length === 1 ? ws[0].same : [];
    const all = same.length ? el('input', { type: 'checkbox', 'data-purchase-all': '', checked: true }) : null;
    const err = el('p', { className: 'bc-input-err', role: 'alert', hidden: true, 'data-purchase-err': '' });
    const save = (raw) => {
      const c = cleanPurchase(raw);
      if (c.errors.length) { err.textContent = c.errors.map((e) => t(e.key)).join(' '); err.hidden = false; return; }
      err.hidden = true;
      if (c.purchase.currency) { remembered.currency = c.purchase.currency; try { localStorage.setItem(KEY, JSON.stringify(remembered)); } catch (e) { /* private window */ } }
      let why = null;
      const onError = (e, text) => { why = e.key ? t(e.key) : text || e.message; };
      if (fam) A.commit(saveFamily({ ...fam, purchase: c.purchase }), { label: t('purchase.title'), verb: t('model.verb.changed'), select: A.selectedKeys(), onError });
      else {
        const guids = [...ws.map((x) => x.guid).filter(Boolean), ...(all?.checked ? same : [])];
        A.commit(setPurchaseOp(guids, raw), { label: t('purchase.title'), verb: t('model.verb.changed'), select: A.selectedKeys(), onError });
        if (!why) status(t(Object.keys(c.purchase).length ? 'purchase.saved' : 'purchase.cleared', { n: guids.length }));
      }
      if (why) status(why, true);
      else if (fam) status(t('purchase.saved.family', { name: fam.name }));
    };
    const btn = (attr, text, fn, cls = 'btn-line') => el('button', { type: 'button', className: cls + ' btn-sm-cc', [attr]: '', onClick: fn }, text);
    const block = el('details', { className: 'bc-set', 'data-purchase': fam ? 'family' : 'element', 'data-count': String(ids.length), open: userOpen ?? !!cur },
      el('summary', {}, t('purchase.title') + (cur?.price ? ': ' + (cur.currency ? cur.currency + ' ' : '') + cur.price : '')),
      fam ? el('p', { className: 'bc-sub', 'data-purchase-family': fam.id }, t('purchase.family', { name: fam.name })) : null,
      el('dl', { className: 'bc-dl' }, ...rows,
        all ? el('dt', {}, '') : null, all ? el('dd', {}, el('label', {}, all, ' ' + t('purchase.all', { n: same.length + 1 }))) : null,
        el('dt', {}, ''), el('dd', { className: 'bc-lib-actions' }, btn('data-purchase-save', t('purchase.save'), () => save(read()), 'btn-plot'), cur ? btn('data-purchase-clear', t('purchase.clear'), () => save({})) : null)),
      err,
      el('p', { className: 'bc-muted' }, t('purchase.about')));
    block.addEventListener('toggle', () => { userOpen = block.open; });
    const after = container.querySelector('.bc-lib-propblock') || container.querySelector('[data-model-props]') || container.querySelector('.bc-prop-name, [data-pick-count]');
    if (after) after.after(block); else container.append(block);
  }

  function schedule() {
    const L = list();
    R.sched = L;
    return { title: t('purchase.sch.title'), head: L.head, rows: L.rows, total: L.total, ids: L.ids, note: t('purchase.sch.note', { n: L.missing }) };
  }
  A = modelUi.extend({
    refresh() {
      const sel = A.root.querySelector('[data-msched-kind]'), opt = sel?.querySelector('option[value="purchase"]');
      let has = false;
      try { has = !!W() && entries().length > 0; } catch (e) { has = false; }
      if (sel && has && !opt) sel.append(el('option', { value: 'purchase', 'data-purchase-sched': '' }, t('purchase.sch.title')));
      if (last.container?.isConnected && last.container.querySelector('[data-purchase]')) decorate(last.container, last.ids);
    },
    schedules() { try { return W() && entries().length ? { purchase: schedule() } : {}; } catch (e) { console.error(e); return {}; } },
    scheduleKeys(kind, i) { return kind === 'purchase' && R.sched?.ids?.[i] ? R.sched.ids[i].map((id) => A.kb() + id) : []; },
  });
  const api = {
    decorate, entries, list,
    set(guids, raw) { let why = null; A.commit(setPurchaseOp(guids, raw), { label: t('purchase.title'), verb: t('model.verb.changed'), onError: (e, text) => { why = e.key || text || e.message; } }); return why; },
  };
  if (typeof window !== 'undefined') window.bimcraftPurchase = api;
  return api;
}
