#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-redo-delete.mjs — Redo of a Delete or a Cut with the element picked again (Undo clears the pick, so a person clicks it once
 * more) rebuilds the view with nothing picked. Redo used to pick the element it had just deleted and fill Properties from it, which threw
 * "Cannot read properties of null (reading 'Name')" and left its old values in the panel. Redo of a paste still picks the copy.
 *   node bin/test-bimcraft-redo-delete.mjs [--verbose]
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

const app = (f) => import(pathToFileURL(path.join(APP, f)).href);
(await app('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
Object.defineProperty(globalThis, 'navigator', { value: { clipboard: { writeText: async () => {} } }, configurable: true });   // Copy and Cut put text there

const WebIFC = await app('ifc/api.js');
const { IfcModel } = await app('ifc-model.js');
const { IfcEditor } = await app('ifc-edit.js');
const N = await app('new-model.js'), OPS = await app('model-ops.js');
const { mountEditMenu } = await app('edit-menu-ui.js');

let pass = 0, fail = 0;
const ok = (c, m, extra) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra === undefined ? '' : '  → ' + JSON.stringify(extra).slice(0, 400))); } };

/** The Edit menu of the app on a building with two walls, here as another program's elements or placed items are (the building tools
 *  delete the walls they drew themselves). The view is a stand-in: its rebuild does with the id it is given what library-place-ui.js
 *  does, and its Undo what editing-addons-ui.js does. */
async function session() {
  const engine = await IfcModel.create(WebIFC, null);
  const first = await engine.load(new TextEncoder().encode(N.newBuilding({ name: 'N', levels: N.stackLevels(1, 3000, () => 'L1'), fileName: 'n.ifc', now: new Date('2026-12-09T12:00:00Z') })));
  const ed = new IfcEditor(WebIFC, engine);
  const storey = OPS.snapshotModel(ed).levels[0].guid;
  ed.modelChange(OPS.drawWalls({ storey, segs: [{ a: [0, 0], b: [6000, 0] }, { a: [0, 4000], b: [6000, 4000] }], typeKey: 'int-2x4', height: 2700 }));

  const picked = new Set(), panel = { name: null }, errors = [], kept = new Map();
  const viewer = {
    selection: picked, get selected() { return [...picked][0] ?? null; }, shownKeys: () => [],
    select(keys) { picked.clear(); for (const k of keys === null || keys === undefined ? [] : typeof keys === 'number' ? [keys] : keys) picked.add(k); },
  };
  const ST = { mode: 'ifc', editor: ed, ifc: engine, model: first, viewer, modelTag: 'm', ifcName: 'n.ifc', srcMemo: {}, selInfo: null, selected: null };
  const showProps = async (id) => { panel.name = (await engine.properties(id)).name; };
  const clearProps = () => { panel.name = null; };
  const rebuild = async (selectId) => {
    ST.model = await engine.load(ed.save(), undefined, { keyBase: 0, coordination: engine.api.GetCoordinationMatrix(ST.model.modelID) });
    ed.reindex();
    viewer.select(null);   // setModel clears the pick
    if (selectId !== null && selectId !== undefined) { viewer.select(selectId); await showProps(selectId); } else clearProps();
  };
  let pending = Promise.resolve();
  const guard = (fn) => { pending = Promise.resolve().then(fn).catch((e) => { errors.push(e.message); }); };
  const menu = mountEditMenu({
    ST, guard, rebuild, showProps, clearProps, showMany: () => {}, afterPick: () => {}, afterEdit: () => {}, status: () => {},
    libItems: new Map(), elementSnaps: new Map(), clsMemo: {}, editButtons: [], MENU_TITLE: {}, SPATIAL: /^Ifc(Project|Site|Building|BuildingStorey|Space)$/,
    store: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) },
    cur: () => ({ mi: 0 }), coordMatrix: () => engine.api.GetCoordinationMatrix(ST.model.modelID), undoHook: { undone() {}, redone() {} },
    undo: () => { if (ed.undo()?.journal) guard(() => rebuild(null)); },
  });
  await rebuild(null);
  const walls = () => OPS.snapshotModel(ed).walls;
  const idOf = (guid) => engine.api.GetAllLines(ST.model.modelID) && [...ST.model.classOf.keys()].find((id) => engine.api.GetLine(ST.model.modelID, id, false)?.GlobalId?.value === guid);
  const pick = async (id) => { viewer.select(id); await showProps(id); };
  const act = async (name) => { menu.act(name); await pending; };
  return { ed, walls, idOf, pick, act, picked, panel, errors };
}

for (const how of ['delete', 'cut']) {
  const S = await session(), guid = S.walls()[0].guid, id = S.idOf(guid);
  await S.pick(id);
  const name = S.panel.name;
  ok(!!name, how + ': the wall is picked and Properties shows it');
  await S.act(how);
  ok(S.walls().length === 1, how + ': the wall is gone', S.walls().length);
  await S.act('undo');
  ok(S.walls().length === 2 && !S.picked.size && S.panel.name === null, how + ': Undo brings it back with nothing picked');
  await S.pick(id);   // the person clicks it again
  await S.act('redo');
  ok(!S.errors.length, how + ': Redo raises no error', S.errors);
  ok(S.walls().length === 1 && !S.walls().some((x) => x.guid === guid), how + ': Redo takes the wall away again');
  ok(!S.picked.size && S.panel.name === null, how + ': Redo leaves nothing picked and Properties empty', { picked: [...S.picked], panel: S.panel.name });
  await S.act('undo');
  ok(S.walls().length === 2, how + ': and Undo still brings it back', S.walls().length);
}

{
  const S = await session(), id = S.idOf(S.walls()[0].guid);
  await S.pick(id);
  await S.act('copy');
  await S.act('paste-in-place');
  ok(S.walls().length === 3, 'paste: a third wall', S.walls().length);
  await S.act('undo');
  await S.act('redo');
  ok(!S.errors.length, 'paste: Redo raises no error', S.errors);
  ok(S.walls().length === 3 && S.picked.size === 1 && !!S.panel.name && !S.picked.has(id), 'paste: Redo picks the copy and shows it', { picked: [...S.picked], panel: S.panel.name });
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
