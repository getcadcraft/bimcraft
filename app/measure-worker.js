/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: worker plumbing; an error goes to the console. */
/**
 * measure-worker.js — Measure's tables of one large element, made off the page (PERF.81). Started by measure-tables.js TableWorker.
 *   ← { ready: true }   → { positions, indices, matrix, edgesOnly }   ← elementTables' answer | { error }
 */
import { elementTables } from './measure-tables.js';

self.onmessage = (e) => {
  try {
    const out = elementTables(e.data);
    const { edges, points, lookup: l, faces: f } = out;
    self.postMessage(out, [edges, points, ...(l ? [l.head, l.next, f.tv, f.start, f.other, f.tris] : [])].map((a) => a.buffer));
  } catch (err) { self.postMessage({ error: String(err?.message || err) }); }
};
self.postMessage({ ready: true });
