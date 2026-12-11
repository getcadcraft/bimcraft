/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ifc-fixups-worker.js — runs ifc/fixups.js off the page (0.14 MW.432). The page sends { op: 'plan' | 'run' | 'set', id, files: [{ name, bytes }], inputs, set }
 * and gets { progress: fraction } messages, then { result } (output bytes handed over) or { error: code }. Cancel is the page ending the worker.
 */
import { plan, run, runSet } from './ifc/fixups.js';

self.onmessage = (e) => {
  const { op, id, files, inputs, set } = e.data;
  let last = 0;
  const opts = { progress: (f) => { const now = Date.now(); if (now - last > 100) { last = now; self.postMessage({ progress: f }); } } };
  try {
    const r = op === 'plan' ? plan(id, files, inputs, opts) : op === 'set' ? runSet(set, files, opts) : run(id, files, inputs, opts);
    self.postMessage({ result: r }, (r.files || []).map((f) => f.bytes.buffer));
  } catch (err) {
    self.postMessage({ error: (err && err.code) || 'fixup.unreadable' });   // i18n-ignore: a code the panel words
  }
};
