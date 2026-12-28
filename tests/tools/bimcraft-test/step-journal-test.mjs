/* SPDX-License-Identifier: Apache-2.0 */
// MW.1476: the journal of tool steps and the steps file.  node tools/bimcraft-test/step-journal-test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { headlessTools, createEnv } from '../cli/headless/tools.mjs';
import { load } from '../cli/headless/apps.mjs';

const J = await load('bimcraft', 'step-journal.js');
const { ModelWriter } = await load('bimcraft', 'model-write.js');
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d ? ' (' + d + ')' : '')); } };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'steps-'));
const env = createEnv({ roots: [dir], undoPrefix: 'Assistant: ' });
const T = Object.fromEntries(headlessTools(env).map((x) => [x.name, x]));
const sessions = (doc) => env.docs.get(doc).s;
const journal = async (doc) => { const ed = await sessions(doc).editor(); return J.readJournal(new ModelWriter(ed.W, ed.api, ed.mid)); };

// ---- readStepsFile: everything from a file is untrusted
const code = (t) => J.readStepsFile(t).problems[0]?.code;
ok(code('nope') === 'json', 'not JSON refused');
ok(code('{"a":1}') === 'shape' && code('[]') === 'shape', 'no list refused');
ok(code(JSON.stringify(Array(300).fill({ tool: 'walls_add', args: {} }))) === 'count', '300 steps refused');
ok(code('[{"tool":"__proto__","args":{}}]') === 'step' && code('[{"tool":"constructor"}]') === 'step', 'a tool named __proto__ refused');
ok(code('[{"tool":"walls_add","args":{"__proto__":{"x":1}}}]') === 'step' && code('{"steps":[{"tool":"walls_add","args":{"a":{"prototype":1}}}]}') === 'step', 'prototype keys refused');
ok(code('[{"tool":"walls_add","args":{"a":' + '['.repeat(20) + ']'.repeat(20) + '}}]') === 'step', 'too deep refused');
ok(code('x'.repeat(2 * 1024 * 1024 + 1)) === 'size', 'over 2 MB refused');
const r0 = J.readStepsFile('{"steps":[{"tool":"walls_add","args":{"doc":"/home/x.ifc","level":"Level 1"}}]}');
ok(!r0.problems.length && !('doc' in r0.steps[0].args), 'doc argument stripped');

// ---- recording, references, one undo step
const m = await T.ifc_new.run({ levels: 2 });
const ed = await sessions(m.doc).editor();
const w1 = await T.walls_add.run({ doc: m.doc, level: 'Level 1', points: [[0, 0], [6000, 0], [6000, 4000], [0, 4000]], closed: true });
const d1 = await T.opening_add.run({ doc: m.doc, wall: w1.walls[0], kind: 'door' });
await T.element_set.run({ doc: m.doc, guid: w1.walls[0], attribute: 'Name', value: 'Jardin "é" \\ wall' });
let jr = await journal(m.doc);
ok(jr.entries.length === 3 && jr.entries.map((e) => e.tool).join() === 'walls_add,opening_add,element_set', 'three steps recorded', JSON.stringify(jr).slice(0, 300));
ok(jr.entries[2].args.value === 'Jardin "é" \\ wall' && !('doc' in jr.entries[0].args), 'text kept, doc not', jr.entries[2]?.args.value);
ok(ed.changes.length === 3, 'one undo step per tool step', String(ed.changes.length));
let f = J.toStepsFile(jr.entries);
ok(f.format === 'cc-steps-1' && f.steps[1].args.wall === '$1.walls.0' && f.steps[2].args.guid === '$1.walls.0' && f.notes.outside === 0, 'GlobalIds became references', JSON.stringify(f));
ok(J.toStepsFile(jr.entries, { from: 2 }).notes.outside === 2, 'a range counts the outside elements');
ed.undo();
ok((await journal(m.doc)).entries.length === 2, 'undo takes the journal line with the change');
ed.redo();
jr = await journal(m.doc);
ok(jr.entries.length === 3 && J.toStepsFile(jr.entries).steps[2].args.guid === '$1.walls.0', 'redo brings it back');
ed.undo(); ed.undo(); ed.undo();
ok((await journal(m.doc)).entries.length === 0, 'all undone: empty');
ed.redo(); ed.redo(); ed.redo();
const after = await T.walls_list.run({ doc: m.doc, level: 'Level 1' });
ok((await journal(m.doc)).entries.length === 3 && after.walls.length === 4 && after.walls.some((x) => x.openings.length), 'redo of all three works', String(after.walls.length));

// ---- saved in the IFC and read back
const a = path.join(dir, 'a.ifc');
await T.ifc_save.run({ doc: m.doc, path: a });
const back = await T.ifc_open.run({ path: a });
jr = await journal(back.doc);
ok(jr.entries.length === 3 && jr.entries[2].args.value === 'Jardin "é" \\ wall', 'the journal is read back from the IFC', JSON.stringify(jr.entries[2]));
const fileBack = J.toStepsFile(jr.entries);
ok(fileBack.steps[1].args.wall === '$1.walls.0', 'references from the read journal');

// ---- a dry run does not report the journal; a batch records its inner steps
const dry = await T.ifc_batch.run({ doc: back.doc, steps: [{ tool: 'levels_add', args: { count: 1 } }], dry_run: true });
ok(!dry.changed.some((x) => /Project/.test(x.kind)) && !dry.warnings.some((x) => x.what === 'data' && x.tool === 'journal'), 'dry run reports no change to the project', JSON.stringify(dry.changed));
ok((await journal(back.doc)).entries.length === 3, 'dry run records nothing');
const dry2 = await T.ifc_batch.run({ doc: back.doc, steps: [{ tool: 'walls_add', args: { level: 'Level 1', points: [[0, 9000], [3000, 9000]] } }], dry_run: true });
ok(!dry2.changed.some((x) => /Project/i.test(x.kind)), 'no project change for a wall either');
await T.ifc_batch.run({ doc: back.doc, steps: [{ tool: 'walls_add', args: { level: 'Level 1', points: [[0, 9000], [3000, 9000]] } }, { tool: 'opening_add', args: { wall: '$1.walls.0', kind: 'window' } }] });
jr = await journal(back.doc);
const bf = J.toStepsFile(jr.entries);
ok(jr.entries.length === 5 && bf.steps[4].args.wall === '$4.walls.0', 'a batch records its inner steps, renumbered to the journal', JSON.stringify(bf.steps.slice(3)));
const bed = await sessions(back.doc).editor();
ok(bed.changes.length === 1, 'the batch is still one undo step', String(bed.changes.length));
bed.undo();
ok((await journal(back.doc)).entries.length === 3, 'one undo of the batch takes its lines');

// ---- too long, the cap, clearing
const w = () => new ModelWriter(bed.W, bed.api, bed.mid);
bed.modelChange(() => w().run((x) => { J.appendEntry(x, { tool: 'walls_add', args: { note: 'n'.repeat(9000) }, result: null }); return {}; }), { label: 'long' });
jr = await journal(back.doc);
ok(jr.entries.length === 4 && jr.entries[3].tooLong === true && J.toStepsFile(jr.entries).notes.notReplayable[0].tool === 'walls_add' && J.toStepsFile(jr.entries).steps.length === 3, 'an entry over 8 KB is kept as too long and named');
const t0 = Date.now();
bed.modelChange(() => w().run((x) => { for (let i = 0; i < 500; i++) J.appendEntry(x, { tool: 'levels_add', args: { i }, result: null }); return {}; }), { label: 'many' });
console.log('  (500 appends in ' + (Date.now() - t0) + ' ms)');
jr = await journal(back.doc);
ok(jr.entries.length === 500 && jr.dropped === 4 && jr.entries[499].args.i === 499, 'at most 500, the oldest removed and counted', jr.entries.length + '/' + jr.dropped);
bed.undo();
ok((await journal(back.doc)).entries.length === 4 && (await journal(back.doc)).dropped === 0, 'undo of the overflow restores the lines');
bed.modelChange(J.clearOp(), { label: 'clear' });
ok((await journal(back.doc)).entries.length === 0, 'clear empties the journal');
const cleared = path.join(dir, 'cleared.ifc');
await T.ifc_save.run({ doc: back.doc, path: cleared });
ok((await journal((await T.ifc_open.run({ path: cleared })).doc)).entries.length === 0, 'a cleared journal saves and opens');
bed.undo();
ok((await journal(back.doc)).entries.length === 4, 'one undo brings the journal back');

// ---- the command line
const cli = fileURLToPath(new URL('../cli/cadcraft.mjs', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [cli, ...args], { cwd: dir, encoding: 'utf8', timeout: 90000 });
let p = run('steps', 'a.ifc', '-o', 's.json');
ok(p.status === 0 && fs.existsSync(path.join(dir, 's.json')), 'cadcraft steps writes the file', p.stderr + p.stdout);
const made = JSON.parse(fs.readFileSync(path.join(dir, 's.json'), 'utf8'));
ok(made.steps.length === 3 && made.steps[1].args.wall === '$1.walls.0', 'the file has references');
const b = await T.ifc_new.run({ levels: 2 });
await T.ifc_save.run({ doc: b.doc, path: path.join(dir, 'b.ifc') });
p = run('bim', 's.json', '--from', 'b.ifc', '-o', 'c.ifc', '--dry-run');
ok(p.status === 0 && /Would make/.test(p.stdout) && !fs.existsSync(path.join(dir, 'c.ifc')), 'dry run lists and writes nothing', p.stderr + p.stdout);
p = run('bim', 's.json', '--from', 'b.ifc', '-o', 'c.ifc');
ok(p.status === 0, 'replay writes c.ifc', p.stderr + p.stdout);
const c = await T.ifc_open.run({ path: path.join(dir, 'c.ifc') });
ok((await T.walls_list.run({ doc: c.doc, level: 'Level 1' })).walls.length === 4 && (await journal(c.doc)).entries.length === 3, 'c.ifc has the walls and a journal of its own');
fs.writeFileSync(path.join(dir, 'bad.json'), JSON.stringify({ format: 'cc-steps-1', steps: [{ tool: '__proto__', args: {} }] }));
p = run('bim', 'bad.json', '--from', 'b.ifc', '-o', 'd.ifc');
ok(p.status === 1 && !fs.existsSync(path.join(dir, 'd.ifc')), 'a hostile steps file is refused by the command line', p.stderr + p.stdout);
p = run('steps', 'b.ifc', '-o', 'n.json');
ok(p.status === 1 && /no tool steps/.test(p.stderr + p.stdout), 'a model without a journal says so', p.stderr + p.stdout);
fs.rmSync(dir, { recursive: true, force: true });
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
