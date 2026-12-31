/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep-ui.js — pipes, ducts and valves on the plan (0.6 DF.29, session `bim-draw`), through model-ui.js `extend()`:
 *   Pipe   [data-mtool="pipe"]   click the centre line's corners at the height in the bar (snapping like walls, and to other
 *                                runs' ends and lines); double-click or Enter ends it. A new height typed while drawing (Enter)
 *                                makes a riser at the last point. Options: system, material, class, size, height, slope
 *                                ([data-mep-sys|mat|cls|size|z|slope]); sanitary and storm start at the plumbing code minimum.
 *   Duct   [data-mtool="duct"]   the same with system, shape, width, height, elevation, and airflow + friction rate with Size it
 *                                (equal friction, the HVAC add-on's sizing) ([data-mep-dsys|shape|w|h|dz|flow|rate|sizeit]).
 *   Valve  [data-mtool="valve"]  click on a pipe: gate, ball, globe or check ([data-mep-valve]).
 * Ending a run on another run's line makes a tee; on its end, an elbow or a reducer (mep-model.js makes the fittings).
 * Connectors of elements placed from families (a basin's drain, a tap) show as points while drawing and snap: a run started on
 * one takes its system and size and leaves it the way it points (a riser to the height in the bar when it points up or down);
 * a run ended on one goes down or up onto it. The run is connected to the element's port when it is made.
 * Plans: pipes under 150 mm as one line, larger pipes and ducts as two, in their system's colour; rises and drops marked;
 * size and system labels; a drain's fall. Runs show on every level their height range reaches (the plan's view range).
 * Properties edit a run; Delete removes it. A sanitary run shows the fixture units it carries and the size they need (NBR 8160
 * UHC for the Brazilian pipes, IPC DFU for the others), whether it is a branch or a building drain, and Size the drains. Schedules: pipes, ducts, fittings and valves. The TakeoffCraft hand-off (res-ui.js
 * makeTakeoff) gets them through `takeoffExtra`. Test hook: window.bimcraftMep = { state, api }.
 * 0.7 LC.9 (session `mep-07`): equipment (mep/equip-ui.js, mounted here). A run started or ended on an equipment port snaps to
 * it, takes its size and system (at its start) and is fixed to it (`ends`), so it follows the equipment when it moves.
 * FX.1078 (mep/pipes-3d-ui.js, pipes-3d.js, connect-ports.js, port-material.js): the same tools work in the 3D view (pointer snaps to ports, run ends and
 * lines; V = a vertical leg; grips on a picked run; C = connect two ports with a proposed square route); a port or connector may name the pipe material.
 */
import { UT } from './energy-units-strings.js';   // MW.1617: the room sensor's name
import { gasSettings, calcGas } from './mep-calc.js';   // MW.452: the gas table on schedules and sheets
import { gasPipeTable } from './mep/gas-table.js';
import { runWordKey, okCoupling, inlineFits, readRuns, placeRun, changeRun, setRunSlope, removeRuns, addValve, moveValve, removeValve, replaceValve, setInlineLoss, mepLayout, planLayout, sectionOf, runVertices, runDefaults, drainMinimum, along, runLength, readFixturePorts, drainPlan, sizeDrains, planReslope, reslopeDrains, doubleKey, runEnds,
  PIPE_SYSTEMS, DUCT_SYSTEMS, VALVE_KINDS, DUCT_SHAPES, DUCT_TYPES, ductTypeOf, ductTypeFields, systemLabel, systemColor, SYSTEM_LOOK, pipeForFlow, ductForFlow, ductLoss, runSchedules } from './mep-model.js';
import { MATERIALS, CLASSES, DEFAULT_CLASS, sizesFor, pipeSize, standardOf, stdFor, projectStandard, setProjectStandard, PLUMBING_STANDARDS, BR_MAX_VELOCITY } from './mep/pipes.js';
import { readModelStandard, saveModelStandard, readDesignFall, saveDesignFall, okDesignFall } from './mep/standard.js';   // 0.8 SU.955 (mep-08); MW.1240: the design fall
import { canChangeMaterial, hasDesignFall, canBeIndirect } from './mep/connections.js';   // MW.1240
import { ModelWriter } from './model-write.js';
import { fmtLen, parseLen, isMetric, lenWhy } from './model-units.js';
import { unitFmt, lenFor, unitKey } from './object-units.js';   // 0.13 MU.3: units per object
import { flexMax, saveFlexMax } from './mep/flex.js';
import { el } from './ui-util.js';
import { withSlope, withEndHeights, endHeights } from './mep/slope.js';   // MW.327: a fall on any run
import { mountEquipment } from './mep/equip-ui.js';
import { mountUnderfloor } from './mep/ufh-ui.js';   // FX.889: underfloor heating loops
import { mountSystems } from './systems-ui.js';   // MW.499
import { mountPcf } from './mep/pcf-ui.js';   // 0.8 IND.4: PCF in and out
import { spooled, spoolable, sheetsFor, readSpools, ductCutListOf, csvOf, SPOOL_DEFAULT_MAX, DUCT_PIECE_DEFAULT } from './mep/spools.js';
import { spoolPdf, spoolCsvRows } from './mep/spool-sheet.js';
// 0.9.1 #1499 / #1493: a person's pipe specs, more in-line components, manufacturers' families, radiators and convectors
import { isSpecMaterial, specOfMaterial } from './mep/pipe-specs.js';
import { mountPipeSpecs } from './mep/pipe-specs-ui.js';
import { mountPipeStock } from './mep/pipe-stock-ui.js';   // s-3359: Build › Pipe cut plan
import { INLINE, OEM_KIND } from './mep/inline.js';
import { DAMPER_K } from './mep/flow.js';   // MW.1247
import * as CU from './mep-calc-units.js';
import { modelFamilies, familyById, inlineFrame, sizeFits } from './mep/oem-families.js';
import { mountOemFamilies } from './mep/oem-families-ui.js';
import { mountCatalog } from './mep/catalog-ui.js';   // FX.1395: the visual catalog, placed by dragging
import './mep/equip-more.js';
import { equipmentSchedule, EQUIPMENT } from './mep/equipment.js';
import { LAST as HYD_LAST, readOutputs } from './mep/hydronic-model.js';   // MW.1587
import { HT } from './mep/hydronic-strings.js';
import { statesOutdoorAir } from './mep/unit-air.js';   // MW.1562
import { outdoorAirNow } from './energy-bim-ui.js';
import { applyMaterial } from './mep/port-material.js';   // FX.1078
import { systemsFit, joinAny, setJoinAny, refusal } from './mep/system-fit.js';   // FX.1078: only like joins like
import { fanPorts, hitFan, tickOf } from './mep/port-fan.js';   // FX.1078: ports on one spot are drawn apart on the plan
import { mountPipes3d } from './mep/pipes-3d-ui.js';   // FX.1078: draw and edit runs in the 3D view
import { mountFrom2d } from './mep/from2d-ui.js';   // sg-2461: Build 3D from a CadCraft MEP drawing
import { supportRows, supportMarks, seatedSupports, placedSupports } from './mep/run-supports-ui.js';   // FX.1406: supports along a pipe run
import { supportSchedule } from './mep/run-supports-model.js';

const IN = 25.4;
const SINGLE_UNDER = 150;   // pipes narrower than this draw as one line

/** A slope as people write it: imperial rise per foot ('1/4"/ft'), metric per cent. */
export function fmtSlope(s, units) {
  if (!(s > 0)) return '0';
  if (isMetric(units)) return (Math.round(s * 1000) / 10) + ' %';
  const inPerFt = s * 12, den = [2, 4, 8, 16, 32].find((d) => Math.abs(inPerFt * d - Math.round(inPerFt * d)) < 1e-6);
  return (den ? (Math.round(inPerFt * den) / den === Math.floor(inPerFt) ? String(Math.floor(inPerFt)) : (Math.floor(inPerFt) ? Math.floor(inPerFt) + '-' : '') + Math.round((inPerFt % 1) * den) + '/' + den) : inPerFt.toFixed(3)) + '"/ft';   // i18n-ignore: unit mark
}
/** '1/4', '1/4"/ft', '0.25 in/ft', '2%', '2 %', '1:50', '0.02' → rise per run, or NaN. */
export function parseSlope(text) {
  const s = String(text || '').trim().toLowerCase().replace(',', '.');
  if (s === '' || s === '0') return 0;
  let m = /^([\d.]+)\s*%$/.exec(s); if (m) return Number(m[1]) / 100;
  m = /^1\s*:\s*([\d.]+)$/.exec(s); if (m) return 1 / Number(m[1]);
  m = /^(?:(\d+)[-\s])?(\d+)\/(\d+)\s*(?:"|in)?\s*(?:\/\s*(?:ft|'))?$/.exec(s); if (m) return ((Number(m[1]) || 0) + Number(m[2]) / Number(m[3])) / 12;
  m = /^([\d.]+)\s*(?:"|in)\s*(?:\/\s*(?:ft|'))?$/.exec(s); if (m) return Number(m[1]) / 12;
  m = /^([\d.]+)$/.exec(s); if (m) { const v = Number(m[1]); return v < 0.2 ? v : NaN; }
  return NaN;
}

export function mountMep(modelUi) {
  const R = {
    runs: [], lay: new Map(),   // storey → mepLayout result (per refresh)
    fix: [],                    // ports of elements placed from families (readFixturePorts)
    pts: [], hover: null, refused: null, markAt: null, snapRun: null, valveHover: null, snapPort: null, ends: [null, null],
    pipe: { ...runDefaults('pipe', 'cw'), z: 2438.4, slopeAuto: true },
    duct: { ...runDefaults('duct', 'supply'), z: 2600, flow: 0, rate: 0 },
    // MW.1797: Cable tray is the Duct tool with the tray system. `air` is what Duct goes back to, `tray` the tray's own size.
    air: null, tray: { w: 300, h: 60 },
    valve: 'gate',
  };
  let A = null, EQ = null, P3 = null, SY = null;
  const t = (...a) => A.t(...a);
  const W = () => new ModelWriter(A.ed().W, A.ed().api, A.ed().mid);
  const L = (mm) => fmtLen(mm, A.units());
  const levelGuid = () => A.S.data.levels.find((l) => l.id === A.S.level)?.guid;
  const hint = (key) => { const h = A.root.querySelector('[data-model-hint]') || A.root.ownerDocument.querySelector('[data-model-hint]'); if (h) h.textContent = t(key); };   // the PRO layouts move the line out of the root
  const opts = () => (A.S.tool === 'duct' ? R.duct : R.pipe);
  const trayOn = () => R.duct.system === 'tray';
  /** The hint of the running tool: the Duct tool says tray while its system is Cable tray. */
  const toolHint = (next) => hint('mep.hint.' + (A.S.tool === 'duct' && trayOn() ? 'tray' : A.S.tool) + (next ? '2' : ''));
  const noteAir = () => { const D = R.duct; if (!DUCT_SYSTEMS[D.system]?.carrier) R.air = { system: D.system, shape: D.shape, w: D.w, h: D.h, flex: !!D.flex }; };
  /** Which of the Duct and Cable tray buttons is the active one. */
  function syncTray() {
    noteAir();
    const on = A.S.tool === 'duct', tray = on && trayOn();
    for (const b of A.root.querySelectorAll('[data-mep-tray]')) b.setAttribute('aria-pressed', tray ? 'true' : 'false');
    for (const b of A.root.querySelectorAll('[data-mtool="duct"]')) b.setAttribute('aria-pressed', on && !tray ? 'true' : 'false');
  }
  /** A tray and an air duct each keep their own section: → sets the Duct tool's system and brings that section with it. */
  function setDuctSystem(system) {
    const D = R.duct, carrier = DUCT_SYSTEMS[system]?.carrier;
    if (system === 'tray' && !trayOn()) { noteAir(); Object.assign(D, { system, shape: 'rect', flex: false, w: R.tray.w, h: R.tray.h }); return; }
    if (trayOn() && !carrier) {
      R.tray = { w: D.w, h: D.h };
      Object.assign(D, R.air || (({ shape, w, h }) => ({ shape, w, h, flex: false }))(runDefaults('duct', 'supply')));
    } else if (trayOn() && system !== 'tray') R.tray = { w: D.w, h: D.h };
    else noteAir();
    D.system = system;
  }
  /** The Cable tray button: the tray system at the tray's size, then the Duct tool. */
  function drawTray() {
    setDuctSystem('tray');
    A.setTool('duct');
    bindRows();
  }
  /** The Duct button after a tray: back to the last air system and its section. */
  const leaveTray = () => { if (trayOn()) setDuctSystem(R.air?.system || 'supply'); };
  const kindNow = () => (A.S.tool === 'duct' ? 'duct' : 'pipe');
  const imperial = () => !isMetric(A.units());   // GH.3-A: cm and m are metric too
  const sizeLabel = (sec) => (sec.kind === 'pipe' && sec.p?.metric ? sec.label : sec.kind === 'pipe' && !imperial() && sec.p?.dn ? 'DN' + sec.p.dn : sec.kind === 'duct' && imperial() ? (sec.round ? Math.round(sec.w / IN) + '"Ø' : Math.round(sec.w / IN) + '×' + Math.round(sec.h / IN)) : sec.label);   // i18n-ignore: size marks
  const elevOf = (storey) => A.S.data.levels.find((l) => l.id === storey)?.elevation ?? 0;
  // 0.9.1 #1499: a material that is a pipe spec is named by the spec (marked while its table is still to be checked against the project's standard)
  const matLabel = (m) => { const sp = specOfMaterial(m); return sp ? t('mep.spec.mat', { name: sp.name }) : isSpecMaterial(m) ? t('mep.spec.gone') : t('mep.mat.' + m); };
  const clsLabel = (m, c) => { const sp = specOfMaterial(m); return sp ? sp.name : isSpecMaterial(m) ? t('mep.spec.gone') : t('mep.cls.' + m, { c }); };
  /** An in-line component's name: a built-in kind, or the family ({ kind, fam }). */
  const valveName = (v) => (v.kind === OEM_KIND ? familyById(v.fam)?.name || t('mep.oem.gone') : t('mep.valve.' + v.kind));
  /** The Valve tool's choice as { kind, fam }: a built-in kind or 'oem:<family id>'. */
  const valvePick = () => (String(R.valve).startsWith('oem:') ? { kind: OEM_KIND, fam: R.valve.slice(4) } : { kind: R.valve });
  const valveChoices = () => [...Object.keys(VALVE_KINDS).map((k) => [k, t('mep.valve.' + k) + (INLINE[k].on === 'duct' ? ' ' + t('mep.valve.onduct') : '')]),
    ...modelFamilies().filter((f) => f.role === 'inline' && inlineFrame(f).ok).map((f) => ['oem:' + f.id, t('mep.oem.pick', { name: f.name })])];

  function read() {
    R.runs = []; R.lay = new Map(); R.fix = []; R.sups = [];
    if (!A.ed()) return;
    try {
      const w = W();
      R.runs = readRuns(w).map((r) => ({ ...r, sec: sectionOf(r), verts: runVertices(r) }));
      // as regenMep writes them (0.7: a spooled run's straight pipe is cut at its welds, so its parts line up with r.parts)
      for (const st of new Set(R.runs.map((r) => r.storey))) { const list = R.runs.filter((r) => r.storey === st); let lay; try { lay = planLayout(list); } catch (e) { lay = mepLayout(list); } R.lay.set(st, lay); }
      R.fix = readFixturePorts(w);
      R.sups = seatedSupports(w, R.runs);   // FX.1406
    } catch (e) { console.error(e); R.runs = []; R.lay = new Map(); R.fix = []; R.sups = []; }
  }
  const partsOf = (r) => R.lay.get(r.storey)?.runs.get(r.guid)?.parts || [];
  /** The run whose plan line passes within tol of p (same kind), with where along it. */
  function runNear(p, kind, tol) {
    let best = null;
    for (const r of R.runs) {
      if (kind && r.kind !== kind) continue;
      if (!visible(r)) continue;
      const a = along(r, p);
      if (a && a.d <= Math.max(tol, (r.sec?.w || 0) / 2) && (!best || a.d < best.a.d)) best = { r, a };
    }
    return best;
  }
  /** Height (above THIS level) of a run at a point along it. */
  const zAt = (r, a) => {
    const V = r.verts; let s = a.s;
    for (let i = 0; i + 1 < V.length; i++) { const Lg = Math.hypot(V[i + 1][0] - V[i][0], V[i + 1][1] - V[i][1], V[i + 1][2] - V[i][2]); if (s <= Lg || i === V.length - 2) { const u = Lg ? Math.min(1, s / Lg) : 0; return V[i][2] + (V[i + 1][2] - V[i][2]) * u + elevOf(r.storey) - elevOf(A.S.level); } s -= Lg; }
    return V[0][2];
  };
  /** Free connectors of this kind (pipe / duct) that this level's view range shows, their height above THIS level. */
  function portsHere(kind) {
    const g = rangeHere();
    return R.fix.filter((q) => q.domain === kind && !q.connected).map((q) => ({ ...q, zAbs: q.p[2] + elevOf(q.storey) })).filter((q) => q.zAbs >= g.lo && q.zAbs <= g.hi)
      .map((q) => ({ ...q, z: q.zAbs - elevOf(A.S.level) }));
  }
  /** FX.1078: the plan's marks of the free connectors: where each is drawn (fanned apart when connectors of one piece share a spot), by id. */
  function fixFan(list) {
    if (!R.fanUnit) { let px = 0; try { px = A.pv()?.pxToMm(7) || 0; } catch { px = 0; } R.fanUnit = Math.max(40, px); }   // set again at every drawing (scene)
    return fanPorts(list.map((q) => ({ id: q.id, owner: q.owner, at: [q.p[0], q.p[1]], z: q.z })), R.fanUnit);
  }
  /** Why a thing of system `theirs` may not join the run being drawn (text), or null when it fits (FX.1078). A port a run STARTS on is never refused: the run takes its system. */
  function misfit(theirs, what, sys = opts().system, starting = !R.pts.length) {
    if (joinAny() || !theirs || (what === 'port' && starting)) return null;
    return systemsFit(kindNow(), sys, theirs) ? null : refusal(kindNow(), theirs, sys, what, t, systemLabel);
  }
  /** The words for a connector of a family (name, system, size, height). */
  const fixWords = (q) => t('mep.p3.portinfo', { name: q.key || q.fixture || t('fam.conn.' + q.domain), sys: systemLabel(q.domain, q.system), size: q.domain === 'pipe' ? (imperial() ? '' : 'DN') + Math.round(q.size) : 'Ø' + L(q.size), z: L(q.z) });   // i18n-ignore: size marks
  /** Snap: an element's connector, the Wall tool's snapping, then another run's corner or line (its height comes too). A port or run of a system that does not fit the run is not snapped to: R.refused says why and a click there does nothing. */
  function at(p, e) {
    const last = R.pts.length ? R.pts[R.pts.length - 1] : null;
    const s = A.snapFrom(p, e, last);
    R.snapRun = null; R.snapPort = null; R.refused = null; R.markAt = null;
    const tol = A.pv().pxToMm(12), kind = kindNow();
    // 0.7: an equipment port of this kind (its height comes too); a fanned port answers to its mark
    const sp = EQ?.portSnap(p, kind, tol);
    if (sp) {
      const why = misfit(sp.port.system, 'port');
      if (why) { R.refused = why; return s.p; }
      R.snapPort = sp; R.markAt = sp.mark; return [sp.port.at[0], sp.port.at[1]];
    }
    const here = portsHere(kind), F = fixFan(here), hit = hitFan(F, p, tol), q0 = hit != null ? here.find((q) => q.id === hit) : null;
    if (q0) {
      const why = misfit(q0.system, 'port');
      if (why) { R.refused = why; return s.p; }
      R.snapRun = { port: q0, z: q0.z, kind: 'end' }; R.markAt = F.get(q0.id).at; return [q0.p[0], q0.p[1]];
    }
    // a run's corner or end
    for (const r of R.runs) {
      if (r.kind !== kind || !visible(r)) continue;
      for (const v of r.verts) if (Math.hypot(v[0] - p[0], v[1] - p[1]) <= tol) {
        const why = misfit(r.system, 'run');
        if (why) { R.refused = why; return s.p; }
        R.snapRun = { r, z: v[2] + elevOf(r.storey) - elevOf(A.S.level), kind: 'end' }; return [v[0], v[1]];
      }
    }
    if (s.kind === 'end' || s.kind === 'grid') return s.p;
    const n = runNear(p, kind, tol);
    if (n) {
      const why = misfit(n.r.system, 'run');
      if (why) { R.refused = why; return s.p; }
      R.snapRun = { r: n.r, z: zAt(n.r, n.a), kind: 'mid' }; return [n.a.at[0], n.a.at[1]];
    }
    return s.p;
  }
  function addPoint(q) {
    const o = opts();
    if (R.snapPort) {
      const sp = R.snapPort, z = sp.port.at[2], fix = { eq: sp.eq.guid, port: sp.port.name };
      if (!R.pts.length) { takeFromPort(sp.port); opts().z = z; R.pts.push([q[0], q[1], z]); R.ends = [fix, null]; bindRows(); A.host.status(t('mep.p3.what.start') + ': ' + EQ.portWords(sp.port)); return; }
      const lastZ = R.pts[R.pts.length - 1][2];
      if (Math.abs(lastZ - z) > 1) R.pts.push([q[0], q[1], lastZ]);
      R.pts.push([q[0], q[1], z]);
      R.ends[1] = fix;
      finish();
      A.host.status(t('mep.p3.what.end') + ': ' + EQ.portWords(sp.port));
      return;
    }
    if (R.snapRun?.port) {
      const c = R.snapRun.port, vertical = Math.abs(c.dir[2]) > 0.9;
      if (!R.pts.length) {
        // from a connector: its system and size, out the way it points (up or down to the bar's height)
        takeFrom(c);
        R.pts.push([q[0], q[1], c.z]);
        if (vertical && Math.abs(o.z - c.z) > 1) R.pts.push([q[0], q[1], o.z]);
        bindRows();
        A.host.status(t('mep.p3.what.start') + ': ' + fixWords(c));
        return;
      }
      const lastZ = R.pts[R.pts.length - 1][2];
      if (Math.abs(lastZ - c.z) > 1) R.pts.push([q[0], q[1], lastZ]);
      R.pts.push([q[0], q[1], c.z]);
      finish();
      A.host.status(t('mep.p3.what.end') + ': ' + fixWords(c));
      return;
    }
    if (R.snapRun) {
      const z = R.snapRun.z;
      if (!R.pts.length) { o.z = z; R.pts.push([q[0], q[1], z]); bindRows(); return; }
      // landing on a run at another height: a vertical leg down (or up) onto it
      const lastZ = R.pts[R.pts.length - 1][2];
      if (Math.abs(lastZ - z) > 1) R.pts.push([q[0], q[1], lastZ]);
      R.pts.push([q[0], q[1], z]);
      finish();
      return;
    }
    R.pts.push([q[0], q[1], o.z]);
  }
  /** A run started on a port takes its system and size: a pipe its nominal size (or the nearest made in the run's material),
   *  a duct its shape and sides. */
  function takeFromPort(port) {
    if (port.kind === 'pipe') {
      const P = R.pipe, sys = PIPE_SYSTEMS[port.system] ? port.system : P.system;
      const d = runDefaults('pipe', sys, port.nominal);
      Object.assign(P, { system: d.system, mat: d.mat, cls: d.cls });
      applyMaterial(P, port.mat);   // FX.1078: the port may name its own pipe material
      const sizes = sizesFor(P.mat, P.cls);
      P.size = sizes.includes(port.nominal) ? port.nominal : sizes.reduce((b, s) => (Math.abs((pipeSize(P.mat, P.cls, s)?.od || 0) * IN - port.size) < Math.abs((pipeSize(P.mat, P.cls, b)?.od || 0) * IN - port.size) ? s : b), sizes[0]);
      if (P.slopeAuto) P.slope = drainMinimum(P) || 0;
    } else {
      const D = R.duct;
      if (DUCT_SYSTEMS[port.system]) D.system = port.system;
      D.shape = port.shape || 'rect'; if (D.shape !== 'round') D.flex = false; D.w = port.size;   // a flexible duct drawn from a round neck stays flexible
       D.h = port.shape === 'round' ? port.size : port.h || port.size;
    }
    A.host.status(t('mep.port.took', { what: port.kind === 'pipe' ? (isSpecMaterial(R.pipe.mat) ? R.pipe.size : imperial() ? R.pipe.size + '"' : 'DN' + (pipeSize(R.pipe.mat, R.pipe.cls, R.pipe.size)?.dn ?? R.pipe.size)) : (R.duct.shape === 'round' ? 'Ø' + L(R.duct.w) : L(R.duct.w) + ' × ' + L(R.duct.h)), sys: systemLabel(port.kind, port.kind === 'pipe' ? R.pipe.system : R.duct.system) }));   // i18n-ignore: size marks
  }
  /** A run started on a connector takes its system and size: the pipe of the bar's material nearest at or above its DN, a round
   *  duct of its diameter. */
  function takeFrom(c) {
    if (c.domain === 'pipe') {
      const P = R.pipe;
      if (PIPE_SYSTEMS[c.system] && c.system !== P.system) { const d = runDefaults('pipe', c.system, undefined, stdFor(P.mat)); Object.assign(P, { system: d.system, mat: d.mat, cls: d.cls }); }
      applyMaterial(P, c.mat);   // FX.1078: a family connector may name its own pipe material
      // by nominal size (a table's keys are not in size order: "1", "2" come before "1/2")
      const sizes = sizesFor(P.mat, P.cls).map((s) => ({ s, p: pipeSize(P.mat, P.cls, s) })).filter((x) => x.p).map((x) => ({ ...x, dn: x.p.dn ?? x.p.nps * IN })).sort((a, b) => a.dn - b.dn);
      const pick = sizes.find((x) => x.dn >= c.size - 0.5) || sizes.at(-1);
      if (pick) P.size = pick.s;
      if (P.slopeAuto) P.slope = PIPE_SYSTEMS[P.system]?.drain ? drainMinimum(P) || 0 : 0;
    } else {
      const D = R.duct;
      if (DUCT_SYSTEMS[c.system]) D.system = c.system;
      D.shape = 'round'; D.w = D.h = Math.max(50, c.size);
    }
  }
  function finish() {
    const pts = R.pts.slice(), ends = R.ends;
    R.pts = []; R.ends = [null, null];
    toolHint();
    if (pts.length < 2) return;
    const kind = kindNow(), o = opts();
    const spec = kind === 'pipe'
      ? { storey: levelGuid(), kind, system: o.system, mat: o.mat, cls: o.cls, size: o.size, slope: o.slope, points: pts, ends, insulation: specOfMaterial(o.mat)?.insulation || 0 }   // 0.9.1: a spec's default insulation
      : { storey: levelGuid(), kind, system: o.system, shape: o.shape, flex: !!o.flex && o.shape === 'round', w: o.w, h: o.shape === 'round' ? o.w : o.h, flow: o.flow || 0, points: pts, ends };
    commit(placeRun(spec), { label: t(runWordKey(spec)), verb: t('model.verb.drew') });
  }

  // ---- what a level shows ----
  /** A run shows on this level when its height range meets the plan's view range (from the level up to its top). */
  function rangeHere() {
    const vr = A.viewRange?.() || {}, me = A.level(), above = A.levelAbove();
    const base = elevOf(A.S.level), top = vr.top > 0 ? vr.top : (above ? above.elevation - base : me?.height || 3000);
    return { lo: base + (vr.bottom || 0) - 1, hi: base + top + 1, hidden: vr.hiddenClasses || new Set() };
  }
  function visible(r) {
    if (!r.sec || !r.verts.length) return false;
    if (SY?.isolated && !SY.isolated(r.parts)) return false;   // MW.499: the Systems browser's Isolate
    const g = rangeHere();
    if ([...g.hidden].some((c) => c.toLowerCase() === (r.kind === 'pipe' ? 'ifcpipesegment' : 'ifcductsegment'))) return false;
    const e = elevOf(r.storey), zs = r.verts.map((v) => v[2] + e);
    return Math.max(...zs) >= g.lo && Math.min(...zs) <= g.hi;
  }
  /** A part's centre line as plan points (bends sampled). */
  function centre(p) {
    if (p.kind === 'bend') {
      const n = 12, out = [];
      for (let i = 0; i <= n; i++) { const a = p.th * i / n, c = Math.cos(a), s = Math.sin(a); out.push([p.center[0] + (-p.n[0] * c + p.d1[0] * s) * p.R, p.center[1] + (-p.n[1] * c + p.d1[1] * s) * p.R, p.center[2] + (-p.n[2] * c + p.d1[2] * s) * p.R]); }
      return out;
    }
    if (p.kind === 'tee') return runEnds(p);
    return [p.a, p.b];
  }
  const planLen = (pts) => { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return s; };
  /** Two lines either side of a plan polyline, half widths h0 → h1 along it; the closed outline too. */
  function sides(pts, h0, h1 = h0) {
    const P = pts.filter((q, i) => !i || Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) > 0.01);
    if (P.length < 2) return null;
    const tot = planLen(P);
    let run = 0;
    const left = [], right = [];
    for (let i = 0; i < P.length; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
      if (i) run += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      const h = h0 + (h1 - h0) * (tot ? run / tot : 0);
      left.push([P[i][0] + nx * h, P[i][1] + ny * h]); right.push([P[i][0] - nx * h, P[i][1] - ny * h]);
    }
    return { left, right, poly: [...left, ...right.slice().reverse()] };
  }
  const segs = (pts) => pts.slice(1).map((q, i) => [pts[i][0], pts[i][1], q[0], q[1]]);
  /** #1989: a change refused because a leg is too short says which leg and which fittings, in the display unit, and marks them on the
   *  plan in red (the leg, a square round each fitting) until the next change or tool; any other MEP refusal reads as its own words. */
  const commit = (op, meta) => {
    R.short = null;
    A.commit(op, { ...meta, onError: (e, why) => {
      if (e?.key === 'mep.err.short.at' && e.detail) {
        const d = e.detail;
        R.short = d;
        A.host.status(t(e.key, { ...e.fill, need: L(d.need), have: L(Math.max(0, d.have)) }), true);
        try { A.drawOverlay(); } catch { /* the plan is not open */ }
        return;
      }
      A.host.status(e?.key && /^mep\./.test(e.key) ? t(e.key, e.fill || {}) : why, true);
    } });
  };
  /** The red marks of R.short (#1989), as one plan symbol of the scene. */
  function shortMarks(sc) {
    const d = R.short, r = d && R.runs.find((x) => x.guid === d.run);
    if (!r || !visible(r)) return;
    const h = Math.max(60, (r.sec?.w || 100) * 0.6), box = (q) => [[q[0] - h, q[1] - h], [q[0] + h, q[1] - h], [q[0] + h, q[1] + h], [q[0] - h, q[1] + h]];
    const lines = [[d.a[0], d.a[1], d.b[0], d.b[1]]];
    for (const f of d.fits) { const b = box(f.at); for (let i = 0; i < 4; i++) lines.push([b[i][0], b[i][1], b[(i + 1) % 4][0], b[(i + 1) % 4][1]]); }
    sc.symbols.push({ key: -1989, lines, dashed: [], color: '--layer-red', lw: 3, mepShort: true });
  }
  function scene(sc) {
    const k = A.kb();
    R.fanUnit = 0;   // FX.1078: the marks of connectors take the mark size of this drawing's zoom
    shortMarks(sc);
    supportMarks(sc, { A, R, elevOf, visible, range: rangeHere(), color: (r) => systemColor(r.kind, r.system) || PIPE_SYSTEMS[r.system]?.token || '--ink' });   // FX.1406
    for (const r of R.runs) {
      if (!visible(r)) continue;
      const parts = partsOf(r), sec = r.sec;
      const single = sec.kind === 'pipe' && sec.od < SINGLE_UNDER;
      const half = (s) => (s.kind === 'pipe' ? s.od / 2 : s.w / 2);
      const color = systemColor(r.kind, r.system) || (r.kind === 'pipe' ? PIPE_SYSTEMS[r.system] : DUCT_SYSTEMS[r.system])?.token || '--ink';   // MW.499: a colour the system's record carries
      let longest = null;
      const g = rangeHere(), e0 = elevOf(r.storey);
      // MW.1002: the one label of a double fitting, beside it, square to its arms
      const doubleLabel = (p, key, hw) => { const off = hw + A.pv().pxToMm(14); (sc.rooms ||= []).push({ key, label: [t('mep.fit.' + doubleKey(p.form, r.system))], at: [p.at[0] - p.bd[1] * off, p.at[1] + p.bd[0] * off] }); };
      parts.forEach((p, i) => {
        const id = r.parts[i];
        if (id === undefined) return;
        const key = k + id, C = centre(p), pl = planLen(C);
        // only the parts this level's range reaches (a riser's upper legs belong to the level above)
        const zs = C.map((q) => q[2] + e0), z0 = Math.min(...zs), z1 = Math.max(...zs);
        if (z1 < g.lo || z0 > g.hi) return;
        const sym = { key, lines: [], thin: [], dashed: [], arcs: [], color };
        if (pl < 1) {
          // a riser: the section seen end-on, and a mark which way it goes
          const c = C[0], hw = Math.max(half(sec), 40);
          if (sec.round) sym.arcs.push({ c: [c[0], c[1]], r: hw, a0: 0, a1: Math.PI * 2 });
          else { const hh = sec.h / 2, ww = sec.w / 2; sym.lines.push([c[0] - ww, c[1] - hh, c[0] + ww, c[1] - hh], [c[0] + ww, c[1] - hh, c[0] + ww, c[1] + hh], [c[0] + ww, c[1] + hh, c[0] - ww, c[1] + hh], [c[0] - ww, c[1] + hh, c[0] - ww, c[1] - hh]); }
          sym.thin.push([c[0] - hw, c[1] - hw, c[0] + hw, c[1] + hw]);
          sym.box = [c[0] - hw, c[1] - hw, c[0] + hw, c[1] + hw];
          // UP when it leaves this level upward, DN when it goes down out of it; inside the level, the way it runs
          const up = z1 > g.hi ? true : z0 < g.lo ? false : (p.kind === 'segment' ? p.b[2] - p.a[2] : 0) > 0;
          (sc.rooms ||= []).push({ key, label: [t(up ? 'mep.rise.up' : 'mep.rise.down')], at: [c[0] + hw * 1.6, c[1] + hw * 1.6] });
          if (p.double) {   // MW.1002: a double fitting on a stack shows both arms and its name
            for (const [bd, mb, bs, o] of [[p.bd, p.mb, p.branchSec, p.at], [p.bd2, p.mb2, p.branchSec2, p.at2]]) {
              const e = [[o[0], o[1], o[2]], [o[0] + bd[0] * mb, o[1] + bd[1] * mb, o[2]]], S2 = single ? null : sides(e, half(bs));
              if (S2) sym.lines.push(...segs(S2.left), ...segs(S2.right), [S2.left.at(-1)[0], S2.left.at(-1)[1], S2.right.at(-1)[0], S2.right.at(-1)[1]]);
              else { sym.lines.push(...segs(e)); sym.thin.push(...tick(e[1], e)); }
            }
            doubleLabel(p, key, hw);
          }
          sc.symbols.push(sym);
          return;
        }
        if (p.kind === 'valve') {
          const a = p.a, b = p.b, n = [-p.d[1], p.d[0]], nl = Math.hypot(n[0], n[1]) || 1, hw = Math.max(half(sec) * 1.4, 60), ux = n[0] / nl * hw, uy = n[1] / nl * hw;
          sym.lines.push([a[0] + ux, a[1] + uy, b[0] - ux, b[1] - uy], [a[0] - ux, a[1] - uy, b[0] + ux, b[1] + uy], [a[0] + ux, a[1] + uy, a[0] - ux, a[1] - uy], [b[0] + ux, b[1] + uy, b[0] - ux, b[1] - uy]);
          const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          const vk = p.valve.kind;
          if (vk === 'ball') sym.arcs.push({ c: m, r: hw * 0.35, a0: 0, a1: Math.PI * 2 });
          if (vk === 'globe') sym.arcs.push({ c: m, r: hw * 0.25, a0: 0, a1: Math.PI * 2 });
          if (vk === 'check') sym.thin.push([m[0] - p.d[0] * hw, m[1] - p.d[1] * hw, m[0] + p.d[0] * hw, m[1] + p.d[1] * hw]);
          // 0.9.1: schematic marks of the other kinds — butterfly a bar across with a dot, balancing a circle with a tick, control an
          // actuator square off the body, strainer a leg at 45°, dampers a blade across the duct (fire: two), a family a box with its name
          if (vk === 'butterfly') { sym.lines.length = 0; sym.lines.push([m[0] + ux, m[1] + uy, m[0] - ux, m[1] - uy], [a[0], a[1], b[0], b[1]]); sym.arcs.push({ c: m, r: hw * 0.18, a0: 0, a1: Math.PI * 2 }); }
          if (vk === 'balancing') { sym.arcs.push({ c: m, r: hw * 0.3, a0: 0, a1: Math.PI * 2 }); sym.thin.push([m[0], m[1], m[0] + ux * 1.5, m[1] + uy * 1.5]); }
          if (vk === 'control') { const c2 = [m[0] + ux * 1.9, m[1] + uy * 1.9], q = hw * 0.45, dx = p.d[0] * q, dy = p.d[1] * q, vx = ux / hw * q, vy = uy / hw * q; sym.thin.push([m[0], m[1], m[0] + ux * 1.45, m[1] + uy * 1.45]); sym.lines.push([c2[0] - dx - vx, c2[1] - dy - vy, c2[0] + dx - vx, c2[1] + dy - vy], [c2[0] + dx - vx, c2[1] + dy - vy, c2[0] + dx + vx, c2[1] + dy + vy], [c2[0] + dx + vx, c2[1] + dy + vy, c2[0] - dx + vx, c2[1] - dy + vy], [c2[0] - dx + vx, c2[1] - dy + vy, c2[0] - dx - vx, c2[1] - dy - vy]); }
          // radiator valves: a thermostatic valve carries a sensor head (a circle on its stem), a lockshield a flat cap; both lettered
          if (vk === 'trv' || vk === 'lockshield') {
            const s2 = [m[0] + ux * 1.3, m[1] + uy * 1.3], dx = p.d[0] * hw * 0.35, dy = p.d[1] * hw * 0.35;
            sym.thin.push([m[0], m[1], s2[0], s2[1]]);
            if (vk === 'trv') sym.arcs.push({ c: [m[0] + ux * 1.65, m[1] + uy * 1.65], r: hw * 0.35, a0: 0, a1: Math.PI * 2 });
            else sym.lines.push([s2[0] - dx, s2[1] - dy, s2[0] + dx, s2[1] + dy]);
            (sc.rooms ||= []).push({ key, label: [t('mep.valve.abbr.' + vk)], at: [m[0] + ux * 2.7, m[1] + uy * 2.7] });
          }
          if (vk === 'strainer') { sym.lines.length = 0; sym.lines.push([a[0] + ux * 0.6, a[1] + uy * 0.6, b[0] + ux * 0.6, b[1] + uy * 0.6], [a[0] - ux * 0.6, a[1] - uy * 0.6, b[0] - ux * 0.6, b[1] - uy * 0.6], [a[0] + ux * 0.6, a[1] + uy * 0.6, a[0] - ux * 0.6, a[1] - uy * 0.6], [b[0] + ux * 0.6, b[1] + uy * 0.6, b[0] - ux * 0.6, b[1] - uy * 0.6], [m[0], m[1], m[0] + p.d[0] * hw + ux * 1.4, m[1] + p.d[1] * hw + uy * 1.4]); }
          if (vk === 'damper-volume' || vk === 'damper-fire' || vk === OEM_KIND) {
            const hx = n[0] / nl * half(sec), hy = n[1] / nl * half(sec);
            sym.lines.length = 0;
            sym.lines.push([a[0] + ux, a[1] + uy, b[0] + ux, b[1] + uy], [a[0] - ux, a[1] - uy, b[0] - ux, b[1] - uy], [a[0] + ux, a[1] + uy, a[0] - ux, a[1] - uy], [b[0] + ux, b[1] + uy, b[0] - ux, b[1] - uy]);
            if (vk === OEM_KIND) sym.thin.push([a[0] + ux, a[1] + uy, b[0] - ux, b[1] - uy], [a[0] - ux, a[1] - uy, b[0] + ux, b[1] + uy]);
            else { sym.lines.push([a[0] + hx, a[1] + hy, b[0] - hx, b[1] - hy]); if (vk === 'damper-fire') sym.lines.push([a[0] - hx, a[1] - hy, b[0] + hx, b[1] + hy]); }
            (sc.rooms ||= []).push({ key, label: [vk === OEM_KIND ? valveName(p.valve) : t('mep.valve.abbr.' + vk)], at: [m[0] + ux * 1.8, m[1] + uy * 1.8] });
          }
          sym.poly = [[a[0] + ux, a[1] + uy], [b[0] + ux, b[1] + uy], [b[0] - ux, b[1] - uy], [a[0] - ux, a[1] - uy]];
          sc.symbols.push(sym);
          return;
        }
        const extra = [];
        if (p.kind === 'tee' && !p.face) extra.push([[p.at[0], p.at[1], p.at[2]], [p.at[0] + p.bd[0] * p.mb, p.at[1] + p.bd[1] * p.mb, p.at[2]]]);
        if (p.face) {   // MW.1052: a tap on a face: the branch's outline on the duct (circle, or its rectangle turned to the host) and a thin mark: a cross for down, a dot for up
          const bs = p.branchSec, wx = p.wd, dx = p.d, c = p.at;
          const pt = (u, v) => [c[0] + wx[0] * u + dx[0] * v, c[1] + wx[1] * u + dx[1] * v];
          const ring = bs.round ? Array.from({ length: 24 }, (_, i) => pt(Math.cos(i * Math.PI / 12) * bs.w / 2, Math.sin(i * Math.PI / 12) * bs.w / 2)) : [pt(-bs.w / 2, -bs.h / 2), pt(bs.w / 2, -bs.h / 2), pt(bs.w / 2, bs.h / 2), pt(-bs.w / 2, bs.h / 2)];
          const ln = (q, r2) => [q[0], q[1], r2[0], r2[1]];
          for (let i = 0; i < ring.length; i++) sym.lines.push(ln(ring[i], ring[(i + 1) % ring.length]));
          const k = Math.min(bs.w, bs.h) * 0.3;
          if (p.face === 'bottom') sym.thin.push(ln(pt(-k, -k), pt(k, k)), ln(pt(-k, k), pt(k, -k)));
          else { const e = Math.min(bs.w, bs.h) * 0.06; sym.thin.push(ln(pt(-e, -e), pt(e, -e)), ln(pt(e, -e), pt(e, e)), ln(pt(e, e), pt(-e, e)), ln(pt(-e, e), pt(-e, -e))); }
        }
        if (p.double) extra.push([[p.at2[0], p.at2[1], p.at2[2]], [p.at2[0] + p.bd2[0] * p.mb2, p.at2[1] + p.bd2[1] * p.mb2, p.at2[2]]]);   // MW.1002: the second arm
        if (single) {
          sym.lines.push(...segs(C), ...extra.flatMap(segs));
          if (p.kind === 'reducer') { const m = [(p.a[0] + p.b[0]) / 2, (p.a[1] + p.b[1]) / 2], n = [-p.d[1], p.d[0]], s = 40; sym.thin.push([p.a[0] + n[0] * s, p.a[1] + n[1] * s, m[0], m[1]], [p.a[0] - n[0] * s, p.a[1] - n[1] * s, m[0], m[1]]); }
          if (p.kind === 'tee' || p.kind === 'bend') for (const q of [C[0], C[C.length - 1]]) sym.thin.push(...tick(q, C));
          sym.poly = C.map((q) => [q[0], q[1]]);
        } else {
          const h0 = p.kind === 'reducer' ? half(p.from) : half(sec), h1 = p.kind === 'reducer' ? half(p.to) : h0;
          const S = sides(C, h0, h1);
          if (!S) return;
          sym.lines.push(...segs(S.left), ...segs(S.right));
          if (p.kind !== 'segment') sym.thin.push([S.left[0][0], S.left[0][1], S.right[0][0], S.right[0][1]], [S.left.at(-1)[0], S.left.at(-1)[1], S.right.at(-1)[0], S.right.at(-1)[1]]);
          for (const [i, e] of extra.entries()) { const S2 = sides(e, half(i ? p.branchSec2 : p.branchSec)); if (S2) sym.lines.push(...segs(S2.left), ...segs(S2.right), [S2.left.at(-1)[0], S2.left.at(-1)[1], S2.right.at(-1)[0], S2.right.at(-1)[1]]); }
          sym.poly = S.poly;
        }
        if (p.double) doubleLabel(p, key, half(sec));
        // MW.1587: the return pipe of a heating or chilled water system is drawn dashed
        if (r.leg === 'return' && (r.system === 'hhw' || r.system === 'chw')) { sym.dashed.push(...sym.lines, ...sym.thin); sym.lines = []; sym.thin = []; }
        sc.symbols.push(sym);
        if (p.kind === 'segment' && (!longest || pl > longest.l)) longest = { l: pl, p, key };
      });
      // the run's label: size and system, and a drain's fall
      if (longest && longest.l > 300) {
        const p = longest.p, m = [(p.a[0] + p.b[0]) / 2, (p.a[1] + p.b[1]) / 2], n = [-p.d[1], p.d[0]], nl = Math.hypot(n[0], n[1]) || 1, off = Math.max(half(sec), 40) + A.pv().pxToMm(10);
        const lines = [sizeLabel(sec) + ' ' + (SYSTEM_LOOK.get(r.kind + ':' + r.system)?.name || t('mep.abbr.' + r.system))];   // MW.499: a renamed system's own name
        if (r.slope > 0) lines.push(t('mep.fall', { slope: fmtSlope(r.slope, A.units()) }));
        (sc.rooms ||= []).push({ key: longest.key, label: lines, at: [m[0] + n[0] / nl * off, m[1] + n[1] / nl * off] });
        // the fall's arrow along the flow
        if (r.slope > 0) { const s = Math.min(600, longest.l / 4), d = [p.d[0], p.d[1]], dl = Math.hypot(d[0], d[1]) || 1, ux = d[0] / dl, uy = d[1] / dl, q = [m[0] - n[0] / nl * off, m[1] - n[1] / nl * off];
          sc.symbols.push({ key: longest.key, lines: [], thin: [[q[0] - ux * s / 2, q[1] - uy * s / 2, q[0] + ux * s / 2, q[1] + uy * s / 2], [q[0] + ux * s / 2, q[1] + uy * s / 2, q[0] + ux * s / 4 - uy * s / 8, q[1] + uy * s / 4 + ux * s / 8], [q[0] + ux * s / 2, q[1] + uy * s / 2, q[0] + ux * s / 4 + uy * s / 8, q[1] + uy * s / 4 - ux * s / 8]], color }); }
      }
    }
  }
  /** A fitting's end marks on a single-line pipe (a short line across). */
  function tick(q, C) {
    const i = q === C[0] ? 0 : C.length - 1, j = i ? i - 1 : 1;
    const dx = C[i][0] - C[j][0], dy = C[i][1] - C[j][1], l = Math.hypot(dx, dy) || 1, s = 45;
    return [[q[0] - dy / l * s, q[1] + dx / l * s, q[0] + dy / l * s, q[1] - dx / l * s]];
  }

  // ---- option rows ----
  const fill = (sel, list, value) => { if (!sel) return; const have = [...sel.options].map((o) => o.value).join('|'); if (have !== list.map((x) => x[0]).join('|')) sel.replaceChildren(...list.map(([v, l]) => el('option', { value: v }, l))); if (document.activeElement !== sel) sel.value = value; };
  const sysList = (kind) => Object.keys(kind === 'pipe' ? PIPE_SYSTEMS : DUCT_SYSTEMS).map((k) => [k, systemLabel(kind, k)]);
  /** A size as people name it: DN for the Brazilian tables (PVC soldável with its inch reference size), else inches or DN. */
  const sizeName = (mat, cls, s) => { const p = pipeSize(mat, cls, s); return p?.metric ? p.label + (p.ref ? ' (' + p.ref + '")' : '') : imperial() ? s + '"' : 'DN' + (p?.dn ?? s); };   // i18n-ignore: size marks
  const pipeSizes = (o) => sizesFor(o.mat, o.cls).map((s) => [s, sizeName(o.mat, o.cls, s)]);
  /** The model's plumbing standard in force (read on every refresh, so Undo, Live edits and opening another file follow). */
  function syncStandard() {
    if (!A.ed()) return;
    let v = null;
    try { v = readModelStandard(W()); } catch (e) { v = null; }
    try { R.designFall = readDesignFall(W()); } catch (e) { R.designFall = null; }   // MW.1240
    if (v !== projectStandard()) { setProjectStandard(v); useStandard(v); }
  }
  /** The bar's pipe starts again from the standard's usual material for its system (nothing is touched while a run is half drawn). */
  function useStandard(v) {
    if (!v || R.pts.length) return;
    const d = runDefaults('pipe', R.pipe.system, undefined, v);
    Object.assign(R.pipe, { system: d.system, mat: d.mat, cls: d.cls, size: d.size });
    if (R.pipe.slopeAuto) R.pipe.slope = d.slope;
  }
  function bindRows() {
    const root = A.root, q = (s) => root.querySelector(s);
    const P = R.pipe, D = R.duct;
    if (q('[data-mep-sys]') && !q('[data-mep-sys]').dataset.bound) {
      q('[data-mep-sys]').dataset.bound = '1';
      const len = (sel, fn) => { const i = q(sel); i?.addEventListener('change', () => { const mm = parseLen(i.value, A.units()); if (Number.isFinite(mm)) fn(mm); else A.host.status(lenWhy(t), true); bindRows(); A.drawOverlay(); }); i?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); i.dispatchEvent(new Event('change')); } }); };
      // another system: its usual material under the standard of the material in use (PVC esgoto after PVC soldável)
      q('[data-mep-sys]').addEventListener('change', (e) => { const d = runDefaults('pipe', e.target.value, undefined, stdFor(P.mat)); Object.assign(P, { system: d.system, mat: d.mat, cls: d.cls, size: d.size }); if (P.slopeAuto) P.slope = d.slope; bindRows(); });
      // 0.8 SU.955: the model's plumbing standard; new runs start under it (runs already drawn keep theirs)
      q('[data-mep-std]')?.addEventListener('change', (e) => {
        const v = PLUMBING_STANDARDS.includes(e.target.value) ? e.target.value : null;
        A.commit(saveModelStandard(v), { label: t('mep.std.title'), verb: t('model.verb.changed') });
        setProjectStandard(v); useStandard(v); bindRows();
        A.host.status(t(v ? 'mep.std.done' : 'mep.std.cleared', { std: v ? t('mep.std.' + v) : '' }));
      });
      // MW.1240: the model's design fall for drains, in percent; empty = none
      q('[data-mep-designfall]')?.addEventListener('change', (e) => {
        const raw = e.target.value.trim(), v = raw ? okDesignFall(raw) : null;
        // the box still has the focus after Enter, so what stands in it is written here, not by bindRows
        if (raw && v === null) { e.target.value = R.designFall == null ? '' : String(R.designFall); A.host.status(t('mep.designfall.err'), true); return; }
        if (v !== (R.designFall ?? null)) {
          A.commit(saveDesignFall(v), { label: t('mep.designfall'), verb: t('model.verb.changed') });
          R.designFall = v;
          A.host.status(v === null ? t('mep.designfall.cleared') : t('mep.designfall.done', { v }));
        }
        e.target.value = v === null ? '' : String(v);
        bindRows();
      });
      q('[data-mep-mat]')?.addEventListener('change', (e) => { P.mat = e.target.value; P.cls = DEFAULT_CLASS[P.mat]; const s = sizesFor(P.mat, P.cls); if (!s.includes(P.size)) P.size = s[Math.min(s.length - 1, Math.floor(s.length / 3))]; autoSlope(); bindRows(); });
      q('[data-mep-cls]')?.addEventListener('change', (e) => { P.cls = e.target.value; const s = sizesFor(P.mat, P.cls); if (!s.includes(P.size)) P.size = s[0]; bindRows(); });
      q('[data-mep-size]')?.addEventListener('change', (e) => { P.size = e.target.value; autoSlope(); bindRows(); });
      // a new height while drawing: a riser at the last point
      const riser = (o, mm) => { if (R.pts.length && Math.abs(R.pts[R.pts.length - 1][2] - mm) > 1) { const l = R.pts[R.pts.length - 1]; R.pts.push([l[0], l[1], mm]); } o.z = mm; };
      len('[data-mep-z]', (mm) => riser(P, mm));
      q('[data-mep-slope]')?.addEventListener('change', (e) => { const v = parseSlope(e.target.value); if (Number.isFinite(v) && v >= 0 && v < 0.2) { P.slope = v; P.slopeAuto = false; } else A.host.status(t('mep.err.slope'), true); bindRows(); });
      q('[data-mep-dsys]')?.addEventListener('change', (e) => { setDuctSystem(e.target.value); bindRows(); if (A.S.tool === 'duct') toolHint(!!R.pts.length); });
      q('[data-mep-shape]')?.addEventListener('change', (e) => { Object.assign(D, ductTypeFields(e.target.value)); if (D.shape === 'oval' && !(D.w > D.h)) D.w = D.h * 2; bindRows(); });
      len('[data-mep-w]', (mm) => { if (mm >= 50) D.w = mm; });
      len('[data-mep-h]', (mm) => { if (mm >= 50) D.h = mm; });
      len('[data-mep-dz]', (mm) => riser(D, mm));
      const num = (sel, fn) => q(sel)?.addEventListener('change', (e) => { const v = Number(String(e.target.value).replace(',', '.')); if (Number.isFinite(v) && v >= 0) fn(v); else A.host.status(t('mep.err.number'), true); bindRows(); });
      num('[data-mep-flow]', (v) => { D.flow = v; });
      num('[data-mep-rate]', (v) => { D.rate = v; });
      q('[data-mep-sizeit]')?.addEventListener('click', () => sizeDuct());
      mountPcf(A, { q, getRuns: () => R.runs, levelGuid, t });
      q('[data-mep-valve]')?.addEventListener('change', (e) => { R.valve = e.target.value; });
    }
    fill(q('[data-mep-std]'), [['', t('mep.std.none')], ...PLUMBING_STANDARDS.map((v) => [v, t('mep.std.' + v)])], projectStandard() || '');
    fill(q('[data-mep-sys]'), sysList('pipe'), P.system);
    const df = q('[data-mep-designfall]'); if (df && document.activeElement !== df) df.value = R.designFall == null ? '' : String(R.designFall);   // MW.1240
    // 0.9.1 #1499: a spec that left the model (Undo, another file) takes the bar back to the system's usual pipe
    if (isSpecMaterial(P.mat) && !MATERIALS.includes(P.mat)) { const d0 = runDefaults('pipe', P.system); Object.assign(P, { mat: d0.mat, cls: d0.cls, size: d0.size }); }
    fill(q('[data-mep-mat]'), MATERIALS.map((m) => [m, matLabel(m)]), P.mat);
    fill(q('[data-mep-cls]'), (CLASSES[P.mat] || ['']).map((c) => [c, clsLabel(P.mat, c)]), P.cls);
    const clsRow = q('[data-mep-cls]')?.closest('label'); if (clsRow) clsRow.hidden = isSpecMaterial(P.mat);   // a spec has no classes: its sizes are the whole list
    fill(q('[data-mep-size]'), pipeSizes(P), P.size);
    fill(q('[data-mep-dsys]'), sysList('duct'), D.system);
    syncTray();
    fill(q('[data-mep-shape]'), DUCT_TYPES.map((s) => [s, t('mep.shape.' + s)]), ductTypeOf(D));
    if (String(R.valve).startsWith('oem:') && !familyById(R.valve.slice(4))) R.valve = 'gate';
    fill(q('[data-mep-valve]'), valveChoices(), R.valve);
    const set = (sel, v) => { const i = q(sel); if (i && document.activeElement !== i) i.value = v; };
    set('[data-mep-z]', L(P.z)); set('[data-mep-slope]', fmtSlope(P.slope, A.units()));
    set('[data-mep-w]', L(D.w)); set('[data-mep-h]', L(D.h)); set('[data-mep-dz]', L(D.z));
    set('[data-mep-flow]', D.flow ? String(D.flow) : ''); set('[data-mep-rate]', D.rate ? String(D.rate) : '');
    const hRow = q('[data-mep-h]'); if (hRow) hRow.closest('label').hidden = D.shape === 'round';
    const fu = q('[data-mep-flowunit]'); if (fu) fu.textContent = t(imperial() ? 'mep.unit.cfm' : 'mep.unit.ls');
    const ru = q('[data-mep-rateunit]'); if (ru) ru.textContent = t(imperial() ? 'mep.unit.inwg' : 'mep.unit.pam');
    const pc = q('[data-mep-piece]'); if (pc && (!pc.value || pc.dataset.unit !== A.units())) { pc.value = L(DUCT_PIECE_DEFAULT); pc.dataset.unit = A.units(); }   // GH.3-A: follows the display unit
  }
  /** The kind of run the Valve tool's choice goes on (a family: the kind of its two ports). */
  function valveRunKind() { const v = valvePick(); return v.kind === OEM_KIND ? (inlineFrame(familyById(v.fam)).kind || 'pipe') : INLINE[v.kind]?.on || 'pipe'; }
  function autoSlope() { const P = R.pipe; if (P.slopeAuto) P.slope = PIPE_SYSTEMS[P.system]?.drain ? drainMinimum(P) || 0 : 0; }
  function sizeDuct() {
    const D = R.duct;
    const rate = D.rate || (imperial() ? 0.08 : 0.8);
    const s = ductForFlow({ q: D.flow, rate, flex: !!D.flex, shape: D.shape, h: D.shape === 'round' ? null : D.h, u: imperial() ? 'in' : 'mm' });
    if (!s) { A.host.status(t('mep.err.sizeit'), true); return; }
    D.w = s.w; if (D.shape !== 'round') D.h = s.h; D.rate = rate;
    A.host.status(t('mep.sized', { size: D.shape === 'round' ? L(s.w) : L(s.w) + ' × ' + L(s.h), v: s.v.toFixed(imperial() ? 0 : 1) + ' ' + t(imperial() ? 'mep.unit.fpm' : 'mep.unit.ms') }) + (s.note === 'aspect' ? ' ' + t('mep.aspect') : ''));
    bindRows();
  }

  // ---- picking, Properties, Delete ----
  const runOfKey = (key) => { const k = A.kb(); return R.runs.find((r) => r.parts.some((p) => k + p === key)) || null; };
  const partKeys = (guid) => () => { read(); const r = R.runs.find((x) => x.guid === guid); return r ? r.parts.map((p) => A.kb() + p) : []; };
  function props(items, kit) {
    const F = kit.len || L;   // 0.13 MU.3: the picked element's own units
    if (items.length !== 1) return null;
    const r = R.runs.find((x) => x.guid === items[0].guid);
    if (!r) return null;
    const meta = { label: t(runWordKey(r)), verb: t('model.verb.changed'), reselect: partKeys(r.guid) };
    const run = (ch) => commit(ch.slopeChange ? setRunSlope(r.guid, ch.slopeChange) : changeRun(r.guid, ch), meta);
    kit.field(t('mep.system'), kit.select(sysList(r.kind), r.system, 'data-mp-mepsys', (v) => run(r.kind === 'pipe' ? { system: v, slope: r.slope || (PIPE_SYSTEMS[v]?.drain ? drainMinimum({ ...r, system: v }) || 0 : 0) } : { system: v })));
    // MW.1587: the flow or the return pipe of a heating or chilled water system (empty: the calculation works it out)
    if (r.kind === 'pipe' && (r.system === 'hhw' || r.system === 'chw')) kit.field(HT('hyd.col.leg'), kit.select([['', HT('hyd.from.none')], ['flow', HT('hyd.leg.flow')], ['return', HT('hyd.leg.return')]], r.leg || '', 'data-mp-mepleg', (v) => run({ leg: v })));
    if (r.kind === 'pipe') {
      // a material's nearest size by outside diameter when the run changes table or spec (0.9.1: specs name their sizes their own way)
      const nearSize = (v, c) => { const s = sizesFor(v, c); if (s.includes(r.size)) return r.size; const od = r.sec?.od || 0; return s.reduce((b, z) => (Math.abs((pipeSize(v, c, z)?.od || 0) * IN - od) < Math.abs((pipeSize(v, c, b)?.od || 0) * IN - od) ? z : b), s[0]); };
      kit.field(t('mep.material'), kit.select(MATERIALS.map((m) => [m, matLabel(m)]), r.mat, 'data-mp-mepmat', (v) => { const c = DEFAULT_CLASS[v]; run({ mat: v, cls: c, size: nearSize(v, c), ...(specOfMaterial(v)?.insulation && !r.insulation ? { insulation: specOfMaterial(v).insulation } : {}) }); }));
      const rsp = specOfMaterial(r.mat);
      if (!isSpecMaterial(r.mat)) kit.field(t('mep.class'), kit.select(CLASSES[r.mat].map((c) => [c, t('mep.cls.' + r.mat, { c })]), r.cls, 'data-mp-mepcls', (v) => { const s = sizesFor(r.mat, v); run({ cls: v, size: s.includes(r.size) ? r.size : s[0] }); }));
      else if (rsp) kit.rows.push(el('dt', {}, t('mep.spec.one')), el('dd', { className: 'bc-muted', 'data-mp-mepspec': '' }, [rsp.standard, rsp.material, t('mep.spec.joint.' + rsp.joint)].filter(Boolean).join(' · ') + ' · ' + t('mep.spec.wall', { od: r.sec ? Math.round(r.sec.od * 100) / 100 : '', wall: r.sec ? Math.round(r.sec.wall * 100) / 100 : '', id: r.sec ? Math.round(r.sec.id * 100) / 100 : '' }) + (rsp.check ? ' ' + t('mep.spec.check.short') : '')));
      kit.field(t('mep.size'), kit.select(pipeSizes(r), r.size, 'data-mp-mepsize', (v) => run({ size: v })));
      const sl = el('input', { type: 'text', className: 'bc-input bc-num', value: fmtSlope(r.slope, A.units()), 'data-mp-mepslope': '', size: 8 });
      sl.addEventListener('change', () => { const v = parseSlope(sl.value); if (Number.isFinite(v) && v >= 0 && v < 0.2) run({ slopeChange: { slope: v, from: R.slopeFrom || 'first' } }); else { A.host.status(t('mep.err.slope'), true); sl.value = fmtSlope(r.slope, A.units()); } });
      kit.field(t('mep.slope'), sl);
      const min = drainMinimum(r);
      if (min !== null) kit.rows.push(el('dt', {}, ''), el('dd', { className: r.slope + 1e-9 < min ? 'bc-input-err' : 'bc-muted', 'data-mp-mepmin': '' }, t(r.slope + 1e-9 < min ? 'mep.slope.under' : 'mep.slope.min', { min: fmtSlope(min, A.units()) })));
      // MW.1240: the fall as modeled, the model's design fall and the code minimum on one line
      const design = hasDesignFall(r) ? R.designFall ?? null : null;
      if (PIPE_SYSTEMS[r.system]?.drain && (min !== null || design !== null)) kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-muted', 'data-mp-mepfallline': '' }, [t('mep.fallline.fall', { slope: fmtSlope(r.slope, A.units()) }), design === null ? '' : t('mep.fallline.design', { slope: fmtSlope(design / 100, A.units()) }), min === null ? '' : t('mep.fallline.min', { slope: fmtSlope(min, A.units()) })].filter(Boolean).join(' · ')));
      joinRows(r, kit, run);
      if (r.system === 'san') drainRows(r, kit, run);
    } else {
      kit.field(t('mep.shape'), kit.select(DUCT_TYPES.map((s) => [s, t('mep.shape.' + s)]), ductTypeOf(r), 'data-mp-mepshape', (v) => { const f = ductTypeFields(v); run({ ...f, h: f.shape === 'round' ? r.w : (f.shape === 'oval' && !(r.w > r.h) ? r.w / 2 : r.h) }); }));
      kit.field(t(r.shape === 'round' ? 'mep.diameter' : 'mep.width'), kit.lenInput(r.w, 'data-mp-mepw', (mm) => run({ w: mm, ...(r.shape === 'round' ? { h: mm } : {}) }), { min: 50 }));
      if (r.shape !== 'round') kit.field(t('mep.height'), kit.lenInput(r.h, 'data-mp-meph', (mm) => run({ h: mm }), { min: 50 }));
      const fl = el('input', { type: 'text', className: 'bc-input bc-num', value: r.flow ? String(r.flow) : '', 'data-mp-mepflow': '', size: 7 });
      fl.addEventListener('change', () => { const v = Number(fl.value.replace(',', '.')); if (Number.isFinite(v) && v >= 0) run({ flow: v }); else { A.host.status(t('mep.err.number'), true); fl.value = r.flow ? String(r.flow) : ''; } });
      kit.field(t('mep.flow', { unit: t(imperial() ? 'mep.unit.cfm' : 'mep.unit.ls') }), fl);
      const loss = ductLoss(r, imperial() ? 'in' : 'mm');
      if (loss) kit.rows.push(el('dt', {}, t('mep.loss')), el('dd', { 'data-mp-meploss': '' }, t('mep.losstext', { v: loss.V.toFixed(imperial() ? 0 : 1) + ' ' + t(imperial() ? 'mep.unit.fpm' : 'mep.unit.ms'), rate: loss.rate.toFixed(imperial() ? 3 : 2) + ' ' + t(imperial() ? 'mep.unit.inwg' : 'mep.unit.pam') })));
    }
    slopeRows(r, kit, run);
    // MW.1239: an end that drains through an air gap is meant to be open
    if (canBeIndirect(r)) {
      kit.field(t('mep.indirect'), kit.select([['', t('mep.indirect.none')], ['first', t('mep.slopefrom.first')], ['second', t('mep.slopefrom.last')], ['both', t('mep.indirect.both')]], r.indirect, 'data-mp-mepindirect', (v) => run({ indirect: v })));
      kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-sub', 'data-mp-mepindirectnote': '' }, t('mep.indirect.note')));
    }
    // MW.1240: a declared change of pipe material on drain, vent and storm runs
    if (canChangeMaterial(r)) {
      kit.field(t('mep.matchange'), kit.select([['', t('mep.matchange.none')], ['first', t('mep.slopefrom.first')], ['second', t('mep.slopefrom.last')], ['both', t('mep.matchange.both')]], r.matChange, 'data-mp-mepmatchange', (v) => run({ matChange: v })));
      const cp = el('input', { type: 'text', className: 'bc-input', value: r.coupling, maxLength: 80, size: 24, 'data-mp-mepcoupling': '' });
      cp.addEventListener('change', () => { const v = okCoupling(cp.value); cp.value = v; if (v !== r.coupling) run({ coupling: v }); });
      kit.field(t('mep.coupling'), cp);
    }
    // 0.7 LC.9: insulation thickness — the clearance the structure checks keep (nothing is drawn for it)
    kit.field(t('mep.insulation'), kit.lenInput(r.insulation || 0, 'data-mp-mepins', (mm) => run({ insulation: Math.max(0, mm) }), { allowZero: true }));
    // height: the whole run up or down (its first point's height)
    const z0 = r.points[0][2];
    kit.field(t('mep.z'), kit.lenInput(z0, 'data-mp-mepz', (mm) => run({ points: r.points.map((q) => [q[0], q[1], q[2] + (mm - z0)]) }), { any: true }));
    kit.rows.push(el('dt', {}, t('mep.length')), el('dd', { 'data-mp-meplen': '' }, F(runLength(r)) + ' · ' + t('mep.parts', { n: r.parts.length })));
    if (r.kind === 'duct' && r.flex) {   // the longest flexible duct this model allows (mep/flex.js): said here and in Check connections
      const max = flexMax(W());
      kit.field(t('mep.flexmax'), kit.lenInput(max, 'data-mp-mepflexmax', (mm) => commit(saveFlexMax(mm), { ...meta, label: t('mep.flexmax') }), { allowZero: true }));
      if (max > 0 && runLength(r) > max + 0.5) kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-input-err', role: 'alert', 'data-mp-mepflexlong': '' }, t('mep.flexlong', { len: F(runLength(r)), max: F(max) })));
      else kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-sub' }, t('mep.flexmax.basis')));
    }
    if (r.kind === 'pipe' && r.system !== 'san' && r.flow >= 0) {
      const fb = el('input', { type: 'text', className: 'bc-input bc-num', value: r.flow ? String(r.flow) : '', 'data-mp-mepgpm': '', size: 6 });
      const go = kit.button(t('mep.sizeit'), 'data-mp-mepsizeit', () => {
        const q = Number(fb.value.replace(',', '.'));
        // the Brazilian tables keep the water at or under 3 m/s (NBR 5626); the others at 8 ft/s, 5 ft/s for hot water
        const hot = r.system === 'hw' || r.system === 'hwr', br = standardOf(r.mat) === 'br';
        const vmax = br ? (imperial() ? BR_MAX_VELOCITY / 0.3048 : BR_MAX_VELOCITY) : imperial() ? (hot ? 5 : 8) : (hot ? 1.5 : 2.4);
        const v = PIPE_SYSTEMS[r.system]?.drain ? null : pipeForFlow(r.mat, r.cls, q, vmax, imperial() ? 'in' : 'mm');
        if (!v) { A.host.status(t(PIPE_SYSTEMS[r.system]?.drain ? 'mep.err.drainsize' : 'mep.err.sizeit'), true); return; }
        A.host.status(t('mep.pipesized', { size: sizeName(r.mat, r.cls, v.size), v: v.v.toFixed(1) + ' ' + t(imperial() ? 'mep.unit.fps' : 'mep.unit.ms') }));
        run({ size: v.size, flow: q });
      });
      kit.field(t('mep.flow', { unit: t(imperial() ? 'mep.unit.gpm' : 'mep.unit.ls') }), fb, go);
    }
    r.valves.forEach((v, i) => {
      // 0.12 SU.1813: Replace with another kind or a manufacturer's family at the same place (a generic valve → the real product)
      const asPick = (k) => (String(k).startsWith('oem:') ? { kind: OEM_KIND, fam: k.slice(4) } : { kind: k });
      const repl = el('select', { className: 'bc-mb-select field-cc', 'data-mp-mepreplacevalve': String(i), 'aria-label': t('mep.valve.replace') }, el('option', { value: '' }, t('mep.valve.replace')),
        ...valveChoices().filter(([k]) => { const vv = asPick(k); return inlineFits(r, vv) && !(vv.kind === v.kind && (vv.fam || '') === (v.fam || '')); }).map(([k, label]) => el('option', { value: k }, label)));
      repl.addEventListener('change', () => {
        if (!repl.value) return;
        const vv = asPick(repl.value), fam2 = vv.kind === OEM_KIND ? familyById(vv.fam) : null, fit2 = fam2 && r.sec ? sizeFits(fam2, r.sec) : null;
        commit(replaceValve(r.guid, i, vv.kind, vv.fam), { ...meta, label: t('mep.valve.replace') });
        A.host.status(fit2 && !fit2.ok ? t('mep.oem.warn.size', { name: fam2.name, have: fit2.nominal || fit2.have, want: sizeLabel(r.sec) }) : t('mep.valve.replaced', { from: valveName(v), to: valveName(vv) }), !!(fit2 && !fit2.ok));
      });
      kit.field(t('mep.valve.at', { kind: valveName(v), at: F(v.s) }), kit.button(t('mep.valve.del'), 'data-mp-mepdelvalve', () => commit(removeValve(r.guid, i), meta)), repl);
      // s-3355: slide it along the pipe (the pipe on one side gets shorter, on the other longer)
      const pos = kit.lenInput(v.s, 'data-mp-mepvalveat', (mm) => commit(moveValve(r.guid, i, mm), meta), { min: 1 });
      pos.setAttribute('aria-label', valveName(v) + ': ' + t('mep.valve.movefrom'));
      kit.field(t('mep.valve.movefrom'), pos);
      // MW.1247: what a duct's part loses: a coefficient (the usual one stands in the box as a hint) or a typed pressure, which wins
      if (r.kind === 'duct') {
        const imp = imperial(), usual = DAMPER_K[v.kind], who = valveName(v);
        const box = (key, shown, hint, label, read) => {
          const i2 = el('input', { type: 'text', inputMode: 'decimal', className: 'bc-input bc-num', size: 7, value: shown, placeholder: hint, ['data-mp-mep' + key]: String(i), 'aria-label': who + ': ' + label });
          i2.addEventListener('change', () => {
            const text = i2.value.trim(), n = text === '' ? null : read(text);
            if (n !== null && !(Number.isFinite(n) && n >= 0)) { A.host.status(t('mep.err.number'), true); i2.value = shown; return; }
            commit(setInlineLoss(r.guid, i, n === null ? {} : { [key === 'lossk' ? 'lossK' : 'lossPa']: n }), meta);
          });
          kit.field(label, i2);
        };
        box('lossk', v.lossK === undefined ? '' : String(v.lossK), usual === undefined ? t('mep.inl.nok') : String(usual), t('mep.inl.k'), (s) => Number(s.replace(',', '.')));
        box('losspa', v.lossPa === undefined ? '' : CU.field('airpressure', v.lossPa, imp), '', t('mep.inl.pa', { unit: CU.mark('airpressure', imp) }), (s) => CU.read('airpressure', s, imp));
      }
      // 0.9.1 #1499: a family is drawn at its own size, never stretched; said here when its ports are not the run's size
      const fam = v.kind === OEM_KIND ? familyById(v.fam) : null, fit = fam && r.sec ? sizeFits(fam, r.sec) : null;
      if (fit && !fit.ok) kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-input-err', 'data-mp-mepfamsize': '' }, t('mep.oem.warn.size', { name: fam.name, have: fit.nominal || fit.have, want: sizeLabel(r.sec) })));
      else if (v.kind !== OEM_KIND) kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-sub' }, t('mep.valve.schematic')));
    });
    // 0.7 LC.9: pipe spools — the rules, the field welds, the sheets
    if (spoolable(r)) {
      const on = el('input', { type: 'checkbox', 'data-mp-mepspool': '' });
      on.checked = spooled(r);
      on.addEventListener('change', () => run(on.checked ? { spoolMax: r.spoolMax || SPOOL_DEFAULT_MAX, line: r.line || nextLine(r) } : { spoolMax: 0 }));
      kit.field(t('mep.sp.on'), on);
      if (spooled(r)) {
        kit.field(t('mep.sp.max'), kit.lenInput(r.spoolMax, 'data-mp-mepspoolmax', (mm) => run({ spoolMax: mm }), { min: 300 }));
        const ln = el('input', { type: 'text', className: 'bc-input', value: r.line, 'data-mp-mepline': '', size: 6 });
        ln.addEventListener('change', () => { const v = ln.value.trim().replace(/[^A-Za-z0-9.-]/g, '').slice(0, 20); if (v) run({ line: v }); else ln.value = r.line; });
        kit.field(t('mep.sp.line'), ln);
        r.fieldWelds.forEach((s, i) => kit.field(t('mep.sp.weldat', { at: F(s) }), kit.button(t('mep.valve.del'), 'data-mp-mepdelweld', () => run({ fieldWelds: r.fieldWelds.filter((_, j) => j !== i) }))));
        let n = 0;
        try { n = readSpools(W(), [r]).length; } catch (e) { n = 0; }
        kit.field(t('mep.sp.count', { n }), kit.button(t('mep.sp.pdf'), 'data-mp-mepspoolpdf', () => spoolFiles(r, 'pdf')), kit.button(t('mep.sp.csv'), 'data-mp-mepspoolcsv', () => spoolFiles(r, 'csv')));
      }
    }
    if (r.kind === 'pipe') supportRows(r, kit, { A, R, t, L, W, commit });   // FX.1406
    return { title: t(runWordKey(r)) + ' ' + sizeLabel(r.sec) + ' ' + systemLabel(r.kind, r.system) };
  }

  // ---- spools (0.7 LC.9): the next free line number of a system; the sheets of a run as PDF or CSV ----
  function nextLine(r) {
    let n = 0;
    for (const x of R.runs) if (x.system === r.system && /^\d+$/.test(x.line || '')) n = Math.max(n, Number(x.line));
    return String(n + 1);
  }
  function spoolFiles(r, kind) {
    let sheets;
    try { sheets = sheetsFor(W(), { runs: [r.guid] }); } catch (e) { A.host.status(t(e.key || 'model.err.failed', { why: e.message }), true); return; }
    if (!sheets.length) { A.host.status(t('mep.sp.err.none'), true); return; }
    const base = String(A.host.fileName?.() || 'model').replace(/\.[^.]+$/, '') + '-' + sheets[0].id.replace(/-S\d+$/, '');
    const F = unitFmt(A.S.data?.ownUnits?.byGuid?.get(r.guid), A.units(), L);   // MU.3: a run's sheets are in its units
    if (kind === 'pdf') {
      const r2 = spoolPdf(sheets, { L: F, words: t, paper: imperial() ? 'letter' : 'a4', project: String(A.host.fileName?.() || ''), date: new Date().toISOString().slice(0, 10) });
      A.host.download(base + '-spools.pdf', r2.bytes, 'application/pdf');
    } else A.host.download(base + '-spools.csv', csvOf(spoolCsvRows(sheets, { L: F, words: t })), 'text/csv');
  }
  function ductCut() {
    if (!A.ed()) return;
    const inp = A.root.querySelector('[data-mep-piece]');
    const mm = inp ? parseLen(inp.value, A.units()) : DUCT_PIECE_DEFAULT;
    const piece = Number.isFinite(mm) && mm >= 100 ? mm : DUCT_PIECE_DEFAULT;
    const rows = ductCutListOf(W(), piece);
    if (!rows.length) { A.host.status(t('mep.dc.none'), true); return; }
    const csv = csvOf([[t('mep.system'), t('mep.shape'), t('mep.size'), t('mep.dc.c.length'), t('mep.dc.c.qty')], ...rows.map((x) => [systemLabel('duct', x.system), t('mep.shape.' + (x.flex ? 'flex' : x.shape)), x.shape === 'round' ? 'Ø' + Math.round(x.w) : Math.round(x.w) + ' × ' + Math.round(x.h), x.length, x.qty])]);   // i18n-ignore: size marks
    A.host.download(String(A.host.fileName?.() || 'model').replace(/\.[^.]+$/, '') + '-duct-cut-list.csv', csv, 'text/csv');
  }

  /** MW.327: the fall of a duct (a pipe has its field above), the height of each end, and which end keeps its height when the slope changes. */
  function slopeRows(r, kit, run) {
    if (r.kind !== 'pipe') {
      const sl = el('input', { type: 'text', className: 'bc-input bc-num', value: fmtSlope(r.slope, A.units()), 'data-mp-mepslope': '', size: 8 });
      sl.addEventListener('change', () => { const v = parseSlope(sl.value); if (Number.isFinite(v) && v >= 0 && v < 0.2) run({ slopeChange: { slope: v, from: R.slopeFrom || 'first' } }); else { A.host.status(t('mep.err.slope'), true); sl.value = fmtSlope(r.slope, A.units()); } });
      kit.field(t('mep.slope'), sl);
    }
    const e = endHeights(r.points, r.slope || 0);
    const setEnds = (first, last) => run({ slopeChange: { first, last } });   // MW.618: the runs joined to an end that moves go with it (setRunSlope)
    kit.field(t('mep.endheight.first'), kit.lenInput(e.first, 'data-mp-mepzfirst', (mm) => setEnds(mm, e.last), { any: true }));
    kit.field(t('mep.endheight.last'), kit.lenInput(e.last, 'data-mp-mepzlast', (mm) => setEnds(e.first, mm), { any: true }));
    kit.field(t('mep.slopefrom'), kit.select([['first', t('mep.slopefrom.first')], ['last', t('mep.slopefrom.last')], ['middle', t('mep.slopefrom.middle')]], R.slopeFrom || 'first', 'data-mp-mepslopefrom', (v) => { R.slopeFrom = v; }));
  }
  /** MW.327: Slope again from the outlet — worked out on a copy; a refusal lists each run and what it needs; one undo step. */
  function reslopeAll(useMin) {
    let res;
    try { res = planReslope(W(), { outlet: R.outlet || null, useMin }); } catch (e) { console.error(e); return; }
    if (res.ask) { A.host.status(t('mep.reslope.ask', { n: res.outlets.length }), true); R.pickOutlet = true; return; }
    if (!res.ok) {
      const lines = res.problems.map((q) => t('mep.reslope.run', { run: runLabel(q.guid), need: L(q.need), have: L(q.have) })).join('; ');
      R.refused = res.problems.map((q) => q.guid);
      A.host.status(t('mep.reslope.refused', { n: res.problems.length, list: lines }), true);
      return;
    }
    R.refused = null;
    A.commit(reslopeDrains({ outlet: R.outlet || null, useMin }), { label: t('mep.reslope.label'), verb: t('model.verb.changed') });
    A.host.status(t('mep.reslope.done', { n: res.count, m: res.moved }));
  }
  const runLabel = (guid) => { const r = R.runs.find((x) => x.guid === guid); return r ? (sizeLabel(r.sec) + ' ' + systemLabel(r.kind, r.system)) : guid.slice(0, 6); };

  /** MW.1162: how a branch joins the pipe it meets (shown on a branch and on a run that has the choice already), and on a branch or the
   *  pipe it meets, why a fixture fitting that was asked for is not made. */
  function joinRows(r, kit, run) {
    const lay = R.lay.get(r.storey), mine = lay?.runs.get(r.guid);
    const isBranch = !!lay && [...lay.runs.values()].some((x) => x.parts.some((p) => p.kind === 'tee' && (p.branchGuid === r.guid || p.run2 === r.guid)));
    if (isBranch || r.junction) kit.field(t('mep.join'), kit.select([['', t('mep.join.tee')], ['wye', t('mep.join.wye')], ['fixture', t('mep.join.fixture')]], r.junction || '', 'data-mp-mepjoin', (v) => run({ junction: v || null })));
    const why = mine?.fixWhy || mine?.parts.find((p) => p.fixWhy)?.fixWhy;
    if (why) kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-muted', 'data-mp-mepjoinwhy': '' }, t(why)));
    else if (r.junction === 'wye') kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-sub' }, t('mep.join.wye.note')));
  }
  /** A sanitary run: branch or building drain, the fixture units it carries and the size they need, Size the drains. */
  function drainRows(r, kit, run) {
    kit.field(t('mep.role'), kit.select([['branch', t('mep.role.branch')], ['main', t('mep.role.main')]], r.role, 'data-mp-meprole', (v) => run({ role: v })));
    let q = null;
    try { q = drainPlan(W()).get(r.guid); } catch (e) { console.error(e); }
    const std = standardOf(r.mat), unit = t('mep.fu.' + std);
    const text = !q || (!q.units && !q.floor) ? t('mep.fu.none') : q.toobig ? t('mep.fu.toobig', { n: q.units, unit })
      : t('mep.fu.text', { n: q.units, unit, size: sizeName(r.mat, r.cls, q.need), code: t('mep.fu.code.' + std) });
    kit.rows.push(el('dt', {}, t('mep.fu')), el('dd', { className: q?.grow || q?.toobig ? 'bc-input-err' : 'bc-muted', 'data-mp-mepfu': '' }, text));
    kit.field('', kit.button(t('mep.sizedrains'), 'data-mp-mepsizedrains', () => sizeAll()));
    kit.field('', kit.button(t('mep.reslope'), 'data-mp-mepreslope', () => reslopeAll(!!R.reslopeMin)));
    kit.field('', el('label', { className: 'bc-muted' }, [el('input', { type: 'checkbox', checked: !!R.reslopeMin, 'data-mp-mepreslopemin': '', onchange: (e) => { R.reslopeMin = e.target.checked; } }), ' ' + t('mep.reslope.min')]));
  }
  /** Every sanitary run too small for its fixture units made the size they need (one undo step). */
  function sizeAll() {
    let plan;
    try { plan = [...drainPlan(W()).values()]; } catch (e) { console.error(e); return; }
    const grow = plan.filter((q) => q.grow).length, big = plan.filter((q) => q.toobig).length;
    if (!grow) { A.host.status(big ? t('mep.sizedrains.big', { n: big }) : t('mep.sizedrains.none'), !!big); return; }
    A.commit(sizeDrains(), { label: t('mep.sizedrains.label', { n: grow }), verb: t('model.verb.changed') });
    if (big) A.host.status(t('mep.sizedrains.big', { n: big }), true);
  }

  // ---- schedules ----
  // 0.13 MU.3: pieces in different units are on rows of their own, written in theirs
  const lenOf = (list) => lenFor(A.S.data?.ownUnits, A.units(), L)(list);
  const splitUnits = (id) => { const u = unitKey(A.S.data?.ownUnits, A.units(), id); return u ? '|' + u : ''; };
  function ownLengths(out) {
    for (const kind of ['pipes', 'ducts']) {
      const rows = R.sched?.[kind], sc = out[kind];
      if (!rows || !sc) continue;
      rows.forEach((x, i) => { sc.rows[i][3] = lenOf(x.ids)(x.length); });
      sc.total[3] = lenOf(rows.flatMap((x) => x.ids))(rows.reduce((s, x) => s + x.length, 0));
    }
    return out;
  }
  /** A fitting of a spec with a fittings table: whose lengths it was drawn with, and what they are. */
  function fitNote(fit, L) {
    if (!fit) return '';
    const n = fit.len !== null ? L(fit.len) : fit.cb2 !== undefined ? t('mep.sched.fit.tee2', { run: L(fit.c), branch: L(fit.cb), branch2: L(fit.cb2) }) : fit.cb !== null ? t('mep.sched.fit.tee', { run: L(fit.c), branch: L(fit.cb) }) : L(fit.c);
    return ' · ' + t(fit.by === 'spec' ? 'mep.sched.fit.spec' : fit.by === 'catalogue' ? 'mep.sched.fit.catalogue' : 'mep.sched.fit.run', { n });
  }
  function schedules() {
    if (!A.S.on || !A.ed()) return {};
    // sg-2460/2461: the equipment schedule (every kind, the wall-hung boiler and the manifold too), also with no run drawn
    let eqRows = [];
    try { eqRows = equipmentSchedule(W(), splitUnits); } catch (e) { console.error(e); }
    // MW.1562: three more columns once a unit states outdoor air: its two flows (each unit's) and the heat they need (all the units in the row)
    const oaRows = eqRows.some((x) => statesOutdoorAir(x.values)), oa = oaRows ? outdoorAirNow(A.host) : null, watts = new Map((oa?.rows || []).map((r) => [r.key, r.watts]));
    const flow = (v) => (v === undefined ? '' : CU.field('airflow', v, imperial()));
    const oaHead = oaRows ? [t('mep.eq.col.oa', { unit: CU.mark('airflow', imperial()) }), t('mep.eq.col.oaheating', { unit: CU.mark('airflow', imperial()) }), t('mep.eq.col.oaheat')] : [];
    const oaCells = (x) => (oaRows ? [flow(x.values.outdoorAir), flow(x.values.outdoorAirHeating), statesOutdoorAir(x.values) ? (x.ids.reduce((s, id) => s + (watts.get(id) || 0), 0) / 1000).toFixed(1) : ''] : []);
    // MW.1587: the heat and cooling output of each piece (typed on it, else what the last calculation gave it from its room)
    const worked = new Map();
    for (const [k, v] of Object.entries(HYD_LAST)) for (const u of v.res.units || []) worked.set(k + u.id, u.outputW);
    let outputs = () => [], outHead = [];
    try {
      const wr = W(), vals = eqRows.map((x) => ['heatW', 'coolW'].map((key) => [...new Set(x.ids.map((id) => readOutputs(wr, id)[key] ?? worked.get((key === 'heatW' ? 'hhw' : 'chw') + id)).filter((v) => v > 0).map((v) => String(Math.round(v))))].join(' / ')));
      if (vals.some((v) => v[0] || v[1])) { outHead = [HT('hyd.eq.heat'), HT('hyd.eq.cool')]; const at = new Map(eqRows.map((x, i) => [x, vals[i]])); outputs = (x) => at.get(x); }
    } catch (e) { console.error(e); }
    const eqTable = eqRows.length ? { mepeq: { head: [t('mep.eq.kind'), t('mep.size'), t('mep.eq.ports'), t('mep.count'), ...oaHead, ...outHead], rows: eqRows.map((x) => { const F = lenOf(x.ids); return [UT('mep.eq.kind.' + x.kind), F(x.w) + ' × ' + F(x.d) + ' × ' + F(x.h) + (x.kind === 'manifold' ? ' · ' + t('mep.eq.outlets', { n: x.values.outlets }) : ''), String(x.ports), String(x.n), ...oaCells(x), ...outputs(x)]; }), ...(oaRows ? { note: t('energy.oa.designer'), total: [t('energy.oa.total'), '', '', '', '', '', ((oa?.total || 0) / 1000).toFixed(1), ...outHead.map(() => '')] } : {}) } } : {};   // i18n-ignore: size marks
    if (!R.runs.length) { R.sched = { mepeq: eqRows }; return eqTable; }
    const S = runSchedules(W(), splitUnits), sys = (k, s) => systemLabel(k, s);
    const len = (mm) => L(mm), area = (mm2) => imperial() ? (Math.round(mm2 / 92903.04 * 10) / 10) + ' ' + t('mep.unit.sf') : (Math.round(mm2 / 1e5) / 10) + ' m²';   // i18n-ignore: unit
    const pipes = S.pipes.sort((a, b) => (a.system + a.mat + a.cls).localeCompare(b.system + b.mat + b.cls) || (a.od - b.od));
    const ducts = S.ducts.sort((a, b) => a.system.localeCompare(b.system) || (b.w * b.h - a.w * a.h));
    const fits = S.fittings.sort((a, b) => (a.kind + a.system + a.what).localeCompare(b.kind + b.system + b.what));
    let sups = [];   // FX.1406
    try { sups = supportSchedule(W()); } catch (e) { console.error(e); }
    R.sched = { pipes, ducts, mepfit: fits, mepeq: eqRows, mepsup: sups };
    // MW.452: the gas sizing table (zones, pipes, loads, sizes, drops): from the gas settings last used in Calculations → Gas; only when a gas run is drawn
    let gasTable = {};
    try {
      if (R.runs.some((r) => r.kind === 'pipe' && r.system === 'gas')) {
        const G = gasSettings, g = calcGas(W(), { sourceKpa: G.sourceKpa, gas: G.gas === 'custom' ? { rd: G.rd, hv: G.hv } : { key: G.gas, rd: G.rd, hv: G.hv }, fitPct: G.fitPct, lowDropKpa: G.lowDropKpa, highDropPct: G.highDropPct, words: (k, v) => t(k, v || {}) });
        if (g.ok && g.res.segs.length) { const pt = gasPipeTable(g.res, { imperial: imperial(), words: (k, v) => t(k, v || {}), len: (m) => L(m * 1000) }), runOf = new Map(R.runs.map((r) => [r.guid, r])); gasTable = { gas: { head: pt.head, rows: pt.rows, total: null } }; R.sched.gas = pt.ids.map(([guid]) => ({ ids: (runOf.get(guid)?.parts || []).slice() })); }
      }
    } catch (e) { /* no gas to size */ }
    return {
      ...eqTable, ...gasTable,
      ...(sups.length ? { mepsup: { head: [t('mep.system'), t('mep.sup.col'), t('mep.size'), t('mep.count'), t('mep.sup.rod')], rows: sups.map((x) => [sys('pipe', x.system), t('mep.sup.kind.' + x.kind), x.label, String(x.n), len(x.length)]), total: ['', '', '', String(sups.reduce((n, x) => n + x.n, 0)), len(sups.reduce((n, x) => n + x.length, 0))] } } : {}),
      pipes: (() => {
        // MW.1587: heating and chilled water pipes add their Leg and Flow (last calculated, else as applied to the run)
        const water = pipes.some((x) => x.leg !== undefined), flowOf = (x) => { const hit = HYD_LAST[x.system]?.res.pipes.find((p) => p.guid === x.run); return hit ? hit.flowLps : x.lps || null; };
        const legOf = (x) => x.leg || HYD_LAST[x.system]?.res.pipes.find((p) => p.guid === x.run)?.leg;
        const more = (x) => (water ? [x.leg === undefined ? '' : legOf(x) ? HT('hyd.leg.' + legOf(x)) : '', x.leg === undefined || !flowOf(x) ? '' : flowOf(x).toFixed(3)] : []);
        return { head: [t('mep.system'), t('mep.material'), t('mep.size'), t('mep.length'), t('mep.pieces'), ...(water ? [HT('hyd.col.leg'), HT('hyd.col.designflow')] : [])], rows: pipes.map((x) => [sys('pipe', x.system), clsLabel(x.mat, x.cls), sizeName(x.mat, x.cls, x.size), len(x.length), String(x.n), ...more(x)]), total: ['', '', '', len(pipes.reduce((s, x) => s + x.length, 0)), String(pipes.reduce((s, x) => s + x.n, 0)), ...(water ? ['', ''] : [])] };   // i18n-ignore: size mark
      })(),
      ducts: { head: [t('mep.system'), t('mep.shape'), t('mep.size'), t('mep.length'), t('mep.surface')], rows: ducts.map((x) => [sys('duct', x.system), t('mep.shape.' + (x.flex ? 'flex' : x.shape)), sizeLabel({ kind: 'duct', round: x.shape === 'round', w: x.w, h: x.h, label: x.label }), len(x.length), area(x.area)]), total: ['', '', '', len(ducts.reduce((s, x) => s + x.length, 0)), area(ducts.reduce((s, x) => s + x.area, 0))] },
      mepfit: { head: [t('mep.system'), t('mep.fitting'), t('mep.size'), t('mep.count')], rows: fits.map((x) => [sys(x.kind, x.system), x.valve ? (x.what === OEM_KIND ? x.name || t('mep.oem.gone') : t('mep.valve.' + x.what)) : t('mep.fit.' + (x.what === 'tee2' ? doubleKey('', x.system) : x.what) + (x.kind === 'duct' && x.what === 'reducer' ? '.duct' : '')) + (x.angle ? ' ' + Math.round(x.angle) + '°' : '') + fitNote(x.fit, lenOf(x.ids)), x.size, String(x.n)]), total: ['', '', '', String(fits.reduce((s, x) => s + x.n, 0))] },
    };
  }
  function scheduleKeys(kind, i) {
    const row = R.sched?.[kind]?.[i];
    return row ? row.ids.map((id) => A.kb() + id) : [];
  }

  // ---- the TakeoffCraft hand-off (res-ui.js makeTakeoff asks): pipe and duct by size as runs, fittings and valves counted ----
  function takeoffExtra(input) {
    if (!R.runs.length) return;
    const FT = 304.8;
    // modelQuantities' levels are named, not keyed: found by their title, else added with the level's plan
    const level = (id) => {
      let lv = input.levels.find((x) => x.storeyId === id);
      if (lv) return lv;
      const meta = A.S.data.levels.find((l) => l.id === id);
      lv = input.levels.find((x) => x.title === t('res.sh.plan', { level: meta?.name || '' }));
      if (!lv) { lv = { title: t('res.sh.plan', { level: meta?.name || '' }), scene: A.sceneFor(id), runs: [], areas: [], counts: [] }; input.levels.push(lv); }
      lv.storeyId = id;
      return lv;
    };
    const def = (key, v) => { if (!input.items[key]) input.items[key] = v; return key; };
    for (const r of R.runs) {
      const parts = partsOf(r), lv = level(r.storey), sec = r.sec;
      parts.forEach((p) => {
        if (p.kind === 'segment') {
          const pl = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]);
          if (pl < 1) return;   // risers: a run on a plan cannot measure them
          const key = r.kind === 'pipe' ? def(['pipe', r.system, r.mat, r.cls, r.size, r.slope ? 's' : ''].join(':'), { name: t('mep.to.pipe', { size: sizeLabel(sec), mat: clsLabel(r.mat, r.cls), sys: systemLabel('pipe', r.system) }), type: 'linear', ...(r.slope > 0 ? { slope: 'rake', pitch: Math.atan(r.slope) * 180 / Math.PI } : {}) })
            : def(['duct', r.system, sec.shape, Math.round(sec.w), Math.round(sec.h)].join(':'), { name: t('mep.to.duct', { size: sizeLabel(sec), shape: t('mep.shape.' + sec.shape), sys: systemLabel('duct', r.system) }), type: 'linear', heightFt: (sec.round ? Math.PI * sec.w : sec.shape === 'oval' ? Math.PI * sec.h + 2 * (sec.w - sec.h) : 2 * (sec.w + sec.h)) / FT });
          lv.runs.push({ item: key, pts: [[p.a[0], p.a[1]], [p.b[0], p.b[1]]] });
        } else {
          const where = p.kind === 'bend' ? p.p0 : p.kind === 'tee' ? p.at : p.a;
          const what = p.kind === 'valve' ? valveName(p.valve) : t('mep.fit.' + (p.double ? doubleKey(p.form, r.system) : p.face ? 'tap.' + p.face : p.kind) + (r.kind === 'duct' && p.kind === 'reducer' ? '.duct' : ''));
          const sizeText = p.kind === 'reducer' ? sizeLabel(p.from) + ' × ' + sizeLabel(p.to) : p.double ? sizeLabel(sec) + ' × ' + sizeLabel(p.branchSec) + ' × ' + sizeLabel(p.branchSec2) : p.kind === 'tee' ? sizeLabel(sec) + ' × ' + sizeLabel(p.branchSec) : sizeLabel(sec);
          const key = def(['fit', r.kind, r.system, p.double ? doubleKey(p.form, 'cw') : p.face ? 'tap.' + p.face : p.kind, p.valve?.kind || '', p.valve?.fam || '', sizeText, p.kind === 'bend' ? Math.round(p.th * 180 / Math.PI) : ''].join(':'), { name: what + ' ' + sizeText + (p.kind === 'bend' ? ' ' + Math.round(p.th * 180 / Math.PI) + '°' : '') + ', ' + systemLabel(r.kind, r.system), type: 'count' });
          lv.counts.push({ item: key, at: [where[0], where[1]] });
        }
      });
    }
    for (const x of placedSupports(W())) {   // FX.1406: pipe supports, the same ones the schedule counts
      const key = def(['sup', x.system, x.kind, x.label].join(':'), { name: t('mep.sup.kind.' + x.kind) + ' ' + x.label + ', ' + systemLabel('pipe', x.system), type: 'count' });
      level(x.storey).counts.push({ item: key, at: [x.at[0], x.at[1]] });
    }
  }

  A = modelUi.extend({
    tools: ['pipe', 'duct', 'valve', 'weld'],
    hint: (name) => 'mep.hint.' + name,
    typed: () => false,
    classes: /^Ifc(PipeSegment|PipeFitting|DuctSegment|DuctFitting|CableCarrierSegment|CableCarrierFitting|Valve|Damper|Filter|FlowSegment|FlowFitting|FlowController|FlowTreatmentDevice)$/,
    move(p, e) {
      if (A.S.tool === 'valve') { const n = runNear(p, valveRunKind(), A.pv().pxToMm(12)); R.valveHover = n ? { r: n.r, a: n.a } : null; return; }
      if (A.S.tool === 'weld') { const n = runNear(p, 'pipe', A.pv().pxToMm(12)); R.valveHover = n ? { r: n.r, a: n.a } : null; return; }
      R.hover = at(p, e);
    },
    click(p, e) {
      if (A.S.tool === 'weld') {
        const n = runNear(p, 'pipe', A.pv().pxToMm(12));
        if (!n) { A.host.status(t('mep.err.nopipe'), true); return; }
        if (!spooled(n.r)) { A.host.status(t(spoolable(n.r) ? 'mep.sp.err.none' : 'mep.sp.err.steel'), true); return; }
        commit(changeRun(n.r.guid, { fieldWelds: [...n.r.fieldWelds, Math.round(n.a.s * 10) / 10].sort((a, b) => a - b) }), { label: t('mep.tool.weld'), verb: t('model.verb.placed'), reselect: partKeys(n.r.guid) });
        return;
      }
      if (A.S.tool === 'valve') {
        // 0.9.1: valves and a strainer go on pipes, dampers on ducts, a family on the kind its two ports are
        const v = valvePick(), want = valveRunKind();
        const n = runNear(p, want, A.pv().pxToMm(12));
        if (!n) { A.host.status(t(want === 'duct' ? 'mep.err.noduct' : 'mep.err.nopipe'), true); return; }
        if (!inlineFits(n.r, v)) { A.host.status(t(want === 'duct' ? 'mep.err.valve.pipe' : 'mep.err.valve.duct'), true); return; }
        const fam = v.kind === OEM_KIND ? familyById(v.fam) : null, fit = fam ? sizeFits(fam, n.r.sec) : null;
        commit(addValve(n.r.guid, n.a.s, v.kind, v.fam), { label: valveName(v), verb: t('model.verb.placed'), reselect: partKeys(n.r.guid) });
        if (fit && !fit.ok) A.host.status(t('mep.oem.warn.size', { name: fam.name, have: fit.nominal || fit.have, want: sizeLabel(n.r.sec) }), true);
        return;
      }
      const q = at(p, e);
      if (R.refused) { A.host.status(t('mep.fit.refused', { why: R.refused }), true); return; }   // FX.1078: nothing is drawn or joined there
      if (R.pts.length && Math.hypot(q[0] - R.pts.at(-1)[0], q[1] - R.pts.at(-1)[1]) < 1 && !R.snapRun) return;
      addPoint(q);
      syncTray();   // a port may have given the run its system
      if (R.pts.length) toolHint(true);
    },
    dbl() { if (A.S.tool !== 'valve' && A.S.tool !== 'weld') finish(); },
    key(e) {
      if (A.S.tool === 'valve' || A.S.tool === 'weld') return false;
      if (P3?.key(e)) return true;   // FX.1078: V turns the next leg vertical in the 3D view
      if (e.key === 'Enter' && R.pts.length) { finish(); return true; }
      if (e.key === 'Backspace' && R.pts.length) { R.pts.pop(); P3?.redraw(); return true; }
      return false;
    },
    escape() { if (P3?.escape()) return true; if (R.pts.length) { R.pts = []; R.ends = [null, null]; toolHint(); return true; } return false; },
    toolChanged(name) { P3?.toolChanged(name); R.short = null; R.pts = []; R.ends = [null, null]; R.hover = null; R.valveHover = null; bindRows(); if (name === 'duct') toolHint(); if (['pipe', 'duct', 'valve', 'weld'].includes(name)) { const m = A.root.querySelector('[data-res-tools]'); if (m?.open) m.open = false; } },
    refresh() { syncStandard(); read(); bindRows(); P3?.refresh(); },
    picked() { P3?.picked(); },
    ownKeys(set, k) { for (const r of R.runs) for (const p of r.parts) set.add(k + p); for (const s of R.sups || []) set.add(k + s.id); },
    snapCtx(ctx) { ctx.points = [...(ctx.points || []), ...R.runs.filter((r) => visible(r)).flatMap((r) => [r.verts[0], r.verts[r.verts.length - 1]].map((v) => [v[0], v[1]]))]; },
    scene,
    overlay(o) {
      if (A.S.tool === 'valve' || A.S.tool === 'weld') {
        if (R.valveHover) { const q = R.valveHover.a.at; o.snap = { p: [q[0], q[1]], kind: 'mid' }; o.hud = { p: [q[0], q[1]], text: (A.S.tool === 'weld' ? t('mep.tool.weld') : valveName(valvePick())) + '\n' + L(R.valveHover.a.s) }; }
        return;
      }
      if (!['pipe', 'duct'].includes(A.S.tool)) return;
      // FX.1078: the free connectors' marks, fanned apart when they share a spot (a tick to the true point); the one under the pointer is ringed
      { const here = portsHere(kindNow()), F = fixFan(here); for (const q of here) { const f = F.get(q.id); o.points.push(f.at); if (f.fanned) o.lines.push(tickOf(f)); } }
      if (R.markAt) { const [x, y] = R.markAt, h = A.pv().pxToMm(9); o.lines.push([x - h, y - h, x + h, y - h], [x + h, y - h, x + h, y + h], [x + h, y + h, x - h, y + h], [x - h, y + h, x - h, y - h]); }
      if (R.hover) o.snap = { p: R.hover, kind: R.snapRun || R.snapPort ? (R.snapRun?.kind === 'mid' ? 'mid' : 'end') : 'free' };
      if (R.pts.length) {
        const pts = R.hover ? [...R.pts.map((q) => [q[0], q[1]]), R.hover] : R.pts.map((q) => [q[0], q[1]]);
        for (let i = 0; i + 1 < pts.length; i++) o.lines.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]);
        for (const q of R.pts) o.points.push([q[0], q[1]]);
        if (R.hover) { const l = R.pts.at(-1); o.hud = { p: R.hover, text: L(Math.hypot(R.hover[0] - l[0], R.hover[1] - l[1])) + '\n' + t('mep.hud.z', { z: L(R.snapPort ? R.snapPort.port.at[2] : R.snapRun ? R.snapRun.z : opts().z) }) + (R.snapPort ? '\n' + t('mep.hud.port') : '') }; }
      } else if (R.hover) o.hud = { p: R.hover, text: t('mep.hud.start', { z: L(R.snapPort ? R.snapPort.port.at[2] : R.snapRun ? R.snapRun.z : opts().z) }) + (R.snapPort ? '\n' + t('mep.hud.port') : '') };
      // FX.1078: the tag names the port under the pointer (its name or use, system, size, height); a refusal says why instead
      if (o.hud && R.snapPort) o.hud.text += '\n' + EQ.portWords(R.snapPort.port);
      else if (o.hud && R.snapRun?.port) o.hud.text += '\n' + fixWords(R.snapRun.port);
      if (R.refused && R.hover) o.hud = { p: R.hover, text: R.refused };
    },
    pick(key) { const r = runOfKey(key); return r ? { kind: 'mep', guid: r.guid, storey: r.storey, label: t(runWordKey(r)) } : null; },
    props,
    remove(items) { return removeRuns([...new Set(items.map((x) => x.guid))]); },
    schedules: () => ownLengths(schedules()),
    scheduleKeys,
    takeoffExtra,
  });
  // the Schedules panel gets pipes, ducts and fittings
  const schedSel = A.root.querySelector('[data-msched-kind]');
  if (schedSel && !schedSel.querySelector('option[value="pipes"]')) schedSel.append(el('option', { value: 'pipes' }, t('model.sch.pipes')), el('option', { value: 'ducts' }, t('model.sch.ducts')), el('option', { value: 'mepfit' }, t('model.sch.mepfit')), el('option', { value: 'mepeq' }, t('model.sch.mepeq')), el('option', { value: 'mepsup' }, t('model.sch.mepsup')));
  if (typeof window !== 'undefined') window.bimcraftMep = { state: R, api: A, commit };   // for tests (commit: a change through the panel's own refusal handling, #1989)
  // Settings > BimCraft > Join pipes of different systems (FX.1078; off by default)
  for (const cb of document.querySelectorAll('[data-mep-joinany]')) { cb.checked = joinAny(); cb.addEventListener('change', () => { setJoinAny(cb.checked); A.host.status(t('mep.fit.setting') + ': ' + t(cb.checked ? 'mep.fit.on' : 'mep.fit.off')); }); }
  P3 = mountPipes3d({ A, R, t, L, takeFromPort, opts, kindNow, addPoint, finish, commit, portsHere, visible, elevOf, runOfKey, partKeys, EQ: () => EQ, joinAny, misfit, fixWords, whyNot: (theirs, mine) => (joinAny() || systemsFit(kindNow(), mine, theirs) ? null : refusal(kindNow(), theirs, mine, 'port', t, systemLabel)), hint2: () => { syncTray(); toolHint(true); } });   // FX.1078
  if (typeof window !== 'undefined') window.bimcraftPipes3d = P3;   // for tests
  for (const b of A.root.querySelectorAll('[data-mep-tray]')) b.addEventListener('click', () => { drawTray(); const m = A.root.querySelector('[data-res-tools]'); if (m?.open) m.open = false; });
  // capture: the air system is back before the tool starts
  for (const b of A.root.querySelectorAll('[data-mtool="duct"]')) b.addEventListener('click', () => { leaveTray(); }, true);
  EQ = mountEquipment(modelUi, { underfloor: mountUnderfloor(modelUi), fmtSlope, runs: () => R.runs.filter(visible), commitMep: commit });   // 0.7 LC.9: equipment with ports, the Connections check
  mountFrom2d(modelUi);
  SY = mountSystems(modelUi, { runs: () => R.runs });   // MW.499: the Systems browser
  mountPipeSpecs(modelUi);        // 0.9.1 #1499: Build › Pipe specs…
  mountPipeStock(modelUi, A);     // s-3359: stock lengths, cutting plan, purchasing list
  mountOemFamilies(modelUi, { changed: () => { const b = A.root.querySelector('[data-eq-fields]'); if (b) b.dataset.kind = ''; bindRows(); } });   // 0.9.1 #1499: Build › Families…
  // FX.1395: the visual catalog (mep/catalog-ui.js)
  mountCatalog(modelUi, { R, EQ: () => EQ, runs: () => R.runs, visible, elevOf, runOfKey, levelGuid, commit, addPoint, takeFromPort,
    opts: (kind) => (kind ? R[kind] : opts()),
    zOf: (kind) => EQUIPMENT[kind]?.z ?? (['diffuser', 'grille'].includes(kind) ? 2700 : 0) });
  const dcBtn = A.root.querySelector('[data-mep-ductcut]');
  if (dcBtn && !dcBtn.dataset.bound) { dcBtn.dataset.bound = '1'; dcBtn.addEventListener('click', () => { const m = dcBtn.closest('details'); if (m) m.open = false; ductCut(); }); }
  return { state: R, equipment: EQ };
}
