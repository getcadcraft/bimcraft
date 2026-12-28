/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mass-options-ui.js: massing options kept side by side in the model (0.10 BK.44; mass-options.js has the model). It lives in the
 * Program panel (Room program to massing), under the options the program gives:
 *   Keep the selected option   the option picked above is kept as a building mass in the model (nothing is built yet)
 *   the list, by set           floors, footprint, gross floor area, volume; Make current, Rename, Develop (walls and floors), Remove
 *   Hide the options that are not current   (this browser only; the 3D view's own hide, nothing in the file)
 *   Add massing options from a file         an .ifc ModelCraft or CivilCraft wrote: its masses come in as options, ONE undo step
 * Every edit is one undo step and the model is drawn again after it (bimcraft.js rebuild); the site check (building lines, servitudes) follows the current option through Problems.
 * mountMassOptions(host): host = bimcraft.js designHost + { programUi }. Test hook: window.bimcraftMassOptions = { render, changed, sets }.
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { ModelWriter } from './model-write.js';
import { fmtArea, fmtVolMm3, fmtLen, parseLen, getDisplayUnits } from './model-units.js';
import { moveFace, pullBlock, pushRegion, faceCount, bodiesOf } from './mass-faces.js';   // 0.14 MW.594
import { reshapeOption, solidOf, optionBase, readOptionSets, addMassOption, addMassOptions, specOf, setCurrentOption, renameOption, removeMassOption, developOption, DEFAULT_SET } from './mass-options.js';
import { developMass } from './model-site-mass.js';
import { massDrag } from './mass-drag3d.js';   // MW.594: drag a face in the 3D view
import { massFacesPanel, orphanNote } from './mass-link-ui.js';   // 0.15 MW.694
import { massFree } from './mass-cage-ui.js';   // MW.1366: freeform masses
import { cageOfSolid } from './mass-cage.js';

const HIDE_KEY = 'bimcraft.massopt.hide';

export function mountMassOptions(host) {
  const anchor = host.root?.querySelector('[data-eg58]');
  if (!anchor) return null;
  const box = el('div', { className: 'bc-massopt', 'data-massopt': '' });
  anchor.after(box);
  const S = { sets: [], rename: '', hide: false, setName: '', faces: '', face: 'top', links: '' };
  try { S.hide = localStorage.getItem(HIDE_KEY) === '1'; } catch (e) { S.hide = false; }
  const ed = () => host.editor();
  const W = () => { const e = ed(); return e ? new ModelWriter(e.W, e.api, e.mid) : null; };
  const say = (err) => host.status(err.key ? t(err.key, err.fill || {}) : String(err.message || err), true);
  const sqm = (v) => fmtArea(v * 1e6, getDisplayUnits()), cum = (v) => fmtVolMm3(v * 1e9, getDisplayUnits());
  function read() { try { const w = W(); S.sets = w ? readOptionSets(w) : []; } catch (e) { S.sets = []; } }
  function run(o, label, done) {
    const e = ed();
    if (!e) { host.status(t('eg58.nomodel'), true); return false; }
    try { e.modelChange(o, { label, verb: t('massopt.verb') }); } catch (err) { say(err); return false; }
    // the model is drawn again (a mass came, went or became walls) and nothing stays picked; then the list and the words
    return Promise.resolve(host.afterEdit()).then(() => { if (done) host.status(done); render(); return true; });
  }
  // MW.594: one drag of a face = one reshape = one undo step
  const drag = massDrag({
    viewer: () => host.viewer?.(), place: (p) => host.place(p), keyBase: () => host.keyBase?.() || 0, status: (text, bad) => host.status(text, bad),
    baseOf: (o) => optionBase(W(), o), changed: () => { if (box.closest('details')?.open) render(); },
    commit: (o, solid, copy) => run(reshapeOption(o.guid, solid), t(copy ? 'massopt.faces.pulllabel' : 'massopt.faces.label', { name: o.option }), t('massopt.faces.done', { name: o.option })),
  });
  // MW.1366: freeform editing; each tool is one reshape = one undo step
  const freeEdit = massFree({
    viewer: () => host.viewer?.(), place: (p) => host.place(p), keyBase: () => host.keyBase?.() || 0, status: (text, bad) => host.status(text, bad),
    baseOf: (o) => optionBase(W(), o), changed: () => { if (box.closest('details')?.open) render(); },
    commit: (o, cage, what) => run(reshapeOption(o.guid, { cage }), t('massopt.free.label.' + what, { name: o.option }), t('massopt.free.done.' + what, { name: o.option })),
    figures: (guid, m) => {   // the option's row follows a drag
      const tr = box.querySelector(`[data-massopt-row="${CSS.escape(guid)}"]`), o = S.sets.flatMap((s) => s.options).find((x) => x.guid === guid);
      if (!tr || !o) return;
      const now = m || o, set = (attr, text) => { const td = tr.querySelector(`[${attr}]`); if (td) td.textContent = text; };
      set('data-massopt-floors', String(now.floors)); set('data-massopt-foot', sqm(now.footprint_m2)); set('data-massopt-gross', sqm(now.gross_m2)); set('data-massopt-volume', cum(now.volume_m3));
    },
  });
  const show3d = () => {
    const view = host.viewer?.();
    if (view && (!view.canvas.clientWidth || host.root.querySelector('[data-model-layout="plan"][aria-pressed="true"]'))) host.root.querySelector('[data-model-layout="split"]')?.click();
  };
  function editFree(o) {
    if (freeEdit.guid === o.guid) { freeEdit.stop(); return; }
    drag.stop();
    show3d();
    // the view may only now have its size
    requestAnimationFrame(() => { if (!freeEdit.start(o)) host.status(t('eg58.nomodel'), true); else host.status(t('massopt.free.on', { name: o.option })); });
  }
  /** Asks once: the mass keeps its shape but is no longer a block set by outline and height. */
  function askFreeform(name) {
    return new Promise((resolve) => {
      const dlg = el('dialog', { className: 'bc-dialog', 'data-massfree-ask': '', 'aria-label': t('massopt.free.ask.title') });
      let yes = false;
      const btn = (value, key, cls, attr) => el('button', { type: 'button', className: cls + ' btn-sm-cc', [attr]: '', onClick: () => { yes = value; dlg.close(); } }, t(key));
      const ok = btn(true, 'massopt.free.make', 'btn-plot', 'data-massfree-yes');
      dlg.append(el('h2', { className: 'bc-h' }, t('massopt.free.ask.title')), el('p', {}, t('massopt.free.ask.line', { name })), el('p', { className: 'bc-lib-actions' }, ok, btn(false, 'massopt.free.ask.cancel', 'btn-line', 'data-massfree-no')));
      dlg.addEventListener('keydown', (e) => e.stopPropagation());
      dlg.addEventListener('close', () => { dlg.remove(); resolve(yes); });
      document.body.append(dlg);
      dlg.showModal();
      ok.focus();
    });
  }
  async function makeFreeform(o) {
    if (!await askFreeform(o.option)) return;
    let cage;
    try { cage = cageOfSolid(solidOf(o)); } catch (e) { say(e); return; }
    if (!await run(reshapeOption(o.guid, { cage }), t('massopt.free.label.make', { name: o.option }), t('massopt.free.done.make', { name: o.option }))) return;
    read();
    const now = S.sets.flatMap((s) => s.options).find((x) => x.guid === o.guid);
    if (now?.cage) editFree(now);
  }
  function develop(o) {
    const op = o.cage ? developOption(o.guid) : o.storeys.length === o.floors ? developMass({ guid: o.guid }) : developOption(o.guid);
    const done = run(op, t('mass.develop.label', { name: o.option }), o.cage ? '' : t('massopt.developed', { name: o.option }));
    if (done && o.cage) done.then(() => host.status(t('massopt.free.developed', { name: o.option, ...op.info }) + (op.info.leaning ? ' ' + t('massopt.free.leaning', { n: op.info.leaning }) : '')));
  }
  function editIn3d(o) {
    freeEdit.stop();
    if (drag.guid === o.guid) { drag.stop(); return; }
    const view = host.viewer?.();
    // a plan on its own has no 3D view to drag in: show both
    // (the 3D canvas keeps its size under the plan, so the pressed layout button says it)
    if (view && (!view.canvas.clientWidth || host.root.querySelector('[data-model-layout="plan"][aria-pressed="true"]'))) host.root.querySelector('[data-model-layout="split"]')?.click();
    if (!drag.start(o)) { host.status(t('eg58.nomodel'), true); return; }
    host.status(t('massopt.drag.on', { name: o.option }));
  }
  /** The 3D view's own hide for the options that are not current (nothing in the file). */
  function applyHide() {
    const v = host.viewer?.(), kb = host.keyBase?.() || 0;
    if (!v?.vis) return;
    const all = S.sets.flatMap((s) => s.options), off = all.filter((o) => S.hide && !o.current && s2(o)).map((o) => kb + o.id), on = all.filter((o) => (!S.hide || o.current || !s2(o)) && o.guid !== freeEdit.guid).map((o) => kb + o.id);   // the mass being edited freeform stays hidden
    const n = v.vis.unhide(on) + v.vis.hide(off);
    if (n) v.applyVisibility?.();
  }
  // an option with nothing said about "current" in its set (an older file) is never hidden
  const s2 = (o) => S.sets.find((s) => s.options.includes(o))?.options.some((x) => x.current);
  function keep() {
    const P = host.programUi, o = P?.state?.result?.options.find((x) => x.key === P.state.pick);
    if (!o) { host.status(t('massopt.nopick'), true); return; }
    run(addMassOption({ set: S.setName || t('massopt.set.first'), name: o.name, pts: o.pts, floors: o.floors, floorHeight: o.floorHeight }), t('massopt.keep.label', { name: o.name }), t('massopt.kept', { name: o.name }));
  }
  async function fromFile(file) {
    const e = ed();
    if (!file || !e) { if (!e) host.status(t('eg58.nomodel'), true); return; }
    let specs = [];
    try {
      const mid = e.api.OpenModel(new Uint8Array(await file.arrayBuffer()), { COORDINATE_TO_ORIGIN: false });
      try { for (const s of readOptionSets(new ModelWriter(e.W, e.api, mid))) for (const o of s.options) specs.push(specOf(o, s.set === DEFAULT_SET ? file.name.replace(/\.ifc$/i, '') : s.set)); }
      finally { e.api.CloseModel(mid); }
    } catch (err) { host.status(t('massopt.file.bad', { file: file.name }), true); return; }
    if (!specs.length) { host.status(t('massopt.file.none', { file: file.name }), true); return; }
    run(addMassOptions(specs), t('massopt.file.label', { file: file.name }), t('massopt.file.done', { n: specs.length, file: file.name }));
  }
  /** 0.14 MW.594: push and pull the faces of the option by typed distances, and the button for dragging them in the 3D view. */
  function facesPanel(o) {
    if (o.cage) {
      return el('div', { className: 'bc-massopt-faces', 'data-massopt-facespanel': o.guid }, el('h4', { className: 'bc-massopt-set' }, t('massopt.free.title', { name: o.option })), el('p', { className: 'bc-muted' }, t('massopt.free.intro')),
        el('div', { className: 'bc-find-row' }, el('button', { type: 'button', className: freeEdit.guid === o.guid ? 'btn-plot btn-sm-cc' : 'btn-line btn-sm-cc', 'data-massfree-edit': '', 'aria-pressed': String(freeEdit.guid === o.guid), onClick: () => editFree(o) }, t('massopt.free.edit'))),
        freeEdit.guid === o.guid ? el('p', { className: 'bc-muted', 'data-massfree-how': '' }, t('massopt.free.how')) : '');
    }
    const solid = solidOf(o), main = bodiesOf(solid)[0], n = faceCount(main), U = getDisplayUnits();
    const inp = (attr, label, val) => { const i = el('input', { className: 'bc-input', value: val, ['data-massface-' + attr]: '', 'aria-label': label, size: 10 }); return el('label', { className: 'bc-4d-grouplabel' }, el('span', {}, label), i); };
    const sel = el('select', { className: 'bc-input', 'data-massface-face': '', 'aria-label': t('massopt.faces.face') }, ['top', 'bottom', ...Array.from({ length: n - 2 }, (_, i) => i)].map((f) => el('option', { value: String(f), selected: String(f) === String(S.face) }, f === 'top' ? t('massopt.faces.top') : f === 'bottom' ? t('massopt.faces.bottom') : t('massopt.faces.side', { n: f + 1 }))));
    sel.addEventListener('change', () => { S.face = sel.value; });
    const d = inp('dist', t('massopt.faces.dist'), fmtLen(1000, U)), u0 = inp('u0', t('massopt.faces.from'), fmtLen(0, U)), wd = inp('w', t('massopt.faces.width'), fmtLen(1000, U)), v1 = inp('h', t('massopt.faces.high'), '');
    const val = (box) => parseLen(box.querySelector('input').value, U);
    const face = () => (/^\d+$/.test(sel.value) ? Number(sel.value) : sel.value);
    const side = () => { const f = face(); if (typeof f !== 'number') throw Object.assign(new Error('model.err.massface.face'), { key: 'model.err.massface.face' }); return f; };
    const go = (make, label) => { try { const dist = val(d); if (!Number.isFinite(dist)) throw Object.assign(new Error('model.err.massface.dist'), { key: 'model.err.massface.dist' }); run(reshapeOption(o.guid, make(dist)), label, t('massopt.faces.done', { name: o.option })); } catch (err) { say(err); } };
    const keepRest = (p) => (solid.bodies ? { bodies: [p, ...solid.bodies.slice(1)] } : p);   // the pulled blocks stay
    const region = () => ({ u0: val(u0), u1: val(u0) + val(wd), v0: 0, v1: Number.isFinite(val(v1)) && v1.querySelector('input').value.trim() ? val(v1) : undefined });
    const btn = (attr, key, fn) => el('button', { type: 'button', className: 'btn-line btn-sm-cc', [attr]: '', onClick: fn }, t(key));
    return el('div', { className: 'bc-massopt-faces', 'data-massopt-facespanel': o.guid }, el('h4', { className: 'bc-massopt-set' }, t('massopt.faces.title', { name: o.option })), el('p', { className: 'bc-muted' }, t('massopt.faces.intro')),
      el('div', { className: 'bc-find-row' }, el('button', { type: 'button', className: drag.guid === o.guid ? 'btn-plot btn-sm-cc' : 'btn-line btn-sm-cc', 'data-massface-3d': '', 'aria-pressed': drag.guid === o.guid ? 'true' : 'false', onClick: () => editIn3d(o) }, t('massopt.drag.button'))),
      el('div', { className: 'bc-find-row' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-massfree-make': '', onClick: () => makeFreeform(o) }, t('massopt.free.make'))),
      drag.guid === o.guid ? el('p', { className: 'bc-muted', 'data-massface-3dhelp': '' }, t('massopt.drag.how')) : '',
      el('label', { className: 'bc-4d-grouplabel' }, el('span', {}, t('massopt.faces.face')), sel), d,
      el('div', { className: 'bc-find-row' }, btn('data-massface-move', 'massopt.faces.move', () => go((x) => keepRest(moveFace(solid.bodies ? solid.bodies[0] : solid, face(), x)), t('massopt.faces.label', { name: o.option })))),
      el('p', { className: 'bc-muted' }, t('massopt.faces.region')), u0, wd, v1,
      el('div', { className: 'bc-find-row' },
        btn('data-massface-pull', 'massopt.faces.pull', () => go((x) => { const s = side(), g = region(), r = pullBlock(solid.bodies ? solid.bodies[0] : solid, s, g, x); return solid.bodies ? { bodies: [...solid.bodies.slice(0, 1).map(() => r.bodies[0]), ...solid.bodies.slice(1), ...r.bodies.slice(1)] } : r; }, t('massopt.faces.pulllabel', { name: o.option }))),
        btn('data-massface-push', 'massopt.faces.push', () => go((x) => { const s = side(), g = region(); return keepRest(pushRegion(solid.bodies ? solid.bodies[0] : solid, s, g, Math.abs(x))); }, t('massopt.faces.pushlabel', { name: o.option })))));
  }
  function row(o) {
    const name = S.rename === o.guid
      ? (() => { const i = el('input', { className: 'bc-input', value: o.option, maxLength: 80, 'data-massopt-name': '', 'aria-label': t('massopt.rename') }); const go = () => { const v = i.value.trim(); S.rename = ''; if (v && v !== o.option) run(renameOption(o.guid, { name: v }), t('massopt.rename.label', { name: v })); else render(); }; i.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); go(); } else if (ev.key === 'Escape') { S.rename = ''; render(); } }); i.addEventListener('blur', go); setTimeout(() => i.focus(), 0); return i; })()
      : el('span', { 'data-massopt-option': '' }, o.option);
    const b = (key, attr, fn, cls = 'bc-linkbtn') => el('button', { type: 'button', className: cls, [attr]: '', onClick: fn }, t(key));
    return el('tr', { 'data-massopt-row': o.guid, className: o.current ? 'is-current' : '' },
      el('td', {}, name, o.current ? el('span', { className: 'bc-sub', 'data-massopt-current': '' }, ' ' + t('massopt.current')) : '', o.simplified ? el('span', { className: 'bc-sub', 'data-massopt-simplified': '' }, ' ' + t('massopt.simplified')) : ''),
      el('td', { 'data-massopt-floors': '' }, String(o.floors)), el('td', { 'data-massopt-foot': '' }, sqm(o.footprint_m2)), el('td', { 'data-massopt-gross': '' }, sqm(o.gross_m2)), el('td', { 'data-massopt-volume': '' }, cum(o.volume_m3)),
      el('td', { className: 'bc-massopt-acts' },
        !o.current ? b('massopt.makecurrent', 'data-massopt-make', () => run(setCurrentOption(o.guid), t('massopt.makecurrent.label', { name: o.option }))) : '',
        b('massopt.rename', 'data-massopt-rename', () => { S.rename = o.guid; render(); }),
        // a mass whose building has exactly its floors as storeys (a CivilCraft site study) is developed the 0.7 way; a kept option gets the levels it needs
        b('massopt.develop', 'data-massopt-develop', () => develop(o)),
        b(o.cage ? 'massopt.free.open' : 'massopt.faces', 'data-massopt-faces', () => { S.faces = S.faces === o.guid ? '' : o.guid; S.face = 'top'; render(); }),   // 0.14 MW.594
        b('massopt.free.duplicate', 'data-massopt-duplicate', () => { const s = S.sets.find((x) => x.options.includes(o)), name = t('massopt.free.copyname', { name: o.option }); run(addMassOption({ ...specOf(o, s.set), name, current: false }), t('massopt.free.duplicate.label', { name: o.option }), t('massopt.free.duplicated', { name })); }),   // MW.1366
        b('masslink.open', 'data-massopt-links', () => { S.links = S.links === o.guid ? '' : o.guid; render(); }),   // 0.15 MW.694
        b('appr.open.row', 'data-massopt-appraise', () => window.bimcraftAppraisal?.open('opt:' + o.guid)),   // 0.14 MW.132
        b('massopt.remove', 'data-massopt-remove', () => run(removeMassOption(o.guid), t('massopt.remove.label', { name: o.option })))));
  }
  function render() {
    read();
    drag.refresh(S.sets);
    freeEdit.refresh(S.sets);
    const kids = [el('h3', { className: 'bc-h bc-massopt-h' }, t('massopt.title')), el('p', { className: 'bc-muted' }, t('massopt.intro'))];
    const setIn = el('input', { className: 'bc-input', value: S.setName, placeholder: t('massopt.set.first'), maxLength: 80, 'data-massopt-set': '', 'aria-label': t('massopt.set') });
    setIn.addEventListener('input', () => { S.setName = setIn.value; });
    const file = el('input', { type: 'file', accept: '.ifc', hidden: true, 'data-massopt-file': '' });
    file.addEventListener('change', () => { const f = file.files?.[0]; file.value = ''; fromFile(f); });
    kids.push(el('label', { className: 'bc-4d-grouplabel' }, el('span', {}, t('massopt.set')), setIn),
      el('div', { className: 'bc-find-row' },
        el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-massopt-keep': '', onClick: keep }, t('massopt.keep')),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-massopt-add': '', onClick: () => file.click() }, t('massopt.file')), file));
    if (!S.sets.length) kids.push(el('p', { className: 'bc-muted', 'data-massopt-empty': '' }, t('massopt.none')));
    for (const s of S.sets) {
      kids.push(el('h4', { className: 'bc-massopt-set', 'data-massopt-setname': '' }, s.set === DEFAULT_SET ? t('massopt.set.default') : s.set, ' ', el('span', { className: 'bc-sub' }, t('massopt.count', { n: s.options.length }))));
      kids.push(el('div', { className: 'bc-massopt-scroll' }, el('table', { className: 'bc-massopt-table' },
        el('thead', {}, el('tr', {}, ...['option', 'floors', 'foot', 'gross', 'volume'].map((k) => el('th', { scope: 'col' }, t('massopt.col.' + k))), el('th', {}, ''))),
        el('tbody', {}, s.options.map((o) => row(o))))));
      for (const o of s.options) if (S.faces === o.guid) kids.push(facesPanel(o));
      for (const o of s.options) if (S.links === o.guid) kids.push(massFacesPanel({ writer: W, status: (x, bad) => host.status(x, bad), redraw: render, run: (op, label, done) => { const e = ed(); if (!e) return host.status(t('eg58.nomodel'), true); try { e.modelChange(op, { label, verb: t('massopt.verb') }); } catch (err) { return say(err); } Promise.resolve(host.afterEdit()).then(() => { render(); done(); }); } }, o.guid));
      if (!s.options.some((o) => o.current)) kids.push(el('p', { className: 'bc-muted' }, t('massopt.nocurrent')));
    }
    if (S.sets.some((s) => s.options.length > 1)) {
      const sw = el('input', { type: 'checkbox', 'data-massopt-hide': '' });
      sw.checked = S.hide;
      sw.addEventListener('change', () => { S.hide = sw.checked; try { localStorage.setItem(HIDE_KEY, S.hide ? '1' : '0'); } catch (e) { /* private window */ } applyHide(); });
      kids.push(el('label', { className: 'bc-check' }, sw, ' ' + t('massopt.hide')));
    }
    if (S.sets.length) kids.push(el('p', { className: 'bc-muted' }, t('massopt.note')));
    try { kids.push(orphanNote(W())); } catch (e) { /* no model */ }
    box.replaceChildren(...kids);
    applyHide();
  }
  // an edit, undo, redo or open elsewhere: the list follows while its section is open (bimcraft.js renderChanges calls changed())
  const changed = () => { window.bimcraftAppraisal?.changed(); if (box.closest('details')?.open) { try { render(); } catch (e) { /* nothing to show yet */ } } else { read(); drag.refresh(S.sets); freeEdit.refresh(S.sets); applyHide(); } };
  box.closest('details')?.addEventListener('toggle', (ev) => { if (ev.target.open) render(); });
  window.addEventListener('bimcraft-units', () => { if (box.closest('details')?.open) render(); });
  const api = { render, changed, sets: () => { read(); return S.sets; }, state: S, fromFile, drag, free: freeEdit,
    // MW.1366: the mass card in Properties uses the same two actions
    freeform: (guid) => { read(); const o = S.sets.flatMap((s) => s.options).find((x) => x.guid === guid); if (!o) return false; if (o.cage) editFree(o); else makeFreeform(o); return true; } };
  if (typeof window !== 'undefined') window.bimcraftMassOptions = api;
  return api;
}
