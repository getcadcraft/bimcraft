/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * mep-stock-agents.js — the assistant tools of the pipe cut plan (suggestion s-3359), beside mep-agents.js:
 *   pipe_cut_plan   read   purchasing list, couplings and fittings, cutting plan of the drawn pipes; settings given here apply to this call only
 *   pipe_stock_set  edit   stock lengths, joint, offcuts and allowances kept in the model file, one undo step
 * The same functions as Build › Pipe cut plan (mep/pipe-stock.js).
 */
import { gatherModel, planStock, readSettings, saveSettings, cleanSettings, purchaseRows, cutRows, STOCK_JOINTS } from './mep/pipe-stock.js';
import { modelSpecs, specOfMaterial } from './mep/pipe-specs.js';
import { syncMepData } from './mep/pipe-specs-model.js';
import { csvOf } from './mep/spools.js';

const LIMIT = 200;
const num = (description, min, max) => ({ type: 'number', description, minimum: min, maximum: max });
const mmList = (description, max) => ({ type: 'array', description, maxItems: max, items: { type: 'number', minimum: 1, maximum: 1e6 } });
const SETTINGS = {
  sizes: { type: 'array', maxItems: 100, description: 'Stock settings per material and size: key as pipe_cut_plan gives it (material|class|size). Only what is given replaces what the model holds.', items: { type: 'object', additionalProperties: false, required: ['key'], properties: {
    key: { type: 'string', minLength: 1, maxLength: 120 }, stockMm: mmList('Stock lengths that can be bought, millimeters.', 12), joint: { type: 'string', enum: STOCK_JOINTS, description: 'How a split straight length is joined (socket = the pipe has its own socket, no coupling is bought).' }, offcutsMm: mmList('Offcuts already in the workshop, one length each, millimeters.', 200) } } },
  kerfMm: num('Saw kerf per cut, millimeters.', 0, 50), trimMm: num('Trim taken off each stock length, millimeters.', 0, 500), endAllowanceMm: num('Added to each end of each piece, millimeters (negative shortens).', -100, 200),
  minOffcutMm: num('An offcut at least this long is kept, millimeters.', 0, 1e6), minPieceMm: num('Shortest piece a split may leave, millimeters.', 1, 2000),
};
const WORDS = {
  col: (k) => ({ item: 'item', material: 'material', size: 'size', detail: 'detail', length: 'stock length mm', qty: 'qty', stock: 'stock piece', source: 'from', stocklength: 'stock length mm', seq: 'cut no', piece: 'piece', cut: 'cut length mm', model: 'installed length mm', from: 'from run piece start mm', joint: 'joint', system: 'system', level: 'level', run: 'run', element: 'element', drop: 'offcut mm', reusable: 'keep' }[k] || k),
  material: (g) => specOfMaterial(g.mat)?.name || g.mat + (g.cls ? ' ' + g.cls : ''), joint: (k) => k, item: (k) => k, valve: (k) => k, source: (k) => k, system: (k) => k, yes: 'yes', no: 'no',
};

/** The call's settings laid over the model's. */
function merged(saved, a) {
  const s = { ...saved, rows: { ...saved.rows } };
  for (const [arg, k] of [['kerfMm', 'kerf'], ['trimMm', 'trim'], ['endAllowanceMm', 'end'], ['minOffcutMm', 'keep'], ['minPieceMm', 'min']]) if (a[arg] !== undefined) s[k] = a[arg];
  for (const z of a.sizes || []) s.rows[z.key] = { ...(s.rows[z.key] || {}), ...(z.stockMm ? { stock: z.stockMm } : {}), ...(z.joint ? { joint: z.joint } : {}), ...(z.offcutsMm ? { offcuts: z.offcutsMm } : {}) };
  return cleanSettings(s);
}

export function stockTools({ W, ToolError, edit }) {
  const read = () => {
    const w = W();
    syncMepData(w);
    const gathered = gatherModel(w, new Map(modelSpecs().map((s) => [s.id, s.joint])));
    if (!gathered.groups.length) throw new ToolError('not_found', 'The model has no pipe runs.', { next: ['Draw pipes first, then call this again.'] });
    return { gathered, saved: readSettings(w) };
  };
  const checkKeys = (gathered, a) => {
    const bad = (a.sizes || []).find((z) => !gathered.groups.some((g) => g.key === z.key));
    if (bad) throw new ToolError('not_found', 'No pipe in the model is ' + bad.key + '.', { next: ['Use a key from pipe_cut_plan: ' + gathered.groups.map((g) => g.key).join(', ')] });
  };
  return [
    {
      name: 'pipe_cut_plan', group: 'read', untrusted: true, title: 'Pipe cutting plan and purchasing list',
      description: 'Splits the drawn straight pipes into the stock lengths that can be bought (joints where they are split), packs them into stock pieces (workshop offcuts first) and gives the purchasing list, couplings and fittings, the cutting plan, and both as CSV. Stock lengths are values the person or you give, not manufacturer data: defaults are only starting values, so say which lengths were used. Settings given here apply to this call only; pipe_stock_set keeps them. The model is not changed.',
      inputSchema: { type: 'object', additionalProperties: false, required: [], properties: { ...SETTINGS, includeCsv: { type: 'boolean', description: 'Also return the two lists as CSV text.' } } },
      run: (a) => {
        const { gathered, saved } = read();
        checkKeys(gathered, a);
        const p = planStock(gathered, merged(saved, a));
        const bars = p.groups.flatMap((g) => g.bars.map((b) => ({ id: b.id, key: g.key, stockMm: b.stock, from: b.source, offcutMm: b.drop, keep: b.reusable, cuts: b.cuts.map((c) => ({ piece: c.id, mm: c.cut, element: c.element })) })));
        return {
          settings: { kerfMm: p.settings.kerf, trimMm: p.settings.trim, endAllowanceMm: p.settings.end, minOffcutMm: p.settings.keep, minPieceMm: p.settings.min },
          sizes: p.groups.map((g) => ({ key: g.key, material: WORDS.material(g), size: g.label, stockMm: g.row.stock, joint: g.row.joint, offcutsMm: g.row.offcuts, installedMm: Math.round(g.installed), joints: g.joints, problem: g.problem })),
          purchase: p.purchase.map((x) => ({ key: x.key, size: x.label, stockMm: x.stock, qty: x.qty })), couplings: p.joints.filter((j) => j.buy).map((j) => ({ key: j.key, joint: j.joint, qty: j.qty })), welds: p.joints.filter((j) => !j.buy).map((j) => ({ key: j.key, joint: j.joint, qty: j.qty })),
          fittings: p.fittings.map((f) => ({ key: f.key, kind: f.kind, detail: f.detail, valve: f.valve, qty: f.qty })),
          totals: p.totals, stockPieces: bars.length, cuttingPlan: bars.slice(0, LIMIT),
          ...(a.includeCsv ? { purchaseCsv: csvOf(purchaseRows(p, WORDS)), cutListCsv: csvOf(cutRows(p, WORDS)) } : {}),
        };
      },
    },
    {
      name: 'pipe_stock_set', group: 'edit', rollbackPreview: true, title: 'Set pipe stock lengths',
      description: 'Keeps in the model the stock lengths, joint and workshop offcuts per pipe material and size, and the kerf, trim, end allowance and offcut limits, used by the pipe cut plan. One undo step. The pipes are not changed.',
      inputSchema: { type: 'object', additionalProperties: false, required: [], properties: SETTINGS },
      run: async (a) => {
        const { gathered, saved } = read();
        checkKeys(gathered, a);
        await edit('set pipe stock lengths', saveSettings(merged(saved, a)));
        return { saved: true, sizes: (a.sizes || []).length };
      },
    },
  ];
}
