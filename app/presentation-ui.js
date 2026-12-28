/* SPDX-License-Identifier: Apache-2.0 */
/**
 * presentation-ui.js — the Views panel's Presentation section and the video it makes (MW.1333): the shot list (presentation.js),
 * the shared Render video dialog (render/video-ui.js) with the words drawn into each frame, and the soundtrack. A sound file
 * stays on the person's computer and is never stored in the model: only its name, the loudness and the fade are.
 *
 *   presentationSection({ el, icon, state() → {views, walks, presentation?}, save(presentation, label) → bool, make() }) → Element
 *   openPresentationVideo({ openVideoDialog, H (render hooks), doors(), walkDoorsOn(), viewer, C, fromIfcPoint, fromIfcDir,
 *                           viewSize(), download, fileBase, parent, state(), save(presentation, label), onClose() }) → dialog handle
 */
import { viewDisplay } from './view-exposure.js';   // MW.1789
import { cameraStops } from './render/pt-camera.js';
import { t } from './i18n.js';
import { viewAt, ease, cleanName } from './views-bim.js';
import { cueAt } from './narration.js';
import { planShots, itemAt, drawWords, cleanShot, cleanSound, HOLD_SECS, MOVE_SECS, TITLE_SECS, MAX_SHOTS, MIN_SECS, MAX_SECS, BACKGROUNDS } from './presentation.js';
import { SOUND_RATE, audioSupport } from './render/video.js';

export const FADE_SECS = 2;
let lastPicked = '';   // the view or walk chosen in the add row, kept over the panel's redraws
const empty = () => ({ shots: [], subtitles: false, sound: null });
const secsText = (s) => String(Math.round(s * 10) / 10);

export function presentationSection({ el, icon, state, save, make }) {
  const s = state();
  const pres = s.presentation || empty();
  const plan = planShots(pres, s);
  const change = (fn, label) => {   // one edit of the list = one undo step
    const now = state().presentation || empty(), next = { ...now, shots: now.shots.slice() };
    fn(next);
    save(next, label || t('pres.h'));
  };
  const name = (shot) => (shot.kind === 'view' ? t('pres.shot.view', { name: shot.view }) : shot.kind === 'move' ? t('pres.shot.move', { name: shot.view })
    : shot.kind === 'walk' ? t('pres.shot.walk', { name: shot.walk }) : t('pres.shot.title'));
  const ic = (cls, label, fn, data) => { const b = el('button', { type: 'button', className: 'btn-line btn-sm-cc bc-ic', title: label, 'aria-label': label, dataset: data || {} }, icon(cls)); b.addEventListener('click', fn); return b; };
  const move = (from, to) => { if (to < 0 || to >= pres.shots.length || from === to) return; change((p) => { const [x] = p.shots.splice(from, 1); p.shots.splice(to, 0, x); }); };
  const field = (i, key, attrs, data) => {
    const inp = el('input', { type: 'text', className: 'bc-input', maxlength: '200', dataset: data, ...attrs });
    inp.value = pres.shots[i][key] ?? '';
    inp.addEventListener('change', () => change((p) => { p.shots[i] = cleanShot({ ...p.shots[i], [key]: inp.value }); }));
    return inp;
  };

  const rows = pres.shots.map((shot, i) => {
    const grip = el('span', { className: 'bc-pres-grip', title: t('pres.drag'), 'aria-hidden': 'true' }, icon('bi-grip-vertical'));
    let time;
    if (shot.kind === 'walk') {
      const it = plan.items.find((x) => x.index === i);
      time = el('span', { className: 'bc-pres-secs' }, it ? t('pres.secs', { s: secsText(it.secs) }) : '');
    } else {
      time = el('input', { type: 'number', className: 'bc-input bc-pres-secs', min: String(MIN_SECS), max: String(MAX_SECS), step: '0.5', 'aria-label': t('pres.seconds'), title: t('pres.seconds'), dataset: { shotSecs: String(i) } });
      time.value = String(shot.secs);
      time.addEventListener('change', () => change((p) => { p.shots[i] = cleanShot({ ...p.shots[i], secs: time.value }); }));
    }
    const li = el('li', { className: 'bc-pres-shot', dataset: { shot: String(i), kind: shot.kind } },
      el('div', { className: 'bc-pres-line' }, grip, el('span', { className: 'bc-pres-name', title: name(shot) }, name(shot)), time,
        ic('bi-arrow-up', t('views.up'), () => move(i, i - 1), { shotUp: String(i) }), ic('bi-arrow-down', t('views.down'), () => move(i, i + 1), { shotDown: String(i) }),
        ic('bi-trash', t('pres.remove'), () => change((p) => { p.shots.splice(i, 1); }, name(shot)), { shotDelete: String(i) })));
    if (plan.missing.includes(i)) li.append(el('p', { className: 'bc-pres-missing', role: 'status' }, t('pres.missing')));
    if (shot.kind === 'title') {
      const bg = el('select', { className: 'select-cc', 'aria-label': t('pres.bg'), dataset: { shotBg: String(i) } }, BACKGROUNDS.map((k) => el('option', { value: k, selected: k === shot.bg }, t('pres.bg.' + k))));
      bg.addEventListener('change', () => change((p) => { p.shots[i] = cleanShot({ ...p.shots[i], bg: bg.value }); }));
      li.append(field(i, 'head', { placeholder: t('pres.head'), 'aria-label': t('pres.head') }, { shotHead: String(i) }),
        field(i, 'text', { placeholder: t('pres.text'), 'aria-label': t('pres.text') }, { shotText: String(i) }), bg);
    } else li.append(field(i, 'caption', { placeholder: t('pres.caption'), 'aria-label': t('pres.caption') }, { shotCaption: String(i) }));
    // drag by the grip, so the text fields keep their own mouse selection
    grip.addEventListener('pointerdown', () => { li.draggable = true; });
    grip.addEventListener('pointerup', () => { li.draggable = false; });
    li.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/x-bc-shot', String(i)); e.dataTransfer.effectAllowed = 'move'; });
    li.addEventListener('dragend', () => { li.draggable = false; });
    li.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('text/x-bc-shot')) e.preventDefault(); });
    li.addEventListener('drop', (e) => { const from = e.dataTransfer.getData('text/x-bc-shot'); if (from === '') return; e.preventDefault(); move(Number(from), i); });
    return li;
  });

  const source = el('select', { className: 'select-cc bc-pres-source', 'aria-label': t('pres.source'), dataset: { presSource: '' } },
    s.views.map((v) => el('option', { value: 'v:' + v.name }, v.name)), s.walks.map((w) => el('option', { value: 'w:' + w.name }, t('pres.shot.walk', { name: w.name }))));
  if ([...source.options].some((x) => x.value === lastPicked)) source.value = lastPicked;
  const full = pres.shots.length >= MAX_SHOTS;
  const add = (shot) => change((p) => { p.shots.push(cleanShot(shot)); });
  const picked = () => ({ walk: source.value.startsWith('w:'), name: cleanName(source.value.slice(2)) });
  const btn = (label, data, fn, off) => { const b = el('button', { type: 'button', className: 'btn-line btn-sm-cc', dataset: data, disabled: !!off }, label); b.addEventListener('click', fn); return b; };
  const addShot = btn(t('pres.add'), { presAdd: '' }, () => { const p = picked(); if (p.name) add(p.walk ? { kind: 'walk', walk: p.name } : { kind: 'view', view: p.name, secs: HOLD_SECS }); }, full || !source.options.length);
  const addMove = btn(t('pres.add.move'), { presAddMove: '' }, () => { const p = picked(); if (p.name && !p.walk) add({ kind: 'move', view: p.name, secs: MOVE_SECS }); }, full || !s.views.length);
  const addTitle = btn(t('pres.add.title'), { presAddTitle: '' }, () => add({ kind: 'title', secs: TITLE_SECS }), full);
  source.addEventListener('change', () => { lastPicked = source.value; addMove.disabled = full || picked().walk || !s.views.length; });
  addMove.disabled = full || !s.views.length || source.value.startsWith('w:');

  const subs = el('input', { type: 'checkbox', checked: pres.subtitles, dataset: { presSubtitles: '' } });
  subs.addEventListener('change', () => change((p) => { p.subtitles = subs.checked; }));
  const makeBtn = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', dataset: { presMake: '' }, disabled: !plan.items.length || plan.missing.length > 0 }, t('pres.make'));
  makeBtn.addEventListener('click', make);

  return el('div', { className: 'bc-pres', dataset: { presentation: '' } },
    el('h3', {}, t('pres.h')),
    el('p', { className: 'bc-views-note' }, t('pres.hint')),
    rows.length ? el('ol', { dataset: { shotList: '' } }, rows) : el('p', { className: 'bc-views-note' }, t('pres.none')),
    source.options.length ? source : null,
    el('div', { className: 'bc-pres-add' }, addShot, addMove, addTitle),
    el('label', { className: 'bc-pres-check' }, subs, ' ', t('pres.subtitles')),
    el('p', { className: 'bc-views-note', dataset: { presLength: '' } }, t('pres.length', { n: plan.items.length, s: secsText(plan.length) })),
    el('div', {}, makeBtn));
}

/** The soundtrack controls in the video dialog, and the sound itself for the writer. */
function soundtrack({ state, save, rerender }) {
  let buffer = null, fileName = '', busy = false, format = 'webm', can = { webm: true, mp4: true }, reading = false;
  const settings = () => cleanSound(state().presentation?.sound) || { name: '', volume: 80, fade: true };
  const keep = (patch) => { const p = state().presentation || empty(); save({ ...p, sound: { ...settings(), ...patch } }, t('pres.sound')); };
  const first = settings();
  const el = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === 'dataset') Object.assign(e.dataset, v); else if (k === 'className') e.className = v; else if (k in e && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v); } e.append(...kids.filter((x) => x !== null && x !== undefined)); return e; };
  const file = el('input', { type: 'file', accept: 'audio/*', 'aria-label': t('pres.sound.file'), dataset: { soundFile: '' } });
  const note = el('p', { className: 'cc-render-note', role: 'status', dataset: { soundNote: '' } });
  const volume = el('input', { type: 'range', min: '0', max: '100', step: '5', dataset: { soundVolume: '' } });
  volume.value = String(first.volume);
  const fade = el('input', { type: 'checkbox', checked: first.fade, dataset: { soundFade: '' } });
  const none = el('button', { type: 'button', className: 'btn-line btn-sm-cc', dataset: { soundNone: '' } }, t('pres.sound.none'));
  const webm = el('button', { type: 'button', className: 'btn-line btn-sm-cc', hidden: true, dataset: { soundWebm: '' } }, t('pres.sound.webm'));
  const set = el('fieldset', { dataset: { soundtrack: '' } }, el('legend', {}, t('pres.sound')),
    el('p', { className: 'cc-render-note' }, t('pres.sound.hint')), file, note,
    el('label', {}, t('pres.sound.volume'), volume), el('label', { className: 'cc-render-check' }, fade, t('pres.sound.fade', { s: FADE_SECS })), none, webm);
  const say = () => {
    const cannot = format !== 'png' && !can[format];
    note.textContent = reading ? t('pres.sound.reading') : format === 'png' ? t('pres.sound.zip')
      : !buffer ? (fileName ? t('pres.sound.bad', { name: fileName }) : settings().name ? t('pres.sound.again', { name: settings().name }) : t('pres.sound.silent'))
        : cannot ? t(format === 'mp4' && can.webm ? 'pres.sound.nomp4' : 'pres.sound.cannot') : t('pres.sound.ready', { name: fileName, s: secsText(buffer.duration) });
    webm.hidden = !(buffer && format === 'mp4' && !can.mp4 && can.webm);
    none.disabled = busy || (!buffer && !settings().name);
  };
  Promise.all([audioSupport('webm'), audioSupport('mp4')]).then(([a, b]) => { can = { webm: !!a, mp4: !!b }; rerender(); });
  file.addEventListener('change', async () => {
    const f = file.files[0];
    if (!f) return;
    buffer = null; fileName = f.name.slice(0, 120); reading = true; rerender();
    try { buffer = await new OfflineAudioContext(2, 1, SOUND_RATE).decodeAudioData(await f.arrayBuffer()); keep({ name: fileName }); }   // decoded once, at 48 kHz
    catch (e) { console.warn('soundtrack not read:', e); }
    reading = false; rerender();
  });
  volume.addEventListener('change', () => keep({ volume: Number(volume.value) }));
  fade.addEventListener('change', () => keep({ fade: fade.checked }));
  none.addEventListener('click', () => { buffer = null; fileName = ''; file.value = ''; keep({ name: '' }); rerender(); });
  webm.addEventListener('click', () => { const sel = set.closest('dialog').querySelector('[data-video-format]'); sel.value = 'webm'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
  set.addEventListener('change', (e) => e.stopPropagation());   // these are not the dialog's own choices
  return {
    el: set,
    sync(f) { format = f; say(); },
    block(f) { return reading || (!!buffer && f !== 'png' && !can[f]); },
    busy(on) { busy = on; for (const x of [file, volume, fade, none]) x.disabled = on; if (!on) say(); },
    async audio(f, seconds) {
      if (!buffer || f === 'png') return null;
      const n = Math.min(buffer.length, Math.ceil(seconds * SOUND_RATE)), gain = Number(volume.value) / 100;   // cut to the video before anything else
      const pcm = [];
      for (let c = 0; c < Math.min(2, buffer.numberOfChannels); c++) { const out = buffer.getChannelData(c).slice(0, n); for (let i = 0; i < out.length; i++) out[i] *= gain; pcm.push(out); }
      return { sampleRate: SOUND_RATE, channels: pcm.length, pcm, fadeOut: fade.checked ? FADE_SECS : 0 };
    },
  };
}

export function openPresentationVideo(o) {
  const { viewer, C, fromIfcPoint, fromIfcDir } = o;
  const planNow = () => planShots(state().presentation || empty(), state());
  function state() { return o.state(); }
  const box = () => (viewer.box.isEmpty() ? null : viewer.box.getCenter(viewer.camera.position.clone()).toArray());
  /** A camera as Play the views ends it: the eye, a target along the looking direction (near the model's middle) and the lens. */
  const aim = (pos, dir, fov) => {
    const c = box() || pos, along = Math.max(1, (c[0] - pos[0]) * dir[0] + (c[1] - pos[1]) * dir[1] + (c[2] - pos[2]) * dir[2]);
    return { pos, target: pos.map((x, k) => x + dir[k] * along), fov };
  };
  const ofView = (v) => aim(fromIfcPoint(C, v.pos), fromIfcDir(C, v.dir), v.fov);
  const ofWalk = (walk, sec) => { const at = viewAt(walk, sec); return aim(fromIfcPoint(C, at.pos), fromIfcDir(C, at.dir), viewer.camera.fov); };
  function cameraOf(item, local) {
    const shot = item.shot;
    if (shot.kind === 'view') return ofView(item.view);
    if (shot.kind === 'walk') return ofWalk(item.walk, local);
    const from = item.from.walk ? ofWalk(item.from.walk, Infinity) : ofView(item.from.view), to = ofView(item.view);
    const f = ease(Math.min(1, local / item.secs)), mix = (a, b) => a.map((x, k) => x + (b[k] - x) * f);
    return { pos: mix(from.pos, to.pos), target: mix(from.target, to.target), fov: from.fov + (to.fov - from.fov) * f };
  }
  // MW.1789: each shot with its view's exposure, white balance and tone; a camera move goes from one to the other
  function displayOf(item, local) {
    const shot = item.shot, own = (v) => viewDisplay(v?.render);
    if (shot.kind === 'walk') return own(state().views.find((v) => v.name === item.walk.view));
    if (shot.kind !== 'move') return own(item.view);
    const a = item.from.walk ? own(state().views.find((v) => v.name === item.from.walk.view)) : own(item.from.view), b = own(item.view);
    if (!a && !b) return null;
    const base = o.H.saved || {}, plain = { stops: cameraStops(base), wb: [1, 1, 1], view: b?.view || a?.view };
    const x = a || plain, y = b || plain, f = ease(Math.min(1, local / item.secs)), mix = (p, q) => p + (q - p) * f;
    return { stops: mix(x.stops, y.stops), wb: x.wb.map((p, i) => mix(p, y.wb[i])), view: f < 0.5 ? x.view : y.view };
  }
  const sound = soundtrack({ state, save: o.save, rerender: () => handle?.sync() });
  let handle = null;
  handle = o.openVideoDialog({
    scene: (st) => {
      const plan = planNow(), pres = state().presentation || empty(), L = plan.length;
      const font = getComputedStyle(document.body).fontFamily, lang = document.documentElement.lang || '', rtl = document.documentElement.dir === 'rtl';
      // doors open for the walker during the walk shots only
      const eyeAt = (sec) => {
        const at = itemAt(plan, sec);
        if (at?.item.shot.kind !== 'walk') return { x: 1e9, y: 1e9, z: 1e9, fx: 1, fz: 0 };
        const w = viewAt(at.item.walk, at.local), p = fromIfcPoint(C, w.pos), d = fromIfcDir(C, w.dir);
        return { x: p[0], y: p[1], z: p[2], fx: d[0], fz: d[2] };
      };
      const auto = o.walkDoorsOn();
      const sc = plan.items.some((x) => x.shot.kind === 'walk') ? o.H.doorScene(st, auto ? o.doors() : [], eyeAt, L, auto) : o.H.scene(st);
      let shown = null;   // the picture now on the canvas
      sc.frameAt = (sec) => {
        const { item, local } = itemAt(plan, sec);
        const shot = item.shot;
        const cue = shot.kind === 'walk' && pres.subtitles && item.walk.narration ? cueAt(item.walk.narration.cues, local, item.secs)?.text || '' : '';
        const title = shot.kind === 'title' ? { head: shot.head, text: shot.text, bg: shot.bg } : null;
        const words = { caption: shot.caption || '', cue, title, font, lang, rtl };
        const draw = title || words.caption || cue ? (g, w, h) => drawWords(g, w, h, words) : null;
        let cam = null, display = null;
        if (!title) { cam = cameraOf(item, local); display = displayOf(item, local); }
        else if (title.bg === 'next' && item.next) { const at = item.next.start > item.start ? 0 : item.next.secs; cam = cameraOf(item.next, at); display = displayOf(item.next, at); }
        if (!cam) {
          if (title.bg === 'next') words.title = { ...title, bg: 'dark' };   // no picture to dim
          return { draw, skip: true };
        }
        const matrices = sc.doorsAt?.(sec);
        const key = JSON.stringify([cam, matrices || null, display]);
        if (key === shown) return { draw, skip: true };
        shown = key;
        return {
          draw, matrices, display,
          camera(aspect) {
            const c = viewer.camera.clone();
            c.position.set(...cam.pos); c.up.set(0, 1, 0); c.fov = cam.fov; c.lookAt(...cam.target);
            if (c.isPerspectiveCamera) c.aspect = aspect;
            c.updateProjectionMatrix(); c.updateMatrixWorld(true);
            return { world: c.matrixWorld.elements.slice(), proj: c.projectionMatrix.elements.slice() };
          },
        };
      };
      return sc;
    },
    length: () => planNow().length,
    fps: 30,
    viewSize: o.viewSize,
    settings: o.H.saved,
    video: null,
    saveVideo: () => {},
    download: o.download,
    fileBase: o.fileBase,
    parent: o.parent,
    extra: sound,
    noQueue: true,
    onClose: o.onClose,
  });
  return handle;
}
