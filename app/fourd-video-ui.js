/* SPDX-License-Identifier: Apache-2.0 */
/**
 * fourd-video-ui.js: Save video of the schedule playing on the model, or a level-by-level build-up when there is no schedule (0.14 MW.532).
 * Frames are stepped, not played in real time: each frame sets the date (or the shown elements) and the turn, draws the view once into
 * a canvas, writes the caption into that canvas and hands the frame to the browser's recorder (a stream at 0 frames per second and
 * requestFrame(); where that is missing, one frame's time is waited per step). A slow draw makes the video longer, never shorter.
 * The plan (dates, build-up order, turn) is fourd-video-plan.js; hide and show go through the same fdApply the date slider uses.
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { span, dayText } from './ifc-4d.js';
import { SIZES, TURNS, FPS, clampSeconds, frameCount, dayAtFrame, buildUpSteps, buildUpAt, turnAngle, captionTasks } from './fourd-video-plan.js';

const TYPES = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];   // i18n-ignore: media types
export const videoType = () => (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream ? '' : TYPES.find((m) => MediaRecorder.isTypeSupported?.(m)) || '');

export function mountFourdVideo(ctx) {
  const { ST, status, download, index, fdView, fdApply, syncVis, treeView } = ctx;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const hasSchedule = () => !!(ST.fdOn && ST.fdTasks && ST.fdTasks.length && span(fdView()));
  /** The button: off with the reason as its title where the browser cannot record. */
  function button() {
    const type = videoType(), plan = hasSchedule();
    const b = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-4d-video': '', disabled: !type || ST.fdVideo ? true : null, title: type ? '' : t('fd.video.cannot'), onClick: () => openDialog() },
      el('i', { className: 'bi bi-camera-video', 'aria-hidden': 'true' }), ' ', t(plan ? 'fd.video.button' : 'fd.video.button.build'));
    return b;
  }
  function buildElements() {
    const ix = index(), elev = new Map((ST.model?.storeys || []).map((s) => [s.name, s.elevation]));
    return ix.ids.map((id) => ({ key: ix.keyBase + id, level: elev.has(ix.value('storey', id)) ? elev.get(ix.value('storey', id)) : null, cls: ix.value('cls', id) }));
  }
  function openDialog() {
    if (ST.fdVideo) return;
    const plan = hasSchedule(), type = videoType();
    if (!type || !ST.viewer) return;
    const num = el('input', { type: 'number', min: '5', max: '120', step: '1', value: '20', 'data-video-seconds': '' });
    const size = el('select', { 'data-video-size': '' }, SIZES.map((s) => el('option', { value: s }, t('fd.video.size.' + s))));
    const turn = el('select', { 'data-video-turn': '' }, TURNS.map((s) => el('option', { value: s }, t('fd.video.turn.' + s))));
    const cap = el('input', { type: 'checkbox', checked: true, 'data-video-caption': '' });
    const msg = el('p', { className: 'bc-muted', 'data-video-progress': '', role: 'status' }, t(plan ? 'fd.video.about' : 'fd.video.about.build'));
    const go = el('button', { type: 'button', className: 'btn-cc btn-sm-cc', 'data-video-start': '' }, t('fd.video.start'));
    const close = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-video-close': '' }, t('fd.video.close'));
    const row = (label, ctl) => el('label', { className: 'bc-4d-grouplabel', style: 'display:flex;gap:.5rem;align-items:center;margin:.35rem 0' }, el('span', { style: 'min-width:9rem' }, label), ctl);
    const dlg = el('dialog', { className: 'bc-dialog', 'data-video-dialog': '', 'aria-label': t(plan ? 'fd.video.title' : 'fd.video.title.build') },
      el('h3', {}, t(plan ? 'fd.video.title' : 'fd.video.title.build')),
      row(t('fd.video.size'), size), row(t('fd.video.seconds'), num), row(t('fd.video.turn'), turn),
      row(t('fd.video.caption'), cap), msg,
      el('div', { className: 'bc-find-row' }, go, close));
    document.body.append(dlg);
    const run = { stop: false };
    close.addEventListener('click', () => { if (ST.fdVideo) run.stop = true; else dlg.close(); });
    dlg.addEventListener('cancel', (e) => { if (ST.fdVideo) { e.preventDefault(); run.stop = true; } });
    dlg.addEventListener('close', () => dlg.remove());
    go.addEventListener('click', async () => {
      if (ST.fdVideo) { run.stop = true; return; }
      go.hidden = true; close.textContent = t('fd.video.stop'); close.setAttribute('data-video-stop', '');
      [num, size, turn, cap].forEach((c) => { c.disabled = true; });
      try {
        await record({ plan, seconds: clampSeconds(num.value), size: size.value, turn: turn.value, caption: cap.checked, type, run, progress: (i, n) => { msg.textContent = t('fd.video.frame', { i, n }); } });
      } catch (e) { console.warn('Save video', e); status(t('fd.video.failed'), true); }
      dlg.close();
    });
    dlg.showModal();
  }
  async function record({ plan, seconds, size, turn, caption, type, run, progress }) {
    const V = ST.viewer, R = V.renderer, cam = V.camera, ctl = V.controls;
    const n = frameCount(seconds, FPS), ext = type.startsWith('video/mp4') ? '.mp4' : '.webm';   // i18n-ignore: file extensions
    // what is put back afterwards: the camera, the hidden and see-through elements, the colours, the date and the sizes
    const keep = { vis: V.vis.toJSON(), colors: V.colorMap, day: ST.fdDay, pos: cam.position.clone(), tgt: ctl.target.clone(), pr: R.getPixelRatio(), w: V.canvas.width, h: V.canvas.height, aspect: cam.aspect, play: ST.fdPlay };
    if (ST.fdPlay) { clearInterval(ST.fdPlay); ST.fdPlay = 0; }
    let sp = null, steps = null;
    if (plan) sp = span(fdView()); else steps = buildUpSteps(buildElements());
    if (!plan && !steps.length) { status(t('fd.video.empty'), true); return; }
    const first = plan ? sp.first - 1 : 0, last = plan ? sp.last + 1 : 0;
    // output size: the view's own, or a fixed one (the view is drawn at that size and put back)
    let W = V.canvas.width, H = V.canvas.height;
    if (size !== 'view') { [W, H] = size.split('x').map(Number); R.setPixelRatio(1); R.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); }
    W = Math.max(2, W & ~1); H = Math.max(2, H & ~1);
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    const g = out.getContext('2d');
    const stream = out.captureStream(0), track = stream.getVideoTracks()[0], manual = typeof track?.requestFrame === 'function';
    const rec = new MediaRecorder(manual ? stream : out.captureStream(FPS), { mimeType: type, videoBitsPerSecond: 8e6 });
    const chunks = []; rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const stopped = new Promise((r) => { rec.onstop = r; });
    const bb = V.keyBounds([...(V.allKeys())]);
    const c = bb ? [(bb.min[0] + bb.max[0]) / 2, (bb.min[2] + bb.max[2]) / 2] : [ctl.target.x, ctl.target.z];
    const turned = (p, a) => { const dx = p.x - c[0], dz = p.z - c[1], s = Math.sin(a), k = Math.cos(a); return [c[0] + dx * k + dz * s, p.y, c[1] - dx * s + dz * k]; };
    const bg = V.scene.background?.isColor ? '#' + V.scene.background.getHexString() : '#eef0f2';
    ST.fdVideo = run;
    rec.start(500);
    const t0 = performance.now();
    let done = 0, lastDay = first;
    try {
      for (let f = 0; f < n && !run.stop; f++) {
        const a = turnAngle(turn, f, n);
        if (a) { cam.position.set(...turned(keep.pos, a)); ctl.target.set(...turned(keep.tgt, a)); ctl.update(); }
        if (plan) { lastDay = dayAtFrame(first, last, f, n); ST.fdDay = lastDay; fdApply(); }
        else { V.vis.isolate(buildUpAt(steps, f, n), { ghost: false }); V.applyVisibility(false); }
        cam.updateMatrixWorld();
        if (ST.fdVideoLog) ST.fdVideoLog.push({ f, a, day: plan ? lastDay : null, shown: plan ? null : buildUpAt(steps, f, n).length, solid: V.vis.isolated ? V.vis.isolated.size : null });   // for tests
        R.render(V.scene, cam);
        g.fillStyle = bg; g.fillRect(0, 0, W, H); g.drawImage(V.canvas, 0, 0, W, H);
        if (caption) drawCaption(g, W, H, plan ? { day: Math.max(sp.first, Math.min(lastDay, sp.last)), tasks: captionTasks(fdView(), lastDay, 3) } : { pct: Math.round(100 * f / Math.max(1, n - 1)) });
        if (manual) track.requestFrame();
        done = f + 1;
        progress(f + 1, n);
        await wait(Math.max(0, t0 + (f + 1) * (1000 / FPS) - performance.now()));   // one frame's time at least: the page stays responsive and the length is kept
      }
    } finally {
      if (rec.state !== 'inactive') rec.stop();
      await stopped;
      // put everything back as it was
      if (size !== 'view') { R.setPixelRatio(keep.pr); V.resize(); }
      cam.position.copy(keep.pos); ctl.target.copy(keep.tgt); ctl.update();
      ST.fdDay = keep.day;
      if (plan && ST.fdOn) fdApply();
      V.vis.load(keep.vis);
      V.setColors(keep.colors || null);
      V.applyVisibility();
      treeView?.sync?.(); syncVis?.();
      ST.fdVideo = null;
      ctx.rerender?.();
    }
    if (!done) { status(t('fd.video.failed'), true); return; }
    const model = String(ST.ifcName || 'model').replace(/\.[^.]+$/, '');
    const name = model + (plan ? ' ' + dayText(first + 1) + ' to ' + dayText(last - 1) : ' build-up') + ext;   // i18n-ignore: a file name
    download(name, new Blob(chunks, { type: type.split(';')[0] }), type.split(';')[0]);
    status(t(run.stop ? 'fd.video.stopped' : 'fd.video.done', { file: name, s: Math.round((performance.now() - t0) / 1000) }));
    ST.fdVideoLast = { name, bytes: chunks.reduce((s, b) => s + b.size, 0), frames: done, of: n, type };
  }
  function drawCaption(g, W, H, c) {
    const px = Math.max(14, Math.round(H / 28));
    g.save(); g.textBaseline = 'top'; g.font = `600 ${px}px system-ui, sans-serif`;   // i18n-ignore: a font
    const lines = c.day != null ? [dayText(c.day), ...c.tasks] : [t('fd.video.caption.build', { pct: c.pct })];
    const w = Math.max(...lines.map((s) => g.measureText(s).width)) + px, h = lines.length * px * 1.3 + px * 0.5;
    g.fillStyle = 'rgba(20,24,30,.72)'; g.fillRect(px * 0.5, px * 0.5, w, h);
    g.fillStyle = '#fff'; lines.forEach((s, i) => { g.font = `${i ? 400 : 700} ${px}px system-ui, sans-serif`; g.fillText(s, px, px * 0.8 + i * px * 1.3); });   // i18n-ignore: a font
    g.restore();
  }
  return { button, openDialog };
}
