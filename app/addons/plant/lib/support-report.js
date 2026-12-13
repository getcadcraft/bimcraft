/* SPDX-License-Identifier: Apache-2.0 */
/**
 * support-report.js — the engineering calculation report of the supports (FX.894 part i). DOM-free (tested in Node). One document for the model, or for one
 * run: the design values, then for each run its pipe, its longest span and the gap between its supports against it, the reactions of its supports,
 * and for each hanger mark the load, the channel, rod, anchor, post and clamp checks, every one with its limit and pass or fail.
 *
 * It is a report of the kit the other engines use (lib/report: the clause-traced calculation report, report/calc.js): every input has a unit, every
 * equation names its clause or source, every result names its equation and its limit, a result that fails becomes a Problem, and the engineer's
 * signature line and the disclaimer are printed and left blank. The figures are not worked out again here: the span comes from support-place.js,
 * the hanger checks from hanger-check.js, the reactions from the pipe stress check. A check that could not be made (a value nobody typed) is listed under
 * the inputs as "not checked", never given a pass.
 *
 *   buildReport({ project, date, runs, supports, hangers (hanger-check analyse() rows), names: Map(run guid → text), S (support settings), H (hanger settings),
 *                 spanDetail(run) → maxSpan() | null, spanLimit(run) → mm | null, only? (a run guid), by? }) → { report, html, markdown, problems, counts }
 *   refuses with an Error whose message is the key `rep.err.nothing` when there is nothing to report.
 */
import { t } from './core.js';
import { runLength } from './supports.js';
import { propsFor } from './span-material.js';
import { stateText } from './hanger-sheet.js';
import { FORMAT, VERSION, validate, problemsOf, toHtml, toMarkdown } from '../../../report/calc.js';

const r1 = (v) => Math.round(v * 10) / 10, r3 = (v) => Math.round(v * 1000) / 1000;
const kN = (n) => r3(n / 1000);
const PRINT = '<style>body{font:14px/1.45 system-ui,sans-serif;margin:2rem auto;max-width:60rem;padding:0 1rem;color:#111}table{border-collapse:collapse;width:100%;margin:.5rem 0 1.25rem}th,td{border:1px solid #999;padding:.25rem .5rem;text-align:left;vertical-align:top}th{background:#eee}h1{font-size:1.5rem}h2{font-size:1.15rem;margin-top:1.5rem}@media print{body{margin:0;max-width:none}h2{break-after:avoid}tr{break-inside:avoid}}</style>';   // i18n-ignore: the printed page style
export const ENGINE = { id: 'plant-supports', version: '0.10' };

export function buildReport({ project = '', date = '', runs = [], supports = [], hangers = [], names = new Map(), S = {}, H = {}, spanDetail = () => null, spanLimit = () => null, only = null, by = '' } = {}) {
  const inputs = [], results = [], notChecked = [];
  const input = (name, symbol, value, unit) => inputs.push({ name: String(name).slice(0, 120), symbol, value: typeof value === 'string' ? value.slice(0, 80) : value, unit });
  const no = (name, why) => { notChecked.push(name); input(name, '', t('rep.not.checked', { why }), '-'); };
  const eqs = [
    { id: 'span-stress', text: t('rep.eq.span-stress'), clause: t('rep.cl.beam2') },
    { id: 'span-defl', text: t('rep.eq.span-defl'), clause: t('rep.cl.beam4') },
    { id: 'gap', text: t('rep.eq.gap'), clause: t('rep.cl.gap') },
    { id: 'reaction', text: t('rep.eq.reaction'), clause: t('rep.cl.reaction') },
    { id: 'hg-load', text: t('rep.eq.hg-load'), clause: t('rep.cl.hg-load') },
    { id: 'hg-channel', text: t('rep.eq.hg-channel'), clause: t('rep.cl.hg-beam') },
    { id: 'hg-shear', text: t('rep.eq.hg-shear'), clause: t('rep.cl.hg-beam') },
    { id: 'hg-defl', text: t('rep.eq.hg-defl'), clause: t('rep.cl.hg-beam') },
    { id: 'hg-rod', text: t('rep.eq.hg-rod'), clause: t('rep.cl.hg-rod') },
    { id: 'hg-anchor', text: t('rep.eq.hg-anchor'), clause: t('rep.cl.hg-anchor') },
    { id: 'hg-post', text: t('rep.eq.hg-post'), clause: t('rep.cl.hg-post') },
    { id: 'hg-cap', text: t('rep.eq.hg-cap'), clause: t('rep.cl.hg-cap') },
  ];
  const used = new Set();
  const result = (name, symbol, value, unit, equation, limit) => { used.add(equation); results.push({ name, symbol, value, unit, equation, clause: eqs.find((e) => e.id === equation).clause, ...(limit ? { limit, pass: limit.op === '<=' ? value <= limit.value : value >= limit.value } : {}) }); };
  const util = (name, equation, u) => { if (u === null || u === undefined || !Number.isFinite(u)) return false; result(name, 'u', r3(u), '-', equation, { op: '<=', value: 1 }); return true; };

  const allRuns = runs.filter((r) => !only || r.guid === only);
  const nm = (g) => names.get(g) || g.slice(0, 8);
  const live = supports.filter((x) => !x.orphan);
  if (project) input(t('rep.in.project'), '', project, '-');
  if (date) input(t('rep.in.date'), '', date, '-');
  // the design values in force (kept in the model file)
  input(t('rep.in.Sh'), 'Sh', S.Sh ?? 0, 'MPa'); input(t('rep.in.fraction'), 'f', S.fraction ?? 0, '-'); input(t('rep.in.defl'), 'δ', S.defl ?? 0, 'mm'); input(t('rep.in.E'), 'E', S.E ?? 0, 'MPa');
  input(t('rep.in.contents'), 'ρc', S.contents ?? 0, 'kg/m3'); input(t('rep.in.insulation'), 'wi', S.insulation ?? 0, 'kg/m');
  input(t('rep.in.gammaG'), 'γG', H.gammaG ?? 0, '-');
  if (H.fy) input(t('rep.in.fy'), 'fy', H.fy, 'MPa'); else no(t('rep.in.fy'), t('rep.why.fy'));

  let nRuns = 0, nSup = 0;
  for (const run of allRuns) {
    const mine = live.filter((x) => x.run === run.guid);
    const held = hangers.filter((h) => h.geom && h.geom.ok && h.geom.services.some((s) => s.guid === run.guid));
    if (!mine.length && !held.length && !only) continue;
    nRuns++;
    const L = runLength(run.points), label = nm(run.guid);
    const sect = run.kind === 'pipe' ? t('rep.in.sect.pipe', { size: run.size, mat: run.mat, cls: run.cls ? ' ' + run.cls : '', od: r1(run.od) }) : (run.shape === 'round' ? 'Ø' + Math.round(run.w) : Math.round(run.w) + ' x ' + Math.round(run.h)) + ' mm';
    input(t('rep.in.run', { run: label }), '', sect + ', ' + t('rep.in.system', { system: run.system }), '-');
    input(t('rep.in.length', { run: label }), 'L', r1(L), 'mm');
    // the span
    const det = run.kind === 'pipe' ? spanDetail(run) : null, lim = spanLimit(run);
    const positions = [...mine.map((x) => ({ s: x.s })), ...held.flatMap((h) => h.geom.services.filter((s) => s.guid === run.guid).map((s) => ({ s: s.s })))];
    if (det) {
      const mp = propsFor(run.mat, S.over);
      input(t('rep.in.pipe-w', { run: label }), 'w', r1(det.w * 1000), 'N/m');
      if (mp) input(t('rep.in.material', { run: label }), '', t('rep.in.material.v', { group: t('rep.group.' + mp.group), E: mp.E, creep: mp.creep, Sh: mp.Sh, rho: mp.rho, status: t('sup.span.status.' + mp.status) }), '-');
      result(t('rep.res.span-stress', { run: label }), 'L', Math.round(det.byStress), 'mm', 'span-stress');
      result(t('rep.res.span-defl', { run: label }), 'L', Math.round(det.byDefl), 'mm', 'span-defl');
    }
    const limit = lim ?? (det ? det.L : null);
    if (positions.length || limit) {
      const pts = [0, ...positions.map((p) => p.s).sort((a, b) => a - b), L];
      let gap = 0; for (let i = 1; i < pts.length; i++) gap = Math.max(gap, pts[i] - pts[i - 1]);
      if (limit) result(t('rep.res.gap', { run: label }), 'g', Math.round(gap), 'mm', 'gap', { op: '<=', value: Math.round(limit) });
      else no(t('rep.res.gap', { run: label }), run.kind === 'duct' ? t('rep.why.ductspacing') : t('rep.why.spanrule'));
    }
    // the reactions of its pipe supports
    for (const x of mine.sort((a, b) => a.s - b.s)) {
      nSup++;
      input(t('rep.in.support', { mark: x.mark || '?', run: label }), 's', Math.round(x.s), 'mm');
      if (x.reactions) {
        result(t('rep.res.react-w', { mark: x.mark || '?', run: label }), 'R', kN(Math.abs(x.reactions.weight?.[2] || 0)), 'kN', 'reaction');
        result(t('rep.res.react-t', { mark: x.mark || '?', run: label }), 'Rt', kN(Math.hypot(x.reactions.thermal?.[0] || 0, x.reactions.thermal?.[1] || 0, x.reactions.thermal?.[2] || 0)), 'kN', 'reaction');
      } else no(t('rep.res.react-w', { mark: x.mark || '?', run: label }), t('rep.why.reactions'));
    }
  }

  // the hangers, one block per mark: the worst of the hangers that share it
  const rank = (h) => ({ over: 3, open: 2, ok: 1 }[h.check?.state] || 0);
  const byMark = new Map();
  for (const h of hangers) {
    if (!h.geom || !h.geom.ok || !h.check) continue;
    if (only && !h.geom.services.some((s) => s.guid === only)) continue;
    const k = h.def.mark || h.guid.slice(0, 6);
    if (!byMark.has(k)) byMark.set(k, []);
    byMark.get(k).push(h);
  }
  let nHg = 0;
  for (const [mark, group] of [...byMark].sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))) {
    const h = group.slice().sort((a, b) => rank(b) - rank(a) || (b.check.util || 0) - (a.check.util || 0))[0], c = h.check, def = h.def;
    nHg += group.length;
    const hn = t('rep.hg', { mark });
    input(t('rep.in.hg', { mark }), '', t('rep.in.hg.v', { arr: t('hg.arr.' + def.arr), n: group.length, channel: def.channel?.name || '', rod: def.rod ? def.rod.size + ' ' + def.rod.cls : '', services: h.geom.services.map((s) => nm(s.guid)).join(' + ') }), '-');
    result(t('rep.res.hg-load', { hg: hn }), 'P', kN(c.total), 'kN', 'hg-load');
    if (c.channel) {
      if (!util(t('rep.res.hg-channel', { hg: hn }), 'hg-channel', c.channel.util)) no(t('rep.res.hg-channel', { hg: hn }), t('rep.why.fy'));
      if (!util(t('rep.res.hg-shear', { hg: hn }), 'hg-shear', c.channel.tauUtil)) no(t('rep.res.hg-shear', { hg: hn }), t('rep.why.fy'));
      if (!util(t('rep.res.hg-defl', { hg: hn }), 'hg-defl', c.channel.deflUtil)) no(t('rep.res.hg-defl', { hg: hn }), t('rep.why.defl'));
    }
    for (const r of c.rods) if (!util(t('rep.res.hg-rod', { hg: hn }), 'hg-rod', r.util)) { no(t('rep.res.hg-rod', { hg: hn }), t('rep.why.rod')); break; }
    for (const a of c.anchors) if (!util(t('rep.res.hg-anchor', { hg: hn, where: t('rep.where.' + a.where) }), 'hg-anchor', a.util)) { no(t('rep.res.hg-anchor', { hg: hn, where: t('rep.where.' + a.where) }), t('rep.why.anchor')); break; }
    for (const p of c.posts) if (!util(t('rep.res.hg-post', { hg: hn }), 'hg-post', p.util)) { no(t('rep.res.hg-post', { hg: hn }), t('rep.why.fy')); break; }
    if (c.conn) util(t('rep.res.hg-conn', { hg: hn }), 'hg-cap', c.conn.util); else if ((c.missing || []).includes('conn')) no(t('rep.res.hg-conn', { hg: hn }), t('rep.why.cap'));
    for (const k of c.clamps) util(t('rep.res.hg-clamp', { hg: hn }), 'hg-cap', k.util);
    if ((c.missing || []).includes('clamp')) no(t('rep.res.hg-clamp', { hg: hn }), t('rep.why.cap'));
    if ((c.missing || []).includes('weight')) no(t('rep.res.hg-load', { hg: hn }), t('rep.why.weight'));
    input(t('rep.in.hg.state', { mark }), '', stateText(h), '-');
  }
  if (!results.length) throw new Error('rep.err.nothing');
  const title = t('rep.title', { what: only ? nm(only) : t('rep.title.model'), project: project || '' }).trim();
  const report = {
    format: FORMAT, version: VERSION, id: 'supports-' + (project || 'model').replace(/[^\w-]+/g, '-').slice(0, 40) + (date ? '-' + date : ''), title: title.slice(0, 160), engine: ENGINE,
    inputs, equations: eqs.filter((e) => used.has(e.id)), results,
    revisions: [{ rev: 'A', date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '2000-01-01', by: (by || t('rep.by')).slice(0, 120), change: t('rep.rev.change') }],
  };
  const v = validate(report);
  if (!v.ok) throw new Error('rep.err.invalid: ' + v.errors.slice(0, 3).join('; '));
  return { report, html: toHtml(report).replace('<body>', PRINT + '<body>'), markdown: toMarkdown(report), problems: problemsOf(report), notChecked, counts: { runs: nRuns, supports: nSup, hangers: nHg, results: results.length, failed: problemsOf(report).length } };
}
