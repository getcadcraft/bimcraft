/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ui/panel.js — the Fluid power 3D tab: circuit, parts, hoses, tubes, manifold block, schedules, problems.
 * DOM only; every model action goes through the host adapter. Words: L('key') — tools/fluidpower3d/make-lang.mjs copies each pair
 * into lang/en.json (with the engine's fp3d.* texts), so the language file is complete without hand typing.
 */
const el = (tag, attrs = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (v === false || v === null || v === undefined) continue; if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v); } n.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false)); return n; };
const num = (v, d = 0) => { const x = Number(v); return Number.isFinite(x) ? x : d; };
const r1 = (x) => (Number.isFinite(x) ? Math.round(x * 10) / 10 : x);

export function mountPanel(root, { api, host, problems }) {
  const E = host.E;
  const L = (k, vars = {}) => api.t(k, vars);
  // a shipped example row (hose type, fitting, tube material) shows its name from fp3d.name.<id>; the stored name is the fallback and is never changed
  const nm = (x) => { const k = 'fp3d.name.' + x.id; const s = x.example ? api.t(k) : null; return s && s !== k ? s : x.name; };
  let circuit = null, lastProblems = [], shown = { hoseSched: null };
  const strokeNote = new Map();   // hose tag -> the last stroke check's message, shown as that button's tooltip
  const status = el('p', { role: 'status', 'data-fp3d': 'status' });
  const say = (m) => { status.textContent = m; try { api.status && api.status(m); } catch { /* */ } };
  const fail = (e) => say(String(e && e.message || e));
  const guard = (fn) => async () => { try { await fn(); } catch (e) { fail(e); } };
  const btn = (act, label, fn, extra = {}) => el('button', { type: 'button', class: 'btn-line btn-xs-cc', 'data-fp3d-act': act, onclick: guard(fn), ...extra }, label);
  const select = (name, opts, value, onchange) => { const s = el('select', { class: 'field-cc',  'data-fp3d': name, onchange }, opts.map(([v, l]) => el('option', { value: v }, l))); if (value !== undefined) s.value = value; return s; };
  const input = (name, value, attrs = {}) => el('input', { class: 'field-cc',  'data-fp3d': name, value: String(value ?? ''), ...attrs });
  const field = (label, ctl) => el('label', { class: 'fp3d-field' }, label + ' ', ctl);
  const table = (cols, rows, attrs = {}) => el('table', attrs, el('thead', {}, el('tr', {}, cols.map((c) => el('th', {}, c.title + (c.unit ? ' (' + c.unit + ')' : ''))))),
    el('tbody', {}, rows.map((r) => el('tr', { 'data-guid': r.__guid || false }, cols.map((c) => el('td', {}, r[c.key] === null || r[c.key] === undefined ? '' : (typeof r[c.key] === 'object' ? r[c.key] : String(r[c.key]))))))));
  const sec = (name, title, ...kids) => el('section', { 'data-fp3d-sec': name }, el('h3', {}, title), ...kids);

  const circuitInfo = el('p', { 'data-fp3d': 'circuit-info' });
  const fileIn = el('input', { type: 'file', accept: '.json,application/json', 'data-fp3d': 'file', hidden: true });
  const levelSel = select('level', host.levels().map((l) => [l.guid, l.name]));
  const netSel = select('net', [['', L('fp3d.hoses.all')]]);
  const ifcNote = el('p', { 'data-fp3d': 'ifc-note', hidden: true }, L('fp3d.err.ifc4'));
  const partsDiv = el('div', { 'data-fp3d': 'parts' });
  const hoseDiv = el('div', { 'data-fp3d': 'hose-list' });
  const tubeDiv = el('div', { 'data-fp3d': 'tube-list' });
  const mfDiv = el('div', { 'data-fp3d': 'manifold' });
  const schedDiv = el('div', { 'data-fp3d': 'schedules' });
  const probs = el('ul', { 'data-fp3d': 'problems' });
  const linkDiv = el('div', { 'data-fp3d': 'link' });
  // FX.811: the diagram changed after this circuit was sent: the parts, hoses and schedules here are from the older circuit
  const staleBoxes = ['stale-link', 'stale-sched'].map((n) => el('div', { class: 'cc-stale', role: 'status', 'data-fp3d': n, hidden: true }));
  async function renderStale() {
    let d = null, w = null;
    try { d = await host.diagram(); } catch { d = null; }
    try { w = await host.waiting(); } catch { w = null; }
    const lk = circuit && circuit.link, file = lk && lk.source && lk.source.file;
    const nowSig = d && d.sig && (!file || !d.file || d.file === file) ? d.sig : null;
    const ch = E.diagramChange(lk && lk.sig, nowSig);
    const show = ch.changed && !(w && w.sig === nowSig);
    const text = L('fp3d.stale', { at: lk && lk.sentAt ? String(lk.sentAt).slice(0, 19).replace('T', ' ') + ' UTC' : '' });
    for (const b of staleBoxes) { b.hidden = !show; b.textContent = show ? text : ''; }
  }

  // ---- hose options
  const types = host.tables.hoseTypes, fit = host.tables.fittings;
  const typeSel = select('hose-type', types.map((t) => [t.id, nm(t)]), types[0].id, () => fillDash());
  const dashSel = select('hose-dash', []);
  const fillDash = () => { const t = types.find((x) => x.id === typeSel.value); dashSel.replaceChildren(...t.sizes.map((s) => el('option', { value: String(s.dash) }, '-' + s.dash + ' (' + s.id + ' mm, ' + L('fp3d.hoses.min') + ' ' + s.mbr + ' mm)'))); dashSel.value = String(t.sizes[Math.min(1, t.sizes.length - 1)].dash); };
  fillDash();
  const fitOpts = [['', L('fp3d.fit.none')], ...fit.map((f) => [f.id, nm(f)])];
  const fitA = select('fit-a', fitOpts, 'ex-straight'), fitB = select('fit-b', fitOpts, 'ex-straight');
  const rotA = input('rot-a', 0, { type: 'number', step: '15' }), rotB = input('rot-b', 0, { type: 'number', step: '15' });
  const lenIn = input('length', 0, { type: 'number', min: '0', step: '5' });
  const presIn = input('pressure', 0, { type: 'number', min: '0', step: '10' });
  const hoseOpts = () => ({ net: netSel.value || null, type: typeSel.value, dash: num(dashSel.value), fittingA: fitA.value, fittingB: fitB.value, rotA: num(rotA.value), rotB: num(rotB.value), length: num(lenIn.value), pressureBar: num(presIn.value) });

  // ---- tube options
  const sizes = host.tables.tubeSizes, mats = host.tables.tubeMaterials;
  const tOd = select('tube-od', sizes.map((s) => [String(s.od), s.od + ' x ' + s.wall + ' mm']), '12', () => fillClr());
  const tClr = select('tube-clr', []);
  const fillClr = () => { const s = sizes.find((x) => String(x.od) === tOd.value); tClr.replaceChildren(...s.clr.map((c) => el('option', { value: String(c) }, c + ' mm'))); };
  fillClr();
  const tMat = select('tube-mat', mats.map((m) => [m.id, nm(m)]));
  const tSpring = input('tube-spring', '', { type: 'number', step: '0.5', placeholder: L('fp3d.tube.springPh') });
  const tFlip = el('input', { type: 'checkbox', 'data-fp3d': 'tube-flip' });
  const tPts = el('textarea', { class: 'field-cc',  'data-fp3d': 'tube-pts', rows: '2', placeholder: L('fp3d.tube.ptsPh') });
  const tubeOpts = () => {
    const s = sizes.find((x) => String(x.od) === tOd.value), pts = tPts.value.trim() ? tPts.value.split(';').map((q) => q.split(',').map(Number)).filter((q) => q.length === 3 && q.every(Number.isFinite)) : null;
    return { od: s.od, wall: s.wall, clr: num(tClr.value), material: tMat.value, springback: tSpring.value === '' ? undefined : num(tSpring.value), signFlip: tFlip.checked, minStraight: 2 * s.od, minFirst: 2 * s.od, endAllowance: 0, points: pts && pts.length >= 2 ? pts : null };
  };
  const segSel = select('tube-seg', []);

  // ---- manifold
  const mfPart = select('mf-part', []);
  let mfTag = null;

  async function setCircuit(text) {
    const r = await host.linkCircuit(text);
    circuit = r.circuit; say(L('fp3d.status.circuit')); await refresh();
  }
  const loadStored = () => { try { circuit = host.circuit(); } catch { circuit = null; } };

  function derivedProblems(rec) {
    const out = [];
    for (const h of rec.hoses) {
      const p = h.hose;
      if (Number.isFinite(p.MinRadiusUsed) && p.MinRadiusUsed < p.MinBendRadius - 1e-6) out.push(E.problem('hose.bendRadius', 'error', { tag: h.tag, used: r1(p.MinRadiusUsed), mbr: p.MinBendRadius }, [{ kind: 'hose', id: h.tag, guid: h.guid }]));
      if (Number.isFinite(p.WorkingPressure) && Number.isFinite(p.RatedPressure) && p.WorkingPressure > p.RatedPressure) out.push(E.problem('hose.overRated', 'error', { tag: h.tag, work: r1(p.WorkingPressure / 1e5), rated: r1(p.RatedPressure / 1e5) }, [{ kind: 'hose', id: h.tag, guid: h.guid }]));
      if (Math.abs(p.OffsetAngle || 0) > 10 && p.FittingA && p.FittingB && !/straight/.test(p.FittingA + p.FittingB)) out.push(E.problem('hose.twist', 'warning', { tag: h.tag, angle: r1(p.OffsetAngle) }, [{ kind: 'hose', id: h.tag, guid: h.guid }]));
    }
    return out;
  }
  const placedSay = (n) => { const l = circuit ? E.unplacedParts(circuit) : []; return L('fp3d.status.placed', { n }) + (l.length ? ' ' + L('fp3d.status.left', { k: l.length, all: circuit.parts.length, list: l.map((u) => u.id + ' (' + u.type + '): ' + why(u)).join('; ') }) : ''); };
  const why = (u) => (u.reason === 'shaft' ? L('fp3d.unplaced.shaft') : L('fp3d.unplaced.noports'));
  const hint = (p) => (p.code === 'hose.bendRadius' ? ' ' + L('fp3d.hint.bend') : '');

  async function renderLink() {
    const kids = [];
    let w = null;
    try { w = await host.waiting(); } catch { w = null; }
    if (w) {
      kids.push(el('div', { 'data-fp3d': 'waiting', class: 'fp3d-waiting' }, el('p', {}, L('fp3d.link.waiting', { app: (w.source && w.source.app) || 'CadCraft', at: String(w.sentAt || '').slice(0, 19).replace('T', ' ') + ' UTC' }) + (w.results && w.results.netMax ? ' ' + L('fp3d.link.withrun') : '')),
        btn('link-update', L('fp3d.link.update'), async () => { const r = await host.takeWaiting(w); circuit = r.circuit; say(L('fp3d.link.updated', { app: (w.source && w.source.app) || 'CadCraft' })); await refresh(); }), ' ',
        btn('link-dismiss', L('fp3d.link.dismiss'), async () => { host.dismissWaiting(w); await renderLink(); })));
    }
    if (circuit && host.ifc4()) {
      let rep = null;
      try { rep = host.linkReport(circuit); } catch (e) { fail(e); }
      if (rep) {
        const rows = rep.to3d.map((r) => el('li', { 'data-link-row': r.id }, r.text + ' ',
          r.guid ? btn('link-sel', L('fp3d.select'), () => { const id = host.snapshot().linked.find((x) => x.guid === r.guid); if (id) host.select([id.id]); }, { 'data-row': r.id }) : null, ' ',
          r.action === 'add' && r.kind === 'part' ? btn('link-place', L('fp3d.parts.place'), async () => { const o = await host.placeParts(circuit, levelSel.value); say(placedSay(o.n)); await refresh(); }, { 'data-row': r.id }) : null,
          r.action === 'rename' ? btn('link-rename', L('fp3d.link.rename'), async () => { await host.renameInModel(r.guid, r.to); host.ackLink(circuit, 'three', r.id); say(L('fp3d.link.renamed', { from: r.from, to: r.to })); await refresh(); }, { 'data-row': r.id }) : null, ' ',
          r.action !== 'rename' && !(r.action === 'add' && r.kind === 'part') ? btn('link-ack', L('fp3d.link.ack'), async () => { host.ackLink(circuit, 'three', r.id); await refresh(); }, { 'data-row': r.id }) : null));
        kids.push(el('h4', {}, L('fp3d.link.to3d')), rows.length ? el('ul', { 'data-fp3d': 'link-to3d' }, rows) : el('p', {}, L('fp3d.link.insync')));
        const rd = rep.toDiagram.map((r) => el('li', { 'data-link-row': r.id }, r.text));
        kids.push(el('h4', {}, L('fp3d.link.todiagram')), rd.length ? el('ul', { 'data-fp3d': 'link-todiagram' }, rd) : el('p', {}, L('fp3d.link.nothing')),
          btn('link-send', L('fp3d.link.send'), async () => { await host.sendPending(rep.toDiagram, circuit.hash); say(L('fp3d.link.sent')); }));
      }
    }
    linkDiv.replaceChildren(...kids);
    renderStale().catch(() => {});
  }
  async function refresh() {
    renderLink().catch(fail);
    const ok = host.ifc4();
    ifcNote.hidden = ok !== false;
    if (!circuit) {
      circuitInfo.textContent = L('fp3d.circuit.none');
      for (const d of [partsDiv, hoseDiv, tubeDiv, mfDiv, schedDiv]) d.replaceChildren();
      return;
    }
    circuitInfo.textContent = L('fp3d.circuit.linked', { id: circuit.id, parts: circuit.parts.length, nets: circuit.nets.length, fluid: circuit.fluidNets.length });
    netSel.replaceChildren(...[['', L('fp3d.hoses.all')], ...circuit.fluidNets.map((n) => [n, n])].map(([v, l]) => el('option', { value: v }, l)));
    segSel.replaceChildren(...E.expectedSegments(circuit).map((s) => el('option', { value: s.from + '>' + s.to + '>' + s.net }, s.net + ': ' + s.from + ' - ' + s.to)));
    mfPart.replaceChildren(...circuit.parts.filter((p) => p.ports.filter((n) => !E.isShaftPort(p.type, n)).length > 1).map((p) => el('option', { value: p.id }, p.id)));
    let rec = { snap: { linked: [], ports: [] }, hoses: [], tubes: [], manifolds: [] };
    if (host.ifc4()) { try { rec = host.records(); } catch (e) { fail(e); } }
    const left = E.unplacedParts(circuit), placed = {};
    for (const x of rec.snap.linked) if (x.link.Role === 'component') placed[x.link.Part] = x.guid;
    partsDiv.replaceChildren(table([{ key: 'id', title: L('fp3d.col.part') }, { key: 'type', title: L('fp3d.col.type') }, { key: 'state', title: L('fp3d.col.state') }],
      circuit.parts.map((p) => { const u = left.find((x) => x.id === p.id); return { id: p.id, type: p.type, state: placed[p.id] ? L('fp3d.parts.placed') : u ? L('fp3d.parts.notplaced') + ': ' + why(u) : L('fp3d.parts.notplaced') }; }), { 'data-fp3d': 'parts-table' }), linkUi(rec));
    // hoses
    const hp = rec.hoses.map((h) => ({ __guid: h.guid, tag: h.tag, net: h.hose.Net, ends: h.hose.From + ' - ' + h.hose.To, type: h.hose.HoseType + ' -' + h.hose.DashSize, overall: r1(h.hose.OverallLength), cut: r1(h.hose.CutLength), used: Number.isFinite(h.hose.MinRadiusUsed) ? r1(h.hose.MinRadiusUsed) + ' / ' + h.hose.MinBendRadius : L('fp3d.straight'),
      act: el('span', {}, btn('sel', L('fp3d.select'), () => host.select([h.id]), { 'data-tag': h.tag }), ' ', btn('edit', L('fp3d.hose.edit'), () => editHose(h), { 'data-tag': h.tag }), ' ', btn('stroke', L('fp3d.hose.strokebtn'), () => strokeHose(h), strokeAttrs(h.tag)), ' ', btn('del', L('fp3d.remove'), async () => { await host.removeHoses([h.guid]); await refresh(); }, { 'data-tag': h.tag })) }));
    hoseDiv.replaceChildren(hp.length ? table([{ key: 'tag', title: L('fp3d.col.tag') }, { key: 'net', title: L('fp3d.col.net') }, { key: 'ends', title: L('fp3d.col.ends') }, { key: 'type', title: L('fp3d.col.hosetype') }, { key: 'overall', title: L('fp3d.col.overall'), unit: 'mm' }, { key: 'cut', title: L('fp3d.col.cut'), unit: 'mm' }, { key: 'used', title: L('fp3d.col.used'), unit: 'mm' }, { key: 'act', title: '' }], hp, { 'data-fp3d': 'hose-table' }) : el('p', {}, L('fp3d.schedule.empty')));
    const tp = rec.tubes.map((t) => ({ __guid: t.guid, tag: t.tag, net: t.tube.Net, ends: t.tube.From + ' - ' + t.tube.To, size: t.tube.OD + ' x ' + t.tube.Wall, clr: t.tube.CLR, dev: r1(t.tube.DevelopedLength), cut: r1(t.tube.CutLength), act: el('span', {}, btn('tsel', L('fp3d.select'), () => host.select([t.id]), { 'data-tag': t.tag }), ' ', btn('tshow', L('fp3d.tube.bends'), () => showBends(t), { 'data-tag': t.tag })) }));
    tubeDiv.replaceChildren(tp.length ? table([{ key: 'tag', title: L('fp3d.col.tag') }, { key: 'net', title: L('fp3d.col.net') }, { key: 'ends', title: L('fp3d.col.ends') }, { key: 'size', title: L('fp3d.col.size') }, { key: 'clr', title: L('fp3d.col.clr'), unit: 'mm' }, { key: 'dev', title: L('fp3d.col.dev'), unit: 'mm' }, { key: 'cut', title: L('fp3d.col.cut'), unit: 'mm' }, { key: 'act', title: '' }], tp, { 'data-fp3d': 'tube-table' }) : el('p', {}, L('fp3d.tube.empty')));
    renderManifold(rec);
    // schedules
    const parts = [];
    if (rec.hoses.length) { const t = E.hoseSchedule(rec.hoses.map((h) => h.hose)); shown.hoseSched = t; parts.push(schedTable(t, 'hose-sched', 'hose-schedule')); }
    if (rec.tubes.length) { const t = E.tubeSummary(rec.tubes.map((x) => x.tube)); parts.push(schedTable(t, 'tube-sched', 'tube-summary')); }
    const pl = E.partsList({ circuit, hoses: rec.hoses.map((h) => h.hose), tubes: rec.tubes.map((x) => x.tube), manifolds: rec.manifolds.map((m) => ({ props: m.manifold, check: host.manifoldState(m.tag) ? host.manifoldCheck(host.manifoldState(m.tag)) : null })), placed });
    parts.push(schedTable(pl, 'parts-list', 'parts-list'));
    schedDiv.replaceChildren(...parts);
    // problems
    const all = [...derivedProblems(rec), ...lastProblems.filter((p) => p.severity !== 'info')];
    if (host.ifc4() && rec.hoses.length) { try { all.push(...host.checkClearance()); } catch { /* no triangles */ } }
    for (const t of rec.tubes) { try { const ti = JSON.parse(t.tube.PointsMm); const r = E.tubeFromPoints({ points: ti, od: t.tube.OD, wall: t.tube.Wall, clr: t.tube.CLR, minStraight: t.tube.MinStraight, minFirst: t.tube.MinFirstStraight, endAllowance: t.tube.EndAllowance, tag: t.tag }); all.push(...r.problems); } catch { /* */ } }
    const seen = new Set(), uniq = all.filter((p) => { const k = p.id + p.text; if (seen.has(k)) return false; seen.add(k); return true; });
    try { problems && problems.set && problems.set(uniq.map((p) => ({ severity: p.severity, text: p.text, id: p.id, about: (p.about || []).map((a) => a.guid).filter(Boolean)[0] }))); } catch { /* no problems host */ }
    probs.replaceChildren(...(uniq.length ? uniq.map((p) => el('li', { 'data-code': p.code }, p.severity + ': ' + p.text + hint(p))) : [el('li', {}, L('fp3d.problems.none'))]));
  }

  function schedTable(t, name, file) {
    const rows = t.rows.map((r) => ({ ...r }));
    return el('div', { 'data-fp3d': name }, el('h4', {}, t.title), table(t.columns, rows, { 'data-fp3d': name + '-table' }), el('ul', {}, t.notes.map((n) => el('li', {}, n))),
      btn(name + '-csv', L('fp3d.schedule.csv'), () => host.download(file + '.csv', E.toCsv(t))), ' ', btn(name + '-svg', L('fp3d.schedule.svg'), () => host.download(file + '.svg', E.toSvg(t), 'image/svg+xml')));
  }

  function linkUi(rec) {
    const wrap = el('details', { 'data-fp3d': 'link-existing' }, el('summary', {}, L('fp3d.link.title')));
    wrap.addEventListener('toggle', () => {
      if (!wrap.open) return;
      const sel = host.selectionForLink(), partSel = select('link-part', circuit.parts.map((p) => [p.id, p.id + ' (' + p.type + ')'])), area = el('div');
      const build = () => {
        area.replaceChildren();
        const e = sel[0];
        if (!e) { area.append(el('p', {}, L('fp3d.link.select'))); return; }
        const part = circuit.parts.find((p) => p.id === partSel.value), dports = part.ports.filter((n) => !E.isShaftPort(part.type, n));
        const maps = e.ports.map((n, i) => ({ n, s: select('link-map-' + n, [['', L('fp3d.link.skip')], ...dports.map((d) => [d, d])], dports[i] || '') }));
        area.append(el('p', {}, L('fp3d.link.ports', { n: e.ports.join(', ') })), ...maps.map((m) => field(m.n + ' =', m.s)),
          btn('link-do', L('fp3d.link.do'), async () => { await host.linkExisting(circuit, e.guid, partSel.value, maps.filter((m) => m.s.value).map((m) => ({ name: m.n, diagramPort: m.s.value }))); say(L('fp3d.link.done')); await refresh(); }));
      };
      partSel.addEventListener('change', build); wrap.replaceChildren(wrap.firstChild, field(L('fp3d.link.part'), partSel), area); build();
    });
    return wrap;
  }

  async function editHose(h) {
    const o = hoseOpts();
    host.setOverride(h.tag, { type: o.type, dash: o.dash, fittingA: o.fittingA, fittingB: o.fittingB, rotA: o.rotA, rotB: o.rotB, length: o.length });
    const r = await host.updateHoses(circuit, { pressureBar: o.pressureBar });
    lastProblems = r.problems; say(L('fp3d.status.updated', { n: r.n })); await refresh();
  }
  // The stroke button's label is its own short word; its tooltip says what it does, and after a check it carries that check's result (the filled messages)
  const strokeAttrs = (tag) => { const note = strokeNote.get(tag); return { 'data-tag': tag, title: note || L('fp3d.hose.stroketip'), 'aria-label': note ? L('fp3d.hose.strokebtn') + ': ' + note : false }; };
  async function strokeHose(h) {
    const r = host.strokeFor(circuit, h.tag);
    if (!r) { strokeNote.set(h.tag, L('fp3d.stroke.na', { tag: h.tag })); say(strokeNote.get(h.tag)); await refresh(); return; }
    lastProblems = r.problems;
    const msg = r.required === null ? L('fp3d.stroke.none', { tag: h.tag }) : L('fp3d.stroke.ok', { tag: h.tag, worst: r.summary, len: r1(r.required) });
    strokeNote.set(h.tag, r.problems.length ? r.problems.map((p) => p.text).join(' ') : msg);
    say(msg);
    await refresh();
  }
  function showBends(t) {
    let pts; try { pts = JSON.parse(t.tube.PointsMm); } catch { return; }
    const tube = E.tubeFromPoints({ points: pts, od: t.tube.OD, wall: t.tube.Wall, clr: t.tube.CLR, endAllowance: t.tube.EndAllowance, springback: t.tube.SpringbackAllowance === null ? undefined : t.tube.SpringbackAllowance, signFlip: t.tube.SignFlip === 'true', tag: t.tag });
    const a = E.bendList(tube, { style: 'ybc', tag: t.tag }), b = E.bendList(tube, { style: 'lra', tag: t.tag });
    tubeDiv.append(el('div', { 'data-fp3d': 'bend-list' }, schedTable(a, 'bend-ybc', 'bend-list-' + t.tag), schedTable(b, 'bend-lra', 'bend-list-lra-' + t.tag)));
  }

  // ---- manifold editor
  const FACES = E.FACES || ['+X', '-X', '+Y', '-Y', '+Z', '-Z'];
  function renderManifold(rec) {
    const tags = host.manifoldList();
    if (!mfTag && tags.length) mfTag = tags[tags.length - 1];
    const st = mfTag ? host.manifoldState(mfTag) : null;
    const top = el('div', {}, field(L('fp3d.mf.part'), mfPart), ' ', btn('mf-new', L('fp3d.mf.new'), async () => { const tag = 'M-' + String(tags.length + 1).padStart(3, '0'); host.startManifold(circuit, mfPart.value, tag); mfTag = tag; await refresh(); }));
    if (!st) { mfDiv.replaceChildren(top, el('p', {}, L('fp3d.mf.none'))); return; }
    const check = host.manifoldCheck(st);
    const save = async () => { host.saveManifold(st.tag, st); await refresh(); };
    const rows = st.drills.map((d, i) => ({ id: d.id, face: select('mf-face-' + d.id, FACES.map((f) => [f, f]), d.face, (e) => { d.face = e.target.value; save(); }),
      u: input('mf-u-' + d.id, d.u, { type: 'number', step: '1', onchange: (e) => { d.u = num(e.target.value); save(); } }), v: input('mf-v-' + d.id, d.v, { type: 'number', step: '1', onchange: (e) => { d.v = num(e.target.value); save(); } }),
      dia: input('mf-dia-' + d.id, d.dia, { type: 'number', step: '0.5', onchange: (e) => { d.dia = num(e.target.value); save(); } }), depth: input('mf-depth-' + d.id, d.depth, { type: 'number', step: '1', onchange: (e) => { d.depth = num(e.target.value); save(); } }),
      net: input('mf-net-' + d.id, d.net || '', { onchange: (e) => { d.net = e.target.value || undefined; save(); } }), port: (st.ports.find((p) => p.drill === d.id) || {}).diagramPort || '',
      act: btn('mf-del', L('fp3d.remove'), () => { st.drills.splice(i, 1); st.ports = st.ports.filter((p) => p.drill !== d.id); return save(); }, { 'data-drill': d.id, class: 'btn-line btn-danger btn-xs-cc' }) }));
    const sizeIn = (k, i) => input('mf-size-' + k, st.size[i], { type: 'number', step: '1', onchange: (e) => { st.size[i] = num(e.target.value, st.size[i]); save(); } });
    const thin = input('mf-minwall', st.minWall, { type: 'number', step: '0.5', onchange: (e) => { st.minWall = num(e.target.value, 3); save(); } });
    mfDiv.replaceChildren(top, el('p', {}, L('fp3d.mf.editing', { tag: st.tag, part: st.part })),
      field('X', sizeIn('x', 0)), field('Y', sizeIn('y', 1)), field('Z', sizeIn('z', 2)), field(L('fp3d.mf.minwall'), thin),
      table([{ key: 'id', title: L('fp3d.mf.drill') }, { key: 'face', title: L('fp3d.mf.face') }, { key: 'u', title: 'u' }, { key: 'v', title: 'v' }, { key: 'dia', title: L('fp3d.mf.dia'), unit: 'mm' }, { key: 'depth', title: L('fp3d.mf.depth'), unit: 'mm' }, { key: 'net', title: L('fp3d.col.net') }, { key: 'port', title: L('fp3d.mf.port') }, { key: 'act', title: '' }], rows, { 'data-fp3d': 'drill-edit' }),
      btn('mf-add', L('fp3d.mf.add'), () => { let k = st.drills.length + 1; while (st.drills.some((d) => d.id === 'D' + k)) k++; st.drills.push({ id: 'D' + k, face: '+X', u: st.size[1] / 2, v: st.size[2] / 2, dia: 8, depth: st.size[0] * 0.75, tip: 118 }); return save(); }), ' ',
      btn('mf-apply', L('fp3d.mf.apply'), async () => { const r = await host.applyManifold(circuit, st, levelSel.value); lastProblems = r.problems; say(L('fp3d.mf.written', { tag: st.tag, n: r.problems.length })); await refresh(); }),
      el('div', { 'data-fp3d': 'mf-check' }, el('h4', {}, L('fp3d.mf.checks')), el('ul', {}, (check.problems.length ? check.problems : [{ text: L('fp3d.mf.clean'), severity: 'info', code: 'ok' }]).map((p) => el('li', { 'data-code': p.code }, p.severity + ': ' + p.text))),
        el('p', {}, L('fp3d.mf.tips'))),
      schedTable(E.drillList(check, { tag: st.tag }), 'drill-list', 'drill-list-' + st.tag), schedTable(E.plugList(check, { tag: st.tag }), 'plug-list', 'plug-list-' + st.tag));
    lastMf = check;
  }
  let lastMf = null;

  root.append(
    el('p', { class: 'fp3d-notice' }, L('fp3d.notice.long')),
    ifcNote,
    sec('circuit', L('fp3d.circuit'), circuitInfo,
      el('div', {}, btn('file', L('fp3d.circuit.file'), () => fileIn.click()), ' ',
        btn('example', L('fp3d.circuit.example'), async () => { const r = await fetch(new URL('../lib/fluidpower3d/fixtures/press-circuit.json', import.meta.url)); await setCircuit(await r.text()); }), fileIn),
      field(L('fp3d.level'), levelSel)),
    sec('link', L('fp3d.link'), staleBoxes[0], linkDiv),
    sec('parts', L('fp3d.parts'), partsDiv, btn('place', L('fp3d.parts.place'), async () => { if (!circuit) return; const r = await host.placeParts(circuit, levelSel.value); say(placedSay(r.n)); await refresh(); })),
    sec('hoses', L('fp3d.hoses'),
      field(L('fp3d.hoses.net'), netSel), field(L('fp3d.hoses.type'), typeSel), field(L('fp3d.hoses.dash'), dashSel), el('br'),
      field(L('fp3d.fit.a'), fitA), field(L('fp3d.rot.a'), rotA), field(L('fp3d.fit.b'), fitB), field(L('fp3d.rot.b'), rotB), el('br'),
      field(L('fp3d.hoses.fixed'), lenIn), field(L('fp3d.hoses.pressure'), presIn),
      el('div', {}, btn('hoses', L('fp3d.hoses.make'), async () => { if (!circuit) return; const r = await host.makeHoses(circuit, hoseOpts()); lastProblems = r.problems; say(L('fp3d.status.hoses', { n: r.n })); await refresh(); }), ' ',
        btn('hoses-update', L('fp3d.hoses.update'), async () => { if (!circuit) return; const r = await host.updateHoses(circuit, { pressureBar: num(presIn.value) }); lastProblems = r.problems; say(L('fp3d.status.updated', { n: r.n })); await refresh(); })),
      el('p', {}, L('fp3d.disclaimer.short')), hoseDiv),
    sec('tubes', L('fp3d.tubes'), field(L('fp3d.tube.seg'), segSel), field(L('fp3d.tube.size'), tOd), field(L('fp3d.tube.clr'), tClr), field(L('fp3d.tube.mat'), tMat), el('br'),
      field(L('fp3d.tube.spring'), tSpring), field(L('fp3d.tube.flip'), tFlip), tPts,
      el('div', {}, btn('tube', L('fp3d.tube.make'), async () => { if (!circuit) return; const [from, to, net] = segSel.value.split('>'); const r = await host.makeTube(circuit, { from, to, net }, tubeOpts()); lastProblems = r.problems; say(L('fp3d.status.tube', { tag: r.tag })); await refresh(); })),
      el('p', {}, L('fp3d.tube.note')), tubeDiv),
    sec('manifold', L('fp3d.mf'), mfDiv),
    sec('schedules', L('fp3d.schedule'), staleBoxes[1], schedDiv),
    sec('problems', L('fp3d.problems'), probs), status);
  fileIn.addEventListener('change', guard(async () => { const f = fileIn.files[0]; if (f) await setCircuit(await f.text()); }));
  try { host.linkChannel().on((m) => { if (m && (m.kind === 'circuit' || m.kind === 'diagram')) renderLink().catch(fail); }); window.addEventListener('focus', () => renderLink().catch(() => {})); } catch { /* no channel */ }
  loadStored(); refresh().catch(fail);
  return { refresh, renderLink, circuit: () => circuit, say, lastMf: () => lastMf, setCircuit };
}
