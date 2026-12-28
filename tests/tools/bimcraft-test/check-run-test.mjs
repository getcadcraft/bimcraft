/* SPDX-License-Identifier: Apache-2.0 */
/** MW.1709: check-run.js in Node: every check on a small building, the panels' own counts, the fail levels. node tools/bimcraft-test/check-run-test.mjs [--print] */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { load, vendorDir } from '../cli/headless/apps.mjs';
import { IfcSession } from '../cli/headless/ifc.mjs';
import { fixtureIfc } from './ifc-fixture.mjs';
import { IDS_TEXT } from './checks-test.mjs';

const R = await load('bimcraft', 'check-run.js');
const mdir = vendorDir('manifold-3d');
const manifold = await (await import(pathToFileURL(path.join(mdir, 'manifold.js')).href)).default({ locateFile: (f) => path.join(mdir, f) });
manifold.setup();
const run = (s, o = {}) => R.runBuildingChecks(s, { manifold, ...o });
let bad = 0, good = 0;
const ok = (cond, label) => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label); };
const open = (text) => IfcSession.open(new TextEncoder().encode(text), 'x.ifc');
const throwsUsage = async (fn) => { try { await fn(); } catch (e) { return e instanceof R.CheckUsage; } return false; };

console.log('== words asked for');
ok(R.parseChecks(undefined).join() === 'model,audit', 'default model,audit');
ok(R.parseChecks('all').join() === 'model,audit,clash,design,living,ids,sheets', 'all');
ok(await throwsUsage(() => R.parseChecks('model,nope')), 'unknown check name');
ok(await throwsUsage(() => R.parseChecks('ids')), 'ids without a file');
ok(await throwsUsage(() => R.parseChecks('model', { clashSet: true })), 'clash set without clash');

console.log('== fail levels');
const F = [{ severity: 'warning' }, { severity: 'note' }];
ok(R.failCode(F) === 0 && R.failCode(F, 'warning') === 1 && R.failCode(F, 'note') === 1 && R.failCode(F, 'never') === 0, 'warning + note');
ok(R.failCode([{ severity: 'error' }]) === 1 && R.failCode([], 'note') === 0, 'error, and none');
ok(await throwsUsage(() => R.failCode(F, 'fatal')), 'unknown level');

console.log('== the clash fixture, every check');
const s = await open(fixtureIfc());
const all = await run(s, { checks: 'all', ids: IDS_TEXT });
const by = (c) => all.findings.filter((f) => f.check === c);
for (const c of all.checks) console.log('     ' + c + ': ' + JSON.stringify(R.totals(by(c))));
for (const l of all.skipped) console.log('     skipped, ' + l);
ok(all.findings.every((f) => f.check && ['error', 'warning', 'note'].includes(f.severity) && Array.isArray(f.about) && f.text), 'every finding has check, severity, about, text');
ok(by('clash').length === 10 && by('clash').every((f) => f.severity === 'warning' && f.about.length === 2), 'ten hard clashes, warnings (the fixture: wall corners, walls into the slab, a stair into the slab)');
ok(by('ids').filter((f) => f.severity === 'error').length === 2, 'two walls fail the IDS, errors');
const soft = await run(s, { checks: 'ids', ids: IDS_TEXT, idsSeverity: 'note' });
ok(soft.findings.length > 0 && soft.findings.every((f) => f.severity === 'note') && R.failCode(soft.findings, 'warning') === 0, '--ids-severity=note');
ok(!all.findings.some((f) => /\b(dc|checks|ids|clash|audit)\.[a-z]+\.[a-z]/.test(f.text)), 'no language keys in the words');
const text = R.reportText(all, { failOn: 'warning' });
ok(/failing on warning$/.test(text) && text.includes('\nclash: 0 errors, 10 warnings, 0 notes'), 'text report: a count line per check and the closing line');
const json = R.reportJson(all, { failOn: 'warning' });
ok(json.ok === false && json.totals.error + json.totals.warning + json.totals.note === json.findings.length, 'json totals');
if (process.argv.includes('--print')) console.log(text);

console.log('== required-property rules');
const plain = await run(s, { checks: 'model' });
const zone = await run(s, { checks: 'model', rules: [{ cls: 'IfcWall', field: 'p:Fixture_Data.Zone' }] });
ok(zone.findings.some((f) => f.code === 'checks.required' && /Zone/.test(f.text)), 'a rule changes the findings');
ok(JSON.stringify(plain.findings) !== JSON.stringify(zone.findings), 'differs from the default rules');
ok(await throwsUsage(() => run(s, { checks: 'model', rules: { a: 1 } })), 'rules that are not a list');
ok(await throwsUsage(() => run(s, { checks: 'clash', clashSet: 'none such' })), 'unknown clash set');

console.log('== one duplicate GlobalId and two missing names');
const src = fixtureIfc();
const walls = [...src.matchAll(/^(#\d+\s*=\s*IFCWALL\()'([^']+)'(,[^,]*,)'([^']*)'/gm)];
ok(walls.length >= 4, 'fixture walls found');
const edit = (dup) => walls.slice(0, 4).reduce((text, m, i) => {
  if (i === 1 && dup) return text.replace(m[0], m[1] + "'" + walls[0][2] + "'" + m[3] + "'" + m[4] + "'");
  if (i === 2 || i === 3) return text.replace(m[0], m[1] + "'" + m[2] + "'" + m[3] + '$');
  return text;
}, src);
const dupRun = await run(await open(edit(true)), { checks: 'model' });
const fixedRun = await run(await open(edit(false)), { checks: 'model' });
for (const f of dupRun.findings) console.log('     ' + f.severity + ' ' + f.text);
ok(R.totals(dupRun.findings).error === 1 && R.failCode(dupRun.findings) === 1, 'duplicate GlobalId: one error, fails by default');
ok(R.totals(fixedRun.findings).error === 0 && R.failCode(fixedRun.findings) === 0 && R.failCode(fixedRun.findings, 'warning') === 1 && R.failCode(fixedRun.findings, 'never') === 0, 'fixed: 0 by default, 1 on warning, 0 on never');

console.log('== a clash set saved in the file');
const C = await load('bimcraft', 'clash-store.js');
const held = await open(fixtureIfc());
await held.apply('clash set', C.saveOp({ rules: [{ name: 'Walls x slabs', pairs: [{ a: 'cls:IfcWall', b: 'cls:IfcSlab' }, { a: 'set:mine', b: 'all' }] }] }));
const set = await run(held, { checks: 'clash', clashSet: 'Walls x slabs' });
ok(set.findings.length === 4 && set.findings.every((f) => f.severity === 'warning'), 'the set only: four walls into the slab (' + set.findings.length + ')');
ok(set.skipped.some((l) => l.includes('set:mine')), 'a set that lives only in the window is said, not silent');

console.log('== the showcase house: every design and living finding has its words');
const house = await run(await open(fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../fixtures/showcase/bimcraft-house.ifc'), 'utf8')), { checks: 'design,living' });
const t = R.totals(house.findings);
console.log('     ' + JSON.stringify(t));
ok(house.findings.length > 0 && house.findings.every((f) => !/\bdc\.[a-z]+\.[a-z_]|\{[a-z]+\}|undefined/i.test(f.text)), 'no language keys or unfilled places');

console.log('== MW.1781 Likely mistakes: its own heading in the command line, and model_audit with no window');
{
  const s = await IfcSession.open(new Uint8Array(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures/mw1781/likely-house.ifc'))), 'likely-house.ifc');
  const r = await run(s, { checks: ['audit'] });
  const text = R.reportText(r, { failOn: 'error' });
  ok(/\n  Likely mistakes:\n    warning: /.test(text) && r.findings.filter((f) => f.code.startsWith('audit.likely')).length === 5, 'the set prints under its own heading with its five findings');
  // agents.js imports three by name (its see-through drafts); a page's import map answers it, here a resolve hook does
  const three = pathToFileURL(path.join(vendorDir('three'), 'three.module.js')).href;
  (await import('node:module')).register('data:text/javascript,' + encodeURIComponent('export async function resolve(s, c, next) { return s === "three" ? { url: ' + JSON.stringify(three) + ', shortCircuit: true } : next(s, c); }'));
  const A = await load('bimcraft', 'agents.js'), ed = await s.editor();
  const tool = A.modelTools({ ed: () => ed, apply: async (label, op) => ed.modelChange(op) }).find((x) => x.name === 'model_audit');
  const out = await tool.run({ sets: ['likely'] });
  ok(out.count === 5 && out.findings.every((f) => f.text && f.about[0].guid) && out.sets[0].found === 5, 'model_audit returns the same five');
  const few = await tool.run({ sets: ['likely'], limit: 2 });
  ok(few.findings.length === 2 && few.more === 3, 'capped, with a count of the rest');
}

console.log(good + ' ok, ' + bad + ' failed');
process.exit(bad ? 1 : 0);
