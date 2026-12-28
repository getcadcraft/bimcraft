/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-content-read.js: what each view placed on your sheets shows, read from the model as data (never from a drawn picture), and the
 * edit behind each fix of sheet-content-check.js (MW.1790). No page parts.
 *
 *   readCheck(ed, { sheets?: [sheet ids] }) → { sheets: [{ id, number, title, facts() }], placed }   the input of checkSteps(); each
 *       sheet is read when the check reaches it
 *   fixOp(ed, fix) → an editor op (one undo step), or null when there is nothing left to do
 *   tagAllFix(findings of one view) → one tag fix for all of them, or null
 *
 * Judged from data: a view's level, crop (a callout's from its parent), what it hides, and what the mark tools would find in an
 * elevation or section. Not judged: view range, phases, design options, linked models, view filters, lost ends of plan dimensions.
 */
import { t } from './i18n.js';
import { ModelWriter } from './model-write.js';
import { snapshotModel } from './model-ops.js';
import { wallGeom } from './model-arcs.js';
import { openingType, openingTypeName } from './model-openings.js';
import { openingFacts } from './comforts-views.js';
import { elevationDirs } from './res-views.js';
import { readSectionLines, sectionTitle } from './res-sheets.js';
import { readSheets, saveSheet, readPlanViews, readTemplates, effectiveView, setPlanView, readCallouts, calloutRoot, placedViewTarget } from './views-model.js';
import { readCopies } from './view-copies.js';
import { viewSettings } from './scope-views.js';
import { frameOf } from './elev-edit.js';
import { markContext, readViewMarks, seenElements, markAll, saveViewMarks, removeViewMarks, ratioOf } from './elev-marks.js';
import { planContext, readPlanAnnos, savePlanAnnos, removePlanAnnos } from './plan-annos.js';
import { markAllPlan, refGuid } from './plan-marks.js';
import { readWallDimensions, resolveDimension, removeWallDimensions } from './wall-dimensions.js';
import { dimContext } from './wall-dim-holds.js';
import { readDraftingViews } from './drafting-views.js';
import { autoRoomName } from './audit-bim.js';

const writer = (ed) => new ModelWriter(ed.W, ed.api, ed.mid);
const SIDES = Object.keys(elevationDirs);
const isCallout = (ref) => /^callout-\d+$/.test(String(ref));
const inBox = (p, c) => !c || (p[0] >= c[0] - 1 && p[0] <= c[2] + 1 && p[1] >= c[1] - 1 && p[1] <= c[3] + 1);
const cut = (a, b) => (!a ? b : !b ? a : [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]);
/** Does the piece a–b reach into the box? (its box against the crop: a mark's line that only passes a corner counts) */
const crosses = (a, b, c) => !c || !(Math.max(a[0], b[0]) < c[0] || Math.min(a[0], b[0]) > c[2] || Math.max(a[1], b[1]) < c[1] || Math.min(a[1], b[1]) > c[3]);

/** The model facts every view is judged against, read once per check or fix. */
function modelFacts(ed) {
  const w = writer(ed), snap = snapshotModel(ed);
  const safe = (fn, d) => { try { return fn(); } catch (e) { console.error(e); return d; } };
  const F = {
    w, snap, levels: snap.levels, sheets: readSheets(w), callouts: safe(() => readCallouts(w), []), copies: safe(() => readCopies(w), []),
    sections: safe(() => readSectionLines(w), []), templates: safe(() => readTemplates(w), []), drafting: safe(() => readDraftingViews(w), []),
  };
  const lazy = (name, fn) => Object.defineProperty(F, name, { configurable: true, get() { const v = fn(); Object.defineProperty(F, name, { value: v }); return v; } });
  lazy('annos', () => safe(() => readPlanAnnos(w), []));
  lazy('dims', () => safe(() => readWallDimensions(w), []));
  lazy('viewMarks', () => safe(() => readViewMarks(w), []));
  lazy('markCtx', () => markContext(w));
  lazy('facing', () => safe(() => openingFacts(snap.openings, snap.walls, wallGeom), []));
  F.planViews = { plan: safe(() => readPlanViews(w, 'plan'), new Map()), rcp: safe(() => readPlanViews(w, 'rcp'), new Map()) };
  return F;
}

/** A placed view → what it is: { type: 'plan' | 'rcp' | 'elev' | 'drafting' | 'other', key, ... } */
function resolve(F, sheet, i) {
  const v = sheet.views[i];
  const lv = (guid) => F.levels.find((l) => l.guid === guid);
  const levelView = (type, level, extra = {}) => {
    const L = lv(level);
    if (!L) return { type: 'other', key: type + ':' + level };
    const eff = effectiveView(F.planViews[type].get(L.id), F.templates, L.height, type);
    return { type, key: type + ':' + level, root: type + ':' + level, level: L, eff, crop: eff.crop, own: eff.scale, title: t(type === 'rcp' ? 'res.sh.rcp' : 'res.sh.plan', { level: L.name }), hiddenFix: true, chain: [], ...extra };
  };
  const sideOrLine = (ref) => (SIDES.includes(ref) ? 'elevation:' + ref : 'section:' + ref);
  const titleOf = (key) => {
    if (key.startsWith('elevation:')) return t('res.sh.elev.' + key.slice(10));
    const sl = F.sections.find((s) => 'section:' + s.guid === key);
    return sl ? sectionTitle(sl) : key;
  };
  if (isCallout(v.ref)) {
    const key = 'callout:' + v.ref;
    const c = F.callouts.find((x) => x.id === v.ref);
    if (c) {
      const root = calloutRoot(F.callouts, c.id, new Set(F.levels.map((l) => l.guid)), new Set(F.sections.map((s) => s.guid)));
      if (!root) return { type: 'other', key };
      const crop = root.chain.reduce((box, id) => cut(box, F.callouts.find((x) => x.id === id)?.crop), null);
      if (root.kind === 'plan' || root.kind === 'rcp') {
        const base = levelView(root.kind, root.level);
        return base.type === 'other' ? { type: 'other', key } : { ...base, key, crop: cut(base.crop, crop), own: c.scale, title: c.name, chain: root.chain.map((id) => 'callout:' + id) };
      }
      const set = viewSettings(F.w, key);
      return { type: 'elev', key, base: root.kind + ':' + root.ref, marksKey: key, auto: root.kind === 'elevation', crop: cut(set.crop, crop), own: c.scale, title: c.name };
    }
    const cp = F.copies.find((x) => x.id === v.ref);
    if (!cp) return { type: 'other', key };
    const [kind, ref] = [cp.base.slice(0, cp.base.indexOf(':')), cp.base.slice(cp.base.indexOf(':') + 1)];
    if (kind === 'plan' || kind === 'rcp') {
      const base = levelView(kind, ref);
      if (base.type === 'other') return { type: 'other', key };
      const own = cp.mode === 'own' && cp.range ? effectiveView(cp.range, F.templates, base.level.height, kind) : null;
      const eff = own || (cp.mode === 'dependent' && cp.range?.crop ? { ...base.eff, crop: cp.range.crop } : base.eff);
      return { ...base, key, eff, crop: eff.crop, own: eff.scale, title: cp.name, hiddenFix: false };
    }
    const set = viewSettings(F.w, key);
    return { type: 'elev', key, base: cp.base, marksKey: cp.mode === 'dependent' ? cp.base : null, auto: kind === 'elevation', crop: set.crop, own: set.scale, title: cp.name };
  }
  if (v.kind === 'plan' || v.kind === 'rcp') return levelView(v.kind, v.ref);
  if (v.kind === 'elevation' || v.kind === 'section') {
    const key = v.kind === 'section' ? 'section:' + v.ref : sideOrLine(v.ref);
    if (key.startsWith('section:') && !F.sections.some((s) => 'section:' + s.guid === key)) return { type: 'other', key };
    const set = viewSettings(F.w, key);
    return { type: 'elev', key, base: key, marksKey: key, auto: key.startsWith('elevation:'), crop: set.crop, own: set.scale, title: titleOf(key) };
  }
  if (v.kind === 'drafting') { const d = F.drafting.find((x) => x.id === v.ref); return { type: 'drafting', key: 'drafting:' + v.ref, own: d?.scale || 0, title: d?.name || v.ref }; }
  return { type: 'other', key: placedViewTarget(sheet, i).key || v.kind + ':' + v.ref };
}

/** The keys of every view that is on a sheet; a copy of a view places the view it copies. */
function placedKeys(F) {
  const out = new Set();
  for (const s of F.sheets) s.views.forEach((v, i) => {
    if (isCallout(v.ref)) {
      out.add('callout:' + v.ref);
      const cp = F.copies.find((x) => x.id === v.ref);
      if (cp) out.add(cp.base);
    } else { const k = placedViewTarget(s, i).key; if (k) out.add(k); }
  });
  return out;
}

const hidesClass = (eff, cls) => [...eff.hiddenClasses].some((c) => c.toLowerCase() === cls.toLowerCase());
const openingLabel = (o) => o.mark || o.name || (openingType(o.typeKey) ? openingTypeName(openingType(o.typeKey)) : t(o.kind === 'door' ? 'shs.check.door' : 'shs.check.window'));

function planFacts(F, x, v) {
  const { level: L, eff, key, root } = x;
  // the placement's own crop is in the view's coordinates: the plan's, unless the plan itself is turned on the page
  const crop = cut(x.crop, v.crop && !eff.turnBy && !eff.turnDeg && !eff.turn ? v.crop : null);
  const views = new Set([key, root, ...x.chain]);
  const marks = [], openings = [], orphans = [], rooms = [];
  const hidden = (guid) => eff.hiddenGuids.has(guid);
  if (x.type === 'plan') {
    if (!hidesClass(eff, 'IfcAnnotation')) for (const s of F.sections) {
      if (s.storey !== L.id || s.hidden || hidden(s.guid) || !crosses(s.a, s.b, crop)) continue;
      marks.push({ target: 'section:' + s.guid, guid: s.guid, name: sectionTitle(s), what: s.kind === 'elevation' ? 'elevation' : 'section' });
    }
    for (const c of F.callouts) if (c.parent === key && (!crop || crosses([c.crop[0], c.crop[1]], [c.crop[2], c.crop[3]], crop))) marks.push({ target: 'callout:' + c.id, guid: null, name: c.name, what: 'callout' });
    const marked = new Set(F.annos.filter((a) => a.kind === 'mark' && !a.issue && a.storey === L.id && views.has(a.view)).map((a) => refGuid(a.ref)));
    for (const o of F.snap.openings) {
      if (o.kind !== 'door' && o.kind !== 'window') continue;
      const wall = F.snap.walls.find((q) => q.id === o.wall);
      if (!wall || wall.storey !== L.id || hidden(o.guid) || hidden(wall.guid) || hidesClass(eff, o.kind === 'door' ? 'IfcDoor' : 'IfcWindow')) continue;
      if (!inBox(wallGeom(wall).at(o.offset + o.width / 2, 0), crop)) continue;
      openings.push({ guid: o.guid, kind: o.kind, label: openingLabel(o), tagged: marked.has(o.guid) });
    }
    if (!hidesClass(eff, 'IfcSpace')) for (const s of F.snap.derived?.spaces || []) {
      if (s.storey !== L.id || hidden(s.guid) || (crop && s.seed?.every(Number.isFinite) && !inBox(s.seed, crop))) continue;
      rooms.push({ guid: s.guid, name: s.name, number: s.number, auto: autoRoomName(s.name) });
    }
  }
  for (const a of F.annos) {
    if (a.kind !== 'mark' || a.issue || a.storey !== L.id || !views.has(a.view) || a.of === 'step') continue;
    const el = refGuid(a.ref);
    if (el && !F.w.byGuid(el)) orphans.push({ what: 'planmark', ref: a.guid, label: '' });
  }
  const mine = F.dims.filter((d) => d.storey === L.id && views.has(d.view));
  if (mine.length) {
    const ctx = dimContext(F.w, L.id, F.snap.walls);
    for (const d of mine) {
      const r = resolveDimension(d, F.snap.walls, ctx);
      if (r.status === 'missing' || r.status === 'invalid') orphans.push({ what: 'dim', ref: d.guid, label: '' });
    }
  }
  const gone = [...eff.hiddenGuids].filter((g) => F.w.byGuid(g));
  return {
    marks, openings, orphans, rooms, hidden: gone, hiddenFix: x.hiddenFix ? { level: L.guid, viewKind: x.type } : null,
    tagFix: (guid, kind) => ({ kind: 'tag', mode: 'plan', view: root, level: L.guid, of: kind, guids: [guid], scale: x.own || 0 }),
  };
}

function elevFrame(F, x) {
  return frameOf(x.base, { levels: F.levels, sections: F.sections, callouts: F.callouts });
}
const boundsOf = (crop) => (crop ? { x0: crop[0], y0: crop[1], x1: crop[2], y1: crop[3] } : null);

function elevFacts(F, x, v) {
  const frame = elevFrame(F, x);
  const out = { marks: [], openings: [], orphans: [], rooms: [], hidden: [], hiddenFix: null, tagFix: () => null };
  for (const c of F.callouts) if (c.parent === x.key) out.marks.push({ target: 'callout:' + c.id, guid: null, name: c.name, what: 'callout' });
  if (!frame) return out;
  const crop = cut(x.crop, v.crop || null);
  const seen = seenElements(frame, F.snap, F.markCtx, { bounds: boundsOf(crop) }).filter((e) => e.of === 'door' || e.of === 'window');
  const marks = x.marksKey ? F.viewMarks.filter((m) => m.view === x.marksKey) : [];
  const marked = new Set(marks.map((m) => m.el));
  // an outside elevation tags the doors and windows facing it by itself (comforts-views.js viewNotes): one with a mark, on a wall that faces the viewer
  const own = new Set(x.auto ? F.facing.filter((o) => o.mark && o.face && o.face[0] * frame.dir[0] + o.face[1] * frame.dir[1] <= -0.7).map((o) => o.guid) : []);
  for (const e of seen) {
    const o = F.snap.openings.find((q) => q.guid === e.guid);
    out.openings.push({ guid: e.guid, kind: e.of, label: o ? openingLabel(o) : e.guid, tagged: marked.has(e.guid) || own.has(e.guid) });
  }
  for (const m of marks) if (!F.w.byGuid(m.el)) out.orphans.push({ what: 'viewmark', ref: m.id, label: '' });
  if (x.marksKey) out.tagFix = (guid, kind) => ({ kind: 'tag', mode: 'view', view: x.marksKey, base: x.base, crop, of: kind, guids: [guid], scale: x.own || 0 });
  return out;
}

function sheetFacts(F, sheet) {
  return sheet.views.map((v, i) => {
    const x = resolve(F, sheet, i);
    const base = { i, key: x.key, title: x.title || x.key, ratio: v.ratio || 0, own: x.own || 0 };
    try {
      if (x.type === 'plan' || x.type === 'rcp') return { ...base, ...planFacts(F, x, v) };
      if (x.type === 'elev') return { ...base, ...elevFacts(F, x, v) };
    } catch (e) { console.error(e); }
    return base;
  });
}

export function readCheck(ed, { sheets = null } = {}) {
  const F = modelFacts(ed);
  const list = sheets ? F.sheets.filter((s) => sheets.includes(s.id)) : F.sheets;
  return { placed: placedKeys(F), sheets: list.map((s) => ({ id: s.id, number: s.number, title: s.title, facts: () => sheetFacts(F, s) })) };
}

export function tagAllFix(findings) {
  const list = findings.filter((f) => f.rule === 'untagged' && f.fix);
  return list.length ? { ...list[0].fix, of: null, guids: list.map((f) => f.fix.guids[0]) } : null;
}

export function fixOp(ed, fix) {
  const w = writer(ed);
  if (!fix) return null;
  if (fix.kind === 'delete') return fix.what === 'planmark' ? removePlanAnnos([fix.ref]) : fix.what === 'viewmark' ? removeViewMarks([fix.ref]) : removeWallDimensions([fix.ref]);
  if (fix.kind === 'show') return setPlanView(fix.level, { hiddenGuids: [] }, fix.viewKind);
  if (fix.kind === 'scale') {
    const s = readSheets(w).find((q) => q.id === fix.sheet);
    return s && s.views[fix.index] ? saveSheet({ ...s, views: s.views.map((v, i) => (i === fix.index ? { ...v, ratio: fix.ratio } : v)) }) : null;
  }
  if (fix.kind !== 'tag') return null;
  const want = new Set(fix.guids), snap = snapshotModel(ed);
  const kinds = ['door', 'window'];
  if (fix.mode === 'plan') {
    const L = snap.levels.find((l) => l.guid === fix.level);
    if (!L) return null;
    const P = markAllPlan({ ctx: planContext(w, L.id), storey: L.id, tags: readPlanAnnos(w).filter((a) => a.view === fix.view), kinds, view: fix.view, level: L.guid, ratio: fix.scale || 50, scope: 'selection', selected: want });
    return P.specs.length ? savePlanAnnos(P.specs) : null;
  }
  const sections = readSectionLines(w), callouts = readCallouts(w), frame = frameOf(fix.base, { levels: snap.levels, sections, callouts });
  if (!frame) return null;
  const ctx = markContext(w), seen = seenElements(frame, snap, ctx, { bounds: boundsOf(fix.crop) }).filter((e) => want.has(e.guid));
  const made = markAll({ seen, marks: readViewMarks(w, fix.view), ctx, key: fix.view, kinds, ratio: ratioOf({ scale: fix.scale }) });
  return made.specs.length ? saveViewMarks(made.specs) : null;
}
