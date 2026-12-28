/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ifc-save-left-out.js: what Save as IFC does not put in the file, and what it puts there as CadCraft data only BimCraft reads back.
 * DOM-free; it only reads (the bytes saved afterwards are the same).
 *
 *   notCarried(api, mid, W, ctx) → [{ id, group: 'absent' | 'own', count, failed? }]   lines with a count of 0 are left out
 *     .capped   only the first MAX_RELS property links were looked at
 *   ctx: what the file cannot know, each a function returning a count (all optional):
 *     mapLayers()  map layers kept in this browser     clouds()  point clouds open       issues()  BCF issues in the list
 *     siteRoads()  site streets shown from this browser's record
 *   A reader that fails leaves a line { id, group, count: 0, failed: true } and the others still run.
 *   textOf(rows, say, extra) → the list as plain text (Copy, Save the list). say(row) → a line; extra: { headings, notes }
 */
import { ids, val } from './ifc-util.js';
import { ModelWriter } from './model-write.js';
import { readLinks } from './model-links.js';
import { readSheets, readTemplates, readPlanViews, readCallouts } from './views-model.js';
import { readViews } from './views-bim.js';
import { readSchemes, readyMade } from './view-schemes.js';
import { readSetups } from './schedule-layouts.js';
import { readUnderlays } from './model-trace.js';
import { readPictures, outside } from './model-picture.js';
import { LIMITS } from './picture.js';
import { readIssuesText } from './issue-markups.js';   // MW.1659

export const MAX_RELS = 200000;
/** Sets on the project that are counted by their own line, or that every new building carries. */
const COUNTED = new Set(['CadCraft_Sheets', 'CadCraft_Schedules', 'CadCraft_Links', 'CadCraft_Views', 'CadCraft_ViewTemplates', 'CadCraft_CalloutViews', 'CadCraft_BeamCuts', 'CadCraft_ElementNumbers', 'CadCraft_Issues']);
const NOT_ELEMENTS = /^IFC(PROJECT|SITE|BUILDING|BUILDINGSTOREY|ANNOTATION)$/;

/** The CadCraft_ property sets: which objects carry one, and which sets the project has. */
function cadcraftSets(w) {
  const project = ids(w.api, w.mid, 'IFCPROJECT')[0];
  const objects = new Set(), projectSets = new Set(), names = new Map();
  let rels = ids(w.api, w.mid, 'IFCRELDEFINESBYPROPERTIES');
  const capped = rels.length > MAX_RELS;
  if (capped) rels = rels.slice(0, MAX_RELS);
  for (const rid of rels) {
    const r = w.api.GetLine(w.mid, rid, false), d = r?.RelatingPropertyDefinition?.value;
    if (!d) continue;
    if (!names.has(d)) names.set(d, String(val(w.api.GetLine(w.mid, d, false)?.Name) || ''));
    const name = names.get(d);
    if (!name.startsWith('CadCraft_')) continue;
    for (const h of r.RelatedObjects || []) { if (h.value === project) projectSets.add(name); else objects.add(h.value); }
  }
  return { objects, projectSets, capped };
}
const isElement = (w, id) => {
  const name = w.api.GetNameFromTypeCode(w.api.GetLineType(w.mid, id));
  return !NOT_ELEMENTS.test(String(name).toUpperCase());
};

/** The browser schemes a new project is given by itself, untouched: not something the person made. */
function starterSchemes(w) {
  const { schemes, props } = readSchemes(w);
  const key = (x) => x.name + '|' + x.groupBy.join();
  const own = new Set(readyMade().map(key));
  return !Object.keys(props || {}).length && schemes.every((x) => own.has(key(x)));
}

/** Drawing details a new building starts by itself, with nothing else kept beside them (shell-mount.js CadCraft_Shell). */
const startedDetails = (w) => Object.keys(w.readPset(ids(w.api, w.mid, 'IFCPROJECT')[0], 'CadCraft_Shell') || {}).join() === 'DocInfo';

export function notCarried(api, mid, W, ctx = {}) {
  const w = new ModelWriter(W, api, mid);
  const out = [];
  out.capped = false;
  const add = (id, group, read) => {
    try { const count = Number(read()) || 0; if (count > 0) out.push({ id, group, count }); }
    catch (e) { console.error(e); out.push({ id, group, count: 0, failed: true }); }
  };
  let sets = null;
  const data = () => (sets ||= cadcraftSets(w));
  const elements = () => [...data().objects].filter((id) => isElement(w, id)).length;

  add('links', 'absent', () => readLinks(w).length);
  add('maps', 'absent', () => ctx.mapLayers?.());
  add('roads', 'absent', () => ctx.siteRoads?.());
  add('clouds', 'absent', () => ctx.clouds?.());
  add('issues', 'absent', () => ctx.issues?.());
  add('pictures.outside', 'absent', () => { const o = outside(w); return o.n - o.small + o.lost; });

  let sheets = null;
  const readAllSheets = () => (sheets ||= readSheets(w));
  add('sheets', 'own', () => {
    const list = readAllSheets();
    // the sheet every new, empty building starts with is not listed: one sheet holding only a plan, and nothing built
    if (list.length === 1 && list[0].views.every((v) => v.kind === 'plan') && !list[0].notes && !list[0].legend.length && !elements()) return 0;
    return list.length;
  });
  add('schedules', 'own', () => {
    const setups = readSetups(w);
    const known = new Set(setups.flatMap((s) => [s.id, s.source]));
    const placed = new Set(readAllSheets().flatMap((s) => s.views).filter((v) => v.kind === 'schedule' && !known.has(v.ref)).map((v) => v.ref));
    return setups.length + placed.size;
  });
  add('views.saved', 'own', () => { const v = readViews(api, mid); return v.views.length + v.walks.length; });
  add('views.settings', 'own', () => readPlanViews(w).size + readPlanViews(w, 'rcp').size + readTemplates(w).length + readCallouts(w).length
    + [...data().projectSets].filter((n) => /^CadCraft_(View|ProjectedViews|UnrolledViews|DraftingViews)/.test(n) && !COUNTED.has(n) && !(n === 'CadCraft_ViewSchemes' && starterSchemes(w))).length);
  add('issues.kept', 'own', () => readIssuesText(String(w.readPset(ids(w.api, w.mid, 'IFCPROJECT')[0], 'CadCraft_Issues')?.issues || '')).length);   // MW.1659
  add('underlays', 'own', () => readUnderlays(w).length);
  add('pictures.inside', 'own', () => readPictures(w).filter((p) => p.embedded).length);
  add('elements', 'own', elements);
  add('settings', 'own', () => [...data().projectSets].filter((n) => !COUNTED.has(n) && !/^CadCraft_(View|ProjectedViews|UnrolledViews|DraftingViews)/.test(n)
    && !(n === 'CadCraft_Shell' && !elements() && startedDetails(w))).length);
  out.capped = !!sets?.capped;
  return out;
}

/** The plain-text list: the headings and lines shown in the dialog. `heads`: { absent, own, notes, none }. */
export function textOf(rows, say, heads, notes = []) {
  const part = (group) => rows.filter((r) => r.group === group).map((r) => '- ' + say(r));
  const absent = part('absent'), own = part('own'), lines = [];
  if (absent.length) lines.push(heads.absent, ...absent);
  else lines.push(heads.none);
  if (own.length) lines.push('', heads.own, ...own);
  if (notes.length) lines.push('', heads.notes, ...notes.map((n) => '- ' + n));
  return lines.join('\n') + '\n';
}
