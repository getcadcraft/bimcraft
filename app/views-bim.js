/* SPDX-License-Identifier: Apache-2.0 */
/**
 * views-bim.js — saved camera views and walkthroughs kept in the IFC (0.5 RC.7, session `render`). DOM-free: the Node test
 * runs it on cc-ifc. Stored as the property set `CadCraft_Views` on the IfcProject (plain IFC, ignored by other programs):
 *   'View: <name>'  IfcText "x y z dx dy dz fov"                 the eye and the looking direction, IFC axes (Z up), metres
 *   'Narr: <name>'  IfcText  0.8 EG.50: the walk's narration, JSON {lang, cues: [[seconds, text]]} (narration.js)
 *   'Crop: <name>'  IfcText  0.14: the view's point cloud crop box "cx cy cz sx sy sz angle on hide" (cloud-crop.js; IFC axes, metres). A view with no such row leaves the box as it is
 *   'Phase: <name>' IfcText  0.14 MW.548: the view's phase view, one of PHASE_MODES (result, demo, existing; no row = Everything). An older reader ignores the row
 *   'Pale: <name>'  IfcText  0.14 MW.548: "pale" = the other phases of that Phase: row are drawn pale; no row or anything else = hidden
 *   'Explode: <name>' IfcText 0.14 MW.346: the view's exploded view "percent gap walls services wallOut" (explode.js; metres; no row = in place). An older reader ignores the row
 *   'Look: <name>' IfcText  0.14 MW.353: the view's look and time of day "hidden 17.5" (looks3d.js; no row = Shaded at noon, as before). An older reader ignores the row
 *   'Soft shading: <name>' IfcText MW.1805: "on" = the view shows Soft shading (no row = off). Its own row: the Look row takes exactly two words. An older reader ignores the row
 *   'Section: <name>' IfcText MW.911: the view's section cut, JSON {axis, offset, flip, turn, cells, cell} (no row = no cut). An older reader ignores the row
 *   'Services: <name>' IfcText MW.1704: the view shows the Services view, "<storey GlobalId or all>|<hidden system names>" (services-row.js; no row = a plain view). An older build drops the row when it rewrites the set
 *   'Render: <name>' IfcText MW.1621: the view's render settings, JSON (view-render.js; no row = none kept). An older build drops the row when it rewrites the set
 *   'WalkView: <walk name>' IfcText  MW.1789: the saved view whose render settings this walkthrough's video uses
 *   'Walk: <name>'  IfcText "t x y z dx dy dz; t x y z dx dy dz; …"  a walkthrough: seconds from its start, eye, direction
 *   'Presentation'  IfcText  MW.1333: the presentation video's shot list, JSON (presentation.js). An older reader ignores the row
 * Order in the set = the order the views play in. Coordinates are the first model's (bcf.js toIfcPoint / fromIfcPoint).
 *
 *   PSET, MAX_VIEWS 200, MAX_WALK 4800 samples (20 minutes at 4 a second)
 *   readViews(api, mid) → {views: [{name, pos, dir, fov}], walks: [{name, pts: [{t, pos, dir}]}]}   (untrusted: checked)
 *   writeViewsOp({views, walks, presentation?}) → op for IfcEditor.modelChange: the set replaced by this list (one undo step);
 *     without `presentation` the one in the file is kept, `null` removes it. readViews gives `presentation` only when there is one
 *   encodeView(v) / decodeView(s) · encodeWalk(pts) / decodeWalk(s) · cleanName(s)
 *   viewAt(walk, t) → {pos, dir}   a walkthrough's camera at time t (linear between samples; direction normalised)
 *   ease(f)                        the transition curve between two views
 */
import { ModelWriter } from './model-write.js';
import { ids, val, deleteLine } from './ifc-util.js';
import { encode as encodeNarr, decode as decodeNarr } from './narration.js';   // 0.8 EG.50
import { cleanChoice } from './design-options.js';   // 0.14 MW.286: the design options a view shows
import { encodeSpec, decodeSpec, encodeBy, decodeBy } from './explode.js';   // 0.14 MW.346: the exploded view kept with a view
import { encodeServices, decodeServices } from './services-row.js';   // MW.1704: the Services view kept with a view
import { encodeLook, decodeLook } from './looks3d.js';   // 0.14 MW.353: the look and time of day kept with a view
import { encodeCrop, decodeCrop } from './cloud-crop.js';   // 0.14: a point cloud's crop box kept with a view
import { cleanVolume, MAX_CELLS } from './section-volume.js';   // MW.911: the section cut kept with a view
import { encodeViewRender, decodeViewRender } from './view-render.js';   // MW.1621: render settings kept with a view
import { encodePresentation, decodePresentation } from './presentation.js';   // MW.1333: the presentation video's shot list

export const PSET = 'CadCraft_Views';
export const MAX_VIEWS = 200;
export const MAX_WALK = 4800;
export const PHASE_MODES = ['all', 'result', 'demo', 'existing'];   // 0.14 MW.548: the phase views of phases-ui.js
export const cleanPhase = (m) => (PHASE_MODES.includes(m) ? m : 'all');   // untrusted: an unknown mode is Everything, never an error
const LIMIT = 1e7;   // metres: anything further is not a camera in a building

const fin = (x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) < LIMIT;
const r4 = (x) => Math.round(x * 1e4) / 1e4;
const unit = (d) => { const l = Math.hypot(d[0], d[1], d[2]); return l > 1e-9 ? [d[0] / l, d[1] / l, d[2] / l] : null; };

export function cleanName(s) {
  return String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
}
export function encodeView(v) { return [...v.pos, ...v.dir].map(r4).join(' ') + ' ' + Math.round(v.fov * 100) / 100; }
export function decodeView(s) {
  const a = String(s ?? '').trim().split(/\s+/).map(Number);
  if (a.length !== 7 || !a.every(fin)) return null;
  const dir = unit(a.slice(3, 6));
  if (!dir) return null;
  return { pos: a.slice(0, 3), dir, fov: Math.max(10, Math.min(120, a[6])) };
}
export function encodeWalk(pts) { return pts.slice(0, MAX_WALK).map((p) => [Math.round(p.t * 100) / 100, ...p.pos.map(r4), ...p.dir.map(r4)].join(' ')).join('; '); }
export function decodeWalk(s) {
  const out = [];
  let last = -Infinity;
  for (const part of String(s ?? '').split(';')) {
    if (out.length >= MAX_WALK) break;
    const a = part.trim().split(/\s+/).map(Number);
    if (a.length !== 7 || !a.every(fin) || a[0] < last || a[0] > 86400) continue;
    const dir = unit(a.slice(4, 7));
    if (!dir) continue;
    out.push({ t: a[0], pos: a.slice(1, 4), dir });
    last = a[0];
  }
  return out.length >= 2 ? out : null;
}

/**
 * MW.911: a section cut as a saved view keeps it, from untrusted input (the file) or the page: a plane {axis: top|front|side,
 * offset (m, null = the middle), flip} or a box / volume {axis: 'box', cells, cell}; `turn` (radians) = the cut runs square to
 * a turned building. `size` = the open model's size along IFC X, Y, Z: numbers are kept inside it (a view saved before the
 * model changed still applies). Not a cut → null.
 */
export function cleanSection(raw, size) {
  if (!raw || typeof raw !== 'object' || !['top', 'front', 'side', 'box'].includes(raw.axis)) return null;
  const r6 = (x) => Math.round(x * 1e6) / 1e6;
  const out = { axis: raw.axis, offset: null, flip: raw.flip === true };
  if (fin(raw.turn) && raw.turn !== 0 && Math.abs(raw.turn) <= 2 * Math.PI) out.turn = raw.turn;
  if (raw.axis !== 'box') {
    if (raw.offset !== null && raw.offset !== undefined) {
      if (!fin(raw.offset)) return null;
      const span = size?.[{ top: 2, front: 1, side: 0 }[raw.axis]];
      out.offset = r6(Math.max(0, Number.isFinite(span) ? Math.min(span, raw.offset) : raw.offset));
    }
    return out;
  }
  const list = Array.isArray(raw.cells) && raw.cells.length ? raw.cells.slice(0, MAX_CELLS) : raw.box ? [{ box: raw.box }] : [];
  const ok = (c) => c && typeof c === 'object' && ['min', 'max'].every((k) => Array.isArray(c.box?.[k]) && c.box[k].length === 3 && c.box[k].every(fin));
  const cells = cleanVolume(list.filter(ok), size);
  if (!cells.length) return null;
  out.cells = cells;
  out.cell = Number.isInteger(raw.cell) ? Math.max(0, Math.min(cells.length - 1, raw.cell)) : 0;
  out.box = cells[out.cell].box;
  return out;
}
export function encodeSection(s) {
  const c = cleanSection(s);
  if (!c) return null;
  const { box, ...kept } = c;   // the box in use is cells[cell].box
  return JSON.stringify(kept);
}
export function decodeSection(s) {
  if (typeof s !== 'string' || s.length > 20000) return null;
  try { return cleanSection(JSON.parse(s)); } catch (e) { return null; }
}

function projectId(api, mid) { return ids(api, mid, 'IFCPROJECT')[0] ?? null; }

export function readViews(api, mid) {
  const views = [], walks = [], narr = new Map(), crops = new Map(), phases = new Map(), explodes = new Map(), exBy = new Map(), looks = new Map(), pales = new Set(), designs = new Map(), tpls = new Map(), sections = new Map(), renders = new Map(), services = new Map(), walkViews = new Map(), softs = new Set();
  let presentation = null;
  const pid = projectId(api, mid);
  if (pid === null) return { views, walks };
  for (const rid of ids(api, mid, 'IFCRELDEFINESBYPROPERTIES')) {
    const r = api.GetLine(mid, rid, false);
    if (!(r?.RelatedObjects || []).some((h) => h.value === pid)) continue;
    const d = r.RelatingPropertyDefinition?.value ? api.GetLine(mid, r.RelatingPropertyDefinition.value, false) : null;
    if (!d || val(d.Name) !== PSET) continue;
    for (const h of d.HasProperties || []) {
      const p = api.GetLine(mid, h.value, false), n = String(val(p?.Name) || ''), v = val(p?.NominalValue);
      if (n === 'Presentation') presentation = decodePresentation(v);   // MW.1333
      else if (n.startsWith('View: ') && views.length < MAX_VIEWS) { const c = decodeView(v), name = cleanName(n.slice(6)); if (c && name) views.push({ name, ...c }); }
      else if (n.startsWith('Crop: ')) { const cc = decodeCrop(v), name = cleanName(n.slice(6)); if (cc && name) crops.set(name, cc); }   // 0.14
      else if (n.startsWith('Phase: ')) { const name = cleanName(n.slice(7)), m = cleanPhase(String(v ?? '').trim()); if (name && m !== 'all') phases.set(name, m); }   // 0.14 MW.548
      else if (n.startsWith('Pale: ')) { const name = cleanName(n.slice(6)); if (name && String(v ?? '').trim() === 'pale') pales.add(name); }   // 0.14 MW.548
      else if (n.startsWith('Explode: ')) { const ex = decodeSpec(v), name = cleanName(n.slice(9)); if (ex && name) explodes.set(name, ex); }   // 0.14 MW.346
      else if (n.startsWith('ExplodeBy: ')) { const by = decodeBy(v), name = cleanName(n.slice(11)); if (by && name) exBy.set(name, by); }   // 0.16 MW.1563
      else if (n.startsWith('Options: ')) { let j = null; try { j = JSON.parse(String(v)); } catch (e) { /* no choice */ } const dc = cleanChoice(j), name = cleanName(n.slice(9)); if (dc && name) designs.set(name, dc); }   // 0.14 MW.286
      else if (n.startsWith('Tpl: ')) { const name = cleanName(n.slice(5)), tp = cleanName(v); if (name && tp) tpls.set(name, tp); }   // MW.289: the view template it follows
      else if (n.startsWith('Section: ')) { const sc = decodeSection(v), name = cleanName(n.slice(9)); if (sc && name) sections.set(name, sc); }   // MW.911
      else if (n.startsWith('Services: ')) { const sv = decodeServices(v), name = cleanName(n.slice(10)); if (sv && name) services.set(name, sv); }   // MW.1704
      else if (n.startsWith('Render: ')) { const rs = decodeViewRender(v), name = cleanName(n.slice(8)); if (rs && name) renders.set(name, rs); }   // MW.1621
      else if (n.startsWith('Look: ')) { const lk = decodeLook(v), name = cleanName(n.slice(6)); if (lk && name) looks.set(name, lk); }   // 0.14 MW.353
      else if (n.startsWith('Soft shading: ')) { const name = cleanName(n.slice(14)); if (name && String(v ?? '').trim() === 'on') softs.add(name); }   // MW.1805
      else if (n.startsWith('WalkView: ')) { const vn = cleanName(v), name = cleanName(n.slice(10)); if (vn && name) walkViews.set(name, vn); }   // MW.1789
      else if (n.startsWith('Narr: ')) { const nn = decodeNarr(v), name = cleanName(n.slice(6)); if (nn && name) narr.set(name, nn); }   // 0.8 EG.50: a walk's narration
      else if (n.startsWith('Walk: ') && walks.length < MAX_VIEWS) { const pts = decodeWalk(v), name = cleanName(n.slice(6)); if (pts && name) walks.push({ name, pts }); }
    }
    break;
  }
  for (const w of walks) if (narr.has(w.name)) w.narration = narr.get(w.name);
  for (const w of walks) if (walkViews.has(w.name)) w.view = walkViews.get(w.name);   // MW.1789: the saved view whose render settings its video uses
  for (const v of views) if (crops.has(v.name)) v.crop = crops.get(v.name);
  for (const v of views) if (phases.has(v.name)) { v.phase = phases.get(v.name); if (pales.has(v.name)) v.pale = true; }
  for (const v of views) {   // a view by trade may sit at 0 % with a trade switched off (MW.1563)
    const ex = explodes.get(v.name), by = exBy.get(v.name);
    if (ex && (ex.pct > 0 || by?.off.length)) v.explode = by ? { ...ex, ...by } : ex;
  }
  for (const v of views) if (designs.has(v.name)) v.designChoice = designs.get(v.name);
  for (const v of views) if (looks.has(v.name)) { v.look = looks.get(v.name).look; v.time = looks.get(v.name).time; }
  for (const v of views) if (softs.has(v.name)) v.soft = true;
  for (const v of views) if (tpls.has(v.name)) v.template = tpls.get(v.name);
  for (const v of views) if (sections.has(v.name)) v.section = sections.get(v.name);
  for (const v of views) if (renders.has(v.name)) v.render = renders.get(v.name);
  for (const v of views) if (services.has(v.name)) v.services = services.get(v.name);
  return presentation ? { views, walks, presentation } : { views, walks };
}

/** MW.289: saving a following view again moves its camera; what the template sets stays as the view had it. */
export function keepTied(old, cam) {
  if (!old?.template) return cam;
  const { pos, dir, fov } = cam, out = { ...old, name: cam.name, pos, dir, fov };
  delete out.section;   // MW.911: a template sets no cut, so the view keeps the one on screen (or none)
  if (cam.section) out.section = cam.section;
  if (cam.render) out.render = cam.render;   // MW.1621: a template sets no render settings: the ones being saved, else the view's own
  return out;
}
export function writeViewsOp(list) {
  return (ed) => { const w = new ModelWriter(ed.W, ed.api, ed.mid); return w.run(() => writeViewsIn(w, list)); };
}
/** MW.289: the same inside another op. */
export function writeViewsIn(w, { views = [], walks = [], presentation }) {
  const rows = [
    ...views.slice(0, MAX_VIEWS).map((v) => ['View: ' + cleanName(v.name), 'IFCTEXT', encodeView(v)]),
    ...views.slice(0, MAX_VIEWS).filter((v) => v.crop && decodeCrop(encodeCrop(v.crop))).map((v) => ['Crop: ' + cleanName(v.name), 'IFCTEXT', encodeCrop(v.crop)]),   // 0.14
    ...views.slice(0, MAX_VIEWS).filter((v) => cleanPhase(v.phase) !== 'all').map((v) => ['Phase: ' + cleanName(v.name), 'IFCTEXT', cleanPhase(v.phase)]),   // 0.14 MW.548
    ...views.slice(0, MAX_VIEWS).filter((v) => v.pale === true && cleanPhase(v.phase) !== 'all').map((v) => ['Pale: ' + cleanName(v.name), 'IFCTEXT', 'pale']),   // 0.14 MW.548
    ...views.slice(0, MAX_VIEWS).filter((v) => v.explode && (decodeSpec(encodeSpec(v.explode))?.pct > 0 || decodeBy(encodeBy(v.explode))?.off.length)).map((v) => ['Explode: ' + cleanName(v.name), 'IFCTEXT', encodeSpec(v.explode)]),   // 0.14 MW.346
    ...views.slice(0, MAX_VIEWS).filter((v) => v.explode && encodeBy(v.explode)).map((v) => ['ExplodeBy: ' + cleanName(v.name), 'IFCTEXT', encodeBy(v.explode)]),   // 0.16 MW.1563
    ...views.slice(0, MAX_VIEWS).filter((v) => cleanChoice(v.designChoice)).map((v) => ['Options: ' + cleanName(v.name), 'IFCTEXT', JSON.stringify(cleanChoice(v.designChoice))]),   // 0.14 MW.286
    ...views.slice(0, MAX_VIEWS).filter((v) => v.look && encodeLook(v)).map((v) => ['Look: ' + cleanName(v.name), 'IFCTEXT', encodeLook(v)]),   // 0.14 MW.353
    ...views.slice(0, MAX_VIEWS).filter((v) => v.soft === true).map((v) => ['Soft shading: ' + cleanName(v.name), 'IFCTEXT', 'on']),   // MW.1805
    ...views.slice(0, MAX_VIEWS).filter((v) => cleanName(v.template)).map((v) => ['Tpl: ' + cleanName(v.name), 'IFCTEXT', cleanName(v.template)]),   // MW.289
    ...views.slice(0, MAX_VIEWS).filter((v) => v.section && encodeSection(v.section)).map((v) => ['Section: ' + cleanName(v.name), 'IFCTEXT', encodeSection(v.section)]),   // MW.911
    ...views.slice(0, MAX_VIEWS).filter((v) => v.render && encodeViewRender(v.render)).map((v) => ['Render: ' + cleanName(v.name), 'IFCTEXT', encodeViewRender(v.render)]),   // MW.1621
    ...views.slice(0, MAX_VIEWS).filter((v) => v.services && encodeServices(v.services)).map((v) => ['Services: ' + cleanName(v.name), 'IFCTEXT', encodeServices(v.services)]),   // MW.1704
    ...walks.slice(0, MAX_VIEWS).map((x) => ['Walk: ' + cleanName(x.name), 'IFCTEXT', encodeWalk(x.pts)]),
    ...walks.slice(0, MAX_VIEWS).filter((x) => cleanName(x.view)).map((x) => ['WalkView: ' + cleanName(x.name), 'IFCTEXT', cleanName(x.view)]),   // MW.1789
    ...walks.slice(0, MAX_VIEWS).filter((x) => x.narration && encodeNarr(x.narration)).map((x) => ['Narr: ' + cleanName(x.name), 'IFCTEXT', encodeNarr(x.narration)]),   // 0.8 EG.50
  ];
  const pid = projectId(w.api, w.mid);
  if (pid === null) throw new Error('no IfcProject');   // i18n-ignore: a file with no project cannot be opened here
  const d = w.defNamed(pid, PSET);
  // MW.1333: a caller that does not speak of the presentation keeps the one in the file
  let pres = presentation === undefined ? '' : encodePresentation(presentation);
  if (presentation === undefined && d) {
    for (const h of w.api.GetLine(w.mid, d.def, false)?.HasProperties || []) { const p = w.api.GetLine(w.mid, h.value, false); if (val(p?.Name) === 'Presentation') pres = String(val(p.NominalValue) ?? ''); }
  }
  if (pres) rows.push(['Presentation', 'IFCTEXT', pres]);
  if (!d) { if (rows.length) w.relateDef(pid, w.pset(PSET, rows)); return { id: pid }; }
  const ps = w.touch(d.def);
  for (const h of ps.HasProperties || []) { if (w.api.GetLine(w.mid, h.value, false)) { w.touch(h.value); deleteLine(w.api, w.mid, h.value); } }
  ps.HasProperties = w.propLines(rows);   // an empty set is valid IFC; it stays for the next view
  w.write(ps);
  return { id: pid };
}

export function viewAt(walk, t) {
  const p = walk.pts;
  if (t <= p[0].t) return { pos: p[0].pos.slice(), dir: p[0].dir.slice() };
  const last = p[p.length - 1];
  if (t >= last.t) return { pos: last.pos.slice(), dir: last.dir.slice() };
  let i = 1;
  while (p[i].t < t) i++;
  const a = p[i - 1], b = p[i], f = (t - a.t) / Math.max(1e-6, b.t - a.t);
  const pos = a.pos.map((x, k) => x + (b.pos[k] - x) * f);
  const dir = unit(a.dir.map((x, k) => x + (b.dir[k] - x) * f)) || b.dir.slice();
  return { pos, dir };
}

export const ease = (f) => (f < 0.5 ? 4 * f * f * f : 1 - Math.pow(-2 * f + 2, 3) / 2);
