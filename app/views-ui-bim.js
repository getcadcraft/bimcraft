/* SPDX-License-Identifier: Apache-2.0 */
/**
 * views-ui-bim.js — BimCraft's Views panel (0.5 RC.7, session `render`): save the 3D view's camera by name, go back to it,
 * play the views in order, and record a walkthrough while walking and play it back. Kept in the IFC (views-bim.js); each
 * save, rename, reorder or delete is one undo step. Imported on first use by bimcraft.js ("Views").
 *
 *   mountViews({ root, parent, crop: { get(), set(crop) } | null, section: { get(), set(cut | null) }, viewer(), editor(), frameC(), stopWalk(), status(text, isError, fade), afterEdit(), renderWalk(walk), renderShow({state, save}) })
 *     → { open(), close(), isOpen(), refresh() }
 */
import { t } from "./i18n.js";
import { keepTied, readViews, writeViewsOp, writeViewsIn, cleanName, viewAt, ease, MAX_WALK } from './views-bim.js';
import { carry3dMarks } from './elev-marks.js';   // MW.1398
import { overlayView3d, readKindTemplates } from './kind-template-store.js';   // MW.289: a saved view that follows a view template
import { ModelWriter } from './model-write.js';
import { toIfcPoint, toIfcDir, fromIfcPoint, fromIfcDir } from './bcf.js';
import { viewDisplay } from './view-exposure.js';   // MW.1789
import * as RS from './view-render-store.js';   // MW.1621: the render settings of the view that is open
import { VW } from './view-render-words.js';
import { presentationSection } from './presentation-ui.js';   // MW.1333: the presentation video's shot list
import { parseScript, scriptOf, cueAt, endOf, readSeconds, toSrt, toVtt, voiceFor, cleanNarration } from './narration.js';   // 0.8 EG.50

const CSS = `
.bc-views { position: absolute; left: .75rem; bottom: .75rem; z-index: 30; width: min(19rem, calc(100% - 1.5rem)); max-height: 70%;
  display: flex; flex-direction: column; color: var(--ink); background: var(--sheet-2); border: var(--pen-2, 1.5px) solid var(--ink); border-radius: var(--radius, 2px); }
.bc-views-head { display: flex; align-items: center; gap: .5rem; padding: .45rem .6rem; border-bottom: var(--pen-1, 1px) solid var(--line); }
.bc-views-head h2 { margin: 0; flex: 1; font-size: var(--fs-base, 1rem); }
.bc-views-body { overflow: auto; padding: .5rem .6rem; display: grid; gap: .5rem; font-size: var(--fs-sm, .875rem); }
.bc-views-save { display: flex; gap: .4rem; }
.bc-views-save input { flex: 1; min-width: 0; }
.bc-views-keep { display: flex; gap: .35rem; align-items: center; }
.bc-views ul { list-style: none; margin: 0; padding: 0; display: grid; gap: .25rem; }
.bc-views li { display: flex; gap: .25rem; align-items: center; }
.bc-views li > .bc-views-go { flex: 1; min-width: 0; text-align: left; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bc-views h3 { margin: .25rem 0 0; font-size: var(--fs-sm, .875rem); }
.bc-views-note { margin: 0; color: var(--ink-2); }
.bc-views .bc-ic { padding: .1rem .35rem; }
.bc-subtitle { position: absolute; left: 50%; bottom: 3.2rem; transform: translateX(-50%); z-index: 35; max-width: min(46rem, 90%); padding: .3rem .7rem; text-align: center;
  color: #fff; background: rgba(0,0,0,.72); border-radius: var(--radius, 2px); font-size: 1.05rem; line-height: 1.35; pointer-events: none; }
.bc-narr textarea { width: 100%; min-height: 9rem; font-family: inherit; }
.bc-narr-row { display: flex; flex-wrap: wrap; gap: .4rem; align-items: center; margin: .4rem 0; }
.bc-pres, .bc-views .bc-pres ol, .bc-pres-shot { display: grid; gap: .3rem; }
.bc-views .bc-pres ol { list-style: none; margin: 0; padding: 0; }
.bc-views .bc-pres li.bc-pres-shot { display: grid; border: var(--pen-1, 1px) solid var(--line); border-radius: var(--radius, 2px); padding: .3rem; }
.bc-pres-line { display: flex; gap: .25rem; align-items: center; }
.bc-pres-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bc-pres-line input.bc-pres-secs { width: 4.2rem; }
.bc-pres-grip { cursor: grab; touch-action: none; }
.bc-pres-source { width: 100%; }
.bc-pres-add { display: flex; flex-wrap: wrap; gap: .3rem; }
.bc-pres-missing { margin: 0; color: var(--danger, #b3261e); }
`;

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') e.className = v;
    else if (k === 'dataset') Object.assign(e.dataset, v);
    else if (k in e && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) e.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return e;
}
const icon = (cls) => el('i', { className: 'bi ' + cls, 'aria-hidden': 'true' });
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;   // i18n-ignore: a media query

export function mountViews(o) {
  if (!document.getElementById('bc-views-css')) { const s = el('style', { id: 'bc-views-css' }); s.textContent = CSS; document.head.append(s); }
  let panel = null, playing = null, recording = null;
  const state = () => { const ed = o.editor(); return ed ? readViews(ed.api, ed.mid) : { views: [], walks: [] }; };
  /** MW.289: the view as shown: with the template it follows laid over it. */
  const shown = (vw) => { const ed = o.editor(); if (!ed || !vw.template) return vw; try { return overlayView3d(vw, readKindTemplates(new ModelWriter(ed.W, ed.api, ed.mid))); } catch (e) { console.error(e); return vw; } };
  let drawn = '';   // MW.1333: the data the panel shows, so an undo or redo redraws it
  const onChanges = () => { if (panel && JSON.stringify(state()) !== drawn) renderPanel(); };
  // MW.1398: the saved view in front (marks are shown for it); renaming or deleting it takes its marks along, in the same step
  let front = null;
  const inFront = (name) => { front = name; window.dispatchEvent(new CustomEvent('bimcraft-view3d')); };
  // MW.1621: the open view's render settings (view-render-store.js). The store follows the file: an undo or a delete shows.
  const openRender = (name, kept, cam = null) => { const ed = o.editor(); RS.openView({ name, kept: kept || null, cam, valid: () => o.editor() === ed }); };
  // MW.1789: a view that keeps render settings gives the 3D view and Walk its exposure and white balance while it is the open view
  const applyLook = () => { const v = o.viewer(); if (!v?.setViewLook) return; const st = RS.openState(), ed = o.editor(); v.setViewLook(st?.kept ? viewDisplay(RS.readSettings()) : null, () => o.editor() === ed); };
  const syncRender = () => { const st = RS.openState(); if (!st) return; const vw = state().views.find((x) => x.name === st.name); if (vw) RS.setKept(vw.render || null); else RS.closeView(); };
  window.addEventListener('bimcraft-changes', syncRender);
  RS.onChange((kind) => { if (kind !== 'used') applyLook(); const box = panel?.querySelector('[data-view-keep-render]'); if (box && kind === 'used') box.checked = RS.keepWanted(); });
  /** "Save to this view" (on) and "Clear from this view": one undo step. → true when the view was written */
  function writeRender(on) {
    const st = RS.openState(), s = state(), at = st ? s.views.findIndex((x) => x.name === st.name) : -1;
    if (at < 0) return false;
    const list = s.views.slice(), vw = { ...list[at] }, kept = on ? RS.workingSubset() : null;
    if (kept) vw.render = kept; else delete vw.render;
    list[at] = vw;
    if (!save({ views: list, walks: s.walks }, st.name)) return false;
    RS.settle(kept);
    o.status(VW(on ? 'views.render.saved' : 'views.render.cleared', { name: st.name }), false, true);
    if (panel) renderPanel();
    return true;
  }
  function save(next, label, carry = null) {
    const ed = o.editor();
    if (!ed) return false;
    const run = carry ? (e) => { const w = new ModelWriter(e.W, e.api, e.mid); return w.run(() => { const r = writeViewsIn(w, next); carry3dMarks(w, carry.from, carry.to); return r; }); } : writeViewsOp(next);
    ed.modelChange(run, { label, verb: t('views.verb'), keepLock: true });
    o.afterEdit();
    return true;
  }

  // ---- the camera ----
  function capture() {
    const v = o.viewer(), C = o.frameC(), cam = v.camera;
    let pos, dir;
    if (v.walk) { pos = v.walk.pos.toArray(); dir = v.walkForward(true).toArray(); }
    else { pos = cam.position.toArray(); const d = v.controls.target.clone().sub(cam.position); dir = d.lengthSq() > 1e-12 ? d.normalize().toArray() : [0, 0, -1]; }
    return { pos: toIfcPoint(C, pos), dir: toIfcDir(C, dir), fov: cam.fov };
  }
  function place(pos, dir, along, fov) {
    const v = o.viewer(), cam = v.camera;
    cam.position.set(pos[0], pos[1], pos[2]);
    if (fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
    v.controls.target.set(pos[0] + dir[0] * along, pos[1] + dir[1] * along, pos[2] + dir[2] * along);
    v.controls.update();
    v.render();
  }
  // ---- narration (0.8 EG.50): subtitles over the 3D view and the computer's own voice, from the walk's cues ----
  const synth = () => (typeof window !== 'undefined' && window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function' ? window.speechSynthesis : null);
  let subEl = null, lastCue = null, spoken = [];   // spoken: the cues said so far (tests read window.bimcraftNarration)
  function showSubtitle(text) {
    if (!text) { subEl?.remove(); subEl = null; return; }
    if (!subEl) { subEl = el('div', { className: 'bc-subtitle', role: 'status', 'aria-live': 'polite', dataset: { subtitle: '' } }); (o.parent || o.root).append(subEl); }
    subEl.textContent = text;
  }
  function say(cue, lang, slot) {
    spoken.push({ t: cue.t, text: cue.text, lang });
    const sy = synth();
    if (!sy || o.muted?.()) return;
    try {
      sy.cancel();
      const u = new window.SpeechSynthesisUtterance(cue.text);
      if (lang) u.lang = lang;
      const v = voiceFor(sy.getVoices(), lang || document.documentElement.lang || '');
      if (v) u.voice = v;
      u.rate = Math.max(0.85, Math.min(1.6, readSeconds(cue.text) / Math.max(1, slot)));   // a short slot: a little faster, never garbled
      sy.speak(u);
    } catch (e) { /* no voice on this computer: the subtitles still show */ }
  }
  const narrator = {
    tick(walk, sec, duration) {
      const n = walk.narration;
      if (!n) return;
      const cue = cueAt(n.cues, sec, duration);
      if (cue === lastCue) return;
      lastCue = cue;
      showSubtitle(cue ? cue.text : '');
      if (cue) { const i = n.cues.indexOf(cue); say(cue, n.lang, endOf(n.cues, i, duration) - cue.t); }
    },
    stop() { lastCue = null; showSubtitle(''); try { synth()?.cancel(); } catch (e) { /* none */ } },
  };
  window.bimcraftNarration = { get spoken() { return spoken.slice(); }, reset() { spoken = []; } };   // for tests
  function stopPlaying() { narrator.stop(); if (playing) { playing.stop = true; playing = null; renderPanel(); } }
  /** Go to a saved view, moving there smoothly (ms 0 = at once). → a promise when there. */
  function goTo(view, ms = 900) {
    const v = o.viewer(), C = o.frameC();
    if (v.walk) o.stopWalk();
    const pos = fromIfcPoint(C, view.pos), dir = fromIfcDir(C, view.dir);
    const c = v.box.isEmpty() ? pos : v.box.getCenter(v.camera.position.clone()).toArray();
    const along = Math.max(1, (c[0] - pos[0]) * dir[0] + (c[1] - pos[1]) * dir[1] + (c[2] - pos[2]) * dir[2]);
    const p0 = v.camera.position.toArray(), t0 = v.controls.target.toArray(), f0 = v.camera.fov;
    const t1 = pos.map((x, k) => x + dir[k] * along);
    if (!ms || reduced()) { place(pos, dir, along, view.fov); return Promise.resolve(true); }
    const run = playing || { stop: false };
    return new Promise((res) => {
      const start = performance.now();
      const step = (now) => {
        if (run.stop) { res(false); return; }
        const f = ease(Math.min(1, (now - start) / ms));
        const P = p0.map((x, k) => x + (pos[k] - x) * f), T = t0.map((x, k) => x + (t1[k] - x) * f);
        v.camera.position.set(...P); v.camera.fov = f0 + (view.fov - f0) * f; v.camera.updateProjectionMatrix();
        v.controls.target.set(...T); v.controls.update(); v.render();
        if (f < 1) requestAnimationFrame(step); else res(true);
      };
      requestAnimationFrame(step);
    });
  }
  async function playViews() {
    const { views } = state();
    if (views.length < 2) { o.status(t('views.tour.few'), true); return; }
    playing = { stop: false };
    RS.closeView();   // MW.1621: a tour shows many views: none is the open one
    renderPanel();
    inFront(null);
    o.status(t('views.tour.playing'));
    for (const vw of views) {
      if (!playing || playing.stop) break;
      if (!(await goTo(vw, 1200))) break;
      await new Promise((r) => setTimeout(r, 1500));
    }
    if (playing) { playing = null; renderPanel(); o.status(t('views.tour.done'), false, true); }
  }
  function playWalk(walk) {
    const v = o.viewer(), C = o.frameC();
    if (v.walk) o.stopWalk();
    playing = { stop: false };
    renderPanel();
    inFront(null);
    v.controls.enabled = false;
    const start = performance.now(), end = walk.pts[walk.pts.length - 1].t;
    let lastNow = start;
    narrator.stop();
    o.status(t('views.walk.playing', { name: walk.name }));
    const step = (now) => {
      const s = (now - start) / 1000;
      const at = viewAt(walk, s), pos = fromIfcPoint(C, at.pos), dir = fromIfcDir(C, at.dir);
      narrator.tick(walk, s, end);
      v.playDoorsAt?.(pos, dir, (now - lastNow) / 1000); lastNow = now;   // MW.70: the doors open for the walker, as they did
      v.camera.position.set(...pos); v.camera.lookAt(pos[0] + dir[0], pos[1] + dir[1], pos[2] + dir[2]); v.render();
      if (playing && !playing.stop && s < end) { requestAnimationFrame(step); return; }
      v.clearWalkDoors?.();
      narrator.stop();
      v.controls.enabled = true;
      v.controls.target.set(pos[0] + dir[0] * 3, pos[1] + dir[1] * 3, pos[2] + dir[2] * 3); v.controls.update(); v.render();
      if (playing) { playing = null; renderPanel(); o.status(t('views.walk.done'), false, true); }
    };
    requestAnimationFrame(step);
  }
  /** The narration editor: one line per cue ("0:12 text", or just text, which follows the line above), the language, a preview, subtitle files. */
  function editNarration(walk) {
    const dur = walk.pts[walk.pts.length - 1].t;
    const n = walk.narration;
    const area = el('textarea', { className: 'bc-input', rows: 8, 'aria-label': t('narr.script'), dataset: { narrScript: '' }, spellcheck: 'true' });
    area.value = n ? scriptOf(n.cues) : '';
    const sy = synth();
    const langs = [...new Set([document.documentElement.lang, ...((sy ? sy.getVoices() : []).map((v) => v.lang)), 'en-US', 'es-MX', 'fr-FR', 'de-DE', 'pt-BR', 'it-IT', 'ja-JP', 'zh-CN'].filter(Boolean))];
    const dl = el('datalist', { id: 'bc-narr-langs' }, langs.map((l) => el('option', { value: l })));
    const lang = el('input', { type: 'text', className: 'bc-input', size: '8', list: 'bc-narr-langs', maxlength: '16', value: n?.lang || document.documentElement.lang || 'en-US', 'aria-label': t('narr.lang'), dataset: { narrLang: '' } });
    const note = el('p', { className: 'bc-views-note', role: 'status', dataset: { narrNote: '' } }, sy ? t('narr.hint', { s: Math.round(dur) }) : t('narr.novoice'));
    const parsed = () => { const r = parseScript(area.value, dur); return { ...r, n: cleanNarration({ lang: lang.value.trim(), cues: r.cues }) }; };
    const dlg = el('dialog', { className: 'bc-dialog bc-narr', 'aria-labelledby': 'bc-narr-h', dataset: { narrDialog: '' } });
    const file = (name, text, type) => { const a = el('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
    const base = cleanName(walk.name) || 'walk';
    const btn = (label, cls, fn, data) => { const b = el('button', { type: 'button', className: cls + ' btn-sm-cc', dataset: data || {} }, label); b.addEventListener('click', fn); return b; };
    const close = () => { narrator.stop(); dlg.close(); dlg.remove(); };
    const saveIt = () => {
      const r = parsed();
      const s = state(), list = s.walks.map((w) => (w.name === walk.name ? { ...w, narration: r.n || undefined } : w));
      if (!save({ views: s.views, walks: list }, walk.name)) return false;
      walk.narration = r.n || undefined;
      o.status(r.n ? t('narr.saved', { n: r.n.cues.length, name: walk.name }) : t('narr.cleared', { name: walk.name }), false, true);
      return true;
    };
    dlg.append(el('form', { method: 'dialog' },
      el('h2', { className: 'bc-h', id: 'bc-narr-h' }, t('narr.h', { name: walk.name })),
      el('p', { className: 'bc-views-note' }, t('narr.lede')),
      area, el('div', { className: 'bc-narr-row' }, el('label', {}, t('narr.lang'), ' ', lang), dl), note,
      el('div', { className: 'bc-narr-row' },
        btn(t('narr.preview'), 'btn-line', () => {
          const r = parsed();
          if (!r.n) { note.textContent = t('narr.empty'); return; }
          narrator.stop(); spoken = [];
          const w = { ...walk, narration: r.n }, t0 = performance.now();
          const tick = () => { const sec = (performance.now() - t0) / 1000; narrator.tick(w, sec, dur); if (sec < dur && dlg.isConnected) requestAnimationFrame(tick); else narrator.stop(); };
          requestAnimationFrame(tick);
          note.textContent = r.problems.length ? r.problems.map((p) => p.text).join(' ') : t('narr.previewing');
        }, { narrPreview: '' }),
        btn(t('narr.stop'), 'btn-line btn-danger', () => narrator.stop()),
        btn(t('narr.srt'), 'btn-line', () => { const r = parsed(); if (!r.n) { note.textContent = t('narr.empty'); return; } file(base + '.srt', toSrt(r.n.cues, dur), 'application/x-subrip'); }, { narrSrt: '' }),
        btn(t('narr.vtt'), 'btn-line', () => { const r = parsed(); if (!r.n) { note.textContent = t('narr.empty'); return; } file(base + '.vtt', toVtt(r.n.cues, dur), 'text/vtt'); }, { narrVtt: '' })),
      el('div', { className: 'bc-narr-row' },
        btn(t('narr.save'), 'btn-plot', () => { if (saveIt()) close(); }, { narrSave: '' }),
        btn(t('dialog.cancel'), 'btn-line', close, { narrCancel: '' }))));
    (o.parent || o.root).append(dlg);
    dlg.addEventListener('cancel', () => narrator.stop());
    dlg.showModal();
    area.focus();
  }

  function toggleRecord() {
    const v = o.viewer();
    if (recording) {
      clearInterval(recording.timer);
      const pts = recording.pts; recording = null;
      if (pts.length < 2) { o.status(t('views.walk.short'), true); renderPanel(); return; }
      const s = state(), name = t('views.walk.default', { n: s.walks.length + 1 });
      if (save({ views: s.views, walks: [...s.walks, { name, pts }] }, name)) o.status(t('views.walk.saved', { name, s: Math.round(pts[pts.length - 1].t) }), false, true);
      renderPanel();
      return;
    }
    if (!v.walk) { o.status(t('views.walk.first'), true); return; }
    const C = o.frameC(), t0 = performance.now();
    recording = { pts: [] };
    const sample = () => {
      if (!recording) return;
      if (!v.walk || recording.pts.length >= MAX_WALK) { toggleRecord(); return; }
      recording.pts.push({ t: (performance.now() - t0) / 1000, pos: toIfcPoint(C, v.walk.pos.toArray()), dir: toIfcDir(C, v.walkForward(true).toArray()) });
    };
    sample();
    recording.timer = setInterval(sample, 250);
    o.status(t('views.walk.recording'));
    renderPanel();
  }

  // ---- the panel ----
  function renderPanel() {
    if (!panel) return;
    const body = panel.querySelector('.bc-views-body');
    const data = state(), { views, walks } = data, scrolled = body.scrollTop;
    drawn = JSON.stringify(data);
    const nameIn = el('input', { type: 'text', className: 'bc-input', maxlength: '80', value: t('views.default', { n: views.length + 1 }), 'aria-label': t('views.name'), dataset: { viewName: '' } });
    const saveBtn = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', dataset: { viewSave: '' } }, t('views.save'));
    const keepBox = el('input', { type: 'checkbox', checked: RS.keepWanted(), dataset: { viewKeepRender: '' } });
    keepBox.addEventListener('change', () => RS.setKeepWanted(keepBox.checked));
    const doSave = () => {
      const s = state(), name = cleanName(nameIn.value) || t('views.default', { n: s.views.length + 1 });
      const at = s.views.findIndex((x) => x.name === name), cam = { name, ...capture() };
      const crop = o.crop?.get();   // 0.14: the point cloud's crop box goes with the view (null = none made; undefined = no cloud open: keep what the view had)
      if (crop) cam.crop = crop; else if (crop === undefined && at >= 0 && s.views[at].crop) cam.crop = s.views[at].crop;
      const sc = o.section?.get(); if (sc) cam.section = sc;   // MW.911: the view keeps the section plane or box (cut off = none)
      const ph = o.phase?.get(); if (ph && ph !== 'all') { cam.phase = ph; if (o.phase.pale?.()) cam.pale = true; }   // 0.14 MW.548: the view keeps the phase view the Phases section shows
      const ex = o.explode?.get(); if (ex && ex.pct > 0) cam.explode = ex;   // 0.14 MW.346: the view keeps the exploded view (slider, gap, choices)
      const dc = o.design?.get(); if (dc) cam.designChoice = dc;   // 0.14 MW.286: the view keeps the design options it shows
      const lk = o.look?.get(); if (lk && lk.look !== undefined) { cam.look = lk.look; cam.time = lk.time; if (lk.soft) cam.soft = true; }   // 0.14 MW.353: the view keeps the look and the time of day (MW.1805: and Soft shading)
      const sv = o.services?.get(); if (sv) cam.services = sv;   // MW.1704: the view keeps the Services view, its storey and hidden systems
      const ticked = keepBox.checked;
      if (ticked) cam.render = RS.workingSubset(); else if (at >= 0 && s.views[at].render) cam.render = s.views[at].render;   // MW.1621: unticked, a view saved again keeps what it had
      const list = s.views.slice(); if (at >= 0) list[at] = keepTied(s.views[at], cam); else list.push(cam);
      if (save({ views: list, walks: s.walks }, name)) {
        o.status(t(at >= 0 ? 'views.updated' : 'views.saved', { name }), false, true); inFront(name);
        if (ticked || RS.openState()?.name !== name) openRender(name, cam.render);   // unticked on the open view: its unsaved changes stay
      }
      renderPanel();
    };
    saveBtn.addEventListener('click', doSave);
    nameIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doSave(); } });
    const move = (i, d) => { const s = state(), l = s.views.slice(), j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; save({ views: l, walks: s.walks }, l[j].name); renderPanel(); };
    const rename = (i) => {
      const li = body.querySelectorAll('[data-view-row]')[i], s = state(), inp = el('input', { type: 'text', className: 'bc-input', maxlength: '80', value: s.views[i].name, 'aria-label': t('views.name') });
      const done = (keep) => { const nm = cleanName(inp.value); if (keep && nm && nm !== s.views[i].name) { if (RS.openState()?.name === s.views[i].name) RS.renameOpen(nm); const l = s.views.slice(); l[i] = { ...l[i], name: nm }; const pr = s.presentation && { ...s.presentation, shots: s.presentation.shots.map((x) => (x.view === s.views[i].name ? { ...x, view: nm } : x)) }; save({ views: l, walks: s.walks.map((w) => (w.view === s.views[i].name ? { ...w, view: nm } : w)), presentation: pr }, nm, { from: s.views[i].name, to: nm }); if (front === s.views[i].name) inFront(nm); } renderPanel(); };
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); done(true); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); } });
      inp.addEventListener('blur', () => done(true));
      li.replaceChildren(inp); inp.focus(); inp.select();
    };
    const del = (i) => { const s = state(), l = s.views.slice(), [gone] = l.splice(i, 1); if (RS.openState()?.name === gone.name) RS.closeView(); if (save({ views: l, walks: s.walks.map((w) => (w.view === gone.name ? { ...w, view: undefined } : w)) }, gone.name, { from: gone.name, to: null })) { o.status(t('views.deleted', { name: gone.name }), false, true); if (front === gone.name) inFront(null); } renderPanel(); };
    const delWalk = (i) => { const s = state(), l = s.walks.slice(), [gone] = l.splice(i, 1); save({ views: s.views, walks: l }, gone.name); renderPanel(); };
    const ic = (cls, label, fn, data) => { const b = el('button', { type: 'button', className: 'btn-line btn-sm-cc bc-ic', title: label, 'aria-label': label, dataset: data || {} }, icon(cls)); b.addEventListener('click', fn); return b; };
    const list = el('ul', { dataset: { viewList: '' } }, views.map((vw, i) => {
      const go = el('button', { type: 'button', className: 'btn-line btn-sm-cc bc-views-go', dataset: { viewGo: String(i) } }, vw.name);
      go.addEventListener('click', () => goNamed(views[i].name, views[i]));
      return el('li', { dataset: { viewRow: String(i) } }, go,
        ic('bi-sliders', t('model.vt.view3d', { name: vw.name }), () => window.bimcraftViews?.api?.open3dSettings?.(vw.name), { viewSettings: String(i) }),
        ic('bi-arrow-up', t('views.up'), () => move(i, -1)), ic('bi-arrow-down', t('views.down'), () => move(i, 1)),
        ic('bi-pencil', t('views.rename'), () => rename(i)), ic('bi-trash', t('views.delete'), () => del(i), { viewDelete: String(i) }));
    }));
    const tour = el('button', { type: 'button', className: 'btn-line btn-sm-cc' + (playing ? ' btn-danger' : ''), dataset: { viewTour: '' }, disabled: views.length < 2 && !playing }, playing ? t('views.stop') : t('views.tour'));
    tour.addEventListener('click', () => { if (playing) stopPlaying(); else playViews(); });
    const rec = el('button', { type: 'button', className: (recording ? 'btn-plot' : 'btn-line') + ' btn-sm-cc', dataset: { walkRecord: '' }, 'aria-pressed': String(!!recording) }, recording ? t('views.walk.stop') : t('views.walk.record'));
    rec.addEventListener('click', toggleRecord);
    const wl = el('ul', { dataset: { walkList: '' } }, walks.map((w, i) => {
      const play = el('button', { type: 'button', className: 'btn-line btn-sm-cc bc-views-go', dataset: { walkPlay: String(i) } }, t('views.walk.item', { name: w.name, s: Math.round(w.pts[w.pts.length - 1].t) }));
      play.addEventListener('click', () => { stopPlaying(); playWalk(w); });
      return el('li', {}, play, ic('bi-chat-left-text', t(w.narration ? 'narr.edit' : 'narr.add'), () => { stopPlaying(); editNarration(w); }, { walkNarr: String(i) }), o.renderWalk ? ic('bi-camera-reels', t('views.walk.video'), () => { stopPlaying(); o.renderWalk(w, walkView(w.name)); }, { walkVideo: String(i) }) : null, ic('bi-trash', t('views.delete'), () => delWalk(i)));   // 0.8 WALK: Render video of this walk
    }));
    body.replaceChildren(
      el('div', { className: 'bc-views-save' }, nameIn, saveBtn),
      el('label', { className: 'bc-views-keep' }, keepBox, VW('views.render.keep')),
      views.length ? list : el('p', { className: 'bc-views-note' }, t('views.none')),
      el('div', {}, tour),
      el('h3', {}, t('views.walk.h')),
      el('p', { className: 'bc-views-note' }, t('views.walk.hint')),
      el('div', {}, rec),
      ...(walks.length ? [wl] : []),   // replaceChildren writes a null as the word "null"
      ...(o.renderShow ? [presentationSection({ el, icon, state, save: savePresentation, make: () => { stopPlaying(); o.renderShow({ state, save: savePresentation }); } })] : []));
    body.scrollTop = scrolled;
  }

  /** MW.1789: the walkthrough's choice "use the settings of view", for its video dialog (kept with the walkthrough; one undo step). */
  const walkView = (name) => ({
    views: () => state().views,
    get: () => state().walks.find((w) => w.name === name)?.view || '',
    set(view) {
      const s = state(), walks = s.walks.map((w) => (w.name === name ? { ...w, view: view || undefined } : w));
      if (save({ views: s.views, walks }, name) && panel) renderPanel();
    },
  });

  function savePresentation(presentation, label) {   // MW.1333
    const s = state(), done = save({ views: s.views, walks: s.walks, presentation }, label);
    renderPanel();
    return done;
  }

  /** A saved view as a click on its row gives it (the row and, MW.1214, the page around a frame use this). */
  function goNamed(name, fallback, ms) { const vw = shown(state().views.find((x) => x.name === name) || fallback); stopPlaying(); const C = o.frameC(); openRender(vw.name, vw.render, { pos: fromIfcPoint(C, vw.pos), dir: fromIfcDir(C, vw.dir), fov: vw.fov }); if (vw.crop) o.crop?.set(vw.crop); if (!vw.services) o.services?.set(null); o.phase?.set(vw.phase || 'all', vw.pale === true); o.explode?.set(vw.explode || null); if (vw.services) o.services?.set(vw.services); o.design?.set(vw.designChoice || null); o.look?.set(vw.look || 'shaded', vw.time, vw.soft === true); const cutOff = !vw.section && !!o.section?.get(); o.section?.set(vw.section || null); const moved = goTo(vw, ms); inFront(vw.name); o.status(t('views.shown', { name: vw.name }) + (cutOff ? ' ' + t('views.cutoff') : ''), false, !cutOff); return moved; }

  const onKey = (e) => { if (e.key === 'Escape' && playing) { e.preventDefault(); stopPlaying(); } };
  const api = {
    isOpen: () => !!panel,
    go: (name) => { const vw = state().views.find((x) => x.name === name); if (vw) goNamed(name, vw); return !!vw; },   // MW.1214
    /** MW.1621: as go, without the move, resolving when the camera is there (the assistant's render_still by view name). */
    goView: async (name) => { const vw = state().views.find((x) => x.name === name); return vw ? goNamed(name, vw, 0) : false; },
    saveRender: () => writeRender(true),   // MW.1621
    clearRender: () => writeRender(false),
    /** 0.14 MW.390: save the 3D view as it is now under this name (one undo step, as Save does); a name in use is made unique. → the name, or null. */
    saveCurrent(name) {
      const s = state();
      let nm = cleanName(name) || t('views.default', { n: s.views.length + 1 }), k = 1;
      const base = nm;
      while (s.views.some((x) => x.name === nm)) nm = cleanName(base + ' ' + (++k));
      const cam = { name: nm, ...capture() };
      const sc = o.section?.get(); if (sc) cam.section = sc;   // MW.911
      const dc = o.design?.get(); if (dc) cam.designChoice = dc;   // 0.14 MW.286: the view keeps the design options it shows
      const lk = o.look?.get(); if (lk && lk.look !== undefined) { cam.look = lk.look; cam.time = lk.time; if (lk.soft) cam.soft = true; }
      const sv = o.services?.get(); if (sv) cam.services = sv;   // MW.1704
      if (RS.keepWanted()) cam.render = RS.workingSubset();   // MW.1621
      const done = save({ views: [...s.views, cam], walks: s.walks }, nm);
      if (done) openRender(nm, cam.render);
      if (done && panel) renderPanel();
      if (done) inFront(nm);
      return done ? nm : null;
    },
    refresh: () => renderPanel(),
    /** MW.1398: the name of the saved view last gone to or saved, while the file still has it. → string | null */
    current: () => (front !== null && state().views.some((x) => x.name === front) ? front : null),
    open() {
      if (panel) return;
      const close = el('button', { type: 'button', className: 'btn-line btn-sm-cc', dataset: { viewsClose: '' } }, t('paint.close'));
      close.addEventListener('click', () => api.close());
      panel = el('section', { className: 'bc-views', role: 'dialog', 'aria-labelledby': 'bc-views-h', dataset: { viewsPanel: '' } },
        el('div', { className: 'bc-views-head' }, el('h2', { id: 'bc-views-h' }, t('views.h')), close), el('div', { className: 'bc-views-body' }));
      (o.parent || o.root).append(panel);
      renderPanel();
      document.addEventListener('keydown', onKey, true);
      window.addEventListener('bimcraft-changes', onChanges);
      panel.querySelector('[data-view-name]')?.focus();
    },
    close() {
      if (!panel) return;
      stopPlaying();
      if (recording) toggleRecord();
      panel.remove(); panel = null;
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('bimcraft-changes', onChanges);
      o.onClose?.();
    },
  };
  return api;
}
