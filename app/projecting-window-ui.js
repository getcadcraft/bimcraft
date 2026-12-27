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
import { ModelWriter } from './model-write.js';
import { readPStyles, applyPStyle, styleUsers } from './projecting-styles.js';
import { saveProjectingStyle, applyProjectingStyle, updateProjectingStyle, renameProjectingStyle, deleteProjectingStyle } from './model-ops.js';   // 0.16 MW.1140

const ANGLES = [30, 45, 60];

export function mountProjecting(modelUi) {
  let A = null, said = 0, pending = null, own = null;
  const U = () => A.units();
  const L = (mm) => fmtLen(mm, U());
  const drawn = L;   // 0.13 MU.3: the drawing's units; L below is the window's own
  /** The refusal as a sentence in the project's units. */
  function words(no, F = drawn) {
    const L = F;
    if (no.why === 'out') return t('proj.no.out', { min: L(no.min), max: L(Math.floor(no.max)) });
    if (no.why === 'front') return no.max ? t('proj.no.front', { front: L(LIMITS.front), max: L(Math.floor(no.max + 1e-6)) }) : t('proj.no.narrow');
    if (no.why === 'bow') return t('proj.no.bow', { max: L(Math.floor(no.max + 1e-6)) });
    if (no.why === 'angle' || no.why === 'panes') return t('proj.no.' + no.why, { min: no.min, max: no.max });
    if (no.why === 'sill' || no.why === 'sillOut') return t('proj.no.' + no.why, { min: L(no.min), max: L(no.max) });
    if (no.why === 'frame') return t('proj.no.frame', { min: L(no.min), max: L(no.max) });
    return t('proj.no.side', { need: L(no.need) });
  }
  // a resize that cut a projection (or flattened it) says so in the status line once the model has been redrawn
  onAdvice((list) => {
    const a = list[list.length - 1];
    if (!a || a.n <= said || (a.code !== 'advice.opening.projcut' && a.code !== 'advice.opening.projgone')) return;
    said = a.n; pending = a;
  });
  /** A small dialog: a text box (`input` true) or a question, with the buttons given → the answer, or null when it is closed. */
  function ask(title, label, value, buttons, input = true) {
    return new Promise((resolve) => {
      let answer = null;
      const box = input ? el('input', { type: 'text', className: 'bc-input', size: 24, maxlength: 60, value, 'data-mp-pstyle-name': '', 'aria-label': label }) : null;
      const d = el('dialog', { className: 'bc-dialog', 'data-mp-pstyle-ask': '', 'aria-labelledby': 'bc-pstyle-qh' },
        el('h2', { className: 'bc-h', id: 'bc-pstyle-qh' }, title), box ? el('label', {}, el('span', {}, label), ' ', box) : el('p', {}, label),
        el('p', { className: 'bc-lib-actions' }, ...buttons.map(([key, text, primary]) => el('button', { type: 'button', className: (primary ? 'btn-plot' : 'btn-line') + ' btn-sm-cc', 'data-mp-pstyle-btn': key, onClick: () => { answer = { key, text: box ? box.value : '' }; d.close(); } }, text))));
      if (box) box.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); answer = { key: buttons[0][0], text: box.value }; d.close(); } });
      d.addEventListener('close', () => { d.remove(); resolve(answer); });
      A.root.append(d); d.showModal(); (box || d.querySelector('button')).focus();
    });
  }
  /** The project's saved projecting styles. */
  function pstyles() {
    const e = A.ed();
    if (!e) return [];
    try { return readPStyles(new ModelWriter(e.W, e.api, e.mid)); } catch (err) { console.error(err); return []; }
  }
  const failMsg = (err) => A.host.status(err?.key ? t(err.key) : String(err?.message || err), true);
  const go = (fn, label) => A.commit(fn, { label, verb: t('model.verb.changed'), onError: (e) => failMsg(e) });
  const nameOf = (o) => o.name || o.mark || t('pstyle.window');

  const ext = {
    settled() {
      if (!pending) return;
      const a = pending; pending = null;
      A.host.status(a.code === 'advice.opening.projcut' ? t('proj.cut', { v: L(a.vars.v) }) : t('proj.gone'), true);
    },
    openingProps(o, kit) {
      if (o.kind !== 'window' || !A.S.data) return;   // a file opened without Draw has no drawn walls: no projecting part to offer
      const { rows, field, select } = kit;
      const L = kit.len || drawn;   // 0.13 MU.3: the window's own units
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
        if (no) { A.host.status(words(no, L), true); if (input) input.value = input.defaultValue; return false; }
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
        if (!fit.project) { A.host.status(words(refusal(want, o), L), true); kindSel.value = p ? p.kind : 'none'; return; }
        kit.run({ project: fit.project });
        if (fit.cut) A.host.status(t('proj.cut', { v: L(fit.project.out) }), true);
      });
      field(t('proj.kind'), kindSel);
      if (!p) { if (pstyles().length) styleRows(o, null, field, select, kit); return; }   // MW.1140: a flat window can take a saved style too
      /** A length field: the project's units, refused in words. */
      const len = (key, allowZero = false) => {
        const i = kit.lenInput(p[key], 'data-mp-proj-' + key.toLowerCase(), (mm) => {
          const next = { ...p, [key]: mm };
          const lim = { seat: LIMITS.seat, seatIn: LIMITS.seatIn, head: LIMITS.head, over: LIMITS.over, sill: LIMITS.sill, sillOut: LIMITS.sillOut }[key];
          if (lim && !(key === 'sill' && mm === 0) && !(mm >= lim[0] - 1e-6 && mm <= lim[1] + 1e-6)) { A.host.status(t('proj.no.out', { min: L(lim[0]), max: L(lim[1]) }), true); i.value = i.defaultValue; return; }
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
      len('sill', true); len('sillOut', true);   // MW.1140
      styleRows(o, p, field, select, kit);
      if (p.kind === 'bay') wide('data-mp-proj-read', 'front', t('proj.r.front', { v: L(facets(p, o)[1].length) }));
      wide('data-mp-proj-read', 'glass', t('proj.r.glass', { v: fmtArea(glassArea(p, o), U()) }));
      wide('data-mp-proj-note', '', t('proj.note'));
    },
  };
  /** The Style row and its buttons: none and the names, Save as a style, Update, Rename, Delete (each one undo step). */
  function styleRows(o, p, field, select, kit) {
    const L = kit.len || drawn;   // MU.3
    const list = pstyles(), cur = p ? list.find((x) => x.id === p.style) || null : null;
    const sel = select([['', t('pstyle.none')], ...list.map((x) => [x.id, x.name])], cur ? cur.id : '', 'data-mp-pstyle', (v) => {
      if (!v) { if (p) kit.run({ project: { ...p, style: '' } }); return; }
      const st = list.find((x) => x.id === v), r = applyPStyle(st, o, null);
      if (!r.project) { A.host.status(t('pstyle.nofit', { name: st.name, why: r.why ? words(r.why, L) : '' }), true); sel.value = cur ? cur.id : ''; return; }
      go(applyProjectingStyle(o.guid, v), t('pstyle.label.apply', { name: st.name }));
      if (r.cut.length) A.host.status(t('pstyle.cut', { name: st.name, cut: r.cut.map((k, i) => t('pstyle.fig.' + k, { from: k === 'out' ? L(r.from[i]) : r.from[i], to: k === 'out' ? L(r.project[k]) : r.project[k] })).join('; ') }), true);
    });
    field(t('pstyle.row'), sel);
    if (!p) return;
    const btn = (key, label, fn, off = false) => { const b = el('button', { type: 'button', className: 'btn-line btn-sm-cc', ['data-mp-pstyle-' + key]: '' }, label); b.disabled = off; b.addEventListener('click', fn); return b; };
    const save = btn('save', t('pstyle.save'), async () => {
      const a = await ask(t('pstyle.save.title'), t('pstyle.name'), '', [['ok', t('pstyle.save.ok'), true], ['no', t('ostyle.cancel')]]);
      if (!a || a.key !== 'ok') return;
      go(saveProjectingStyle(o.guid, a.text), t('pstyle.label.save', { name: a.text }));
    });
    const update = btn('update', t('pstyle.update'), async () => {
      const others = styleUsers(cur.id, (A.S.data.openings || [])).filter((x) => x.guid !== o.guid);
      let also = false;
      if (others.length) {
        const a = await ask(t('pstyle.update.title'), t('pstyle.update.also', { n: others.length }), '', [['yes', t('pstyle.yes'), true], ['no', t('pstyle.no')], ['cancel', t('ostyle.cancel')]], false);
        if (!a || a.key === 'cancel') return;
        also = a.key === 'yes';
      }
      const left = also ? others.filter((x) => { const r = applyPStyle({ ...cur, figures: { ...p, style: undefined } }, x, null); return !r.project || r.cut.length; }) : [];
      go(updateProjectingStyle(cur.id, o.guid, also), t('pstyle.label.update', { name: cur.name }));
      if (left.length) A.host.status(t('pstyle.left', { names: left.map(nameOf).join(', ') }), true);
    }, !cur);
    const rename = btn('rename', t('pstyle.rename'), async () => {
      const a = await ask(t('pstyle.rename.title'), t('pstyle.name'), cur.name, [['ok', t('pstyle.rename.ok'), true], ['no', t('ostyle.cancel')]]);
      if (!a || a.key !== 'ok') return;
      go(renameProjectingStyle(cur.id, a.text), t('pstyle.label.rename', { name: a.text }));
    }, !cur);
    const del = btn('delete', t('pstyle.delete'), async () => {
      const n = styleUsers(cur.id, A.S.data.openings || []).length;
      const a = await ask(t('pstyle.delete.title'), t('pstyle.delete.ask', { name: cur.name, n }), '', [['ok', t('pstyle.delete.ok'), true], ['no', t('ostyle.cancel')]], false);
      if (!a || a.key !== 'ok') return;
      go(deleteProjectingStyle(cur.id), t('pstyle.label.delete', { name: cur.name }));
    }, !cur);
    field('', el('span', { className: 'bc-lib-actions' }, save, update, rename, del));
  }
  A = modelUi.extend(ext);
  return { ext };
}
