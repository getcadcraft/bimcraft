/* SPDX-License-Identifier: Apache-2.0 */
/**
 * places-ui.js — where each added model and the point cloud sit: typed X, Y, Z and turn, "By two points", and the place kept in the
 * active model (ifc/places.js: property set CadCraft_Places) so that adding the same file again puts it back. A move is one step
 * on the change list, so Undo takes it back. Models and clouds are placed in the first model's coordinates (IFC axes, meters);
 * the record is kept relative to the active model.
 * Test hook: window.bimcraftPlaces { placeOf(mi), records(), cloudPlace(), pick(points) }.
 */
import { PLACES_PSET, ZERO, HASH_BYTES, matOf, placeOfMat, turnAbout, compose, invert, fromTwoPoints, hashOf, recordName, packRecord, parseRecords, findRecord } from './ifc/places.js';
import { op } from './model-ops.js';
import { ModelWriter } from './model-write.js';
import { ids, inv4, mul4, apply4 } from './ifc-util.js';
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { lenMark, getDisplayUnits, parseLen } from './model-units.js';

const YUP = [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1];   // file (Z up) → viewer (Y up)
const deg = (v) => Math.round(v * 1000) / 1000;
const wrap = (d) => { let a = d % 360; if (a > 180) a -= 360; if (a <= -180) a += 360; return Math.round(a * 1e9) / 1e9; };
const len = (m) => lenMark(m * 1000, getDisplayUnits());
const readLen = (s) => parseLen(String(s).trim(), getDisplayUnits()) / 1000;
const readDeg = (s) => { const v = String(s).trim().replace(',', '.').replace(/°$/, ''); return v === '' ? NaN : Number(v); };
const same = (a, b) => ['x', 'y', 'z'].every((k) => Math.abs(a[k] - b[k]) < 1e-6) && Math.abs(wrap(a.turn - b.turn)) < 1e-7;

export async function fileHash(file) { return hashOf(new Uint8Array(await file.slice(0, HASH_BYTES).arrayBuffer())); }

export function mountPlaces(ctx) {
  const { ST, root, status, cur, models, applyOffset, renderModels, renderChanges } = ctx;
  let cloud = null;   // { name, size, hash, base (place when opened), seen, seenHost, pivot }
  let picking = null;

  const added = () => models.filter((m) => !m.link && m !== cur());
  const host = () => (ST.mode === 'ifc' && models.length ? cur() : null);
  const B = () => mul4(ST.refC, YUP);   // the first model's file coordinates (m) → the scene
  const toFirst = (p) => apply4(inv4(B()), p[0], p[1], p[2]);

  // ---- a model's place in the first model's coordinates
  const zeroOf = (m) => (m.frame ? placeOfMat(mul4(inv4(B()), mul4(m.frame, YUP))) : ZERO);
  function placeOf(m) {
    const z = zeroOf(m);
    return { x: z.x + m.offset[0], y: z.y + m.offset[1], z: z.z + m.offset[2], turn: wrap(z.turn + (m.rot || 0)) };
  }
  function setPlace(m, p) {
    const z = zeroOf(m);
    m.rot = wrap(p.turn - z.turn);
    applyOffset(m, [p.x - z.x, p.y - z.y, p.z - z.z]);
    renderModels();
  }

  // ---- the records
  const writer = (e) => new ModelWriter(e.editor.W, e.ifc.api, e.model.modelID);
  function records(e = host()) {
    if (!e || !e.editor) return [];
    try {
      const pj = ids(e.ifc.api, e.model.modelID, 'IFCPROJECT')[0];
      return pj === undefined ? [] : parseRecords(writer(e).readPset(pj, PLACES_PSET) || {});
    } catch (err) { return []; }
  }
  const textOf = (list, name, kind) => { const r = findRecord(list, { name, kind })?.record; return r ? packRecord(r) : ''; };
  /** One step on the change list: these records written into the active model. */
  function write(rows) {
    const h = host();
    if (!h || !h.editor || !rows.length) return false;
    h.editor.modelChange(op((w) => {
      const pj = ids(w.api, w.mid, 'IFCPROJECT')[0];
      if (pj === undefined) return { id: null, ids: [] };
      w.upsertPset(pj, PLACES_PSET, rows.map((r) => [recordName(r), 'IFCTEXT', packRecord(r)]));
      return { id: pj, ids: [] };
    }), { label: rows.length === 1 ? t('places.step', { file: rows[0].file }) : t('places.step.many'), verb: t('model.verb.moved') });
    renderChanges();
    return true;
  }
  const recordFor = (m, p, by) => ({ file: m.name, kind: 'model', size: m.size || 0, hash: m.hash || '', ...compose(invert(placeOf(host())), p), by });
  /** Keep what was last read, so that changed() sees a write, an Undo or a Redo as a difference. */
  function mark(x, name, kind, list = records()) { x.seen = textOf(list, name, kind); x.seenHost = host()?.mi; }

  function move(m, p, by) {
    if (!host()) return;
    if (m === cur()) { setPlace(m, p); return; }   // the active model holds the records: its own move is for this visit
    m.by = by;
    mark(m, m.name, 'model');
    if (!write([recordFor(m, p, by)])) setPlace(m, p); else changed();
  }

  /** After an edit, Undo or Redo: a kept record that changed moves its model (or the cloud); one that went puts it back where it was. */
  function changed() {
    const h = host();
    if (!h) return;
    const list = records(h);
    for (const m of added()) {
      const now = textOf(list, m.name, 'model');
      if (m.seenHost !== h.mi) { m.seen = now; m.seenHost = h.mi; continue; }
      if (now === m.seen) continue;
      m.seen = now;
      const r = findRecord(list, { name: m.name })?.record;
      if (r) setPlace(m, compose(placeOf(h), r));
      else if (m.base) { m.rot = m.base.rot; applyOffset(m, [...m.base.offset]); renderModels(); }
    }
    if (cloud && ST.pc?.has()) {
      const now = textOf(list, cloud.name, 'cloud');
      if (cloud.seenHost !== h.mi) { cloud.seen = now; cloud.seenHost = h.mi; return; }
      if (now === cloud.seen) return;
      cloud.seen = now;
      const r = findRecord(list, { name: cloud.name, kind: 'cloud' })?.record;
      if (r) applyCloud(r); else if (cloud.base) setCloud(cloud.base);
      fillCloudForm();
    }
  }

  const said = (file, from, p, altered) => t('places.applied', { file, host: from, x: len(p.x), y: len(p.y), z: len(p.z), turn: deg(p.turn) }) + (altered ? ' ' + t('places.changed', { file }) : '');

  /** A model just added: its kept place (from the active model, else from another open one) is applied and said. → words for the status line. */
  async function onAdded(m, file) {
    try { m.hash = await fileHash(file); } catch (e) { m.hash = ''; }
    m.base = { offset: [...m.offset], rot: m.rot || 0 };
    const h = host();
    if (!h || m.link) return '';
    let note = '';
    for (const e of [h, ...models.filter((x) => x !== h && x !== m && !x.link)]) {
      const hit = findRecord(records(e), { name: m.name, size: m.size, hash: m.hash });
      if (!hit) continue;
      const p = compose(placeOf(e), hit.record);
      setPlace(m, p);
      m.by = hit.record.by;
      m.base = { offset: [...m.offset], rot: m.rot };
      note = said(m.name, e.name, p, hit.changed);
      break;
    }
    mark(m, m.name, 'model');
    return note;
  }

  /** For "Merge models" with their places: what is kept in the active model, with the models open now where they stand. */
  function mergeRecords() {
    const h = host();
    if (!h) return [];
    const now = added().map((m) => recordFor(m, placeOf(m), m.by || 'none'));
    const open = new Set(now.map((r) => r.file.toLowerCase()));
    return [...now, ...records(h).filter((r) => r.kind === 'model' && !open.has(r.file.toLowerCase()))];
  }

  /** Save: every added model and the cloud have a record that says where they are now. */
  function beforeSave() {
    const h = host();
    if (!h || !h.editor) return;
    const list = records(h), rows = [];
    for (const m of added()) {
      const r = recordFor(m, placeOf(m), m.by || (m.how === 'coords' ? 'map' : 'none'));
      const old = findRecord(list, { name: m.name })?.record;
      if (!old || !same(old, r) || old.hash !== r.hash) rows.push(r);
    }
    if (cloud && ST.pc?.has() && ST.pc.frames) {
      const r = cloudRecord(cloudNow(), cloud.by || 'none');
      const old = findRecord(list, { name: cloud.name, kind: 'cloud' })?.record;
      if (!old || !same(old, r) || old.hash !== r.hash || String(old.tilt) !== String(r.tilt) || old.up !== r.up || old.angle !== r.angle) rows.push(r);
    }
    if (!rows.length) return;
    write(rows);
    const after = records(h);
    for (const m of added()) mark(m, m.name, 'model', after);
    if (cloud) mark(cloud, cloud.name, 'cloud', after);
  }

  // ---- picking points in the view
  function stopPick() {
    if (!picking) return;
    if (ST.viewer) ST.viewer.measuring = null;
    picking = null;
    window.removeEventListener('keydown', onKey, true);
  }
  function onKey(e) { if (e.key === 'Escape') { stopPick(); status(t('places.pick.cancelled')); e.stopPropagation(); } }
  /** Ask for `steps.length` points; done(points) gets them in the first model's coordinates. source(i): may this one be a cloud point? */
  function pickPoints(steps, done) {
    const v = ST.viewer;
    if (!v) return;
    stopPick();
    const got = [];
    picking = { got, done, steps };
    const take = (pt) => {
      got.push(toFirst(pt));
      if (got.length === steps.length) { stopPick(); done(got); return; }
      status(steps[got.length]);
    };
    picking.take = take;
    v.measuring = {
      move: () => {},
      click: (x, y) => {
        const h = (v.measureAt ? v.measureAt(x, y) : v.hitAt(x, y)) || ST.pc?.snap?.(x, y);
        if (h?.point) take([h.point[0], h.point[1], h.point[2]]);
      },
    };
    window.addEventListener('keydown', onKey, true);
    status(steps[0]);
  }
  const twoSteps = () => [t('places.pts.from1'), t('places.pts.to1'), t('places.pts.from2'), t('places.pts.to2')];
  const twoPoints = (done) => pickPoints(twoSteps(), ([a0, b0, a1, b1]) => done(fromTwoPoints([[a0, b0], [a1, b1]])));

  // ---- the form of an added model (inside its Move section of the Models list)
  const input = (axis, label, value) => el('label', {}, label, el('input', { type: 'text', className: 'bc-input', inputMode: 'decimal', value, size: 9, 'data-axis': axis }));
  function aboutControls(own, keep) {
    const sel = el('select', { className: 'select-cc', 'data-place-about': '', 'aria-label': t('places.about') },
      el('option', { value: 'own' }, own), el('option', { value: 'point' }, t('places.about.point')));
    if (keep.pivot) sel.value = 'point';
    const pick = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-place-pivot': '', onClick: () => pickPoints([t('places.pivot.pick')], ([p]) => { keep.pivot = p; sel.value = 'point'; status(t('places.pivot.done')); }) }, t('places.pivot'));
    sel.addEventListener('change', () => { if (sel.value === 'own') keep.pivot = null; });
    return [el('label', {}, t('places.about'), sel), pick];
  }
  function form(m, details) {
    const f = details.querySelector('form'), submit = f.querySelector('[type="submit"]');
    for (const n of [input('turn', t('places.turn'), String(deg(m.rot || 0))), ...aboutControls(t('places.about.origin'), m)]) f.insertBefore(n, submit);
    f.append(el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-place-points': '', title: t('places.pts.title'), onClick: () => twoPoints((d) => {
      m.open = true;
      move(m, compose(d, placeOf(m)), 'points');
      status(t('places.pts.done', { file: m.name }));
    }) }, t('places.pts')));
    details.open = !!m.open;
    details.addEventListener('toggle', () => { m.open = details.open; });
  }
  /** The typed X, Y, Z (on top of where the file puts it) and Turn. */
  function apply(m, f) {
    const v = ['X', 'Y', 'Z'].map((a) => readLen(f.querySelector('[data-axis="' + a + '"]').value));
    const turn = readDeg(f.querySelector('[data-axis="turn"]').value);
    if (!v.every(Number.isFinite) || !Number.isFinite(turn)) { status(t('places.bad'), true); return; }
    const z = zeroOf(m), now = placeOf(m), d = wrap(turn - (m.rot || 0));
    let p = { x: z.x + v[0], y: z.y + v[1], z: z.z + v[2], turn: now.turn };
    p = f.querySelector('[data-place-about]').value === 'point' && m.pivot ? turnAbout(p, d, m.pivot) : { ...p, turn: wrap(p.turn + d) };
    move(m, p, 'typed');
    status(t('places.done', { file: m.name, x: len(m.offset[0]), y: len(m.offset[1]), z: len(m.offset[2]), turn: deg(m.rot || 0) }));
  }

  // ---- the point cloud
  const scaleOf = (M) => Math.hypot(M[0], M[1], M[2]);
  /** Matrix taking the cloud's own (turned) coordinates in meters → the first model's coordinates. */
  function cloudMat(scene, fr) { return mul4(inv4(B()), mul4(scene, inv4(fr.base))); }
  function placeOfCloud(scene, fr) {
    const M = cloudMat(scene, fr), s = Math.round(scaleOf(M) * 1e9) / 1e9 || 1;
    return { ...placeOfMat(M), scale: s };
  }
  const cloudNow = () => { const fr = ST.pc.frames(); return placeOfCloud(fr.placed, fr); };
  function setCloud(p) {
    const fr = ST.pc.frames();
    const M = matOf(p), s = p.scale || 1;
    for (const i of [0, 1, 2, 4, 5, 6, 8, 9, 10]) M[i] *= s;
    ST.pc.adjust(mul4(mul4(B(), mul4(M, fr.base)), inv4(fr.placeM)));
    fillCloudForm();
  }
  function cloudRecord(p, by) {
    const turn = ST.pc.state().turn;
    return { file: cloud.name, kind: 'cloud', size: cloud.size, hash: cloud.hash, ...compose(invert(placeOf(host())), p), scale: p.scale, tilt: [turn.tiltX, turn.tiltY], up: turn.up, angle: turn.angle, by };
  }
  function applyCloud(r) {
    const st = ST.pc.state().turn;
    const turn = { up: r.up || st.up, angle: r.angle ?? st.angle, tiltX: r.tilt?.[0] ?? st.tiltX, tiltY: r.tilt?.[1] ?? st.tiltY };
    if (turn.up !== st.up || turn.angle !== st.angle || turn.tiltX !== st.tiltX || turn.tiltY !== st.tiltY) ST.pc.turn(turn);
    setCloud({ ...compose(placeOf(host()), r), scale: r.scale || 1 });
  }
  function moveCloud(p, by) {
    if (!cloud) return;
    cloud.by = by;
    if (!host()) { setCloud(p); return; }
    mark(cloud, cloud.name, 'cloud');
    if (!write([cloudRecord(p, by)])) setCloud(p); else changed();
  }
  /** Where the cloud's middle has been moved to, from where the placement itself puts it. */
  function cloudMove() {
    const fr = ST.pc.frames(), m = fr.mid;
    const at = (M) => toFirst(apply4(M, m[0], m[1], m[2]));
    const a = at(fr.placeM), b = at(fr.placed), now = placeOfCloud(fr.placed, fr), was = placeOfCloud(fr.placeM, fr);
    return { d: [b[0] - a[0], b[1] - a[1], b[2] - a[2]], turn: wrap(now.turn - was.turn), mid0: a, now };
  }
  function cloudBox() {
    const bar = root.querySelector('[data-cloudbar]');
    if (!bar) return null;
    let box = bar.querySelector('[data-cloud-move]');
    if (box) return box;
    const keep = {};
    box = el('details', { className: 'bc-model-offset bc-cloud-move', 'data-cloud-move': '' }, el('summary', { title: t('places.cloud.title') }, t('places.cloud')),
      el('form', { className: 'bc-model-offset-form' }, input('X', 'X', '0'), input('Y', 'Y', '0'), input('Z', 'Z', '0'), input('turn', t('places.turn'), '0'),
        ...aboutControls(t('places.about.middle'), keep),
        el('button', { type: 'submit', className: 'btn-line btn-sm-cc' }, t('fed.offset.apply')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-place-points': '', title: t('places.pts.title'), onClick: () => twoPoints((d) => {
          moveCloud({ ...compose(d, cloudNow()), scale: cloudNow().scale }, 'points');
          status(t('places.pts.done', { file: cloud.name }));
        }) }, t('places.pts'))));
    const f = box.querySelector('form');
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = ['X', 'Y', 'Z'].map((a) => readLen(f.querySelector('[data-axis="' + a + '"]').value));
      const turn = readDeg(f.querySelector('[data-axis="turn"]').value);
      if (!cloud || !v.every(Number.isFinite) || !Number.isFinite(turn)) { status(t('places.bad'), true); return; }
      const c = cloudMove(), d = wrap(turn - c.turn);
      let p = { ...c.now, x: c.now.x + v[0] - c.d[0], y: c.now.y + v[1] - c.d[1], z: c.now.z + v[2] - c.d[2] };
      const about = f.querySelector('[data-place-about]').value === 'point' && keep.pivot ? keep.pivot : [c.mid0[0] + v[0], c.mid0[1] + v[1]];
      p = { ...turnAbout(p, d, about), scale: c.now.scale };
      moveCloud(p, 'typed');
      status(t('places.done', { file: cloud.name, x: len(v[0]), y: len(v[1]), z: len(v[2]), turn: deg(turn) }));
    });
    bar.append(box);
    return box;
  }
  function fillCloudForm() {
    const box = cloudBox();
    if (!box || !cloud || !ST.pc?.has() || !ST.refC) { if (box) box.hidden = true; return; }
    box.hidden = false;
    const c = cloudMove();
    ['X', 'Y', 'Z'].forEach((a, i) => { box.querySelector('[data-axis="' + a + '"]').value = len(Math.abs(c.d[i]) < 5e-7 ? 0 : c.d[i]); });
    box.querySelector('[data-axis="turn"]').value = String(deg(c.turn));
  }
  /** The kept place of the open cloud, from the active model. → words, or ''. */
  function lookUpCloud() {
    const h = host();
    if (!h || !cloud || !ST.pc?.has()) return '';
    const hit = findRecord(records(h), { name: cloud.name, size: cloud.size, hash: cloud.hash, kind: 'cloud' });
    let note = '';
    if (hit) {
      applyCloud(hit.record);
      cloud.by = hit.record.by;
      note = said(cloud.name, h.name, cloudMove().now, hit.changed);
    }
    cloud.base = cloudNow();
    mark(cloud, cloud.name, 'cloud');
    return note;
  }
  async function cloudOpened(file) {
    if (!ST.pc?.has()) return;
    if (!cloud || cloud.name !== file.name || cloud.size !== file.size) cloud = { name: file.name, size: file.size, hash: '' };
    try { cloud.hash = await fileHash(file); } catch (e) { cloud.hash = ''; }
    if (!ST.refC) { fillCloudForm(); return; }
    const note = lookUpCloud();
    fillCloudForm();
    if (note) status(note);
  }
  /** A model was opened while a cloud is shown. */
  function modelOpened() {
    if (!cloud || !ST.pc?.has() || !ST.refC) return;
    queueMicrotask(() => { const note = lookUpCloud(); fillCloudForm(); if (note) status(note); });
  }

  window.bimcraftPlaces = {
    placeOf: (mi) => { const m = models.find((x) => x.mi === mi); return m ? placeOf(m) : null; },
    records: () => records(),
    cloudPlace: () => (ST.pc?.has() ? cloudNow() : null),
    cloudMove: () => (ST.pc?.has() ? cloudMove() : null),
    picking: () => (picking ? picking.got.length : null),
    pick: (p) => { if (picking) { const B_ = B(); picking.take(apply4(B_, p[0], p[1], p[2])); } },   // a point in the first model's coordinates, as a click would give it
  };

  return { form, apply, onAdded, changed, beforeSave, mergeRecords, cloudOpened, modelOpened, placeOf, records, stopPick };
}
