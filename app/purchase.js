/* SPDX-License-Identifier: Apache-2.0 */
/**
 * purchase.js — purchase data on a placed product and the purchase list (bill of materials with prices) (0.12 SU.1813, /suggest #1813:
 * "change it in the model and also in the BOM with purchase data like delivery time, price"). DOM-free and IMPORT-FREE: Node tests run it.
 *
 * The data is the PERSON'S: a supplier, part number, unit price, currency, lead time, a link to the product page and the date of the
 * quote. Nothing is looked up anywhere (no shop, no feed): a price is what someone typed or what the object's own file carried.
 * It lives on the element as the property set CadCraft_Purchase (every value text, so a field can be cleared), and on a Library object as
 * source attributes CC-PURCHASE-* (kept with the object in My objects, so it comes along every time the object is placed).
 *
 *   PURCHASE_PSET · PURCHASE_FIELDS · ATTR_PREFIX
 *   cleanPurchase(raw) → { purchase, errors }   purchase = only the fields that have a value; errors = [{ field, key }] (the i18n key)
 *   isEmpty(p) · purchaseRows(p) → pset rows [name, 'IFCLABEL' | 'IFCTEXT', text] (every field, '' when empty: clears it)
 *   readPurchase(props) → purchase | null        props = { Name: value } of the CadCraft_Purchase set
 *   toSourceAttrs(p) → { 'CC-PURCHASE-…': text } · fromSourceAttrs(attrs) → purchase | null   our own keys first, then the names a
 *                                                 maker's file uses for the same things (Price, Cost, LeadTime, Supplier, URL, ArticleNumber …)
 *   purchaseList(entries, { t, money?, today?, show? }) → { head, rows, total, ids, lines, currencies, missing, status, late }   (MW.1044: today 'YYYY-MM-DD' passed in, never read here;
 *       per line orderedQty, receivedQty, due, orders, state toorder|partordered|onorder|partreceived|received, late; status = money per currency to order / on order / received)
 *   The order fields (orderNo, ordered, due, received) belong to ONE placement: they are NOT written to or read from a Library object's source attributes.
 *       entries [{ ids: [element ids], name, maker, model, quantity (number), purchase }] → one line per product (maker, model, part
 *       number and name the same), quantities summed, line total = quantity × unit price; a total per currency (never added across
 *       currencies); the longest lead time; `missing` = lines with no price.
 */
export const PURCHASE_PSET = 'CadCraft_Purchase';
export const ATTR_PREFIX = 'CC-PURCHASE-';
/** field → [pset property name, IFC type, max length] */
export const PURCHASE_FIELDS = {
  supplier: ['Supplier', 'IFCLABEL', 120],
  partNo: ['PartNumber', 'IFCLABEL', 80],
  price: ['UnitPrice', 'IFCLABEL', 24],
  currency: ['Currency', 'IFCLABEL', 3],
  leadDays: ['LeadTimeDays', 'IFCLABEL', 6],
  link: ['ProductLink', 'IFCTEXT', 500],
  quoted: ['QuoteDate', 'IFCLABEL', 10],
  note: ['Note', 'IFCTEXT', 300],
  // MW.1044: ONE placement's order. Kept on the element only: toSourceAttrs never writes them to a Library object and fromSourceAttrs never reads them.
  orderNo: ['OrderNumber', 'IFCLABEL', 60],
  ordered: ['OrderDate', 'IFCLABEL', 10],
  due: ['DueDate', 'IFCLABEL', 10],
  received: ['ReceivedDate', 'IFCLABEL', 10],
};
const KEYS = Object.keys(PURCHASE_FIELDS);
/** The order fields of one placement: not part of the product, so never kept with a Library object. */
export const ORDER_FIELDS = ['orderNo', 'ordered', 'due', 'received'];
const PRODUCT_KEYS = KEYS.filter((k) => !ORDER_FIELDS.includes(k));
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00Z'));
/** 'YYYY-MM-DD' plus whole calendar days → 'YYYY-MM-DD' (UTC maths, no time zones). */
export function addDays(date, n) { const d = new Date(date + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + Number(n)); return d.toISOString().slice(0, 10); }
const text = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);

/** A price as typed: "1 234,50", "1,234.50", "$1234.5", "1234" → 1234.5 (two decimals) | null. */
export function parsePrice(s) {
  let v = String(s ?? '').replace(/[^\d.,-]/g, '');
  if (!v || v === '-') return null;
  const lastDot = v.lastIndexOf('.'), lastComma = v.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) v = lastDot > lastComma ? v.replace(/,/g, '') : v.replace(/\./g, '').replace(',', '.');
  else if (lastComma >= 0) v = /,\d{1,2}$/.test(v) && (v.match(/,/g) || []).length === 1 ? v.replace(',', '.') : v.replace(/,/g, '');
  else if ((v.match(/\./g) || []).length > 1) v = v.replace(/\.(?=.*\.)/g, '');
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n < 1e12 ? Math.round(n * 100) / 100 : null;
}
/** A lead time as typed: "14", "14 days", "2 weeks", "3 wk", "1 month" → whole days | null. */
export function parseLeadDays(s) {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(d|day|days|w|wk|wks|week|weeks|m|mo|month|months)?\s*$/i.exec(String(s ?? ''));
  if (!m) return null;
  const n = Number(m[1].replace(',', '.')), u = (m[2] || 'd').toLowerCase();
  const days = u.startsWith('w') ? n * 7 : u.startsWith('m') ? n * 30 : n;
  return Number.isFinite(days) && days >= 0 && days <= 3650 ? Math.round(days) : null;
}

export function cleanPurchase(raw) {
  const out = {}, errors = [];
  const r = raw && typeof raw === 'object' ? raw : {};
  for (const k of KEYS) {
    const v = text(r[k], PURCHASE_FIELDS[k][2] + (k === 'price' || k === 'leadDays' || k === 'currency' || k === 'quoted' || k === 'ordered' || k === 'due' || k === 'received' ? 20 : 0));
    if (!v) continue;
    if (k === 'price') { const n = parsePrice(v); if (n === null) errors.push({ field: k, key: 'purchase.err.price' }); else out.price = n.toFixed(2); }
    else if (k === 'leadDays') { const n = parseLeadDays(v); if (n === null) errors.push({ field: k, key: 'purchase.err.lead' }); else out.leadDays = String(n); }
    else if (k === 'currency') { if (/^[A-Za-z]{3}$/.test(v)) out.currency = v.toUpperCase(); else errors.push({ field: k, key: 'purchase.err.currency' }); }
    else if (k === 'link') { if (/^https?:\/\/[^\s<>"]+$/i.test(v)) out.link = v; else errors.push({ field: k, key: 'purchase.err.link' }); }
    else if (k === 'quoted') { if (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00Z'))) out.quoted = v; else errors.push({ field: k, key: 'purchase.err.date' }); }
    else if (k === 'ordered' || k === 'due' || k === 'received') { if (isDate(v)) out[k] = v; else errors.push({ field: k, key: 'purchase.err.' + k }); }
    else out[k] = v;
  }
  if (out.ordered && out.due && out.due < out.ordered) { errors.push({ field: 'due', key: 'purchase.err.dueorder' }); delete out.due; }
  return { purchase: out, errors };
}
export const isEmpty = (p) => !p || !KEYS.some((k) => p[k]);
export function purchaseRows(p) {
  return KEYS.map((k) => [PURCHASE_FIELDS[k][0], PURCHASE_FIELDS[k][1], p && p[k] ? String(p[k]) : '']);
}
export function readPurchase(props) {
  if (!props) return null;
  const raw = {};
  for (const k of KEYS) { const v = props[PURCHASE_FIELDS[k][0]]; if (v !== undefined && v !== null && v !== '') raw[k] = v; }
  const { purchase } = cleanPurchase(raw);
  return isEmpty(purchase) ? null : purchase;
}
export function toSourceAttrs(p) {
  const out = {};
  for (const k of PRODUCT_KEYS) if (p && p[k]) out[ATTR_PREFIX + PURCHASE_FIELDS[k][0].toUpperCase()] = String(p[k]);
  return out;
}
/** What a maker's file calls these things (IFC property names, COBie columns, spreadsheet headings), lower-case without spaces. */
const ALIASES = {
  supplier: ['supplier', 'vendor', 'distributor', 'seller', 'manufacturer.supplier', 'cobie.supplier'],
  partNo: ['partnumber', 'partno', 'articlenumber', 'articleno', 'article', 'ordercode', 'ordernumber', 'catalognumber', 'catalog number', 'sku', 'productcode', 'modelreference', 'itemnumber.supplier'], // i18n-ignore: column-name synonyms read from supplier files
  price: ['unitprice', 'price', 'listprice', 'cost', 'unitcost', 'replacementcost'],
  currency: ['currency', 'pricecurrency'],
  leadDays: ['leadtimedays', 'leadtime', 'deliverytime', 'delivery'],
  link: ['productlink', 'producturl', 'url', 'link', 'website', 'productpage', 'datasheeturl'],
  quoted: ['quotedate', 'pricedate'],
};
const squash = (k) => String(k).toLowerCase().replace(/^cc-purchase-/, '').replace(/[\s_.\-:/]+/g, '');
export function fromSourceAttrs(attrs) {
  if (!attrs || typeof attrs !== 'object') return null;
  const ours = {}, theirs = {};
  const byName = new Map(Object.entries(attrs).map(([k, v]) => [String(k), v]));
  for (const k of PRODUCT_KEYS) {
    const v = byName.get(ATTR_PREFIX + PURCHASE_FIELDS[k][0].toUpperCase());
    if (v !== undefined && v !== '') ours[k] = v;
  }
  const sq = new Map();
  for (const [k, v] of byName) if (!k.startsWith(ATTR_PREFIX) && !k.startsWith('CC-')) { const s = squash(k.replace(/^.*\./, '')); if (!sq.has(s)) sq.set(s, v); }
  for (const k of PRODUCT_KEYS) {
    if (ours[k]) continue;
    for (const a of ALIASES[k] || []) { const v = sq.get(squash(a)); if (v !== undefined && v !== '') { theirs[k] = v; break; } }
  }
  // a maker's price with its currency sign in it: "EUR 120", "€120"
  if (theirs.price && !ours.currency && !theirs.currency) { const c = /\b([A-Z]{3})\b/.exec(String(theirs.price)) || (/€/.test(theirs.price) ? ['', 'EUR'] : /£/.test(theirs.price) ? ['', 'GBP'] : null); if (c) theirs.currency = c[1]; }
  const merged = { ...theirs, ...ours };
  // what does not read cleanly from a maker's file is left out, never guessed
  const { purchase } = cleanPurchase(Object.fromEntries(Object.entries(merged).filter(([k, v]) => cleanPurchase({ [k]: v }).errors.length === 0)));
  return isEmpty(purchase) ? null : purchase;
}

/** Does a line belong under the "show" choice (all | toorder | onorder | late | received)? */
export function lineMatches(L, show) {
  if (!show || show === 'all') return true;
  if (show === 'late') return L.late;
  if (show === 'toorder') return L.orderedQty < L.qty;
  if (show === 'received') return L.receivedQty > 0;
  if (show === 'onorder') return L.orderedQty > L.receivedQty;
  return true;
}
const r2 = (n) => Math.round(n * 100) / 100;
const qtyOf = (e) => (Number(e.quantity) > 0 ? Number(e.quantity) : 1);

export function purchaseList(entries, { t = (k) => k, money = null, today = '', show = 'all', family = false } = {}) {
  const fmt = money || ((n, cur) => (cur ? cur + ' ' : '') + n.toFixed(2));
  const lines = new Map();
  for (const e of entries || []) {
    const p = e.purchase || {};
    const key = [e.name || '', e.maker || '', e.model || '', p.partNo || '', p.supplier || '', p.price || '', p.currency || ''].join('\u0000');
    let L = lines.get(key);
    if (!L) { L = { name: e.name || '', maker: e.maker || '', model: e.model || '', purchase: p, qty: 0, ids: [], parts: [], noOrder: false }; lines.set(key, L); }
    L.qty += qtyOf(e);
    L.ids.push(...(e.ids || []));
    L.parts.push({ q: qtyOf(e), p });
    if (e.kind === 'family' || e.kind === 'generic') L.noOrder = true;   // no single placement to order: status left blank
  }
  const all = [...lines.values()].sort((a, b) => a.name.localeCompare(b.name) || a.maker.localeCompare(b.maker) || a.model.localeCompare(b.model));
  for (const L of all) {
    L.orderedQty = 0; L.receivedQty = 0; L.due = ''; L.orders = [];
    const dates = new Set(); let undated = false;
    for (const { q, p } of L.parts) {
      if (p.ordered || p.received) L.orderedQty += q;
      if (p.received) L.receivedQty += q;
      if (p.ordered) dates.add(p.ordered); else if (p.received) undated = true;
      if ((p.ordered || p.received) && !p.received && p.due && (!L.due || p.due < L.due)) L.due = p.due;
      if (p.orderNo && !L.orders.includes(p.orderNo)) L.orders.push(p.orderNo);
    }
    L.orderDate = dates.size === 1 && !undated && L.orderedQty === L.qty ? [...dates][0] : '';
    L.state = L.noOrder ? '' : L.orderedQty === 0 ? 'toorder' : L.receivedQty >= L.qty ? 'received' : L.receivedQty > 0 ? 'partreceived' : L.orderedQty < L.qty ? 'partordered' : 'onorder';
    L.late = !L.noOrder && !!today && !!L.due && today > L.due && L.receivedQty < L.qty;
  }
  const list = all.filter((L) => lineMatches(L, show));
  const totals = new Map(), byState = { toorder: new Map(), onorder: new Map(), received: new Map() };
  const add = (m, c, v) => m.set(c, r2((m.get(c) || 0) + v));
  let lead = null;
  for (const L of list) {
    const price = L.purchase.price ? Number(L.purchase.price) : null;
    L.total = price === null ? null : r2(price * L.qty);
    const d = L.purchase.leadDays ? Number(L.purchase.leadDays) : null;
    if (d !== null && (lead === null || d > lead)) lead = d;
    if (L.total === null) continue;
    const c = L.purchase.currency || '';
    add(totals, c, L.total);
    if (L.noOrder) { add(byState.toorder, c, L.total); continue; }
    const rec = r2(price * L.receivedQty), on = r2(price * (L.orderedQty - L.receivedQty));
    add(byState.received, c, rec); add(byState.onorder, c, on); add(byState.toorder, c, r2(L.total - rec - on));
  }
  const nof = (n, N) => t('purchase.n_of', { n, N });
  const head = [t('purchase.col.item'), t('purchase.col.maker'), t('purchase.col.model'), t('purchase.col.supplier'), t('purchase.col.partno'), t('purchase.col.qty'),
    t('purchase.col.price'), t('purchase.col.total'), t('purchase.col.lead'), t('purchase.col.link'),
    t('purchase.col.order'), t('purchase.col.ordered'), t('purchase.col.due'), t('purchase.col.received'), t('purchase.col.status')];
  const rows = list.map((L) => {
    const p = L.purchase, cur = p.currency || '';
    return [L.name, L.maker, L.model, p.supplier || '', p.partNo || '', String(L.qty), p.price ? fmt(Number(p.price), cur) : '', L.total !== null ? fmt(L.total, cur) : '',
      p.leadDays ? t('purchase.days', { n: Number(p.leadDays) }) : '', p.link || '',
      L.orders.join(', '), L.noOrder || !L.orderedQty ? '' : nof(L.orderedQty, L.qty) + (L.orderDate ? ' (' + L.orderDate + ')' : ''), L.due, L.noOrder || !L.receivedQty ? '' : nof(L.receivedQty, L.qty),
      L.noOrder ? '' : L.late ? t('purchase.st.late') : t('purchase.st.' + L.state)];
  });
  const currencies = [...totals.keys()];
  const money$ = (m) => Object.fromEntries(m);
  const status = { toorder: money$(byState.toorder), onorder: money$(byState.onorder), received: money$(byState.received) };
  const totalText = currencies.map((c) => fmt(totals.get(c), c)).join(' + ');
  const missing = list.filter((L) => !L.purchase.price).length;
  const late = list.filter((L) => L.late).length;
  return { head, rows, total: [t('purchase.total.lines', { n: list.length }), '', '', '', '', String(list.reduce((s, L) => s + L.qty, 0)), '', totalText, lead !== null ? t('purchase.lead.max', { n: lead }) : '', '', '', '', '', '', ''],
    ids: list.map((L) => L.ids), lines: list, currencies, totals: Object.fromEntries(totals), lead, missing, status, late };
}
