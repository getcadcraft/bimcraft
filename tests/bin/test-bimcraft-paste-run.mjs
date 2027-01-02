#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-paste-run.mjs — a pipe or duct run copied and pasted as an element (a run picked in the model tree, then Copy and Paste):
 * the copy is a run of its own where it was pasted, so the level can be changed afterwards. The copy's stored points lay on the original's,
 * and every later change of that level's pipes and ducts was refused. And a pipe whose design flow goes back to 0 has none.
 *   node bin/test-bimcraft-paste-run.mjs [--verbose]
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
const EN = JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8'));
(await app('i18n.js')).init({ strings: EN });

const WebIFC = await app('ifc/api.js');
const { IfcModel } = await app('ifc-model.js');
const { IfcEditor } = await app('ifc-edit.js');
const { ModelWriter } = await app('model-write.js');
const N = await app('new-model.js'), OPS = await app('model-ops.js'), M = await app('mep-model.js');
const { readPorts } = await app('mep/ports.js'), { numbersOf } = await app('element-numbers.js');
const { placeEquipment, readEquipment, portsAt } = await app('mep/equipment.js');
const { RUN_SUPPORTS_PSET } = await app('mep/run-supports-own.js');
const { elementsClip, besideSpot, pasteMove } = await app('clipboard.js');
const { membership, SETS_PSET, MEMBER_PSET } = await app('design-option-read.js');

let pass = 0, fail = 0;
const ok = (c, m, extra) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra === undefined ? '' : '  → ' + JSON.stringify(extra).slice(0, 500))); } };
const section = async (title, fn) => { console.log('== ' + title); try { await fn(); } catch (e) { ok(false, title + ' stopped', String(e?.stack || e).split('\n').slice(0, 3).join(' | ')); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b, tol = 0.01) => a?.length === b?.length && a.every((p, i) => p.every((x, k) => Math.abs(x - b[i][k]) <= tol));
const quiet = async (fn) => { const log = console.log; console.log = () => {}; try { return await fn(); } finally { console.log = log; } };

const COPPER = { kind: 'pipe', mat: 'copper', cls: 'L', size: '1' };
const PATH = [[0, 0, 2700], [3000, 0, 2700], [3000, 2000, 2700]];
const shifted = (pts, dx, dy) => pts.map((p) => [p[0] + dx, p[1] + dy, p[2]]);

/** A new building with two levels (or a saved file) and what the tests ask of its runs. `text`: the new file changed before it opens. */
async function model({ bytes = null, text = (s) => s } = {}) {
  const engine = await quiet(() => IfcModel.create(WebIFC, null));
  await quiet(() => engine.load(bytes || new TextEncoder().encode(text(N.newBuilding({ name: 'N', levels: N.stackLevels(2, 3000, (i) => 'L' + i), fileName: 'n.ifc', now: new Date('2026-12-09T12:00:00Z') })))));
  const ed = new IfcEditor(WebIFC, engine);
  const w = () => new ModelWriter(WebIFC, ed.api, ed.mid);
  const levels = OPS.snapshotModel(ed).levels;
  const go = (op) => ed.modelChange(op, { label: 't' });
  const runs = () => M.readRuns(w());
  const run = (guid) => runs().find((r) => r.guid === guid);
  const added = (fn) => { const had = new Set(runs().map((r) => r.guid)); fn(); return runs().filter((r) => !had.has(r.guid)); };
  const draw = (spec) => added(() => go(M.placeRun({ storey: levels[0].guid, ...COPPER, system: 'cw', points: PATH, ...spec })))[0].guid;
  const copy = (...guids) => ed.snapshot(guids.map((g) => w().productByGuid(g)));
  /** Paste → the GlobalIds of the pasted runs, in the order of the runs copied. */
  const paste = (snap, opts = {}) => added(() => ed.pasteElements(snap, { storey: snap.storey, dx: 5000, dy: 1000, about: [0, 0], ...opts })).map((r) => r.guid);
  const line = (id) => ed.api.GetLine(ed.mid, id, false);
  /** What a run is, its GlobalIds left out. */
  const partsOf = (guid) => run(guid).parts.map((id) => { const l = line(id); return l.constructor.name + ' ' + l.Name?.value; });
  /** Where the parts' ports are, in the axes of the run's level. */
  const portsOf = (guid) => { const parts = new Set(run(guid).parts); return readPorts(w()).filter((p) => parts.has(p.owner ?? p.part)); };
  /** '' when the level takes one more change, else why not. */
  const changeable = () => { try { go(M.placeRun({ storey: levels[0].guid, ...COPPER, system: 'cw', points: [[0, 90000, 2700], [3000, 90000, 2700]] })); ed.undo(); return ''; } catch (e) { return e.key || e.message; } };
  return { ed, w, levels, go, runs, run, draw, copy, paste, line, partsOf, portsOf, changeable, added };
}
/** The file as text that does not depend on line numbers: every line of an element, relation or property set with what it names written out,
 *  a GlobalId for another such line; sorted. */
function canon(ed) {
  const text = new TextDecoder().decode(ed.save()), lines = new Map([...text.matchAll(/^#(\d+)\s*=\s*(.*);\s*$/gm)].map((m) => [m[1], m[2]]));
  const root = new Map([...lines].map(([id, s]) => [id, /^[A-Z0-9]+\('([0-9A-Za-z_$]{22})'/.exec(s)?.[1]]).filter((x) => x[1]));
  const memo = new Map();
  const out = (id, top) => {
    if (!top && root.has(id)) return '<' + root.get(id) + '>';
    if (!lines.has(id)) return '<missing>';
    if (!memo.has(id)) memo.set(id, lines.get(id).split(/('(?:[^']|'')*')/).map((s, i) => (i % 2 ? s : s.replace(/#(\d+)/g, (_, n) => out(n, false)))).join(''));
    return memo.get(id);
  };
  return [...root.keys()].map((id) => out(id, true)).sort();
}
const diff = (a, b) => { const A = new Set(a), B = new Set(b); return [a.filter((x) => !B.has(x)).slice(0, 2), b.filter((x) => !A.has(x)).slice(0, 2)]; };
const redoAll = (ed) => { try { while (ed.undone.length) ed.redo(); } catch (e) { return String(e?.message || e); } return ''; };

await section('a pasted run is a run of its own where it was pasted', async () => {
  const B = await model(), g = B.draw({ valves: [{ s: 1000, kind: 'gate' }], insulation: 25 });
  B.go(OPS.op((w) => { const id = M.readRuns(w)[0].id; w.upsertPset(id, 'Site notes', [['Paint', 'IFCLABEL', 'blue']]); const l = w.touch(id); l.Name = w.L('Kitchen riser'); w.write(l); return { id }; }));
  const was = B.run(g), parts = B.partsOf(g), before = canon(B.ed), pipes = () => M.runSchedules(B.w()).pipes, one = pipes()[0].length;
  const [c] = B.paste(B.copy(g)), after = canon(B.ed), r = B.run(c);
  ok(c && c !== g && B.runs().length === 2, 'one more run', B.runs().map((x) => x.guid));
  ok(near(r?.points, shifted(PATH, 5000, 1000)), 'its points are where it was pasted', r?.points);
  ok(same(B.run(g), was) && same(B.partsOf(g), parts), 'the original is as it was', [B.run(g), was]);
  ok(same(B.partsOf(c), parts), 'the copy has the same pipes, elbow and valve', B.partsOf(c));
  ok(same([r.size, r.mat, r.cls, r.system, r.insulation, r.valves], [was.size, was.mat, was.cls, was.system, was.insulation, was.valves]), 'the same size, material, system, insulation and valve', r);
  ok(B.line(r.id).Name.value === 'Kitchen riser' && B.w().readPset(r.id, 'Site notes')?.Paint === 'blue', 'and the name and properties a person typed', B.line(r.id).Name);
  const at = (guid) => B.portsOf(guid).map((p) => p.at.map((x) => Math.round(x)));
  ok(at(g).length > 0 && near(at(c), shifted(at(g), 5000, 1000), 1), 'its parts stand there', [at(g), at(c)]);
  const no = numbersOf(B.w(), [was.id, r.id]);
  ok(no.get(r.id) && no.get(r.id) !== no.get(was.id), 'it has an element number of its own', [...no]);
  ok(pipes().length === 1 && Math.abs(pipes()[0].length - 2 * one) < 0.5, 'the pipe schedule counts both', [one, pipes()]);
  const joined = (guid) => [B.portsOf(guid).map((p) => p.system).join(), B.portsOf(guid).filter((p) => p.connectedTo).length];
  ok(joined(g)[1] > 0 && same(joined(c), joined(g)), 'its parts are joined to each other and in the system', [joined(g), joined(c)]);
  ok(B.changeable() === '', 'another run can be drawn on that level', B.changeable());
  B.go(M.changeRun(c, { size: '1-1/2' }));
  ok(B.run(c).size === '1-1/2' && B.run(g).size === '1' && near(B.run(c).points, shifted(PATH, 5000, 1000)), 'the copy changes on its own', B.runs().map((x) => [x.size, x.points]));
  B.ed.undo(); B.ed.undo();
  ok(same(canon(B.ed), before), 'Undo: the file is as before the paste', diff(canon(B.ed), before));
  B.ed.redo();
  ok(same(canon(B.ed), after), 'Redo: the file is as after it', diff(canon(B.ed), after));
  const C = await model({ bytes: B.ed.save() });
  ok(!after.some((x) => x.includes('<missing>')), 'no reference to a line that is not there');
  ok(C.runs().length === 2 && near(C.run(c)?.points, shifted(PATH, 5000, 1000)) && C.changeable() === '', 'saved and opened again: the same, and the level can be changed', C.changeable());
});

await section('turned, and onto another level', async () => {
  const B = await model(), g = B.draw({ slope: 0.01, system: 'san', mat: 'pvc', cls: '40', size: '2' }), snap = B.copy(g);
  const [a] = B.paste(snap, { dx: 1000, dy: 6000, rot: 90 });
  ok(near(B.run(a).points, [[1000, 6000, 2700], [1000, 9000, 2700], [-1000, 9000, 2700]]) && B.run(a).slope === B.run(g).slope, 'turned 90 degrees', B.run(a));
  const up = B.w().byGuid(B.levels[1].guid), [b] = B.paste(snap, { storey: up, dx: 0, dy: 0 });
  ok(B.run(b).storey === up && near(B.run(b).points, PATH), 'on the level above, at the same height above it', [B.run(b).storey, B.run(b).points]);
  ok(same(B.partsOf(a), B.partsOf(g)) && same(B.partsOf(b), B.partsOf(g)), 'both with the parts of the original', [B.partsOf(a), B.partsOf(b)]);
  B.go(M.changeRun(b, { size: '3' })); B.go(M.changeRun(a, { size: '3' }));
  ok(B.run(a).size === '3' && B.run(b).size === '3' && B.run(g).size === '2', 'and each can be changed');
});

await section('levels turned in the site, in a file in meters', async () => {
  const B = await model({ text: (s) => s.replace('.LENGTHUNIT.,.MILLI.,', '.LENGTHUNIT.,$,').replace(/3000\./g, '3.') });
  ok(Math.abs(B.levels[1].elevation - 3000) < 1e-6, 'the file is in meters', B.levels);
  const [low, up] = B.levels.map((l) => B.w().byGuid(l.guid)), place = (st) => B.line(st).ObjectPlacement.value;
  B.go(OPS.op((w) => { w.movePlacement(place(low), 1000, 2000, 0, 30); w.movePlacement(place(up), -500, 0, 3000, -15); return { id: null }; }));
  const g = B.draw({}), snap = B.copy(g);
  const world = (guid) => { const r = B.run(guid), S = B.w().storeyWorld(r.storey); return M.runVertices(r).map(([x, y, z]) => [S[0] * x + S[4] * y + S[12], S[1] * x + S[5] * y + S[13], S[2] * x + S[6] * y + S[10] * z + S[14]]); };
  const [a] = B.paste(snap, { dx: 700, dy: 300 }), [b] = B.paste(snap, { storey: up, dx: 700, dy: 300 });
  ok(near(world(a), shifted(world(g), 700, 300), 0.05), 'pasted on its own level it stands where it was put', [world(a), world(g)]);
  ok(near(world(b), shifted(world(g), 700, 300).map((p) => [p[0], p[1], p[2] + 3000]), 0.05), 'and on the other one, 3 m higher', [world(b), world(g)]);
  ok(B.changeable() === '', 'the level can be changed', B.changeable());
});

await section('Paste in place: beside the original while it is there, on its spot after a Cut', async () => {
  const B = await model();
  const clipOf = (snap, id) => elementsClip([{ id, name: '', cls: 'IfcElementAssembly', guid: '' }], { model: 'm', file: '', now: '', storey: snap.storey, storeyName: '', storeyElevation: 0, x: snap.frame.x, y: snap.frame.y, rot: snap.frame.rot, box: snap.frame.box, cut: false });
  for (const [what, spec] of [['an L', {}], ['straight, east', { points: [[0, 9000, 2700], [3000, 9000, 2700]] }], ['straight, north', { points: [[0, 20000, 2700], [0, 23000, 2700]] }], ['a riser', { points: [[0, 30000, 300], [0, 30000, 2700]] }],
    ['a duct', { kind: 'duct', system: 'supply', shape: 'rect', w: 600, h: 400, flow: 300, points: [[0, 40000, 2700], [3000, 40000, 2700]] }]]) {
    const g = B.draw(spec), id = B.run(g).id, snap = B.copy(g), clip = clipOf(snap, id), was = B.run(g).points;
    const [c] = B.paste(snap, pasteMove(clip, besideSpot(clip)));
    ok(B.ed.holds(id) && B.run(c) && same(B.partsOf(c), B.partsOf(g)) && B.run(c).points.every((p, k) => p[0] > was[k][0] + 100 && Math.abs(p[1] - was[k][1]) < 0.01 && Math.abs(p[2] - was[k][2]) < 0.01), what + ': beside the original', B.run(c)?.points);
    B.ed.undo();
    B.ed.removeElements([id]);
    ok(!B.ed.holds(id), what + ': gone after a Cut');
    ok(near(B.run(B.paste(snap, pasteMove(clip, { x: clip.x, y: clip.y, rot: clip.rot }))[0]).points, was), what + ': back on its spot');
    B.ed.undo(); B.ed.undo();
    ok(B.ed.holds(id), what + ': there again after Undo');
  }
});

await section('two runs that meet are pasted together and meet again', async () => {
  const B = await model(), main = B.draw({ points: [[0, 0, 2700], [6000, 0, 2700]] }), branch = B.draw({ size: '3/4', points: [[3000, 2000, 2700], [3000, 0, 2700]] });
  const [a, b] = B.paste(B.copy(main, branch), { dx: 0, dy: 4000 });
  ok(near(B.run(a).points, [[0, 4000, 2700], [6000, 4000, 2700]]) && near(B.run(b).points, [[3000, 6000, 2700], [3000, 4000, 2700]]), 'both at their place', [B.run(a).points, B.run(b).points]);
  ok(same(B.partsOf(a), B.partsOf(main)) && B.partsOf(a).length === 3 && same(B.partsOf(b), B.partsOf(branch)), 'the copy has its tee', B.partsOf(a));
  const [one] = B.paste(B.copy(branch), { dx: 1000, dy: 20000 });
  ok(B.run(one).parts.length === 1, 'the branch pasted alone is a pipe', B.partsOf(one));
  const was = canon(B.ed), def = B.run(main), [on] = B.paste(B.copy(branch), { dx: 1000, dy: 0 });
  ok(near(B.run(on).points, [[4000, 2000, 2700], [4000, 0, 2700]]) && B.partsOf(main).length === 5 && same(B.run(main).points, def.points), 'pasted onto the main it joins it with a tee, as a branch drawn there', B.partsOf(main));
  B.ed.undo();
  ok(same(canon(B.ed), was), 'Undo: the main has its one tee again', diff(canon(B.ed), was));
  B.ed.redo();
  const before = canon(B.ed);
  while (B.ed.changes.length) B.ed.undo();
  ok(redoAll(B.ed) === '' && same(canon(B.ed), before), 'everything undone and redone: the same file', diff(canon(B.ed), before));
});

await section('the original changes between Copy and Paste', async () => {
  const B = await model(), g = B.draw({}), snap = B.copy(g);
  B.go(M.changeRun(g, { points: shifted(PATH, 0, 8000), size: '2' }));
  const [c] = B.paste(snap);
  ok(near(B.run(c).points, shifted(PATH, 5000, 1000)) && B.run(c).size === '1', 'the copy is what was copied, where it was pasted', B.run(c));
  ok(near(B.run(g).points, shifted(PATH, 0, 8000)) && B.run(g).size === '2', 'the original keeps its change', B.run(g).points);
  const after = canon(B.ed);
  while (B.ed.changes.length) B.ed.undo();
  ok(redoAll(B.ed) === '' && same(canon(B.ed), after), 'all undone and redone: the same file', diff(canon(B.ed), after));
});

await section('changes to the copy come back with Redo', async () => {
  const B = await model(), g = B.draw({}), [c] = B.paste(B.copy(g));
  B.go(M.changeRun(c, { size: '3/4' }));
  B.ed.undo();
  B.ed.setAttribute(B.run(c).parts[1], 'Tag', 'P-7');
  const after = canon(B.ed), tag = () => B.runs().map((r) => r.parts.map((id) => B.line(id).Tag?.value ?? '').join('|'));
  ok(same(tag(), ['||', '|P-7|']), 'a tag typed on one pipe of the copy', tag());
  while (B.ed.changes.length > 1) B.ed.undo();
  ok(B.runs().length === 1 && same(tag(), ['||']), 'Undo of both: the original alone', tag());
  ok(redoAll(B.ed) === '' && same(tag(), ['||', '|P-7|']) && same(canon(B.ed), after), 'Redo of both: the same copy with its tag', tag());
  B.go(M.changeRun(c, { size: '3/4' }));
  B.go(M.removeRuns([c]));
  ok(!B.run(c) && B.run(g), 'the copy can be deleted');
  for (let i = 0; i < 4; i++) B.ed.undo();
  ok(redoAll(B.ed) === '' && !B.run(c) && B.run(g) && B.changeable() === '', 'and all of that undone and redone', B.runs().length);
});

await section('cut and pasted back', async () => {
  const B = await model(), instruments = [{ s: 500, tag: 'PT-101', kind: 'PI', loc: 'field' }];
  B.go(placeEquipment({ storey: B.levels[0].guid, kind: 'pump', x: 0, y: 0, rot: 0, system: 'hhw' }));
  const eq = readEquipment(B.w())[0], port = portsAt(eq).at(-1);
  const P = port.at, g = B.draw({ system: 'hhw', points: [P, [0, 1, 2].map((k) => P[k] + port.axis[k] * 3000)], ends: [{ eq: eq.guid, port: port.name }, null], instruments, line: 'HW-12' });
  const was = B.run(g);
  ok(was.ends[0]?.eq === eq.guid && was.instruments.length === 1 && was.line === 'HW-12', 'a run fixed to a pump, with a gauge and a line number', was);
  const [c] = B.paste(B.copy(g), { dx: 0, dy: 4000 });
  ok(same(B.run(c).ends, [null, null]) && !B.run(c).instruments.length && B.run(c).line === '', 'a copy has free ends, no gauge and no line number', B.run(c));
  B.ed.undo();
  const snap = B.copy(g);
  B.ed.removeElements([was.id]);
  ok(!B.runs().length, 'the run is cut');
  const [back] = B.paste(snap, { dx: 0, dy: 0, keepNumbers: true });
  const mine = ({ id, guid, parts, ...r }) => r;
  ok(same(mine(B.run(back)), mine(was)), 'pasted back in place it is the run that was cut, still fixed to the pump', [mine(B.run(back)), mine(was)]);
  B.ed.undo();
  // the page asks to keep numbers for the first paste only; that one was undone, so this is still the run that was cut
  const [there] = B.paste(snap, { dx: 0, dy: 4000 });
  ok(same(B.run(there).ends, [null, null]) && B.run(there).line === 'HW-12' && B.run(there).instruments.length === 1 && near(B.run(there).points, shifted(was.points, 0, 4000)), 'pasted elsewhere it keeps its gauge and line number and stays there', B.run(there));
  const [second] = B.paste(snap, { dx: 0, dy: 8000 });
  ok(!B.run(second).instruments.length && B.run(second).line === '', 'the second paste is a copy', B.run(second));
  const after = canon(B.ed);
  for (let i = 0; i < 3; i++) B.ed.undo();
  ok(same(mine(B.run(g)), mine(was)) && B.runs().length === 1, 'the pastes and the cut undone: the run is back', B.runs());
  ok(redoAll(B.ed) === '' && same(canon(B.ed), after), 'and redone: the same file', diff(canon(B.ed), after));
  while (B.runs().length !== 1 || B.runs()[0].guid !== g) B.ed.undo();
  const [copy] = B.paste(snap, { dx: 0, dy: 4000, keepNumbers: true });
  ok(!B.run(copy).instruments.length && B.run(copy).line === '' && B.run(g).line === 'HW-12' && B.run(g).instruments.length === 1, 'the cut undone and then pasted: a copy, so no gauge is there twice', B.run(copy));
  B.ed.undo();
  const both = B.copy(g, eq.guid);
  B.ed.removeElements([B.run(g).id, readEquipment(B.w())[0].id]);
  const [alone] = B.added(() => B.ed.pasteElements(both, { storey: both.storey, dx: 0, dy: 0, about: [0, 0], keepNumbers: true }));
  ok(same(alone.ends, [null, null]) && alone.line === 'HW-12' && near(alone.points, was.points) && readEquipment(B.w()).length === 1, 'cut with its pump and pasted back: not fixed to a pump that is gone', alone.ends);
});

await section('a place where the run cannot be laid out', async () => {
  const B = await model(), g = B.draw({}), snap = B.copy(g), before = canon(B.ed), n = B.ed.changes.length;
  let e = null;
  try { B.paste(snap, { dx: 0, dy: 0 }); } catch (x) { e = x; }
  ok(e?.userFacing && e.message.includes(EN['mep.err.back']) && !/[{}]/.test(e.message), 'right on top of the original: the reason is said', e?.message);
  ok(same(canon(B.ed), before) && B.ed.changes.length === n && B.changeable() === '', 'nothing was pasted', diff(canon(B.ed), before));
});

await section('the original deleted between Copy and Paste', async () => {
  const B = await model(), g = B.draw({}), snap = B.copy(g);
  B.go(M.removeRuns([g]));
  const before = canon(B.ed);
  let e = null;
  try { B.paste(snap); } catch (x) { e = x; }
  ok(e?.userFacing && e.message === EN['ifcedit.err.pastegone'] && same(canon(B.ed), before), 'nothing is pasted, and why is said', e?.message);
  B.ed.undo();
  const [c] = B.paste(snap);
  ok(near(B.run(c)?.points, shifted(PATH, 5000, 1000)) && !canon(B.ed).some((x) => x.includes('<missing>')), 'the delete undone, it is pasted', B.runs().length);
});

await section('ducts, and a wall in the same pick', async () => {
  const B = await model();
  B.go(OPS.drawWalls({ storey: B.levels[0].guid, segs: [{ a: [0, -3000], b: [6000, -3000] }], typeKey: 'int-2x4', height: 2700 }));
  const wall = OPS.snapshotModel(B.ed).walls[0].guid, d = { kind: 'duct', system: 'supply', shape: 'rect', w: 600, h: 400, flow: 300 };
  const flat = B.draw(d), flex = B.draw({ ...d, shape: 'round', w: 200, h: 200, flex: true, points: shifted(PATH, 0, 5000) });
  const r = B.ed.pasteElements(B.copy(flat, wall, flex), { storey: B.run(flat).storey, dx: 0, dy: 20000, about: [0, 0] });
  const [a, b] = B.runs().slice(2).map((x) => x.guid);
  ok(near(B.run(a).points, shifted(PATH, 0, 20000)) && same([B.run(a).w, B.run(a).h, B.run(a).flow], [600, 400, 300]) && same(B.partsOf(a), B.partsOf(flat)), 'a rectangular duct', B.run(a));
  ok(B.run(b).flex && near(B.run(b).points, shifted(PATH, 0, 25000)) && same(B.partsOf(b), B.partsOf(flex)), 'a flexible one', B.run(b));
  const W = B.w(), walls = OPS.snapshotModel(B.ed).walls;
  ok(walls.length === 2 && same(r.ids.map((id) => W.guidOf(id)).sort(), [a, b, walls.find((x) => x.guid !== wall).guid].sort()), 'and the wall; the three are what the paste made', r.ids);
  ok(B.changeable() === '', 'the level can be changed', B.changeable());
});

await section('support figures and design options', async () => {
  const B = await model(), g = B.draw({}), id = B.run(g).id;
  B.go(OPS.op((w) => {
    w.upsertPset(id, RUN_SUPPORTS_PSET, [['SpacingMm', 'IFCREAL', 1500], ['EndMm', 'IFCREAL', 150], ['ReachMm', 'IFCREAL', 1000], ['Unsupported', 'IFCTEXT', '[{"s":150,"why":"none"}]'], ['From', 'IFCLABEL', 'x']]);
    w.upsertPset(w.api.GetLineIDsWithType(w.mid, WebIFC.IFCPROJECT).get(0), SETS_PSET, [['Plant', 'IFCTEXT', JSON.stringify({ options: ['A', 'B'], primary: 'A' })]]);
    for (const x of [id, ...M.readRuns(w)[0].parts]) w.upsertPset(x, MEMBER_PSET, [['Set', 'IFCLABEL', 'Plant'], ['Option', 'IFCLABEL', 'B']]);
    return { id };
  }));
  const [c] = B.paste(B.copy(g)), ps = B.w().readPset(B.run(c).id, RUN_SUPPORTS_PSET);
  ok(ps && Number(ps.SpacingMm) === 1500 && Number(ps.EndMm) === 150 && ps.Unsupported === '[]' && ps.From === '', 'the copy keeps the spacing typed, not the places found without a surface', ps);
  ok(B.w().readPset(id, RUN_SUPPORTS_PSET).From === 'x', 'the original keeps both');
  const m = membership(B.w());
  ok([B.run(c).id, ...B.run(c).parts].every((x) => m.get(x)?.option === 'B'), 'the copy and its parts are in the option of the original', [...m.values()]);
});

await section('a design flow set back to 0', async () => {
  const B = await model(), g = B.draw({ system: 'hhw' }), stored = () => B.w().readPset(B.run(g).id, 'CadCraft_MepRun').DesignFlowLps, first = canon(B.ed);
  B.go(M.changeRun(g, { size: '1' }));
  ok(stored() === undefined, 'a pipe that never had one gets none', stored());
  B.ed.undo();
  // what Pipe sizes › Apply writes (applyHydronic)
  B.go(M.setRunSizes([{ guid: g, leg: 'flow', designLps: 0.25 }]));
  ok(B.run(g).designLps === 0.25 && M.runSchedules(B.w()).pipes[0].lps === 0.25, '0.25 L/s: in the run and in the pipe schedule', M.runSchedules(B.w()).pipes[0]);
  B.go(M.changeRun(g, { size: '1-1/4' }));
  ok(B.run(g).designLps === 0.25, 'a new size keeps it');
  B.go(M.setRunSizes([{ guid: g, leg: 'flow', designLps: 0 }]));
  ok(B.run(g).designLps === 0 && M.runSchedules(B.w()).pipes[0].lps === 0, 'back to 0: none in either', [B.run(g).designLps, M.runSchedules(B.w()).pipes[0].lps]);
  const C = await model({ bytes: B.ed.save() });
  ok(C.run(g).designLps === 0, 'also in the saved file', C.run(g).designLps);
  B.ed.undo();
  ok(B.run(g).designLps === 0.25, 'Undo: 0.25 again', B.run(g).designLps);
  B.ed.redo();
  ok(B.run(g).designLps === 0, 'Redo: 0', B.run(g).designLps);
  while (B.ed.changes.length > 1) B.ed.undo();
  ok(same(canon(B.ed), first), 'all undone: the file as it was', diff(canon(B.ed), first));
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
