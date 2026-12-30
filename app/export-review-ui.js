/* SPDX-License-Identifier: Apache-2.0 */
/**
 * export-review-ui.js: the "Review before download" dialog (MW.329). The maths is export-review.js (no DOM).
 *
 *   reviewExport({ name, mime, bytes, report, previewKind: 'read' | 'writer', pre, categories, left, onSelect, fileHost, setting })
 *     → Promise<'download' | 'change' | 'cancel'>
 *   Download saves exactly `bytes` (the buffer that was prepared, no second run of the writer).
 *
 * The small picture is drawn on a 2D canvas (depth-sorted flat triangles, drag to turn): no 3D library, no dependency.
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { sha256Hex, thin, topRows } from './export-review.js';

const num = (n) => Number(n).toLocaleString();

function drawPicture(canvas, pre, yaw, pitch) {
  const g = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
  g.fillStyle = '#f4f4f2'; g.fillRect(0, 0, W, H);
  if (!pre.triangles || !pre.bounds) return;
  const { min, max } = pre.bounds, c = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  const r = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2 || 1, k = Math.min(W, H) * 0.46 / (r * 1.2);
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const n = pre.triangles, P = pre.tris, C = pre.colors;
  const pts = new Float32Array(n * 9), depth = new Float32Array(n), order = new Uint32Array(n);
  for (let t0 = 0; t0 < n; t0++) {
    let d = 0;
    for (let v = 0; v < 3; v++) {
      const i = t0 * 9 + v * 3, x = P[i] - c[0], y = P[i + 1] - c[1], z = P[i + 2] - c[2];
      const x1 = x * cy + z * sy, z1 = -x * sy + z * cy;          // turn about the vertical axis
      const y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;         // tip
      pts[i] = W / 2 + x1 * k; pts[i + 1] = H / 2 - y2 * k; pts[i + 2] = z2; d += z2;
    }
    depth[t0] = d; order[t0] = t0;
  }
  order.sort((a, b) => depth[b] - depth[a]);   // far first
  for (let q = 0; q < n; q++) {
    const i = order[q] * 9, ax = pts[i + 3] - pts[i], ay = pts[i + 4] - pts[i + 1], bx = pts[i + 6] - pts[i], by = pts[i + 7] - pts[i + 1];
    const face = Math.abs(ax * by - ay * bx) / (Math.hypot(ax, ay) * Math.hypot(bx, by) || 1);   // how much the triangle faces the eye
    const s = 0.55 + 0.45 * Math.min(1, face), j = order[q] * 3;
    g.fillStyle = `rgb(${Math.round(C[j] * 255 * s)},${Math.round(C[j + 1] * 255 * s)},${Math.round(C[j + 2] * 255 * s)})`;
    g.beginPath(); g.moveTo(pts[i], pts[i + 1]); g.lineTo(pts[i + 3], pts[i + 4]); g.lineTo(pts[i + 6], pts[i + 7]); g.closePath(); g.fill();
  }
}

export async function reviewExport({ name, bytes, report, previewKind, pre, categories, left, onSelect, onDownload, setting, classLabel = (c) => c }) {
  const shownPre = thin(pre, 40000);
  const sha = await sha256Hex(bytes);
  const unit = { m: t('xrev.unit.m'), mm: t('xrev.unit.mm') }[report.units] || report.units || '';
  const kb = (bytes.length / 1024).toFixed(1);
  const cats = topRows(categories, 10);
  return new Promise((done) => {
    const canvas = el('canvas', { width: 420, height: 300, className: 'bc-xrev-canvas', 'data-xrev-canvas': '' });
    let yaw = 0.6, pitch = 0.45, drag = null;
    const redraw = () => drawPicture(canvas, shownPre, yaw, pitch);
    canvas.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => { if (!drag) return; yaw += (e.clientX - drag[0]) * 0.01; pitch = Math.max(-1.4, Math.min(1.4, pitch + (e.clientY - drag[1]) * 0.01)); drag = [e.clientX, e.clientY]; redraw(); });
    canvas.addEventListener('pointerup', () => { drag = null; });
    const row = (k, v) => el('tr', {}, el('th', { scope: 'row' }, k), el('td', {}, v));
    const counts = [['objects', report.objects ?? report.elements], ['meshes', report.meshes], ['triangles', report.triangles], ['materials', report.materials], ['pictures', report.pictures]].filter(([, v]) => v !== undefined && v !== null);
    const leftRows = left.map((L) => el('li', { 'data-xrev-left': L.id }, L.text + ' ', L.keys && L.keys.length ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-xrev-select': L.id, onclick: () => { onSelect(L.keys); dlg.close('change-keep'); } }, t('xrev.left.select')) : null));
    const copy = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-xrev-copy': '', onclick: async () => { try { await navigator.clipboard.writeText(sha); copy.textContent = t('xrev.copied'); } catch { copy.textContent = t('xrev.copy.failed'); } } }, t('xrev.copy'));
    const remember = el('input', { type: 'checkbox', name: 'xrevOff', 'data-xrev-off': '' });
    const dlg = el('dialog', { className: 'bc-dialog bc-dialog-wide', 'aria-labelledby': 'bc-xrev-h', 'data-xrev': '' },
      el('form', { method: 'dialog' },
        el('h2', { className: 'bc-h', id: 'bc-xrev-h' }, t('xrev.title')),
        canvas,
        el('p', { className: 'shell-hint-text', 'data-xrev-preview': previewKind }, t(previewKind === 'read' ? 'xrev.preview.read' : 'xrev.preview.writer') + (shownPre.simplified ? ' ' + t('xrev.preview.simplified', { shown: num(shownPre.shown), all: num(pre.triangles) }) : '')),
        el('table', { className: 'bc-xrev-table' },
          row(t('xrev.file'), name),
          row(t('xrev.size'), el('span', { 'data-xrev-size': bytes.length }, t('xrev.size.value', { bytes: num(bytes.length), kb }))),
          row(t('xrev.format'), report.format + (report.version ? ' ' + report.version : '')),
          row(t('xrev.units'), unit), row(t('xrev.up'), report.up || ''),
          ...counts.map(([k, v]) => row(t('xrev.count.' + k), el('span', { 'data-xrev-count': k }, num(v)))),
          // MW.1700: the camera, the sun and the parts written once (the .glb / .gltf only)
          report.camera ? row(t('xrev.camera'), el('span', { 'data-xrev-count': 'camera' }, report.camera.name)) : null,
          report.sun ? row(t('xrev.sun'), el('span', { 'data-xrev-count': 'sun' }, report.sun.down ? t('glb.sun.down') : t('xrev.sun.value', { when: report.sun.when || '', lux: num(report.sun.lux) }))) : null,
          report.repeats ? row(t('xrev.repeats'), el('span', { 'data-xrev-count': 'repeats' }, t('xrev.repeats.value', { parts: num(report.repeats.parts), placed: num(report.repeats.placed) }))) : null,
          row(t('xrev.sha'), el('span', {}, el('code', { 'data-xrev-sha': '' }, sha), ' ', copy))),
        el('h3', { className: 'bc-h' }, t('xrev.cat.heading')),
        el('p', { 'data-xrev-cats': '' }, cats.rows.length ? cats.rows.map(([c, n]) => classLabel(c) + ' ' + num(n)).join(', ') + (cats.more ? ', ' + t('xrev.cat.more', { n: cats.more }) : '') : t('xrev.cat.none')),
        el('h3', { className: 'bc-h' }, t('xrev.left.heading')),
        left.length ? el('ul', { 'data-xrev-leftlist': '' }, ...leftRows) : el('p', { 'data-xrev-leftlist': '' }, t('xrev.left.none')),
        el('label', { className: 'shell-check' }, remember, ' ' + t('xrev.setting.off')),
        el('p', { className: 'bc-lib-actions' },
          el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', value: 'download', 'data-xrev-download': '' }, t('xrev.download')),
          el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'change', 'data-xrev-change': '' }, t('xrev.change')),
          el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'cancel', 'data-xrev-cancel': '' }, t('dialog.cancel')))));
    dlg.addEventListener('close', () => {
      const v = dlg.returnValue;
      if (remember.checked && setting) setting(false);
      dlg.remove();
      if (v === 'download') onDownload(); // the very buffer that was reviewed
      done(v === 'download' ? 'download' : v === 'change' || v === 'change-keep' ? 'change' : 'cancel');
    });
    document.body.append(dlg);
    dlg.showModal();
    redraw();
  });
}
