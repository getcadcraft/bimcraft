/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-dashboard.js: the model dashboard's figures, snapshots, trends and targets (market watch row MW.576). DOM-free:
 * node bin/test-bimcraft.mjs --dashboard10. The page is model-dashboard-ui.js.
 *
 *   readInput(ed, { audit, problems, fileSize, units }) → plain input { levels, elements, rooms, types, audit, fileSize }
 *       reads the open model once (ids by IFC class, the level of each, the rooms' areas from the same loops the Rooms schedule uses);
 *       a part it cannot read is null, never 0
 *   figures(input) → [{ id, group, label, vars, value, unit }]   value is null when it cannot be read (shown as a dash)
 *       unit: '' (a count) | 'm2' | 'bytes'; label is a language key (audit-style dash.fig.*) with vars for names from the model
 *   delta(figs, snapshot) → Map(id → now − then | null)         a figure missing or null on either side has no change
 *   series(snapshots, now, id) → [number|null]                  oldest first, ending with the figures now
 *   takeSnapshot(list, { at, name, figs }) → the list with the new snapshot last, the newest 50 kept (LIMITS.snapshots)
 *   cleanTargets(raw) · judge(figs, targets) → [{ id, op, value, now, met }]   met = null when the figure cannot be read
 *   readStore(w) / writeStore(w, store) · storeOp(store) → op   the model keeps { snapshots, targets } in one record on the project
 *   dashboardHtml(d, t) → one self-contained page (inline CSS and SVG, no script, no outside address); every model text is escaped
 *   dashboardCsv(d, t) → text   the figures now, then the snapshots (one column each)
 */
import { ModelWriter } from './model-write.js';
import { ids, val } from './ifc-util.js';
import { op } from './model-ops.js';
import { snapshotModel, loopsOf } from './model-ops.js';
import { loopAt } from './model-rooms.js';
import { disciplineOfIfc, IFC_CLASSES } from './clashfix/disciplines.js';
import { wallTypes } from './model-walls.js';
import { parseRecord, readRecordPset } from './record-contract.js';
import { autoRoomName } from './audit-bim.js';

export const STORE_PSET = 'CadCraft_ModelDashboard';
export const LIMITS = { snapshots: 50, name: 80, targets: 200 };
const AUDIT_SETS = ['rooms', 'tags', 'lod', 'clashes', 'interfaces', 'verification', 'roofcover', 'roomarea'];
const CODE_SET = [['audit.room.unnamed', 'rooms'], ['audit.tag', 'tags'], ['audit.lod', 'lod'], ['audit.clash', 'clashes'], ['audit.unverified', 'verification'], ['audit.roof', 'roofcover'], ['audit.area', 'roomarea'], ['audit.interface', 'interfaces'], ['audit.opening', 'interfaces'], ['audit.pen', 'interfaces']];
const STANDARD = ['IFCWALL', 'IFCWALLSTANDARDCASE', 'IFCSLAB', 'IFCDOOR', 'IFCWINDOW', 'IFCCOLUMN', 'IFCBEAM', 'IFCROOF', 'IFCCOVERING', 'IFCSTAIR', 'IFCRAILING', 'IFCFURNISHINGELEMENT'];
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// ---------------------------------------------------------------------------------------------------- reading the model
const CAMEL = new Map(Object.values(IFC_CLASSES).flat().map((c) => [c.toUpperCase(), c]));
const safe = (f, dflt = null) => { try { return f(); } catch (e) { return dflt; } };

/** Every element of the open model with its class, level and type, and the rooms with their area, in plain shapes. */
export function readInput(ed, { audit = null, problems = null, fileSize = null, now = null } = {}) {
  const w = new ModelWriter(ed.W, ed.api, ed.mid);
  const snap = safe(() => snapshotModel(ed));
  const levels = snap ? snap.levels.map((l) => ({ id: l.id, name: l.name || '' })) : null;
  const levelName = (id) => (id === null || id === undefined ? null : snap?.levels.find((l) => l.id === id)?.name || null);
  const so = safe(() => w.storeyOf(), null);
  const typeOf = new Map();
  for (const x of snap?.walls || []) typeOf.set(x.id, x.typeKey || null);
  for (const x of snap?.openings || []) typeOf.set(x.id, x.typeKey || null);
  // the level of what the file does not list under a storey: a door or window has its wall's, a floor, ceiling or roof its own
  const storeyOf = new Map();
  for (const x of [...(snap?.walls || []), ...(snap?.openings || []), ...(snap?.derived?.floors || []), ...(snap?.derived?.ceilings || []), ...(snap?.derived?.roofs || [])]) if (x.storey !== null && x.storey !== undefined) { storeyOf.set(x.id, x.storey); for (const p of x.parts || []) storeyOf.set(p, x.storey); }   // a roof's planes belong to its level
  let elements = null;
  if (so) {
    elements = [];
    const list = safe(() => ids(ed.api, ed.mid, 'IFCELEMENT', true), null);
    if (list) for (const id of list) {
      const cls = safe(() => String(ed.api.GetNameFromTypeCode(ed.api.GetLineType(ed.mid, id))).toUpperCase(), '');
      if (!cls || cls === 'IFCOPENINGELEMENT' || cls === 'IFCVIRTUALELEMENT') continue;
      elements.push({ id, cls, level: levelName(so.get(id) ?? storeyOf.get(id) ?? null), discipline: disciplineOfIfc(CAMEL.get(cls) || '') || null, hasType: typeOf.has(id) ? !!typeOf.get(id) : null });
    } else elements = null;
  }
  // rooms: the area of the loop round each one's seed, as the Rooms schedule has it
  let rooms = null;
  if (snap?.derived) {
    rooms = [];
    const loops = new Map();
    for (const sp of snap.derived.spaces || []) {
      if (!loops.has(sp.storey)) loops.set(sp.storey, safe(() => loopsOf(ed, sp.storey), null));
      const L = loops.get(sp.storey), loop = L && safe(() => loopAt(L.rooms, sp.seed));
      rooms.push({ level: levelName(sp.storey), use: String(sp.objectType || ''), name: sp.name || '', number: sp.number || '', area: loop && Number.isFinite(loop.area) ? loop.area / 1e6 : null });
    }
  }
  // types: wall types the model offers against the ones a wall uses
  let types = null;
  if (snap) {
    const defined = safe(() => wallTypes(w).map((x) => x.key), null);
    const used = new Set(snap.walls.map((x) => x.typeKey).filter(Boolean));
    types = { inUse: used.size + new Set(snap.openings.map((o) => o.typeKey).filter(Boolean)).size, never: defined ? defined.filter((k) => !used.has(k)).length : null };
  }
  // findings: what the last audit found (the person's step), split open and accepted by rule set
  let aud = null;
  if (audit && audit.summary) {
    const accepted = {};
    for (const p of problems || []) {
      if (!p.accepted) continue;
      const code = String(p.code || ''), hit = CODE_SET.find(([c]) => code.startsWith(c));
      const s = hit ? hit[1] : 'other';
      accepted[s] = (accepted[s] || 0) + 1;
    }
    aud = { at: audit.at || '', sets: audit.summary.map((x) => ({ set: x.set, found: x.found, accepted: accepted[x.set] || 0 })), unchecked: audit.summary.find((x) => x.set === 'verification')?.found ?? null };
  }
  return { levels, elements, rooms, types, audit: aud, fileSize: num(fileSize), now };
}

// ---------------------------------------------------------------------------------------------------- the figures
const F = (id, group, label, value, unit = '', vars = {}) => ({ id, group, label, vars, value: num(value), unit });
const count = (list, f) => list.reduce((n, x) => n + (f(x) ? 1 : 0), 0);
const tally = (list, key) => { const m = new Map(); for (const x of list) m.set(key(x), (m.get(key(x)) || 0) + 1); return m; };
const natural = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });

export function figures(input = {}) {
  const out = [];
  const { elements, rooms, levels, types, audit } = input;
  if (elements) {
    const byKind = tally(elements, (e) => e.cls);
    for (const k of STANDARD) if (!byKind.has(k)) byKind.set(k, 0);   // a kind the model has none of is 0, so a delete shows as a change
    for (const k of [...byKind.keys()].sort()) out.push(F('el.kind.' + k, 'elements', 'dash.fig.kind', byKind.get(k), '', { kind: k.replace(/^IFC/, '') }));
    const lv = [...(levels || []).map((l) => l.name)];
    for (const n of lv) out.push(F('el.level.' + n, 'levels', 'dash.fig.level', count(elements, (e) => e.level === n), '', { level: n }));
    const disc = tally(elements.filter((e) => e.discipline), (e) => e.discipline);
    for (const d of [...disc.keys()].sort()) out.push(F('el.disc.' + d, 'discipline', 'dash.fig.discipline', disc.get(d), '', { discipline: d }));
    out.push(F('el.nolevel', 'gaps', 'dash.fig.nolevel', count(elements, (e) => !e.level)));
    const typed = elements.filter((e) => e.hasType !== null);
    out.push(F('el.notype', 'gaps', 'dash.fig.notype', typed.length || !elements.length ? count(typed, (e) => !e.hasType) : null));
  } else {
    out.push(F('el.nolevel', 'gaps', 'dash.fig.nolevel', null), F('el.notype', 'gaps', 'dash.fig.notype', null));
  }
  if (rooms) {
    out.push(F('rooms.count', 'rooms', 'dash.fig.rooms', rooms.length));
    out.push(F('rooms.unnamed', 'rooms', 'dash.fig.unnamed', count(rooms, (r) => !String(r.name).trim() || autoRoomName(r.name))));
    const rl = [...new Set([...(levels || []).map((l) => l.name), ...rooms.map((r) => r.level).filter((x) => x)])];
    for (const n of rl) {
      const here = rooms.filter((r) => r.level === n);
      out.push(F('rooms.level.' + n, 'rooms', 'dash.fig.rooms-level', here.length, '', { level: n }));
      out.push(F('area.level.' + n, 'area', 'dash.fig.area-level', here.some((r) => r.area === null) ? null : here.reduce((s, r) => s + r.area, 0), 'm2', { level: n }));
    }
    const use = new Map();
    for (const r of rooms) { const u = r.use || ''; const g = use.get(u) || { n: 0, area: 0, bad: false }; g.n++; if (r.area === null) g.bad = true; else g.area += r.area; use.set(u, g); }
    for (const u of [...use.keys()].sort(natural)) {
      const g = use.get(u);
      out.push(F('rooms.use.' + u, 'use', u ? 'dash.fig.use-rooms' : 'dash.fig.nouse-rooms', g.n, '', { use: u }));
      out.push(F('area.use.' + u, 'use', u ? 'dash.fig.use-area' : 'dash.fig.nouse-area', g.bad ? null : g.area, 'm2', { use: u }));
    }
  } else out.push(F('rooms.count', 'rooms', 'dash.fig.rooms', null), F('rooms.unnamed', 'rooms', 'dash.fig.unnamed', null));
  out.push(F('types.inuse', 'types', 'dash.fig.types-used', types ? types.inUse : null), F('types.never', 'types', 'dash.fig.types-never', types ? types.never : null));
  // findings: only when the audit has been run; otherwise a dash
  for (const s of AUDIT_SETS) {
    const x = audit?.sets.find((y) => y.set === s);
    out.push(F('audit.open.' + s, 'findings', 'dash.fig.open', x ? Math.max(0, x.found - x.accepted) : null, '', { set: s }));
    out.push(F('audit.accepted.' + s, 'findings', 'dash.fig.accepted', x ? x.accepted : null, '', { set: s }));
  }
  out.push(F('verify.unchecked', 'findings', 'dash.fig.unchecked', audit ? audit.unchecked : null));
  out.push(F('file.size', 'file', 'dash.fig.size', input.fileSize ?? null, 'bytes'));
  return out;
}

// ---------------------------------------------------------------------------------------------------- snapshots
const byId = (figs) => new Map((figs || []).map((f) => [f.id, f.value]));
export function delta(figs, snapshot) {
  const then = byId(snapshot?.figures), out = new Map();
  for (const f of figs || []) { const a = f.value, b = then.get(f.id); out.set(f.id, a !== null && a !== undefined && b !== null && b !== undefined ? a - b : null); }
  return out;
}
export function series(snapshots, now, id) {
  const pick = (figs) => { const f = (figs || []).find((x) => x.id === id); return f && f.value !== undefined ? f.value : null; };
  return [...(snapshots || []).map((s) => pick(s.figures)), pick(now)];
}
/** Only the id and the value of each figure are kept in a snapshot (the words come from today's language). */
export function takeSnapshot(list, { at, name, figs }) {
  const snap = { at: String(at || ''), name: String(name || '').trim().slice(0, LIMITS.name) || String(at || '').slice(0, 10), figures: (figs || []).map((f) => ({ id: f.id, value: f.value })) };
  return [...(list || []), snap].slice(-LIMITS.snapshots);
}
export function cleanSnapshots(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter((s) => s && typeof s === 'object' && Array.isArray(s.figures)).map((s) => ({ at: String(s.at || ''), name: String(s.name || '').slice(0, LIMITS.name), figures: s.figures.filter((f) => f && typeof f.id === 'string').map((f) => ({ id: f.id, value: num(f.value) })) })).slice(-LIMITS.snapshots);
}

// ---------------------------------------------------------------------------------------------------- targets
export function cleanTargets(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, x] of Object.entries(raw)) {
    if (Object.keys(out).length >= LIMITS.targets) break;
    if (x && (x.op === 'max' || x.op === 'min') && typeof x.value === 'number' && Number.isFinite(x.value)) out[id] = { op: x.op, value: x.value };
  }
  return out;
}
export function judge(figs, targets) {
  const now = byId(figs), out = [];
  for (const [id, x] of Object.entries(targets || {})) {
    const v = now.has(id) ? now.get(id) : null;
    out.push({ id, op: x.op, value: x.value, now: v, met: v === null || v === undefined ? null : x.op === 'max' ? v <= x.value : v >= x.value });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------- the model keeps them
export function readStore(w) {
  const project = ids(w.api, w.mid, 'IFCPROJECT')[0];
  const ps = project && readRecordPset(w, project, STORE_PSET, 'dashboard');
  if (!ps || !ps.Record) return { snapshots: [], targets: {} };
  const doc = parseRecord(ps.Record, 'dashboard', false);
  return { snapshots: cleanSnapshots(doc.snapshots), targets: cleanTargets(doc.targets) };
}
export function writeStore(w, store) {
  const project = ids(w.api, w.mid, 'IFCPROJECT')[0];
  if (!project) throw new Error('no project');   // i18n-ignore: never shown, a model always has one
  w.upsertPset(project, STORE_PSET, [['Record', 'IFCTEXT', JSON.stringify({ version: 1, snapshots: cleanSnapshots(store.snapshots), targets: cleanTargets(store.targets) })]]);
}
/** One undo step. */
export const storeOp = (store) => op((w) => { writeStore(w, store); return { ids: [] }; });

// ---------------------------------------------------------------------------------------------------- the page and the file
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const csvCell = (s) => { const x = String(s ?? ''); const safeLead = /^[=+\-@\t\r]/.test(x) ? "'" + x : x; return /[",\r\n]/.test(safeLead) ? '"' + safeLead.replace(/"/g, '""') + '"' : safeLead; };
export const fmtValue = (v, unit, { imperial = false } = {}) => {
  if (v === null || v === undefined) return '–';
  if (unit === 'm2') return imperial ? (Math.round(v * 10.7639104 * 100) / 100) + ' ft²' : (Math.round(v * 100) / 100) + ' m²';
  if (unit === 'bytes') return v >= 1048576 ? (Math.round(v / 10485.76) / 100) + ' MB' : v >= 1024 ? (Math.round(v / 10.24) / 100) + ' KB' : v + ' B';
  return String(v);
};
export const fmtDelta = (d, unit, o) => (d === null || d === undefined ? '–' : d === 0 ? '0' : (d > 0 ? '+' : '−') + fmtValue(Math.abs(d), unit, o));

/** A trend line as SVG: the points joined, null breaks the line. */
export function trendSvg(values, { w = 120, h = 28 } = {}) {
  const pts = values.map((v, i) => ({ v, i })).filter((p) => p.v !== null && p.v !== undefined);
  if (!pts.length) return `<svg width="${w}" height="${h}" role="img" aria-hidden="true"></svg>`;
  const lo = Math.min(...pts.map((p) => p.v)), hi = Math.max(...pts.map((p) => p.v)), span = hi - lo || 1, n = Math.max(1, values.length - 1);
  const X = (i) => 3 + (values.length === 1 ? (w - 6) / 2 : (i / n) * (w - 6)), Y = (v) => (hi === lo ? h / 2 : h - 3 - ((v - lo) / span) * (h - 6));
  let d = '', pen = false;
  for (let i = 0; i < values.length; i++) { const v = values[i]; if (v === null || v === undefined) { pen = false; continue; } d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); pen = true; }
  const dots = pts.map((p) => `<circle cx="${X(p.i).toFixed(1)}" cy="${Y(p.v).toFixed(1)}" r="2.5"/>`).join('');
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-hidden="true"><path d="${d}" fill="none" stroke="#2a6fb0" stroke-width="1.5"/><g fill="#2a6fb0">${dots}</g></svg>`;
}

/** d = { name, date, figs, snapshots, targets, auditAt, imperial }; t(key, vars) → text. */
export function dashboardHtml(d, t) {
  const label = (f) => t(f.label, { ...f.vars, set: f.vars?.set ? t('audit.set.' + f.vars.set) : '', discipline: f.vars?.discipline ? t('audit.disc.' + f.vars.discipline) : '' });
  const last = d.snapshots[d.snapshots.length - 1] || null, dl = last ? delta(d.figs, last) : new Map();
  const o = { imperial: !!d.imperial }, judged = new Map(judge(d.figs, d.targets).map((j) => [j.id, j]));
  const groups = [...new Set(d.figs.map((f) => f.group))];
  const rows = (g) => d.figs.filter((f) => f.group === g).map((f) => {
    const j = judged.get(f.id);
    return `<tr><td>${esc(label(f))}</td><td class="n">${esc(fmtValue(f.value, f.unit, o))}</td><td class="n">${last ? esc(fmtDelta(dl.get(f.id), f.unit, o)) : ''}</td><td>${trendSvg(series(d.snapshots, d.figs, f.id))}</td><td>${j ? `<span class="${j.met === true ? 'ok' : j.met === false ? 'no' : ''}">${esc(t('dash.target.' + j.op, { n: fmtValue(j.value, f.unit, o) }) + ' – ' + (j.met === true ? t('dash.met') : j.met === false ? t('dash.notmet') : t('dash.unknown')))}</span>` : ''}</td></tr>`;
  }).join('');
  const css = 'body{font:14px/1.4 system-ui,sans-serif;margin:24px;color:#222}h1{font-size:22px;margin:0}h2{font-size:15px;margin:22px 0 6px}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:4px 8px;text-align:left}.n{text-align:right;font-variant-numeric:tabular-nums}.ok{color:#17803d}.no{color:#b3261e;font-weight:600}.m{color:#666}';
  const snapLine = d.snapshots.length ? t('dash.html.snaps', { n: d.snapshots.length, last: last.name }) : t('dash.html.nosnaps');
  return `<!doctype html>\n<html lang="${esc(d.lang || 'en')}"><head><meta charset="utf-8"><title>${esc(t('dash.title'))} – ${esc(d.name)}</title><style>${css}</style></head><body>` +
    `<h1>${esc(d.name)}</h1><p class="m">${esc(t('dash.html.date', { date: d.date }))}${d.auditAt ? ' · ' + esc(t('dash.audit.at', { date: d.auditAt })) : ' · ' + esc(t('dash.audit.none'))} · ${esc(snapLine)}</p>` +
    groups.map((g) => `<h2>${esc(t('dash.group.' + g))}</h2><table><thead><tr><th>${esc(t('dash.col.figure'))}</th><th class="n">${esc(t('dash.col.now'))}</th><th class="n">${esc(t('dash.col.change'))}</th><th>${esc(t('dash.col.trend'))}</th><th>${esc(t('dash.col.target'))}</th></tr></thead><tbody>${rows(g)}</tbody></table>`).join('') + '</body></html>';
}

export function dashboardCsv(d, t) {
  const label = (f) => t(f.label, { ...f.vars, set: f.vars?.set ? t('audit.set.' + f.vars.set) : '', discipline: f.vars?.discipline ? t('audit.disc.' + f.vars.discipline) : '' });
  const ids2 = [...new Set([...d.figs.map((f) => f.id), ...d.snapshots.flatMap((s) => s.figures.map((f) => f.id))])];
  const meta = new Map(d.figs.map((f) => [f.id, f]));
  const head = [t('dash.col.figure'), t('dash.col.unit'), t('dash.col.now'), ...d.snapshots.map((s) => s.name + ' (' + s.at.slice(0, 10) + ')')];
  const rows = ids2.map((id) => { const f = meta.get(id); return [f ? label(f) : id, f ? f.unit || '' : '', f ? (f.value ?? '') : '', ...d.snapshots.map((s) => { const x = s.figures.find((y) => y.id === id); return x && x.value !== null ? x.value : ''; })]; });
  return [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
