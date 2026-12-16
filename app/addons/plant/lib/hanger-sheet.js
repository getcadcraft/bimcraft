/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hanger-sheet.js — drawings, parts list and schedule of the shared hangers (FX.855). DOM-free (tested in Node). One sheet per hanger MARK: the view
 * across the services with its dimensions, the parts, the loads and the checks. Drawn as iso.js entities, so SVG and DXF come out of the same writers.
 *
 *   sheetsOf(analysed, { names: Map(run guid → text), project, date, settings }) → [{ mark, count, entities, paper, svg, dxf }]
 *   partsCsv(analysed) · scheduleCsv(analysed, { names }) · checkLines(check, def) → [text]
 */
import { t, csv } from './core.js';
import { toSvg, toDxf } from './iso.js';
import { partsOf, meshes, channelName } from './hanger-geom.js';

const PAPER = { w: 420, h: 297 };
const f0 = (n) => String(Math.round(n));
export const kN = (n) => (Math.round(n / 10) / 100).toFixed(2);
const pc = (u) => (u === null || u === undefined ? t('hg.na') : Math.round(u * 100) + ' %');

/** The checks as lines of text: every figure with its limit, and what was not checked. Used by the panel and the sheet. */
export function checkLines(c, def) {
  if (!c) return [];
  const L = [t('hg.line.load', { total: kN(c.total), n: c.services.length, method: (c.methods || []).map((m) => t('hg.method.' + m)).join(', ') })];
  const ch = c.channel;
  if (ch) {
    L.push(t('hg.line.moment', { M: (ch.M / 1e6).toFixed(3), sigma: ch.sigma.toFixed(1), fy: ch.fy ? f0(ch.fy) : t('hg.nottyped'), util: pc(ch.util) }));
    L.push(t('hg.line.shear', { V: kN(ch.V), tau: ch.tau.toFixed(1), util: pc(ch.tauUtil) }));
    L.push(t('hg.line.defl', { d: ch.defl.toFixed(2), L: f0(ch.L), limit: ch.limit ? ch.limit.toFixed(2) + ' mm' : t('hg.nottyped'), util: pc(ch.deflUtil) }));
    L.push(t('hg.line.section.' + ch.from, { I: (ch.I / 1e4).toFixed(2), W: (ch.W / 1e3).toFixed(2) }));
  }
  if (c.rods.length) { const r = c.rods.reduce((a, b) => (b.N > a.N ? b : a)); L.push(t('hg.line.rod', { rod: def.rod.size + ' ' + def.rod.cls, N: kN(r.N), R: r.FtRd ? kN(r.FtRd) : t('hg.nottyped'), util: pc(r.util) })); }
  if (c.wall) L.push(t('hg.line.wall', { M: (c.wall.M / 1e6).toFixed(3), V: kN(c.wall.V), a: f0(def.plateA) }));
  if (c.anchors.length) { const a = c.anchors.reduce((x, y) => (y.N + y.V > x.N + x.V ? y : x)); L.push(t('hg.line.anchor', { N: kN(a.N), V: kN(a.V), util: a.util === null ? t('hg.line.anchor.open') : pc(a.util) })); }
  if (c.posts.length) { const p = c.posts.reduce((x, y) => (y.N > x.N ? y : x)); L.push(t('hg.line.post', { N: kN(p.N), L: f0(p.length), R: p.NbRd ? kN(p.NbRd) : t('hg.nottyped'), util: pc(p.util) })); L.push(t('hg.line.post.floor')); }
  if (c.conn) L.push(t('hg.line.conn', { N: kN(c.conn.N), util: pc(c.conn.util) }));
  if (c.clamps.length) L.push(t('hg.line.clamp', { util: pc(Math.max(...c.clamps.map((x) => x.util))) }));
  for (const w of c.warnings || []) L.push(t('hg.warn.' + w));
  const miss = [...(c.missing || []).filter((m) => m !== 'weight'), ...(c.why || [])];
  if (miss.length) L.push(t('hg.line.missing', { what: miss.map((m) => t('hg.miss.' + m)).join('; ') }));
  return L;
}
export const stateText = (h) => (!h.check ? t('hg.err.' + h.geom.error) : t('hg.state.' + h.check.state, { util: Math.round(h.check.util * 100) }));

/** The front view of one hanger: every part body seen along the services, with the services themselves and the dimensions. */
/** Hangers of one mark are made alike but may carry different loads: the sheet shows the checks of the worst one. */
const rank = (h) => ({ over: 3, open: 2, ok: 1 }[h.check?.state] || 0);
const worstOf = (group) => group.slice().sort((a, b) => rank(b) - rank(a) || (b.check?.util || 0) - (a.check?.util || 0) || (b.check?.total || 0) - (a.check?.total || 0))[0];
function sheet(group, { names, project, date, settings }) {
  const h = worstOf(group), g = h.geom, def = h.def, E = [], ms = meshes(g, def);
  const pts = [];
  for (const m of ms) for (let i = 0; i < m.mesh.positions.length; i += 3) pts.push([m.mesh.positions[i + 1], m.mesh.positions[i + 2]]);
  for (const s of g.services) pts.push([s.v - s.hw, s.z - g.zTop - s.hh], [s.v + s.hw, s.z - g.zTop + s.hh]);
  const minV = Math.min(...pts.map((p) => p[0])), maxV = Math.max(...pts.map((p) => p[0])), minZ = Math.min(...pts.map((p) => p[1])), maxZ = Math.max(...pts.map((p) => p[1]));
  const box = { x: 30, y: 105, w: 220, h: 155 };
  const scale = Math.min(box.w / Math.max(1, maxV - minV), box.h / Math.max(1, maxZ - minZ), 0.25);
  const X = (v) => box.x + (box.w - (maxV - minV) * scale) / 2 + (v - minV) * scale, Y = (z) => box.y + (z - minZ) * scale;
  const line = (x1, y1, x2, y2, role = 'pipe') => E.push({ type: 'line', x1, y1, x2, y2, role });
  const rect = (a, b, c, d, role = 'pipe') => E.push({ type: 'poly', pts: [{ x: a, y: b }, { x: c, y: b }, { x: c, y: d }, { x: a, y: d }], closed: true, role });
  const txt = (x, y, s, ht = 3, ha = 'left', rot = 0) => E.push({ type: 'text', x, y, h: ht, ha, s, role: 'text', rot });
  rect(5, 5, PAPER.w - 5, PAPER.h - 5, 'frame');
  for (const m of ms) {
    if (m.role === 'clamp') continue;
    const P = m.mesh.positions;
    for (let i = 0; i + 23 < P.length; i += 24) {   // eight corners a box
      const v = [], z = [];
      for (let k = 0; k < 8; k++) { v.push(P[i + 3 * k + 1]); z.push(P[i + 3 * k + 2]); }
      rect(X(Math.min(...v)), Y(Math.min(...z)), X(Math.max(...v)), Y(Math.max(...z)));
    }
  }
  g.services.forEach((s, i) => {
    const cz = s.z - g.zTop, run = s.run, round = run.kind === 'pipe' || run.shape === 'round';
    if (round) E.push({ type: 'circle', cx: X(s.v), cy: Y(cz), r: s.hw * scale, role: 'symbol' });
    else rect(X(s.v - s.hw), Y(cz - s.hh), X(s.v + s.hw), Y(cz + s.hh), 'symbol');
    txt(X(s.v), Y(cz), String(i + 1), 3.5, 'center');
  });
  // dimensions across: from the left rod, post, wall or the left end of the channel
  const dim = (a, b, y, label) => { line(X(a), y, X(b), y, 'dim'); for (const v of [a, b]) line(X(v), y - 1.5, X(v), y + 1.5, 'dim'); txt((X(a) + X(b)) / 2, y + 2.2, label, 2.6, 'center'); };
  const holds = (g.rods.length ? g.rods : g.posts).map((r) => r.v);
  const origin = def.arr === 'wall' ? g.wallV : holds[0] ?? 0;
  const marks = [origin, ...g.services.map((s) => s.v), ...(holds.length > 1 ? [holds[1]] : [])].sort((a, b) => a - b);
  for (let i = 1; i < marks.length; i++) if (marks[i] - marks[i - 1] > 1) dim(marks[i - 1], marks[i], 96, f0(marks[i] - marks[i - 1]));
  if (holds.length > 1) dim(holds[0], holds[1], 89, f0(holds[1] - holds[0]));
  if (g.channel) dim(g.channel.v0, g.channel.v1, 82, t('hg.sheet.channel', { len: f0(g.channel.v1 - g.channel.v0) }));
  const up = g.rods[0] || g.posts[0];
  if (up) {
    const x = X(maxV) + 8, a = Y(up.z0 - g.zTop), b = Y(up.z1 - g.zTop);
    line(x, a, x, b, 'dim'); for (const y of [a, b]) line(x - 1.5, y, x + 1.5, y, 'dim');
    txt(x + 3, (a + b) / 2, f0(up.z1 - up.z0), 2.6, 'center', Math.PI / 2);
  }
  txt(PAPER.w / 2, PAPER.h - 15, t('hg.sheet.title', { mark: def.mark, arr: t('hg.arr.' + def.arr) }), 6, 'center');
  txt(15, PAPER.h - 24, t('hg.sheet.count', { n: group.length }) + '   ' + t('hg.sheet.top', { top: f0(g.zTop) }), 3.2);
  // the services
  let y = 270 - 6;
  txt(262, y, t('hg.sheet.services'), 3.4); y -= 5;
  g.services.forEach((s, i) => { txt(262, y, `${i + 1}. ${names.get(s.guid) || s.guid.slice(0, 8)}, ${t('hg.sheet.cl', { z: f0(s.z) })}`, 2.6); y -= 4.4; });
  y -= 3;
  txt(262, y, t('hg.sheet.parts'), 3.4); y -= 5;
  for (const p of partsOf(g, def)) { txt(262, y, `${p.qty} x ${p.part}`, 2.6); txt(325, y, p.size + (p.length ? ', ' + p.length + ' mm' : ''), 2.6); y -= 4.4; }
  y = 72;
  txt(15, y, t('hg.sheet.checks'), 3.4); y -= 5;
  for (const s of checkLines(h.check, def)) { txt(15, y, s, 2.5); y -= 4; }
  txt(15, 14, t('hg.sheet.channelname', { name: channelName(def.channel), anchor: settings?.anchorName || t('hg.part.size.typed') }), 2.6);
  txt(15, 10, t('sup.sheet.engineer'), 2.6);
  txt(PAPER.w - 10, 10, [project, date].filter(Boolean).join('  '), 2.6, 'right');
  return { entities: E, paper: PAPER };
}

export function sheetsOf(analysed, { names = new Map(), project = '', date = '', settings = {} } = {}) {
  const by = new Map();
  for (const h of analysed) { if (!h.geom.ok || !h.def.mark) continue; if (!by.has(h.def.mark)) by.set(h.def.mark, []); by.get(h.def.mark).push(h); }
  return [...by.entries()].sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })).map(([mark, group]) => {
    const sh = sheet(group, { names, project, date, settings });
    return { mark, count: group.length, entities: sh.entities, paper: sh.paper, svg: toSvg(sh), dxf: toDxf(sh) };
  });
}

/** Everything to order, added up over the hangers: the same part and size on one line. */
export function partsCsv(analysed) { return csv(partsRows(analysed)); }
/** The same as rows (FX.894: the Excel workbook takes numbers as numbers). */
export function partsRows(analysed) {
  const by = new Map();
  for (const h of analysed) {
    if (!h.geom.ok) continue;
    for (const p of partsOf(h.geom, h.def)) {
      const k = p.part + '|' + p.size, row = by.get(k) || { part: p.part, size: p.size, qty: 0, length: 0, mass: null, marks: new Set() };
      row.qty += p.qty; row.length += p.qty * p.length; if (p.mass !== null) row.mass = (row.mass || 0) + p.qty * p.mass; if (h.def.mark) row.marks.add(h.def.mark);
      by.set(k, row);
    }
  }
  return ([['part', 'size', 'qty', 'total_length_m', 'mass_kg', 'marks'], ...[...by.values()].map((r) => [r.part, r.size, r.qty, r.length ? Math.round(r.length) / 1000 : '', r.mass === null ? '' : Math.round(r.mass * 10) / 10, [...r.marks].join(' ')])]);
}

export function scheduleCsv(analysed, o = {}) { return csv(scheduleRows(analysed, o)); }
export function scheduleRows(analysed, { names = new Map() } = {}) {
  const head = ['mark', 'arrangement', 'carries', 'load_kN', 'channel_stress_MPa', 'channel_use_%', 'deflection_mm', 'deflection_use_%', 'rod_design_kN', 'rod_use_%', 'anchor_N_kN', 'anchor_V_kN', 'anchor_use_%', 'post_use_%', 'result', 'details'];
  const pct = (u) => (u === null || u === undefined ? '' : Math.round(u * 100));
  const max = (list, f) => (list.length ? Math.max(...list.map(f)) : null);
  const maxu = (list) => { const u = list.map((x) => x.util).filter((x) => x !== null); return u.length === list.length && u.length ? Math.max(...u) : null; };
  const rows = analysed.slice().sort((a, b) => (a.def.mark || '').localeCompare(b.def.mark || '', 'en', { numeric: true })).map((h) => {
    const c = h.check, carries = h.geom.services.map((s) => names.get(s.guid) || s.guid.slice(0, 8)).join(' + ');
    if (!c) return [h.def.mark, h.def.arr, carries, '', '', '', '', '', '', '', '', '', '', '', stateText(h), ''];
    const ch = c.channel;
    return [h.def.mark, h.def.arr, carries, Number(kN(c.total)), ch ? Math.round(ch.sigma * 10) / 10 : '', pct(ch?.util), ch ? Math.round(ch.defl * 100) / 100 : '', pct(ch?.deflUtil),
      c.rods.length ? Number(kN(max(c.rods, (r) => r.N))) : '', pct(c.rods.length ? maxu(c.rods) : null), c.anchors.length ? Number(kN(max(c.anchors, (a) => a.N))) : '', c.anchors.length ? Number(kN(max(c.anchors, (a) => a.V))) : '', pct(c.anchors.length ? maxu(c.anchors) : null), pct(c.posts.length ? maxu(c.posts) : null), stateText(h), checkLines(c, h.def).join(' | ')];
  });
  return [head, ...rows];
}
