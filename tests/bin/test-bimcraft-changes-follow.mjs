#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * FX.1315: what follows the changes list (accepted problems, IDS, design options and so on) gets a task each on a large
 * model, so it no longer adds up to one long pause; a small model is followed at once, as before. A newer round drops
 * the one before.
 *
 *   node tests/bin/test-bimcraft-changes-follow.mjs
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const load = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const { followRounds } = await load('app/ui-util.js');

let bad = 0, good = 0;
const ok = (cond, label) => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label); };
const settle = () => new Promise((r) => setTimeout(r, 50));

const rounds = followRounds(), done = [];
let follow = rounds(false);
follow(() => done.push('now'));
ok(done.join() === 'now', 'a small model: a job runs at once');
follow = rounds(true);
for (const n of [1, 2, 3]) follow(() => done.push(n));
let between = 0;
setTimeout(() => { between = done.length; }, 0);
ok(done.length === 1, 'a large model: the jobs wait');
await settle();
ok(done.join() === 'now,1,2,3' && between === 2, 'then each has a task of its own, in order');
follow = rounds(true);
follow(() => done.push('dropped'));
follow = rounds(true);
follow(() => done.push('kept'));
await settle();
ok(done.includes('kept') && !done.includes('dropped'), 'a new round drops the one before');
follow = rounds(true);
follow(() => done.push('waiting'));
rounds(false)(() => done.push('at once'));
await settle();
ok(done.includes('at once') && !done.includes('waiting'), 'a round that runs at once drops it too');
const report = console.error;
let said = 0;
console.error = () => { said++; };
follow = rounds(true);
follow(() => { throw new Error('one job fails'); });
follow(() => done.push('after'));
await settle();
console.error = report;
ok(said === 1 && done.includes('after'), 'a failing job is reported and the next still runs');

console.log('\n' + good + ' passed, ' + bad + ' failed');
process.exit(bad ? 1 : 0);
