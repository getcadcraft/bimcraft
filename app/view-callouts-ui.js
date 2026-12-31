/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-callouts-ui.js (MW.1486): callouts in an open elevation or section (and in a callout of one), a plug-in of elev-edit-ui.js.
 *   Callout [data-ev-tool="callout"]   drag a rectangle → a name and a scale [data-ev-codlg] → the callout, one undo step
 *   frames [data-ev-co=<id>]           Select: the tag [data-ev-co-tag=<id>] opens the callout; the frame is picked, moved and resized by
 *                                      its grips [data-ev-co-h=<handle>]; Delete removes it (and those inside it, asked first)
 * The frames drawn are view.callouts (rsu-sheets.js), so the screen and the sheets say the same. Test hook: window.bimcraftViewCallouts.
 */
import { el } from './ui-util.js';
import { dragEdge, HANDLES } from './elev-crop.js';
import { tagSpot, calloutScales } from './view-callouts.js';
import { saveCallout } from './views-model.js';
import { scalesFor } from './res-sheets.js';
import { isMetric } from './model-units.js';
import { detailWords } from './detail-view.js';   // FX.854

const NS = 'http://www.w3.org/2000/svg';
const CSS = `.bc-ev-stage .ev-co-frame, .bc-ev-stage .ev-co-line { fill: none; stroke: var(--ink, #222); vector-effect: non-scaling-stroke; stroke-width: 1.25; }
.bc-ev-stage .ev-co-edge { fill: none; stroke: transparent; vector-effect: non-scaling-stroke; stroke-width: 10; pointer-events: stroke; cursor: move; }
.bc-ev-stage .ev-co-bubble { fill: var(--sheet, #fff); stroke: var(--ink, #222); vector-effect: non-scaling-stroke; stroke-width: 1.25; cursor: pointer; }
.bc-ev-stage .ev-co-text { fill: var(--ink, #222); text-anchor: middle; pointer-events: none; }
.bc-ev-stage .ev-co-sel { stroke: var(--action, #06c); stroke-width: 2; }
.bc-ev-stage .ev-co-h { fill: var(--sheet, #fff); stroke: var(--action, #06c); vector-effect: non-scaling-stroke; stroke-width: 1.5; }`;
const round10 = (v) => Math.round(v / 10) * 10;
const mine = (key) => /^(elevation|section|callout):/.test(String(key || ''));

export function mountViewCallouts(EV) {
  if (!EV?.plug) return null;
  if (!document.getElementById('bc-evco-css')) { const st = document.createElement('style'); st.id = 'bc-evco-css'; st.textContent = CSS; document.head.append(st); }
  const C = { sel: null, drag: null, redraw: null, key: null };
  let K = null;
  const R = () => K.R, A = () => K.A;
  const t = (k, v) => A().t(k, v);
  const S = (tag, attrs = {}, text = null) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) n.setAttribute(k, String(v)); if (text !== null) n.textContent = text; return n; };
  const ok = () => !!K && !!R().dlg && mine(R().key) && !!R().F;
  const marks = () => R().view?.callouts || [];
  /** 5 mm on paper at the view's scale. */
  const radius = () => 5 * (R().view?.scale > 0 ? R().view.scale : isMetric(A().units()) ? 50 : 48);
  const pxSize = () => { const r = R().dlg.querySelector('[data-ev-svg]')?.getBoundingClientRect(), vb = R().vb; return r && r.width && vb ? Math.max(vb[2] / r.width, vb[3] / r.height) : 20; };
  const tagAt = (p) => { const r = radius(); return marks().find((c) => { const q = tagSpot(c.crop, r).at; return Math.hypot(p[0] - q[0], p[1] - q[1]) <= r * 1.15; }) || null; };
  const edgeAt = (p) => {
    const e = 6 * pxSize();
    return marks().find((c) => { const [x0, y0, x1, y1] = c.crop; return p[0] >= x0 - e && p[0] <= x1 + e && p[1] >= y0 - e && p[1] <= y1 + e && (Math.abs(p[0] - x0) <= e || Math.abs(p[0] - x1) <= e || Math.abs(p[1] - y0) <= e || Math.abs(p[1] - y1) <= e); }) || null;
  };
  const views = () => window.bimcraftViews?.api;
  const nameFor = () => { const have = new Set((window.bimcraftViews?.state?.callouts || []).map((c) => c.name)); let n = have.size + 1; while (have.has(t('model.co.default', { n }))) n++; return t('model.co.default', { n }); };

  function draw({ g, vb, Y }) {
    if (!ok()) return;
    if (C.key !== R().key) { C.key = R().key; C.sel = null; C.drag = null; }
    const r = radius(), layer = S('g', { 'data-ev-callouts': '' });
    for (const c of marks()) {
      const [x0, y0, x1, y1] = c.crop, { at, lead } = tagSpot(c.crop, r), on = C.sel === c.id, box = { x: x0, y: Y(y1), width: x1 - x0, height: y1 - y0 };
      const grp = S('g', { 'data-ev-co': c.id });
      grp.append(S('rect', { class: 'ev-co-frame' + (on ? ' ev-co-sel' : ''), 'data-ev-co-frame': c.crop.map(Math.round).join(','), ...box }), S('rect', { class: 'ev-co-edge', ...box }),
        S('line', { class: 'ev-co-line', x1: lead[0][0], y1: Y(lead[0][1]), x2: lead[1][0], y2: Y(lead[1][1]) }),
        S('circle', { class: 'ev-co-bubble', 'data-ev-co-tag': c.id, cx: at[0], cy: Y(at[1]), r }));
      c.label.forEach((s, i) => grp.append(S('text', { class: 'ev-co-text', 'data-ev-co-label': i, x: at[0], y: Y(at[1]) + (i - (c.label.length - 1) / 2) * r * 0.68 + r * 0.15, 'font-size': i ? r * 0.5 : r * 0.62, 'font-weight': i ? 400 : 700 }, s)));
      layer.append(grp);
    }
    const sel = marks().find((c) => c.id === C.sel);
    if (sel) {
      const f = sel.crop, hs = 4.5 * pxSize(), mx = (f[0] + f[2]) / 2, my = (f[1] + f[3]) / 2;
      for (const h of HANDLES) {
        const cx = h.includes('l') ? f[0] : h.includes('r') ? f[2] : mx, cy = h.includes('t') ? f[3] : h.includes('b') ? f[1] : my;
        layer.append(S('rect', { class: 'ev-co-h', 'data-ev-co-h': h, x: cx - hs, y: Y(cy) - hs, width: 2 * hs, height: 2 * hs }));
      }
    } else C.sel = null;
    g.append(layer);
  }

  const ghost = (f) => R().dlg.querySelector('[data-ev-ghost]')?.replaceChildren(...(f ? [S('rect', { class: 'ev-ghost', 'data-ev-co-ghost': f.map(Math.round).join(','), x: f[0], y: -f[3], width: f[2] - f[0], height: f[3] - f[1] })] : []));
  const rectOf = (a, b) => [round10(Math.min(a[0], b[0])), round10(Math.min(a[1], b[1])), round10(Math.max(a[0], b[0])), round10(Math.max(a[1], b[1]))];
  const hold = (e) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); };

  function down(p, e) {
    if (!ok() || e.button !== 0) return false;
    if (R().tool === 'callout') { hold(e); C.drag = { kind: 'new', from: p, frame: null }; return true; }
    if (R().tool !== 'select') return false;
    const h = e.target?.closest?.('[data-ev-co-h]')?.dataset.evCoH, sel = marks().find((c) => c.id === C.sel);
    if (h && sel) { hold(e); C.drag = { kind: 'handle', id: sel.id, handle: h, was: sel.crop, from: p, frame: sel.crop }; return true; }
    const tag = e.target?.closest?.('[data-ev-co-tag]')?.dataset.evCoTag || tagAt(p)?.id;
    if (tag) { e.preventDefault(); C.sel = null; queueMicrotask(() => views()?.openCallout(tag)); return true; }
    const hit = edgeAt(p);
    if (hit) { hold(e); C.sel = hit.id; R().sel = null; C.drag = { kind: 'move', id: hit.id, was: hit.crop, from: p, frame: hit.crop }; K.draw(); K.hintText(t('model.ev.co.picked', { name: hit.name })); return true; }
    if (C.sel) { C.sel = null; queueMicrotask(() => K.draw()); }
    return false;
  }
  /** The hover note of a tag: every sheet that draws the callout. */
  function note(p, e) {
    const stage = e.currentTarget?.closest?.('.bc-ev-stage');
    if (!stage) return;
    const c = tagAt(p), tip = c?.sheets.length ? t('model.co.tip', { name: c.name, sheets: c.sheets.join(', ') }) : '';
    if (tip) { stage.title = tip; stage.dataset.coTip = '1'; } else if (stage.dataset.coTip) { stage.removeAttribute('title'); delete stage.dataset.coTip; }
  }
  function move(p, e) {
    if (!ok()) return false;
    const d = C.drag;
    if (!d) { note(p, e); return false; }
    if (d.kind === 'new') d.frame = rectOf(d.from, p);
    else if (d.kind === 'handle') d.frame = dragEdge(d.was, d.handle, p);
    else { const dx = round10(p[0] - d.from[0]), dy = round10(p[1] - d.from[1]); d.frame = [d.was[0] + dx, d.was[1] + dy, d.was[2] + dx, d.was[3] + dy]; }
    ghost(d.frame);
    K.hintText(t('model.ev.crop.size', { w: K.L(d.frame[2] - d.frame[0]), h: K.L(d.frame[3] - d.frame[1]) }));
    return true;
  }
  function up(e) {
    const d = C.drag;
    if (!d) return false;
    C.drag = null;
    try { e?.currentTarget?.releasePointerCapture?.(e.pointerId); } catch (x) { /* none */ }
    const f = d.frame;
    if (!f || (d.was && d.was.every((v, i) => v === f[i]))) { ghost(null); return true; }
    if (f[2] - f[0] < 100 || f[3] - f[1] < 100) { ghost(null); K.hintText(t('model.err.vr.crop')); return true; }
    if (d.kind === 'new') { ask(f); return true; }
    ghost(null);
    K.commit(saveCallout({ id: d.id, crop: f }), (window.bimcraftViews?.state?.callouts || []).find((c) => c.id === d.id)?.name || '');
    K.draw();
    return true;
  }
  /** Name and scale, in a box inside the view (no pop-up), as a note's words are asked. */
  function ask(rect) {
    R().dlg.querySelector('[data-ev-codlg]')?.remove();
    const u = A().units(), list = calloutScales(isMetric(u), scalesFor(u)), first = isMetric(u) ? 10 : 12;
    const nm = el('input', { type: 'text', className: 'bc-input', 'data-ev-coname': '', value: nameFor(), maxLength: 60 });
    const scale = el('select', { className: 'select-cc', 'data-ev-coscale': '' }, el('option', { value: '0' }, t('model.pv.scale.fit')), ...list.map((x) => el('option', { value: String(x.ratio) }, x.label)));
    scale.value = list.some((x) => x.ratio === first) ? String(first) : '0';
    const redraw = C.redraw, parent = R().key;
    const done = (yes) => {
      const name = nm.value.trim(), ratio = Number(scale.value) || 0;
      if (yes && !name) { K.hintText(t('model.err.co.name')); return; }
      form.remove(); ghost(null); C.redraw = null;
      R().dlg?.querySelector('.bc-ev-stage')?.focus({ preventScroll: true });
      if (!yes) { K.setTool('select'); return; }
      K.setTool('select');
      if (K.commit(saveCallout({ ...(redraw ? { id: redraw } : { parent }), name, crop: rect, scale: ratio }), name)) A().host.status(t('model.co.made', { name }));
      K.draw();
    };
    const old = redraw && (window.bimcraftViews?.state?.callouts || []).find((c) => c.id === redraw);
    if (old) { nm.value = old.name; scale.value = list.some((x) => x.ratio === old.scale) ? String(old.scale) : '0'; }
    const form = el('div', { className: 'bc-ev-notebox', 'data-ev-codlg': '', role: 'group', 'aria-label': t('model.ev.co.tool') }, el('h3', { className: 'bc-h' }, t('model.ev.co.tool')),
      el('label', { className: 'bc-dlg-field' }, el('span', {}, t('model.co.name')), nm), el('label', { className: 'bc-dlg-field' }, el('span', {}, t('model.pv.scale')), scale),
      el('p', { className: 'bc-lib-actions' }, el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-ev-cook': '', onClick: () => done(true) }, t('model.co.ok')), el('button', { type: 'button', className: 'btn-line btn-sm-cc', onClick: () => done(false) }, t('model.gp.cancel'))));
    form.setAttribute('open', '');
    form.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === nm) { e.preventDefault(); done(true); } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); } });
    R().dlg.querySelector('.bc-ev-bar').after(form);
    nm.focus(); nm.select();
  }
  function remove() {
    if (!ok() || !C.sel) return false;
    const id = C.sel; C.sel = null;
    views()?.askDelete(id);
    return true;
  }
  function escape() {
    if (C.drag) { C.drag = null; ghost(null); K.draw(); return true; }
    if (C.sel) { C.sel = null; K.draw(); return true; }
    return false;
  }
  K = EV.plug({
    buttons: ({ setTool, icon }) => (mine(EV.state.key) ? [el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-ev-tool': 'callout', 'aria-pressed': 'false', onClick: () => { C.redraw = null; setTool('callout'); } }, icon('bi-bounding-box'), ' ' + K.A.t('model.ev.co.tool'))] : []),
    hint: (tool) => (ok() && tool === 'callout' ? t('model.ev.co.hint') : ok() && tool === 'select' && R().view?.fromDetail ? detailWords(R().view.fromDetail, t) : null),
    toolChanged: () => { C.drag = null; C.sel = null; },
    bounds: (b) => {
      if (!ok()) return;
      const r = radius();
      for (const c of marks()) { const { at } = tagSpot(c.crop, r); b.x0 = Math.min(b.x0, c.crop[0]); b.y0 = Math.min(b.y0, c.crop[1]); b.x1 = Math.max(b.x1, at[0] + r); b.y1 = Math.max(b.y1, at[1] + r); }
    },
    annotation: true, draw, down, move, up, remove, escape,
  });
  /** The Callout tool of the plan's menus, while an elevation or section is open; redraw = an existing callout's id. */
  const start = (redraw = null) => { if (!ok()) return false; K.setTool('callout'); C.redraw = redraw; return true; };
  window.bimcraftViewCallouts = { state: C, start };
  return K;
}
