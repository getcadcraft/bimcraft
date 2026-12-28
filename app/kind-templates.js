/* SPDX-License-Identifier: Apache-2.0 */
/**
 * kind-templates.js (MW.289): make, change, apply and delete view templates of ceiling plans, elevations, sections and 3D views.
 * The record and how a followed template is read: kind-template-store.js. No DOM; bin/test-bimcraft.mjs (view-templates-test.mjs).
 *   viewKeys(w) → [{ key, kind, level?, side?, line?, name? }]   every view a template can be put on; a saved 3D view is '3d:<name>'
 *   kindOfKey(w, key) → kind | null      followersOf(w, name) → [view keys]      templateOfView(w, key) → name | ''
 *   captureSettings(w, key) → the settings the view shows now, by TEMPLATE_KEYS[its kind]
 *   ops (one undo step each): newTemplateFrom(name, key) → the template, and that view following it ·
 *       saveKindTemplate({ name, kind, settings }, oldName?) · applyTemplate(name | '', keys, 'follow' | 'copy')
 *       ('' = no template: the view's own settings are used again) · deleteKindTemplate(name, keep) — keep true writes the
 *       template's settings into its followers first; false leaves each follower with its own settings
 *   Errors: model.err.vr.name, model.err.vr.template, model.err.vr.order
 */
import { op } from './model-ops.js';
import { ids } from './ifc-util.js';
import { readLevels } from './model-levels.js';
import { readSectionLines } from './res-sheets.js';
import { readViews, writeViewsIn } from './views-bim.js';
import { readPlanViews, readTemplates, effectiveView, writePlanView, RCP_DEFAULTS } from './views-model.js';
import { readProjectedView, setProjectedIn, readOwnProjectedView } from './projected-views.js';
import { readViewLooks, setLookIn } from './view-looks.js';
import { readViewHands, setHandIn } from './pens.js';
import { copyFiltersIn, setFiltersIn, tplKey, readViewFilters } from './view-filters.js';   // MW.876: a template carries filters
import { KIND_PSET, REFS_PSET, KINDS, cleanSettings, sets, readKindTemplates, readTemplateRefs, overlayView3d } from './kind-template-store.js';

export { readKindTemplates, readTemplateRefs, TEMPLATE_KEYS, KINDS, sets } from './kind-template-store.js';
const SIDES = ['north', 'east', 'south', 'west'];
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
const put = (w, pset, key, value) => w.upsertPset(project(w), pset, [[key, 'IFCTEXT', value]]);
const views3d = (w) => readViews(w.api, w.mid);

export function viewKeys(w) {
  const out = [];
  for (const l of readLevels(w)) out.push({ key: 'rcp:' + l.guid, kind: 'rcp', level: l });
  for (const side of SIDES) out.push({ key: 'elevation:' + side, kind: 'elevation', side });
  for (const line of readSectionLines(w)) out.push({ key: 'section:' + line.guid, kind: line.kind === 'elevation' ? 'elevation' : 'section', line });
  for (const v of views3d(w).views) out.push({ key: '3d:' + v.name, kind: '3d', name: v.name });
  return out;
}
export const kindOfKey = (w, key) => viewKeys(w).find((v) => v.key === key)?.kind || null;
export function templateOfView(w, key) {
  if (key.startsWith('3d:')) return views3d(w).views.find((v) => v.name === key.slice(3))?.template || '';
  return readTemplateRefs(w).get(key) || '';
}
export function followersOf(w, name) {
  const refs = readTemplateRefs(w), t = readKindTemplates(w).find((x) => x.name === name);
  if (!t) return [];
  const threeD = new Map(views3d(w).views.map((v) => ['3d:' + v.name, v.template || '']));
  return viewKeys(w).filter((v) => (v.kind === '3d' ? t.kind === '3d' && threeD.get(v.key) === name : refs.get(v.key) === name)).map((v) => v.key);
}

export function captureSettings(w, key) {
  const kind = kindOfKey(w, key);
  if (!kind) refuse('model.err.vr.template');
  const templates = readKindTemplates(w);
  if (kind === '3d') {
    const v = overlayView3d(views3d(w).views.find((x) => x.name === key.slice(3)), templates);
    return cleanSettings(kind, { look: { look: v.look || 'shaded', time: v.time ?? 12, soft: v.soft === true }, phase: { view: v.phase || 'all', pale: v.pale === true }, explode: v.explode || null, designChoice: v.designChoice || {}, crop: v.crop || null, services: v.services || null });
  }
  const name = readTemplateRefs(w).get(key), t = templates.find((x) => x.name === name);
  const hand = t && sets(t, 'hand') ? t.settings.hand : readViewHands(w).get(key) || null, look = readViewLooks(w).get(key) || null;
  if (kind === 'rcp') {
    const L = readLevels(w).find((l) => l.guid === key.slice(4));
    const v = readPlanViews(w, 'rcp').get(L.id) || { level: L.guid, ...RCP_DEFAULTS, hiddenClasses: [], hiddenGuids: [], crop: null, underlay: '' };
    const e = effectiveView(v, [], L.height || 3000, 'rcp');
    return cleanSettings(kind, { cut: e.cut, top: v.follow ? v.follow.settings.top : v.top, scale: e.scale, detail: e.detail, hidden: [...e.hiddenClasses], display: e.display, underlay: e.underlay, turn: { turnBy: e.turnBy, turnDeg: e.turnDeg }, hand, look });
  }
  const p = readProjectedView(w, key);
  return cleanSettings(kind, { detail: p.detail, scale: p.scale, crop: p.crop, cutPriority: p.cutPriority, depthCue: p.depthCue, display: p.display, designChoice: p.designChoice, phase: { view: p.phase || 'all', pale: p.pale }, hand, look });
}

/** A name is one template's, whatever its kind (floor plan templates included). */
function checkName(w, name, oldName) {
  if (!name) refuse('model.err.vr.name');
  if (name !== oldName && (readKindTemplates(w).some((x) => x.name === name) || readTemplates(w).some((x) => x.name === name))) refuse('model.err.vr.name');
}
function writeTemplate(w, t, oldName) {
  const name = cleanName(t.name);
  checkName(w, name, oldName);
  if (!KINDS.includes(t.kind)) refuse('model.err.vr.template');
  const settings = cleanSettings(t.kind, t.settings);
  if (t.kind === 'rcp' && !(settings.cut > 0 && (!settings.top || settings.cut <= settings.top))) refuse('model.err.vr.order');
  if (oldName && oldName !== name) {
    const followers = followersOf(w, oldName);
    put(w, KIND_PSET, oldName, '');
    put(w, KIND_PSET, name, JSON.stringify({ kind: t.kind, settings }));
    follow(w, followers, name);
  } else put(w, KIND_PSET, name, JSON.stringify({ kind: t.kind, settings }));
  return name;
}
/** Point views at a template ('' = at none). */
function follow(w, keys, name) {
  const threeD = keys.filter((k) => k.startsWith('3d:'));
  for (const key of keys) if (!key.startsWith('3d:') && (name || readTemplateRefs(w).has(key))) put(w, REFS_PSET, key, name);
  if (threeD.length) {
    const s = views3d(w), at = new Set(threeD.map((k) => k.slice(3)));
    writeViewsIn(w, { walks: s.walks, views: s.views.map((v) => { if (!at.has(v.name)) return v; const { template, ...rest } = v; return name ? { ...rest, template: name } : rest; }) });
  }
}
/** Write a template's settings into views as their own, and drop the tie. */
function copyInto(w, keys, t) {
  const s = t.settings;
  for (const key of keys) {
    if (key.startsWith('3d:')) continue;
    if (readViewFilters(w).has(tplKey(t.name))) copyFiltersIn(w, tplKey(t.name), key);   // MW.876: copy once copies the filters too
    if (t.kind === 'rcp') {
      const L = readLevels(w).find((l) => l.guid === key.slice(4));
      const own = readPlanViews(w, 'rcp').get(L.id);
      writePlanView(w, L.guid, { cut: s.cut, top: s.top, scale: s.scale, detail: s.detail, hiddenClasses: s.hidden, display: { byElement: own?.display?.byElement, byCategory: s.display.byCategory }, underlay: s.underlay === L.guid ? '' : s.underlay, ...s.turn }, 'rcp');
    } else {
      const own = readOwnProjectedView(w, key), ch = {};
      for (const k of ['detail', 'scale', 'depthCue', 'designChoice', 'cutPriority']) if (sets(t, k)) ch[k] = s[k];
      if (sets(t, 'crop')) ch.crop = s.crop;
      ch.display = { byElement: own.display?.byElement, byCategory: s.display.byCategory };
      if (sets(t, 'phase')) { ch.phase = s.phase.view; ch.pale = s.phase.pale; }
      setProjectedIn(w, key, ch);
    }
    if (sets(t, 'hand')) setHandIn(w, key, s.hand);
    if (sets(t, 'look')) setLookIn(w, key, s.look);
  }
  const threeD = new Set(keys.filter((k) => k.startsWith('3d:')).map((k) => k.slice(3)));
  if (threeD.size) {
    const all = views3d(w);
    writeViewsIn(w, { walks: all.walks, views: all.views.map((v) => { if (!threeD.has(v.name)) return v; const { template, ...rest } = overlayView3d({ ...v, template: t.name }, [t]); return rest; }) });
  }
  follow(w, keys.filter((k) => !k.startsWith('3d:')), '');
}

const done = (w) => ({ id: project(w), ids: [] });
export function newTemplateFrom(name, key) {
  return op((w) => {
    const kind = kindOfKey(w, key), settings = captureSettings(w, key);
    follow(w, [key], writeTemplate(w, { name, kind, settings }, null));
    return done(w);
  });
}
export function saveKindTemplate(t, oldName = null) {
  const T = JSON.parse(JSON.stringify(t));
  return op((w) => {
    if (oldName && !readKindTemplates(w).some((x) => x.name === oldName && x.kind === T.kind)) refuse('model.err.vr.template');
    writeTemplate(w, T, oldName);
    if (oldName && oldName !== T.name) { const f = readViewFilters(w).get(tplKey(oldName)); if (f) { setFiltersIn(w, tplKey(T.name), f); setFiltersIn(w, tplKey(oldName), null); } }   // MW.876: the filters go with the name
    return done(w);
  });
}
export function applyTemplate(name, keys, mode = 'follow') {
  const list = [...new Set(keys)];
  return op((w) => {
    if (!name) { follow(w, list, ''); return done(w); }
    const t = readKindTemplates(w).find((x) => x.name === name), kinds = new Map(viewKeys(w).map((v) => [v.key, v.kind]));
    if (!t || !list.length || list.some((k) => kinds.get(k) !== t.kind)) refuse('model.err.vr.template');
    if (mode === 'copy') copyInto(w, list, t); else follow(w, list, name);
    return done(w);
  });
}
export function deleteKindTemplate(name, keep = true) {
  return op((w) => {
    const t = readKindTemplates(w).find((x) => x.name === name);
    if (!t) refuse('model.err.vr.template');
    const followers = followersOf(w, name);
    if (keep) copyInto(w, followers, t); else follow(w, followers, '');
    put(w, KIND_PSET, name, '');
    setFiltersIn(w, tplKey(name), null);   // MW.876
    return done(w);
  });
}
