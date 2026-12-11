/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-marks-ui.js (MW.318): the sheet dialog's revision clouds and marks. Rules and drawing: sheet-marks.js.
 *
 *   mountSheetMarks({ D, stage, size, draw, status, icon, selView }) → { buttons, panel, afterDraw }
 *     D = the sheet being edited (D.clouds, D.cloudShow, D.marks); stage = the element holding the sheet drawing; size() → [paper width, height] mm;
 *     selView() → the index of the selected view (else 0). afterDraw() puts the cloud being drawn back after the sheet is redrawn.
 *
 * Draw a cloud: press Revision cloud, then drag a rectangle on the sheet, or click its points (a double-click, Enter or a click on the
 * first point closes it; Escape stops). A new cloud is open: its tag shows a dash until an issue is recorded.
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { MAX_CLOUDS, MAX_MARKS, CLOUD_SHOW } from './sheet-marks.js';

const MARKS = [['revtable', 'bi-table'], ['keyplan', 'bi-map'], ['scalebar', 'bi-rulers'], ['north', 'bi-compass']];

export function mountSheetMarks({ D, stage, size, draw, status, icon, selView }) {
  const panel = el('div', { className: 'bc-sh-notes', 'data-sh-marks-panel': '', hidden: false });
  let on = false, pts = [], rect = null;
  const cloudBtn = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-cloud': '', 'aria-pressed': 'false', title: t('smark.cloud.tip') }, icon('bi-cloud'), ' ' + t('smark.cloud'));
  const markBtns = MARKS.map(([type, ic]) => {
    const b = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-mark-add': type, title: t('smark.' + type + '.tip') }, icon(ic), ' ' + t('smark.' + type));
    b.addEventListener('click', () => {
      D.marks ||= [];
      if (D.marks.length >= MAX_MARKS) { status(t('smark.toomany'), true); return; }
      if (type === 'revtable' && D.marks.some((m) => m.type === 'revtable')) { status(t('smark.once'), true); return; }
      if (type !== 'revtable' && !D.views?.length) { status(t('smark.needview'), true); return; }
      const m = { id: 'm' + Date.now().toString(36) + D.marks.length, type };
      if (type === 'revtable') { m.order = 'top'; m.max = 8; } else m.view = Math.max(0, selView());
      D.marks.push(m); draw(); paint();
    });
    return b;
  });
  const toMm = (e) => {
    const svg = stage.querySelector('svg'), r = (svg || stage).getBoundingClientRect(), [pw, ph] = size();
    return [Math.round((e.clientX - r.left) / r.width * pw * 100) / 100, Math.round((ph - (e.clientY - r.top) / r.height * ph) * 100) / 100];
  };
  const NS = 'http://www.w3.org/2000/svg';
  function afterDraw() {
    stage.querySelector('[data-sh-cloud-draft]')?.remove();
    if (!on || (!pts.length && !rect)) return;
    const [pw, ph] = size(), g = document.createElementNS(NS, 'svg');
    g.setAttribute('data-sh-cloud-draft', ''); g.setAttribute('viewBox', `0 0 ${pw} ${ph}`); g.setAttribute('preserveAspectRatio', 'none');
    g.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    const p = rect ? [[rect[0], rect[1]], [rect[2], rect[1]], [rect[2], rect[3]], [rect[0], rect[3]], [rect[0], rect[1]]] : pts;
    const l = document.createElementNS(NS, 'polyline');
    l.setAttribute('points', p.map((q) => q[0] + ',' + (ph - q[1])).join(' ')); l.setAttribute('fill', 'none'); l.setAttribute('stroke', '#c33'); l.setAttribute('stroke-width', '0.6'); l.setAttribute('stroke-dasharray', '2 1.5');
    g.append(l); stage.append(g);
  }
  function finish(list) {
    D.clouds ||= [];
    if (list.length < 3) { status(t('smark.cloud.few'), true); return; }
    if (D.clouds.length >= MAX_CLOUDS) { status(t('smark.cloud.toomany'), true); return; }
    D.clouds.push({ id: 'c' + Date.now().toString(36) + D.clouds.length, points: list, rev: '', note: '' });
    if (D.cloudShow === 'none') D.cloudShow = 'current';
    pts = []; rect = null; draw(); paint(); status(t('smark.cloud.made'));
  }
  function setMode(v) {
    on = v; pts = []; rect = null;
    cloudBtn.setAttribute('aria-pressed', v ? 'true' : 'false'); stage.classList.toggle('bc-sh-drawing', v); stage.style.cursor = v ? 'crosshair' : '';
    afterDraw();
    if (v) status(t('smark.cloud.how'));
  }
  cloudBtn.addEventListener('click', () => setMode(!on));
  let down = null;
  stage.addEventListener('pointerdown', (e) => {
    if (!on || e.button) return;
    e.preventDefault(); e.stopPropagation();
    down = { at: toMm(e), px: [e.clientX, e.clientY], moved: false };
    stage.setPointerCapture?.(e.pointerId);
  }, true);
  stage.addEventListener('pointermove', (e) => {
    if (!on || !down) return;
    if (Math.hypot(e.clientX - down.px[0], e.clientY - down.px[1]) > 4) down.moved = true;
    if (down.moved) { const q = toMm(e); rect = [down.at[0], down.at[1], q[0], q[1]]; afterDraw(); }
  }, true);
  stage.addEventListener('pointerup', (e) => {
    if (!on || !down) return;
    e.preventDefault(); e.stopPropagation();
    const d = down; down = null;
    if (d.moved && rect) {
      const [a, b, c, f] = rect;
      if (Math.abs(c - a) < 3 || Math.abs(f - b) < 3) { rect = null; afterDraw(); return; }
      finish([[Math.min(a, c), Math.min(b, f)], [Math.max(a, c), Math.min(b, f)], [Math.max(a, c), Math.max(b, f)], [Math.min(a, c), Math.max(b, f)]]);
      return;
    }
    const q = toMm(e);
    if (pts.length >= 3 && Math.hypot(q[0] - pts[0][0], q[1] - pts[0][1]) < 3) { finish(pts); return; }
    pts.push(q); afterDraw();
  }, true);
  stage.addEventListener('dblclick', (e) => { if (!on) return; e.preventDefault(); e.stopPropagation(); if (pts.length > 3) pts.pop(); finish(pts); }, true);
  stage.ownerDocument.addEventListener('keydown', (e) => {
    if (!on || !stage.isConnected) return;
    if (e.key === 'Escape' && (pts.length || rect)) { e.preventDefault(); e.stopPropagation(); pts = []; rect = null; afterDraw(); }
    else if (e.key === 'Enter' && pts.length) { e.preventDefault(); e.stopPropagation(); finish(pts); }
  }, true);

  const show = el('select', { className: 'select-cc', 'data-sh-cloud-show': '', 'aria-label': t('smark.show') }, ...CLOUD_SHOW.map((v) => el('option', { value: v }, t('smark.show.' + v))));
  show.value = D.cloudShow || 'current';
  show.addEventListener('change', () => { if (show.value === 'current') delete D.cloudShow; else D.cloudShow = show.value; draw(); });
  function paint() {
    const rows = [];
    (D.clouds || []).forEach((c, i) => {
      const note = el('input', { type: 'text', className: 'bc-input', 'data-sh-cloud-note': String(i), value: c.note || '', maxLength: 300, 'aria-label': t('smark.note'), placeholder: t('smark.note') });
      note.addEventListener('change', () => { c.note = note.value.trim().slice(0, 300); draw(); });
      const rm = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-cloud-remove': String(i) }, icon('bi-x-lg'), ' ' + t('smark.remove'));
      rm.addEventListener('click', () => { D.clouds.splice(i, 1); if (!D.clouds.length) delete D.clouds; draw(); paint(); });
      rows.push(el('div', { className: 'bc-sh-head', 'data-sh-cloud-row': String(i) }, el('strong', {}, t('smark.cloud.row', { n: i + 1, rev: c.rev || '-' })), note, rm));
    });
    (D.marks || []).forEach((m, i) => {
      const parts = [el('strong', {}, t('smark.' + m.type))];
      if (m.type === 'revtable') {
        const order = el('select', { className: 'select-cc', 'data-sh-mark-order': String(i) }, ...['top', 'bottom'].map((v) => el('option', { value: v, selected: (m.order || 'top') === v }, t('smark.order.' + v))));
        order.addEventListener('change', () => { m.order = order.value; draw(); });
        const max = el('input', { type: 'number', min: '1', max: '60', className: 'bc-input bc-num', 'data-sh-mark-max': String(i), value: String(m.max || 8), 'aria-label': t('smark.max') });
        max.addEventListener('change', () => { m.max = Math.max(1, Math.min(60, Math.round(Number(max.value)) || 8)); draw(); });
        parts.push(order, el('span', {}, t('smark.max')), max);
      } else {
        const v = el('select', { className: 'select-cc', 'data-sh-mark-view': String(i), 'aria-label': t('smark.view') }, ...(D.views || []).map((_, k) => el('option', { value: String(k), selected: k === m.view }, t('smark.view.n', { n: k + 1 }))));
        v.addEventListener('change', () => { m.view = Number(v.value); draw(); });
        parts.push(v);
      }
      if (m.x !== undefined) { const back = el('button', { type: 'button', className: 'btn-line btn-sm-cc' }, t('smark.home')); back.addEventListener('click', () => { delete m.x; delete m.y; draw(); paint(); }); parts.push(back); }
      const rm = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-sh-mark-remove': String(i) }, icon('bi-x-lg'), ' ' + t('smark.remove'));
      rm.addEventListener('click', () => { D.marks.splice(i, 1); if (!D.marks.length) delete D.marks; draw(); paint(); });
      parts.push(rm);
      rows.push(el('div', { className: 'bc-sh-head', 'data-sh-mark-row': String(i) }, ...parts));
    });
    panel.hidden = !rows.length;
    panel.replaceChildren(el('div', { className: 'bc-sh-head' }, el('span', {}, t('smark.show')), show), ...rows);
    show.value = D.cloudShow || 'current';
  }
  paint();
  return { buttons: [cloudBtn, ...markBtns], panel, afterDraw, paint };
}
