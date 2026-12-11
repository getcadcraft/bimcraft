/* SPDX-License-Identifier: Apache-2.0 */
/**
 * template-preview.js — what a template holds, read before a building is started from it (MW.303, 0.14). No DOM; unit test
 * tools/bimcraft-test/template-summary-test.mjs (node bin/test-bimcraft.mjs --tplsummary).
 *
 *   await templatePreview(bytes, { WebIFC, IfcModel }) → { ok: true, units, levels: [{ name, elevation, height }], sheets: [{ number, title, paper }],
 *       views: [{ name, kind }], types: { walls, floors, roofs, doors, windows }, addons: [{ id, name }], elements, more: { levels, sheets, views, … } }
 *     or { ok: false, error } — a file that does not read gives an error value, never a throw. The file is read in a scratch engine and
 *     closed; it never becomes the open model. Each list is capped at CAP names, `more` says how many were left out.
 *   levelDiagram(levels, { title }) → an SVG data URL: lines with the level names and heights (a template with no picture of its own)
 *   fitPicture(…) lives in template-picture.js (the browser side).
 * The older templateSummary(w) in project-template.js (counts from an open writer) is unchanged.
 */
import { IfcEditor } from './ifc-edit.js';
import { ModelWriter } from './model-write.js';
import { ids, val, lengthUnitOf } from './ifc-util.js';
import { readLevels } from './model-levels.js';
import { readSheets, readPlanViews, readTemplates, readCallouts } from './views-model.js';
import { readCopies } from './view-copies.js';
import { readAssemblies } from './wall-assemblies.js';
import { readDoc } from './addons-file.js';

export const CAP = 50;
const clean = (s, n = 80) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const UNIT_OF = [[1, 'mm'], [10, 'cm'], [1000, 'm'], [25.4, 'in'], [304.8, 'ft']];
export const unitName = (mm) => (UNIT_OF.find(([k]) => Math.abs(k - mm) < 1e-6) || [0, ''])[1];
const cap = (list, more, key) => { if (list.length > CAP) { more[key] = list.length - CAP; return list.slice(0, CAP); } return list; };
const safe = (fn, d) => { try { return fn(); } catch (e) { return d; } };

export function previewOf(w) {
  const more = {};
  const lv = safe(() => readLevels(w), []);
  const levels = cap(lv.map((l) => ({ name: clean(l.name), elevation: Math.round(l.elevation), height: Math.round(l.height) })), more, 'levels');
  const sh = safe(() => readSheets(w), []);
  const sheets = cap(sh.map((s) => ({ number: clean(s.number, 20), title: clean(s.title, 120), paper: clean(s.paper, 20) })), more, 'sheets');
  const names = new Map(lv.map((l) => [l.guid, clean(l.name)]));
  const vs = [];
  for (const l of lv) vs.push({ name: clean(l.name), kind: 'plan' });   // every level has its floor plan, with or without settings of its own
  for (const [, v] of safe(() => readPlanViews(w, 'rcp'), new Map())) vs.push({ name: names.get(v.level) || '', kind: 'rcp' });
  for (const c of safe(() => readCallouts(w), [])) vs.push({ name: clean(c.name), kind: 'callout' });
  for (const c of safe(() => readCopies(w), [])) vs.push({ name: clean(c.name), kind: 'copy' });
  for (const x of safe(() => readTemplates(w), [])) vs.push({ name: clean(x.name), kind: 'template' });
  const views = cap(vs, more, 'views');
  const typeNames = (cls) => safe(() => ids(w.api, w.mid, cls).map((id) => clean(val(w.api.GetLine(w.mid, id, false)?.Name))).filter(Boolean), []);
  const asm = (k) => safe(() => readAssemblies(w, k).map((x) => clean(x.name)).filter(Boolean), []);
  const types = {};
  for (const [k, list] of [['walls', asm('wall')], ['floors', asm('floor')], ['roofs', asm('roof')], ['doors', typeNames('IFCDOORTYPE')], ['windows', typeNames('IFCWINDOWTYPE')]]) types[k] = cap([...new Set(list)], more, 'types.' + k);
  const doc = safe(() => readDoc(w.api, w.mid).addons, {});
  const addons = Object.keys(doc).slice(0, CAP).map((id) => ({ id, name: id }));
  const elements = safe(() => ids(w.api, w.mid, 'IFCELEMENT', true).length, 0);
  return { ok: true, units: unitName(safe(() => lengthUnitOf(w.api, w.mid).mm, 1000)), levels, sheets, views, types, addons, elements, more };
}

export async function templatePreview(bytes, { WebIFC, IfcModel }) {
  let eng = null;
  try {
    if (!bytes || !bytes.byteLength) return { ok: false, error: 'new.pv.err.empty' };
    eng = await IfcModel.create(WebIFC, null);
    await eng.load(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
    const ed = new IfcEditor(WebIFC, eng);
    if (!ids(ed.api, ed.mid, 'IFCPROJECT').length) return { ok: false, error: 'new.pv.err.noproject' };
    return previewOf(new ModelWriter(WebIFC, ed.api, ed.mid));
  } catch (e) {
    return { ok: false, error: e?.key || 'new.pv.err.read', why: clean(e?.message || e, 200) };
  } finally { try { eng?.close?.(); } catch (e) { /* scratch engine */ } }
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** A drawn diagram of the levels: a line at each elevation with its name and height, tallest at the top. */
export function levelDiagram(levels, { w = 480, h = 200 } = {}) {
  const L = (levels || []).slice(0, 12);
  const lo = L.length ? Math.min(...L.map((l) => l.elevation)) : 0, hi = L.length ? Math.max(...L.map((l) => l.elevation + l.height)) : 1;
  const span = Math.max(1, hi - lo), y = (e) => Math.round(h - 14 - ((e - lo) / span) * (h - 28));
  const rows = L.map((l) => `<line x1="20" x2="${w - 20}" y1="${y(l.elevation)}" y2="${y(l.elevation)}" stroke="#555" stroke-width="1.5"/><text x="26" y="${y(l.elevation) - 4}" font-size="11" font-family="sans-serif" fill="#222">${esc(clean(l.name, 30))} · ${Math.round(l.height)}</text>`);
  if (L.length) rows.push(`<line x1="20" x2="${w - 20}" y1="${y(hi)}" y2="${y(hi)}" stroke="#aaa" stroke-dasharray="4 3"/>`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#f6f6f4"/>${rows.join('')}</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
