/* SPDX-License-Identifier: Apache-2.0 */
/**
 * bvh-build.js — three-mesh-bvh picking trees built in module Workers (viewer3d.js treeFor), so zoom and pan go on while a big model's trees are
 * made. A Worker gets no import map and three-mesh-bvh imports 'three' by name, so the Worker is built the way ifc/open-async.js builds its own:
 * the library is fetched through `import.meta.resolve` (the app's import map and its offline copy apply), the name is rewritten to three's URL,
 * and both go in as blob: modules. No Worker, a blocked blob: URL, a library that will not load, or `window.ccBvhWorker = false` → failed(),
 * and the viewer builds on the page.
 *
 *   const w = new BvhWorkers();
 *   w.add({ positions, index, groups, wanted(), done({ roots, indirectBuffer }), failed() })   the arrays are copied, the caller keeps its own
 *   w.prune()   after jobs stop being wanted: queued ones are dropped, a Worker busy with one is ended
 */

const IDLE_MS = 5000;   // Workers (and their copy of three) are let go this long after the last job

const BODY = (lib, three) => `import { MeshBVH } from '${lib}';
import { BufferGeometry, BufferAttribute } from '${three}';
self.onmessage = (e) => {
  const { positions, index, groups } = e.data;
  try {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(positions, 3));
    geo.setIndex(new BufferAttribute(index, 1));
    for (const g of groups) geo.addGroup(g.start, g.count, g.materialIndex);
    const { roots, indirectBuffer } = MeshBVH.serialize(new MeshBVH(geo, { indirect: true, maxLeafSize: 12 }), { cloneBuffers: false });
    self.postMessage({ roots, indirectBuffer }, [...roots, indirectBuffer.buffer]);
  } catch (err) { self.postMessage({ error: String(err && err.message || err) }); }
};
self.postMessage({ ready: true });`;

export class BvhWorkers {
  constructor(size = Math.max(1, Math.min(4, (globalThis.navigator?.hardwareConcurrency || 4) - 2))) {
    this.size = size;
    this.queue = [];
    this.workers = [];      // { w, ready, job }
    this.source = null;     // Promise<blob URL of the Worker module | null>
    this.url = null;
    this.broken = typeof Worker === 'undefined' || typeof Blob === 'undefined' || globalThis.ccBvhWorker === false || typeof import.meta.resolve !== 'function';
    this.idle = 0;
  }

  add(job) {
    if (this.broken) { job.failed(); return; }
    this.queue.push(job);
    this.pump();
  }

  prune() {
    this.queue = this.queue.filter((j) => j.wanted());
    for (const s of [...this.workers]) if (s.job && !s.job.wanted()) this.end(s);
    this.pump();
  }

  load() {
    return this.source ||= (async () => {
      try {
        const res = await fetch(import.meta.resolve('three-mesh-bvh'));
        if (!res.ok) throw new Error('three-mesh-bvh: ' + res.status);
        const three = import.meta.resolve('three');
        const lib = URL.createObjectURL(new Blob([(await res.text()).replace(/from\s*(['"])three\1/, () => 'from ' + JSON.stringify(three))], { type: 'text/javascript' }));
        this.url = URL.createObjectURL(new Blob([BODY(lib, three)], { type: 'text/javascript' }));
      } catch (e) { this.fail(e); }
    })();
  }

  pump() {
    clearTimeout(this.idle);
    if (this.broken) return;
    if (!this.queue.length) {
      if (this.workers.length && this.workers.every((s) => s.ready && !s.job)) this.idle = setTimeout(() => { for (const s of [...this.workers]) this.end(s); }, IDLE_MS);
      return;
    }
    if (!this.url) { this.load().then(() => { if (this.url) this.pump(); }); return; }
    for (const s of this.workers) if (s.ready && !s.job) this.give(s);
    const starting = this.workers.filter((s) => !s.ready).length;
    for (let n = starting; n < this.queue.length && this.workers.length < this.size; n++) this.start();
  }

  start() {
    let s;
    try { s = { w: new Worker(this.url, { type: 'module' }), ready: false, job: null }; } catch (e) { this.fail(e); return; }
    this.workers.push(s);
    s.w.onerror = (e) => { e.preventDefault?.(); this.fail(new Error(e.message || 'the picking-tree worker failed')); };   // i18n-ignore: fallback for the console warning in fail(), never shown
    s.w.onmessage = (e) => {
      const d = e.data || {};
      if (d.ready) s.ready = true;
      else {
        const job = s.job;
        s.job = null;
        if (job?.wanted()) {
          try { if (d.error) job.failed(); else job.done(d); } catch (err) { console.warn('bvh-build:', err?.message || err); job.failed(); }
        }
      }
      this.pump();
    };
  }

  give(s) {
    let job;
    while ((job = this.queue.shift())) if (job.wanted()) break;
    if (!job) return;
    try {
      const positions = job.positions.slice(), index = job.index.slice();
      s.job = job;
      s.w.postMessage({ positions, index, groups: job.groups }, [positions.buffer, index.buffer]);
    } catch (e) { s.job = null; job.failed(); }   // no memory for the copy
  }

  end(s) {
    s.w.terminate();
    this.workers.splice(this.workers.indexOf(s), 1);
  }

  /** Workers cannot be used here: what is waiting goes to the page, and so does everything later. */
  fail(err) {
    if (this.broken) return;
    this.broken = true;
    console.warn('bvh-build: picking trees built on the page instead:', err?.message || err);
    const waiting = [...this.workers.map((s) => s.job).filter(Boolean), ...this.queue];
    this.queue = [];
    for (const s of [...this.workers]) this.end(s);
    for (const j of waiting) if (j.wanted()) j.failed();
  }
}
