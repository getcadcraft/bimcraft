/* SPDX-License-Identifier: Apache-2.0 */
/**
 * kind-template-store.js (MW.289): view templates for ceiling plans, elevations, sections and 3D views: the record, what each
 * kind carries, and how a followed template is laid over a view when it is read. No DOM; no ops (those are kind-templates.js).
 * Floor plan templates are elsewhere and unchanged (views-model.js, CadCraft_ViewTemplates).
 *   on the project CadCraft_KindTemplates      one IfcText per template, named by it: JSON { kind, settings }. A record without
 *                                              a kind is read as a floor plan's and left alone here.
 *   on the project CadCraft_ViewTemplateRefs   one IfcText per following view ('rcp:<level>' | 'section:<line>' | 'elevation:<side>'):
 *                                              the template's name. A saved 3D view keeps its name itself (views-bim.js, 'Tpl:' row).
 * An older build reads neither set and shows each view with its own settings.
 * A follower's own settings stay stored and are not used for the keys its template sets. "Copy once" writes the values into the
 * view and keeps no tie. A crop, line style or look the template does not have (null) leaves each view its own.
 */
import { ids } from './ifc-util.js';
import { PLAN_DETAILS } from './wall-plan-graphics.js';
import { cleanTurn } from './plan-turn.js';
import { cleanCue } from './depth-cue.js';
import { cleanDisplay, templateDisplay } from './view-display.js';
import { cleanChoice } from './design-options.js';
import { cleanPhaseView } from './phase-scene.js';
import { normHand } from './hand-lines.js';
import { cleanSpec } from './view-looks.js';
import { cleanLook, cleanTime } from './looks3d.js';
import { normSpec } from './explode.js';
import { encodeServices, decodeServices } from './services-row.js';   // MW.1704
import { encodeCrop, decodeCrop } from './cloud-crop.js';

export const KIND_PSET = 'CadCraft_KindTemplates', REFS_PSET = 'CadCraft_ViewTemplateRefs';
export const KINDS = ['rcp', 'elevation', 'section', '3d'];
/** The view settings a template of each kind carries. Read and written through this table. */
export const TEMPLATE_KEYS = Object.freeze({
  plan: Object.freeze(['cut', 'top', 'bottom', 'depth', 'hidden', 'scale', 'detail', 'stairs', 'display', 'turn', 'phase', 'hand']),   // views-model.js keeps these itself
  rcp: Object.freeze(['cut', 'top', 'scale', 'detail', 'hidden', 'display', 'underlay', 'turn', 'hand', 'look']),
  elevation: Object.freeze(['detail', 'scale', 'crop', 'depthCue', 'display', 'designChoice', 'phase', 'hand', 'look', 'noSheetRef']),
  section: Object.freeze(['detail', 'scale', 'crop', 'cutPriority', 'depthCue', 'display', 'designChoice', 'phase', 'hand', 'look', 'noSheetRef']),
  '3d': Object.freeze(['look', 'phase', 'explode', 'designChoice', 'crop']),
});
const fin = (x, d) => (Number.isFinite(Number(x)) ? Number(x) : d);
const scaleOf = (x) => Math.max(0, Math.min(10000, fin(x, 0)));
const box = (c) => (Array.isArray(c) && c.length === 4 && c.every((v) => Number.isFinite(Number(v))) && Number(c[2]) > Number(c[0]) && Number(c[3]) > Number(c[1]) ? c.map(Number) : null);
const cloudBox = (c) => { try { return c ? decodeCrop(encodeCrop(c)) : null; } catch (e) { return null; } };

/** One setting of a template, checked. The values come from the file: anything unusable becomes the start value. */
function cleanKey(kind, key, s) {
  switch (key) {
    case 'cut': return fin(s.cut, 2300);
    case 'top': return Math.max(0, fin(s.top, 0));
    case 'scale': return scaleOf(s.scale);
    case 'detail': return PLAN_DETAILS.includes(s.detail) ? s.detail : 'coarse';
    case 'hidden': return Array.isArray(s.hidden) ? [...new Set(s.hidden.filter((c) => /^Ifc\w+$/.test(c)))] : [];
    case 'display': return templateDisplay(cleanDisplay(s.display));
    case 'underlay': return String(s.underlay || '').slice(0, 64);
    case 'turn': return cleanTurn(s.turn);
    case 'crop': return kind === '3d' ? cloudBox(s.crop) : box(s.crop);
    case 'cutPriority': return s.cutPriority !== false;
    case 'noSheetRef': return s.noSheetRef === true;   // MW.1486: callout tags of this view do not name the sheet
    case 'depthCue': return cleanCue(s.depthCue);
    case 'designChoice': return cleanChoice(s.designChoice) || {};
    case 'phase': return { view: cleanPhaseView(s.phase?.view), pale: s.phase?.pale === true && cleanPhaseView(s.phase?.view) !== 'all' };
    case 'hand': return normHand(s.hand) || null;
    case 'look':
      if (kind === '3d') return { look: cleanLook(s.look?.look), time: cleanTime(s.look?.time ?? 12), ...(s.look?.soft === true ? { soft: true } : {}) };   // MW.1805: Soft shading (only when on)
      return cleanSpec(s.look);
    case 'explode': return s.explode && normSpec(s.explode).pct > 0 ? normSpec(s.explode) : null;
    default: return undefined;
  }
}
export function cleanSettings(kind, s) {
  const out = {}, src = s && typeof s === 'object' ? s : {};
  if (!KINDS.includes(kind)) return out;
  for (const key of TEMPLATE_KEYS[kind]) out[key] = cleanKey(kind, key, src);
  // MW.1704: a 3D template made while the Services view was on carries it (only then: older templates read as before)
  const sv = kind === '3d' && src.services ? decodeServices(encodeServices(src.services)) : null;
  if (sv) out.services = sv;
  return out;
}
/** Does the template set this key for a follower? (A crop, line style or look it does not have stays the view's own.) */
export function sets(template, key) {
  if (!template || !TEMPLATE_KEYS[template.kind]?.includes(key)) return false;
  return !(['crop', 'hand', 'look'].includes(key) && !template.settings[key]);
}

const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
const psetOf = (w, name) => { const pj = project(w); return (pj === undefined ? null : w.readPset(pj, name)) || {}; };
export function readKindTemplates(w) {
  const out = [];
  for (const [name, v] of Object.entries(psetOf(w, KIND_PSET))) {
    let t = null;
    try { t = JSON.parse(v || 'null'); } catch (e) { t = null; }
    if (!t || !KINDS.includes(t.kind)) continue;
    out.push({ name, kind: t.kind, settings: cleanSettings(t.kind, t.settings) });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
/** Map(view key → template name) for ceiling plans, elevations and sections. */
export function readTemplateRefs(w) {
  const out = new Map();
  for (const [key, v] of Object.entries(psetOf(w, REFS_PSET))) if (v && /^(rcp|section|elevation):./.test(key)) out.set(key, String(v));
  return out;
}
/** The template a view follows, or null: none, deleted, or of another kind. key: 'rcp:…' | 'section:…' | 'elevation:…'. */
export function followed(w, key) {
  const name = readTemplateRefs(w).get(key);
  if (!name) return null;
  const t = readKindTemplates(w).find((x) => x.name === name);
  if (!t) return null;
  const k = key.split(':')[0];
  return (k === 'rcp' ? t.kind === 'rcp' : t.kind === 'elevation' || t.kind === 'section') ? t : null;
}
/** Every following ceiling plan, elevation and section → Map(key → template). One read for a whole drawing pass. */
export function followedAll(w) {
  const refs = readTemplateRefs(w), out = new Map();
  if (!refs.size) return out;
  const all = new Map(readKindTemplates(w).map((t) => [t.name, t]));
  for (const [key, name] of refs) {
    const t = all.get(name), k = key.split(':')[0];
    if (t && (k === 'rcp' ? t.kind === 'rcp' : t.kind === 'elevation' || t.kind === 'section')) out.set(key, t);
  }
  return out;
}

/** An elevation's or section's record (projected-views.js) with its template laid over it. */
export function overlayProjected(own, t) {
  if (!t) return own;
  const s = t.settings, out = { ...own };
  for (const key of ['detail', 'scale', 'cutPriority', 'depthCue', 'designChoice', 'noSheetRef']) if (sets(t, key)) out[key] = s[key];
  if (sets(t, 'crop')) out.crop = s.crop;
  if (sets(t, 'display')) out.display = { byElement: own.display?.byElement || {}, byCategory: s.display.byCategory || {} };
  if (sets(t, 'phase')) { out.phase = s.phase.view; out.pale = s.phase.pale; }
  return out;
}
/** A saved 3D view (views-bim.js readViews) with the template it follows laid over it. templates: readKindTemplates(w). */
export function overlayView3d(view, templates) {
  const t = view?.template ? templates.find((x) => x.name === view.template && x.kind === '3d') : null;
  if (!t) return view;
  const s = t.settings, out = { ...view, look: s.look.look, time: s.look.time };
  delete out.soft; if (s.look.soft) out.soft = true;   // MW.1805
  delete out.phase; delete out.pale; delete out.explode; delete out.designChoice;
  if (s.phase.view !== 'all') { out.phase = s.phase.view; if (s.phase.pale) out.pale = true; }
  if (s.explode) out.explode = s.explode;
  if (s.services) out.services = s.services;
  if (Object.keys(s.designChoice).length) out.designChoice = s.designChoice;
  if (s.crop) out.crop = s.crop;
  return out;
}
