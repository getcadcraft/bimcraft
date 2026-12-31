#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-move-after-copy.mjs — Copy belongs to the command it was switched on in. COPY is Move with Copy on; MOVE, ROTATE and
 * SCALE started afterwards move, turn and scale the picked wall and add none. The real Move tools (modify-ui.js) on a real model,
 * with the page around them stood in for.
 *   node bin/test-bimcraft-move-after-copy.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const VENDOR = path.join(ROOT, 'public_html/assets/vendor');
const VERBOSE = process.argv.includes('--verbose');
const MAP = {
  'manifold-3d': 'manifold-3d/current/manifold.js', proj4: 'proj4/current/proj4.esm.min.js', three: 'three/current/three.module.js',
  delaunator: 'delaunator/current/index.js', 'robust-predicates': 'robust-predicates/current/index.js',
};
const urls = Object.fromEntries(Object.entries(MAP).map(([k, v]) => [k, pathToFileURL(path.join(VENDOR, v)).href]));
register('data:text/javascript,' + encodeURIComponent(`const map = ${JSON.stringify(urls)};
export async function resolve(spec, ctx, next) { return Object.hasOwn(map, spec) ? { url: map[spec], shortCircuit: true } : next(spec, ctx); }`), import.meta.url);

// the page: only what mounting the tools asks of it
globalThis.window = { addEventListener() {} };
globalThis.document = { addEventListener() {}, querySelector: () => null };
globalThis.localStorage = { getItem: () => null, setItem() {} };

const app = (f) => import(pathToFileURL(path.join(APP, f)).href);
(await app('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const WebIFC = await app('ifc/api.js');
const { IfcModel } = await app('ifc-model.js');
const { IfcEditor } = await app('ifc-edit.js');
const { ModelWriter } = await app('model-write.js');
const N = await app('new-model.js'), OPS = await app('model-ops.js'), MW = await app('model-walls.js');
const { mountModify } = await app('modify-ui.js');

let pass = 0, fail = 0;
const ok = (c, m, extra) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra === undefined ? '' : '  → ' + JSON.stringify(extra).slice(0, 400))); } };

const text = N.newBuilding({ name: 'Move', levels: N.stackLevels(1, 3000, () => 'Level 1'), fileName: 'm.ifc', now: new Date('2026-12-30T12:00:00Z') });
const eng = await IfcModel.create(WebIFC, null);
await eng.load(new TextEncoder().encode(text));
const ed = new IfcEditor(WebIFC, eng);
const W = () => new ModelWriter(WebIFC, ed.api, ed.mid);
const L1 = OPS.snapshotModel(ed).levels[0];
ed.modelChange(OPS.drawWalls({ storey: L1.guid, segs: [{ a: [0, 0], b: [4000, 0] }], typeKey: 'int-2x4' }));
const walls = () => MW.readWalls(W());
const first = walls()[0].guid;
const wall = () => walls().find((w) => w.guid === first);

// Move's Copy button in Tool options
const button = { dataset: { modCopy: '' }, pressed: null, addEventListener() {}, setAttribute(k, v) { if (k === 'aria-pressed') this.pressed = v; } };
const exts = [], picked = new Set();
let line = '';   // the status line
const A = {
  S: { on: true, tool: 'select', units: 'mm', level: L1.guid },
  t: (k) => k,
  root: { querySelector: () => null, querySelectorAll: (s) => (s === '[data-mod-copy]' ? [button] : []) },
  host: { status(m) { line = m; }, viewer: () => ({ selection: picked }), select: (keys) => { picked.clear(); for (const k of keys) picked.add(k); } },
  ed: () => ed, kb: () => 0, selectedKeys: () => [...picked],
  commit: (op, meta) => ed.modelChange(op, meta),
  setTool: (name) => { A.S.tool = name; for (const x of exts) x.toolChanged?.(name); },
  drawOverlay() {}, level: () => L1, snapAt: (p) => ({ p, kind: 'free' }),
};
mountModify({ extend: (x) => { exts.push(x); return A; } });
const M = window.bimcraftModify, tools = exts.find((x) => x.tools?.includes('move'));

const select = () => A.host.select([W().byGuid(first)]);
const clicks = (...points) => { for (const p of points) tools.click(p); };
// Esc as model-ui.js does it: the command takes it first, else the tool is put down
const esc = () => { while (A.S.tool !== 'select') if (!tools.escape()) A.setTool('select'); };
const shiftKey = (k) => tools.key({ key: k.toUpperCase(), shiftKey: true }, k);
const at = () => wall().a.map(Math.round);

let aside = 0;   // every copy goes further off to the right, out of the way of the wall under test
async function copyOnce() {
  await M.run('copy');   // the Copy command: Modify menu, ribbon, typed COPY
  ok(M.state.copy === true && button.pressed === 'true', 'COPY starts with Copy on', [M.state.copy, button.pressed]);
  select();
  const n = walls().length;
  clicks([0, 0], [aside += 10000, 0]);
  ok(walls().length === n + 1, 'COPY adds a wall', [n, walls().length]);
  // it stays ready for the next one until Esc
  clicks([0, 0], [aside += 10000, 0]);
  ok(walls().length === n + 2 && M.state.copy === true, 'and another from the same command', [n, walls().length, M.state.copy]);
  esc();
}

// MOVE, by Shift+M and by the command: the wall moves, none is added
for (const [how, start] of [['Shift+M', () => shiftKey('m')], ['the Move command', () => M.run('move')]]) {
  await copyOnce();
  await start();
  ok(A.S.tool === 'move' && M.state.copy === false && button.pressed === 'false', how + ' after COPY: Copy is off', [A.S.tool, M.state.copy, button.pressed]);
  select();
  const n = walls().length, [x, y] = at();
  clicks([0, 0], [0, -2000]);
  ok(walls().length === n, how + ' after COPY adds no wall', [n, walls().length]);
  ok(at()[0] === x && at()[1] === y - 2000, how + ' after COPY moves the picked wall', [[x, y], at()]);
  esc();
}

// ROTATE after COPY turns the wall itself
await copyOnce();
shiftKey('r');
select();
{
  const n = walls().length, [x, y] = at();
  clicks([x, y], [x + 1000, y], [x, y + 1000]);
  ok(walls().length === n, 'ROTATE after COPY adds no wall', [n, walls().length]);
  const w = wall();
  ok(Math.round(w.a[0]) === Math.round(w.b[0]), 'ROTATE after COPY turns the picked wall', [w.a, w.b]);
}
esc();

// SCALE after COPY scales the wall itself
await copyOnce();
shiftKey('s');
select();
{
  const n = walls().length, [x, y] = at(), len = () => Math.round(Math.hypot(wall().b[0] - wall().a[0], wall().b[1] - wall().a[1])), before = len();
  clicks([x, y], [x, y + 1000], [x, y + 2000]);
  ok(walls().length === n, 'SCALE after COPY adds no wall', [n, walls().length]);
  ok(len() === 2 * before, 'SCALE after COPY scales the picked wall', [before, len()]);
}
esc();

// MOVE chosen while COPY is still running, before any copy was made: the status line does not go on saying Copy is on
await M.run('copy');
ok(line === 'model.move.copyon', 'COPY says Copy is on', line);
shiftKey('m');
ok(M.state.copy === false && line !== 'model.move.copyon', 'MOVE chosen during COPY: Copy is off and the status line no longer says it is on', [M.state.copy, line]);
esc();

// C still switches Copy on for the Move it is pressed in
shiftKey('m');
tools.key({ key: 'c' }, 'c');
ok(M.state.copy === true && button.pressed === 'true', 'C switches Copy on in Move', [M.state.copy, button.pressed]);
select();
{
  const n = walls().length;
  clicks([0, 0], [0, -4000]);
  ok(walls().length === n + 1, 'and that move copies', [n, walls().length]);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
