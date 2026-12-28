/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: worker plumbing; no words of its own. */
/**
 * library-read-async.js — readSolidAsync(bytes, kind, opts, { signal, onStage, onPage }) → what readSolid (library-read.js) gives,
 * worked out in a module worker so a big file does not hold the page (MW.1626). One worker per read: it is ended when the read
 * is over or stopped, so a stopped read leaves nothing behind. A stopped read rejects with `err.stopped`. When a worker cannot
 * start (no Worker, or it fails before it says it is ready) the read runs on this thread (`onPage` is told first: that part
 * cannot be stopped). Never after Stop.
 */
import * as i18n from './i18n.js';

export const stoppedError = () => Object.assign(new Error('stopped'), { stopped: true });

function startWorker() {
  return new Worker(new URL('./library-read-worker.js', import.meta.url), { type: 'module', name: 'BimCraft Library reader' });   // i18n-ignore: worker name (developer tools)
}

async function onThisThread(bytes, kind, opts, signal, onStage, onPage) {
  if (signal?.aborted) throw stoppedError();
  onPage?.();
  await new Promise((r) => setTimeout(r, 30));
  const { readSolid } = await import('./library-read.js');
  return readSolid(bytes, kind, { ...opts, onStage });
}

export function readSolidAsync(bytes, kind, opts = {}, { signal = null, onStage = null, onPage = null, makeWorker = startWorker } = {}) {
  if (signal?.aborted) return Promise.reject(stoppedError());
  const here = () => onThisThread(bytes, kind, opts, signal, onStage, onPage);
  let w;
  try { w = makeWorker(); } catch { return here(); }
  return new Promise((resolve, reject) => {
    let ready = false, over = false;
    const end = (fn, v) => {
      if (over) return;
      over = true;
      signal?.removeEventListener('abort', stop);
      w.onmessage = w.onerror = null;
      try { w.terminate(); } catch { /* gone already */ }
      fn(v);
    };
    const stop = () => end(reject, stoppedError());
    signal?.addEventListener('abort', stop, { once: true });
    w.onmessage = (e) => {
      const m = e.data;
      if (m.ready) {
        ready = true;
        const copy = new Uint8Array(bytes);   // the caller keeps its own bytes
        w.postMessage({ bytes: copy, kind, opts, lang: i18n.catalog() }, [copy.buffer]);
      } else if (m.stage) onStage?.(m.stage, m.fraction);
      else if (m.error) end(reject, Object.assign(new Error(m.error.message), m.error.code ? { code: m.error.code, vars: m.error.vars || {} } : {}));
      else end(resolve, m.out);
    };
    w.onerror = (e) => {
      e?.preventDefault?.();
      if (ready) end(reject, new Error(e?.message || 'worker error'));
      else end(() => here().then(resolve, reject));
    };
  });
}
