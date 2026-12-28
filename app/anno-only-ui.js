/* SPDX-License-Identifier: Apache-2.0 */
/**
 * anno-only-ui.js (MW.77): the Annotations only control next to the view's kind: Off / Model faded / Model hidden, and which kind of
 * annotation stays; the banner on the plan with Switch off; Shift + drag takes the annotations in a box; the question when the view is printed.
 * The state is anno-only.js's (session only, per open view): nothing here writes to the file.
 * With a section or elevation open the same control and banner are that view's (elev-edit-ui.js draws it and takes its Shift-drag box).
 *
 *   mountAnnoOnly(modelUi) → { sync() }
 */
import { hidePrivate, setHidePrivate, printMine, setPrintMine } from './party-private.js';   // MW.1639
import { tw } from './party-words.js';
import { turnScene, pageRect } from './plan-turn.js';   // MW.246
import { annoState, setAnnoState, ANNO_MODES, ANNO_KINDS } from './anno-only.js';

const CSS = '.bc-ao{display:inline-flex;gap:.35rem;align-items:center;margin-inline-start:.5rem}.bc-ao{flex-wrap:wrap}.bc-ao select{min-width:9.5rem}'
  + '.bc-ao-banner{position:absolute;bottom:3.2rem;left:50%;transform:translateX(-50%);z-index:5;display:flex;gap:.6rem;align-items:center;padding:.3rem .7rem;border-radius:6px;background:var(--surface,#fff);border:1px solid var(--action,#2563eb);color:var(--ink,#111);font-size:.85rem;box-shadow:0 1px 4px rgba(0,0,0,.2)}'
  + '.bc-ev-host>.bc-ao-banner{position:static;transform:none;align-self:center}'   // a section or elevation: a row of its own over the drawing, covering nothing
  + '.bc-ao-banner[hidden]{display:none}.bc-ao-rub{position:fixed;z-index:6;border:1px dashed var(--action,#2563eb);background:rgba(37,99,235,.08);pointer-events:none}';

export function mountAnnoOnly(modelUi) {
  if (typeof document !== 'undefined' && !document.getElementById('bc-ao-css')) { const st = document.createElement('style'); st.id = 'bc-ao-css'; st.textContent = CSS; document.head.append(st); }
  let A = null, bar = null, banner = null, modeSel = null, kindSel = null, leftBox = null, leftNote = null, bannerText = null, wired = false, queued = false;
  const t = (k, v) => A.t('ao.' + k, v);
  const el = (tag, attrs = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === 'className') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2).toLowerCase(), v); else n.setAttribute(k, v === true ? '' : v); } n.append(...kids.filter((x) => x != null)); return n; };
  // one control, one state per view: the section or elevation shown over the plan pane when there is one, else the plan
  const viewKeyNow = () => { const k = A.ask('elevationKey'); return k && /^(elevation|section):/.test(k) ? k : null; };
  const key = () => viewKeyNow() || A.annoKey();
  const leavesOut = () => [...(A.viewRange()?.hiddenClasses || [])].some((c) => c.toLowerCase() === 'ifcannotation');
  const apply = (patch) => { setAnnoState(key(), patch); if (viewKeyNow()) A.ask('elevationRedraw'); else A.rangeChanged(); sync(); };

  function build() {
    const sel = A.root.querySelector('[data-model-viewkind]');
    if (!sel) return false;
    modeSel = el('select', { className: 'select-cc', 'data-ao-mode': '', 'aria-label': t('label') }, ...ANNO_MODES.map((m) => el('option', { value: m }, t('mode.' + m))));
    kindSel = el('select', { className: 'select-cc', 'data-ao-kind': '', 'aria-label': t('kind') }, ...ANNO_KINDS.map((k) => el('option', { value: k }, t('kind.' + k))));
    modeSel.addEventListener('change', () => apply({ mode: modeSel.value }));
    kindSel.addEventListener('change', () => apply({ kind: kindSel.value }));
    bar = el('span', { className: 'bc-ao', 'data-ao-bar': '' }, el('span', { className: 'bc-muted' }, t('label')), modeSel, kindSel);
    const tick = (key, value, set, title = '') => { const c = el('input', { type: 'checkbox', ['data-party-' + key]: '' }); c.checked = value; c.addEventListener('change', () => { set(c.checked); A.rangeChanged(); }); return el('label', { title }, c, ' ' + tw('party.' + key)); };
    bar.append(tick('hide', hidePrivate(), setHidePrivate), tick('print', printMine(), setPrintMine, tw('party.print.title')));   // MW.1639
    const host = sel.closest('label') || sel;
    const after = A.root.querySelector('[data-co-chip]') || host;
    after.after(bar);
    return true;
  }
  function buildBanner() {
    const cv = viewKeyNow() ? A.root.querySelector('[data-ev-dialog]') : A.pv()?.canvas?.parentElement;
    if (!cv) return;
    if (banner?.isConnected && banner.parentElement === cv) return;
    banner?.remove();
    bannerText = el('strong', {});
    leftNote = el('span', { className: 'bc-muted', 'data-ao-leftnote': '' });
    leftBox = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ao-showleft': '' }, t('showleft'));
    leftBox.addEventListener('click', () => apply({ leftOut: true }));
    const off = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-ao-off': '' }, t('switchoff'));
    off.addEventListener('click', () => apply({ mode: 'off' }));
    banner = el('div', { className: 'bc-ao-banner', role: 'status', 'data-ao-banner': '', hidden: true }, bannerText, leftNote, leftBox, off);
    if (getComputedStyle(cv).position === 'static') cv.style.position = 'relative';
    const stage = viewKeyNow() ? cv.querySelector('.bc-ev-stage') : null;
    if (stage) stage.before(banner); else cv.append(banner);
  }
  function sync() {
    queued = false;
    if (!A?.S) return;
    if (!bar?.isConnected && !build()) return;
    buildBanner();
    const st = A.S.on ? annoState(key()) : annoState(null);
    modeSel.value = st.mode; kindSel.value = st.kind; kindSel.disabled = st.mode === 'off';
    if (!banner) return;
    banner.hidden = st.mode === 'off';
    if (st.mode === 'off') return;
    bannerText.textContent = t('banner');
    const left = !viewKeyNow() && leavesOut();
    leftNote.textContent = left ? t('leftout') : (st.leftOut && !viewKeyNow() ? t('leftout.shown') : '');
    leftBox.hidden = !left;
    banner.dataset.aoMode = st.mode; banner.dataset.aoKind = st.kind;
  }
  const later = () => { if (queued) return; queued = true; queueMicrotask(sync); };

  // Shift + drag: the annotations in a box (the plan has no other box select; a plain drag pans)
  function wire() {
    const cv = A.pv()?.canvas;
    if (!cv || wired) return;
    wired = true;
    cv.addEventListener('pointerdown', (e) => {
      if (!e.shiftKey || e.button !== 0 || A.S.tool !== 'select' || annoState(A.annoKey()).mode === 'off') return;
      e.stopImmediatePropagation(); e.preventDefault();
      const x0 = e.clientX, y0 = e.clientY, rub = el('div', { className: 'bc-ao-rub', 'data-ao-rubber': '' });
      document.body.append(rub);
      const draw = (ev) => { const l = Math.min(x0, ev.clientX), tp = Math.min(y0, ev.clientY); Object.assign(rub.style, { left: l + 'px', top: tp + 'px', width: Math.abs(ev.clientX - x0) + 'px', height: Math.abs(ev.clientY - y0) + 'px' }); };
      const move = (ev) => draw(ev);
      const up = (ev) => {
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); rub.remove();
        const a = A.pv().toPlan(x0, y0), b = A.pv().toPlan(ev.clientX, ev.clientY), T = A.pv().turn || 0;
        const keys = keysIn(turnScene({ ...A.pv().scene, turn: T }), pageRect(a, b, T));   // MW.246: the box is square to the page
        A.host.select(keys);
        A.host.status(t('boxed', { n: keys.length }));
      };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    }, true);
  }
  /** Keys of the annotations with a point inside the box [x0, y0, x1, y1] (plan mm): drawn dimensions, notes and spot levels; the wall and grid dimensions are the model's own. */
  function keysIn(scene, [x0, y0, x1, y1]) {
    const inside = (p) => p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1;
    const out = new Set();
    for (const a of scene.annos || []) if (a.key && (a.pick || []).some((s) => inside([s[0], s[1]]) || inside([s[2], s[3]]) || inside([(s[0] + s[2]) / 2, (s[1] + s[3]) / 2]))) out.add(a.key);
    for (const d of scene.dims || []) if (d.anno && d.key && d.a && d.b && (inside(d.a) || inside(d.b))) out.add(d.key);
    return [...out];
  }

  /** The question for Print: as shown, or the full view. */
  function askPrint() {
    if (!A.S.on || annoState(A.annoKey()).mode === 'off') return undefined;   // Print draws the plan: its own state
    return new Promise((resolve) => {
      let answer = null;
      const as = (v) => () => { answer = v; dlg.close(); };
      const dlg = el('dialog', { className: 'bc-dialog', 'data-ao-print': '', 'aria-labelledby': 'bc-ao-ph' },
        el('h2', { className: 'bc-h', id: 'bc-ao-ph' }, t('print.title')), el('p', {}, t('print.body')),
        el('p', { className: 'bc-lib-actions' },
          el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-ao-print-shown': '', onClick: as('shown') }, t('print.shown')),
          el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ao-print-full': '', onClick: as('full') }, t('print.full')),
          el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ao-print-cancel': '', onClick: as(null) }, t('print.cancel'))));
      dlg.addEventListener('close', () => { dlg.remove(); resolve(answer); });
      A.root.append(dlg); dlg.showModal();
    });
  }

  A = modelUi.extend({
    scene() { later(); if (!wired) queueMicrotask(wire); },
    refresh() { later(); },
    annoPrintChoice: askPrint,
  });
  A.root.addEventListener('bc-elev-view', later);   // a section or elevation opened or closed: the control shows that view's state
  if (typeof window !== 'undefined') window.bimcraftAnnoOnly = { sync, keysIn, state: () => annoState(key()) };   // for tests
  return { sync };
}
