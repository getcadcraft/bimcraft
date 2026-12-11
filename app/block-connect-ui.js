/* SPDX-License-Identifier: Apache-2.0 */
/**
 * block-connect-ui.js — the connector editor of the Library panel (0.14 MW.447, lane 3).
 *
 *   connectorSection({ item, shown, list, names, onChange }) → element | null
 *     item   the item as the Library gives it (its picture is `shown`, at the sizes set)
 *     list   the connectors being edited: [{ name, x, y, z?, dir, kind, mode }]; x, y, z and dir may be a formula over `names` (a block's sizes)
 *     onChange(newList)   called after Add, Rename, any field, Delete
 * Add connector: a dialog with the item's plan; click the point, click the way it faces, choose or type the kind. The list rows
 * rename (the name field), change a field, or delete. What is edited is the copy of the item in this panel: placing it carries the
 * connectors into the model (block-connect.js).
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import * as L from './libitem.js';
import { formulaOk } from './paramblock.js';
import { MODES } from './connectors.js';

const KIND_RE = /^[A-Za-z0-9_-]{1,24}$/;
const num1 = (v) => Math.round(v * 10) / 10;

/** A number, or a formula over the block's names; null when it is neither. */
function fieldValue(text, names) {
  const s = String(text ?? '').trim().replace(',', '.');
  if (s !== '' && Number.isFinite(Number(s))) return Number(s);
  return s && formulaOk(String(text).trim(), names) ? String(text).trim() : null;
}
const nextName = (list) => { for (let i = 1; i < 100; i++) if (!list.some((c) => c.name.toLowerCase() === 'c' + i)) return 'C' + i; return 'C'; };

export function connectorSection({ item, shown, list, names = [], onChange }) {
  const rows = list.map((c, i) => {
    const edit = (patch) => onChange(list.map((x, j) => (j === i ? { ...x, ...patch } : x)));
    const field = (key, label, w) => {
      const inp = el('input', { type: 'text', className: 'bc-input bc-num', value: String(c[key] ?? ''), size: w, 'aria-label': label, 'data-lib-conn-field': key });
      inp.addEventListener('change', () => {
        const v = fieldValue(inp.value, names);
        if (v === null) { inp.value = String(c[key] ?? ''); inp.classList.add('is-invalid'); return; }
        edit({ [key]: key === 'dir' && typeof v === 'number' ? ((v % 360) + 540) % 360 - 180 : v });
      });
      return inp;
    };
    const name = el('input', { type: 'text', className: 'bc-input', value: c.name, size: 10, maxLength: 40, 'aria-label': t('block.conn.name'), 'data-lib-conn-name': '' });
    name.addEventListener('change', () => {   // rename: not empty, not another connector's name
      const v = name.value.trim();
      if (!v || list.some((x, j) => j !== i && x.name.toLowerCase() === v.toLowerCase())) { name.value = c.name; name.classList.add('is-invalid'); return; }
      edit({ name: v });
    });
    const kind = el('input', { type: 'text', className: 'bc-input', value: c.kind, size: 8, maxLength: 24, 'aria-label': t('block.conn.kind'), 'data-lib-conn-kind': '' });
    kind.addEventListener('change', () => { if (!KIND_RE.test(kind.value.trim())) { kind.value = c.kind; kind.classList.add('is-invalid'); return; } edit({ kind: kind.value.trim() }); });
    const mode = el('select', { className: 'select-cc', 'aria-label': t('block.conn.mode'), 'data-lib-conn-mode': '' }, MODES.map((m) => el('option', { value: m, selected: c.mode === m }, t('block.mode.' + m))));
    mode.addEventListener('change', () => edit({ mode: mode.value }));
    return el('div', { className: 'bc-lib-conn-row', 'data-lib-conn-row': c.name },
      name, el('span', {}, 'X'), field('x', 'X', 7), el('span', {}, 'Y'), field('y', 'Y', 7), el('span', {}, '°'), field('dir', t('block.conn.dir'), 5), kind, mode,
      el('button', { type: 'button', className: 'btn-icon-cc', 'aria-label': t('block.conn.delete', { name: c.name }), title: t('block.conn.delete', { name: c.name }), 'data-lib-conn-delete': '',
        onClick: () => onChange(list.filter((_, j) => j !== i)) }, el('i', { className: 'bi bi-trash', 'aria-hidden': 'true' })));
  });
  const add = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-lib-conn-add': '', disabled: list.length >= 24 ? true : null,
    onClick: () => addDialog({ item, shown, list, onAdd: (c) => onChange([...list, c]) }) }, el('i', { className: 'bi bi-plus-lg', 'aria-hidden': 'true' }), ' ' + t('block.conn.add'));
  return el('div', { className: 'bc-lib-variant bc-lib-conn', 'data-lib-conn': '' },
    el('p', { className: 'bc-h' }, t('block.conn.title')),
    list.length ? el('div', {}, ...rows) : el('p', { className: 'bc-muted' }, t('block.conn.none')),
    el('p', {}, add),
    el('p', { className: 'bc-muted' }, t('block.conn.note')));
}

/** The Add connector dialog: click the point, click the direction, choose or type the kind. */
function addDialog({ shown, list, onAdd }) {
  const map = L.previewMap(shown);
  const kinds = [...new Set(list.map((c) => c.kind).concat(['rail', 'desk', 'any']))];
  const st = { point: null, dir: null };
  const NS = 'http://www.w3.org/2000/svg';
  const holder = el('div', { className: 'bc-conn-pick', 'data-conn-pick': '' });
  holder.innerHTML = map.svg;
  const svg = holder.querySelector('svg');
  svg.style.width = '100%'; svg.style.height = 'auto'; svg.style.cursor = 'crosshair'; svg.setAttribute('data-conn-svg', '');
  const mark = document.createElementNS(NS, 'g'); svg.append(mark);
  const say = el('p', { className: 'bc-muted', 'aria-live': 'polite', 'data-conn-say': '' }, t('block.conn.pick.point'));
  const name = el('input', { type: 'text', className: 'bc-input', value: nextName(list), maxLength: 40, 'data-conn-name': '' });
  const kind = el('input', { type: 'text', className: 'bc-input', value: kinds[0], list: 'bc-conn-kinds', maxLength: 24, 'data-conn-kind': '' });
  const dl = el('datalist', { id: 'bc-conn-kinds' }, kinds.map((k) => el('option', { value: k })));
  const mode = el('select', { className: 'select-cc', 'data-conn-mode': '' }, MODES.map((m) => el('option', { value: m }, t('block.mode.' + m))));
  const err = el('p', { className: 'bc-input-err', role: 'alert' });
  const draw = () => {
    mark.replaceChildren();
    const dot = (p, r, fill) => { const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', p[0]); c.setAttribute('cy', p[1]); c.setAttribute('r', r); c.setAttribute('fill', fill); c.setAttribute('stroke', '#0b5fff'); c.setAttribute('stroke-width', '2'); mark.append(c); };
    if (st.point) dot(map.toPx(...st.point), 5, '#fff');
    if (st.point && st.dir !== null) {
      const a = map.toPx(...st.point), rad = st.dir * Math.PI / 180, b = [a[0] + Math.cos(rad) * 36, a[1] - Math.sin(rad) * 36];
      const ln = document.createElementNS(NS, 'line'); ln.setAttribute('x1', a[0]); ln.setAttribute('y1', a[1]); ln.setAttribute('x2', b[0]); ln.setAttribute('y2', b[1]); ln.setAttribute('stroke', '#0b5fff'); ln.setAttribute('stroke-width', '2.5'); mark.append(ln);
      dot(b, 3, '#0b5fff');
    }
  };
  svg.addEventListener('click', (e) => {
    const r = svg.getBoundingClientRect(), k = (map.w || 480) / r.width, px = (e.clientX - r.left) * k, py = (e.clientY - r.top) * k;
    const mm = map.toMm(px, py);
    if (!st.point) { st.point = [num1(mm[0]), num1(mm[1])]; say.textContent = t('block.conn.pick.dir'); }
    else {
      const dx = mm[0] - st.point[0], dy = mm[1] - st.point[1];
      if (Math.hypot(dx, dy) < 1e-6) return;
      let a = Math.atan2(dy, dx) * 180 / Math.PI;
      if (!e.shiftKey) a = Math.round(a / 15) * 15;   // 15 degree steps; Shift = free
      st.dir = a === -180 ? 180 : Math.round(a * 100) / 100;
      say.textContent = t('block.conn.pick.done', { x: st.point[0], y: st.point[1], dir: st.dir });
    }
    draw();
  });
  const redo = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-conn-redo': '', onClick: () => { st.point = null; st.dir = null; say.textContent = t('block.conn.pick.point'); draw(); } }, t('block.conn.pick.again'));
  const f = (label, input) => el('label', { className: 'bc-dlg-field' }, el('span', {}, label), input);
  const dlg = el('dialog', { className: 'bc-dialog', 'aria-label': t('block.conn.add') },
    el('form', { method: 'dialog' },
      el('div', { className: 'dlg-head-cc' }, el('h2', { className: 'bc-h' }, t('block.conn.add'))),
      el('div', { className: 'dlg-body-cc' }, say, holder, el('p', {}, redo), f(t('block.conn.name'), name), f(t('block.conn.kind'), kind), dl, f(t('block.conn.mode'), mode), el('p', { className: 'bc-muted' }, t('block.conn.mode.hint')), err),
      el('div', { className: 'dlg-foot-cc' },
        el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', value: 'ok', 'data-conn-ok': '' }, t('block.conn.add.ok')),
        el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'cancel', formNoValidate: true }, t('dialog.cancel')))));
  dlg.querySelector('[data-conn-ok]').addEventListener('click', (e) => {
    const nm = name.value.trim(), kd = kind.value.trim();
    const bad = !st.point || st.dir === null ? t('block.conn.err.pick') : !nm || list.some((c) => c.name.toLowerCase() === nm.toLowerCase()) ? t('block.conn.err.name') : !KIND_RE.test(kd) ? t('block.conn.err.kind') : '';
    if (bad) { e.preventDefault(); err.textContent = bad; }
  });
  dlg.addEventListener('close', () => {
    const ok = dlg.returnValue === 'ok';
    dlg.remove();
    if (ok) onAdd({ name: name.value.trim(), x: st.point[0], y: st.point[1], dir: st.dir, kind: kind.value.trim(), mode: mode.value });
  });
  document.body.append(dlg);
  dlg.showModal();
}
