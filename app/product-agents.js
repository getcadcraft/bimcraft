/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * product-agents.js: replacing generics with real products, and purchase data, as assistant tools (0.12 SU.1813, /suggest #1813:
 * "using AI which will check the parameters and size of the equipment against the generic one and change it in the model and also in
 * the BOM with purchase data"), to the AI tool contract (rule 34). The apps hold no AI: the assistant (CadCraft Studio's, or the
 * own-key add-on's) calls these; the checks and edits are the same code as the page's (swap-check.js, mep/equipment.js, purchase-model.js).
 * Nothing here reaches any shop or outside site: the products are the families and Library objects the person brought in.
 *
 *   products_list     read   the products in the model (Library placements, MEP equipment, in-line valves) with their purchase data,
 *                            and the manufacturer's families that can replace a generic (equipment and in-line)
 *   product_check   read   a placed piece of MEP equipment (or a valve on a run) against a family: what differs (class, size,
 *                            connections, ratings), each line with its sentence; `stop` = a connection would be left open
 *   product_replace   edit   put the family in the generic's place (equipment: place, tag and connected runs kept; a valve: the same
 *                            place on its run); one undo step; returns the comparison it was made with
 *   purchase_set      edit   supplier, part number, unit price, currency, lead time (days), product page, quote date, note on
 *                            elements (one undo step); on an in-line family it is kept on the family
 *   purchase_list     read   the purchase list: one line per product, quantities, line totals per currency, longest lead time
 *   env = { ed(), apply(label, op) }
 */
import { ToolError } from './host.js';
import { ModelWriter } from './model-write.js';
import { t } from './i18n.js';
import { describePlaced, describeFamily, compareSides } from './swap-check.js';
import { purchaseList, parseLeadDays, addDays } from './purchase.js';
import { setPurchaseOp, purchaseEntries } from './purchase-model.js';
import { readEquipment, changeEquipment } from './mep/equipment.js';
import { readPorts } from './mep/ports.js';
import { modelFamilies, familyById, sizeFits } from './mep/oem-families.js';
import { saveFamily } from './mep/pipe-specs-model.js';
import { readRuns, replaceValve, sectionOf } from './mep-model.js';

const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const PURCHASE = {
  supplier: { type: 'string', maxLength: 120 }, partNo: { type: 'string', maxLength: 80, description: 'The supplier\'s or maker\'s part number.' },
  price: { type: 'string', maxLength: 40, description: 'Unit price, a number (1250, 1 250,00).' }, currency: { type: 'string', maxLength: 3, description: 'ISO 4217 code: USD, EUR, GBP …' },
  leadDays: { type: 'string', maxLength: 20, description: 'Lead time: days, or "3 weeks", "1 month".' }, link: { type: 'string', maxLength: 500, description: 'The product page, http(s) only.' },
  quoted: { type: 'string', maxLength: 10, description: 'The quote date, YYYY-MM-DD.' }, note: { type: 'string', maxLength: 300 },
  orderNo: { type: 'string', maxLength: 60, description: 'The order number of this placement\'s order (not kept with a Library object).' },
  ordered: { type: 'string', maxLength: 10, description: 'The order date, YYYY-MM-DD.' }, due: { type: 'string', maxLength: 10, description: 'The due date, YYYY-MM-DD; when empty with an order date and a lead time it fills from them. Not before the order date.' },
  received: { type: 'string', maxLength: 10, description: 'The date it arrived, YYYY-MM-DD.' },
};

export function productTools(env) {
  const E = () => { const ed = env.ed(); if (!ed) throw new ToolError('not_found', 'No IFC model is open in BimCraft.', { next: ['Open a model, then try again.'] }); return ed; };
  const W = (ed) => new ModelWriter(ed.W, ed.api, ed.mid);
  const fam = (id) => { readRuns(W(E())); const f = familyById(id); if (!f) throw new ToolError('not_found', 'No family with the id ' + id + ' in this model.', { next: ['Call products_list for the families.'] }); return f; };
  const sentence = (d) => t(d.key, { ...d.fill, ...(d.fill.dim ? { dim: t('swapcheck.dim.' + d.fill.dim) } : {}), ...(d.fill.group ? { name: t('swapcheck.' + d.fill.group) + ' ' + d.fill.name } : {}) });
  const report = (c) => ({ same: c.ok, stop: c.stop, differences: c.diffs.map((d) => ({ what: d.what, level: d.level, text: sentence(d), ...d.fill })), matching: c.same });
  /** The target: a piece of MEP equipment by its GlobalId, or a valve on a run (run GlobalId + index). */
  function target(w, a) {
    if (a.run) {
      const r = readRuns(w).find((x) => x.guid === a.run);
      if (!r || !r.valves[a.index ?? -1]) throw new ToolError('not_found', 'No valve ' + a.index + ' on the run ' + a.run + '.', { next: ['Call products_list: valves are listed with their run and index.'] });
      return { kind: 'valve', r, v: r.valves[a.index] };
    }
    const e = readEquipment(w).find((x) => x.guid === a.guid);
    if (!e) throw new ToolError('not_found', 'No MEP equipment with the GlobalId ' + a.guid + '.', { next: ['Call products_list for the equipment.'] });
    return { kind: 'equipment', e };
  }
  function compare(w, tg, f) {
    if (tg.kind === 'valve') {
      const sec = sectionOf(tg.r), fit = sizeFits(f, sec);
      return { same: fit.ok, stop: false, differences: fit.ok ? [] : [{ what: 'port', level: 'check', text: t('mep.oem.warn.size', { name: f.name, have: fit.nominal || fit.have, want: sec.label || '' }), port: fit.port }], matching: fit.ok ? ['ports'] : [] };
    }
    const ed = E(), k = w.unitMm, eq = { ...(w.readPset(tg.e.id, 'CadCraft_Equipment') || {}) };
    for (const n of ['Width', 'Depth', 'Height']) if (Number(eq[n]) > 0) eq[n] = Number(eq[n]) * k;
    const cls = String(ed.api.GetNameFromTypeCode(ed.api.GetLine(ed.mid, tg.e.id, false).type) || '');
    return report(compareSides(describePlaced({ cls, equipment: eq, ports: readPorts(w).filter((q) => q.owner === tg.e.id) }), describeFamily(f)));
  }
  const TARGET = { guid: { type: 'string', minLength: 1, maxLength: 64, description: 'A piece of MEP equipment\'s GlobalId (from products_list).' }, run: { type: 'string', minLength: 1, maxLength: 64, description: 'For a valve on a pipe or duct: the run\'s GlobalId.' }, index: { type: 'integer', minimum: 0, maximum: 500, description: 'For a valve: its index on the run (from products_list).' } };
  return [
    {
      name: 'products_list', group: 'read', untrusted: true, title: 'List products and families',
      description: 'The products in the open model with their purchase data (Library placements, MEP equipment, valves on runs: generic ones have kind "generic"), and the manufacturer\'s families brought into the model that can replace a generic (role equipment or inline, with their connections). Families are what the person imported; nothing is looked up outside.',
      inputSchema: obj({}),
      run: () => {
        const w = W(E());
        const runs = readRuns(w);
        const valves = runs.flatMap((r) => r.valves.map((v, i) => ({ run: r.guid, index: i, kind: v.kind, family: v.fam || null, size: sectionOf(r)?.label || '', system: r.system })));
        return {
          products: purchaseEntries(w).filter((e) => e.kind !== 'generic' && e.kind !== 'family').map((e) => ({ guid: e.guid, kind: e.kind, name: e.name, maker: e.maker, model: e.model, quantity: e.quantity, purchase: e.purchase })),
          equipment: readEquipment(w).map((e) => ({ guid: e.guid, kind: e.kind, tag: e.tag, family: e.kind === 'oem' ? e.values?.family : null })),
          valves,
          families: modelFamilies().map((f) => ({ id: f.id, name: f.name, maker: f.maker, model: f.model, role: f.role, stands_for: f.base, connections: f.ports.map((p) => ({ name: p.name, kind: p.kind, system: p.system, size_mm: p.size, nominal: p.nominal, direction: p.direction })), purchase: f.purchase || null })),
        };
      },
    },
    {
      name: 'product_check', group: 'read', untrusted: true, title: 'Compare a generic with a product',
      description: 'Before replacing: a generic piece of MEP equipment (guid) or a valve on a run (run + index) against a manufacturer\'s family (family id): class, width / depth / height (more than 5 mm or 5 % apart), each connection (kind, system, size, flow direction; one the product lacks is a stop: a run would be left open) and electrical / plumbing ratings. Each difference has its sentence in `text`.',
      inputSchema: obj({ ...TARGET, family: { type: 'string', minLength: 1, maxLength: 40, description: 'The family id from products_list.' } }, ['family']),
      run: (a) => { const w = W(E()); const f = fam(a.family); return compare(w, target(w, a), f); },
    },
    {
      name: 'product_replace', group: 'edit', rollbackPreview: true, title: 'Replace a generic with a product',
      description: 'Put a manufacturer\'s family in a generic\'s place, as Properties › Replace with does: equipment keeps its place, turn, level and tag, and runs fixed to a connection of the same name stay fixed; a valve goes in at the same place on its run. One undo step. Call product_check first and tell the person about any stop. Returns the comparison.',
      inputSchema: obj({ ...TARGET, family: { type: 'string', minLength: 1, maxLength: 40, description: 'The family id from products_list.' } }, ['family']),
      run: async (a) => {
        const ed = E(), w = W(ed), f = fam(a.family), tg = target(w, a), cmp = compare(w, tg, f);
        if (tg.kind === 'equipment' && f.role !== 'equipment') throw new ToolError('invalid_argument', 'The family ' + f.id + ' goes on a run (in-line); equipment takes a family with the role equipment.', { next: ['Call products_list.'] });
        if (tg.kind === 'valve' && f.role !== 'inline') throw new ToolError('invalid_argument', 'The family ' + f.id + ' is equipment; a valve on a run takes an in-line family.', { next: ['Call products_list.'] });
        try {
          if (tg.kind === 'equipment') await env.apply('replace ' + (tg.e.tag || tg.e.kind) + ' with ' + f.name, changeEquipment(tg.e.guid, { kind: 'oem', values: { family: f.id }, name: f.name }));
          else await env.apply('replace a valve with ' + f.name, replaceValve(tg.r.guid, a.index, 'oem', f.id));
        } catch (e) { throw new ToolError('failed', 'Nothing was replaced: ' + (e?.key ? t(e.key, e.fill || {}) : String(e?.message || e))); }
        return { replaced: true, family: f.id, comparison: cmp };
      },
    },
    {
      name: 'purchase_set', group: 'edit', rollbackPreview: true, title: 'Set purchase data',
      description: 'Write the person\'s purchase data on products (GlobalIds of Library placements or MEP equipment), or on an in-line family (family id), as Properties › Purchase does: one undo step. Only figures the person gave or confirmed: never invent a price, lead time or supplier. Empty fields clear. Order fields (orderNo, ordered, due, received) belong to the placements given.',
      inputSchema: obj({ guids: { type: 'array', maxItems: 500, items: { type: 'string', minLength: 1, maxLength: 64 }, description: 'GlobalIds of the products (from products_list).' }, family: { type: 'string', maxLength: 40, description: 'Or an in-line family id: the data is kept on the family.' },
        purchase: { ...obj(Object.fromEntries(Object.entries(PURCHASE).map(([k, v]) => [k, { description: k, ...v }]))), description: 'The purchase data; a field left empty is cleared.' } }, ['purchase']),
      run: async (a) => {
        const ed = E();
        try {
          if (a.family) { const f = fam(a.family); await env.apply('purchase data of ' + f.name, saveFamily({ ...f, purchase: a.purchase })); return { family: f.id, purchase: familyById(f.id)?.purchase || null }; }
          if (!a.guids?.length) throw new ToolError('invalid_argument', 'Give guids or a family.');
          const p = { ...a.purchase };
          if (p.ordered && !p.due && p.leadDays) { const n = parseLeadDays(p.leadDays); if (n !== null && /^\d{4}-\d{2}-\d{2}$/.test(p.ordered)) p.due = addDays(p.ordered, n); }
          await env.apply('purchase data', setPurchaseOp(a.guids, p));
        } catch (e) { if (e instanceof ToolError) throw e; throw new ToolError('invalid_argument', e?.key ? t(e.key) : String(e?.message || e)); }
        const w = W(ed);
        return { set: purchaseEntries(w).filter((x) => a.guids.includes(x.guid)).map((x) => ({ guid: x.guid, purchase: x.purchase })) };
      },
    },
    {
      name: 'purchase_list', group: 'read', untrusted: true, title: 'Read the purchase list',
      description: 'Schedules › Purchase list: one line per product (name, maker, model, supplier, part number, quantity, unit price, line total, lead time, product page, order numbers, ordered and received quantities, due date, status: toorder, partordered, onorder, partreceived, received or late) with the GlobalIds behind each line, totals per currency (never added across currencies), money per state (to order, on order, received), the longest lead time and how many lines have no price.',
      inputSchema: obj({ today: { type: 'string', maxLength: 10, description: 'Today as YYYY-MM-DD, to tell which lines are late; leave empty and none is reported late.' }, show: { type: 'string', enum: ['all', 'toorder', 'onorder', 'late', 'received'] } }),
      run: (a = {}) => {
        const w = W(E());
        const L = purchaseList(purchaseEntries(w).map((e) => (e.kind === 'generic' ? { ...e, name: t('purchase.generic', { kind: t('mep.valve.' + e.valveKind), size: e.size }) } : e)), { t, today: /^\d{4}-\d{2}-\d{2}$/.test(a.today || '') ? a.today : '', show: a.show || 'all' });
        return { head: L.head, lines: L.lines.map((x, i) => ({ row: L.rows[i], status: x.late ? 'late' : x.state, ordered_quantity: x.orderedQty, received_quantity: x.receivedQty, due: x.due, orders: x.orders, quantity: x.qty, total: x.total, currency: x.purchase.currency || '', guids: x.ids.map((id) => String(w.guidOf(id) || '')) })), totals: L.totals, longest_lead_days: L.lead, lines_without_price: L.missing, money_by_state: L.status, late_lines: L.late };
      },
    },
  ];
}
