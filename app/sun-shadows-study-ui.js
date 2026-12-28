/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sun-shadows-study-ui.js (MW.320; MW.760 video, elevations and sections): the Shadow study dialog. "Through a day" (from, to, step) or
 * "Through the year" (one time, the 21st of each month), written as numbered PNG pictures of the view in a zip, each labeled with its date and
 * time, as one WebM video (two frames a second), as one looping GIF (two a second, at most 900 px wide), or as one new sheet with the frames as small views in a grid. The arithmetic is
 * sun-shadows-study.js; each frame's shadow is the view's own (a plan: A.sunShadowAt; an elevation or section: view.sunAt).
 *   openSunStudy(A, { key, views, keepNow })
 */
import { sunTime, sunView } from './sun-shadows-state.js';
import { dayFrames, yearFrames, frameName, sheetGrid, gifSize, GIF_DELAY_MS, sunFrameText, MAX_FRAMES } from './sun-shadows-study.js';
import { clockText } from './sun-shadows.js';
import { turnPt } from './plan-turn.js';
import { gifPalette, gifEncoder } from './gif-write.js';
import { zipStored } from './render/webm.js';
import { createVideoSink, videoSupport } from './render/video.js';
import { saveSheet, readSheets } from './views-model.js';
import { ModelWriter } from './model-write.js';
import { PAPERS, scaleFor } from './res-sheets.js';

export function openSunStudy(A, { key, views, keepNow }) {
  const t = (k, v) => A.t('sun.study.' + k, v);
  const el = (tag, attrs = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === 'className') n.className = v; else n.setAttribute(k, v === true ? '' : v); } n.append(...kids.filter((x) => x != null)); return n; };
  const field = (label, input) => el('label', { className: 'bc-new-field' }, el('span', {}, label), input);
  const select = (attr, rows) => el('select', { [attr]: '' }, ...rows.map(([value, label]) => el('option', { value }, label)));
  const hhmm = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const minutesOf = (v) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(v)); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };
  const now = sunTime(key);
  const kind = select('data-study-kind', [['day', t('day')], ['year', t('year')]]);
  const date = el('input', { type: 'date', value: now.date, 'data-study-date': '' });
  const from = el('input', { type: 'time', value: '08:00', 'data-study-from': '' });
  const to = el('input', { type: 'time', value: '18:00', 'data-study-to': '' });
  const step = el('input', { type: 'number', min: '15', max: '720', step: '15', value: '120', 'data-study-step': '' });
  const at = el('input', { type: 'time', value: hhmm(now.minutes), 'data-study-at': '' });
  const out = select('data-study-out', [['zip', t('zip')], ['video', t('video')], ['gif', t('gif')], ['sheet', t('sheet')]]);
  const dayBox = el('div', {}, field(t('from'), from), field(t('to'), to), field(t('step'), step));
  const yearBox = el('div', {}, field(t('at'), at), el('p', { className: 'bc-muted' }, t('year.note')));
  const note = el('p', { className: 'bc-muted', role: 'status', 'data-study-note': '' });
  const run = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-study-run': '' }, t('run'));
  const cancel = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-study-cancel': '' }, t('cancel'));
  const dlg = el('dialog', { className: 'bc-new bc-sun-study', 'aria-label': t('title'), 'data-study': '' },
    el('h2', { className: 'bc-h' }, t('title')), field(t('kind'), kind), field(t('date'), date), dayBox, yearBox, field(t('out'), out), note, el('p', { className: 'bc-lib-actions' }, run, cancel));
  const shown = () => { const year = kind.value === 'year'; dayBox.hidden = year; yearBox.hidden = !year; };
  kind.addEventListener('change', shown); shown();
  let stop = false, busy = false;
  cancel.addEventListener('click', () => { if (busy) stop = true; else dlg.close(); });
  dlg.addEventListener('cancel', (e) => { if (busy) { e.preventDefault(); stop = true; } });
  dlg.addEventListener('close', () => { stop = true; dlg.remove(); });
  run.addEventListener('click', async () => {
    const frames = kind.value === 'year' ? (Number.isFinite(minutesOf(at.value)) && date.value ? yearFrames(Number(date.value.slice(0, 4)), minutesOf(at.value)) : [])
      : dayFrames(date.value, minutesOf(from.value), minutesOf(to.value), Number(step.value));
    if (!frames.length) { note.textContent = t('bad'); return; }
    if (frames.length > MAX_FRAMES) { note.textContent = t('many', { n: MAX_FRAMES }); return; }
    busy = true; stop = false; run.disabled = true;
    try {
      const done = await make(frames, out.value);
      if (stop) note.textContent = t('stopped');
      else if (done === 'novideo') { out.value = 'zip'; note.textContent = t('novideo'); }
      else if (done) { A.host.status(done); busy = false; dlg.close(); }
    } catch (e) { console.error(e); note.textContent = t('failed', { why: e.key ? A.t(e.key) : String(e.message || e) }); }
    busy = false; run.disabled = false;
  });

  /** The extent every frame shares, in page mm: the plan and all the shadows, the shadows cut off at one and a half plan sizes out. */
  function extent(pv, shadows) {
    const bb = pv.bounds() || { x0: 0, y0: 0, x1: 10000, y1: 10000 }, T = pv.turn || 0;
    const reach = 1.5 * Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0), box = { ...bb };
    for (const sh of shadows) for (const loop of sh?.pieces || []) for (const p of loop) {
      const q = T ? turnPt(p, T) : p;
      box.x0 = Math.min(box.x0, Math.max(q[0], bb.x0 - reach)); box.x1 = Math.max(box.x1, Math.min(q[0], bb.x1 + reach));
      box.y0 = Math.min(box.y0, Math.max(q[1], bb.y0 - reach)); box.y1 = Math.max(box.y1, Math.min(q[1], bb.y1 + reach));
    }
    return box;
  }
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const shownView = /^(elevation|section):/.test(key);
  /** The elevation or section of the study, as the sheets have it now. */
  function viewEntry() {
    const input = A.ask('sheetInput'), at = key.indexOf(':'), kind = key.slice(0, at), ref = key.slice(at + 1);
    return ((kind === 'elevation' ? input?.elevations : input?.sections) || []).find((x) => x.ref === ref) || null;
  }
  /** The frame's date and time, written in the top left corner. */
  function label(canvas, frame, down) {
    const g = canvas.getContext('2d'), text = frame.date + '  ' + clockText(frame.minutes) + (down ? '  ' + t('down') : '');
    const px = Math.max(16, Math.round(canvas.width / 55));
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.font = '600 ' + px + 'px system-ui, sans-serif'; g.textBaseline = 'top'; g.textAlign = 'left';
    g.fillStyle = '#fff'; g.fillRect(px / 2, px / 2, g.measureText(text).width + px, px * 1.6); g.fillStyle = '#000'; g.fillText(text, px, px * 0.8); g.restore();
    return canvas;
  }
  /** An elevation or a section with a frame's shadow, on a canvas: the shadow, the cut and the lines. */
  function viewCanvas(view, sh, frame) {
    const b = view.bounds, x0 = b.x0 - 500, y1 = b.y1 + 500, W = b.x1 - b.x0 + 1000, H = b.y1 - b.y0 + 1000, s = 1600 / Math.max(W, H);
    const canvas = el('canvas', { width: 2 * Math.round(W * s / 2), height: 2 * Math.round(H * s / 2) }), g = canvas.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height);
    g.setTransform(s, 0, 0, -s, -x0 * s, y1 * s);
    const fill = (loops, color) => {
      g.beginPath();
      for (const l of loops) { const q = Array.isArray(l[0]) ? l : Array.from({ length: l.length >> 1 }, (_, i) => [l[2 * i], l[2 * i + 1]]); q.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); }
      g.fillStyle = color; g.fill('nonzero');
    };
    if (sh.loops.length) { const v = Math.round(255 * (1 - sh.tone / 100)); fill(sh.loops, 'rgb(' + v + ',' + v + ',' + v + ')'); }
    for (const c of view.cuts || []) fill(c.loops || [], '#8a8a8a');
    g.strokeStyle = '#111'; g.lineWidth = 1.4 / s; g.beginPath();
    for (const l of view.lines || []) { g.moveTo(l[0], l[1]); g.lineTo(l[2], l[3]); }
    const ground = view.groundY ?? b.y0;
    if (!view.ground && ground >= b.y0 && ground <= b.y1) { g.moveTo(b.x0 - 450, ground); g.lineTo(b.x1 + 450, ground); }
    g.stroke();
    g.setTransform(1, 0, 0, 1, 0, 0);
    return label(canvas, frame, sh.down);
  }
  /** → draw(i): the canvas of frame i, its shadows worked out first; null when stopped. */
  async function prepare(frames) {
    const pv = A.pv(), level = A.S.level, tone = sunView(key).tone, entry = shownView ? viewEntry() : null, shadows = [];
    if (shownView && !entry?.view?.bounds) throw new Error(t('noview'));
    for (let i = 0; i < frames.length; i++) {
      note.textContent = t('working', { i: i + 1, n: frames.length }); await tick();
      if (stop) return null;
      const sh = shownView ? entry.view.sunAt?.(frames[i]) : A.sunShadowAt(level, { when: frames[i], tone });
      if (!sh) throw new Error(A.t('sun.noplace'));
      shadows.push(sh);
    }
    if (shownView) return { shadows, box: null, level, entry, draw: (i) => viewCanvas(entry.view, shadows[i], frames[i]), done: () => {} };
    const box = extent(pv, shadows);
    const draw = (i) => {
      const scene = pv.scene, before = scene.sunShadow;
      scene.sunShadow = shadows[i];
      let canvas;
      try { ({ canvas } = pv.snapshot(1800, box)); } finally { scene.sunShadow = before; }
      return label(canvas, frames[i], shadows[i].down);
    };
    return { shadows, box, level, entry, draw, done: () => pv.render() };
  }
  const baseName = () => String(A.host.fileName?.() || 'model').replace(/\.ifc$/i, '');
  async function make(frames, how) {
    const p = await prepare(frames);
    if (!p) return null;
    if (how === 'sheet') return sheet(frames, p.box, p.level, p.entry);
    try { return how === 'video' ? await video(frames, p) : how === 'gif' ? await gif(frames, p) : await pictures(frames, p); } finally { p.done(); }
  }
  async function pictures(frames, p) {
    const files = [];
    for (let i = 0; i < frames.length; i++) {
      note.textContent = t('working', { i: i + 1, n: frames.length }); await tick();
      if (stop) return null;
      const blob = await new Promise((r) => p.draw(i).toBlob(r, 'image/png'));   // i18n-ignore: a media type
      if (!blob) throw new Error('toBlob');   // i18n-ignore
      files.push({ name: frameName(i, frames[i]), data: new Uint8Array(await blob.arrayBuffer()) });
    }
    A.host.download(baseName() + ' - ' + t('file') + '.zip', zipStored(files), 'application/zip');   // i18n-ignore: a file name
    return t('done.zip', { n: files.length });
  }
  /** Two frames a second, each frame of the study one frame of the file. */
  async function video(frames, p) {
    const fps = 2, first = p.draw(0);
    if (!(await videoSupport(first.width, first.height, fps)).webm) return 'novideo';
    const sink = await createVideoSink({ kind: 'webm', w: first.width, h: first.height, fps, app: 'BimCraft' });
    let ok = false;
    try {
      for (let i = 0; i < frames.length; i++) {
        note.textContent = t('working', { i: i + 1, n: frames.length }); await tick();
        if (stop) return null;
        await sink.add(i ? p.draw(i) : first, i);
      }
      const { blob, ext, mime } = await sink.finish();
      ok = true;
      A.host.download(baseName() + ' - ' + t('file') + '.' + ext, new Uint8Array(await blob.arrayBuffer()), mime);
      return t('done.video', { n: frames.length });
    } finally { if (!ok) sink.abort?.(); }
  }
  /** One looping GIF, two frames a second: one palette from the first, middle and last frames, then each frame in turn (never all in memory). */
  async function gif(frames, p) {
    const first = p.draw(0), size = gifSize(first.width, first.height), small = el('canvas', { width: size.w, height: size.h }), g = small.getContext('2d', { willReadFrequently: true });
    const rgba = (c) => { g.fillStyle = '#fff'; g.fillRect(0, 0, size.w, size.h); g.drawImage(c, 0, 0, size.w, size.h); return g.getImageData(0, 0, size.w, size.h).data; };
    const mid = Math.floor((frames.length - 1) / 2), last = frames.length - 1;
    const palette = gifPalette([...new Set([0, mid, last])].map((i) => rgba(i ? p.draw(i) : first)));
    const enc = gifEncoder({ w: size.w, h: size.h, palette, delayMs: GIF_DELAY_MS, loop: 0 });
    for (let i = 0; i < frames.length; i++) {
      note.textContent = t('working', { i: i + 1, n: frames.length }); await tick();
      if (stop) return null;
      enc.add(rgba(i ? p.draw(i) : first));
    }
    A.host.download(baseName() + ' - ' + t('file') + '.gif', enc.finish(), 'image/gif');   // i18n-ignore: a file name
    return t('done.gif', { n: frames.length });
  }
  function sheet(frames, box, level, entry) {
    const ed = A.ed(), lv = (A.S.data?.levels || []).find((l) => l.id === level), have = readSheets(new ModelWriter(ed.W, ed.api, ed.mid));
    const paper = 'a3', [PW, PH] = PAPERS[paper], left = 12, bottom = 32, width = PW - 24, height = PH - 12 - bottom;
    const { cols, rows } = sheetGrid(frames.length, width, height), cw = width / cols, ch = height / rows;
    const vb = entry?.view?.bounds, ratio = scaleFor(vb ? vb.x1 - vb.x0 + 1000 : box.x1 - box.x0, vb ? vb.y1 - vb.y0 + 1000 : box.y1 - box.y0, [cw - 8, ch - 18], A.units()).ratio;
    let n = 1; while (have.some((s) => s.id === 'sheet-' + n)) n++;
    let no = 1; while (have.some((s) => s.number === 'SS-' + no)) no++;   // i18n-ignore: a sheet number
    const spec = { id: 'sheet-' + n, number: 'SS-' + no, title: t('sheet.title', { level: entry ? entry.title : lv?.name || '' }), paper,   // i18n-ignore
      views: frames.map((f, i) => ({ kind: entry ? key.slice(0, key.indexOf(':')) : 'plan', ref: entry ? entry.ref : lv.guid, ratio, x: left + (i % cols + 0.5) * cw, y: bottom + height - (Math.floor(i / cols) + 0.5) * ch + 6, sun: sunFrameText(f, box) })) };
    keepNow();
    A.commit(saveSheet(spec), { label: spec.number + ' ' + spec.title, verb: A.t('model.verb.made') });
    setTimeout(async () => {   // the file is rebuilt after the change: open the new sheet once it is
      for (let i = 0; i < 100; i++) { await new Promise((r) => setTimeout(r, 150)); if (A.ed() && !A.S.busy && !A.S.reloading) break; }
      try { views()?.openSheet(spec.id); } catch (e) { console.error(e); }
    }, 0);
    return t('done.sheet', { number: spec.number, n: frames.length });
  }
  A.root.append(dlg);
  dlg.showModal();
}
