#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-scripting-help.mjs (MW.1666): every example of the help topic "Script a building model" run as written, against the
 * package packed into a scratch folder, plus the exit codes and the refusals of `cadcraft ids` / `cadcraft eval`.
 *
 *   node tools/bimcraft-test/test-scripting-help.mjs [--keep]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let pass = 0, fail = 0;
const ok = (c, name, extra = '') => { if (c) pass++; else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + String(extra).slice(0, 700) : '')); } };

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1666-'));
const PKG = path.join(TMP, 'package'), PROJ = path.join(TMP, 'project');
const pk = spawnSync(process.execPath, [path.join(ROOT, 'tools/mcp/pack.mjs'), '--out', PKG], { encoding: 'utf8', timeout: 110000 });
ok(pk.status === 0, 'pack.mjs builds the package', pk.stderr);
fs.mkdirSync(path.join(PROJ, 'node_modules/@getcadcraft'), { recursive: true });
fs.mkdirSync(path.join(PROJ, 'bin'));
fs.symlinkSync(PKG, path.join(PROJ, 'node_modules/@getcadcraft/mcp'));
fs.writeFileSync(path.join(PROJ, 'bin/cadcraft'), '#!/bin/sh\nexec node ' + JSON.stringify(path.join(PKG, 'cli/cadcraft.mjs')) + ' "$@"\n', { mode: 0o755 });
fs.writeFileSync(path.join(PROJ, 'package.json'), '{ "name": "scratch", "private": true, "type": "module" }\n');
fs.copyFileSync(path.join(ROOT, 'public_html/assets/apps/bimcraft/dev/samples/sample-house.ifc'), path.join(PROJ, 'house.ifc'));
fs.copyFileSync(path.join(ROOT, 'tools/bimcraft-test/fixtures/scripting-sample.ids'), path.join(PROJ, 'rules.ids'));
fs.copyFileSync(path.join(ROOT, 'lib/python/cadcraft.py'), path.join(PROJ, 'cadcraft.py'));
const env = { ...process.env, PATH: path.join(PROJ, 'bin') + ':' + process.env.PATH, CADCRAFT_MCP: 'node ' + path.join(PKG, 'mcp/server.mjs'), PYTHONDONTWRITEBYTECODE: '1' };
const run = (cmd, args) => spawnSync(cmd, args, { cwd: PROJ, env, encoding: 'utf8', timeout: 100000 });

const md = fs.readFileSync(path.join(ROOT, 'public_html/assets/apps/bimcraft/dev/help/script-a-building-model.md'), 'utf8');
const blocks = [...md.matchAll(/```(sh|js|python)\n([\s\S]*?)```/g)].map((m) => ({ lang: m[1], code: m[2] }));
ok(blocks.filter((b) => b.lang === 'sh').length === 3 && blocks.some((b) => b.lang === 'js') && blocks.some((b) => b.lang === 'python'), 'the topic has its examples');

// shell: each line by itself; `cadcraft ids` ends with 1 (the walls fail)
const out = {};
for (const line of blocks.filter((b) => b.lang === 'sh').flatMap((b) => b.code.trim().split('\n'))) {
  const r = run('sh', ['-c', line]);
  const want = /^cadcraft ids/.test(line) ? 1 : 0;
  ok(r.status === want, 'shell: ' + line + ' exits ' + want, r.status + ' ' + r.stderr + r.stdout);
  out[line] = r.stdout;
}
const by = (re) => Object.entries(out).find(([k]) => re.test(k))?.[1] || '';
ok(/13 failing objects/.test(by(/^cadcraft ids/)) && /FAIL {2}Walls have a fire rating: 13 applicable, 0 passed, 13 failed/.test(by(/^cadcraft ids/)) && /N\/A {3}Columns have a name/.test(by(/^cadcraft ids/)), 'ids: counts per specification', by(/^cadcraft ids/));
ok(/Level 1 +13 +181\.693623/.test(by(/group by level/)), 'eval: the table', by(/group by level/));
const sum = /36\.3387246/;
ok(sum.test(by(/count\(spaces\)/)), 'eval: the sum', by(/count\(spaces\)/));
ok(/^name,level\r?\n/.test(by(/--csv/)), 'eval --csv', by(/--csv/));
ok(fs.existsSync(path.join(PROJ, 'report.html')) && /13/.test(fs.readFileSync(path.join(PROJ, 'report.html'), 'utf8')) && fs.statSync(path.join(PROJ, 'report.xlsx')).size > 1000, 'the reports are written');
ok(fs.existsSync(path.join(PROJ, 'level1.pdf')) && /Garden wall/.test(fs.readFileSync(path.join(PROJ, 'edited.ifc'), 'utf8')), 'the edit is saved and the level plotted');

const js = blocks.find((b) => b.lang === 'js').code;
fs.writeFileSync(path.join(PROJ, 'example.mjs'), js);
const j = run(process.execPath, ['example.mjs']);
ok(j.status === 0 && j.stdout.trim() === '13 IfcWall\n1 13\n36.3387246', 'JavaScript example: the same numbers', j.status + ' ' + j.stdout + j.stderr);
ok(/Garden wall/.test(fs.readFileSync(path.join(PROJ, 'edited-js.ifc'), 'utf8')), 'JavaScript example: saved');
fs.writeFileSync(path.join(PROJ, 'example.py'), blocks.find((b) => b.lang === 'python').code);
const p = run('python3', ['example.py']);
ok(p.status === 0 && p.stdout.trim() === '13 IfcWall\n1 13\n36.3387246', 'Python example: the same numbers', p.status + ' ' + p.stdout + p.stderr);
ok(fs.existsSync(path.join(PROJ, 'edited-py.ifc')) && /Garden wall/.test(fs.readFileSync(path.join(PROJ, 'edited-py.ifc'), 'utf8')), 'Python example: saved');

// exit codes and refusals
const cc = (...a) => run('cadcraft', a);
fs.writeFileSync(path.join(PROJ, 'bad.ifc'), 'this is not a model\n');
fs.writeFileSync(path.join(PROJ, 'bad.ids'), '<nothing/>\n');
fs.writeFileSync(path.join(PROJ, 'ok.ids'), fs.readFileSync(path.join(PROJ, 'rules.ids'), 'utf8').replace(/<specification name="Walls[\s\S]*?<\/specification>/, ''));
let r = cc('ids', 'house.ifc', 'ok.ids');
ok(r.status === 0, 'ids: all pass exits 0', r.status + r.stdout + r.stderr);
for (const [a, what] of [[['ids', 'bad.ifc', 'rules.ids'], 'a damaged model'], [['ids', 'gone.ifc', 'rules.ids'], 'a missing model'], [['ids', 'house.ifc', 'bad.ids'], 'a file that is no IDS'], [['eval', 'bad.ifc', 'count(walls)'], 'eval on a damaged model'], [['eval', 'house.ifc', 'select nam from walls'], 'a bad column'], [['eval', 'house.ifc', 'count(walls) + 2m'], 'a unit in a sum']]) {
  r = cc(...a);
  ok(r.status === 2, what + ' exits 2', r.status + ' ' + r.stdout + r.stderr);
}
ok(/line 1, column 16/.test(r.stderr), 'the error names the place in the line', r.stderr);
r = cc('ids', 'house.ifc', 'bad.ifc', 'rules.ids', 'ok.ids', '--html', 'many.html', '--only', 'failed', '--json');
const J = (() => { try { return JSON.parse(r.stdout); } catch { return null; } })();
ok(r.status === 2 && J && J.checks.filter((c) => c.counts).length === 2 && fs.existsSync(path.join(PROJ, 'many-house-rules.html')) && fs.existsSync(path.join(PROJ, 'many-house-ok.html')), 'several models and IDS files, one unreadable: exit 2, the others are checked', r.status + r.stdout.slice(0, 300) + r.stderr);
r = cc('ids', 'house.ifc', 'rules.ids', '--csv');
ok(r.status === 1 && r.stdout.trim().split(/\r?\n/).length === 14 && /^model,ids,specification/.test(r.stdout), 'ids --csv: a header and 13 failures', r.stdout.slice(0, 300));
// a model opened with no window answers after an edit
fs.writeFileSync(path.join(PROJ, 'edit.mjs'), "import { open } from '@getcadcraft/mcp';\nconst m = await open('house.ifc');\nconst n = async () => (await m.eval('count(walls)')).rows[0][0];\nconst a = await n();\nawait m.edit([{ tool: 'walls_add', args: { level: 'Level 1', points: [[0, 0], [4000, 0]] } }]);\nconsole.log(a, await n(), (await m.checkIds('rules.ids')).failingObjects);\nawait m.close();\n");
r = run(process.execPath, ['edit.mjs']);
ok(r.stdout.trim() === '13 14 14', 'the query and the check see an edit', r.stdout + r.stderr);

if (!process.argv.includes('--keep')) fs.rmSync(TMP, { recursive: true, force: true }); else console.log(TMP);
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
