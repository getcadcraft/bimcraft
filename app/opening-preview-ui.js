/* SPDX-License-Identifier: Apache-2.0 */
/**
 * opening-preview-ui.js — draws the clickable picture of a door or window in its wall (MW.86) from opening-preview.js.
 *
 *   openingPicture({ model: () => previewModel | null, pick: (zone) => void, size: 'props' | 'bar', note?: () => string })
 *       → { root, refresh() }   root is a <figure>; refresh() draws the model again (call it when the opening or the tool changes).
 *
 * Plan on top (the wall seen from above, its outside face marked, the opening as the plan view draws it), the opening seen from the
 * front under it. Pointing at a zone shows the result ghosted; a click (or Enter) calls pick(zone). The picture takes focus: the
 * arrow keys move between zones and each zone is spoken by its label. All words go through the language system.
 */
import { t } from './i18n.js';
import { zoneAt, neighbour } from './opening-preview.js';

const NS = 'http://www.w3.org/2000/svg';
const sv = (tag, attrs = {}, ...kids) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined && v !== false) n.setAttribute(k, v === true ? '' : String(v));
  for (const k of kids) if (k) n.append(k);
  return n;
};
const lineEl = (s, cls) => sv('line', { x1: s[0], y1: s[1], x2: s[2], y2: s[3], class: cls });
const arcEl = (a, cls) => {
  const p = (ang) => [a.c[0] + a.r * Math.cos(ang), a.c[1] + a.r * Math.sin(ang)];
  const [sx, sy] = p(a.a0), [ex, ey] = p(a.a1), d = a.a1 - a.a0;
  return sv('path', { d: `M${sx} ${sy} A${a.r} ${a.r} 0 ${Math.abs(d) > Math.PI ? 1 : 0} ${d > 0 ? 1 : 0} ${ex} ${ey}`, class: cls, fill: 'none' });
};
const symbolEl = (sym, cls) => sv('g', { class: cls }, ...(sym.lines || []).map((s) => lineEl(s, 'opv-l')), ...(sym.thin || []).map((s) => lineEl(s, 'opv-thin')),
  ...(sym.dashed || []).map((s) => lineEl(s, 'opv-dash')), ...(sym.arcs || []).map((a) => arcEl(a, 'opv-thin')));

export const zoneLabel = (z) => z.label.map((k) => t(k)).join(', ');

export function openingPicture({ model, pick, size = 'props', note }) {
  const svg = sv('svg', { class: 'opv-svg opv-' + size, tabindex: 0, role: 'group', 'data-opv': '' });
  const cap = document.createElement('figcaption');
  cap.className = 'opv-cap'; cap.setAttribute('role', 'status'); cap.setAttribute('aria-live', 'polite');
  const root = document.createElement('figure');
  root.className = 'opv'; root.setAttribute('data-opv-root', ''); root.append(svg, cap);
  let m = null, hover = null, focus = null, ghostG = null, planT = null;

  const toPlan = (ev) => {
    const ctm = svg.getScreenCTM(); if (!ctm || !planT) return null;
    const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(ctm.inverse());
    return [p.x - planT.dx, planT.dy - p.y];
  };
  const show = (z) => {
    ghostG?.replaceChildren();
    if (z && ghostG && !z.current) ghostG.append(symbolEl(z.ghost, 'opv-ghost'));
    svg.querySelectorAll('[data-opv-zone]').forEach((r) => r.classList.toggle('on', !!z && r.dataset.opvZone === z.id));
    cap.textContent = z ? zoneLabel(z) + (z.current ? ' · ' + t('opv.now') : '') : (note ? note() : '');
  };
  const byId = (id) => m?.zones.find((z) => z.id === id) || null;
  const draw = () => {
    svg.replaceChildren(); ghostG = null; planT = null;
    m = model();
    root.hidden = !m;
    if (!m) return;
    // 2026-12-04 (owner: "images aren't fitting"): the plan keeps only a little wall each side of the opening (and every zone), the front
    // sits BESIDE the plan at the plan's height (a wide picture for the wide Properties palette and pop-out), and a margin keeps the swing
    // arc off the edge. The options bar's thumbnail ('thumb') shows the plan only, cropped to the wall and the drawn swing.
    const { view, band, front } = m, ow = m.op.width;
    const zx0 = Math.min(m.op.offset, ...m.zones.map((z) => z.box[0])), zx1 = Math.max(m.op.offset + ow, ...m.zones.map((z) => z.box[2]));
    const side = ow * (size === 'thumb' ? 0.45 : 0.3);
    const cx0 = Math.max(view[0], zx0 - side), cx1 = Math.min(view[2], zx1 + side);
    const pw = cx1 - cx0, ph = view[3] - view[1];
    const gap = pw * 0.12, fs = ph / front.h, fw = front.w * fs, fh = front.h * fs;
    planT = { dx: -cx0, dy: view[3] };
    if (size === 'thumb') {
      let ylo = band[1], yhi = band[3];   // plan y (up): the wall band, then everything the symbol draws (the arc sampled)
      const sym = m.plan, take = (y) => { ylo = Math.min(ylo, y); yhi = Math.max(yhi, y); };
      for (const s of [...(sym.lines || []), ...(sym.thin || []), ...(sym.dashed || [])]) { take(s[1]); take(s[3]); }
      for (const a of sym.arcs || []) for (let i = 0; i <= 16; i++) take(a.c[1] + a.r * Math.sin(a.a0 + (a.a1 - a.a0) * i / 16));
      const th = yhi - ylo, mg = Math.max(pw, th) * 0.06;
      svg.setAttribute('viewBox', `${-mg} ${view[3] - yhi - mg} ${pw + 2 * mg} ${th + 2 * mg}`);
    } else {
      const W = pw + gap + fw, mg = Math.max(W, ph) * 0.04;
      svg.setAttribute('viewBox', `${-mg} ${-mg} ${W + 2 * mg} ${ph + 2 * mg}`);
    }
    svg.setAttribute('aria-label', t(m.kind === 'door' ? 'opv.label.door' : 'opv.label.window'));
    const plan = sv('g', { transform: `translate(${planT.dx} ${planT.dy}) scale(1 -1)`, class: 'opv-plan' });
    const [, by0, , by1] = band, bx0 = cx0, bx1 = cx1, tt = by1 - by0, x0 = m.op.offset, x1 = x0 + m.op.width;   // the wall only as far as the crop
    plan.append(sv('rect', { x: bx0, y: by0, width: bx1 - bx0, height: tt, class: 'opv-wall' }),
      sv('rect', { x: x0, y: by0, width: x1 - x0, height: tt, class: 'opv-gap' }),
      sv('line', { x1: bx0, y1: m.wall.extSide === 'right' ? by0 : by1, x2: bx1, y2: m.wall.extSide === 'right' ? by0 : by1, class: 'opv-out' }));
    plan.append(symbolEl(m.plan, 'opv-sym'));
    for (const z of m.zones) {
      const r = sv('rect', { x: z.box[0], y: z.box[1], width: z.box[2] - z.box[0], height: z.box[3] - z.box[1], class: 'opv-zone' + (z.current ? ' cur' : ''), 'data-opv-zone': z.id, 'data-opv-sets': JSON.stringify(z.sets) }, sv('title', {}, zoneLabel(z)));
      plan.append(r);
    }
    ghostG = sv('g', { 'pointer-events': 'none' });
    plan.append(ghostG);
    const fr = sv('g', { transform: `translate(${pw + gap} ${fh}) scale(${fs} ${-fs})`, class: 'opv-front', 'pointer-events': 'none' });
    for (const r of front.rects) fr.append(r[0] === r[2] || r[1] === r[3] ? lineEl(r, 'opv-thin') : sv('rect', { x: r[0], y: r[1], width: r[2] - r[0], height: r[3] - r[1], class: 'opv-fr' }));
    for (const s of front.marks) fr.append(lineEl(s, 'opv-mark'));
    for (const s of front.arrows) fr.append(lineEl(s, 'opv-arrow'));
    svg.append(plan); if (size !== 'thumb') svg.append(fr);   // the thumbnail is the plan only: its box is wider than the plan, so a front drawn beside it would show
    if (focus && !byId(focus)) focus = null;
    show(hover ? byId(hover) : (document.activeElement === svg && focus) ? byId(focus) : null);
  };

  svg.addEventListener('pointermove', (ev) => {
    const p = toPlan(ev); if (!p || !m) return;
    const z = zoneAt(m, p[0], p[1]);
    hover = z?.id || null; show(z);
  });
  svg.addEventListener('pointerleave', () => { hover = null; show(document.activeElement === svg && focus ? byId(focus) : null); });
  svg.addEventListener('click', (ev) => {
    const p = toPlan(ev); if (!p || !m) return;
    const z = zoneAt(m, p[0], p[1]);
    if (z) { svg.focus({ preventScroll: true }); focus = z.id; pick(z); }
  });
  svg.addEventListener('focus', () => { if (!m) return; focus = focus && byId(focus) ? focus : (m.zones.find((z) => z.current) || m.zones[0])?.id; show(byId(focus)); });
  svg.addEventListener('blur', () => { focus = null; if (!hover) show(null); });
  svg.addEventListener('keydown', (ev) => {
    if (!m) return;
    const dir = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[ev.key];
    if (dir) {
      ev.preventDefault();
      focus = neighbour(m, focus || m.zones[0].id, dir); hover = null; show(byId(focus));
    } else if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      const z = byId(focus); if (z) pick(z);
    }
  });
  draw();
  return { root, refresh: draw, svg };
}
