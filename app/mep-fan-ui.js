/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep-fan-ui.js — the three folds the Ducts tab of the Calculations pane gets under its result table (FX.1215, key bf-fan-point): the fan's working point
 * against a typed fan curve (with a small chart), the balancing table, and the heat lost or gained along the ducts. mep-calc-ui.js calls
 * `attachFan` while it makes a duct result and `fanFolds` while it draws it; the figures are mep-fan-model.js `fanResults`, the same function the
 * assistant tool calls. What a person types is kept in the file (ONE undo step) by the buttons in the folds.
 *
 *   attachFan(S, r, app, imp)      adds r.fanx to a calcDucts result (and its Problems to r.problems)
 *   fanFolds(ctx, r)               → an element with the three folds     ctx = { el, S, draw, app, imperial, button, t, U }
 *   fanReportRows(r, imp, t)       → rows to append to the saved duct report (CSV)
 */
import { fanResults, readDuctCalc, ductCalcOp, fanProblems, terminalLabels } from './mep-fan-model.js';
import { HEAT_DEFAULTS } from './mep/duct-heat.js';
import * as FU from './mep-fan-units.js';

const SVG = 'http://www.w3.org/2000/svg';

/** Adds the three results to a duct result. The typed settings come from the file unless the person has typed since (then the draft is kept). */
export function attachFan(S, r, app, imp, U) {
  const key = String(r.system) + '|' + String(r.rootGuid);
  const old = S.fx && S.fx.key === key ? S.fx : null;
  if (!old || !old.dirty) {
    let draft;
    try { draft = readDuctCalc(app.w(), r.system, r.rootGuid); } catch { draft = readDuctCalc({ readPset() { return null; } }, r.system, null); }
    S.fx = { key, draft, dirty: false, text: null, open: old?.open || {}, err: null };
  }
  let labels = null;
  try { labels = terminalLabels(app.w(), r.res.terminals.map((t) => t.label)); } catch { labels = null; }
  r.fanx = fanResults(r, S.fx.draft, labels);
  const fmt = { airflow: (lps) => U.show('airflow', lps, imp) + ' ' + U.mark('airflow', imp), delta: (k) => FU.show('delta', k, imp) + ' ' + FU.mark('delta', imp) };
  r.problems = [...(r.problems || []), ...fanProblems(r.fanx, r, fmt)];
  r.imp = imp;
}

/** Parses the typed curve: one "airflow, pressure" a line → [[L/s, Pa]…], or { line } for the line that did not read. */
export function parsePoints(text, U, imp) {
  const pts = [];
  const rows = String(text || '').split(/\r?\n/);
  for (let i = 0; i < rows.length && i < 200; i++) {
    const s = rows[i].trim();
    if (!s || /^[#/]/.test(s) || /^[A-Za-z]/.test(s)) continue;
    const tok = s.split(/\s*[,;\t]\s*|\s+/);
    const q = tok.length === 2 ? U.read('airflow', tok[0], imp) : NaN, p = tok.length === 2 ? U.read('airpressure', tok[1], imp) : NaN;
    if (!Number.isFinite(q) || !Number.isFinite(p)) return { line: i + 1 };
    pts.push([q, p]);
  }
  return pts;
}

export function fanFolds(ctx, r) {
  const { el, S, draw, app, imperial, button, t, U } = ctx;
  const imp = imperial(), x = r.fanx, fx = S.fx;
  if (!x || !fx) return null;
  if (fx.impSeen !== imp) { fx.text = null; fx.impSeen = imp; }   // a typed curve is in the unit it was typed in: a unit change shows the saved one again
  const q = (lps) => U.show('airflow', lps, imp) + ' ' + U.mark('airflow', imp);
  const pa = (p) => U.show('airpressure', p, imp) + ' ' + U.mark('airpressure', imp);
  const num = (txt) => (String(txt).trim() === '' ? null : Number(txt));
  const fold = (id, title, body, extra) => {
    const d = el('details', { 'data-fanpt-fold': id, ...(extra ? { [extra]: true } : {}), class: 'mepc-fold', style: 'margin:0.5rem 0' }, el('summary', {}, title), el('div', { style: 'padding:0.25rem 0' }, ...body));
    if (fx.open[id]) d.open = true;
    d.addEventListener('toggle', () => { fx.open[id] = d.open; });
    return d;
  };
  const input = (label, value, group, key, attr = {}) => {
    const i = el('input', { type: 'text', inputmode: 'decimal', class: 'form-control form-control-sm', value, 'data-fanpt-field': group + '.' + key, ...attr });
    return { i, node: el('label', { style: 'display:grid;gap:0.1rem;margin:0.25rem 0' }, el('span', {}, label), i) };
  };
  const save = (label, run) => button(label, async () => { await run(); }, { 'data-fanpt-save': true });
  const persist = async () => {
    await app.apply(t('mepfan.apply.label'), ductCalcOp(r.system, r.rootGuid, fx.draft));
    fx.dirty = false; fx.err = null;
    if (S.rerun) S.rerun();
  };

  // ------------------------------------------------------------------------------------------------ the fan's working point
  const fanBody = [el('p', {}, t('mepfan.fan.intro'))];
  // the curve box, the shut-off pressure and the efficiency: one function for the system's fan and for each candidate of Compare fans
  const curveBoxes = (prefix, o) => {
    const ta = el('textarea', { rows: o.rows || 5, class: 'form-control form-control-sm', 'data-fanpt-field': prefix + '.points', placeholder: imp ? '0, 2.5\n2000, 1.9\n4000, 0.8' : '0, 600\n1000, 450\n2000, 200' }, o.text);
    ta.addEventListener('change', () => { o.onText(ta.value); fx.dirty = true; });
    const pts = el('label', { style: 'display:grid;gap:0.1rem;margin:0.25rem 0' }, el('span', {}, t('mepfan.fan.points', { q: U.mark('airflow', imp), p: U.mark('airpressure', imp) })), ta);
    const shut = input(t('mepfan.fan.shutoff', { p: U.mark('airpressure', imp) }), o.shutoffPa ? U.field('airpressure', o.shutoffPa, imp) : '', prefix, 'shutoff');
    shut.i.addEventListener('change', () => { const v = shut.i.value.trim() === '' ? 0 : U.read('airpressure', shut.i.value, imp); o.onShut(Number.isFinite(v) && v > 0 ? v : 0); fx.dirty = true; });
    const eff = input(t('mepfan.fan.eff'), o.effPct ? String(o.effPct) : '', prefix, 'eff');
    eff.i.addEventListener('change', () => { const v = num(eff.i.value); o.onEff(Number.isFinite(v) && v > 0 && v <= 100 ? v : 0); fx.dirty = true; });
    return { ta, nodes: [pts, shut.node, eff.node] };
  };
  const text = fx.text ?? fx.draft.fan.points.map((p) => U.field('airflow', p[0], imp) + ', ' + U.field('airpressure', p[1], imp)).join('\n');
  const mainBoxes = curveBoxes('fan', { text, shutoffPa: fx.draft.fan.shutoffPa, effPct: fx.draft.fan.effPct, onText: (v) => { fx.text = v; }, onShut: (v) => { fx.draft.fan.shutoffPa = v; }, onEff: (v) => { fx.draft.fan.effPct = v; } });
  const ta = mainBoxes.ta;
  fanBody.push(...mainBoxes.nodes);
  const tdp = input(t('mepfan.fan.termdp', { p: U.mark('airpressure', imp) }), fx.draft.fan.termDpPa ? U.field('airpressure', fx.draft.fan.termDpPa, imp) : '', 'fan', 'termdp');
  tdp.i.addEventListener('change', () => { const v = tdp.i.value.trim() === '' ? 0 : U.read('airpressure', tdp.i.value, imp); fx.draft.fan.termDpPa = Number.isFinite(v) && v > 0 ? v : 0; fx.dirty = true; });
  fanBody.push(tdp.node);
  fanBody.push(save(t('mepfan.fan.go'), async () => {
    const pts = parsePoints(fx.text ?? ta.value, U, imp);
    if (pts.line) { fx.err = { key: 'mepfan.err.line', line: pts.line }; return; }
    fx.draft.fan.points = pts; fx.text = null;
    await persist();
  }));
  if (fx.err) fanBody.push(el('p', { 'data-fanpt-err': true, style: 'color:inherit;font-weight:600' }, '⚠ ' + t(fx.err.key, { line: fx.err.line ?? '' })));
  const f = x.fan;
  if (f.ok) {
    const lines = [t('mepfan.fan.point', { q: q(f.q), p: pa(f.p), pct: Math.round(f.pct * 10) / 10, dq: q(f.design.qLps) })];
    if (f.status === 'short') lines.length = 0, lines.push(t('mepfan.fan.short'));
    if (f.status === 'beyond') lines.length = 0, lines.push(t('mepfan.fan.beyond', { q: q(f.curve.qMax) }));
    fanBody.push(el('p', { 'data-fanpt-point': f.status }, ...lines));
    if (f.status === 'ok' && f.shaftW != null) fanBody.push(el('p', { 'data-fanpt-power': true }, t('mepfan.fan.power', { w: FU.show('power', f.shaftW, imp) + ' ' + FU.mark('power', imp), sfp: FU.show('sfp', f.sfp, imp) + ' ' + FU.mark('sfp', imp) })));
    if (f.status === 'ok' && f.leftOfPeak) fanBody.push(el('p', { 'data-fanpt-peak': true }, '⚠ ' + t('mepfan.fan.peak')));
    fanBody.push(el('p', { style: 'opacity:0.8' }, t('mepfan.fan.kind.' + f.kind) + ' ' + t('mepfan.fan.note', { q: q(f.design.qLps), p: pa(f.design.pPa) })));
    fanBody.push(chart(el, t, f, imp, U));
  } else fanBody.push(el('p', { 'data-fanpt-point': 'none', style: 'opacity:0.85' }, t('mepfan.' + (f.key === 'fan.none' ? 'fan.none' : 'err.' + String(f.key).replace(/^fan\./, '')))));

  // ------------------------------------------------------------------------------------------------ the balancing table
  const b = x.balance, balBody = [];
  if (!b.ok) balBody.push(el('p', {}, t('mepfan.bal.none')));
  else {
    const head = t('mepfan.bal.head', { q: U.mark('airflow', imp), p: U.mark('airpressure', imp) }).split('|');
    if (b.damperLoss) head.push(t('mepfan.bal.ownloss', { p: U.mark('airpressure', imp) }));   // MW.1247: the open damper's own loss, apart from what it has to take up
    balBody.push(el('p', {}, t('mepfan.bal.intro')));
    balBody.push(el('div', { style: 'overflow-x:auto' }, el('table', { 'data-fanpt-table': 'balance', style: 'width:100%;border-collapse:collapse;margin:0.5rem 0' },
      el('thead', {}, el('tr', {}, ...head.map((h) => el('th', { style: 'text-align:left' }, h)))),
      el('tbody', {}, ...b.rows.map((row, i) => el('tr', { 'data-fanpt-term': row.key, 'data-fanpt-index': i === 0 ? 'yes' : undefined },
        el('td', {}, row.label + (i === 0 ? ' ' + t('mepfan.bal.indexmark') : '')), el('td', {}, U.show('airflow', row.designLps, imp)), el('td', {}, U.show('airpressure', row.pathPa, imp)),
        el('td', {}, i === 0 ? t('mepfan.bal.open') : U.show('airpressure', row.damperPa, imp)), el('td', {}, U.show('airflow', row.openLps, imp)),
        el('td', {}, row.openPct == null ? '—' : String(Math.round(row.openPct))), b.damperLoss ? el('td', { 'data-fanpt-ownloss': true }, row.ownOpenPa ? (imp ? String(Math.round(U.value('airpressure', row.ownOpenPa, true) * 1000) / 1000) : U.show('airpressure', row.ownOpenPa, false)) : '—') : null))))));
    balBody.push(el('p', { 'data-fanpt-open': b.fanAssumed ? 'assumed' : b.status }, b.fanAssumed ? t('mepfan.bal.assumed', { q: q(b.designTotalLps) })
      : b.status === 'ok' ? t('mepfan.bal.fromfan', { q: q(b.openTotalLps), p: pa(b.openPa), dq: q(b.designTotalLps) }) : t('mepfan.bal.fanoff')));
    if (b.ownTerm) balBody.push(el('p', { 'data-fanpt-ownterm': true, style: 'opacity:0.8' }, t('mepfan.bal.ownterm', { n: b.ownTerm })));
    if (!b.termDpPa && !b.ownTerm) balBody.push(el('p', { style: 'opacity:0.8' }, t('mepfan.bal.free')));
    if (b.unreached.length) balBody.push(el('p', {}, t('mepfan.bal.unreached', { names: b.unreached.join(', ') })));
    balBody.push(el('p', { style: 'opacity:0.8' }, t('mepfan.bal.note')));
  }

  // ------------------------------------------------------------------------------------------------ heat along the ducts
  const h = fx.draft.heat, H = x.heat, heatBody = [el('p', {}, t('mepfan.heat.intro'))];
  const tf = (label, key, kind, def, markKind) => {
    const v = h[key];
    const shown = v === null || v === undefined ? '' : (kind ? (kind === 'size' ? U.field('size', v, imp) : FU.field(kind, v, imp)) : String(v));
    const cur = input(label, shown, 'heat', key, def !== undefined ? { placeholder: def } : {});
    cur.i.addEventListener('change', () => {
      const raw = cur.i.value.trim();
      const val = raw === '' ? null : (kind === 'size' ? U.read('size', raw, imp) : kind ? FU.read(kind, raw, imp) : Number(raw));
      h[key] = Number.isFinite(val) ? val : (key === 'insMm' ? 0 : null); fx.dirty = true;
    });
    return cur.node;
  };
  heatBody.push(tf(t('mepfan.heat.supply', { u: FU.mark('temp', imp) }), 'supplyC', 'temp'), tf(t('mepfan.heat.ambient', { u: FU.mark('temp', imp) }), 'ambientC', 'temp'),
    tf(t('mepfan.heat.ins', { u: U.mark('size', imp) }), 'insMm', 'size'),
    tf(t('mepfan.heat.insk', { u: FU.mark('conduct', imp), v: FU.show('conduct', HEAT_DEFAULTS.insK, imp) }), 'insK', 'conduct', FU.show('conduct', HEAT_DEFAULTS.insK, imp)),
    tf(t('mepfan.heat.film', { u: FU.mark('film', imp), v: FU.show('film', HEAT_DEFAULTS.filmOut, imp) }), 'filmOut', 'film', FU.show('film', HEAT_DEFAULTS.filmOut, imp)),
    tf(t('mepfan.heat.maxdev', { u: FU.mark('delta', imp), v: FU.show('delta', HEAT_DEFAULTS.maxDevK, imp) }), 'maxDevK', 'delta', FU.show('delta', HEAT_DEFAULTS.maxDevK, imp)));
  // per run: the insulation and surroundings of this run when they differ from the system's
  const runs = [...new Map(r.res.segs.map((s) => [s.run, s])).values()];
  if (runs.length) {
    const rowHead = t('mepfan.heat.runhead', { t: U.mark('size', imp), k: FU.mark('conduct', imp), a: FU.mark('temp', imp) }).split('|');
    heatBody.push(el('p', {}, t('mepfan.heat.runs')), el('table', { 'data-fanpt-table': 'runs', style: 'width:100%;border-collapse:collapse;margin:0.25rem 0' }, el('thead', {}, el('tr', {}, ...rowHead.map((x2) => el('th', { style: 'text-align:left' }, x2)))),
      el('tbody', {}, ...runs.map((s) => {
        const cur = h.runs[s.run] || {};
        const cell = (key, kind) => {
          const shown = cur[key] == null ? '' : (kind === 'size' ? U.field('size', cur[key], imp) : FU.field(kind, cur[key], imp));
          const i = el('input', { type: 'text', inputmode: 'decimal', class: 'form-control form-control-sm', style: 'width:4.5rem', value: shown, 'data-fanpt-run': s.run + '.' + key, 'aria-label': t('mepfan.heat.runfield.' + key) });
          i.addEventListener('change', () => {
            const raw = i.value.trim(), val = raw === '' ? null : (kind === 'size' ? U.read('size', raw, imp) : FU.read(kind, raw, imp));
            const e = { ...(h.runs[s.run] || {}) };
            if (val === null || !Number.isFinite(val)) delete e[key]; else e[key] = val;
            if (Object.keys(e).length) h.runs[s.run] = e; else delete h.runs[s.run];
            fx.dirty = true;
          });
          return el('td', {}, i);
        };
        return el('tr', { 'data-fanpt-runrow': s.run }, el('td', {}, (s.size || '') + ' ' + String(s.run).slice(-6)), cell('insMm', 'size'), cell('insK', 'conduct'), cell('ambientC', 'temp'));
      }))));
  }
  heatBody.push(save(t('mepfan.heat.go'), async () => { await persist(); }));
  if (H.ok) {
    heatBody.push(el('table', { 'data-fanpt-table': 'heat-runs', style: 'width:100%;border-collapse:collapse;margin:0.5rem 0' }, el('thead', {}, el('tr', {}, ...t('mepfan.heat.runout', { q: FU.mark('heat', imp), t: FU.mark('temp', imp) }).split('|').map((x2) => el('th', { style: 'text-align:left' }, x2)))),
      el('tbody', {}, ...H.runs.map((rr) => { const s = runs.find((z) => z.run === rr.run); return el('tr', { 'data-fanpt-heatrun': rr.run }, el('td', {}, (s?.size || '') + ' ' + String(rr.run).slice(-6)), el('td', {}, String(Math.round(rr.lengthM * 10) / 10)), el('td', {}, FU.show('heat', rr.qW, imp)), el('td', {}, FU.show('temp', rr.tOut, imp))); })),
      el('tfoot', {}, el('tr', {}, el('td', {}, t('mepfan.heat.total')), el('td'), el('td', { 'data-fanpt-heat-total': true }, FU.show('heat', H.totalW, imp)), el('td')))));
    if (!H.toFan) heatBody.push(el('table', { 'data-fanpt-table': 'heat-terms', style: 'width:100%;border-collapse:collapse;margin:0.5rem 0' }, el('thead', {}, el('tr', {}, ...t('mepfan.heat.termhead', { t: FU.mark('temp', imp), d: FU.mark('delta', imp) }).split('|').map((x2) => el('th', { style: 'text-align:left' }, x2)))),
      el('tbody', {}, ...H.terminals.map((tt) => el('tr', { 'data-fanpt-heatterm': tt.key, 'data-fanpt-off': tt.reached && Math.abs(tt.devK) > H.maxDevK + 1e-9 ? 'yes' : 'no' }, el('td', {}, tt.label), el('td', {}, tt.reached ? FU.show('temp', tt.tC, imp) : '—'), el('td', {}, tt.reached ? FU.show('delta', tt.devK, imp) : '—'))))));
    else heatBody.push(el('p', {}, t('mepfan.heat.tofan', { t: FU.show('temp', H.atFanC, imp) + ' ' + FU.mark('temp', imp) })));
    heatBody.push(el('p', { style: 'opacity:0.8' }, t('mepfan.heat.defaults', { film: FU.show('film', H.used.filmOut, imp) + ' ' + FU.mark('film', imp), k: FU.show('conduct', H.used.insK, imp) + ' ' + FU.mark('conduct', imp) })));
  } else heatBody.push(el('p', { 'data-fanpt-heat': 'none', style: 'opacity:0.85' }, t('mepfan.heat.notemps')));
  heatBody.push(el('p', { style: 'opacity:0.8' }, t('mepfan.heat.note')));

  // ------------------------------------------------------------------------------------------------ Compare fans
  fx.ctext ||= {}; fx.cerr ||= {}; fx.csort ||= null;
  if (fx.cimp !== imp) { fx.ctext = {}; fx.cerr = {}; fx.cimp = imp; }
  const cands = fx.draft.candidates, MAXC = 6, cmp = x.compare;
  const syncCands = () => {                                        // the typed curve boxes → the draft (SI); a line that does not read is kept as an error
    cands.forEach((c, i) => {
      if (fx.ctext[i] == null) return;
      const pts = parsePoints(fx.ctext[i], U, imp);
      if (pts.line) fx.cerr[i] = pts.line; else { c.points = pts; delete fx.ctext[i]; delete fx.cerr[i]; }
    });
  };
  const rerun = () => { fx.dirty = true; fx.open.cmp = true; if (S.rerun) S.rerun(); };
  const cmpBody = [el('p', {}, t('mepfan.cmp.intro'))];
  if (!cands.length) cmpBody.push(el('p', { 'data-fan-cmp-empty': true, style: 'opacity:0.85' }, t('mepfan.cmp.empty')));
  cands.forEach((c, i) => {
    const nm = input(t('mepfan.cmp.name'), c.name, 'cmp' + i, 'name');
    nm.i.addEventListener('change', () => { c.name = nm.i.value.slice(0, 60); fx.dirty = true; });
    const boxes = curveBoxes('cmp' + i, { rows: 4, text: fx.ctext[i] ?? c.points.map((p) => U.field('airflow', p[0], imp) + ', ' + U.field('airpressure', p[1], imp)).join('\n'),
      shutoffPa: c.shutoffPa, effPct: c.effPct, onText: (v) => { fx.ctext[i] = v; }, onShut: (v) => { c.shutoffPa = v; }, onEff: (v) => { c.effPct = v; } });
    cmpBody.push(el('div', { 'data-fan-cand': i, style: 'border:1px solid currentColor;padding:0.25rem 0.5rem;margin:0.5rem 0' }, nm.node, ...boxes.nodes,
      fx.cerr[i] ? el('p', { 'data-fan-cmp-err': i, style: 'font-weight:600' }, '⚠ ' + t('mepfan.cmp.err.line', { name: c.name || String(i + 1), line: fx.cerr[i] })) : null,
      button(t('mepfan.cmp.remove'), async () => { syncCands(); cands.splice(i, 1); const nt = {}, ne = {}; for (const k of Object.keys(fx.ctext)) { const n = Number(k); if (n !== i) nt[n > i ? n - 1 : n] = fx.ctext[k]; } for (const k of Object.keys(fx.cerr)) { const n = Number(k); if (n !== i) ne[n > i ? n - 1 : n] = fx.cerr[k]; } fx.ctext = nt; fx.cerr = ne; rerun(); }, { 'data-fan-cmp-remove': i })));
  });
  const full = cands.length >= MAXC;
  const addBtn = button(t('mepfan.cmp.add'), async () => { if (full) return; syncCands(); cands.push({ name: t('mepfan.cmp.default', { n: cands.length + 1 }), points: [], shutoffPa: 0, effPct: 0 }); rerun(); }, { 'data-fan-cmp-add': true });
  const copyBtn = button(t('mepfan.cmp.copy'), async () => {
    if (full) return;
    const fan = fx.draft.fan;
    if (!fan.points.length && !(fan.shutoffPa > 0)) { fx.cerr.copy = true; return; }
    delete fx.cerr.copy; syncCands();
    cands.push({ name: t('mepfan.cmp.sysname'), points: fan.points.map((p) => [p[0], p[1]]), shutoffPa: fan.shutoffPa, effPct: fan.effPct }); rerun();
  }, { 'data-fan-cmp-copy': true });
  if (full) for (const b of [addBtn, copyBtn]) { b.setAttribute('aria-disabled', 'true'); b.setAttribute('title', t('mepfan.cmp.full')); b.style.opacity = '0.6'; }
  cmpBody.push(el('div', { style: 'display:flex;gap:0.5rem;flex-wrap:wrap;margin:0.5rem 0' }, addBtn, copyBtn,
    button(t('mepfan.cmp.run'), async () => { syncCands(); rerun(); }, { 'data-fan-cmp-run': true }),
    button(t('mepfan.cmp.save'), async () => { syncCands(); await persist(); fx.open.cmp = true; }, { 'data-fan-cmp-save': true })));
  if (full) cmpBody.push(el('p', { 'data-fan-cmp-full': true }, t('mepfan.cmp.full')));
  if (fx.cerr.copy) cmpBody.push(el('p', { 'data-fan-cmp-copynone': true }, '⚠ ' + t('mepfan.cmp.copynone')));
  if (cmp.rows.length) {
    const head = t('mepfan.cmp.head', { q: U.mark('airflow', imp), p: U.mark('airpressure', imp), w: FU.mark('power', imp), s: FU.mark('sfp', imp) }).split('|');
    const cols = ['name', 'q', 'p', 'pct', 'shaftW', 'sfp', null];
    const remark = (r, i) => {
      const out = [];
      if (!r.ok) out.push(t('mepfan.err.' + String(r.key).replace(/^fan\./, '')));
      else if (r.status === 'short') out.push(t('mepfan.cmp.rem.nomeet'));
      else if (r.status === 'beyond') out.push(t('mepfan.cmp.rem.beyond'));
      else { if (r.short) out.push(t('mepfan.cmp.rem.short')); if (r.leftOfPeak) out.push(t('mepfan.cmp.rem.peak')); }
      if (i === cmp.best) out.push(t('mepfan.cmp.rem.best'));
      return out.join('; ');
    };
    const order = cmp.rows.map((r, i) => i);
    if (fx.csort) {
      const k = fx.csort.key, d = fx.csort.dir;
      const val = (i) => { const r = cmp.rows[i]; if (k === 'name') return String(r.name || '').toLowerCase(); return r.ok && r.status === 'ok' && Number.isFinite(r[k]) ? r[k] : null; };
      order.sort((a, b) => { const va = val(a), vb = val(b); if (va === null || vb === null) return va === vb ? a - b : (va === null ? 1 : -1); return (va < vb ? -1 : va > vb ? 1 : a - b) * d; });
    }
    const okRow = (r) => r.ok && r.status === 'ok';
    cmpBody.push(el('table', { 'data-fan-cmp-table': true, style: 'width:100%;border-collapse:collapse;margin:0.5rem 0' },
      el('thead', {}, el('tr', {}, ...head.map((h, n) => el('th', { style: 'text-align:left', 'aria-sort': fx.csort && fx.csort.key === cols[n] ? (fx.csort.dir > 0 ? 'ascending' : 'descending') : undefined },
        cols[n] ? button(h + (fx.csort && fx.csort.key === cols[n] ? (fx.csort.dir > 0 ? ' ▲' : ' ▼') : ''), async () => { fx.open.cmp = true; fx.csort = fx.csort && fx.csort.key === cols[n] ? (fx.csort.dir > 0 ? { key: cols[n], dir: -1 } : null) : { key: cols[n], dir: 1 }; }, { 'data-fan-cmp-sort': cols[n], title: t('mepfan.cmp.sort', { col: h }) }) : h)), el('th', {}))),
      el('tbody', {}, ...order.map((i) => { const r = cmp.rows[i];
        return el('tr', { 'data-fan-cmp-row': i, 'data-fan-cmp-status': r.ok ? r.status : 'error', 'data-fan-cmp-best': i === cmp.best ? 'yes' : undefined, class: i === cmp.best ? 'mepfan-best' : undefined, style: i === cmp.best ? 'font-weight:600' : undefined },
          el('td', {}, r.name || String(i + 1)), el('td', {}, okRow(r) ? U.show('airflow', r.q, imp) : '—'), el('td', {}, okRow(r) ? U.show('airpressure', r.p, imp) : '—'),
          el('td', {}, okRow(r) ? String(Math.round(r.pct * 10) / 10) : '—'), el('td', {}, okRow(r) && r.shaftW != null ? FU.show('power', r.shaftW, imp) : '—'), el('td', {}, okRow(r) && r.sfp != null ? FU.show('sfp', r.sfp, imp) : '—'),
          el('td', { 'data-fan-cmp-remark': true }, remark(r, i)),
          el('td', {}, r.ok ? button(t('mepfan.cmp.use'), async () => {
            syncCands(); const c = cands[i];
            fx.draft.fan = { ...fx.draft.fan, points: c.points.map((p) => [p[0], p[1]]), shutoffPa: c.shutoffPa, effPct: c.effPct };
            fx.text = null; await persist(); fx.open.fan = true;
          }, { 'data-fan-cmp-use': i }) : null)); }))));
    const dq = cmp.design ? q(cmp.design.qLps) : '';
    if (cmp.best >= 0) cmpBody.push(el('p', { 'data-fan-cmp-bestline': true }, t('mepfan.cmp.bestline', { name: cmp.rows[cmp.best].name || String(cmp.best + 1), pct: Math.round(cmp.rows[cmp.best].pct * 10) / 10, q: dq })));
    else if (cmp.design) cmpBody.push(el('p', { 'data-fan-cmp-none': true }, t('mepfan.cmp.none', { q: dq })));
    if (cmp.chart.fans.some((l) => l.points.length)) cmpBody.push(compareChart(el, t, cmp, imp, U));
    if (cmp.design) cmpBody.push(el('p', { style: 'opacity:0.8' }, t('mepfan.cmp.note', { q: dq, p: pa(cmp.design.pPa) })));
  }

  return el('div', { 'data-fanpt': true }, fold('fan', t('mepfan.fan.title'), fanBody), fold('cmp', t('mepfan.cmp.title'), cmpBody, 'data-fan-compare'), fold('bal', t('mepfan.bal.title'), balBody), fold('heat', t('mepfan.heat.title'), heatBody));
}

/** The fan curve and the system curve, with the working point marked: a small SVG, no library. */
function chart(el, t, f, imp, U) {
  const W = 300, Hh = 188, L = 44, B = 28, T = 20, R = 8, cw = W - L - R, ch = Hh - T - B;
  const xmax = f.chart.top, ymax = Math.max(1, ...f.chart.fan.map((p) => p[1]), f.design.pPa * 1.2);
  const X = (q) => L + (q / xmax) * cw, Y = (p) => T + ch - (Math.min(p, ymax) / ymax) * ch;
  const mk = (tag, a, txt) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(a)) n.setAttribute(k, v); if (txt !== undefined) n.textContent = txt; return n; };
  const poly = (pts, extra) => mk('polyline', { points: pts.filter((p) => p[1] <= ymax * 1.5).map((p) => X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join(' '), fill: 'none', stroke: 'currentColor', 'stroke-width': '2', ...extra });
  const svg = mk('svg', { viewBox: '0 0 ' + W + ' ' + Hh, width: '100%', role: 'img', 'aria-label': t('mepfan.chart.label'), 'data-fanpt-chart': true, style: 'max-width:26rem' });
  svg.append(mk('line', { x1: L, y1: T, x2: L, y2: T + ch, stroke: 'currentColor', 'stroke-width': '1' }), mk('line', { x1: L, y1: T + ch, x2: L + cw, y2: T + ch, stroke: 'currentColor', 'stroke-width': '1' }));
  for (let i = 0; i <= 4; i++) {
    const q = xmax * i / 4, p = ymax * i / 4;
    svg.append(mk('text', { x: X(q), y: Hh - 14, 'font-size': '9', 'text-anchor': 'middle', fill: 'currentColor' }, U.show('airflow', q, imp)), mk('text', { x: L - 3, y: Y(p) + 3, 'font-size': '9', 'text-anchor': 'end', fill: 'currentColor' }, U.show('airpressure', p, imp)));
  }
  svg.append(mk('text', { x: L + cw / 2, y: Hh - 3, 'font-size': '9', 'text-anchor': 'middle', fill: 'currentColor' }, t('mepfan.chart.x', { u: U.mark('airflow', imp) })), mk('text', { x: 2, y: 9, 'font-size': '9', fill: 'currentColor' }, t('mepfan.chart.y', { u: U.mark('airpressure', imp) })));
  svg.append(poly(f.chart.system, { 'stroke-dasharray': '5 3', 'stroke-width': '1.5', 'data-fanpt-line': 'system' }), poly(f.chart.fan, { 'data-fanpt-line': 'fan' }));
  if (f.chart.point) svg.append(mk('circle', { cx: X(f.chart.point[0]), cy: Y(f.chart.point[1]), r: 5, fill: 'currentColor', stroke: 'currentColor', 'data-fanpt-mark': true }));
  svg.append(mk('text', { x: L + cw - 2, y: T + 10, 'font-size': '9', 'text-anchor': 'end', fill: 'currentColor' }, '— ' + t('mepfan.chart.fan')), mk('text', { x: L + cw - 2, y: T + 21, 'font-size': '9', 'text-anchor': 'end', fill: 'currentColor' }, '- - ' + t('mepfan.chart.sys')));
  return el('figure', { style: 'margin:0.5rem 0' }, svg);
}

const DASHES = ['', '9 3', '2 3', '9 3 2 3', '5 2', '1 2'];
/** Every compared fan's curve (each its own dash pattern, named in the legend) and the duct system's curve: a small SVG, no library. */
function compareChart(el, t, c, imp, U) {
  const W = 320, Hh = 188, L = 44, B = 28, T = 20, R = 8, cw = W - L - R, ch = Hh - T - B;
  const xmax = c.chart.top, ymax = Math.max(1, ...c.chart.fans.flatMap((l) => l.points.map((p) => p[1])), c.design.pPa * 1.2);
  const X = (q) => L + (q / xmax) * cw, Y = (p) => T + ch - (Math.min(p, ymax) / ymax) * ch;
  const mk = (tag, a, txt) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(a)) n.setAttribute(k, v); if (txt !== undefined) n.textContent = txt; return n; };
  const poly = (pts, extra) => mk('polyline', { points: pts.filter((p) => p[1] <= ymax * 1.5).map((p) => X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join(' '), fill: 'none', stroke: 'currentColor', 'stroke-width': '2', ...extra });
  const svg = mk('svg', { viewBox: '0 0 ' + W + ' ' + Hh, width: '100%', role: 'img', 'aria-label': t('mepfan.cmp.chart.label'), 'data-fan-cmp-chart': true, style: 'max-width:28rem' });
  svg.append(mk('line', { x1: L, y1: T, x2: L, y2: T + ch, stroke: 'currentColor', 'stroke-width': '1' }), mk('line', { x1: L, y1: T + ch, x2: L + cw, y2: T + ch, stroke: 'currentColor', 'stroke-width': '1' }));
  for (let i = 0; i <= 4; i++) {
    const q = xmax * i / 4, p = ymax * i / 4;
    svg.append(mk('text', { x: X(q), y: Hh - 14, 'font-size': '9', 'text-anchor': 'middle', fill: 'currentColor' }, U.show('airflow', q, imp)), mk('text', { x: L - 3, y: Y(p) + 3, 'font-size': '9', 'text-anchor': 'end', fill: 'currentColor' }, U.show('airpressure', p, imp)));
  }
  svg.append(mk('text', { x: L + cw / 2, y: Hh - 3, 'font-size': '9', 'text-anchor': 'middle', fill: 'currentColor' }, t('mepfan.chart.x', { u: U.mark('airflow', imp) })), mk('text', { x: 2, y: 9, 'font-size': '9', fill: 'currentColor' }, t('mepfan.chart.y', { u: U.mark('airpressure', imp) })));
  svg.append(poly(c.chart.system, { 'stroke-width': '1', 'stroke-dasharray': '1 3', 'data-fan-cmp-line': 'system' }));
  const legend = [];
  c.chart.fans.forEach((l, i) => {
    if (!l.points.length) return;
    const d = DASHES[i % DASHES.length], name = l.name || String(i + 1);
    svg.append(poly(l.points, { 'data-fan-cmp-line': 'fan' + i, ...(d ? { 'stroke-dasharray': d } : {}) }));
    legend.push([name, d]);
  });
  legend.push([t('mepfan.chart.sys'), '1 3']);
  const key = (d) => { const s = mk('svg', { viewBox: '0 0 30 8', width: '30', height: '8', 'aria-hidden': 'true' }); s.append(mk('line', { x1: 0, y1: 4, x2: 30, y2: 4, stroke: 'currentColor', 'stroke-width': '2', ...(d ? { 'stroke-dasharray': d } : {}) })); return s; };
  const ul = el('ul', { 'data-fan-cmp-legend': true, style: 'list-style:none;padding:0;margin:0.25rem 0;display:flex;gap:0.25rem 1rem;flex-wrap:wrap' }, ...legend.map(([n, d]) => el('li', { style: 'display:flex;gap:0.35rem;align-items:center' }, key(d), el('span', {}, n))));
  return el('figure', { style: 'margin:0.5rem 0' }, svg, ul);
}

/** Rows appended to the saved duct report: the three results, in the project's units. */
export function fanReportRows(r, imp, t, U) {
  const x = r.fanx; if (!x) return [];
  const rows = [], q = (v) => U.show('airflow', v, imp), p = (v) => U.show('airpressure', v, imp);
  rows.push([], [t('mepfan.fan.title')]);
  if (x.fan.ok && x.fan.status === 'ok') {
    rows.push([t('mepfan.csv.point'), q(x.fan.q), U.mark('airflow', imp), p(x.fan.p), U.mark('airpressure', imp), Math.round(x.fan.pct * 10) / 10 + ' %']);
    if (x.fan.shaftW != null) rows.push([t('mepfan.csv.power'), FU.show('power', x.fan.shaftW, imp), FU.mark('power', imp), FU.show('sfp', x.fan.sfp, imp), FU.mark('sfp', imp)]);
  } else rows.push([t(x.fan.ok ? 'mepfan.fan.' + x.fan.status : 'mepfan.fan.none')]);
  rows.push([], [t('mepfan.bal.title')]);
  if (x.balance.ok) {
    rows.push(t('mepfan.bal.head', { q: U.mark('airflow', imp), p: U.mark('airpressure', imp) }).split('|'));
    for (const row of x.balance.rows) rows.push([row.label, q(row.designLps), p(row.pathPa), p(row.damperPa), q(row.openLps), row.openPct == null ? '' : Math.round(row.openPct)]);
    rows.push([x.balance.fanAssumed ? t('mepfan.bal.assumed', { q: q(x.balance.designTotalLps) + ' ' + U.mark('airflow', imp) }) : t('mepfan.bal.fromfan', { q: q(x.balance.openTotalLps) + ' ' + U.mark('airflow', imp), p: p(x.balance.openPa) + ' ' + U.mark('airpressure', imp), dq: q(x.balance.designTotalLps) + ' ' + U.mark('airflow', imp) })]);
  }
  if (x.compare && x.compare.rows.length) {
    rows.push([], [t('mepfan.cmp.title')], t('mepfan.cmp.head', { q: U.mark('airflow', imp), p: U.mark('airpressure', imp), w: FU.mark('power', imp), s: FU.mark('sfp', imp) }).split('|'));
    x.compare.rows.forEach((c, i) => {
      const okr = c.ok && c.status === 'ok';
      rows.push([c.name, okr ? q(c.q) : '', okr ? p(c.p) : '', okr ? Math.round(c.pct * 10) / 10 : '', okr && c.shaftW != null ? FU.show('power', c.shaftW, imp) : '', okr && c.sfp != null ? FU.show('sfp', c.sfp, imp) : '',
        !c.ok ? t('mepfan.err.' + String(c.key).replace(/^fan\./, '')) : c.status === 'short' ? t('mepfan.cmp.rem.nomeet') : c.status === 'beyond' ? t('mepfan.cmp.rem.beyond') : [c.short ? t('mepfan.cmp.rem.short') : '', c.leftOfPeak ? t('mepfan.cmp.rem.peak') : '', i === x.compare.best ? t('mepfan.cmp.rem.best') : ''].filter(Boolean).join('; ')]);
    });
  }
  rows.push([], [t('mepfan.heat.title')]);
  if (x.heat.ok) {
    rows.push(t('mepfan.heat.runout', { q: FU.mark('heat', imp), t: FU.mark('temp', imp) }).split('|'));
    for (const rr of x.heat.runs) rows.push([String(rr.run), Math.round(rr.lengthM * 10) / 10, FU.show('heat', rr.qW, imp), FU.show('temp', rr.tOut, imp)]);
    rows.push([t('mepfan.heat.total'), '', FU.show('heat', x.heat.totalW, imp)]);
    if (!x.heat.toFan) { rows.push(t('mepfan.heat.termhead', { t: FU.mark('temp', imp), d: FU.mark('delta', imp) }).split('|')); for (const tt of x.heat.terminals) rows.push([tt.label, tt.reached ? FU.show('temp', tt.tC, imp) : '', tt.reached ? FU.show('delta', tt.devK, imp) : '']); }
  } else rows.push([t('mepfan.heat.notemps')]);
  return rows;
}
