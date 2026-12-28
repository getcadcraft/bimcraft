/* SPDX-License-Identifier: Apache-2.0 */
/**
 * snap-settings-ui.js — Settings › BimCraft › Snapping, Settings › Global › Snapping, and the plan bar's SNAP / ORTHO / OBJ / TRACK switches (0.12.2 FX.718).
 *
 *   One record per app (localStorage bimcraft.snap) and one for the Studio (localStorage cc-snap-studio, the same origin, so every app can read it).
 *   The app's rows each say "Use the Studio setting" or hold the app's own value; snap-core.js effective() works out what is in force and
 *   setCurrent() hands it to snapPoint() (model-tools.js), so every tool snaps by the same list and the same switches.
 *   Settings › BimCraft › Snapping: settings.inc [data-snap-settings] (the markup is printed by PHP; this fills and reads it).
 *   Settings › Global › Snapping: a fieldset this module adds to the Global pane (lab BimCraft only; no shell file changes). Another app takes the
 *     same default by reading `cc-snap-studio` (snap-core.js cleanStudio) and adding its own rows.
 *   Plan bar: [data-model-snap] (angle and length steps), [data-model-ortho], [data-model-osnap] (object snaps; [data-model-osnap-menu] lists the kinds),
 *     [data-model-otrack] (model-ui.js owns it). Keys: F3 object snaps, F8 ortho (input-bimcraft.js); F11 tracking is model-ui.js'.
 */
import { SNAP_KINDS, KIND_IDS, ANGLE_STEPS, DEFAULT_ANGLE, effective, setCurrent, cleanApp, cleanStudio, appDefaults, studioDefaults, parseAngle, store } from './snap-core.js';
import { fmtLen, parseLen } from './model-units.js';

const WHAT = ['coreFace', 'coreCenter', 'location', 'layer', 'faceMid'];

export function mountSnapSettings(modelUi, { t, status }) {
  const labelMap = () => (eff.labels ? Object.fromEntries([...KIND_IDS.map((k) => [k, t('snap.label.' + k)]), ...WHAT.map((w) => ['what:' + w, t('snap.label.' + w)])]) : null);   // MW.1711: the Wall tool's line names
  // the plan view is made when a model opens (and again later): hand it the kind names at each redraw
  const A = modelUi.extend({
    overlay: () => { const pv = A?.pv?.(); if (pv) pv.snapLabels = labelMap(); },
    // F3 object snaps, F8 ortho over the plan (the app's own keys, as F11 is for tracking; the menu styles carry the same keys through input-bimcraft.js)
    key: (e) => {
      if ((e.key !== 'F3' && e.key !== 'F8') || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !A.S.on) return false;
      (e.key === 'F3' ? btn('data-model-osnap') : btn('data-model-ortho'))?.click();
      return true;
    },
  });
  const root = A.root, doc = root.ownerDocument || document;
  const appStore = store(globalThis.localStorage, 'bimcraft.snap'), studioStore = store(globalThis.localStorage, 'cc-snap-studio');
  let app = cleanApp(appStore.get()), studio = cleanStudio(studioStore.get());
  const form = () => doc.querySelector('[data-snap-settings]');
  const redraw = () => { try { if (A.pv() && A.S.on) A.drawOverlay(); } catch { /* the plan is not up */ } };
  const kindName = (id) => t('snap.kind.' + id);
  const onOff = (v) => t(v ? 'snap.set.on' : 'snap.set.off');
  const angleText = (v) => (v > 0 ? v + '°' : t('snap.set.off'));
  let eff = effective(app, studio);

  // ---------------------------------------------------------------- applying
  function apply({ persist = true } = {}) {
    eff = setCurrent(effective(app, studio));
    const pv = A.pv();
    if (pv) pv.snapLabels = labelMap();
    syncBar(); syncForm(); syncStudio();
    if (persist) { appStore.set(app); }
    redraw();
  }
  const setApp = (patch, say) => { app = cleanApp({ ...app, ...patch, kinds: { ...app.kinds, ...(patch.kinds || {}) } }); apply(); if (say) status?.(say); };
  const setStudio = (patch) => { studio = cleanStudio({ ...studio, ...patch, kinds: { ...studio.kinds, ...(patch.kinds || {}) } }); studioStore.set(studio); apply({ persist: false }); };

  // ---------------------------------------------------------------- the plan bar
  const btn = (n) => root.querySelector('[' + n + ']');
  function syncBar() {
    const set = (sel, on) => btn(sel)?.setAttribute('aria-pressed', String(!!on));
    set('data-model-snap', eff.steps); set('data-model-ortho', eff.ortho); set('data-model-osnap', eff.obj);
    const sb = btn('data-model-snap'); if (sb) sb.dataset.snapNow = (eff.steps ? angleText(eff.angle) : t('snap.set.off')) + ' ' + (eff.length === 'auto' ? '' : eff.length > 0 ? fmtLen(eff.length, A.units()) : '');
  }
  btn('data-model-snap')?.addEventListener('click', () => setApp({ steps: !app.steps }, t(app.steps ? 'snap.say.steps.off' : 'snap.say.steps.on', { angle: angleText(eff.angle) })));
  btn('data-model-ortho')?.addEventListener('click', () => setApp({ ortho: !app.ortho }, t(app.ortho ? 'snap.say.ortho.off' : 'snap.say.ortho.on')));
  btn('data-model-osnap')?.addEventListener('click', () => setApp({ obj: !app.obj }, t(app.obj ? 'snap.say.obj.off' : 'snap.say.obj.on')));
  const trackBtn = btn('data-model-otrack');
  // Start with tracking on: the Studio's (or this app's) default, applied when the plan starts
  if (eff.track) window.bimcraftTrack?.set(true);

  // the kinds menu beside OBJ: each kind ticked or not (this app's own row; "Use the Studio setting" is changed in Settings)
  let menu = null;
  function closeMenu() { if (menu) { menu.remove(); menu = null; doc.removeEventListener('pointerdown', outside, true); doc.removeEventListener('keydown', esc, true); } }
  const outside = (e) => { if (menu && !menu.contains(e.target) && !e.target.closest('[data-model-osnap-menu]')) closeMenu(); };
  const esc = (e) => { if (e.key === 'Escape') { closeMenu(); e.stopPropagation(); } };
  function openMenu(anchor) {
    closeMenu();
    menu = doc.createElement('div'); menu.className = 'bc-snap-menu'; menu.setAttribute('role', 'menu'); menu.setAttribute('data-snap-menu', '');
    const head = doc.createElement('p'); head.className = 'bc-snap-menu-head'; head.textContent = t('snap.menu.head'); menu.append(head);
    for (const k of SNAP_KINDS) {
      const lab = doc.createElement('label'); lab.className = 'bc-snap-menu-row'; lab.setAttribute('role', 'menuitemcheckbox');
      const cb = doc.createElement('input'); cb.type = 'checkbox'; cb.checked = !!eff.kinds[k.id]; cb.setAttribute('data-snap-menu-kind', k.id);
      cb.addEventListener('change', () => setApp({ kinds: { [k.id]: cb.checked } }));
      lab.append(cb, doc.createTextNode(' ' + kindName(k.id)));
      menu.append(lab);
    }
    const more = doc.createElement('button'); more.type = 'button'; more.className = 'btn-line btn-sm-cc'; more.textContent = t('snap.menu.settings');
    more.addEventListener('click', () => { closeMenu(); doc.querySelector('[data-settings-open]')?.click(); setTimeout(() => form() && doc.querySelector('[data-app-settings]')?.ccShowSetting?.(form()), 50); });
    menu.append(more);
    doc.body.append(menu);
    const r = anchor.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight;
    menu.style.left = Math.max(4, Math.min(innerWidth - w - 4, r.right - w)) + 'px';
    menu.style.top = Math.max(4, Math.min(innerHeight - h - 4, r.bottom + 4)) + 'px';
    doc.addEventListener('pointerdown', outside, true); doc.addEventListener('keydown', esc, true);
  }
  btn('data-model-osnap-menu')?.addEventListener('click', (e) => { e.stopPropagation(); menu ? closeMenu() : openMenu(e.currentTarget); });
  btn('data-model-osnap')?.addEventListener('contextmenu', (e) => { e.preventDefault(); openMenu(e.currentTarget); });

  // ---------------------------------------------------------------- Settings › BimCraft › Snapping
  const $ = (s, r) => (r || form())?.querySelector(s);
  function syncForm() {
    const f = form(); if (!f) return;
    for (const k of KIND_IDS) {
      const sel = $('[data-snap-kind="' + k + '"]'); if (!sel) continue;
      const first = sel.querySelector('option[value="studio"]'); if (first) first.textContent = t('snap.set.studio', { value: onOff(studio.kinds[k]).toLowerCase() });
      sel.value = app.kinds[k] === 'studio' ? 'studio' : app.kinds[k] ? 'on' : 'off';
    }
    const as = $('[data-snap-angle]'), ac = $('[data-snap-angle-custom]');
    if (as) {
      const first = as.querySelector('option[value="studio"]'); if (first) first.textContent = t('snap.set.studio', { value: angleText(studio.angle).toLowerCase() });
      const std = ANGLE_STEPS.includes(app.angle);
      as.value = app.angle === 'studio' ? 'studio' : std ? String(app.angle) : 'custom';
      if (ac) { ac.hidden = as.value !== 'custom'; if (as.value === 'custom' && doc.activeElement !== ac) ac.value = String(app.angle); }
    }
    const ts = $('[data-snap-track]');
    if (ts) { const first = ts.querySelector('option[value="studio"]'); if (first) first.textContent = t('snap.set.studio', { value: onOff(studio.track).toLowerCase() }); ts.value = app.track === 'studio' ? 'studio' : app.track ? 'on' : 'off'; }
    const ls = $('[data-snap-length]'), lc = $('[data-snap-length-custom]');
    if (ls) {
      ls.value = app.length === 'auto' ? 'auto' : app.length === 0 ? 'off' : 'custom';
      if (lc) { lc.hidden = ls.value !== 'custom'; if (ls.value === 'custom' && doc.activeElement !== lc) lc.value = fmtLen(app.length, A.units()); }
    }
    for (const [attr, key] of [['data-snap-obj', 'obj'], ['data-snap-steps', 'steps'], ['data-snap-ortho', 'ortho'], ['data-snap-labels', 'labels']]) { const c = $('[' + attr + ']'); if (c) c.checked = !!app[key]; }
    const rc = $('[data-snap-reach]'); if (rc && doc.activeElement !== rc) rc.value = fmtLen(app.reach, A.units());   // 0.14 MW.447
  }
  function bindForm() {
    const f = form(); if (!f || f.dataset.snapBound) return; f.dataset.snapBound = '1';
    for (const k of KIND_IDS) $('[data-snap-kind="' + k + '"]')?.addEventListener('change', (e) => setApp({ kinds: { [k]: e.target.value === 'studio' ? 'studio' : e.target.value === 'on' } }));
    const as = $('[data-snap-angle]'), ac = $('[data-snap-angle-custom]');
    as?.addEventListener('change', () => { if (as.value === 'custom') { if (ac) { ac.hidden = false; ac.focus(); } } else setApp({ angle: as.value === 'studio' ? 'studio' : Number(as.value) }); });
    ac?.addEventListener('change', () => { const v = parseAngle(ac.value); if (v === null) { status?.(t('snap.err.angle'), true); syncForm(); } else setApp({ angle: v }); });
    $('[data-snap-track]')?.addEventListener('change', (e) => setApp({ track: e.target.value === 'studio' ? 'studio' : e.target.value === 'on' }));
    const ls = $('[data-snap-length]'), lc = $('[data-snap-length-custom]');
    ls?.addEventListener('change', () => { if (ls.value === 'custom') { if (lc) { lc.hidden = false; lc.focus(); } } else setApp({ length: ls.value === 'auto' ? 'auto' : 0 }); });
    lc?.addEventListener('change', () => { const mm = parseLen(lc.value, A.units()); if (!Number.isFinite(mm) || mm <= 0) { status?.(t('snap.err.length'), true); syncForm(); } else setApp({ length: mm }); });
    for (const [attr, key] of [['data-snap-obj', 'obj'], ['data-snap-steps', 'steps'], ['data-snap-ortho', 'ortho'], ['data-snap-labels', 'labels']]) $('[' + attr + ']')?.addEventListener('change', (e) => setApp({ [key]: e.target.checked }));
    // 0.14 MW.447: how far a block's connector pulls an item being placed or moved (0 = off). A zero is typed as 0 whatever the unit.
    const rc = $('[data-snap-reach]');
    rc?.addEventListener('change', () => {
      const raw = String(rc.value).trim(), mm = /^0+([.,]0*)?$/.test(raw) ? 0 : parseLen(raw, A.units());
      if (!Number.isFinite(mm) || mm < 0 || mm > 100000) { status?.(t('snap.err.reach'), true); syncForm(); } else setApp({ reach: mm }, t(mm > 0 ? 'snap.say.reach' : 'snap.say.reach.off', { reach: fmtLen(mm, A.units()) }));
    });
    // Reset (the dialog's own button): this app's rows go back to "Use the Studio setting"; the Studio's own record is left as it is
    doc.querySelector('[data-app-settings]')?.addEventListener('cc-settings-reset', () => { app = appDefaults(); apply(); });
  }

  // ---------------------------------------------------------------- Settings › Global › Snapping (the Studio's defaults)
  let gfs = null;
  function buildStudio() {
    const pane = doc.querySelector('[data-settings-pane="general"]');
    if (!pane || pane.querySelector('[data-snap-studio]')) return;
    gfs = doc.createElement('fieldset'); gfs.className = 'shell-set'; gfs.setAttribute('data-snap-studio', ''); gfs.setAttribute('data-sec-group', 'input');
    const lg = doc.createElement('legend'); lg.textContent = t('snap.studio.legend'); gfs.append(lg);
    const p0 = doc.createElement('p'); p0.className = 'shell-hint-text'; p0.textContent = t('snap.studio.lede'); gfs.append(p0);
    for (const k of SNAP_KINDS) {
      const l = doc.createElement('label'); l.className = 'shell-check';
      const cb = doc.createElement('input'); cb.type = 'checkbox'; cb.setAttribute('data-snap-studio-kind', k.id);
      cb.addEventListener('change', () => setStudio({ kinds: { [k.id]: cb.checked } }));
      l.append(cb, doc.createTextNode(' ' + kindName(k.id)));
      const h = doc.createElement('p'); h.className = 'shell-hint-text'; h.textContent = t('snap.kind.' + k.id + '.hint');
      gfs.append(l, h);
    }
    const row = doc.createElement('div'); row.className = 'shell-row';
    const al = doc.createElement('label'); al.textContent = t('snap.angle'); al.setAttribute('for', 'snap-studio-angle');
    const as = doc.createElement('select'); as.id = 'snap-studio-angle'; as.className = 'select-cc'; as.setAttribute('data-snap-studio-angle', '');
    for (const v of ANGLE_STEPS) { const o = doc.createElement('option'); o.value = String(v); o.textContent = angleText(v); as.append(o); }
    const oc = doc.createElement('option'); oc.value = 'custom'; oc.textContent = t('snap.set.custom'); as.append(oc);
    const ac = doc.createElement('input'); ac.type = 'text'; ac.className = 'bc-input'; ac.size = 6; ac.hidden = true; ac.setAttribute('data-snap-studio-angle-custom', ''); ac.setAttribute('aria-label', t('snap.angle.custom'));
    as.addEventListener('change', () => { if (as.value === 'custom') { ac.hidden = false; ac.focus(); } else setStudio({ angle: Number(as.value) }); });
    ac.addEventListener('change', () => { const v = parseAngle(ac.value); if (v === null) status?.(t('snap.err.angle'), true); else setStudio({ angle: v }); });
    row.append(al, as, ac);
    const ah = doc.createElement('p'); ah.className = 'shell-hint-text'; ah.textContent = t('snap.angle.hint');
    const tl = doc.createElement('label'); tl.className = 'shell-check';
    const tc = doc.createElement('input'); tc.type = 'checkbox'; tc.setAttribute('data-snap-studio-track', ''); tc.addEventListener('change', () => setStudio({ track: tc.checked }));
    tl.append(tc, doc.createTextNode(' ' + t('snap.track')));
    const th = doc.createElement('p'); th.className = 'shell-hint-text'; th.textContent = t('snap.track.hint');
    gfs.append(row, ah, tl, th);
    pane.append(gfs);
    syncStudio();
  }
  function syncStudio() {
    if (!gfs) return;
    for (const k of KIND_IDS) { const c = gfs.querySelector('[data-snap-studio-kind="' + k + '"]'); if (c) c.checked = !!studio.kinds[k]; }
    const as = gfs.querySelector('[data-snap-studio-angle]'), ac = gfs.querySelector('[data-snap-studio-angle-custom]');
    if (as) { const std = ANGLE_STEPS.includes(studio.angle); as.value = std ? String(studio.angle) : 'custom'; ac.hidden = std; if (!std && doc.activeElement !== ac) ac.value = String(studio.angle); }
    const tc = gfs.querySelector('[data-snap-studio-track]'); if (tc) tc.checked = !!studio.track;
  }

  // another tab changed the Studio's (or this app's) record
  globalThis.addEventListener?.('storage', (e) => {
    if (e.key === 'cc-snap-studio') { studio = cleanStudio(studioStore.get()); apply({ persist: false }); }
    else if (e.key === 'bimcraft.snap') { app = cleanApp(appStore.get()); apply({ persist: false }); }
  });

  bindForm(); buildStudio(); apply({ persist: false });
  // the dialog's markup may arrive after this runs (it does not today): bind again when it opens
  doc.querySelector('[data-settings-open]')?.addEventListener('click', () => { bindForm(); buildStudio(); syncForm(); syncStudio(); });
  return { get: () => eff, app: () => app, studio: () => studio, setApp, setStudio, apply, openMenu };
}
