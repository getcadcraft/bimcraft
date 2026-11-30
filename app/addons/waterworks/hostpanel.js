/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hostpanel.js — the Network fold of WaterWorks in BimCraft, CadCraft and SuperCad Studio (0.12 WN.16): where the network comes from (the host's objects, or an EPANET
 * .inp file), the units, what the host said about it, Solve, the results drawn back in the host's own way (colour by pressure, velocity or head loss, with labels, one
 * undo step there) and the file out. The studies below it are CivilCraft's panel, unchanged. DOM here; the rules are in lib/hosts/hostnet.js.
 */
import { el, field, numInput, select, download } from './ui.js';

const fx = (v, d = 1) => (Number.isFinite(v) ? Number(v).toLocaleString('en-US', { maximumFractionDigits: d }) : '–');

export function mountHostPanel(ctx) {
  const { t, host, net, HN, water } = ctx;
  const status = el('p', { className: 'wn-note', role: 'status', 'data-wnh-status': '' });
  const say = (m) => { status.textContent = m || ''; };
  const info = el('div', { 'data-wnh-info': '' }), resOut = el('div', { 'data-wnh-result': '' });
  const units = select([['ft', t('wnh.units.us')], ['m', t('wnh.units.si')]], net.units);
  const tol = numInput(0.05, { min: 0.001, step: '0.01' }), cDef = numInput(130, { min: 10, max: 200 });
  const mapBox = el('textarea', { rows: 8, spellcheck: 'false', 'data-wnh-map': '' }, net.mapping);
  const mode = select([['pressure', t('wnh.mode.pressure')], ['velocity', t('wnh.mode.velocity')], ['headloss', t('wnh.mode.headloss')]], 'pressure');
  const file = el('input', { type: 'file', accept: '.inp,.txt', 'data-wnh-file': '', hidden: true });
  const errText = (e) => String((e && e.message) || e);

  const showInfo = () => {
    const w = net.water, r = net.report;
    const kids = [];
    if (w) kids.push(el('p', { 'data-wnh-summary': '' }, t('wnh.summary', { source: net.source === 'inp' ? t('wnh.src.inp') : t('wnh.src.host'), nodes: w.nodes.length, pipes: w.pipes.length, res: w.nodes.filter((n) => n.kind === 'reservoir').length, tanks: w.nodes.filter((n) => n.kind === 'tank').length, u: net.units === 'm' ? 'm' : 'ft' })));
    else kids.push(el('p', { className: 'wn-note' }, t('wnh.empty')));
    if (r) for (const x of r.warnings.slice(0, 12)) kids.push(el('p', { className: 'wn-note', 'data-wnh-warn': x.code }, t('wnh.warn.' + x.code, { id: x.id || '', n: x.n || '' })));
    for (const n of net.notes || []) kids.push(el('p', { className: 'wn-note' }, n));
    info.replaceChildren(...kids);
  };
  net.listeners.add(showInfo);

  const setNet = (w, source, report, notes) => { net.water = w; net.source = source; net.report = report || null; net.notes = notes || []; net.result = null; net.undo.length = 0; resOut.replaceChildren(); showInfo(); ctx.changed(); };

  const readHost = () => {
    try {
      net.units = units.value; net.mapping = mapBox.value;
      const r = host.read({ units: net.units, mapping: mapBox.value });
      const b = HN.buildNetwork({ lines: r.lines, marks: r.marks }, { units: net.units, tol: Number(tol.value) || 0.05, c: Number(cDef.value) || 130, inheritZ: !!host.inheritZ });
      setNet(b.water, 'host', b.report, r.notes);
      say(t('wnh.read', { pipes: b.report.pipes, nodes: b.report.nodes }));
      return b;
    } catch (e) { say(errText(e)); return null; }
  };
  const importInp = (text, name) => {
    const r = water.readInp(text, units.value);
    if (!r.water || !r.water.nodes.length) { say(t('wnh.inp.bad', { why: (r.notes || []).join(', ') })); return null; }
    net.units = r.units; units.value = r.units;
    setNet(r.water, 'inp', { warnings: [] }, (r.notes || []).map((n) => t('wnh.inp.note', { n })));
    say(t('wnh.inp.read', { name: name || '.inp', nodes: r.water.nodes.length, pipes: r.water.pipes.length }));
    return r;
  };
  const exportInp = () => {
    if (!net.water || !net.water.nodes.length) { say(t('wn.err.nonet')); return null; }
    const text = water.writeInp(net.water, net.units);
    download('waterworks.inp', text, 'text/plain');
    return text;
  };
  const solve = () => {
    if (!net.water || !net.water.pipes.length) { say(t('wn.err.nonet')); return null; }
    const r = water.solve(net.water, net.units);
    net.result = r;
    const ps = [...r.nodes].filter(([, n]) => n.pressure != null).sort((a, b) => a[1].pressure - b[1].pressure);
    const pu = net.units === 'm' ? 'kPa' : 'psi', vu = net.units === 'm' ? 'm/s' : 'ft/s';
    const vmax = Math.max(0, ...[...r.pipes.values()].map((p) => p.v || 0));
    resOut.replaceChildren(el('p', { 'data-wnh-solved': r.ok ? '1' : '0' }, t(r.ok ? 'wnh.solved' : 'wnh.notsolved', { it: r.iterations, min: ps.length ? fx(ps[0][1].pressure) : '–', max: ps.length ? fx(ps[ps.length - 1][1].pressure) : '–', p: pu, v: fx(vmax, 2), vu, problems: r.problems.length })));
    say(t('wn.done'));
    return r;
  };
  const draw = async () => {
    try {
      if (!net.water) return say(t('wn.err.nonet'));
      if (!net.result) solve();
      const p = HN.paint(net.water, net.result, { mode: mode.value, units: net.units });
      say(await host.draw(p, { units: net.units, source: net.source, legend: p.legend }));
      return p;
    } catch (e) { say(errText(e)); return null; }
  };
  const clear = async () => { try { say(await host.clear()); } catch (e) { say(errText(e)); } };
  const undo = () => { const u = net.undo.pop(); if (!u) return say(t('wnh.undo.none')); net.water = u.water; net.result = null; say(t('wnh.undo.done', { label: u.label })); showInfo(); ctx.changed(); };

  file.addEventListener('change', async () => { const f = file.files && file.files[0]; if (!f) return; importInp(await f.text(), f.name); file.value = ''; });
  const btn = (key, label, fn, cls = 'btn-line') => el('button', { type: 'button', className: cls, 'data-wnh': key, onclick: fn }, label);
  const kids = [el('p', { className: 'wn-note' }, t('wnh.intro')), ...(host.notes || []).map((n) => el('p', { className: 'wn-note' }, n))];
  if (host.objects) kids.push(field(t('wnh.map'), mapBox), el('p', { className: 'wn-note' }, t('wnh.map.help')), field(t('wnh.tol'), tol), field(t('wnh.cdef'), cDef));
  kids.push(field(t('wnh.units'), units),
    el('div', { className: 'wn-row' }, ...(host.objects ? [btn('read', t('wnh.read.btn'), readHost, 'btn-plot')] : []), btn('import', t('wnh.import'), () => file.click()), btn('export', t('wnh.export'), exportInp), btn('solve', t('wnh.solve'), solve, 'btn-plot'), btn('undo', t('wnh.undo'), undo)),
    file, info, resOut, field(t('wnh.mode'), mode),
    el('div', { className: 'wn-row' }, ...(host.objects ? [btn('draw', t('wnh.draw'), draw, 'btn-plot'), btn('clear', t('wnh.clear'), clear)] : [])), status);
  const fold = el('details', { open: true, 'data-wnh-fold': '' }, el('summary', {}, t('wnh.sec')), ...kids);
  showInfo();
  ctx.hostRun = { readHost, importInp, exportInp, solve, draw, clear, undo, net, set: { mapping: (s) => { mapBox.value = s; }, units: (u) => { units.value = u; net.units = u; }, mode: (m) => { mode.value = m; }, tol: (v) => { tol.value = v; } } };
  return fold;
}
