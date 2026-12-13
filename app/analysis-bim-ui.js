/* SPDX-License-Identifier: Apache-2.0 */
/**
 * analysis-bim-ui.js — BimCraft's Analysis tab (0.6 LC.4, session lc-structure): the shared frame analysis panel
 * (frame/frame-panel.js, the same in DetailCraft) on the open IFC's beams, columns and members. analysis-bim.js reads
 * the model and keeps the settings in it (one undo step each, saved with the IFC); results are drawn on the 3D view in
 * a group of their own. An analysis aid, not a code check.
 *
 *   mountAnalysisBim(host) → { render(), changed(), picked(), panel (the framePanel) } | null without a pane
 *   host = { pane, W, editor() → IfcEditor | null, viewer() → Viewer3D | null, selection() → [keys], select(keys),
 *            status(text, isError), download(name, data, type), fileName(), afterEdit(), place(p mm) → [x, y, z] in the scene,
 *            setFrameProblems(list) → the concrete checks' and drift findings as Problems (0.8 SU.1056, optional),
 *            shown() → is the tab showing, setBreakProblems(list) → the "What breaks first" findings as Problems (optional) }
 */
import * as THREE from 'three';
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { framePanel, defaultAnalysis, cleanAnalysis } from './frame/frame-panel.js';
import { modalOfFrame, modeSolution, MODAL_NOTE } from './fem/frame-fem.js';
import { DYN } from './fem/frame-dyn.js';   // 0.9 SU.1056: response spectrum, time history, pushover (lib/fem)   // 0.9 SU.908: natural frequencies (lib/fem)
import { resultGeometry } from './frame/frame-draw.js';
import { ModelWriter } from './model-write.js';
import { structureMode, setStructureMode, structureSet } from './load-bearing.js';   // MW.623
import { readFrameElements, frameOfElements, readAnalysis, writeAnalysis, sectionsOfElements, analysedLengths } from './analysis-bim.js';
import { solveFrame } from './frame/frame-solve.js';
import { KEY_SPAN } from './ifc-model.js';
import * as B from './study/breakit.js';   // 0.8 EG.31: findings, reserve, Problems (lib/study, copied by tools/study/sync.mjs bimcraft)
import { frameLive } from './study/live.js';   // 0.8 EG.29: live re-solve
import { analyticalJson, LOCK_TOL } from './frame/frame-analytical.js';
import { drawAnalytical } from './analysis-bim-view.js';
import { readAnalyticalIfc, frameFromFile, settingsFromFile, writeAnalyticalIfc, removeAnalyticalIfc } from './analytical-ifc.js';   // 0.14 MW.388: the analytical model inside the IFC file   // 0.14 MW.388: the analytical model drawn before a run
import { lengthHooks } from './model-units.js';   // 0.9 GH.3-A: the frame tab's lengths in the display unit

const drawnId = (id) => String(id).replace(/\.\d+$/, '');
/** Findings point at analytical ids: back to the element's GlobalId (a member split at a crossing is its element), the combination has no element. */
export function breakAbout(list) {
  const own = (p) => (p.code === 'breakit.combo' && p.msg?.vars && p.msg.vars.util === undefined ? { ...p, id: p.id + ':reserve', code: 'breakit.reserve', msg: { key: 'breakit.p.reserve' + (p.severity === 'error' ? '.fail' : ''), vars: p.msg.vars } } : p);
  return list.map(own).map((p) => ({ ...p, about: p.about.filter((a) => a.kind === 'member').map((a) => ({ ...a, id: drawnId(a.id) })) }));
}

export function mountAnalysisBim(host) {
  if (!host.pane) return null;
  let version = 0;
  let cache = null;          // { version, elements, byGid, settings }
  let group = null;
  const ed = () => host.editor();
  /** What the model holds now (elements read once per version). */
  function state() {
    const e = ed();
    if (!e) return null;
    if (cache && cache.version === version && cache.editor === e) return cache;
    const r = readFrameElements(host.W, e.api, e.mid);
    cache = { version, editor: e, elements: r.elements, slabs: r.slabs, walls: r.walls, skipped: r.skipped, byGid: new Map(r.elements.map((x) => [x.gid, x])), byId: new Map(r.elements.map((x) => [x.id, x])), settings: readAnalysis(host.W, e.api, e.mid), ...fileOf(r, e) };
    if (!cache.settings && cache.file?.hasCases) cache.settings = settingsFromFile(cache.file, defaultAnalysis(t));   // 0.15 MW.634: a file with no beams but its own load cases starts from them
    return cache;
  }
  const fileOf = (r, e) => { const f = readAnalyticalIfc(host.W, e.api, e.mid); return { file: r.elements.length ? null : f, fileInfo: infoOf(f) }; };
  const infoOf = (f) => (f ? { nodes: f.model.nodes.length, members: f.model.members.length, supports: f.model.supports.length, plates: f.surfaceMembers, cases: f.hasCases ? f.model.cases.length : 0, combos: f.hasCases ? f.model.combos.length : 0, loads: f.loadsRead, leftOut: f.leftOut.length, ours: f.ours } : null);
  // MW.623: "Load-bearing members only" (kept in the file as the view-structure key analysis:frame: hide = only what carries load)
  const LB_KEY = 'analysis:frame';
  const lbOnly = () => { const e = ed(); try { return !!e && structureMode(new ModelWriter(e.W, e.api, e.mid), LB_KEY) === 'hide'; } catch (err) { return false; } };
  function lbFiltered(elements) {
    if (!lbOnly()) return elements;
    const e = ed(), set = structureSet(new ModelWriter(e.W, e.api, e.mid));
    return elements.filter((x) => set.has(x.gid));
  }
  function lbRow() {
    const box = el('input', { type: 'checkbox', 'data-lb-only': '', ...(lbOnly() ? { checked: '' } : {}) });
    box.checked = lbOnly();
    box.addEventListener('change', () => {
      const e = ed();
      if (!e) return;
      try { e.modelChange(setStructureMode(LB_KEY, box.checked ? 'hide' : 'off'), { label: t('lb.only.label'), verb: null }); } catch (err) { host.status(err.key ? t(err.key) : err.message, true); return; }
      version++; cache = null; panel.modelChanged(); render();
    });
    return el('label', { className: 'bc-muted fa-lbonly', title: t('lb.only.title') }, box, ' ', t('lb.only.label'));
  }
  /** The analytical model: made from the beams, columns and braces, or (a file with none of its own) from the analytical records it holds. */
  function makeFrame(s) {
    const settings = s.settings || defaultAnalysis(t);
    if (!s.elements.length && s.file) return frameFromFile(s.file, settings, { name: host.fileName() });
    return frameOfElements(lbFiltered(s.elements), settings, { name: host.fileName(), slabs: s.slabs, walls: s.walls });
  }
  function hide() {
    const v = host.viewer();
    if (group && v) { group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); v.scene.remove(group); group = null; v.render(); }
  }
  function show(frame, sol, key, { mode, scale }) {
    hide();
    const v = host.viewer();
    if (!v || !sol.results[key] || mode === 'off') return { max: 0, scale: 0 };
    const geo = resultGeometry(sol, key, { mode, scale });
    const place = (list) => { const out = []; for (let i = 0; i < list.length; i += 3) out.push(...host.place([list[i], list[i + 1], list[i + 2]])); return out; };
    group = new THREE.Group();
    if (geo.tris.length) {
      const b = new THREE.BufferGeometry();
      b.setAttribute('position', new THREE.Float32BufferAttribute(place(geo.tris), 3));
      b.setAttribute('color', new THREE.Float32BufferAttribute(geo.triColors, 3));
      const mesh = new THREE.Mesh(b, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthTest: false, depthWrite: false }));
      mesh.renderOrder = 10;
      group.add(mesh);
    }
    if (geo.lines.length) {
      const b = new THREE.BufferGeometry();
      b.setAttribute('position', new THREE.Float32BufferAttribute(place(geo.lines), 3));
      b.setAttribute('color', new THREE.Float32BufferAttribute(geo.lineColors, 3));
      const line = new THREE.LineSegments(b, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true }));
      line.renderOrder = 11;
      group.add(line);
    }
    v.scene.add(group);
    v.render();
    return { max: geo.max, scale: geo.scale };
  }
  // 0.14 MW.388: the analytical model drawn before a run, in a group of its own (apart from the results)
  let amGroup = null;
  function amHide() {
    const v = host.viewer();
    if (typeof window !== 'undefined') window.bimcraftAnalyticalDrawn = null;
    if (amGroup && v) { amGroup.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose?.(); o.material?.dispose?.(); }); v.scene.remove(amGroup); amGroup = null; v.render(); }
    amGroup = null;
  }
  function amShow(view) {
    amHide();
    const v = host.viewer();
    if (!v) return;
    amGroup = drawAnalytical(THREE, view, host.place);
    v.scene.add(amGroup);
    v.render();
    if (typeof window !== 'undefined') window.bimcraftAnalyticalDrawn = { ...amGroup.userData.counts, labels: amGroup.children.filter((c) => c.userData.kind === 'label').length };   // test hook
  }
  const amBuild = () => {
    const s = state();
    if (!s) throw new Error(t('frame.err.empty'));
    return makeFrame(s);
  };
  function saveAnalysis(label, next) {
    const e = ed();
    if (!e) return null;
    const clean = cleanAnalysis(next);
    try { e.modelChange(writeAnalysis(JSON.stringify(clean)), { label, verb: null }); }
    catch (err) { host.status(err.key ? t(err.key) : err.message, true); return null; }
    version++;
    host.afterEdit();
    return true;
  }
  const keyOf = (id) => id;                         // the open model is the first one: its keys are its express ids
  const panel = framePanel({
    el, t,
    design: true,   // 0.7 SU.878: the sections carry an I shape (analysis-bim.js), so the Design checks block shows
    cls: { block: 'fa-block', note: 'bc-muted', head: 'fa-head', table: 'bc-qto-table fa-table', btn: 'btn-line btn-sm-cc', primary: 'btn-plot btn-sm-cc', link: 'bc-linkbtn', select: 'select-cc fa-select', input: 'bc-input fa-input', error: 'fa-error' },
    version: () => version,
    analysis: () => state()?.settings || defaultAnalysis(t),
    setAnalysis: (label, next) => saveAnalysis(label, next),
    analyse: () => {
      const s = state();
      if (!s) throw new Error(t('frame.err.empty'));
      const frame = makeFrame(s);
      frame.skipped.push(...s.skipped.map((x) => ({ id: x.gid, why: x.why })));
      if (s.skipped.length) frame.notes.push({ key: 'frame.note.ifc-not-read', n: s.skipped.length });
      const nCurved = s.skipped.filter((x) => x.why === 'curved').length;   // MW.419: the curved beams left out, counted
      if (nCurved) frame.notes.push({ key: 'frame.note.ifc-curved', n: nCurved });
      return { frame, sol: solveFrame(frame.model) };
    },
    selection: () => {
      const s = state();
      if (!s) return [];
      return host.selection().filter((k) => k < KEY_SPAN).map((k) => s.byId.get(k)?.gid).filter(Boolean);
    },
    member: (gid) => {
      const x = state()?.byGid.get(gid);
      return x ? { label: x.name || x.gid, type: x.type, profile: x.sec.name, start: x.a, end: x.b } : null;
    },
    memberLength: (gid) => { const s = state(); if (!s) return null; s.lengths ||= analysedLengths(s.elements); return s.lengths.get(gid) ?? null; },
    select: (gid) => { const x = state()?.byGid.get(gid); if (x) host.select([keyOf(x.id)]); },
    print: (text) => host.status(text),
    download: host.download,
    fileName: () => String(host.fileName() || 'model').replace(/\.ifc$/i, '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').slice(0, 80) || 'model',
    show, hide,
    analytical: {
      build: amBuild, show: amShow, hide: amHide, app: 'bimcraft',
      // the IFC records: what the file holds, writing them into the open model (one undo step), taking them out
      ifc: {
        info: () => { const s = state(); return s ? { ...(s.fileInfo || {}), has: !!s.fileInfo, fromFile: !!s.file } : null; },
        write: () => { const e = ed(); if (!e) return false; try { e.modelChange(writeAnalyticalIfc(amBuild()), { label: t('frame.ui.am-undo-ifc'), verb: null }); } catch (err) { host.status(err.key ? t(err.key) : err.message, true); return false; } version++; host.afterEdit(); return true; },
        remove: () => { const e = ed(); if (!e) return false; try { e.modelChange(removeAnalyticalIfc(), { label: t('frame.ui.am-undo-ifc-remove'), verb: null }); } catch (err) { host.status(err.message, true); return false; } version++; host.afterEdit(); return true; },
      },
    },   // 0.14 MW.388
    breakit: { B, source: 'bimcraft.breakit', connections: () => [], setProblems: (list) => host.setBreakProblems?.(breakAbout(list)) },   // an IFC has no bolted joints the checks can read: members and the combination only
    live: { frameLive },
    floorLoads: true,   // 0.9 SU.1056: a pressure on every concrete slab (plate-bim.js floorLoadCases)
    fem: { modal: modalOfFrame, modeSolution, note: MODAL_NOTE, dyn: DYN },   // 0.9 SU.908: the Finite elements block (natural frequencies)
    concrete: true,   // 0.8 SU.1056: the Concrete and Seismic blocks (frame/frame-concrete-panel.js, the same as DetailCraft's)
    sections: () => sectionsOfElements(state()?.elements || []),
    problems: (list) => host.setFrameProblems?.(list.map((p) => ({ ...p, source: { name: 'bimcraft.frame' }, about: (p.about || []).map((a) => (a.kind === 'member' ? { ...a, id: drawnId(a.id) } : a)) }))),
    rerender: () => render(),
    len: lengthHooks(),   // 0.9 GH.3-A: load positions, points, deflections, floor heights and drifts in the display unit (DetailCraft keeps mm)
  });
  if (typeof window !== 'undefined') window.addEventListener('bimcraft-units', () => render());
  function render() {
    if (!host.shown()) return;
    if (!ed()) { host.pane.replaceChildren(el('p', { className: 'bc-muted' }, t('frame.ui.needs-ifc'))); return; }
    host.pane.replaceChildren(lbRow(), ...panel.panel());
  }
  return {
    panel, render,
    /** 0.14 MW.388 (the assistant's tools): the analytical model as the JSON file, and a node locked or freed. */
    analytical: {
      json() { const s = state(); if (!s || (!s.elements.length && !s.file)) return null; const f = makeFrame(s); return f.model.members.length ? analyticalJson(f, { app: 'bimcraft', name: host.fileName() }) : null; },
      /** lock(nodeId, [x, y, z] mm | null): hold the node where it is (or at the position given); free(nodeId) gives it back. */
      lock(nodeId, at, label) {
        const s = state();
        if (!s) return { ok: false, error: 'no-model' };
        const f = makeFrame(s), nd = f.model.nodes.find((n) => n.id === nodeId);
        if (!nd || f.fromFile) return { ok: false, error: f.fromFile ? 'from-file' : 'no-node' };
        const here = [nd.x, nd.y, nd.z], held = (f.locks || []).find((l) => Math.hypot(l.at[0] - here[0], l.at[1] - here[1], l.at[2] - here[2]) <= LOCK_TOL);
        const next = JSON.parse(JSON.stringify(s.settings || defaultAnalysis(t)));
        next.locks = (next.locks || []).filter((l) => l !== held && !(held && l.from.every((v, k) => v === held.from[k])));
        if (at) next.locks.push({ from: held ? held.from : here, at });
        return { ok: !!saveAnalysis(label, next), at: at || null };
      },
      free(nodeId, label) {
        const s = state();
        if (!s) return { ok: false, error: 'no-model' };
        const f = makeFrame(s), nd = f.model.nodes.find((n) => n.id === nodeId);
        if (!nd) return { ok: false, error: 'no-node' };
        const here = [nd.x, nd.y, nd.z], held = (f.locks || []).find((l) => Math.hypot(l.at[0] - here[0], l.at[1] - here[1], l.at[2] - here[2]) <= LOCK_TOL);
        if (!held) return { ok: false, error: 'not-locked' };
        const next = JSON.parse(JSON.stringify(s.settings || defaultAnalysis(t)));
        next.locks = (next.locks || []).filter((l) => !l.from.every((v, k) => v === held.from[k]));
        return { ok: !!saveAnalysis(label, next) };
      },
    },
    /** 0.8 EG.47 (bim-sim_PART_3): the open model's analytical frame (no solve), for the earthquake run's floor stiffness; null without a model or members. */
    frameModel() {
      const s = state();
      if (!s || (!s.elements.length && !s.file)) return null;
      const frame = makeFrame(s);
      return frame.model && frame.model.members.length ? frame.model : null;
    },
    /** After every edit, undo, rebuild or new model: results go stale, elements are read again. */
    changed() { version++; cache = null; panel.modelChanged(); render(); },
    picked() { render(); },
  };
}
