/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ui/cadpanel.js — the CadCraft side of Fluid power 3D: "Send circuit to 3D" (optionally with a run, so the hoses can say "from a run") and the list of what the 3D
 * model has that the diagram lacks, each with "Select on the drawing". Nothing is changed in the drawing; nothing is sent without a button press.
 * Uses only globalThis.ccFluidPower's public calls: readCircuitFromDrawing(api) and run(circuit).
 */
import { openLink } from './channel.js';
import { circuitSig, unplacedParts } from '../lib/fluidpower3d/outofdate.js';

const el = (tag, attrs = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (v === false || v === null || v === undefined) continue; if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v); } n.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false)); return n; };

/** The highest pressure each net reaches in a run result (Pa gauge): series "<net>.p". */
export function netMaxOf(result) {
  const out = {};
  for (const [k, v] of Object.entries((result && result.series) || {})) {
    const m = /^(.+)\.p$/.exec(k);
    if (!m || !v || !v.length) continue;
    let mx = -Infinity; for (const x of v) if (x > mx) mx = x;
    if (Number.isFinite(mx)) out[m[1]] = mx;
  }
  return out;
}

export function activateCad(api, host) {
  const t = host.t, link = openLink();
  const L = (k, vars = {}) => api.t(k, vars);
  const status = el('p', { role: 'status', 'data-fp3d': 'cad-status' });
  const say = (m) => { status.textContent = m; try { api.status && api.status(m); } catch { /* */ } };
  const list = el('div', { 'data-fp3d': 'cad-pending' });
  let info = null, sentSig = null, sentWithRun = false, tm = 0;
  const current = () => { try { const F = host.fluid(); return F ? F.readCircuitFromDrawing(api).circuit : null; } catch { return null; } };
  // FX.811: the diagram changed after it was sent: 3D is out of date (the shell's ccStale banner when there is one)
  const staleText = L('fp3d.cad.stale');
  const staleGo = L('fp3d.cad.stale.send');
  let staleBox;
  if (window.ccStale) staleBox = window.ccStale.banner('fluidpower3d:sent', { inputs: current, text: staleText, button: staleGo, regenerate: () => send(sentWithRun) });
  else {
    staleBox = el('div', { class: 'cc-stale', role: 'status', 'data-cc-stale': 'fluidpower3d:sent' }, el('span', {}, staleText), el('button', { type: 'button', class: 'btn-line cc-stale-go', onclick: () => send(sentWithRun).catch(() => {}) }, staleGo));
    staleBox.refresh = () => { const c = current(); staleBox.hidden = !(sentSig && c && circuitSig(c) !== sentSig); return !staleBox.hidden; };
    staleBox.hidden = true;
  }
  // BimCraft hears the diagram's current signature so its hose schedule can say the diagram moved on
  async function publishDiagram() {
    const c = current(); if (!c || !(c.parts || []).length) return;
    await link.put('diagram', { file: host.fileName(), sig: circuitSig(c), at: new Date().toISOString() });
    link.post({ kind: 'diagram' });
  }
  async function send(withRun) {
    const F = host.fluid();
    if (!F) { say(L('fp3d.cad.nofluid')); return; }
    const r = F.readCircuitFromDrawing(api);
    info = r.info || null;
    if (!r.circuit || !(r.circuit.parts || []).length) { say(L('fp3d.cad.empty')); return; }
    const left = unplacedParts(r.circuit);
    const msg = { format: 'cadcraft-fluidpower-link', version: 1, circuit: r.circuit, source: { app: 'cadcraft', file: host.fileName() }, sentAt: new Date().toISOString(), sig: circuitSig(r.circuit) };
    let ran = '';
    if (withRun) {
      say(L('fp3d.cad.running'));
      const run = await F.run(r.circuit, {});
      if (run && run.ok && run.result) { msg.results = { netMax: netMaxOf(run.result) }; ran = L('fp3d.cad.withrun'); }
      else { say(L('fp3d.cad.runfailed')); return; }
    }
    await link.put('circuit', msg);
    link.post({ kind: 'circuit', sentAt: msg.sentAt });
    sentWithRun = !!withRun;
    try { if (window.ccStale) window.ccStale.mark('fluidpower3d:sent', r.circuit); } catch { /* no stale helper */ }
    sentSig = msg.sig; staleBox.refresh();
    publishDiagram();
    say(L('fp3d.cad.sent', { parts: r.circuit.parts.length, ran }) + (left.length
      ? ' ' + L('fp3d.cad.unplaced', { n: left.length, list: left.map((u) => u.id + ' (' + u.type + '): ' + L(u.reason === 'shaft' ? 'fp3d.unplaced.shaft' : 'fp3d.unplaced.noports')).join('; ') }) : ''));
  }
  async function showPending() {
    const p = await link.get('pending');
    if (!p || !(p.rows || []).length) { list.replaceChildren(el('p', {}, L('fp3d.cad.nopending'))); return; }
    list.replaceChildren(el('p', {}, L('fp3d.cad.pending')), el('ul', {}, p.rows.map((r) => el('li', { 'data-part': r.part || '' }, r.text + ' ',
      el('button', { type: 'button', class: 'btn-line btn-xs-cc', 'data-fp3d-act': 'cad-select', onclick: () => {
        const F = host.fluid(); let ids = null;
        try { const cur = F && F.readCircuitFromDrawing(api); info = cur && cur.info || info; ids = info && info.entityOfPart && info.entityOfPart[r.part]; } catch { ids = null; }
        if (ids === null || ids === undefined) { say(L('fp3d.cad.notondrawing', { part: r.part })); return; }
        host.select(Array.isArray(ids) ? ids : [ids]);
      } }, L('fp3d.cad.select'))))));
  }
  const pal = host.palette({ id: 'fluid3d', title: L('fp3d.name'), icon: 'bi-box', side: 'right', render: (root) => {
    root.append(el('p', {}, L('fp3d.notice')),
      el('div', {}, el('button', { type: 'button', class: 'btn-plot btn-xs-cc', 'data-fp3d-act': 'cad-send', onclick: () => send(false).catch((e) => say(String(e.message || e))) }, L('fp3d.cad.send')), ' ',
        el('button', { type: 'button', class: 'btn-line btn-xs-cc', 'data-fp3d-act': 'cad-send-run', onclick: () => send(true).catch((e) => say(String(e.message || e))) }, L('fp3d.cad.sendrun'))),
      staleBox, status, el('h4', {}, L('fp3d.cad.from3d')), el('button', { type: 'button', class: 'btn-line btn-xs-cc', 'data-fp3d-act': 'cad-refresh', onclick: () => showPending() }, L('fp3d.cad.refresh')), list);
    showPending();
  } });
  link.on((m) => { if (m && m.kind === 'pending') showPending(); });
  let off = null;
  try { off = api.doc.on(() => { clearTimeout(tm); tm = setTimeout(() => { try { staleBox.refresh(); publishDiagram().catch(() => {}); } catch { /* */ } }, 300); }); } catch { off = null; }
  setTimeout(() => publishDiagram().catch(() => {}), 500);
  window.ccFluid3dCad = { host, send, showPending, link, staleBox, publishDiagram };
  api.onDeactivate(() => { clearTimeout(tm); try { if (typeof off === 'function') off(); } catch { /* */ } try { pal.remove(); } catch { /* gone */ } link.close(); if (window.ccFluid3dCad) delete window.ccFluid3dCad; });
}
