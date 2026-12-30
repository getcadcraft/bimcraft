/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/fittings-ui.js — FX.1357: the "Fittings" panel of the pipe tool. Two parts, both worked out by engines with node tests
 * (mep/fittings-catalog.js, mep/parallel-run.js):
 *   1. the fittings catalogue for the pipe in the tool bar (material, size) and a joint type: ONLY the valid combinations are listed (elbows long, short and
 *      45 degree, tees, reducers, flanges) with their real dimensions and the minimum straight piece between two fittings;
 *   2. a parallel run: the picked run copied beside itself at a typed spacing (default: half of both outside sizes, the insulation and a gap), left or right
 *      of its direction, optionally higher or lower; one undo step.
 *
 *   3. a run along a picked wall or beam, a typed gap clear of its face, on one side or the other, at a typed height.
 *
 *   mountFittings({ doc, t, L, opts: () => { mat, size, system }, picked: () => run | null, onParallel({ spacing, side, dz }) → string | null (a refusal),
 *                   pickedRef: () => { kind: 'wall' | 'beam', name } | null, onFollow({ gap, side, z }) → string | null }) → { toggle(), hide(), on() }
 * Every dimension comes from public standards typed in fittings-catalog.js (status `unchecked` until a person compares it with their copy; said in the panel).
 */
import { boxReader } from '../model-units.js';
import { offer, jointsFor, NPS_LIST, STATUS, minStraight, elbow } from './fittings-catalog.js';
import { spacingFor } from './parallel-run.js';

/** The drag data type of a chip of this panel (pipes-3d-ui.js reads it at the drop). */
export const DRAG_TYPE = 'application/x-cc-mepdrop';

export function mountFittings({ doc, t, L, opts, picked, onParallel, onCatalog = () => null, pickedRef = () => null, onFollow = () => null, chips = () => [], bearingFaults = () => [] }) {
  let host = null, joint = '', on = false;
  const tt = (k, vars, fb) => { const s = t(k, vars); return s && s !== k ? s : fb; };
  const mm = (s) => boxReader(t)(s, 'mm');   // MW.1780: the boxes' labels say mm; a typed unit or a sum is read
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
      // the picked steel run's own fittings at these lengths (a pipe spec's fittings table, when the run has one, comes first)
      const pr = picked();
      if (pr && pr.kind === 'pipe' && pr.mat === 'steel') {
        const box = doc.createElement('input'); box.type = 'checkbox'; box.checked = !!pr.catalogue; box.setAttribute('data-fit-draw', '');
        const msg = doc.createElement('div'); msg.setAttribute('data-fit-draw-msg', '');
        box.addEventListener('change', () => { msg.textContent = onCatalog(box.checked) || ''; });
        host.append(field(tt('mep.fit.draw', null, 'Draw the picked run\'s elbows, tees and reducers at these lengths'), box), msg);
      }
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
        const a = mm(sp.value), b = dz.value.trim() === '' ? { ok: true, value: 0 } : mm(dz.value);
        if (!a.ok || !b.ok) { msg.textContent = (a.ok ? b : a).why; return; }
        const spacing = a.value, z = b.value;
        if (!(spacing > 0)) { msg.textContent = tt('mep.par.err.spacing', null, 'Type a spacing above zero.'); return; }
        const why = onParallel({ spacing, side: Number(side.value), dz: z });
        msg.textContent = why || tt('mep.par.done', null, 'Parallel run drawn.');
      });
      host.append(go, msg);
    }
    // ---- valves and a branch, dragged onto a pipe ----
    const list = chips();
    if (list.length) {
      const h4 = doc.createElement('div'); h4.style.cssText = 'font-weight:600;border-top:1px solid var(--pen-2,#9aa3ad);padding-top:.4rem;margin-top:.4rem'; h4.textContent = tt('mep.drop.title', null, 'Drag onto a pipe'); host.appendChild(h4);
      const bar = doc.createElement('div'); bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:.3rem;margin:.25rem 0';
      for (const c of list) {
        const b = doc.createElement('button'); b.type = 'button'; b.className = 'btn-line btn-xs-cc'; b.draggable = true; b.setAttribute('data-drop-chip', c.id); b.textContent = c.label; b.style.cursor = 'grab';
        b.addEventListener('dragstart', (e) => { e.dataTransfer.setData(DRAG_TYPE, c.id); e.dataTransfer.effectAllowed = 'copy'; });
        bar.appendChild(b);
      }
      const d = doc.createElement('div'); d.style.cssText = 'opacity:.75'; d.textContent = tt('mep.drop.hint', null, 'A valve dropped on a pipe splits it there. A branch dropped on a pipe starts a run from it: click where it ends and the tee is made.');
      host.append(bar, d);
    }
    // ---- pipes drawn in a direction their system does not allow (Systems browser: Straight runs) ----
    const off = bearingFaults();
    if (off.length) {
      const h5 = doc.createElement('div'); h5.style.cssText = 'font-weight:600;border-top:1px solid var(--pen-2,#9aa3ad);padding-top:.4rem;margin-top:.4rem'; h5.textContent = tt('mep.bearing.title', null, 'Fittings check');
      const ul = doc.createElement('ul'); ul.setAttribute('data-fit-bearing', ''); ul.style.cssText = 'margin:.2rem 0;padding-left:1.1rem';
      for (const f of off.slice(0, 50)) {
        const li = doc.createElement('li'); li.setAttribute('data-why', f.why);
        li.textContent = tt('mep.bearing.row', { name: f.name, leg: f.leg + 1, angle: f.angle }, `${f.name}, leg ${f.leg + 1} (${f.angle}°): direction not allowed for this system`);
        ul.appendChild(li);
      }
      host.append(h5, ul);
    }
    // ---- along a wall or a beam ----
    const h3 = doc.createElement('div'); h3.style.cssText = 'font-weight:600;border-top:1px solid var(--pen-2,#9aa3ad);padding-top:.4rem;margin-top:.4rem'; h3.textContent = tt('mep.follow.title', null, 'Follow a wall or beam'); host.appendChild(h3);
    const ref = pickedRef();
    const fi = doc.createElement('div'); fi.setAttribute('data-follow-info', '');
    fi.textContent = ref ? tt(ref.kind === 'wall' ? 'mep.follow.wall' : 'mep.follow.beam', { name: ref.name }, `Picked ${ref.kind}: ${ref.name}`) : tt('mep.follow.none', null, 'Pick a wall or a beam first.');
    host.appendChild(fi);
    if (ref) {
      const gap = doc.createElement('input'); gap.type = 'text'; gap.className = 'bc-input bc-num'; gap.size = 6; gap.value = '50'; gap.setAttribute('data-follow-gap', '');
      const z = doc.createElement('input'); z.type = 'text'; z.className = 'bc-input bc-num'; z.size = 7; z.value = String(Math.round(opts().z || 0)); z.setAttribute('data-follow-z', '');
      const side = doc.createElement('select'); side.className = 'field-cc'; side.setAttribute('data-follow-side', '');
      for (const [v, k, fb] of [['1', 'mep.follow.side1', 'One side'], ['-1', 'mep.follow.side2', 'Other side']]) { const op = doc.createElement('option'); op.value = v; op.textContent = tt(k, null, fb); side.appendChild(op); }
      host.append(field(tt('mep.follow.gap', null, 'Clear of the face (mm)'), gap), field(tt('mep.par.side', null, 'Side'), side), field(tt('mep.follow.z', null, 'Height (mm)'), z));
      const go = doc.createElement('button'); go.type = 'button'; go.className = 'btn-plot btn-sm-cc'; go.setAttribute('data-follow-go', ''); go.textContent = tt('mep.follow.go', null, 'Draw along it');
      const msg = doc.createElement('div'); msg.setAttribute('data-follow-msg', ''); msg.style.margin = '.25rem 0';
      go.addEventListener('click', () => {
        const a = mm(gap.value), b = mm(z.value);
        if (!a.ok || !b.ok) { msg.textContent = (a.ok ? b : a).why; return; }
        const g = a.value, h = b.value;
        if (!(g >= 0) || !Number.isFinite(h)) { msg.textContent = tt('mep.follow.err', null, 'Type a clear distance of zero or more, and a height.'); return; }
        const why = onFollow({ gap: g, side: Number(side.value), z: h });
        msg.textContent = why || tt('mep.follow.done', null, 'Run drawn.');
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
