/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person. */
/**
 * render-tools.js — the Render dialog for AI assistants (0.7 AS.6, session assistants-gaps): `render_still`, `render_queue`,
 * `view_render` and, for long renders (MW.1397), `render_status` and `render_result`.
 * Shared by ModelCraft and BimCraft: canonical in bimcraft/dev/, byte-identical copy in modelcraft/dev/ (tools/copies/sync.mjs;
 * bin/test-agents.mjs checks it). Each app's agents.js registers these tools with the app's own Render dialog hooks.
 *
 * No second renderer: a picture goes through the same calls the Render dialog's Render button makes (render/render-ui.js go():
 * the app's scene adapter, then render/render-core.js renderStill for the fast render or render/render-pt.js pathTraceStill for
 * high quality), and Save's writers (render/pt-output.js: EXR, the .ccrender file). The queue is the dialog's own (render/queue.js,
 * the same IndexedDB per app, so the jobs show in Render › Queue), run by the page's one runner (render/queue-ui.js pageQueue).
 *
 * A long render (MW.1397): render_still with wait: false answers at once with a job. A path-traced PNG on a machine with WebGPU is a
 * job of the queue; anything else (no WebGPU, the quick renderer, a time limit, EXR, .ccrender) is kept in memory and rendered in
 * turn here. Both are listed by render_status, stopped or fetched by render_result, and show in the Queue section.
 *
 *   renderTools(C, prepare) → tool definitions for C.tool()
 *     prepare() → Promise<{ scene(settings) → scene, viewSize() → {w, h}, settings() → the dialog's remembered settings | null,
 *                           fileBase() → string, download(blob, name), appName, scenes?() → [name], goScene?(i) → Promise }>
 *       (the same hooks the app hands openRenderDialog; scenes/goScene: ModelCraft's saved scenes, BimCraft's saved views — MW.1621:
 *        the view opens first, so settings() is read after it and gives the view's own render settings)
 *   (0.14 MW.390) prepare() may also give camera() / setCamera(c) / front?() / modelSun?(): `view_render` needs them for a named side and light
 *   renderSettings(base, a) · renderSize(settings, view, a)   DOM-free (Node tests)
 *
 * Nothing in the model changes (no undo step). One picture at a time per window.
 * A waited render reports its passes (ctx.progress, about once a second) and stops when the call is cancelled (ctx.signal).
 */
import { SIDE_KEYS, LIGHT_KEYS, checkViewArgs, readyForScene, lightSettings } from './render/ready-cams.js';   // 0.14 MW.390
import { QUALITY, SKIES, MAX_SIDE, SCENE_KEYS, cleanSettings, sizeFor, applyScene, sceneOf, viewHints, defaultScene } from './render/looks.js';

export const RENDER_FORMATS = Object.freeze({ png: { ext: 'png', mime: 'image/png' }, exr: { ext: 'exr', mime: 'image/x-exr' }, ccrender: { ext: 'ccrender', mime: 'application/octet-stream' } });
/** Inline pictures (returned to the assistant rather than written or downloaded): at most this many pixels on the long side. */
export const INLINE_MAX = 1600;

/** The dialog's remembered settings with the assistant's choices on top (cleaned as the dialog cleans them). */
export function renderSettings(base, a = {}) {
  let s = { ...(base && typeof base === 'object' ? base : {}) };
  if (a.preset && SCENE_KEYS.includes(a.preset)) s = applyScene(a.preset, s, { lat: a.lat ?? 0 });   // 0.10 BK.12: a scene preset first, the other choices on top
  if (a.mode) s.mode = a.mode;
  if (a.quality) s.quality = a.quality;
  if (a.sky) s.sky = a.sky;
  if (typeof a.denoise === 'boolean') s.denoise = a.denoise;
  if (typeof a.exposure === 'number') s.exposure = a.exposure;
  return cleanSettings(s);
}

/** The picture's size: width and height as given (one of them: the view's shape), else the dialog's size setting. */
export function renderSize(settings, view, a = {}) {
  const vw = Math.max(1, view?.w || 1), vh = Math.max(1, view?.h || 1);
  let w, h;
  if (a.width && a.height) { w = a.width; h = a.height; }
  else if (a.width) { w = a.width; h = Math.round((a.width * vh) / vw); }
  else if (a.height) { h = a.height; w = Math.round((a.height * vw) / vh); }
  else return sizeFor(settings, vw, vh);
  const k = Math.min(1, MAX_SIDE / w, MAX_SIDE / h);
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const SIDE = { type: 'integer', minimum: 16, maximum: MAX_SIDE };
const PATH = { type: 'string', minLength: 1, maxLength: 4096, description: 'Studio: a file inside the folders the person allowed (Settings › Assistants › Folders).' };
const SCENE = { anyOf: [{ type: 'string', minLength: 1, maxLength: 80 }, { type: 'integer', minimum: 1 }], description: 'A saved scene (ModelCraft) or saved view (BimCraft): its name, or its number from 1. The 3D view goes to it first; a BimCraft view that keeps render settings is rendered with them (walks_list says which do). Default: the view as it is.' };
const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); };
/** How many finished in-memory pictures are kept (the oldest go first). */
export const KEPT_IN_MEMORY = 8;
/** A renderer's onProgress (a fraction) → the call's progress note: passes done of `of`, about once a second, the last one always. */
export function passNotes(ctx, of, gapMs = 1000, now = () => Date.now()) {
  let last = -Infinity;
  return (f) => {
    if (!ctx?.progress) return;
    const done = Math.round(Math.max(0, Math.min(1, f)) * of), t = now();
    if (done < of && t - last < gapMs) return;
    last = t;
    ctx.progress(done, of, 'Rendering: pass ' + done + ' of ' + of);
  };
}

export function renderTools(C, prepare, { toolResult = null } = {}) {
  let busy = false, moving = false, idle = Promise.resolve(), chain = Promise.resolve();
  const BUSY = 'A render for the assistant is already running in this window; wait for it to finish.';
  const once = async (fn) => {
    if (busy) throw new Error(BUSY);
    busy = true;
    let free = null; idle = new Promise((res) => { free = res; });
    try { return await fn(); } finally { busy = false; free(); }
  };
  const page = async () => (await import('./render/queue-ui.js')).pageQueue();
  /** A waited picture is also refused while a background render of the assistant is at work. */
  const waited = async (fn) => {
    if (await background()) throw new Error(BUSY + ' render_status says how far the background render is.');
    return once(fn);
  };
  let used = false;   // nothing in the background until a wait: false call was made
  const background = async () => {
    if (!used) return false;
    const P = await page(), open = (j) => j.status === 'running' || j.status === 'waiting';
    return [...P.extra.values()].some(open) || (!!P.running && (await P.q.list()).some((j) => P.owed.has(j.id) && open(j)));
  };
  const gpu = async () => !!globalThis.navigator?.gpu && !!(await (await import('./render/pt-gpu.js')).gpuAdapter());
  /** A saved scene the assistant named → its index, or an error listing the scenes. */
  const sceneIndex = (o, q) => {
    if (q === undefined || q === null) return -1;
    if (!o.scenes || !o.goScene) throw new Error('This app has no saved scenes: the picture is of the view as it is.');
    const names = o.scenes();
    const i = typeof q === 'number' ? q - 1 : names.findIndex((n) => String(n).toLowerCase() === String(q).toLowerCase());
    if (!(i >= 0 && i < names.length)) throw new Error('No scene ' + JSON.stringify(q) + '. Scenes: ' + (names.join(', ') || 'none') + '.');
    return i;
  };
  const write = async (path, bytes, overwrite) => {
    if (!C.files.available) throw new Error('File paths work only in CadCraft Studio (the desktop app).');
    return C.files.write(path, bytes, { overwrite });
  };

  const still = {
    name: 'render_still', group: 'export', title: 'Render a picture',
    description: 'A rendered picture of the 3D view (or of a saved scene in ModelCraft, a saved view in BimCraft), as the Render dialog\'s Render button makes it, with the person\'s Render settings unless given here: mode "fast" (the quick renderer) or "hq" (the path tracer: WebGPU on the graphics card, else WebGL); quality draft / good / best = 16 / 64 / 256 samples; width and height in pixels (default the dialog\'s size); seconds = a time limit for "hq". Format png (default), or exr / ccrender (the linear picture with its render elements: "hq" only). With a path (Studio) the file is written there; without one a PNG up to ' + INLINE_MAX + ' px comes back to you as a picture, anything else downloads. Nothing in the model changes.',
    inputSchema: obj({
      mode: { type: 'string', enum: ['fast', 'hq'], description: '"fast" = the quick renderer, "hq" = the path tracer. Default: the Render dialog\'s setting.' }, quality: { type: 'string', enum: Object.keys(QUALITY), description: 'draft / good / best = 16 / 64 / 256 samples.' }, width: { ...SIDE, description: 'Picture width in pixels. Default: the dialog\'s size.' }, height: { ...SIDE, description: 'Picture height in pixels. Default: the dialog\'s size.' },
      seconds: { type: 'integer', minimum: 1, maximum: 3600, description: 'Time limit in seconds for "hq".' }, engine: { type: 'string', enum: ['auto', 'webgl'], default: 'auto', description: '"hq" only: webgl keeps the path tracer off WebGPU.' },
      preset: { type: 'string', enum: [...SCENE_KEYS, 'auto'], description: 'A scene preset (the Render dialog\'s Scene buttons): exterior (clear sky, the model\'s sun), interior (overcast sky, brighter), section (white studio, no ground, edge lines), night (the sun down, the lamps light it), or auto = section when a section cut is on, interior when the camera is inside the model, else exterior. It sets sky, brightness, ground, edge lines, quality and sun; sky, quality and exposure given here go on top. Default: the dialog\'s settings as they are.' },
      sky: { type: 'string', enum: Object.keys(SKIES), description: 'The sky to light the picture with. Default: the dialog\'s setting.' }, denoise: { type: 'boolean', description: 'Smooth the noise of an "hq" picture. Default: the dialog\'s setting.' }, scene: SCENE,
      format: { type: 'string', enum: Object.keys(RENDER_FORMATS), default: 'png', description: 'png, or exr / ccrender (the linear picture with its render elements; "hq" only).' }, path: PATH, overwrite: { type: 'boolean', default: false, description: 'Replace the file at path when it exists. Otherwise an existing file is an error.' },
      download: { type: 'boolean', default: false, description: 'Download the file even when it could come back as a picture.' },
      wait: { type: 'boolean', default: true, description: 'false: answer at once with a job and render in the background; ask render_status how far it is and render_result for the picture or to stop it. A background render is path traced ("hq") unless mode is "fast".' },
    }),
    run: (a, ctx) => (a.wait === false ? later(a) : waited(() => stillNow(a, ctx))),
  };

  /** The call's settings, view, size and scene (the view goes to a named scene first). The caller disposes job.scene. */
  const plan = async (a) => {
    const fmt = a.format || (a.path && /\.(png|exr|ccrender)$/i.exec(a.path)?.[1].toLowerCase()) || 'png';
    if (a.path && !new RegExp('\\.' + RENDER_FORMATS[fmt].ext + '$', 'i').test(a.path)) throw new Error('A ' + fmt + ' file ends in .' + RENDER_FORMATS[fmt].ext + '.');
    const o = await prepare();
    const si = sceneIndex(o, a.scene);
    if (si >= 0) await o.goScene(si);   // before the settings are read: a saved view brings its own (MW.1621)
    let s = renderSettings(o.settings?.() || null, a);
    if (a.preset === 'auto') {   // 0.10 BK.12: the preset this view asks for, read from the scene itself
      const v = o.viewSize(), probe = o.scene(s);
      let hints = {};
      try { hints = viewHints(probe, Math.max(1, v?.w || 1) / Math.max(1, v?.h || 1)); } finally { probe.dispose?.(); }
      s = renderSettings(o.settings?.() || null, { ...a, preset: defaultScene(hints) });
    }
    return { o, fmt, s, si };
  };
  const sceneFor = async (a, o, s, si) => {
    const { w, h } = renderSize(s, o.viewSize(), a);
    const scene = o.scene(s);
    if (!scene.items.some((it) => !it.lines)) { scene.dispose?.(); throw new Error('There is nothing to render in the view.'); }
    return { si, w, h, scene };
  };
  /** Render the scene (and dispose it), then the file's bytes and what there is to say about them. */
  const produce = async (a, { o, fmt, s }, { si, w, h, scene }, ctx) => {
    let r = null;
    try {
      const onProgress = passNotes(ctx, QUALITY[s.quality] || QUALITY.good);
      const signal = ctx?.signal || null;
      if (s.mode === 'hq') {
        const [PT, SE] = await Promise.all([import('./render/render-pt.js'), import('./render/session.js')]);
        r = await PT.pathTraceStill(scene, s, { w, h, onProgress, ...(signal ? { signal } : {}), seconds: a.seconds || 0, ...(a.engine === 'webgl' ? { engine: 'webgl' } : {}), hdri: SE.hdriFor(s), lut: SE.lutFor(s), volumeData: SE.volumeFor(s) });
      } else {
        const RC = await import('./render/render-core.js');
        r = await RC.renderStill(scene, s, { w, h, onProgress, ...(signal ? { signal } : {}) });
        r.engine = 'webgl-fast';
      }
    } finally { scene.dispose?.(); }
    try {
      stopIfCancelled(ctx);
      if (!r.blob) throw new Error('The render stopped before its first pass.');
      let bytes;
      if (fmt === 'png') bytes = new Uint8Array(await r.blob.arrayBuffer());
      else {
        if (!r.layers) throw new Error('This engine (' + r.engine + ') keeps no linear picture: EXR and .ccrender need WebGPU (engine auto).');
        const OUT = await import('./render/pt-output.js');
        bytes = fmt === 'exr' ? OUT.exrBytes(r.layers, { samples: r.passes, app: o.appName || 'CadCraft' })
          : OUT.writeRenderFile(r.layers, s, { samples: r.passes, app: o.appName || 'CadCraft', created: new Date().toISOString() });
      }
      const info = { format: fmt, width: r.w, height: r.h, mode: s.mode, quality: s.quality, sky: s.sky, exposure: s.exposure, preset: sceneOf(s) || 'none', samples: r.passes, ms: r.ms, engine: r.engine, ...(r.fallback && r.fallback !== 'no-webgpu' ? { fallback: r.fallback } : {}), ...(r.stopped || r.budget ? { stoppedEarly: true } : {}), ...(si >= 0 ? { scene: o.scenes()[si] } : {}), bytes: bytes.length };
      return { bytes, info };
    } finally { r?.release?.(); }
  };
  /** A finished picture to the assistant: a file at path, the picture itself, or a download. */
  const deliver = async (a, o, fmt, bytes, info) => {
    const ext = RENDER_FORMATS[fmt].ext, name = (o.fileBase ? o.fileBase() : 'render') + ' render.' + ext;
    if (a.path) return { ...info, path: await write(a.path, bytes, a.overwrite) };
    if (fmt === 'png' && !a.download && toolResult && Math.max(info.width, info.height) <= INLINE_MAX) return toolResult([{ type: 'image', data: b64(bytes), mimeType: 'image/png' }], info);
    o.download(new Blob([bytes], { type: RENDER_FORMATS[fmt].mime }), name);
    return { ...info, downloaded: name };
  };
  const stillNow = async (a, ctx) => {
    const p = await plan(a);
    if (p.fmt !== 'png' && p.s.mode !== 'hq') throw new Error(p.fmt.toUpperCase() + ' keeps the path tracer\'s linear picture: render with mode "hq".');
    const q = await sceneFor(a, p.o, p.s, p.si);
    const { bytes, info } = await produce(a, p, q, ctx);
    return deliver(a, p.o, p.fmt, bytes, info);
  };

  // ---- MW.1397: wait: false ----
  const later = async (a) => {
    if (a.path || a.download) throw new Error('With wait: false nothing is written yet: give path or download to render_result when the picture is done.');
    while (moving) await idle;   // view_render has the camera moved: wait the moment until it is back
    const p = await plan(a);
    const P = await page();
    const queued = a.mode !== 'fast' && a.engine !== 'webgl' && p.fmt === 'png' && !a.seconds && await gpu();
    if (queued) p.s = renderSettings(p.s, { mode: 'hq' });   // the queue is the path tracer's
    else if (p.fmt !== 'png' && p.s.mode !== 'hq') throw new Error(p.fmt.toUpperCase() + ' keeps the path tracer\'s linear picture: render with mode "hq".');
    const q = await sceneFor(a, p.o, p.s, p.si);
    const name = ((p.o.fileBase ? p.o.fileBase() : 'render') + (q.si >= 0 ? ' — ' + p.o.scenes()[q.si] : '') + ' — ' + new Date().toLocaleTimeString()).slice(0, 120);
    used = true;
    if (queued) {
      const [PT, SE] = await Promise.all([import('./render/render-pt.js'), import('./render/session.js')]);
      let job;
      try {
        q.scene.imagePixels = await PT.imagePixels(q.scene); q.scene.hdri = SE.hdriFor(p.s); q.scene.horizon = SE.horizonFor(p.s); q.scene.volumeData = SE.volumeFor(p.s);
        job = await P.q.addStill({ name, scene: q.scene, settings: p.s, w: q.w, h: q.h });
      } finally { q.scene.dispose?.(); }
      P.owed.add(job.id); P.tell();
      start(P, p.o);
      return { job: job.id, state: 'waiting', width: q.w, height: q.h, mode: 'hq', quality: p.s.quality };
    }
    const id = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), ac = new AbortController(), of = QUALITY[p.s.quality] || QUALITY.good;
    const job = { id, memory: true, kind: 'still', name, created: Date.now(), w: q.w, h: q.h, settings: p.s, engine: '', status: 'waiting', done: 0, total: 1, error: '', out: null, result: null };
    job.stop = () => {
      if (job.status !== 'waiting' && job.status !== 'running') return false;
      if (job.status === 'waiting') q.scene.dispose?.();
      job.status = 'stopped'; ac.abort(); P.progress.delete(id); P.tell();
      return true;
    };
    P.extra.set(id, job); P.tell();
    chain = chain.then(async () => {
      while (busy) await idle;
      while (P.running) await P.running.catch(() => {});
      if (job.status !== 'waiting') return;
      job.status = 'running'; P.progress.set(id, { f: 0, n: 0, of, t0: Date.now(), d0: 0 }); P.tell();
      try {
        const watch = { signal: ac.signal, progress: (n) => { const pr = P.progress.get(id); if (pr) { pr.n = n; pr.f = n / of; P.tell(); } } };
        const { bytes, info } = await produce(a, p, q, watch);
        job.result = { bytes, info, fmt: p.fmt }; job.passes = info.samples; job.of = of; job.done = 1;
        job.out = { blob: new Blob([bytes], { type: RENDER_FORMATS[p.fmt].mime }), name: name + ' render.' + RENDER_FORMATS[p.fmt].ext };
        job.status = 'done';
      } catch (e) {
        if (job.status !== 'stopped') { job.status = 'failed'; job.error = String(e?.code || e?.message || e).slice(0, 200); }
      }
      P.progress.delete(id);
      const old = [...P.extra.values()].filter((j) => j.status !== 'waiting' && j.status !== 'running');
      for (const j of old.slice(0, Math.max(0, old.length - KEPT_IN_MEMORY))) P.extra.delete(j.id);
      P.tell();
    });
    return { job: id, state: 'waiting', width: q.w, height: q.h, mode: p.s.mode, quality: p.s.quality };
  };
  /** Start the queue and leave it running: each job's own state says how it went. */
  const start = (P, o) => { P.start(o, () => o.settings?.() || {}).catch((e) => console.error('render queue:', e)); };

  /** One job as render_status says it. */
  const stateOf = (P, j) => {
    const here = j.memory || P.q.runningId === j.id;
    const state = j.status === 'running' && !here ? 'paused' : j.status;   // left by a closed page: the next run goes on
    const pr = state === 'running' ? P.progress.get(j.id) : null;
    const row = { job: j.id, name: j.name, state, width: j.w, height: j.h };
    const of = pr?.of ?? j.of ?? (j.kind === 'frames' ? j.total : QUALITY[j.settings?.quality] || QUALITY.good);
    row.passes = j.kind === 'frames' ? { done: j.done, total: j.total } : { done: state === 'done' ? j.passes ?? of : pr?.n ?? 0, total: of };
    if (pr && j.kind === 'still') { const ms = P.timeLeft(Date.now() - pr.t0, pr.n, pr.of); if (ms != null) row.secondsLeft = Math.round(ms / 1000); }
    if (j.kind === 'frames') row.kind = 'animation';   // passes are frames here
    if (j.error) row.error = j.error;
    return row;
  };
  const find = async (P, id) => P.extra.get(id) || P.q.get(id);
  const JOB_ID = { type: 'string', minLength: 1, maxLength: 64, description: 'The job render_still (wait: false) or render_queue gave.' };
  const status = {
    name: 'render_status', group: 'export', looksOnly: true, title: 'How far the renders are',
    description: 'The render jobs of this window, or the one job named: its state (waiting, running, paused, done, failed, stopped; gone = no such job), passes done and total (an animation: frames), seconds left when known, and the error word when it failed. Starts and changes nothing.',
    inputSchema: obj({ job: JOB_ID }),
    run: async (a) => {
      const P = await page();
      if (a.job) { const j = await find(P, a.job); return j ? stateOf(P, j) : { job: a.job, state: 'gone' }; }
      const all = [...(await P.q.list()), ...P.extra.values()].sort((x, y) => x.created - y.created);
      return { jobs: all.map((j) => stateOf(P, j)) };
    },
  };
  const result = {
    name: 'render_result', group: 'export', title: 'Fetch or stop a render',
    description: 'The finished picture of a render job, as render_still gives one: a PNG up to ' + INLINE_MAX + ' px comes back to you as a picture, with a path (Studio) the file is written there, anything else downloads. A job that is not done answers with its state instead. stop: true stops a waiting or running job (the other jobs go on). Jobs the queue keeps stay until the person removes them; a job that is gone answers state "gone".',
    inputSchema: obj({ job: JOB_ID, stop: { type: 'boolean', default: false, description: 'Stop this job instead of fetching it.' }, path: PATH, overwrite: { type: 'boolean', default: false, description: 'Replace the file at path when it exists.' }, download: { type: 'boolean', default: false, description: 'Download the file even when it could come back as a picture.' } }, ['job']),
    run: async (a) => {
      const P = await page();
      const j = await find(P, a.job);
      if (!j) return { job: a.job, state: 'gone' };
      if (a.stop) {
        if (j.memory) j.stop(); else await P.q.stopJob(j.id);
        P.tell();
        const after = await find(P, a.job);
        return after ? stateOf(P, after) : { job: a.job, state: 'gone' };
      }
      if (j.status !== 'done') return stateOf(P, j);
      const o = await prepare();
      let bytes, info, fmt;
      if (j.memory) ({ bytes, info, fmt } = j.result);
      else {
        const out = await P.q.output(j.id);
        if (!out) return { job: a.job, state: 'gone' };
        bytes = new Uint8Array(await out.blob.arrayBuffer());
        fmt = j.kind === 'still' && /\.png$/i.test(out.name) ? 'png' : null;
        info = { format: fmt || out.name.split('.').pop(), width: j.w, height: j.h, mode: 'hq', quality: j.settings?.quality, samples: j.passes, bytes: bytes.length };
        if (!fmt) {   // an animation (or an outside engine's own format): a file only
          if (a.path) return { job: j.id, ...info, path: await write(a.path, bytes, a.overwrite) };
          o.download(out.blob, out.name);
          return { job: j.id, ...info, downloaded: out.name };
        }
      }
      if (a.path && !new RegExp('\\.' + RENDER_FORMATS[fmt].ext + '$', 'i').test(a.path)) throw new Error('A ' + fmt + ' file ends in .' + RENDER_FORMATS[fmt].ext + '.');
      return deliver(a, o, fmt, bytes, { job: j.id, ...info });
    },
  };

  const JOB = obj({ name: { type: 'string', maxLength: 120 }, scene: SCENE, quality: { type: 'string', enum: Object.keys(QUALITY) }, width: SIDE, height: SIDE });
  const queue = {
    name: 'render_queue', group: 'export', title: 'Render queue',
    description: 'The Render dialog\'s queue (high-quality pictures that render one after another, kept in this browser until removed): add pictures (each one packed now, as the dialog\'s "Add to the queue" does: the view as it is, or in ModelCraft a saved scene; the person\'s Render settings with the quality and size given), then run every job that waits, in order, and wait for them. Finished pictures go into a folder (Studio) as "<name>.png", else download when download is true, else stay in Render › Queue for the person. Without add it lists the queue (and runs it when run is true). Needs WebGPU (the path tracer on the graphics card).',
    inputSchema: obj({
      add: { type: 'array', items: JOB, minItems: 1, maxItems: 50, description: 'Pictures to add to the queue, one object per picture.' }, run: { type: 'boolean', default: true, description: 'Run every waiting job, in order, and wait for them. false only adds or lists.' },
      folder: { ...PATH, description: 'Studio: a folder inside the allowed ones for the finished pictures of this call.' },
      download: { type: 'boolean', default: false, description: 'Download the finished pictures when no folder is given.' }, overwrite: { type: 'boolean', default: false, description: 'Replace files that exist in the folder. Otherwise an existing file is an error.' },
    }),
    run: (a) => once(async () => {
      const o = await prepare();
      const [P, PT, SE] = await Promise.all([page(), import('./render/render-pt.js'), import('./render/session.js')]);
      const q = P.q;
      const added = [];
      const run = a.run !== false;
      if (run && (!globalThis.navigator?.gpu || !(await (await import('./render/pt-gpu.js')).gpuAdapter()))) throw new Error('The render queue needs WebGPU (the path tracer on the graphics card) and this window has none; render_still with engine "webgl" works without it.');
      for (const [k, j] of (a.add || []).entries()) {
        const si = sceneIndex(o, j.scene);
        if (si >= 0) await o.goScene(si);
        const s = renderSettings(o.settings?.() || null, { mode: 'hq', quality: j.quality });
        const { w, h } = renderSize(s, o.viewSize(), j);
        const scene = o.scene(s);
        try {
          if (!scene.items.some((it) => !it.lines)) throw new Error('Job ' + (k + 1) + ': there is nothing to render in the view.');
          scene.imagePixels = await PT.imagePixels(scene); scene.hdri = SE.hdriFor(s); scene.volumeData = SE.volumeFor(s);
          const name = j.name || ((o.fileBase ? o.fileBase() : '') + (si >= 0 ? ' — ' + o.scenes()[si] : '') + ' — ' + (k + 1));
          added.push((await q.addStill({ name, scene, settings: s, w, h })).id);
        } finally { scene.dispose?.(); }
      }
      if (run && (await q.list()).some((j) => ['waiting', 'paused', 'running'].includes(j.status))) {
        await P.start(o, () => o.settings?.() || {});
      }
      P.tell();
      const rows = [];
      for (const j of await q.list()) {
        const row = { id: j.id, name: j.name, status: j.status, kind: j.kind, width: j.w, height: j.h, quality: j.settings?.quality, ...(j.error ? { error: j.error } : {}), ...(added.includes(j.id) ? { added: true } : {}) };
        if (added.includes(j.id) && j.status === 'done' && (a.folder || a.download)) {
          const out = await q.output(j.id);
          const file = String(j.name || 'render').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim().slice(0, 100) + '.png';
          if (out && a.folder) row.path = await write(a.folder.replace(/[\\/]+$/, '') + '/' + file, new Uint8Array(await out.blob.arrayBuffer()), a.overwrite);
          else if (out) { o.download(out.blob, file); row.downloaded = file; }
        }
        rows.push(row);
      }
      return { jobs: rows, added: added.length, ran: run };
    }),
  };
  // 0.14 MW.390: a picture from a named side in a named light. The view camera is moved to the ready camera for the picture and put back
  // (a `finally`), nothing is added to the model or its scene list, no undo step.
  const viewRender = {
    name: 'view_render', group: 'read', title: 'Picture from a side in a light',
    description: 'A rendered PNG of the model seen from a named side and in a named light, like view_screenshot but a finished picture: side front / back / left / right (outside, at eye height, walls upright, stepped back until the whole model fits; "front" is the model\'s −Y side (south when north is +Y)), aerial (from a corner, 30° down) or inside (the middle of the model at eye height, 75° across); light day, overcast, sunset, dusk or night (sky, sun and brightness together; night shows the lamps that are on, it switches none on). Give a side, a light, or both (the view as it is and the person\'s Render settings fill the rest). Quick renderer, up to ' + INLINE_MAX + ' px on the long side. The view and the model are left as they were.',
    inputSchema: obj({
      side: { type: 'string', enum: SIDE_KEYS, description: 'Where the camera stands. Default: the view as it is.' }, light: { type: 'string', enum: LIGHT_KEYS, description: 'The light. Default: the Render settings as they are.' },
      width: { ...SIDE, maximum: INLINE_MAX, description: 'Picture width in pixels (up to ' + INLINE_MAX + '). Default: from the view.' }, height: { ...SIDE, maximum: INLINE_MAX, description: 'Picture height in pixels (up to ' + INLINE_MAX + '). Default: from the view.' },
    }),
    run: (a, ctx) => waited(async () => {
      const q = checkViewArgs(a);
      const o = await prepare();
      if (q.side && !(o.camera && o.setCamera)) throw new Error('This window cannot move its camera for a picture from a side.');
      const long = Math.max(q.width || 0, q.height || 0);
      if (long > INLINE_MAX) throw new Error('Width and height are at most ' + INLINE_MAX + ' pixels here.');
      let s = renderSettings(o.settings?.() || null, { mode: 'fast', quality: 'good' });
      let site = {};
      try { site = o.modelSun?.() || {}; } catch { site = {}; }
      if (q.light) s = lightSettings(q.light, s, site);
      const { w, h } = renderSize(s, o.viewSize(), q);
      const keep = q.side ? o.camera() : null;
      moving = !!keep;
      let r = null, info = {};
      try {
        if (q.side) {
          const probe = o.scene(s);
          let rc = null;
          try { rc = readyForScene(q.side, probe, keep, { aspect: w / h, front: (() => { try { return o.front?.() || null; } catch { return null; } })() }); } finally { probe.dispose?.(); }
          if (!rc) throw new Error('There is nothing in the view to put a camera round.');
          o.setCamera({ eye: rc.eye, target: rc.target, fov: rc.fov, persp: true });
          s = { ...s, twoPoint: rc.twoPoint };
        }
        const scene = o.scene(s);
        try {
          if (!scene.items.some((it) => !it.lines)) throw new Error('There is nothing to render in the view.');
          const RC = await import('./render/render-core.js');
          r = await RC.renderStill(scene, s, { w, h, onProgress: passNotes(ctx, QUALITY[s.quality] || QUALITY.good), ...(ctx?.signal ? { signal: ctx.signal } : {}) });
        } finally { scene.dispose?.(); }
      } finally { moving = false; if (keep) o.setCamera({ eye: keep.eye, target: keep.target, fov: keep.fov, persp: keep.persp, ...(keep.up ? { up: keep.up } : {}) }); }
      stopIfCancelled(ctx);
      if (!r || !r.blob) throw new Error('The render stopped before its first pass.');
      const bytes = new Uint8Array(await r.blob.arrayBuffer());
      info = { side: q.side || 'view as it is', light: q.light || 'settings as they are', width: r.w, height: r.h, sky: s.sky, exposure: s.exposure, lampsOn: scene0Lamps(o), bytes: bytes.length };
      if (!toolResult) return info;
      return toolResult([{ type: 'image', data: b64(bytes), mimeType: 'image/png' }], info);
    }),
  };
  return [still, queue, viewRender, status, result];
}
/** A cancelled call ends with the signal's own reason (the tool core's "canceled"). */
function stopIfCancelled(ctx) { if (ctx?.signal?.aborted) throw ctx.signal.reason || new Error('The call was canceled.'); }
/** How many lamps the model has switched on (night shows these; the tool switches none): from the adapter when it says. */
function scene0Lamps(o) { try { return o.lampCount ? o.lampCount() : undefined; } catch { return undefined; } }
