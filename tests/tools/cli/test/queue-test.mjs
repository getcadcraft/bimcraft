#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** queue-test.mjs: MW.1511 `cadcraft queue` — due files, state, status changes, a half-written file, the lock, assemblies, and the
 *  sheets compared with what the app wrote (queue-app-numbers.json, taken once in the browser by browser-export-on-save.mjs).
 *  node tools/cli/test/queue-test.mjs */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { block, twoSheets, pair, pdfText, pdfPages, dxfCounts } from '../../partcraft-test/fixtures-mw1511.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEV = path.resolve(HERE, '../../../public_html/assets/apps/partcraft/dev');
const CLI = path.resolve(HERE, '../cadcraft.mjs');
(await import(DEV + '/i18n.js')).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + '/lang/en.json', 'utf8')) });
const P = await import(DEV + '/part.js'), A = await import(DEV + '/assembly.js'), F = await import('../../partcraft-test/fixtures.mjs');
const { runQueue, STATE_DIR } = await import('../queue.mjs');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'queue-test-'));
const dir = (name) => { const d = path.join(root, name); fs.mkdirSync(d, { recursive: true }); return d; };
const put = (d, name, doc, toJSON = P.toJSON) => fs.writeFileSync(path.join(d, name), toJSON(doc));
const made = (d) => fs.readdirSync(d).filter((n) => !n.startsWith('.') && !/\.partcraft(-asm)?\.json$/.test(n)).sort().join(' ');
let lines = [];
const pass_ = async (folder, more = {}) => { lines = []; return runQueue({ folder, once: true, say: (l) => lines.push(l), ...more }); };
const state = (d) => JSON.parse(fs.readFileSync(path.join(d, STATE_DIR, 'state.json'), 'utf8'));

// ---- (a) three parts: every save, on status, none
const d = dir('a');
const b = block(P, F, 'Bravo', { on: true, formats: ['pdf', 'dwg'], pattern: '{name}', when: 'status' }, { drawing: twoSheets('work') });
put(d, 'a.partcraft.json', block(P, F, 'Alpha', { on: true, formats: ['step', 'stl'], pattern: '{name}' }));
put(d, 'b.partcraft.json', b);
put(d, 'c.partcraft.json', block(P, F, 'Charlie'));
ok(await pass_(d) === 0, 'first pass exits 0');
ok(made(d) === 'Alpha.step Alpha.stl', 'first pass writes exactly the due files: ' + made(d));
ok(state(d).files['a.partcraft.json'].files.join() === 'Alpha.step,Alpha.stl', 'the state lists them');
ok(lines.some((l) => /c\.partcraft\.json: no rules/.test(l)), 'no rules is said');
const before = fs.statSync(path.join(d, 'Alpha.step')).mtimeMs;
ok(await pass_(d) === 0 && made(d) === 'Alpha.step Alpha.stl' && fs.statSync(path.join(d, 'Alpha.step')).mtimeMs === before && !lines.length, 'a second pass writes nothing');
b.drawing.status = { key: 'review' };
put(d, 'b.partcraft.json', b);
fs.writeFileSync(path.join(d, 'd.partcraft.json'), fs.readFileSync(path.join(d, 'a.partcraft.json')).subarray(0, 600));
ok(await pass_(d) === 2, 'a half written file: exit 2');
ok(made(d) === 'Alpha.step Alpha.stl Bravo-Sheet1.dwg Bravo-Sheet2.dwg Bravo.pdf', 'the status change writes PDF and DWG, past the broken file: ' + made(d));
ok(lines.some((l) => /d\.partcraft\.json: not written: it is not a readable part/.test(l)), 'the broken file is said in words');
const pdf = fs.readFileSync(path.join(d, 'Bravo.pdf')), words = pdfText(pdf);
ok(pdfPages(pdf) === 2, 'two sheets in the PDF');
ok(['R Quayle', 'QT-1511', 'Bravo'].every((w) => words.some((s) => s.includes(w))), 'the title block is filled: ' + JSON.stringify(words));
const logged = JSON.parse(fs.readFileSync(path.join(d, STATE_DIR, 'queue.log.json'), 'utf8')).results;
ok(logged.some((r) => r.file === 'b.partcraft.json' && r.files.length === 3 && typeof r.ms === 'number') && logged.some((r) => r.file === 'd.partcraft.json' && r.error), 'queue.log.json has the results and the error');
ok(!fs.existsSync(path.join(d, STATE_DIR, 'queue.lock')), 'the lock is taken away');

// ---- --dry writes nothing, --run writes one file whatever its "when" says
const e = dir('e'), out = dir('e-out');
put(e, 'b.partcraft.json', b);
put(e, 'x.partcraft.json', block(P, F, 'Xray', { on: true, formats: ['dxf'], pattern: '{name}' }));
ok(await pass_(e, { dry: true }) === 0 && made(e) === '' && !fs.existsSync(path.join(e, STATE_DIR)) && lines.some((l) => /would write DXF/.test(l)), '--dry prints and writes nothing');
ok(await pass_(e, { run: path.join(e, 'b.partcraft.json'), out }) === 0 && made(out) === 'Bravo-Sheet1.dwg Bravo-Sheet2.dwg Bravo.pdf', '--run writes now, into --out: ' + made(out));
ok(await pass_(e, { out }) === 0 && fs.existsSync(path.join(out, 'Xray.dxf')) && /LINE/.test(fs.readFileSync(path.join(out, 'Xray.dxf'), 'utf8')), 'no drawing: the DXF is the first sketch');

// ---- two parts of one name in one folder do not overwrite each other
const g = dir('g');
put(g, '1.partcraft.json', block(P, F, 'Same', { on: true, formats: ['stl'], pattern: '{name}' }));
put(g, '2.partcraft.json', block(P, F, 'Same', { on: true, formats: ['stl'], pattern: '{name}' }, { depth: 5 }));
ok(await pass_(g) === 2 && lines.some((l) => /already written from 1\.partcraft\.json/.test(l)), 'the second is refused in words');

// ---- (b) two queues on one folder
const first = lines;
fs.mkdirSync(path.join(g, STATE_DIR), { recursive: true });
fs.writeFileSync(path.join(g, STATE_DIR, 'queue.lock'), JSON.stringify({ host: 'otherbox', pid: 1, at: '2026-12-24T01:02:03.000Z', id: 'x' }));
let said = '';
try { await pass_(g); } catch (err) { said = err.message; }
ok(/otherbox/.test(said) && /2026-12-24T01:02:03/.test(said), 'the second queue refuses, naming the machine and time: ' + said);
const cli = spawnSync(process.execPath, [CLI, 'queue', g, '--once'], { encoding: 'utf8', timeout: 60000 });
ok(cli.status === 1 && /otherbox/.test(cli.stderr), 'the command says the same');
fs.writeFileSync(path.join(g, STATE_DIR, 'queue.lock'), JSON.stringify({ host: os.hostname(), pid: 2147480000, at: 'x', id: 'x' }));
ok((await pass_(g)) !== undefined, 'a lock of a gone process on this machine is taken over');
ok(first.length >= 0 && spawnSync(process.execPath, [CLI, 'queue'], { encoding: 'utf8', timeout: 60000 }).status === 2, 'no folder: usage, exit 2');

// ---- (d) an assembly of two parts
const h = dir('h');
put(h, 'pair.partcraft-asm.json', pair(P, A, F, { on: true, formats: ['stl', '3mf', 'step'], pattern: '{name}' }), A.toJSON);
ok(JSON.parse(fs.readFileSync(path.join(h, 'pair.partcraft-asm.json'), 'utf8')).version === 38, 'an assembly with rules says version 38');
ok(A.readAssembly(fs.readFileSync(path.join(h, 'pair.partcraft-asm.json'), 'utf8')).exportOnSave.formats.join() === 'step,stl,3mf', 'the rules are read back');
ok(await pass_(h) === 0 && made(h) === 'Pair.3mf Pair.step Pair.stl', 'the assembly is written: ' + made(h) + ' ' + lines.join(' | '));
const tris = fs.readFileSync(path.join(h, 'Pair.stl')).readUInt32LE(80);
ok(tris === 24, 'both blocks in one STL: ' + tris + ' triangles');
const stp = fs.readFileSync(path.join(h, 'Pair.step'), 'utf8');
ok(/NEXT_ASSEMBLY_USAGE_OCCURRENCE/.test(stp) && /'Post'/.test(stp), 'the STEP keeps the parts');
const noDraw = pair(P, A, F, { on: true, formats: ['pdf'], pattern: '{name}' });
const i = dir('i');
put(i, 'pair.partcraft-asm.json', noDraw, A.toJSON);
ok(await pass_(i) === 2 && lines.some((l) => /the assembly has no drawing/.test(l)), 'no assembly drawing: the PDF is refused in words');

// ---- the sheets the queue writes and the ones the app writes (app numbers taken once in the browser)
const numbers = path.join(HERE, 'queue-app-numbers.json');
const c = dir('c'), eos = { on: true, formats: ['pdf', 'dxf'], pattern: '{name}' };
put(c, 'cmp.partcraft.json', block(P, F, 'Compare', eos, { drawing: twoSheets() }));
ok(await pass_(c) === 0 && made(c) === 'Compare-Sheet1.dxf Compare-Sheet2.dxf Compare.pdf', 'PDF and a DXF a sheet: ' + made(c));
const got = { pdf: pdfText(fs.readFileSync(path.join(c, 'Compare.pdf'))), dxf: [1, 2].map((n) => dxfCounts(fs.readFileSync(path.join(c, `Compare-Sheet${n}.dxf`)))) };
if (fs.existsSync(numbers)) {
  const app = JSON.parse(fs.readFileSync(numbers, 'utf8'));
  ok(JSON.stringify(got.pdf) === JSON.stringify(app.pdf), 'the PDF text equals the app’s (' + got.pdf.length + ' / ' + app.pdf.length + ')');
  ok(JSON.stringify(got.dxf) === JSON.stringify(app.dxf), 'the DXF entity counts equal the app’s: ' + JSON.stringify(got.dxf) + ' / ' + JSON.stringify(app.dxf));
  ok(app.asmTriangles === tris, 'the assembly STL has the app’s triangle count: ' + tris + ' / ' + app.asmTriangles);
} else ok(false, 'queue-app-numbers.json is missing: run browser-export-on-save.mjs');

fs.rmSync(root, { recursive: true, force: true });
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
