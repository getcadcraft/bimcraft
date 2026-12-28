/* SPDX-License-Identifier: Apache-2.0 */
/**
 * psi-junction-ui.js — the Junction heat loss dialog (FX.854), opened from the Envelope schedule: pick a junction, the layers come from
 * the selected elements (psi-junction.js), and it shows ψ on inside and on outside dimensions, the coldest inside surface, fRsi and a
 * picture of the temperatures. A three-way corner and a fixing through one element give a point value χ (psi-junction-3d.js). It reads
 * the model and changes nothing; what is typed here lasts as long as the dialog.
 *
 *   openJunction(host)     host: the Draw tools' one (editor(), model(), viewer(), root)
 *   selectedElements(host) → elementLayers() of what is picked in the model
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { INPUTS } from './energy-bim.js';
import { ENERGY } from './energy-bim-ui.js';
import { JUNCTIONS, RSI, elementLayers, junctionPsi, defaultReach, uOfLayers, thicknessOf } from './psi-junction.js';
import { pointBridge, cornerChi } from './psi-junction-3d.js';
import { atPalette, PALETTES } from './scale-color.js';

/** The elements each junction takes: [the word for it, the kinds of element it can be]. The first is an outside wall, except a fixing's. */
const SLOTS = {
  corner: [['wall', ['wall']], ['wall2', ['wall']]],
  floor: [['wall', ['wall']], ['floor', ['floor', 'roof']]],
  roof: [['wall', ['wall']], ['roof', ['roof', 'floor']]],
  inner: [['wall', ['wall']], ['inner', ['wall']]],
  parapet: [['wall', ['wall']], ['roof', ['roof', 'floor']]],
  corner3: [['wall', ['wall']], ['wall2', ['wall']], ['roof', ['roof', 'floor']]],
  fixing: [['part', ['wall', 'roof', 'floor']]],
};
const KINDS = [...JUNCTIONS, 'corner3', 'fixing'];
const typedLambdas = () => {
  try { return JSON.parse(localStorage.getItem('bimcraft.energy') || 'null')?.lambdas || {}; } catch { return {}; }
};

export function selectedElements(host) {
  const ed = host.editor(), m = host.model?.(), picked = host.viewer?.()?.selection;
  if (!ed || !m || !picked) return [];
  return elementLayers(ed.api, ed.mid, [...picked].map((k) => k - m.keyBase).filter((id) => m.classOf.has(id)), { lambdas: typedLambdas() });
}

const complete = (layers) => layers.every((l) => l.k > 0);
const resistance = (e) => (complete(e.layers) ? 1 / uOfLayers(e.layers) : e.layers.reduce((s, l) => s + (l.k > 0 ? l.d / l.k : 0), 0));
/** The elements a junction starts with: the wall that resists most is the outside one; an inside wall is the one that resists least. */
function firstPick(junction, elements) {
  const of = (slot) => elements.filter((e) => SLOTS[junction][slot][1].includes(e.kind)).sort((x, y) => SLOTS[junction][slot][1].indexOf(x.kind) - SLOTS[junction][slot][1].indexOf(y.kind));
  if (junction === 'corner') { const w = of(0); return [w[0], w[1] || w[0]]; }
  if (junction === 'corner3') { const w = of(0).sort((x, y) => resistance(y) - resistance(x)); return [w[0], w[1] || w[0], of(2)[0]]; }
  if (junction === 'fixing') { const w = of(0).sort((x, y) => resistance(y) - resistance(x)); return [w.find((e) => e.kind === 'wall') || w[0]]; }
  const a = of(0).sort((x, y) => resistance(y) - resistance(x))[0];
  const b = of(1).filter((e) => e !== a);
  if (junction === 'inner') b.sort((x, y) => resistance(x) - resistance(y));
  return [a, b[0]];
}

const fix = (x, n) => (Math.abs(x) < 0.5 * 10 ** -n ? 0 : x).toFixed(n);

/** The section's temperatures, cell by cell, with the lines where one material meets another and the coldest inside point. */
function picture(r, label) {
  const { view, surface: s, at } = r, W = view.x1 - view.x0, H = view.y1 - view.y0, k = 2 * Math.min(420 / W, 420 / H);
  const canvas = el('canvas', { width: Math.round(W * k), height: Math.round(H * k), role: 'img', 'aria-label': label, 'data-psi-picture': '' });
  canvas.style.cssText = 'display:block;max-width:100%;width:' + Math.round(W * k / 2) + 'px;height:auto';
  const g = canvas.getContext('2d');
  const X = (x) => Math.round((x - view.x0) * k), Y = (y) => Math.round((view.y1 - y) * k);
  const nx = s.xs.length, cx = nx - 1, cy = s.ys.length - 1;
  const solid = (i, j) => (i >= 0 && j >= 0 && i < cx && j < cy ? s.cells[j * cx + i] : 0);
  for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
    if (!solid(i, j)) continue;
    const p = j * nx + i, mean = (s.values[p] + s.values[p + 1] + s.values[p + nx] + s.values[p + nx + 1]) / 4;
    g.fillStyle = atPalette('sequential', mean);
    g.fillRect(X(s.xs[i]), Y(s.ys[j + 1]), X(s.xs[i + 1]) - X(s.xs[i]), Y(s.ys[j]) - Y(s.ys[j + 1]));
  }
  g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.beginPath();
  for (let j = 0; j <= cy; j++) for (let i = 0; i <= cx; i++) {
    if (j < cy && solid(i, j) !== solid(i - 1, j)) { g.moveTo(X(s.xs[i]), Y(s.ys[j])); g.lineTo(X(s.xs[i]), Y(s.ys[j + 1])); }
    if (i < cx && solid(i, j) !== solid(i, j - 1)) { g.moveTo(X(s.xs[i]), Y(s.ys[j])); g.lineTo(X(s.xs[i + 1]), Y(s.ys[j])); }
  }
  g.stroke();
  const mark = [Math.max(10, Math.min(canvas.width - 10, X(at[0]))), Math.max(10, Math.min(canvas.height - 10, Y(at[1])))];
  for (const [color, width] of [['#000000', 6], ['#ffffff', 2]]) { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.arc(mark[0], mark[1], 8, 0, 2 * Math.PI); g.stroke(); }
  return canvas;
}

function legend(ti, te) {
  const bar = el('span', { 'aria-hidden': 'true' });
  bar.style.cssText = 'display:inline-block;width:10rem;height:.7rem;margin:0 .5rem;background:linear-gradient(90deg,' + PALETTES.sequential.join(',') + ')';
  return el('p', { className: 'bc-muted' }, te + ' °C', bar, ti + ' °C');
}

export function openJunction(host) {
  const elements = selectedElements(host);
  const byId = new Map(elements.map((e) => [e.id, { ...e, layers: e.layers.map((l) => ({ ...l })) }]));
  const I = ENERGY.inputs || INPUTS;
  const S = { junction: KINDS.find((j) => firstPick(j, elements).every(Boolean)) || 'corner', ids: [], reach: '', height: '', d: '8', k: '50', from: '0', to: '', count: '4', ti: String(I.ti), te: String(I.te) };
  const form = el('div', {}), result = el('div', { 'data-psi-result': '', 'aria-live': 'polite' });
  let run = 0;   // a change while a section is being worked out drops that answer
  const clear = () => { run++; result.replaceChildren(); };
  const pickFirst = () => { S.ids = firstPick(S.junction, [...byId.values()]).map((e) => e?.id ?? null); S.reach = ''; };

  function slot(n) {
    const [word, kinds] = SLOTS[S.junction][n], label = t('env.psi.s.' + word);
    const choices = [...byId.values()].filter((e) => kinds.includes(e.kind)), e = byId.get(S.ids[n]);
    if (!e) return el('p', { className: 'fa-warn', 'data-psi-need': '' }, t('env.psi.need.' + S.junction));
    const order = S.junction === 'inner' && n === 1 ? 'inner' : e.kind === 'wall' ? 'wall' : 'slab';
    return el('fieldset', { 'data-psi-slot': String(n) },
      el('label', { className: 'fa-field' }, el('span', {}, label),
        el('select', { className: 'bc-mb-select field-cc', 'data-psi-element': String(n), onchange: (ev) => { S.ids[n] = Number(ev.target.value); if (n === 0) { S.reach = ''; S.to = ''; } clear(); draw(); } },
          ...choices.map((c) => el('option', { value: String(c.id), selected: c.id === e.id }, (c.name || t('energy.opening')) + ' (#' + c.id + ')')))),
      el('div', { className: 'fa-head' }, el('span', { className: 'bc-muted' }, t('env.psi.order.' + order)),
        el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-psi-reverse': String(n), onclick: () => { e.layers.reverse(); clear(); draw(); } }, t('env.psi.reverse'))),
      el('table', { className: 'bc-qto-table fa-table' },
        el('thead', {}, el('tr', {}, el('th', {}, t('env.psi.col.layer')), el('th', {}, t('env.psi.col.d')), el('th', {}, t('env.psi.col.k')))),
        el('tbody', {}, ...e.layers.map((l, i) => el('tr', {}, el('td', {}, l.name), el('td', {}, String(Math.round(l.d * 10) / 10)),
          el('td', {}, el('input', { type: 'number', step: '0.001', min: '0.001', className: 'bc-input fa-input', value: l.k ?? '', 'data-psi-k': String(n), 'data-psi-layer': String(i), 'aria-label': t('env.psi.k.label', { name: l.name }),
            onchange: (ev) => { const x = Number(ev.target.value); l.k = x > 0 ? x : null; clear(); refresh(ev.target); } })))))));
  }
  const number = (key, label, attrs = {}) => el('label', { className: 'fa-field' }, el('span', {}, label),
    el('input', { type: 'number', step: 'any', className: 'bc-input fa-input', value: S[key], 'data-psi-in': key, ...attrs, onchange: (ev) => { S[key] = ev.target.value.trim(); clear(); } }));

  const ready = () => S.ids.length === SLOTS[S.junction].length && S.ids.every((id) => byId.has(id));
  const known = () => S.ids.every((id) => complete(byId.get(id).layers));
  const reachDefault = () => { const wall = byId.get(S.ids[0]); return complete(wall.layers) ? String(Math.round(defaultReach(wall.layers))) : ''; };
  /** After a typed conductivity, without drawing the form again (the keyboard stays where it was). */
  function refresh(from) {
    for (const box of form.querySelectorAll('[data-psi-k]')) if (box !== from) box.value = byId.get(S.ids[box.getAttribute('data-psi-k')]).layers[box.getAttribute('data-psi-layer')].k ?? '';
    const go = form.querySelector('[data-psi-run]'), reach = form.querySelector('[data-psi-in="reach"]');
    if (go) go.disabled = !known();
    const note = form.querySelector('[data-psi-need-k]');
    if (note) note.hidden = known();
    if (reach) reach.placeholder = reachDefault();
  }
  const extras = () => {
    if (S.junction === 'floor' || S.junction === 'inner') return [number('reach', t('env.psi.reach'), { min: 0, placeholder: reachDefault() })];
    if (S.junction === 'parapet') return [number('height', t('env.psi.height'), { min: 0, placeholder: '300' }), number('reach', t('env.psi.reach'), { min: 0, placeholder: reachDefault() })];
    if (S.junction !== 'fixing') return [];
    return [number('d', t('env.psi.fix.d'), { min: 0 }), number('k', t('env.psi.fix.k'), { min: 0 }), number('from', t('env.psi.fix.from')),
      number('to', t('env.psi.fix.to'), { placeholder: String(Math.round(thicknessOf(byId.get(S.ids[0]).layers))) }), number('count', t('env.psi.fix.count'), { min: 0 })];
  };
  const cold = (fRsi, ti, te) => {
    const at = fix(te + fRsi * (ti - te), 1);
    return [el('p', { 'data-psi-frsi': '' }, t('env.psi.res.frsi', { f: fix(fRsi, 2) })), el('p', { 'data-psi-cold': '' }, t('env.psi.res.cold', { t: at, ti: S.ti, te: S.te }))];
  };
  const unsettled = (r) => (r.converged ? [] : [el('p', { className: 'fa-warn' }, t('env.psi.res.unsettled'))]);
  /** The point values: a fixing through one element, and the corner of two walls and a roof. */
  function point(picked, ti, te) {
    if (S.junction === 'corner3') {
      const r = cornerChi(picked[0].layers, picked[1].layers, picked[2].layers);
      return [el('p', {}, el('strong', { 'data-psi-int': '' }, t('env.psi.res.chi.int', { chi: fix(r.chiInternal, 3) }))),
        el('p', {}, el('strong', { 'data-psi-ext': '' }, t('env.psi.res.chi.ext', { chi: fix(r.chiExternal, 3) }))),
        el('p', { className: 'bc-muted' }, t('env.psi.res.chi.note')), ...cold(r.fRsi, ti, te),
        el('p', { 'data-psi-edges': '' }, t('env.psi.res.edges', { walls: fix(r.psi.ab.internal, 3), a: fix(r.psi.ar.internal, 3), b: fix(r.psi.br.internal, 3) })),
        ...unsettled(r)];
    }
    const [part] = picked, to = S.to === '' ? thicknessOf(part.layers) : Number(S.to), count = Number(S.count);
    const r = pointBridge(part.layers, { d: Number(S.d), k: Number(S.k), from: Number(S.from), to }, { rsi: part.kind === 'wall' ? RSI.side : RSI.up });
    return [el('p', {}, el('strong', { 'data-psi-chi': '' }, t('env.psi.res.chi.fix', { chi: fix(r.chi, 4) }))),
      ...(count > 0 ? [el('p', { 'data-psi-du': '' }, t('env.psi.res.chi.u', { n: S.count, u: fix(r.u, 3), with: fix(r.u + count * r.chi, 3) }))] : []),
      ...cold(r.fRsi, ti, te), ...unsettled(r)];
  }

  function workOut() {
    const picked = S.ids.map((id) => byId.get(id)), [a, b] = picked;
    const say = (text) => result.replaceChildren(el('p', { className: 'fa-warn', 'data-psi-error': '' }, text));
    const ti = Number(S.ti), te = Number(S.te);
    if (S.ti === '' || S.te === '' || !(ti > te)) return say(t('env.psi.err.temp'));
    const mine = ++run;
    result.replaceChildren(el('p', { className: 'bc-muted' }, t('env.psi.working')));
    setTimeout(() => {
      if (mine !== run || !dialog.open) return;
      const failed = (e) => { console.error(e); return say(e.key ? t(e.key) : t('env.psi.err.failed', { why: String(e.message || e) })); };
      if (S.junction === 'corner3' || S.junction === 'fixing') {
        try { return result.replaceChildren(...point(picked, ti, te)); } catch (e) { return failed(e); }
      }
      let r;
      try { r = junctionPsi(S.junction, a.layers, b.layers, { reach: S.reach === '' ? null : Number(S.reach), height: S.height === '' ? null : Number(S.height) }); }
      catch (e) { return failed(e); }
      const coldest = fix(te + r.fRsi * (ti - te), 1);
      const name = (f) => t('env.psi.s.' + SLOTS[S.junction][f.slot === 'a' ? 0 : 1][0]);
      result.replaceChildren(
        el('p', {}, el('strong', { 'data-psi-int': '' }, t('env.psi.res.int', { psi: fix(r.psiInternal, 3) }))),
        el('p', {}, el('strong', { 'data-psi-ext': '' }, t('env.psi.res.ext', { psi: fix(r.psiExternal, 3) }))),
        el('p', { className: 'bc-muted' }, t('env.psi.res.dims')),
        el('p', { 'data-psi-frsi': '' }, t('env.psi.res.frsi', { f: fix(r.fRsi, 2) })),
        el('p', { 'data-psi-cold': '' }, t('env.psi.res.cold', { t: coldest, ti: S.ti, te: S.te })),
        picture(r, t('env.psi.pic', { t: coldest })), legend(S.ti, S.te),
        ...r.flanks.map((f) => el('p', { 'data-psi-flank': f.slot }, t('env.psi.res.flank', { name: name(f), u: fix(f.u, 3), int: fix(f.internal, 3), ext: fix(f.external, 3) }))),
        el('p', { 'data-psi-l2d': '' }, t('env.psi.res.l2d', { l2d: fix(r.l2d, 3) })),
        ...unsettled(r));
    }, 30);
    return null;
  }

  function draw() {
    const full = ready();
    form.replaceChildren(
      el('label', { className: 'fa-field' }, el('span', {}, t('env.psi.j')),
        el('select', { className: 'bc-mb-select field-cc', 'data-psi-junction': '', onchange: (ev) => { S.junction = ev.target.value; pickFirst(); clear(); draw(); } },
          ...KINDS.map((j) => el('option', { value: j, selected: j === S.junction }, t('env.psi.j.' + j))))),
      ...(full ? SLOTS[S.junction].map((x, n) => slot(n)) : [el('p', { className: 'fa-warn', 'data-psi-need': '' }, t(elements.length ? 'env.psi.need.' + S.junction : 'env.psi.none'))]),
      ...(full ? [el('div', { className: 'as-form' },
        ...extras(),
        number('ti', t('env.psi.ti')), number('te', t('env.psi.te'))),
        el('p', { className: 'fa-warn', 'data-psi-need-k': '', hidden: known() }, t('env.psi.need.k')),
        el('div',{ className: 'fa-head' }, el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-psi-run': '', disabled: !known(), onclick: workOut }, t('env.psi.run')))] : []));
  }

  const dialog = el('dialog', { className: 'bc-dialog bc-dialog-wide', 'data-psi-dialog': '', 'aria-label': t('env.psi.title') },
    el('h2', { className: 'bc-h' }, t('env.psi.title')),
    el('p', {}, t('env.psi.intro')),
    el('p', { className: 'fa-warn', 'data-psi-check': '' }, t('env.psi.check')),
    form, result,
    el('p', { className: 'bc-muted' }, t('env.psi.assume')),
    el('div', { className: 'bc-dialog-actions' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-psi-close': '', onclick: () => dialog.close() }, t('env.psi.close'))));
  dialog.addEventListener('close', () => { run++; dialog.remove(); });
  dialog.addEventListener('keydown', (ev) => ev.stopPropagation());   // the app's keys stay out of the boxes
  pickFirst(); draw();
  host.root.append(dialog);
  dialog.showModal();
  return dialog;
}
