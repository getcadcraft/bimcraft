/* SPDX-License-Identifier: Apache-2.0 */
/**
 * anno-symbols-ui.js (MW.748): annotation symbols in an elevation or a section, as a plug-in of elev-edit-ui.js. The stored symbols and
 * the geometry are anno-symbols.js; in plans and drafting views the tool is plan-annos-ui.js (Annotate › Symbol).
 *   Symbol [data-ev-tool=symbol]   pick the symbol and its angle [data-ev-symfam] [data-ev-symrot], then click where it goes
 *   Select                         click a symbol [data-ev-symbol=<id>] and drag it; its angle is in [data-ev-symrot]; Delete removes it
 * Add ready symbols (anno-symbols-ready.js): openReadySymbols(), opened from the plan's Symbol options row (plan-annos-ui.js)
 *   dialog [data-ready-dialog], a tick per symbol [data-ready=<family key>], Add [data-ready-ok]
 */
import { readViewSymbols, addViewSymbol, changeViewSymbol, removeViewSymbol, symbolFamilies, symbolLookup, turnGeometry, geometryBounds, fillTagFields } from './anno-symbols.js';
import { el } from './ui-util.js';
import { readFamily } from './family-model.js';
import { headGeometry } from './anno-heads.js';
import { READY_SETS, readyRecipe, readyPresent } from './anno-symbols-ready.js';

const NS = 'http://www.w3.org/2000/svg';
const CSS = `.bc-ev-stage .ev-symhit { fill: transparent; stroke: none; cursor: move; }
.bc-ev-stage .ev-symhit[aria-selected="true"] { stroke: var(--action); stroke-dasharray: 4 3; stroke-width: 1.5; vector-effect: non-scaling-stroke; }
.bc-ev-stage .ev-sym { pointer-events: none; }
.bc-ev-symrow { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; }
.bc-ev-symrow[hidden] { display: none; }
.bc-ready-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr)); gap: .5rem; margin: 0 0 1rem; padding: 0; list-style: none; }
.bc-ready-list label { display: flex; flex-direction: column; align-items: center; gap: .25rem; border: 1px solid var(--line, #ccc); border-radius: 6px; padding: .5rem; cursor: pointer; text-align: center; height: 100%; }
.bc-ready-list input:disabled + svg { opacity: .4; }
.bc-ready-list svg { width: 6rem; height: 6rem; color: var(--ink, #111); }`;
const S = (tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) n.setAttribute(k, String(v)); return n; };

const addCss = () => { if (!document.getElementById('bc-evsym-css')) { const st = document.createElement('style'); st.id = 'bc-evsym-css'; st.textContent = CSS; document.head.append(st); } };

/** A symbol drawn into an SVG group: `P` puts a paper mm point where it goes, `size` is one paper mm there. */
function drawSymbol(group, geom, P, size) {
  for (const it of geom) {
    if (it.kind === 'text') {
      const [x, y] = P(it.at), tx = S('text', { x, y, 'font-size': it.h * size, 'text-anchor': 'middle', 'dominant-baseline': 'central', transform: it.rot ? 'rotate(' + -it.rot + ' ' + x + ' ' + y + ')' : null });
      tx.textContent = it.text; group.append(tx); continue;
    }
    const pts = it.pts.map((q) => P(q).join(',')).join(' '), ring = it.kind === 'ring';
    group.append(S(ring ? 'polygon' : 'polyline', { points: pts, style: 'stroke:var(--ink,#111);stroke-width:1;vector-effect:non-scaling-stroke;fill:' + (ring && it.fill === 'solid' ? 'var(--ink,#111)' : 'none') }));
  }
  return group;
}
/** The list's picture of a recipe: 32 × 32 mm of paper round the origin, so the pictures keep their sizes against each other. */
function picture(recipe) {
  const svg = S('svg', { viewBox: '-16 -16 32 32', 'aria-hidden': 'true', focusable: 'false' }), fam = readFamily(recipe);
  return drawSymbol(svg, (fam.ok && headGeometry(fam.family)) || [], (q) => [q[0], -q[1]], 1);
}

/** The ready symbols with ticks. `t` = full key → words; `add(keys)` is called once with the ticked ones. */
export function openReadySymbols({ root, t, writer, add, status }) {
  addCss();
  const have = readyPresent(writer), ticks = [];
  const sets = READY_SETS.flatMap((set) => [el('h3', {}, t(set.titleKey)), el('ul', { className: 'bc-ready-list' }, ...set.symbols.map((s) => {
    const present = have.has(s.key);
    const tick = el('input', { type: 'checkbox', 'data-ready': s.key, disabled: present });
    ticks.push(tick);
    return el('li', {}, el('label', {}, tick, picture(readyRecipe(s, t)), el('span', {}, t(s.nameKey)), present ? el('span', { className: 'bc-muted', 'data-ready-present': '' }, t('annos.ready.present')) : ''));
  }))]);
  const ok = el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-ready-ok': '' }, t('annos.ready.ok'));
  const no = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ready-cancel': '' }, t('annos.ready.cancel'));
  const dlg = el('dialog', { className: 'bc-dialog', 'aria-label': t('annos.ready.title'), 'data-ready-dialog': '' }, el('h2', {}, t('annos.ready.title')), el('p', {}, t('annos.ready.lede')), ...sets, el('p', {}, ok, ' ', no));
  ok.addEventListener('click', () => {
    const keys = ticks.filter((c) => c.checked).map((c) => c.dataset.ready);
    if (!keys.length) { status(t('annos.ready.pick'), true); return; }
    dlg.close(); add(keys);
  });
  no.addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => dlg.remove());
  root.append(dlg); dlg.showModal();
}

export function mountElevSymbols(EV) {
  if (!EV?.plug) return null;
  addCss();
  let K = null, panel = null, famSel = null, rotIn = null, drag = null;
  const opt = { family: '', rot: 0 };
  const t = (...a) => K.A.t(...a);
  const isView = () => K.R.dlg && /^(elevation|section):/.test(K.R.key || '');
  const list = () => (isView() ? readViewSymbols(K.writer(), K.R.key) : []);
  const selected = () => (K.R.sel?.symbol ? list().find((s) => s.id === K.R.sel.symbol) || null : null);
  const snap = (p) => [K.snap10(p[0]), K.snap10(p[1])];
  const placing = () => K.R.tool === 'symbol';

  /** The row's choices follow the project's symbols and the picked one. */
  function sync() {
    if (!panel) return;
    const sel = selected();
    const fams = isView() ? symbolFamilies(K.writer()) : [];
    // the row stays while the project has symbols: coming and going with the pick it would move the drawing under a drag
    panel.hidden = !isView() || !(fams.length || placing() || sel);
    if (panel.hidden) return;
    if (!fams.some((f) => f.key === opt.family)) opt.family = fams[0]?.key || '';
    const value = sel ? sel.family : opt.family;
    famSel.replaceChildren(...fams.map((f) => el('option', { value: f.key }, f.name)));
    if (!fams.length) famSel.append(el('option', { value: '' }, t('annos.symbol.none')));
    famSel.value = value;
    if (document.activeElement !== rotIn) rotIn.value = String(sel ? sel.rot : opt.rot);
  }
  function change(patch) {
    const sel = selected();
    if (sel) { if (K.commit(changeViewSymbol(sel.id, patch), t('annos.title.symbol'))) K.draw(); } else Object.assign(opt, patch);
  }

  K = EV.plug({
    annotation: true,
    buttons: ({ setTool, icon }) => (/^(elevation|section):/.test(EV.state.key || '') ? [el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ev-tool': 'symbol', 'aria-pressed': 'false', onClick: () => setTool('symbol') }, icon('bi-asterisk'), ' ' + t('annos.tool.symbol'))] : []),
    panel: () => {
      famSel = el('select', { className: 'bc-mb-select field-cc', 'data-ev-symfam': '' });
      rotIn = el('input', { type: 'number', className: 'bc-input bc-num', step: 'any', size: 6, 'data-ev-symrot': '' });
      famSel.addEventListener('change', () => change({ family: famSel.value }));
      rotIn.addEventListener('change', () => { const v = Number(rotIn.value); if (Number.isFinite(v)) change({ rot: ((v % 360) + 360) % 360 }); });
      const lib = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ev-symlib': '', onClick: () => window.bimcraftFamilies?.api?.openList() }, t('annos.symbol.families'));
      panel = el('div', { className: 'bc-ev-symrow', hidden: true }, el('label', {}, t('annos.symbol.family') + ' ', famSel), el('label', {}, t('annos.symbol.angle') + ' ', rotIn), lib);
      return panel;
    },
    hint: (tool) => (tool === 'symbol' ? t('annos.hint.annosymbol') : null),
    toolChanged: () => { drag = null; if (placing()) K.R.sel = null; sync(); },
    down: (p, e) => {
      if (!isView() || e.button !== 0) return false;
      if (placing()) {
        sync();
        if (!opt.family) { K.hintText(t('annos.symbol.make')); return true; }
        const q = snap(p);
        if (K.commit(addViewSymbol({ view: K.R.key, x: q[0], y: q[1], rot: opt.rot, family: opt.family }), t('annos.title.symbol'))) K.draw();
        return true;
      }
      if (K.R.tool !== 'select') return false;
      const id = e.target.closest?.('[data-ev-symbol]')?.dataset.evSymbol;
      const s = id && list().find((x) => x.id === id);
      if (!s) return false;
      K.R.sel = { symbol: id };
      drag = { id, from: p, x: s.x, y: s.y, at: null };
      e.target.ownerSVGElement?.setPointerCapture?.(e.pointerId);
      K.draw();
      return true;
    },
    move: (p) => {
      if (!drag) return false;
      drag.at = snap([drag.x + p[0] - drag.from[0], drag.y + p[1] - drag.from[1]]);
      K.draw();
      return true;
    },
    up: () => {
      if (!drag) return false;
      const d = drag; drag = null;
      if (d.at && (d.at[0] !== d.x || d.at[1] !== d.y)) K.commit(changeViewSymbol(d.id, { x: d.at[0], y: d.at[1] }), t('annos.title.symbol'));
      K.draw();
      return true;
    },
    remove: () => {
      const sel = selected();
      if (!sel) return false;
      K.R.sel = null;
      if (K.commit(removeViewSymbol(sel.id), t('annos.title.symbol'))) K.draw();
      return true;
    },
    draw: ({ g }) => {
      sync();
      if (!isView()) return;
      const look = symbolLookup(K.writer()), ratio = K.R.view?.scale > 0 ? K.R.view.scale : 100;
      for (const s of list()) {
        const base = look(s.family);
        if (!base) continue;
        const geom = fillTagFields(turnGeometry(base, s.rot), {}), at = drag?.id === s.id && drag.at ? drag.at : [s.x, s.y];
        const P = (q) => [at[0] + q[0] * ratio, -(at[1] + q[1] * ratio)];
        const group = drawSymbol(S('g', { class: 'ev-sym', 'data-ev-symdraw': s.id }), geom, P, ratio);
        const [x0, y0, x1, y1] = geometryBounds(geom), a = P([x0, y1]), b = P([x1, y0]);
        g.append(group, S('rect', { class: 'ev-symhit', 'data-ev-symbol': s.id, x: a[0], y: a[1], width: b[0] - a[0], height: b[1] - a[1], 'aria-selected': K.R.sel?.symbol === s.id ? 'true' : 'false' }));
      }
    },
  });
  return K;
}
