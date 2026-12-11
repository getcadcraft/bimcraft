/* SPDX-License-Identifier: Apache-2.0 */
/**
 * projecting-window-ui.js — the Projecting part of a window's Properties (0.14 MW.153): Kind (None, Box, Bay, Bow), how far it
 * stands out, the bay's side angle or the bow's panes, the seat, head, overhang and frame, and two read-outs (front width, glass
 * area). A figure that does not fit is refused in words with the one that would. mountProjecting(modelUi) adds an extension whose
 * `openingProps(window, kit)` mui-props.js calls for one picked window. The engine is projecting-window.js; the model is
 * model-openings.js (updateOpening with `project`); every change is one undo step (changeOpening).
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { fmtLen, fmtArea, isMetric } from './model-units.js';
import { onAdvice } from './draw-advice.js';
import { PROJECT_KINDS, PROJECT_DEFAULTS, LIMITS, refusal, fitProject, facets, glassArea } from './projecting-window.js';

const ANGLES = [30, 45, 60];

export function mountProjecting(modelUi) {
  let A = null, said = 0, pending = null, own = null;
  const U = () => A.units();
  const L = (mm) => fmtLen(mm, U());
  /** The refusal as a sentence in the project's units. */
  function words(no) {
    if (no.why === 'out') return t('proj.no.out', { min: L(no.min), max: L(Math.floor(no.max)) });
    if (no.why === 'front') return no.max ? t('proj.no.front', { front: L(LIMITS.front), max: L(Math.floor(no.max + 1e-6)) }) : t('proj.no.narrow');
    if (no.why === 'bow') return t('proj.no.bow', { max: L(Math.floor(no.max + 1e-6)) });
    if (no.why === 'angle' || no.why === 'panes') return t('proj.no.' + no.why, { min: no.min, max: no.max });
    if (no.why === 'frame') return t('proj.no.frame', { min: L(no.min), max: L(no.max) });
    return t('proj.no.side', { need: L(no.need) });
  }
  // a resize that cut a projection (or flattened it) says so in the status line once the model has been redrawn
  onAdvice((list) => {
    const a = list[list.length - 1];
    if (!a || a.n <= said || (a.code !== 'advice.opening.projcut' && a.code !== 'advice.opening.projgone')) return;
    said = a.n; pending = a;
  });
  const ext = {
    settled() {
      if (!pending) return;
      const a = pending; pending = null;
      A.host.status(a.code === 'advice.opening.projcut' ? t('proj.cut', { v: L(a.vars.v) }) : t('proj.gone'), true);
    },
    openingProps(o, kit) {
      if (o.kind !== 'window' || !A.S.data) return;   // a file opened without Draw has no drawn walls: no projecting part to offer
      const { rows, field, select } = kit;
      const wide = (attr, key, text) => rows.push(el('dt', { className: 'bc-mp-wide' }, ''), el('dd', { className: 'bc-mp-wide bc-sub', [attr]: key }, text));
      const head = () => rows.push(el('dt', { className: 'bc-mp-wide bc-mp-head', 'data-mp-proj-head': '' }, t('proj.title')), el('dd', { className: 'bc-mp-wide' }, ''));
      if (o.library) { head(); wide('data-mp-proj-why', 'library', t('proj.r.library')); return; }
      const wall = A.S.data.walls.find((x) => x.id === o.wall);
      if (wall?.bulge) { head(); wide('data-mp-proj-why', 'curved', t('proj.r.curved')); return; }
      const d = PROJECT_DEFAULTS(!isMetric(U()));
      const p = o.project ? fitProject(o.project, o).project : null;
      head();
      /** Check, then one undo step; a refusal is said and the field put back. */
      const run = (next, input) => {
        const no = next ? refusal(next, o) : null;
        if (no) { A.host.status(words(no), true); if (input) input.value = input.defaultValue; return false; }
        kit.run({ project: next });
        return true;
      };
      const kindSel = select([['none', t('proj.kind.none')], ...PROJECT_KINDS.map((k) => [k, t('proj.kind.' + k)])], p ? p.kind : 'none', 'data-mp-proj-kind', (v) => {
        own = null;
        if (v === 'none') { kit.run({ project: null }); return; }
        // a new kind starts from our figures for it, cut to what this window has room for; the boards and frame are kept
        const keep = p ? { seat: p.seat, seatIn: p.seatIn, head: p.head, over: p.over, frame: p.frame, glass: p.glass } : { seat: d.seat, seatIn: d.seatIn, head: d.head, over: d.over, frame: d.frame, glass: d.glass };
        const want = { kind: v, ...d[v], ...keep };
        const fit = fitProject(want, o);
        if (!fit.project) { A.host.status(words(refusal(want, o)), true); kindSel.value = p ? p.kind : 'none'; return; }
        kit.run({ project: fit.project });
        if (fit.cut) A.host.status(t('proj.cut', { v: L(fit.project.out) }), true);
      });
      field(t('proj.kind'), kindSel);
      if (!p) return;
      /** A length field: the project's units, refused in words. */
      const len = (key, allowZero = false) => {
        const i = kit.lenInput(p[key], 'data-mp-proj-' + key.toLowerCase(), (mm) => {
          const next = { ...p, [key]: mm };
          const lim = { seat: LIMITS.seat, seatIn: LIMITS.seatIn, head: LIMITS.head, over: LIMITS.over }[key];
          if (lim && !(mm >= lim[0] - 1e-6 && mm <= lim[1] + 1e-6)) { A.host.status(t('proj.no.out', { min: L(lim[0]), max: L(lim[1]) }), true); i.value = i.defaultValue; return; }
          run(next, i);
        }, { allowZero });
        field(t('proj.f.' + key), i);
      };
      const num = (value, attr, apply) => {
        const i = el('input', { type: 'text', className: 'bc-input bc-num', size: 5, value: String(value), [attr]: '' });
        i.addEventListener('change', () => { const v = Number(String(i.value).replace(',', '.')); if (i.value.trim() === '' || !Number.isFinite(v)) { A.host.status(t('model.err.length'), true); i.value = i.defaultValue; return; } apply(v, i); });
        i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); i.blur(); } if (e.key === 'Escape') { i.value = i.defaultValue; i.blur(); } });
        return i;
      };
      len('out');
      if (p.kind === 'bay') {
        const typed = own === o.guid || !ANGLES.includes(p.angle);
        const sel = select([...ANGLES.map((a) => [String(a), a + '°']), ['own', t('proj.angle.own')]], typed ? 'own' : String(p.angle), 'data-mp-proj-angle', (v) => {
          if (v === 'own') { own = o.guid; showOwn(); return; }
          own = null;
          if (!run({ ...p, angle: Number(v) })) sel.value = typed ? 'own' : String(p.angle);
        });
        field(t('proj.f.angle'), sel);
        const ownInput = num(p.angle, 'data-mp-proj-angleown', (v, i) => run({ ...p, angle: v }, i));
        const ownRow = [el('dt', { hidden: !typed }, t('proj.f.angleOwn')), el('dd', { hidden: !typed }, ownInput)];
        rows.push(...ownRow);
        function showOwn() { for (const n of ownRow) n.hidden = false; ownInput.focus(); }
      }
      if (p.kind === 'bow') field(t('proj.f.panes'), num(p.panes, 'data-mp-proj-panes', (v, i) => run({ ...p, panes: v }, i)));
      len('seat'); len('seatIn', true); len('head'); len('over', true); len('frame');
      if (p.kind === 'bay') wide('data-mp-proj-read', 'front', t('proj.r.front', { v: L(facets(p, o)[1].length) }));
      wide('data-mp-proj-read', 'glass', t('proj.r.glass', { v: fmtArea(glassArea(p, o), U()) }));
      wide('data-mp-proj-note', '', t('proj.note'));
    },
  };
  A = modelUi.extend(ext);
  return { ext };
}
