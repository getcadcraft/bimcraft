#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-pipe-stock.mjs — the pipe cut plan (mep/pipe-stock.js, s-3359): splitting, offcuts first, stock packing, the joints
 * and fittings counted, settings kept in the file, the CSV lists and the assistant tools. On a new building made here (IFC4, mm).
 *   node bin/test-bimcraft-pipe-stock.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const VERBOSE = process.argv.includes('--verbose');
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(spec, ctx, next) {
  if (spec === 'manifold-3d') return { url: ${JSON.stringify(pathToFileURL(path.join(ROOT, 'public_html/assets/vendor/manifold-3d/current/manifold.js')).href)}, shortCircuit: true };
  return next(spec, ctx);
}`), import.meta.url);
(await import(pathToFileURL(path.join(APP, 'i18n.js')).href)).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const imp = (f) => import(pathToFileURL(path.join(APP, f)).href);
const WebIFC = await imp('ifc/api.js');
const { IfcModel } = await imp('ifc-model.js');
const { IfcEditor } = await imp('ifc-edit.js');
const { ModelWriter } = await imp('model-write.js');
const OPS = await imp('model-ops.js');
const N = await imp('new-model.js');
const M = await imp('mep-model.js');
const { DEFAULT_CLASS } = await imp('mep/pipes.js');
const S = await imp('mep/pipe-stock.js');
const { stockTools } = await imp('mep-stock-agents.js');

let pass = 0, fail = 0;
const ok = (c, m, detail = '') => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (detail ? ' (' + detail + ')' : '')); } };
const quiet = (fn) => async (...a) => { const l = console.log, w = console.warn; console.log = console.warn = () => {}; try { return await fn(...a); } finally { console.log = l; console.warn = w; } };

console.log('== splitting and packing');
ok(JSON.stringify(S.splitLength(14000, 6000, 100)) === '[6000,6000,2000]', '14 m in 6 m lengths');
ok(JSON.stringify(S.splitLength(6000, 6000, 100)) === '[6000]', 'exactly one stock length is not split');
ok(JSON.stringify(S.splitLength(6030, 6000, 100)) === '[5930,100]', 'never a rest shorter than the shortest piece');
const group = (lengths) => ({ groups: [{ key: 'steel|STD|1', mat: 'steel', cls: 'STD', size: '1', label: '1"', splits: 0, fittings: [], pieces: lengths.map((l, i) => ({ id: 'CW-1-P' + (i + 1), length: l, run: 'r', system: 'cw', level: 'L1', element: 'e' + i })) }] });
let p = S.planStock(group([3000, 2990, 1990, 1990, 1990]), {});
ok(p.totals.newBars === 2 && p.totals.bought === 12000 && p.totals.joints === 0, 'five pieces into two 6 m lengths (3 mm kerf)', JSON.stringify(p.totals));
p = S.planStock(group([3000, 3000]), { kerf: 3 });
ok(p.totals.newBars === 2, 'two 3000 pieces do not fit one 6000 with a kerf between');
p = S.planStock(group([3000, 3000]), { kerf: 0 });
ok(p.totals.newBars === 1 && p.totals.waste === 0, 'without kerf they do');
p = S.planStock(group([2900]), { rows: { 'steel|STD|1': { stock: [3000, 6000] } } });
ok(p.purchase.length === 1 && p.purchase[0].stock === 3000, 'the shortest stock length that holds the cuts is bought');
p = S.planStock(group([3000, 1000]), { rows: { 'steel|STD|1': { offcuts: [1200, 9999e9, -4] } } });
ok(p.totals.offcutsUsed === 1 && p.totals.newBars === 1 && p.groups[0].bars[0].source === 'offcut' && p.groups[0].bars[0].drop === 197, 'the workshop offcut is used first; a bad offcut is dropped', JSON.stringify(p.groups[0].bars));
p = S.planStock(group([1000]), { end: 15 });
ok(p.groups[0].bars[0].cuts[0].cut === 1030, 'the allowance is added to both ends');
p = S.planStock(group([1000]), { rows: { 'steel|STD|1': { stock: [50] } } });
ok(p.problems.length === 1 && p.problems[0].problem === 'short' && !p.purchase.length, 'a stock length shorter than the shortest piece is said, not planned');
ok(!Object.keys(S.cleanSettings(JSON.parse('{"rows":{"__proto__":{"stock":[1]}}}')).rows).length, 'untrusted keys are dropped');

console.log('== a model');
const bytes = new TextEncoder().encode(N.newBuilding({ name: 'Stock', levels: N.stackLevels(1, 3000, () => 'Level 1'), fileName: 's.ifc', now: new Date('2026-12-27T12:00:00Z') }));
const eng = await quiet(IfcModel.create)(WebIFC, null);
await quiet((b) => eng.load(b))(bytes);
let ed = new IfcEditor(WebIFC, eng);
const w = () => new ModelWriter(WebIFC, ed.api, ed.mid);
const storey = OPS.snapshotModel(ed).levels[0].guid;
const apply = async (label, o) => ed.modelChange(o, { label });
const storeyId = w().byGuid(storey);
ok(!!storeyId, 'the new building has a level');
await apply('run', M.placeRun({ storey, kind: 'pipe', system: 'cw', mat: 'steel', cls: DEFAULT_CLASS.steel, size: '1', points: [[0, 0, 2500], [14000, 0, 2500], [14000, 4000, 2500]] }));
let g = S.gatherModel(w());
ok(g.groups.length === 1 && g.groups[0].pieces.length === 2, 'two straight pipes either side of the elbow', JSON.stringify(g.groups.map((x) => x.pieces.map((q) => q.length))));
ok(g.groups[0]?.fittings.some((f) => f.kind === 'bend' && f.qty === 1), 'one elbow');
ok(g.groups[0]?.pieces.every((q) => q.element.length === 22), 'each piece names its element in the model', JSON.stringify(g.groups[0]?.pieces[0]));
let plan = S.planStock(g, S.readSettings(w()));
const straight = plan.totals.installed;
ok(plan.totals.joints === 2 && plan.joints[0]?.joint === 'buttweld' && !plan.joints[0].buy, 'the long straight is welded twice', JSON.stringify(plan.joints));
ok(plan.groups[0].cutPieces.every((q) => q.cut <= 6000) && Math.abs(plan.groups[0].cutPieces.reduce((s, q) => s + q.model, 0) - straight) < 0.5, 'no piece is longer than a stock length and nothing is lost');
const key = g.groups[0].key;
await apply('stock', S.saveSettings({ kerf: 2, rows: { [key]: { stock: [3000], joint: 'threaded', offcuts: [1500] } } }));
let s = S.readSettings(w());
ok(s.kerf === 2 && s.rows[key].joint === 'threaded' && s.rows[key].stock[0] === 3000, 'the settings are in the model');
plan = S.planStock(S.gatherModel(w()), s);
ok(plan.joints[0].buy && plan.joints[0].qty >= 5, 'threaded 3 m lengths: couplings to buy', JSON.stringify(plan.joints));
const out = await ed.save();
const eng2 = await quiet(IfcModel.create)(WebIFC, null);
await quiet((b) => eng2.load(b))(out);
const ed2 = new IfcEditor(WebIFC, eng2);
ok(S.readSettings(new ModelWriter(WebIFC, ed2.api, ed2.mid)).rows[key]?.joint === 'threaded', 'save and reopen keeps them');

console.log('== lists and tools');
const words = { col: (k) => k, material: (x) => x.mat, joint: (k) => k, item: (k) => k, valve: (k) => k, source: (k) => k, system: (k) => k, yes: 'yes', no: 'no' };
const buy = S.purchaseRows(plan, words), cut = S.cutRows(plan, words);
ok(buy.some((r) => r[0] === 'pipe' && r[4] === 3000) && buy.some((r) => r[0] === 'coupling') && buy.some((r) => r[0] === 'bend'), 'purchasing list: pipe, couplings, elbow', JSON.stringify(buy));
ok(cut.length - 1 === plan.totals.pieces, 'cut list: one row per piece');
class ToolError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const [read, set] = stockTools({ W: w, ToolError, edit: apply });
let r = await read.run({ includeCsv: true, sizes: [{ key, stockMm: [6000], joint: 'press' }] });
ok(r.sizes[0].stockMm[0] === 6000 && r.couplings[0].joint === 'press' && r.purchaseCsv.startsWith('item,') && S.readSettings(w()).rows[key].joint === 'threaded', 'pipe_cut_plan: overrides apply to the call only');
await set.run({ sizes: [{ key, joint: 'grooved' }] });
s = S.readSettings(w());
ok(s.rows[key].joint === 'grooved' && s.rows[key].stock[0] === 3000 && s.rows[key].offcuts[0] === 1500, 'pipe_stock_set keeps what was not given');
let code = '';
try { await read.run({ sizes: [{ key: 'no|such|1' }] }); } catch (e) { code = e.code; }
ok(code === 'not_found', 'an unknown size key is refused');

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
