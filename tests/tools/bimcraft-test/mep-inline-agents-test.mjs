#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
/**
 * mep-inline-agents-test.mjs — s-3355: mep_inline_list / _add / _change (mep-inline-agents.js) on the headless core, and
 * mep-model.js moveValve: the pipe on one side gets shorter, on the other longer; ports stay connected; refusals change nothing.
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const imp = (f) => import(pathToFileURL(path.join(ROOT, f)).href);
let pass = 0, fail = 0;
const ok = (c, m, x = '') => { if (c) pass++; else fail++; console.log((c ? '  ok   ' : '  FAIL ') + m + (!c && x ? ' - ' + String(x).slice(0, 500) : '')); };
const { createEnv, headlessTools } = await imp('tools/cli/headless/tools.mjs');
const { createDispatcher } = await imp('tools/mcp/core.mjs');
const d = createDispatcher({ server: { name: 'cadcraft', version: 't' }, allowed: () => ['read', 'edit', 'save'] });
for (const t of headlessTools(createEnv())) d.tool(t);
const h = async (name, a) => { const r = await d.call(name, a); if (r.isError) throw new Error(name + ': ' + r.content?.[0]?.text); return r.structuredContent; };
const err = async (name, a) => { try { await h(name, a); return ''; } catch (e) { return e.message; } };
const doc = (await h('ifc_new', { name: 'Slide', levels: 1 })).doc;
const run = (await h('mep_run_add', { doc, kind: 'pipe', system: 'cw', size: '2', points: [[0, 0, 2400], [6000, 0, 2400], [6000, 4000, 2400]] })).run;
const list = async () => (await h('mep_inline_list', { doc })).runs.find((r) => r.run === run);
let r = await h('mep_inline_add', { doc, run, kind: 'gate', near: [2000, 30] });
ok(r.inline.length === 1 && r.inline[0].kind === 'gate' && r.inline[0].at_mm === 2000, 'add near a point', JSON.stringify(r));
r = await h('mep_inline_add', { doc, run, kind: 'ball', at_mm: 4000 });
ok(r.inline.length === 2, 'add at a distance');
r = await h('mep_inline_change', { doc, run, index: 0, action: 'move', at_mm: 5000 });
ok(r.inline.map((v) => v.kind + '@' + v.at_mm).join() === 'ball@4000,gate@5000', 'slide past another part: order follows the run', JSON.stringify(r.inline));
r = await h('mep_inline_change', { doc, run, index: 1, action: 'move', at_mm: 7500 });
ok(r.inline[1].at_mm === 7500, 'slide round the corner onto the next leg', JSON.stringify(r.inline));
const before = JSON.stringify((await list()).inline);
for (const [at, re, what] of [[6000, /No room/, 'on the elbow'], [4000, /No room/, 'onto the other valve'], [10, /No room/, 'at the very end'], [99999, /past an end/, 'past the end']]) {
  const why = await err('mep_inline_change', { doc, run, index: 1, action: 'move', at_mm: at });
  ok(re.test(why), 'refused ' + what + ' in words', why);
}
ok(JSON.stringify((await list()).inline) === before, 'refusals change nothing');
ok(/duct, not on a pipe/.test(await err('mep_inline_add', { doc, run, kind: 'damper-fire', at_mm: 1000 })), 'a damper on a pipe is refused');
r = await h('mep_inline_change', { doc, run, index: 0, action: 'replace', kind: 'check' });
ok(r.inline[0].kind === 'check' && r.inline[0].at_mm === 4000, 'replace keeps the place');
r = await h('mep_inline_change', { doc, run, index: 0, action: 'remove' });
ok(r.inline.length === 1 && r.inline[0].kind === 'gate', 'remove');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
