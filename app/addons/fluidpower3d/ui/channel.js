/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ui/channel.js — the same-browser link between the CadCraft diagram page and the BimCraft model page (FX.766 phase 4).
 * Both are pages of one origin: a BroadcastChannel says "something is waiting" and IndexedDB keeps the content, so a page opened later still finds it
 * (the same pattern as lib/partlink). Across computers the circuit file stays the way. Nothing here changes either document.
 *   key 'circuit'  CadCraft -> BimCraft: the link wrapper { format: 'cadcraft-fluidpower-link', version: 1, circuit, source, sentAt, results? }
 *   key 'pending'  BimCraft -> CadCraft: { circuitHash, at, rows: [{ id, kind, action, text, part }] }  what the diagram still lacks (parts placed in 3D that it does not have)
 */
const NAME = 'cadcraft-fluid3d';

function idbKv(idb = globalThis.indexedDB) {
  if (!idb) return null;
  let dbp = null;
  const open = () => dbp || (dbp = new Promise((res, rej) => { const rq = idb.open(NAME, 1); rq.onupgradeneeded = () => rq.result.createObjectStore('kv'); rq.onsuccess = () => res(rq.result); rq.onerror = () => { dbp = null; rej(rq.error); }; }));
  const run = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const tx = db.transaction('kv', mode), rq = fn(tx.objectStore('kv')); tx.oncomplete = () => res(rq ? rq.result : undefined); tx.onerror = tx.onabort = () => rej(tx.error); }); };
  return { put: (k, v) => run('readwrite', (s) => s.put(v, k)), get: async (k) => (await run('readonly', (s) => s.get(k))) ?? null, del: (k) => run('readwrite', (s) => s.delete(k)) };
}

/** → { put(key, value), get(key), post(msg), on(fn), close() }. Without IndexedDB or BroadcastChannel it keeps values in memory (one page only). */
export function openLink() {
  const kv = idbKv(), mem = new Map(), BC = globalThis.BroadcastChannel, ch = BC ? new BC(NAME) : null;
  return {
    async put(key, value) { const v = JSON.parse(JSON.stringify(value)); if (kv) { try { await kv.put(key, v); return; } catch { /* memory */ } } mem.set(key, v); },
    async get(key) { if (kv) { try { return await kv.get(key); } catch { /* memory */ } } return mem.has(key) ? mem.get(key) : null; },
    post: (msg) => { if (ch) ch.postMessage(msg); },
    on: (fn) => { if (ch) ch.addEventListener('message', (e) => fn(e.data)); },
    close: () => { if (ch) ch.close(); },
  };
}
