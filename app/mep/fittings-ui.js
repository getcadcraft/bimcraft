/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/fittings-ui.js — FX.1357: the "Fittings" panel of the pipe tool. Two parts, both worked out by engines with node tests
 * (mep/fittings-catalog.js, mep/parallel-run.js):
 *   1. the fittings catalogue for the pipe in the tool bar (material, size) and a joint type: ONLY the valid combinations are listed (elbows long, short and
 *      45 degree, tees, reducers, flanges) with their real dimensions and the minimum straight piece between two fittings;
 *   2. a parallel run: the picked run copied beside itself at a typed spacing (default: half of both outside sizes, the insulation and a gap), left or right
 *      of its direction, optionally higher or lower; one undo step.
 *
 *   mountFittings({ doc, t, L, opts: () => { mat, size, system }, picked: () => run | null, onParallel({ spacing, side, dz }) → string | null (a refusal) }) → { toggle(), hide(), on() }
 * Every dimension comes from public standards typed in fittings-catalog.js (status `unchecked` until a person compares it with their copy; said in the panel).
 */
import { offer, jointsFor, NPS_LIST, STATUS, minStraight, elbow } from './fittings-catalog.js';
import { spacingFor } from './parallel-run.js';

export function mountFittings({ doc, t, L, opts, picked, onParallel }) {
  let host = null, joint = '', on = false;
  const tt = (k, vars, fb) => { const s = t(k, vars); return s && s !== k ? s : fb; };
  const nps = (size) => { const s = String(size ?? '').replace(/["″\s]|in$/g, ''); return NPS_LIST.includes(s) ? s : null; };
  const NAMES = { 'elbow-90-long': 'Elbow 90, long radius', 'elbow-90-short': 'Elbow 90, short radius', 'elbow-45-long': 'Elbow 45, long radius' };
  const nameOf = (o) => (NAMES[o.id] ? tt('mep.fit.' + o.id, null, NAMES[o.id]) : o.kind === 'tee' ? tt('mep.fit.tee', { run: o.id.split('-')[1].split('x')[0], branch: o.branch }, `Tee ${o.id.split('-')[1].split('x')[0]} x ${o.branch}`) : o.kind === 'reducer' ? tt('mep.fit.reducer', { big: o.id.split('-')[1].split('x')[0], small: o.small }, `Reducer ${o.id.split('-')[1].split('x')[0]} x ${o.small}`) : tt('mep.fit.flange', null, 'Weld neck flange, class 150'));
  const dims = (o) => (o.kind === 'elbow' ? tt('mep.fit.d.elbow', { a: L(o.A) }, `center to end ${L(o.A)}`) : o.kind === 'tee' ? tt('mep.fit.d.tee', { c: L(o.C) }, `center to end ${L(o.C)} (run and branch)`) : o.kind === 'reducer' ? tt('mep.fit.d.reducer', { h: L(o.H) }, `length ${L(o.H)}`) : tt('mep.fit.d.flange', { o: L(o.O), c: L(o.C), y: L(o.Y), n: o.bolts, d: o.boltIn }, `OD ${L(o.O)}, thickness ${L(Math.round(o.C))}, hub length ${L(o.Y)}, ${o.bolts} bolts of ${o.boltIn} in`));

  function field(label, node) { const w = doc.createElement('label'); w.style.cssText = 'display:inline-flex;gap:.35rem;align-items:center;margin:.15rem .6rem .15rem 0'; const s = doc.createElement('span'); s.textContent = label; w.append(s, node); return w; }
  function render() {
    if (!host) {
      host = doc.createElement('div');
      host.setAttribute('data-fittings-panel', '');
      host.style.cssText = 'position:fixed;z-index:60;right:1rem;bottom:1rem;width:min(30rem,calc(100vw - 2rem));max-height:70vh;overflow:auto;padding:.6rem;border:1px solid var(--pen-2,#3b4350);border-radius:4px;background:var(--sheet-2,#fff);color:var(--ink,#1d232b);font:13px/1.35 system-ui,sans-serif;box-shadow:var(--card-shadow,0 2px 8px #0003)';
      doc.body.appendChild(host);
    }
    host.hidden = !on;
    if (!on) return;
    host.replaceChildren();
    const o = opts(), n = nps(o.size), joints = jointsFor(o.mat === 'steel' || o.mat === 'copper' || o.mat === 'pvc' || o.mat === 'pex' ? o.mat : 'steel');
    if (!joints.includes(joint)) joint = joints[0] || '';
    const head = doc.createElement('div'); head.style.cssText = 'display:flex;justify-content:space-between;align-items:center;font-weight:600;margin-bottom:.3rem';
    const ht = doc.createElement('span'); ht.textContent = tt('mep.fit.title', null, 'Fittings and parallel runs');
    const x = doc.createElement('button'); x.type = 'button'; x.className = 'btn-line btn-xs-cc'; x.setAttribute('data-fit-close', ''); x.textContent = tt('mep.fit.close', null, 'Close'); x.addEventListener('click', () => api.hide());
    head.append(ht, x); host.appendChild(head);
    // ---- the catalogue ----
    const h1 = doc.createElement('div'); h1.style.fontWeight = '600'; h1.textContent = tt('mep.fit.catalogue', { mat: o.mat, size: o.size }, `Fittings for ${o.mat} ${o.size}`); host.appendChild(h1);
    const sel = doc.createElement('select'); sel.className = 'field-cc'; sel.setAttribute('data-fit-joint', '');
    for (const j of joints) { const op = doc.createElement('option'); op.value = j; op.textContent = tt('mep.fit.joint.' + j, null, j); if (j === joint) op.selected = true; sel.appendChild(op); }
    sel.addEventListener('change', () => { joint = sel.value; render(); });
    host.appendChild(field(tt('mep.fit.jointlabel', null, 'Joint'), sel));
    if (!n) { const p = doc.createElement('div'); p.setAttribute('data-fit-none', ''); p.textContent = tt('mep.fit.nosize', { size: o.size }, `No catalogue entry for size ${o.size} in this material (sizes: ${NPS_LIST.join(', ')} in).`); host.appendChild(p); }
    else {
      const list = offer({ mat: o.mat, nps: n, joint });
      const tb = doc.createElement('table'); tb.setAttribute('data-fit-list', ''); tb.style.cssText = 'border-collapse:collapse;width:100%';
      for (const f of list) {
        const tr = doc.createElement('tr'); tr.setAttribute('data-fit', f.id);
        const a = doc.createElement('td'), b = doc.createElement('td');
        a.style.cssText = b.style.cssText = 'border-top:1px solid var(--pen-2,#9aa3ad);padding:.15rem .3rem';
        a.textContent = nameOf(f); b.textContent = dims(f);
        tr.append(a, b); tb.appendChild(tr);
      }
      host.appendChild(tb);
      const od = Number(o.od) || 0;
      const ms = minStraight({ od: od || 60, joint });
      const p = doc.createElement('div'); p.setAttribute('data-fit-min', ''); p.style.margin = '.25rem 0';
      p.textContent = tt('mep.fit.min', { len: L(ms) }, `Least straight piece between two fittings: ${L(ms)} (a drawing default, the larger of 50 mm and one outside diameter).`);
      host.appendChild(p);
    }
    const note = doc.createElement('div'); note.style.cssText = 'opacity:.75;margin:.2rem 0 .5rem'; note.setAttribute('data-fit-status', STATUS);
    note.textContent = tt('mep.fit.status', null, 'Dimensions follow ASME B16.9 (butt-welding fittings) and B16.5 class 150 (flanges), typed from the published tables and not yet checked against a copy of the standard. Check before you order.');
    host.appendChild(note);
    // ---- the parallel run ----
    const h2 = doc.createElement('div'); h2.style.cssText = 'font-weight:600;border-top:1px solid var(--pen-2,#9aa3ad);padding-top:.4rem'; h2.textContent = tt('mep.par.title', null, 'Parallel run'); host.appendChild(h2);
    const r = picked();
    const info = doc.createElement('div'); info.setAttribute('data-par-info', '');
    info.textContent = r ? tt('mep.par.picked', { system: r.system || '', size: r.size || '' }, `Picked run: ${r.system || ''} ${r.size || ''}`) : tt('mep.par.none', null, 'Pick a pipe run first (Select tool, or click it with the pipe tool on).');
    host.appendChild(info);
    if (r) {
      const od = (r.sec?.od || 60), def = spacingFor(od, { insulation: r.insulation || 0 });
      const sp = doc.createElement('input'); sp.type = 'text'; sp.className = 'bc-input bc-num'; sp.size = 7; sp.value = String(def); sp.setAttribute('data-par-spacing', '');
      const side = doc.createElement('select'); side.className = 'field-cc'; side.setAttribute('data-par-side', '');
      for (const [v, k, fb] of [['1', 'mep.par.left', 'Left of its direction'], ['-1', 'mep.par.right', 'Right of its direction']]) { const op = doc.createElement('option'); op.value = v; op.textContent = tt(k, null, fb); side.appendChild(op); }
      const dz = doc.createElement('input'); dz.type = 'text'; dz.className = 'bc-input bc-num'; dz.size = 6; dz.value = '0'; dz.setAttribute('data-par-dz', '');
      host.append(field(tt('mep.par.spacing', null, 'Center to center (mm)'), sp), field(tt('mep.par.side', null, 'Side'), side), field(tt('mep.par.dz', null, 'Higher by (mm)'), dz));
      const go = doc.createElement('button'); go.type = 'button'; go.className = 'btn-plot btn-sm-cc'; go.setAttribute('data-par-go', ''); go.textContent = tt('mep.par.go', null, 'Draw the parallel run');
      const msg = doc.createElement('div'); msg.setAttribute('data-par-msg', ''); msg.style.margin = '.25rem 0';
      go.addEventListener('click', () => {
        const spacing = Number(String(sp.value).replace(',', '.')), z = Number(String(dz.value).replace(',', '.')) || 0;
        if (!(spacing > 0)) { msg.textContent = tt('mep.par.err.spacing', null, 'Type a spacing above zero.'); return; }
        const why = onParallel({ spacing, side: Number(side.value), dz: z });
        msg.textContent = why || tt('mep.par.done', null, 'Parallel run drawn.');
      });
      host.append(go, msg);
    }
  }
  const api = {
    toggle() { on = !on; render(); return on; },
    show() { on = true; render(); }, hide() { on = false; render(); }, on: () => on, refresh() { if (on) render(); },
  };
  return api;
}
