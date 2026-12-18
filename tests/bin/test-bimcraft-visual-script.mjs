#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-visual-script.mjs — the visual script add-on (addons/visual-script) and the add-on API's draw (1.1):
 *   1. graph.js on its own: order, loops refused, lacing (a list where one value goes runs the node per item), an error
 *      stopping only what is downstream, cleanGraph dropping what does not fit — the Draw tools a stand-in.
 *   2. the example graph through api.draw on a new building (cc-ifc in Node): four walls round a room, a floor, a door, one
 *      undo step each under the add-on's name; run again with a wider slider after draw.remove = still one room, wider;
 *      draw.remove refuses what the add-on did not make; no "draw" permission = refused.
 *   3. a node for every Draw tool (tool-nodes.js): ports from every real schema, columns made and taken back, refusals,
 *      unknown tools kept.
 * Runs from a clean clone (`npm test`) or the site's layout (bin/ beside public_html/).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..');
const APP = [path.join(ROOT, 'public_html/assets/apps/bimcraft/dev'), path.join(ROOT, '../app'), path.join(ROOT, 'app')].find((d) => fs.existsSync(path.join(d, 'addons/visual-script/graph.js')));
const imp = (p) => import(pathToFileURL(path.join(APP, p)).href);
let bad = 0, good = 0;
const ok = (cond, label, detail = '') => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && detail ? ' (' + detail + ')' : '')); };

const G = await imp('addons/visual-script/graph.js');
const { NODE_TYPES, exampleGraph } = await imp('addons/visual-script/nodes.js');
const types = new Map(NODE_TYPES.map((t) => [t.type, t]));

// ------------------------------------------------------------------ 1. the graph on its own
console.log('== graph.js');
{
  const calls = [];
  let k = 0;
  const cx = { draw: async (name, a) => { calls.push([name, a]); if (name === 'walls_add') return { walls: a.points.map(() => 'W' + k++) }; if (name === 'floor_add') return { floor: 'F' + k++ }; if (name === 'opening_add') return { [a.kind]: 'O' + k++ }; if (name === 'model_describe') return { levels: [{ name: 'Level 1' }], walls: { count: 4 }, rooms: [{ area: 24 }] }; return {}; } };
  let g = G.cleanGraph(exampleGraph(), types);
  ok(g.nodes.length === 9 && g.links.length === 8, 'the example graph is kept whole by cleanGraph');
  let r = await G.runGraph(g, types, cx);
  ok(!r.errors.size && calls.map((c) => c[0]).join() === 'walls_add,floor_add,opening_add,model_describe', 'runs in order: walls, floor, door, summary', calls.map((c) => c[0]).join());
  ok(JSON.stringify(calls[0][1].points) === '[[0,0],[6000,0],[6000,4000],[0,4000]]' && calls[0][1].closed === true, 'the walls go round the 6000 × 4000 rectangle the sliders make');
  ok(calls[2][1].wall === 'W0' && r.out.get('n8').value[0] === 24, 'the door goes in the first wall; Watch shows the room area');

  // lacing: a series of origins → one rectangle per origin → one walls_add per rectangle
  g = G.newGraph();
  g.nodes.push({ id: 's', type: 'series', x: 0, y: 0, v: { start: 0, step: 8000, count: 3 } }, { id: 'p', type: 'point', x: 0, y: 0, v: {} }, { id: 'r', type: 'rectangle', x: 0, y: 0, v: {} }, { id: 'w', type: 'walls', x: 0, y: 0, v: {} });
  ok(G.connect(g, 's', 'list', 'p', 'x') && G.connect(g, 'p', 'point', 'r', 'origin') && G.connect(g, 'r', 'points', 'w', 'points'), 'connect: series → point → rectangle → walls');
  ok(!G.connect(g, 'w', 'walls', 's', 'start'), 'a wire that closes a loop is refused');
  calls.length = 0;
  r = await G.runGraph(g, types, cx);
  ok(calls.length === 3 && calls[2][1].points[0][0] === 16000 && r.out.get('w').walls.length === 3 && r.out.get('w').walls[0].length === 4, 'three origins: three rooms of four walls (lists lace like Dynamo\'s longest)', JSON.stringify(r.out.get('w')));

  // an error stops only what is downstream
  g = G.newGraph();
  g.nodes.push({ id: 'a', type: 'rectangle', x: 0, y: 0, v: { width: -1 } }, { id: 'b', type: 'walls', x: 0, y: 0, v: {} }, { id: 'c', type: 'number', x: 0, y: 0, v: { value: 5 } });
  G.connect(g, 'a', 'points', 'b', 'points');
  r = await G.runGraph(g, types, cx);
  ok(r.errors.get('a') === 'size' && r.errors.get('b') === 'upstream' && r.out.get('c').value === 5, 'a bad size: its node and the walls after it fail; the others run');
  // formulas
  g = G.newGraph();
  g.nodes.push({ id: 'e', type: 'expression', x: 0, y: 0, v: { formula: 'a * 2 + 1m', a: 500 } });
  r = await G.runGraph(g, types, cx);
  ok(r.out.get('e').value === 2000, 'Formula uses the family editor\'s language (units: 1m = 1000)');
  // cleanGraph drops what does not fit
  g = G.cleanGraph({ format: G.FORMAT, nodes: [{ id: 'a', type: 'number', v: { value: 1, junk: { x: 1 } } }, { id: 'b', type: 'nope' }, { id: 'a', type: 'text' }, { id: 'c', type: 'watch' }],
    links: [{ from: 'a', out: 'value', to: 'c', in: 'value' }, { from: 'a', out: 'value', to: 'c', in: 'value' }, { from: 'b', out: 'x', to: 'c', in: 'value' }] }, types);
  ok(g.nodes.map((n) => n.id).join() === 'a,c' && g.links.length === 1 && !('junk' in g.nodes[0].v), 'cleanGraph: unknown types, repeated ids, extra and dangling links, unknown values dropped');
  ok(G.cleanGraph({ format: 'other' }, types).nodes.length === 0, 'cleanGraph: another format → an empty graph');
}

// ------------------------------------------------------------------ 2. through api.draw on a real model
console.log('== api.draw (add-on API 1.1) on a new building');
const vendor = [path.join(ROOT, 'public_html/assets/vendor/manifold-3d/current/manifold.js'), path.join(APP, '../devshell/vendor/manifold-3d/3.5.4/manifold.js')].find((f) => fs.existsSync(f));
if (!vendor) console.log('  (skipped: manifold-3d is not here — run npm test, which fetches it)');
else {
  const three = [path.join(ROOT, 'public_html/assets/vendor/three/0.186.1'), path.join(APP, '../devshell/vendor/three/0.186.1')].find((d) => fs.existsSync(d)) || '';
  register('data:text/javascript,' + encodeURIComponent(`export async function resolve(spec, ctx, next) {
    if (spec === 'manifold-3d') return { url: ${JSON.stringify(pathToFileURL(vendor).href)}, shortCircuit: true };
    if (spec === 'three') return { url: ${JSON.stringify(pathToFileURL(path.join(three, 'three.module.js')).href)}, shortCircuit: true };
    if (spec.startsWith('three/addons/')) return { url: ${JSON.stringify(pathToFileURL(path.join(three, 'addons')).href + '/')} + spec.slice(13), shortCircuit: true };
    return next(spec, ctx);
  }`), import.meta.url);
  if (fs.existsSync(path.join(APP, 'lang/en.json'))) (await imp('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
  const WebIFC = await imp('ifc/api.js');
  const { IfcModel } = await imp('ifc-model.js');
  const N = await imp('new-model.js');
  const { IfcEditor } = await imp('ifc-edit.js');
  const { snapshotModel } = await imp('model-ops.js');
  const { makeBimcraftApi } = await imp('addons/bimcraft-api.js');
  const quiet = (fn) => async (...a) => { const l = console.log, w = console.warn; console.log = console.warn = () => {}; try { return await fn(...a); } finally { console.log = l; console.warn = w; } };
  const text = N.newBuilding({ name: 'VS', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'vs.ifc', now: new Date('2026-10-27T12:00:00Z') });
  const eng = await quiet(IfcModel.create)(WebIFC, null);
  await quiet((b) => eng.load(b))(new TextEncoder().encode(text));
  const ed = new IfcEditor(WebIFC, eng);
  const addonApi = (permissions) => makeBimcraftApi({ onDeactivate() {}, log() {} }, { id: 'visual-script', manifest: { name: 'Visual script', permissions } }, {
    registry: { importers: new Map(), exporters: new Map(), changed() {} }, changeListeners: new Set(), commands: new Map(), props: new Map(), tabs: new Map(),
    draw: { ed: () => ed, apply: async (label, op, prefix) => ed.modelChange(op, { label: prefix + label }) },
  });
  const api = addonApi(['draw']);
  const drawTools = api.draw.tools().map((d) => d.name);
  ok(['model_describe', 'walls_list', 'walls_add', 'opening_add', 'floor_add', 'levels_add', 'grid_add'].every((name) => drawTools.includes(name)), 'draw.tools(): the assistant\'s Draw tools with their schemas');
  await assert.rejects(() => addonApi(['model']).draw.run('model_describe'), /permissions/);
  ok(true, 'without "draw" in its permissions an add-on is refused');
  const cx = { draw: (name, a) => api.draw.run(name, a) };
  const g = G.cleanGraph(exampleGraph(), types);
  let r = await G.runGraph(g, types, cx);
  ok(!r.errors.size, 'the example graph runs on the model', JSON.stringify([...r.errors]));
  let snap = snapshotModel(ed);
  const room = r.out.get('n8').value;
  ok(snap.walls.length === 4 && snap.openings.length === 1 && room.length === 1 && room[0] > 20 && room[0] < 24, 'four walls, a door and one room inside the 6 × 4 m walls (' + room[0] + ' m²)');
  ok(ed.changes.map((c) => c.label).join('|') === 'Visual script: add 4 walls|Visual script: add a floor|Visual script: add a door', 'one undo step each, under the add-on\'s name', ed.changes.map((c) => c.label).join('|'));
  const first = api.draw.made();
  ok(first.length >= 6, 'draw.made(): what it made (' + first.length + ' GlobalIds)');
  await assert.rejects(() => api.draw.remove([snapshotModel(ed).levels[0].guid]), /only what this add-on made/);
  ok(true, 'draw.remove refuses a GlobalId the add-on did not make');
  // run again, wider: remove what the first run made, then the graph again
  await api.draw.remove(first);
  snap = snapshotModel(ed);
  ok(snap.walls.length === 0 && snap.openings.length === 0 && ed.changes.at(-1).label === 'Visual script: remove ' + first.length + ' elements', 'draw.remove: walls, door and floor gone in one undo step');
  g.nodes.find((n) => n.id === 'n1').v.value = 8000;
  r = await G.runGraph(g, types, cx);
  snap = snapshotModel(ed);
  const room2 = r.out.get('n8').value;
  ok(!r.errors.size && snap.walls.length === 4 && room2.length === 1 && room2[0] - room[0] > 7, 'run again with the width slider at 8000: still one room, 2 m wider (' + room2 + ' m²)');
  ok(new TextDecoder().decode(ed.save()).includes('IFCWALL'), 'the model saves with the walls');

  // ---------------------------------------------------------------- 3. a node for every Draw tool
  console.log('== tool nodes (tool-nodes.js)');
  const T = await imp('addons/visual-script/tool-nodes.js');
  const defs = api.draw.tools();
  const made = [], broken = [];
  for (const d of defs) {
    try {
      const t = T.toolNodeType(d);
      if (t.inputs.some((i) => !/^[a-z][a-z0-9_]{0,31}$/i.test(i.key) || !(i.kind in G.DEPTH))) broken.push(d.name + ' ports');
      if (t.inputs.length !== Object.keys(d.inputSchema.properties || {}).length) broken.push(d.name + ' count');
      made.push(t);
    } catch (e) { broken.push(d.name + ' ' + e.message); }
  }
  ok(made.length === defs.length && defs.length > 100 && !broken.length, 'every one of the ' + defs.length + ' Draw tools makes a node type, one port per property', broken.join('; '));
  const all = new Map([...types, ...made.map((t) => [t.type, t])]);
  const cols = all.get('tool:columns_add');
  const port = (t, k) => t.inputs.find((i) => i.key === k);
  ok(cols.title === 'Add columns' && port(cols, 'points').kind === 'points' && port(cols, 'points').required && port(cols, 'level').kind === 'text' && port(cols, 'shape').kind === 'choice' && port(cols, 'width').kind === 'number' && port(cols, 'base_offset').label === 'Base offset',
    'columns: points (required), level text, shape choice, width number, readable labels');
  ok(port(all.get('tool:grid_add'), 'origin').kind === 'point' && port(all.get('tool:grid_add'), 'u').kind === 'json' && port(all.get('tool:walls_add'), 'closed').kind === 'bool', 'a pair is a point, an object is JSON, a boolean is yes/no');
  ok(T.findTools(defs, 'col')[0].name === 'columns_add', '"col" finds the columns tool first', T.findTools(defs, 'col').slice(0, 3).map((d) => d.name).join());

  const cx2 = { draw: (name, a) => api.draw.run(name, a), made: () => api.draw.made() };
  const count = () => (new TextDecoder().decode(ed.save()).match(/=\s*IFCCOLUMN\(/g) || []).length;
  let tg = G.newGraph();
  tg.nodes.push({ id: 'l', type: 'line', x: 0, y: 0, v: { start: [1000, 1000], end: [5000, 1000] } }, { id: 'c', type: 'tool:columns_add', x: 0, y: 0, v: {} },
    { id: 'i', type: 'item', x: 0, y: 0, v: {} }, { id: 'd', type: 'describe', x: 0, y: 0, v: {} }, { id: 'w', type: 'watch', x: 0, y: 0, v: {} });
  G.connect(tg, 'l', 'points', 'c', 'points'); G.connect(tg, 'c', 'made', 'i', 'list'); G.connect(tg, 'i', 'item', 'd', 'after'); G.connect(tg, 'c', 'result', 'w', 'value');
  const before = api.draw.made();
  r = await G.runGraph(tg, all, cx2);
  const mine = api.draw.made().filter((g) => !before.includes(g));
  ok(!r.errors.size && count() === 2 && r.out.get('c').made.length === 2 && r.out.get('w').value.columns.length === 2 && r.out.get('i').item === r.out.get('c').made[0], 'Line → Add columns: two columns; made, result, Item, Describe', JSON.stringify([...r.errors]));
  ed.undo();
  ok(count() === 0, 'one Undo takes the columns back');
  ed.redo();
  await api.draw.remove(mine);
  ok(count() === 0, 'draw.remove takes what a tool node made');
  ed.undo();
  const back = count();
  ed.redo();
  ok(back === 2 && count() === 0, 'that removal is one undo step, and redo takes them again');

  // nothing wired: the tool's schema refuses with a sentence, the others run, nothing is made
  tg = G.newGraph();
  tg.nodes.push({ id: 'c', type: 'tool:columns_add', x: 0, y: 0, v: {} }, { id: 'n', type: 'number', x: 0, y: 0, v: { value: 5 } });
  r = await G.runGraph(tg, all, cx2);
  ok(r.errors.get('c') === 'columns_add.points is required.' && r.out.get('n').value === 5 && count() === 0, 'a required port left empty: refused by name, the other node ran, nothing made', r.errors.get('c'));
  // a tool that refuses on its own: its sentence
  tg = G.newGraph();
  tg.nodes.push({ id: 'p', type: 'point', x: 0, y: 0, v: {} }, { id: 'c', type: 'tool:columns_add', x: 0, y: 0, v: { shape: 'steel' } });
  G.connect(tg, 'p', 'point', 'c', 'points');
  r = await G.runGraph(tg, all, cx2);
  ok(/^Give section: /.test(r.errors.get('c')) && count() === 0, 'the tool\'s own refusal is the node\'s error (one Point wired into points)', r.errors.get('c'));

  // args: empty optionals left out, JSON parsed only with JSON.parse
  const seen = [];
  const rec = { draw: async (name, a) => { seen.push(a); return { ok: 'x' }; } };
  const grid = all.get('tool:grid_add');
  await grid.run({ level: '', u: '{"count":2,"spacing":5000}', origin: undefined }, rec);
  ok(JSON.stringify(seen[0]) === '{"u":{"count":2,"spacing":5000}}', 'empty ports are left out; typed JSON is read', JSON.stringify(seen[0]));
  await assert.rejects(() => grid.run({ u: 'count => 2' }, rec), /json:u/);
  ok(seen.length === 1, 'text that is not JSON is refused with the port\'s name, nothing is called');

  // unknown tool: kept with its values and wires, not run
  const file = { format: G.FORMAT, version: 1, nodes: [{ id: 'z', type: 'tool:no_such_tool', x: 1, y: 2, v: { depth: 7, note: 'hi' } }, { id: 'w', type: 'watch', x: 0, y: 0, v: {} }, { id: 'x', type: 'tool:Bad Name' }],
    links: [{ from: 'z', out: 'result', to: 'w', in: 'value' }] };
  const kept = G.cleanGraph(file, all);
  ok(kept.nodes.length === 2 && kept.nodes[0].v.depth === 7 && kept.nodes[0].v.note === 'hi' && kept.links.length === 1, 'cleanGraph keeps a node of an unknown tool, its values and wire');
  ok(JSON.stringify(G.cleanGraph(JSON.parse(JSON.stringify(kept)), all)) === JSON.stringify(kept), 'and it survives saving and loading again');
  r = await G.runGraph(kept, all, rec);
  ok(r.errors.get('z') === 'unknown-tool' && r.errors.get('w') === 'upstream' && seen.length === 1 && G.defOf(kept, kept.nodes[0], all).unknown === 'no_such_tool', 'it does not run; the node says unknown tool');

  // ---------------------------------------------------------------- 4. api.app (1.8): plan views, sheets, schedules, exports (MW.969)
  console.log('== api.app and the View, Sheet, Schedule and Export nodes');
  {
    const { installAgents } = await imp('agents.js');
    const { getHost } = await imp('host.js');
    // the window's own tools, as installAgents hands them to add-ons (the window's parts are stand-ins: only the definitions are used here)
    let winTools = [];
    const real = getHost({ app: 'bimcraft' }).control;
    const control = { configure() {}, tool() {}, list: () => [], files: real.files, step: real.step };
    const A = { ed: () => ed, S: {}, root: {}, host: {}, units: () => 'mm', ask: () => null, schedules: () => null };
    globalThis.window = { ccProblems: {} };   // the one thing installAgents reads of the page at its end
    installAgents({ extend: () => A }, { control, appTools: (l) => { winTools = l; }, render: {}, issues: () => [], three: {}, download() {}, model: () => null, selection: () => [] });
    delete globalThis.window;
    ok(['usd_export', 'model_save', 'views_list', 'view_picture', 'view_active', 'render_still'].every((n) => winTools.some((d) => d.name === n)), 'the window hands add-ons its view, picture, render, USD and save tools', winTools.map((d) => d.name).join());
    const pdfs = [];
    const appAdd = (permissions) => makeBimcraftApi({ onDeactivate() {}, log() {} }, { id: 'visual-script', manifest: { name: 'Visual script', permissions } }, {
      registry: { importers: new Map(), exporters: new Map(), changed() {} }, changeListeners: new Set(), commands: new Map(), props: new Map(), tabs: new Map(),
      draw: { ed: () => ed, apply: async (label, op, prefix) => ed.modelChange(op, { label: prefix + label }) },
      appEnv: { tools: () => winTools, sheetsPdf: async (ids) => { pdfs.push(ids); return { bytes: new TextEncoder().encode('%PDF-stand-in'), sheets: ids.length }; }, units: () => 'mm', fileName: () => 'vs.ifc' },
    });
    const full = appAdd(['draw', 'views', 'export']);
    const names = full.app.tools().map((d) => d.name);
    const T = await imp('addons/visual-script/tool-nodes.js');
    const appDefs = full.app.tools().map((d) => ({ ...d, app: true }));
    const nodes = [], broken = [];
    for (const d of appDefs) {
      try {
        const t = T.toolNodeType(d);
        if (t.inputs.some((i) => !/^[a-z][a-z0-9_]{0,31}$/i.test(i.key) || !(i.kind in G.DEPTH)) || t.outputs.some((o) => !/^[a-z][a-z0-9_]{0,31}$/i.test(o.key))) broken.push(d.name + ' ports');
        if (!T.TOOL_CATS.includes(t.cat)) broken.push(d.name + ' category ' + t.cat);
        nodes.push(t);
      } catch (e) { broken.push(d.name + ' ' + e.message); }
    }
    const wider = ['plan_view_set', 'sheet_list', 'sheet_add', 'sheet_view_place', 'sheet_field_set', 'sheet_delete', 'sheets_export_pdf', 'schedule_list', 'schedule_read', 'schedule_export', 'views_list', 'view_picture', 'view_active', 'issue_picture', 'usd_export', 'render_still', 'render_queue', 'model_save'];
    ok(wider.every((n) => names.includes(n)) && !broken.length, 'every one of the ' + appDefs.length + ' wider tools makes a node without throwing', broken.join('; ') + ' ' + wider.filter((n) => !names.includes(n)));
    await assert.rejects(async () => appAdd(['draw']).app.tools(), /permissions/);
    ok(!appAdd(['views']).app.tools().some((d) => d.name === 'sheets_export_pdf') && !appAdd(['export']).app.tools().some((d) => d.name === 'sheet_add'), '"views" and "export" each give their own tools only');
    await assert.rejects(() => appAdd(['export']).app.run('sheet_add', {}), /views/);
    await assert.rejects(() => full.app.run('sheet_add', { paper: 'napkin' }), /paper/);
    ok(true, 'arguments are checked against the tool\'s schema');

    const all = new Map([...types, ...nodes.map((t) => [t.type, t])]);
    const files = [];
    const cxApp = { draw: (name, a) => full.draw.run(name, a), made: () => full.draw.made(), app: async (name, a) => { const r = await full.app.run(name, a); if (r?.files) { files.push(...r.files); delete r.files; } return r; } };
    const g = G.newGraph();
    const add = (id, type, v = {}) => g.nodes.push({ id, type, x: 0, y: 0, v });
    add('lv', 'levels', { count: 4 }); add('rc', 'rectangle'); add('wa', 'walls');
    add('pv', 'tool:plan_view_set', { scale: 100 }); add('sh', 'tool:sheet_add', { number: 'A-101', title: 'Ground floor' }); add('pl', 'tool:sheet_view_place');
    add('fl', 'tool:sheet_field_set', { field: 'drawn', value: 'AB' }); add('pdf', 'tool:sheets_export_pdf'); add('sc', 'tool:schedule_export', { source: 'walls', format: 'csv' });
    G.connect(g, 'rc', 'points', 'wa', 'points'); G.connect(g, 'wa', 'walls', 'pv', 'after'); G.connect(g, 'pv', 'view', 'pl', 'view');
    G.connect(g, 'sh', 'sheet', 'pl', 'sheet'); G.connect(g, 'pl', 'sheet', 'fl', 'sheet'); G.connect(g, 'fl', 'sheet', 'pdf', 'sheets'); G.connect(g, 'wa', 'walls', 'sc', 'after');
    ok(JSON.stringify(G.cleanGraph(g, all).links) === JSON.stringify(g.links), 'the drawing graph is kept whole by cleanGraph');
    const before = full.draw.made();
    let r = await G.runGraph(g, all, cxApp);
    const { readSheets, readPlanViews } = await imp('views-model.js');
    const { ModelWriter } = await imp('model-write.js');
    const W = () => new ModelWriter(ed.W, ed.api, ed.mid);
    let sheets = readSheets(W());
    ok(!r.errors.size, 'Levels, Walls, plan view, sheet, view, title field, PDF and schedule all run', JSON.stringify([...r.errors]));
    ok(sheets.length === 1 && sheets[0].number === 'A-101' && sheets[0].views.length === 1 && sheets[0].views[0].kind === 'plan' && sheets[0].fields.drawn === 'AB' && sheets[0].titleBlock === 'side', 'one sheet with the plan on it; the field gave it the side title block', JSON.stringify(sheets));
    ok([...readPlanViews(W()).values()].some((v) => v.scale === 100), 'the plan view has scale 1:100');
    ok(pdfs.length === 1 && pdfs[0][0] === sheets[0].id && r.out.get('pdf').file === 'vs.pdf' && files.some((f) => f.name === 'vs.pdf' && f.mime === 'application/pdf'), 'the PDF of that sheet comes back to the add-on as a file', JSON.stringify(files.map((f) => f.name)));
    const csv = files.find((f) => /\.csv$/.test(f.name));
    ok(!!csv && /type|wall/i.test(csv.data) && csv.data.split('\n').length >= 2, 'the wall schedule comes back as CSV', csv && csv.data.slice(0, 300));
    // run again: the last run's sheets go, one stands
    const madeSheets = full.app.made();
    await assert.rejects(() => full.app.remove(['sheet-99']), /only what this add-on made/);
    await full.app.remove(madeSheets);
    await full.draw.remove(full.draw.made().filter((x) => !before.includes(x)));
    const levelsAfterRemove = snapshotModel(ed).levels.length;
    r = await G.runGraph(g, all, cxApp);
    sheets = readSheets(W());
    ok(madeSheets.length === 1 && !r.errors.size && sheets.length === 1, 'run again after app.remove: still one sheet', JSON.stringify([...r.errors]) + sheets.length + ' levels after remove ' + levelsAfterRemove);
    // a list of names typed into Export PDF, and a view that is not there
    await assert.rejects(() => full.app.run('sheet_view_place', { sheet: 'A-101', view: 'plan:Nowhere' }), /Nowhere|level/i);
    const pdfNode = all.get('tool:sheets_export_pdf');
    const seen = [];
    await pdfNode.run({ sheets: 'A-101, A-102', name: undefined }, { app: async (n, a) => { seen.push(a); return { file: 'x.pdf', pages: 2 }; } });
    ok(JSON.stringify(seen[0].sheets) === '["A-101","A-102"]', 'typed "A-101, A-102" is a list of two', JSON.stringify(seen[0]));
  }
}

console.log(`${good} ok, ${bad} failed`);
process.exit(bad ? 1 : 0);
