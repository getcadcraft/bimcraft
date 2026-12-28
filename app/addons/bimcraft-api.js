/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — every word a person reads comes from the add-on (api.t) or the app's language file. */
/**
 * bimcraft-api.js — BimCraft's add-on API (1.0 to 1.8) and its own add-on loader (0.5 AO.7; 1.1: 0.7 LC.9, session `mep-07`;
 * 1.2: 0.8 REG.1, `rules`; 1.6: 0.12, suggestion #1997, bimcraft-api-more.js).
 * WHERE TO READ: the reference for add-on authors is the help topic "Write an add-on for BimCraft" (help/addon-api.md, compiled into
 * the app: Help › addon-api), this header and bimcraft-api-more.js's; the folder, addon.json, testing and signing are in the add-on
 * guide and template at https://github.com/getcadcraft/addons (docs/GUIDE.md). Names such as ADDONS-SPEC § 5.7 in comments are
 * CadCraft's internal design notes, which are not published.
 * Once BimCraft's manifest says "addons": "own", the shell's boot (app-addons.js) steps aside and bimcraft.js calls
 * startAddons({ … }) with the open model and the hooks listed below.
 *
 *   api = { ...sharedApi (ui.toolbarGroup, ui.panelSection, ui.settingsSection, files.importer / exporter),
 *           model: { current, properties, selection, select, onChange, write },
 *           edit: { setAttribute, setProperty },   (each one undo step through BimCraft's IfcEditor, then the panels refresh)
 *           mep: { runs, ports },                   (1.1, read-only)
 *           commands: { add, run, has }, props: { section }, ui.panelTab,
 *           draw: { tools, run, made, remove }, status }
 *
 * 1.1 (0.7): model.write(label, fn) → Promise<{ created, guids, value }> writes geometry and relations into the open model as ONE
 * undo step. fn(w) gets BimCraft's ModelWriter (model-write.js: make, placeAt, profile, extrudeAt, rep, setShape, upsertPset,
 * contain, relateType, dropProduct, byGuid …; mm in) and returns any JSON value. It goes through IfcEditor.modelChange like the
 * Draw tools (so Studio Live sends it, the plan and the 3D view follow); Redo runs fn again with the same GlobalIds handed out in
 * the same order, so fn must make the same lines from the same model (no clocks, no random numbers; find things by GlobalId).
 * model.write(label, fn, { joinLast: true }) makes the change part of the undo step before it, when that step is this add-on's own
 * (a note kept about what it just did takes no Undo of its own); otherwise it is a step of its own as ever.
 * A throw writes nothing and rejects. created = express ids of the elements, ports, spatial elements and types it made (not
 * relations or property sets; ids change after Undo / Redo, guids don't). mep.runs() → the pipe and duct runs (mep-model.js readRuns, plain data, storeys by GlobalId); mep.ports() → every
 * distribution port (mep/ports.js readPorts); mep.equipment() → the generic equipment placed (mep/equipment.js readEquipment);
 * model.read(fn) → fn(w)'s value (a ModelWriter with no journal: any write throws; nothing recorded); mep.placeRun(spec) →
 * Promise<{ guid, created }> draws a pipe or duct run as the Pipe and Duct tools do (mep-model.js placeRun; one undo step), spec =
 * { storey (GlobalId), kind: 'pipe' | 'duct', system, points: [[x, y, z]] (storey plan mm), pipe: mat, cls, size, slope?; duct:
 * shape, w, h, flow?; ends?: [{ eq, port } | null, …] }; mep.spools() → [{ id, run, index, s0, s1, parts }] the steel spools written (CadCraft_Spool; s0 / s1 = mm along the run's drawn
 * line from its first point); mep.addPorts(w, elementId, ports) — inside model.write's fn only — writes ports on an element the add-on made, the way
 * BimCraft's own equipment has them (IfcDistributionPort nested, CadCraft_Port set; ports in the LibraryCraft item shape:
 * { name, system, direction, shape, size, h?, nominal?, x, y, z, axis }, mm in the element's own axes) → [{ id, name }].
 * 1.2 (0.8 REG.1): rules.provide(provider) / rules.changed() — one add-on at a time may say which building regulations are in force: where a
 * new stair starts from, what Properties says about a stair, and one more entry in Schedules (rules-hook.js has the provider's shape). A
 * second add-on's provide() replaces the first's; switching the add-on off removes it. Core BimCraft knows no regulations itself.
 * 1.3 (0.8 P.4b): api.problems.source(def) / available() from the shared addons.js: an add-on's checks go into the shell's Problems.
 * 1.4 (0.8 DC.117, session `cabinetcraft_hosts`): model.levels() · model.roomPlans() · drafting.put(tag, items, { label }) — see ADDONS-SPEC § 5.7. Plain data in, plain data out;
 * the add-on writes its own elements with model.write.
 * 1.5 (0.10 DP.1, session bk-defaults-10): api.defaults.provide(provider) / api.defaults.changed(): one add-on at a time may say what a new project starts with and
 * what new things get (defaults-hook.js has the provider's shape: get(id, ctx) → value | undefined, source() → words). The app asks policy by policy and uses
 * its own built-in default for every one that is not set; switching the add-on off removes the provider. The first user is the bundled Default Policies add-on.
 * 0.11 (SU.1561, su-finish-11 plant): mep.runs() rows carry `instruments`, and mep.setRunInstruments(changes) writes them (one undo step); added to 1.5, so feature-test it.
 * 1.6 (0.12, #1997; bimcraft-api-more.js has the list): mep.equipmentKinds / placeEquipment / changeEquipment / removeEquipment / lineSetFor / placeLineSet,
 * fixtures.kinds / families / list / place, elec.kinds / devices / placeDevices / changeDevice / removeDevices — public calls in place of importing the
 * app's modules — and tools.add(def) / tools.granted(): assistant tools from an add-on, offered only while the person has granted that add-on (and that
 * version) in Settings › Add-ons; the grant is kept in this browser, listed and revocable.
 * 1.7 (0.13 FX.746; bimcraft-api-more.js has the list): analysis.read() / analysis.provideLoads(owner, cases) — an add-on hands node loads to the structural Analysis without writing its settings itself; feature-test `typeof api.analysis`.
 * 1.8 (0.16; bimcraft-api-app.js has the list): app.tools / run / made / remove / saveTarget — the commands beside drawing (plan views, sheets,
 * schedules, exports) for an add-on with the "views" or "export" permission.
 * Add-ons written for 1.0 to 1.7 keep working (the loader takes 1.0 to 1.8 manifests).
 *
 * The model is BimCraft's IFC model (ifc-model.js: properties(id) → { id, cls, name, guid, tag, sets: [{ name, rows: [{ name,
 * value, edit }] }] }); ids are the open model's express ids. Importers return { ifc: Uint8Array, name } (opened like an .ifc
 * file); exporters get { save: () => IFC bytes with the edits, name }.
 *
 * The app reads what add-ons registered through the object startAddons returns (also window.ccAddons):
 *   runCommand(key) · propsSections(selection ids, model) → [{ key, label, fields: [{ label, value, edit? }] }] · panelTabs() ·
 *   importerFor(name) / openFromAddon(file) · exporters() / exportInput(name) · changed(why).
 * draw (1.1; permission "draw"; contributed by ChimingLu, PR getcadcraft/bimcraft#22): the same Draw tools used by the assistant. Add-ons with
 * the "draw" permission can inspect and run them, track the GlobalIds they made and remove only those elements in one undo step.
 * DOM-free except ui.panelTab: bin/test-addons-model-apps.mjs runs it in Node.
 */

import { AddonLoader, sharedApi, askPoint } from '../addons.js';
import { recordUse } from '../addons-file.js';   // 0.8 AL.6: the file says which add-on wrote into it
import { EDITABLE_ATTRS } from '../ifc-edit.js';
import { installTrust, bundledOnly, NO_PACKAGES } from './trust.js';
import { ModelWriter } from '../model-write.js';
import { roomsOf } from '../mep-calc.js';   // 0.8 (bim_PART_2, mep_PART_2's line 4): model.rooms()
import { op } from '../model-ops.js';
import { levelRooms, roomOpenings } from '../furnish-model.js';   // 1.4 (0.8 DC.117): model.roomPlans
import { readLevels } from '../model-levels.js';
import { readWalls } from '../model-walls.js';
import { readOpenings } from '../model-openings.js';   // 1.7 (0.14 MW.431): model.levelPlan
import { wallMap } from '../model-arcs.js';
import { putDrafting } from '../drafting.js';
import { viewerToPlan } from '../model-plan.js';   // 0.11 SU.1816: model.triangles in a level's plan axes
import { describeBuildings } from '../building-add.js';   // 0.12 FX.573: model.buildings
import { readRuns, placeRun, setRunSizes, setRunInstruments, PIPE_SYSTEMS, DUCT_SYSTEMS } from '../mep-model.js';
import { readPorts } from '../mep/ports.js';
import { writePorts, readEquipment } from '../mep/equipment.js';
import { readSpools } from '../mep/spools.js';
import { val } from '../ifc-util.js';
import { mergeJournals } from '../trust-agents.js';   // model.write's joinLast
import { rules as currentRules, setRules, rulesChanged } from '../rules-hook.js';
import { setDesignProvider, designChanged } from '../design-hook.js';
import { setPlanGroups } from '../plan-group-hook.js';
import { setPlanOverlay } from '../plan-overlay-hook.js';   // 0.14 MW.431
import { defaults as currentDefaults, setDefaults, defaultsChanged } from '../defaults-hook.js';
import { provideMethod } from '../wizard-hook.js';   // 1.6 (0.12 DOME.13): api.wizard.provide
import { appApi } from './bimcraft-api-app.js';   // 1.8 (MW.969): api.app
import { walkApi } from './bimcraft-api-walk.js';   // MW.1684: api.walk
import { modelTools, productIds } from '../agents.js';   // api.draw: the assistant's Draw tools (PR #22)
import { removeDrawn } from '../model-floors.js';
import { moreApi, makeToolHub } from './bimcraft-api-more.js';   // 1.6 (0.12, #1997): equipment, fixtures, devices, line sets; add-on assistant tools behind a kept grant

export const BIMCRAFT_API_VERSION = '1.9';   // 1.9 (MW.1402): an assistant tool may answer with a card (ADDONS-SPEC § 11)

const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,40}$/;
const clone = (v) => (v === undefined || v === null ? v ?? null : JSON.parse(JSON.stringify(v)));

/**
 * The API one add-on gets. ctx = { editor() → IfcEditor | null, model() → IfcModel | null, name() → file name, selection() →
 * [ids], select(ids), afterEdit() (the panels after an edit), status(text), registry, commands, props, tabs, changeListeners,
 * find(selector), showTab(key), write?(run, { label }) → Promise<op result> (1.1: the app's way to apply a model op so the
 * views follow; without it the op goes straight to editor.modelChange and afterEdit) }.
 */
export function makeBimcraftApi(base, addon, ctx) {
  const shared = sharedApi(base, addon, ctx.registry);
  const id = addon.id;
  // the loader hands over {id, manifest, ...}; the display name lives in the manifest (0.8 R4.7: labels read "undefined: ...")
  const addonName = String(addon.manifest?.name || addon.name || addon.id);
  const addonBy = Object.freeze({ kind: 'addon', id: String(addon.id), name: addonName.slice(0, 40) });   // MW.531: who made the step, from the manifest only (the app shows it as text)
  const track = (fn) => base.onDeactivate(fn);
  const listen = new Set();
  ctx.changeListeners.add((why) => { for (const fn of listen) { try { fn(why); } catch (e) { base.log('onChange threw', e); } } });
  const needEditor = () => { const ed = ctx.editor(); if (!ed) throw new Error('no IFC model is open'); return ed; };

  const model = {
    /** { name } of the open IFC model, or null. */
    current: () => (ctx.model() ? { name: ctx.name() } : null),
    /** An element's attributes and property sets (a copy; rows with `edit` can be changed with edit.setProperty). */
    properties: async (eid) => { const m = ctx.model(); return m ? clone(await m.properties(Number(eid))) : null; },
    selection: () => [...ctx.selection()],
    // 0.14 MW.219: { also: ids } are lit with the pick without being picked (a stair's flights, as the viewer's own `also`)
    select: (ids, { also = [] } = {}) => ctx.select([...ids].map(Number), [...also].map(Number)),
    /** 0.14 MW.219 (feature-test `typeof api.model.frame`): zoom the 3D view to these elements, keeping the view direction. */
    frame: (ids) => ctx.frame?.([...ids].map(Number)),
    /**
     * 0.12 DOME.11 (an addition inside 1.6: an add-on checks `typeof api.model.setVisible`): hide or show elements by GlobalId through BimCraft's own visibility (the person's Hide:
     * the Model list's ticks, the Show menu and "Show all" follow, one click on a tick undoes it). Nothing is written to the file. → how many of the guids are in the open model.
     */
    setVisible: (guids, visible) => { if (!Array.isArray(guids)) throw new Error('model.setVisible: (guids[], visible)'); return typeof ctx.setVisible === 'function' ? ctx.setVisible(guids.map(String), visible !== false) : 0; },
    onChange(fn) { listen.add(fn); const off = () => listen.delete(fn); track(off); return off; },
    /** 1.1: read the open model through a writer that cannot write (no journal: a write throws). → fn's value (a copy). */
    read(fn) {
      if (typeof fn !== 'function') throw new Error('model.read: (fn)');
      const ed = needEditor();
      const v = fn(new ModelWriter(ed.W, ed.api, ed.mid));
      return v === undefined ? null : clone(v);
    },
    /** 0.8 (mep_PART_2's line 4): the rooms the walls enclose, on every level: [{ storey (expressID), name, poly: [[x, y]…] (world mm), z }] — a copy; read-only. */
    rooms() { const ed = needEditor(); return clone(roomsOf(new ModelWriter(ed.W, ed.api, ed.mid))); },
    /** 1.1: write into the open model, one undo step labelled "<add-on>: <label>" (see the header). */
    async write(label, fn, opts) {
      if (typeof fn !== 'function') throw new Error('model.write: (label, fn)');
      const ed = needEditor();
      let value, mark = ed.changes.length, prev = ed.changes[mark - 1];
      const run = op((w) => {
        value = fn(w);
        try { recordUse(w, id, (ctx.versionOf && ctx.versionOf(id)) || addon.manifest?.version); } catch (e) { base.log('could not record the add-on in the file', e); }
        const made = new Map();
        // elements, ports, spaces and types made (not the relations and property sets that hang off them)
        for (const lid of w.journal.created) {
          const l = w.api.GetLine(w.mid, lid, false), g = l && l.GlobalId ? val(l.GlobalId) : null;
          if (g && !/^IFC(REL|PROPERTYSET|ELEMENTQUANTITY)/.test(String(w.api.GetNameFromTypeCode(l.type) || '').toUpperCase())) made.set(g, lid);
        }
        const created = [...made.values()];
        return { id: created[0] ?? null, ids: created, made };
      });
      const meta = { label: addonName + ': ' + String(label || '').slice(0, 120), by: addonBy };
      // joinLast: folded in as soon as the change is recorded, before the app has drawn it (ctx.write resolves only after that, and
      // an Undo in between would take the two apart). Only when the step before is this add-on's and ours is the one step after it.
      let joined = opts?.joinLast !== true || prev?.kind !== 'model' || prev.by?.id !== addonBy.id;
      const step = joined ? run : (e) => {
        const out = run(e);
        if (!joined) queueMicrotask(() => {
          const last = ed.changes[ed.changes.length - 1];
          if (joined || ed.changes.length !== mark + 1 || ed.changes[mark - 1] !== prev || last.result !== out) return;
          joined = true;
          if (ed.foldLast(mergeJournals)) ctx.afterEdit?.(prev.label);
        });
        return out;
      };
      const r = ctx.write ? await ctx.write(step, meta) : (() => { const x = ed.modelChange(step, { label: meta.label, verb: '', by: addonBy }); ctx.afterEdit(meta.label); return x; })();
      const made = r?.made instanceof Map ? r.made : new Map();
      return { created: [...made.values()], guids: [...made.keys()], value: value === undefined ? null : clone(value) };
    },
  };

  /** 1.1: the pipe and duct runs and every distribution port, read-only (plain data, a fresh read each call). */
  const writer = () => { const ed = needEditor(); return new ModelWriter(ed.W, ed.api, ed.mid); };
  const mep = {
    runs() {
      const w = writer();
      return readRuns(w).map((r) => clone({ guid: r.guid, id: r.id, storey: r.storey ? w.guidOf(r.storey) : null, kind: r.kind, system: r.system, points: r.points,
        mat: r.mat, cls: r.cls, size: r.size, shape: r.kind === 'duct' ? r.shape : null, w: r.kind === 'duct' ? r.w : null, h: r.kind === 'duct' ? r.h : null,
        flex: !!r.flex, insulation: r.insulation || 0,   // FX.855 (feature-test): insulation thickness mm, flexible duct
        slope: r.slope, flow: r.flow, valves: r.valves, instruments: r.instruments || [], parts: r.parts }));
    },
    ports() {
      const w = writer();
      return readPorts(w).map((p) => clone({ ...p, storey: p.storey ? w.guidOf(p.storey) : null }));
    },
    /** 1.1: a pipe or duct run drawn by the add-on (one undo step, as the Pipe and Duct tools draw it). */
    async placeRun(spec = {}) {
      const s = spec && typeof spec === 'object' ? spec : {};
      const kind = s.kind === 'duct' ? 'duct' : s.kind === 'pipe' ? 'pipe' : null;
      if (!kind || !(kind === 'pipe' ? PIPE_SYSTEMS : DUCT_SYSTEMS)[s.system]) throw new Error('mep.placeRun: kind pipe | duct and a system of that kind');
      if (!Array.isArray(s.points) || s.points.length < 2 || s.points.length > 500 || !s.points.every((q) => Array.isArray(q) && q.length >= 2 && q.slice(0, 3).every(Number.isFinite))) throw new Error('mep.placeRun: points [[x, y, z]] (2 to 500, mm)');
      needEditor();
      const run = { storey: String(s.storey || ''), kind, system: s.system, points: s.points.map((q) => [Number(q[0]), Number(q[1]), Number(q[2]) || 0]),
        ...(kind === 'pipe' ? { mat: String(s.mat || ''), cls: String(s.cls || ''), size: String(s.size || ''), slope: Number(s.slope) || 0 } : { shape: String(s.shape || 'rect'), w: Number(s.w), h: Number(s.h ?? s.w), flow: Number(s.flow) || 0 }),
        ends: Array.isArray(s.ends) ? s.ends.slice(0, 2) : [null, null] };
      const meta = { label: addonName + ': ' + String(s.label || kind).slice(0, 120), by: addonBy };
      const op = placeRun(run);
      const r = ctx.write ? await ctx.write(op, meta) : (() => { const x = ctx.editor().modelChange(op, { label: meta.label, verb: '', by: addonBy }); ctx.afterEdit(meta.label); return x; })();
      const made = r?.made instanceof Map ? r.made : new Map();
      return { guid: [...made.keys()][0] ?? null, created: [...(r?.ids || [])] };
    },
    /** 1.2 (0.8 CH.4): sizes for runs, ONE undo step. changes [{ guid, size }] (a pipe's size name); an unknown guid is skipped. → Promise<{ n }>. */
    async setRunSizes(changes) {
      if (!Array.isArray(changes) || !changes.length || changes.length > 500) throw new Error('mep.setRunSizes: 1 to 500 changes [{ guid, size }]');
      const list = changes.map((c) => ({ guid: String(c && c.guid || ''), size: String(c && c.size || '') })).filter((c) => c.guid && c.size);
      if (!list.length) throw new Error('mep.setRunSizes: every change needs a guid and a size');
      needEditor();
      const meta = { label: addonName + ': ' + list.length + ' run size' + (list.length > 1 ? 's' : ''), by: addonBy };
      const op = setRunSizes(list);
      if (ctx.write) await ctx.write(op, meta); else { ctx.editor().modelChange(op, { label: meta.label, verb: '', by: addonBy }); ctx.afterEdit(meta.label); }
      return { n: list.length };
    },
    /** 0.11 SU.1561 (added to 1.5; feature-test it): the instruments on pipe runs, ONE undo step. changes [{ guid, instruments [{ s (mm along the run), tag, kind (ISA letters), loc field|panel|aux }] }]
     *  = each run's whole list (data on the run, CadCraft_MepRun.Instruments; no solid). Unknown guids and ducts are skipped. → Promise<{ n }>. */
    async setRunInstruments(changes) {
      if (!Array.isArray(changes) || !changes.length || changes.length > 500) throw new Error('mep.setRunInstruments: 1 to 500 changes [{ guid, instruments }]');
      const list = changes.map((c) => ({ guid: String(c && c.guid || ''), instruments: Array.isArray(c && c.instruments) ? c.instruments.slice(0, 200).map((x) => ({ s: Number(x && x.s), tag: String(x && x.tag || ''), kind: String(x && x.kind || ''), loc: String(x && x.loc || '') })) : null })).filter((c) => c.guid && c.instruments);
      if (!list.length) throw new Error('mep.setRunInstruments: every change needs a guid and an instruments list');
      needEditor();
      const meta = { label: addonName + ': instruments on ' + list.length + ' run' + (list.length > 1 ? 's' : ''), by: addonBy };
      const op = setRunInstruments(list);
      if (ctx.write) await ctx.write(op, meta); else { ctx.editor().modelChange(op, { label: meta.label, verb: '', by: addonBy }); ctx.afterEdit(meta.label); }
      return { n: list.length };
    },
    spools() {
      const w = writer();
      return readSpools(w, readRuns(w)).map((s) => clone(s));
    },
    equipment() {
      const w = writer();
      return readEquipment(w).map((e) => clone({ ...e, storey: e.storey ? w.guidOf(e.storey) : null }));
    },
    /** Only inside model.write's fn (w = the writer it was given). */
    addPorts(w, elementId, ports) {
      if (!w || !w.journal) throw new Error('mep.addPorts: call it inside model.write(label, (w) => …) with that w');
      if (!Array.isArray(ports) || !ports.length || ports.length > 32) throw new Error('mep.addPorts: 1 to 32 ports');
      return writePorts(w, Number(elementId), ports);
    },
  };

  // 1.4: the levels, the rooms the walls enclose (with the doors and windows near them), and drafting lines / hatches put in a level's plan view for an owner.
  model.levels = () => { const w = writer(); return readLevels(w).map((l) => clone({ guid: l.guid, name: l.name, elevation: l.elevation, height: l.height })); };
  /** [{ storey (GlobalId), storeyName, index, name, poly [[x, y]…] (the level's plan mm), holes, area (mm2), z (the level's elevation, mm), doors [{ x, y, w, h, name?, mark?, guid? }] (name, mark and guid: added 0.16, feature-test them), windows [{ x, y, w, sill }], walls [GlobalId…] (the walls on the room's edge) }]. */
  model.roomPlans = () => {
    const ed = needEditor(), w = writer(), out = [];
    for (const lv of readLevels(w)) {
      const rooms = levelRooms(ed, lv.guid);
      if (!rooms.length) continue;
      const { doors, windows } = roomOpenings(ed, lv.guid);
      const walls = readWalls(w, lv.id);
      const segD = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t); };
      for (const r of rooms) {
        const edge = (p, tol) => r.poly.some((q, i) => segD(p, q, r.poly[(i + 1) % r.poly.length]) <= tol);
        out.push(clone({ storey: lv.guid, storeyName: lv.name, index: r.index, name: lv.name + ': ' + String(r.index + 1), poly: r.poly, holes: r.holes, area: r.area, z: lv.elevation,
          doors: doors.filter((d) => edge([d.x, d.y], 700)), windows: windows.filter((d) => edge([d.x, d.y], 700)),
          walls: walls.filter((x) => edge([(x.a[0] + x.b[0]) / 2, (x.a[1] + x.b[1]) / 2], (x.t || 0) / 2 + 60)).map((x) => x.guid) }));
      }
    }
    return out;
  };
  /**
   * 0.14 MW.431 (an addition inside 1.7: an add-on checks `typeof api.model.levelPlan`): what a plan of one level needs for signal, sound or fire work, as plain data in the level's plan mm.
   * levelPlan(storey) (a level's GlobalId) → { storey, walls: [{ guid, typeKey, typeName, t, mats: [layer material words, outside to inside], coreMat (the core layer's, '' if it has none), segs: [[[x, y], [x, y]]…] }],
   * openings: [{ guid, kind: 'door' | 'window', wall (GlobalId), typeKey, typeName, name, a: [x, y], b: [x, y] (the opening's two ends on the wall's centre line), width, height, sill }], rooms: [{ index, poly, holes }] (the add-on words their names) }.
   * A curved wall comes as short chords (about 500 mm of arc each). Read-only; an unknown level throws.
   */
  model.levelPlan = (storey) => {
    const ed = needEditor(), w = writer(), sid = w.byGuid(String(storey));
    if (sid === undefined || sid === null) throw new Error('model.levelPlan: the GlobalId of a level (model.levels() lists them)');
    const walls = readWalls(w, sid), byGuid = new Map(walls.map((x) => [x.guid, x]));
    const outWalls = walls.map((x) => {
      const m = wallMap(x), L = m.geom.L, n = m.geom.arc ? Math.max(1, Math.ceil(L / 500)) : 1, pts = []; for (let i = 0; i <= n; i++) pts.push(m.toW([(L * i) / n, 0]));
      const layers = (x.assembly && x.assembly.layers) || [], core = layers.find((l) => l.core);
      return { guid: x.guid, typeKey: x.typeKey || '', typeName: x.typeName || '', t: x.t, mats: layers.map((l) => String(l.mat || '')), coreMat: core ? String(core.mat || '') : '', segs: pts.slice(1).map((p, i) => [pts[i], p]) };
    });
    const openings = readOpenings(w, sid, walls).map((o) => { const m = wallMap(byGuid.get(o.wallGuid)); return { guid: o.guid, kind: o.kind, wall: o.wallGuid, typeKey: o.typeKey, typeName: o.typeName, name: o.name, a: m.toW([o.offset, 0]), b: m.toW([o.offset + o.width, 0]), width: o.width, height: o.height, sill: o.sill }; });
    const rooms = levelRooms(ed, String(storey)).map((r) => ({ index: r.index, poly: r.poly, holes: r.holes }));
    return clone({ storey: String(storey), walls: outWalls, openings, rooms });
  };
  /**
   * FX.1355 (an addition inside 1.8: an add-on checks `typeof api.model.zoneCells`): flat coloured cells over the 3D view, e.g. a result at one height.
   * zoneCells(storey (GlobalId), [{ color '#rrggbb', pts: [[x, y, z] × 4], label? }] in the level's plan mm, z = mm above the level, { layer? }) → true when shown; null or [] removes them.
   * A layer keeps one add-on's drawing apart from another's; clearing a layer also clears its "layer:…" parts. Read-only.
   */
  /** A level's plan mm (z above the level) → the model's own mm. */
  const fromStorey = (storey) => {
    const ed = needEditor(), w = writer(), sid = w.byGuid(String(storey || ''));
    const st = sid === undefined || sid === null ? null : ed.api.GetLine(ed.mid, sid, false);
    const SW = st?.ObjectPlacement ? [...ed.api.GetWorldTransformMatrix(ed.mid, st.ObjectPlacement.value)] : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    SW[12] *= w.unitMm; SW[13] *= w.unitMm; SW[14] *= w.unitMm;
    const at = ([x, y, z]) => [SW[0] * x + SW[4] * y + SW[8] * z + SW[12], SW[1] * x + SW[5] * y + SW[9] * z + SW[13], SW[2] * x + SW[6] * y + SW[10] * z + SW[14]];
    return at;
  };
  model.zoneCells = (storey, cells, { layer = 'zones' } = {}) => {
    if (typeof ctx.zoneCells !== 'function') return false;
    const name = String(layer).slice(0, 80);
    if (!cells || !cells.length) return ctx.zoneCells(null, name);
    const at = fromStorey(storey);
    return ctx.zoneCells(cells.slice(0, 20000).map((c) => ({ color: /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : '#888888', label: c.label ? String(c.label).slice(0, 60) : '', pts: c.pts.slice(0, 4).map(at) })), name);
  };
  /**
   * FX.1355 (an addition inside 1.8: an add-on checks `typeof api.model.flowPaths`): moving air in the 3D view.
   * flowPaths(storey (GlobalId), [[[x, y, z, speed m/s]…]…] in the level's plan mm, { layer? }) → true when shown; null or [] removes them. Read-only.
   * The dots travel at the speed given, in real time.
   */
  model.flowPaths = (storey, paths, { layer = 'flow' } = {}) => {
    if (typeof ctx.flowPaths !== 'function') return false;
    const name = String(layer).slice(0, 80);
    if (!paths || !paths.length) return ctx.flowPaths(null, name);
    const at = fromStorey(storey);
    return ctx.flowPaths(paths.slice(0, 600).map((p) => {
      let time = 0;
      return p.slice(0, 400).map((q, i, all) => {
        if (i) time += Math.hypot(q[0] - all[i - 1][0], q[1] - all[i - 1][1], q[2] - all[i - 1][2]) / 1000 / Math.max(0.01, (q[3] + all[i - 1][3]) / 2);
        return [...at(q), q[3], time];
      });
    }).filter((p) => p.length > 1), name);
  };
  /** The model's walls (GlobalId, level, ends, thickness, mm) — to match a selection with a room. */
  model.walls = () => { const w = writer(); return readWalls(w).map((x) => clone({ guid: x.guid, id: x.id, storey: x.storey ? w.guidOf(x.storey) : null, a: x.a, b: x.b, t: x.t, height: x.height })); };
  /**
   * 0.11 SU.1816 (an addition inside 1.5: an add-on checks `typeof api.model.triangles`): the model's own surfaces near a room, for a picture of it. → [{ color '#rrggbb',
   * alpha (0..1), tris: [[[x, y, z], [x, y, z], [x, y, z]], ...] }] grouped by the colour the 3D view draws, in the plan axes of the level `storey` (GlobalId; the frame of
   * roomPlans' poly, z = mm above the level), counter-clockwise seen from outside. Only triangles that reach into box { x0, y0, x1, y1, z0, z1 } (mm) when given; spaces,
   * openings and light fixtures are left out (a lamp is not shaded by its own fitting); at most `max` triangles (default 200 000), then `cut: true` on the last group.
   */
  model.triangles = (storey, { box = null, max = 200000 } = {}) => {
    const ed = needEditor(), res = typeof ctx.loadResult === 'function' ? ctx.loadResult() : null;
    if (!res || !Array.isArray(res.batches)) return [];
    const w = writer(), sid = w.byGuid(String(storey || ''));
    const st = sid === undefined || sid === null ? null : ed.api.GetLine(ed.mid, sid, false);
    const SW = st?.ObjectPlacement ? [...ed.api.GetWorldTransformMatrix(ed.mid, st.ObjectPlacement.value)] : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    SW[12] *= w.unitMm; SW[13] *= w.unitMm; SW[14] *= w.unitMm;
    const M = viewerToPlan([...ed.api.GetCoordinationMatrix(ed.mid)], SW), kb = res.keyBase || 0, skip = /^Ifc(Space|OpeningElement|LightFixture)/i;
    const ap = (P, v) => { const x = P[v], y = P[v + 1], z = P[v + 2]; return [M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]]; };
    const hex = (c) => '#' + [0, 1, 2].map((i) => Math.max(0, Math.min(255, Math.round((Number(c?.[i]) || 0) * 255))).toString(16).padStart(2, '0')).join('');
    const groups = new Map();
    let n = 0, cut = false;
    for (const b of res.batches) {
      if (b.space || !b.positions || !b.indices) continue;
      const P = b.positions, I = b.indices, T = b.triIds, color = hex(b.color), alpha = Number.isFinite(b.color?.[3]) ? b.color[3] : 1, gk = color + '|' + alpha.toFixed(2);
      for (let t = 0; t < I.length / 3; t++) {
        if (T && skip.test(res.classOf?.get(T[t] - kb) || '')) continue;
        const tri = [ap(P, I[3 * t] * 3), ap(P, I[3 * t + 1] * 3), ap(P, I[3 * t + 2] * 3)];
        if (box && (Math.max(tri[0][0], tri[1][0], tri[2][0]) < box.x0 || Math.min(tri[0][0], tri[1][0], tri[2][0]) > box.x1 || Math.max(tri[0][1], tri[1][1], tri[2][1]) < box.y0 || Math.min(tri[0][1], tri[1][1], tri[2][1]) > box.y1
          || Math.max(tri[0][2], tri[1][2], tri[2][2]) < box.z0 || Math.min(tri[0][2], tri[1][2], tri[2][2]) > box.z1)) continue;
        if (n >= max) { cut = true; break; }
        let g = groups.get(gk);
        if (!g) { g = { color, alpha: Math.round(alpha * 100) / 100, tris: [] }; groups.set(gk, g); }
        g.tris.push(tri.map((q) => q.map((v) => Math.round(v * 10) / 10)));
        n++;
      }
      if (cut) break;
    }
    const out = [...groups.values()];
    if (cut && out.length) out[out.length - 1].cut = true;
    return out;
  };
  /**
   * 0.12 FX.573 (an addition inside 1.5: an add-on checks `typeof api.model.buildings`): the buildings of the open model, each with its levels and its outline.
   * → [{ guid, name, storeys: [guid], origin: [x, y] (the building's placement, world mm), hull: [[x, y]…] | null }]; hull = the convex outline of what the model draws of that building, plan, world mm (null: nothing drawn yet).
   * A building a person adds with New building > Add to this model is one more entry; the Dome generator uses it to refuse a dome that would stand inside another building.
   */
  model.buildings = () => {
    const ed = needEditor(), res = typeof ctx.loadResult === 'function' ? ctx.loadResult() : null;
    return clone(describeBuildings(writer(), res, [...ed.api.GetCoordinationMatrix(ed.mid)]).map((b) => ({ guid: b.guid, name: b.name, storeys: b.storeys, origin: b.origin, hull: b.hull })));
  };
  const drafting = {
    /** Drafting lines and hatches put in plan views for an owner `tag`, replacing what the same tag put before: ONE undo step. → Promise<{ n, removed }>. */
    async put(tag, items, { label = 'drawing' } = {}) {
      if (!Array.isArray(items)) throw new Error('drafting.put: (tag, items)');
      needEditor();
      const meta = { label: addonName + ': ' + String(label).slice(0, 120), by: addonBy };
      const run = putDrafting(tag, items);
      const r = ctx.write ? await ctx.write(run, meta) : (() => { const x = ctx.editor().modelChange(run, { label: meta.label, verb: '', by: addonBy }); ctx.afterEdit(meta.label); return x; })();
      return { n: items.length, removed: r?.removed ?? 0 };
    },
  };

  const edit = {
    /** Name, Description, ObjectType or Tag of an element: one undo step. */
    setAttribute(eid, attr, value) {
      if (!EDITABLE_ATTRS.includes(attr)) throw new Error('edit.setAttribute: one of ' + EDITABLE_ATTRS.join(', '));
      const r = needEditor().setAttribute(Number(eid), attr, String(value ?? ''));
      ctx.afterEdit(addonName);
      return r;
    },
    /** One property value (by property set and property name), as Properties edits it: one undo step. → false when it has none. */
    async setProperty(eid, setName, propName, value) {
      const ed = needEditor();
      const p = await ctx.model().properties(Number(eid));
      const row = p?.sets?.find((s) => s.name === setName)?.rows?.find((r) => r.name === propName && r.edit);
      if (!row) return false;
      ed.setProperty(Number(eid), row.edit, value);
      ctx.afterEdit(addonName);
      return true;
    },
  };

  const commands = {
    add(name, fn, { label = name } = {}) {
      if (!SAFE_ID.test(String(name)) || typeof fn !== 'function') throw new Error('commands.add: name and fn');
      const key = id + ':' + name;
      if (ctx.commands.has(key)) throw new Error('commands.add: "' + name + '" is already added');
      ctx.commands.set(key, { addon: id, name, label: String(label), run: () => fn(api) });
      const off = () => ctx.commands.delete(key);
      track(off);
      return off;
    },
    run: (name) => { const c = ctx.commands.get(id + ':' + name); return c ? c.run() : undefined; },
    has: (name) => ctx.commands.has(id + ':' + name),
  };

  const props = {
    /** A section in the Properties panel: fields(selection ids, model) → [{ label, value, edit?(value) }] or []. */
    section({ key = id, label, fields } = {}) {
      if (key !== id && !String(key).startsWith(id + '.')) throw new Error('props.section: the key must be "' + id + '" or start with "' + id + '."');
      if (typeof fields !== 'function') throw new Error('props.section: fields(selection, model)');
      ctx.props.set(key, { key, addon: id, label: String(label || addonName), fields });
      const off = () => ctx.props.delete(key);
      track(off);
      return off;
    },
  };

  /** 1.2: the building regulations in force (rules-hook.js). */
  const rulesApi = {
    provide(provider) {
      if (!provider || typeof provider !== 'object') throw new Error('rules.provide: (provider)');
      setRules(provider);
      const off = () => { if (currentRules() === provider) setRules(null); };
      track(off);
      return off;
    },
    changed() { rulesChanged(); },
  };
  /**
   * 0.12 DOME.13 (an addition inside 1.6: an add-on checks `typeof api.wizard`): api.wizard.provide({ id, name, summary, picture?, start(ctx) }) → off(): offers a BUILDING METHOD
   * in the New building wizard, beside the conventional building (wizard-hook.js has the shape and what start(ctx) gets). Needs the manifest permission `wizard`. One method per id;
   * providing the same id again replaces it; switching the add-on off removes it. With no method provided the wizard is exactly what it was.
   */
  const wizardApi = {
    provide(method) {
      if (!(addon.manifest?.permissions || []).includes('wizard')) throw new Error('wizard.provide: needs the wizard permission');
      if (!method || typeof method !== 'object' || !SAFE_ID.test(String(method.id || '')) || !String(method.name || '').trim() || typeof method.start !== 'function') throw new Error('wizard.provide: ({ id, name, summary, picture?, start(ctx) })');
      const picture = typeof method.picture === 'string' && /^(https:\/\/|data:image\/(png|jpeg|webp|svg\+xml);)/.test(method.picture) ? method.picture.slice(0, 200000) : '';
      const m = { id: String(method.id), name: String(method.name).slice(0, 80), summary: String(method.summary || '').slice(0, 400), picture, addon: addonName, start: method.start, next: method.next === true };   // 0.12.1 DOME.17: next = the method goes on in steps: the dialog's button then says Next
      const off = provideMethod(m);
      track(off);
      return off;
    },
  };
  /**
   * 0.12 DOME.22 (an addition inside 1.6: an add-on checks `typeof api.designChecks`): api.designChecks.provide(provider) → off(): the add-on's own findings in the
   * Design checks tab (design-hook.js has the provider's shape); changed() after something it reports has changed; open() brings the tab up. Several add-ons may provide.
   */
  const designApi = {
    provide(provider) {
      if (!provider || typeof provider !== 'object') throw new Error('designChecks.provide: (provider)');
      const off = setDesignProvider(provider);
      track(off);
      return off;
    },
    changed() { designChanged(); },
    open() { ctx.showTab?.('design'); try { ctx.find?.('[data-rtab="design"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) { /* no page */ } },
  };
  /** 1.5 (0.10 DP.1): the person's defaults for new projects and new things (defaults-hook.js). */
  const defaultsApi = {
    provide(provider) {
      if (!provider || typeof provider !== 'object' || typeof provider.get !== 'function') throw new Error('defaults.provide: (provider with get(id, ctx))');
      setDefaults(provider);
      const off = () => { if (currentDefaults() === provider) setDefaults(null); };
      track(off);
      return off;
    },
    changed() { defaultsChanged(); },
  };
  // 1.7 (MW.1500 brought it to BimCraft): one click on the 3D view → { point, normal } in the model's own mm, as PartCraft and ModelCraft give it
  if (typeof ctx.pickPoint === 'function') {
    let life = null;
    model.pickPoint = (opts = {}) => { if (!life) { life = new AbortController(); track(() => life.abort()); } return askPoint(ctx.pickPoint, opts, life.signal); };
  }
  const ui = { ...shared.ui, panelTab: panelTabMaker(ctx, id, base, track, '.bc-rtabs[role="tablist"]', 'bc-rtab', 'bc-rpane-') };
  // 1.6 (0.12, #1997; bimcraft-api-more.js): the same ops the person's tools commit, one undo step each, labelled with the add-on's name
  const commit = async (run, lbl) => (ctx.write ? ctx.write(run, { label: lbl, by: addonBy }) : (() => { const x = needEditor().modelChange(run, { label: lbl, verb: '', by: addonBy }); ctx.afterEdit(lbl); return x; })());
  const more = moreApi({ needEditor, writer, commit, addonName, id, track, toolHub: ctx.toolHub || makeToolHub() });
  Object.assign(mep, more.mep);
  /**
   * 0.12.1 DOME.19 (an addition inside 1.6: an add-on checks `typeof api.planPick`): api.planPick.start(session) → { redraw(), stop() } | null: points picked on the plan, with the
   * add-on's own live outline (plan-pick-ui.js has the session's shape). One at a time; Esc or another tool ends it; switching the add-on off ends it.
   */
  const planPickApi = ctx.planPick ? {
    start(session) {
      if (!session || ['move', 'click', 'outline', 'cancel', 'typed'].some((k) => typeof session[k] !== 'function')) throw new Error('planPick.start: ({ storey, move, click, typed, cancel, outline })');
      const h = ctx.planPick.start(session);
      if (h) track(() => h.stop());
      return h;
    },
    /** 0.12 DOME.26: the level of the plan being worked on: { guid, name, elevation (mm) } or null. */
    current() { return typeof ctx.planPick.current === 'function' ? ctx.planPick.current() : null; },
  } : undefined;
  /**
   * 0.12 DOME.18 (an addition inside 1.6: an add-on checks `typeof api.planGroups`): api.planGroups.provide(provider) → off(): objects of the add-on's own that a person picks and
   * drags in the plan as one thing (plan-group-hook.js has the provider's shape). Switching the add-on off removes it.
   */
  const planGroupsApi = { provide(provider) { const off = setPlanGroups(provider); track(off); return off; } };
  /**
   * 0.14 MW.431 (an addition inside 1.7: an add-on checks `typeof api.planOverlay`): api.planOverlay.set(storey, { canvas, bounds: [x0, y0, x1, y1] (plan mm), opacity } | null): a picture drawn
   * under the walls of that level's plan (and printed with its plan PDF), for a calculated map. One per add-on and level; null, or switching the add-on off, takes it away.
   */
  const planOverlayApi = { set(storey, spec) { const off = setPlanOverlay(id, storey, spec); if (spec) track(off); } };
  const draw = drawApi(ctx, addon);   // PR #22: api.draw
  const app = appApi(ctx, addon);   // 1.8 (MW.969): api.app, the commands beside drawing
  // MW.1684: api.walk, games inside Walk (permission "walk"; bimcraft-api-walk.js)
  const walk = (addon.manifest?.permissions || []).includes('walk') ? { walk: walkApi(ctx, addon, base, track) } : {};
  const api = { ...walk, ...(planPickApi ? { planPick: planPickApi } : {}), planGroups: planGroupsApi, planOverlay: planOverlayApi, ...shared, ui, model, edit, mep, fixtures: more.fixtures, elec: more.elec, tools: more.tools, analysis: more.analysis, drafting, commands, props, draw, app: { ...base.app, ...app }, rules: rulesApi, designChecks: designApi, defaults: defaultsApi, wizard: wizardApi, status: (text) => ctx.status(String(text)) };
  return api;
}

/** api.draw (1.1): Draw tools for an add-on with the "draw" permission. (PR getcadcraft/bimcraft#22, ChimingLu.) */
function drawApi(ctx, addon) {
  const allowed = (addon.manifest?.permissions || []).includes('draw');
  const need = () => {
    if (!allowed) throw new Error('draw: add "draw" to the permissions in addon.json');
    if (!ctx.draw) throw new Error('draw: BimCraft has no Draw tools here');
    return ctx.draw;
  };
  const prefix = String(addon.manifest?.name || addon.id) + ': ';
  const by = { kind: 'addon', id: String(addon.id), name: String(addon.manifest?.name || addon.id).slice(0, 40) };   // MW.531
  const made = new Set();
  let defs = null;
  const tools = () => {
    const env = need();
    if (!defs) {
      const apply = async (label, op) => {
        const result = await env.apply(label, op, prefix, by);
        for (const guid of result?.made?.keys?.() || []) made.add(guid);
        return result;
      };
      defs = new Map(modelTools({ ed: env.ed, apply }).map((definition) => [definition.name, definition]));
    }
    return defs;
  };
  return {
    tools: () => [...tools().values()].map((definition) => clone({
      name: definition.name,
      group: definition.group,
      title: definition.title,
      description: definition.description,
      inputSchema: definition.inputSchema || { type: 'object', properties: {} },
    })),
    async run(name, args = {}) {
      const definition = tools().get(String(name));
      if (!definition) throw new Error('draw.run: no tool "' + name + '"');
      return clone(await definition.run(clone(args) || {}));
    },
    made: () => [...made],
    async remove(guids) {
      const env = need();
      const list = [...new Set([...guids].map(String))];
      const foreign = list.filter((guid) => !made.has(guid));
      if (foreign.length) throw new Error('draw.remove: only what this add-on made (' + foreign.slice(0, 3).join(', ') + ')');
      if (!list.length) return { removed: 0 };
      if (!env.ed()) throw new Error('no IFC model is open');
      const label = 'remove ' + list.length + (list.length > 1 ? ' elements' : ' element'), mark = env.ed().changes.length;
      await env.apply(label, removeDrawn(list), prefix, by);
      // MW.910: a Draw tool makes more than walls, openings and floors (columns, beams, grids …): what is still there goes the general way, in the same undo step.
      const still = () => { const P = productIds(env.ed()); return list.map((guid) => P.get(guid)).filter(Boolean); };
      if (still().length) {
        await env.apply(label, (editor) => { const r = editor.elements().remove(still()); return { id: null, ids: [], journal: r.journal || { created: [], before: new Map() } }; }, prefix, by);
        const step = env.ed().group(mark, prefix + label);
        if (step) step.by = by;
      }
      for (const guid of list) made.delete(guid);
      return { removed: list.length };
    },
  };
}

function panelTabMaker(ctx, id, base, track, listSel, tabClass, paneIdPrefix) {
  return function panelTab({ id: tid, title, render } = {}) {
    if (!SAFE_ID.test(String(tid))) throw new Error('ui.panelTab: id');
    const key = 'addon-' + (id + '-' + tid).replace(/[^a-z0-9-]/g, '-');
    ctx.tabs.set(key, { addon: id, title: String(title || tid), render });
    track(() => ctx.tabs.delete(key));
    if (!ctx.find || typeof document === 'undefined') return null;
    const list = ctx.find(listSel);
    if (!list) return null;
    const btn = document.createElement('button');
    Object.assign(btn, { type: 'button', className: tabClass, id: tabClass + '-' + key, textContent: String(title || tid), tabIndex: -1 });
    btn.setAttribute('role', 'tab'); btn.setAttribute('aria-selected', 'false'); btn.setAttribute('aria-controls', paneIdPrefix + key);
    btn.dataset.rtab = key; btn.dataset.addon = id;
    const pane = document.createElement('section');
    Object.assign(pane, { id: paneIdPrefix + key, hidden: true });
    pane.setAttribute('role', 'tabpanel'); pane.setAttribute('aria-labelledby', btn.id);
    pane.dataset.rpane = key; pane.dataset.addon = id;
    pane.addEventListener('cc-tab-shown', () => { try { pane.replaceChildren(); render?.(pane); } catch (e) { base.log('panelTab render threw', e); } });
    btn.addEventListener('click', () => ctx.showTab?.(key));
    list.append(btn);
    list.parentElement.append(pane);
    track(() => { if (btn.getAttribute('aria-selected') === 'true') ctx.showTab?.(null); btn.remove(); pane.remove(); });
    return pane;
  };
}

/**
 * Start BimCraft's add-ons. ctx: see makeBimcraftApi, plus openIfc(bytes, name) for importers, and loader options for tests
 * (packages, storage, importer, fetchJson, base, verify, bundledOnly).
 */
export async function startAddons(ctx) {
  const registry = { importers: new Map(), exporters: new Map(), listeners: new Set(), changed() { for (const fn of this.listeners) { try { fn(); } catch { /* app */ } } } };
  const full = { ...ctx, registry, commands: new Map(), props: new Map(), tabs: new Map(), changeListeners: new Set() };
  const opts = { app: 'bimcraft', appName: ctx.appName || 'BimCraft', apiVersion: BIMCRAFT_API_VERSION, makeApi: (b, a) => makeBimcraftApi(b, a, full) };
  for (const k of ['packages', 'storage', 'importer', 'fetchJson', 'base', 'locale', 'timeout']) if (ctx[k] !== undefined) opts[k] = ctx[k];
  if (ctx.bundledOnly ?? bundledOnly()) opts.packages = NO_PACKAGES;
  if (!ctx.verify) installTrust(AddonLoader); else AddonLoader.verify = ctx.verify;
  const loader = new AddonLoader(opts);
  // 1.6 (#1997): add-on assistant tools reach host.control (ctx.control) only with the person's grant for that add-on and version (Settings › Add-ons)
  const storage = ctx.grantStorage !== undefined ? ctx.grantStorage : (() => { try { return globalThis.localStorage || null; } catch { return null; } })();
  full.toolHub = makeToolHub({ control: ctx.control || null, storage, info: (aid) => { const e = loader.list().find((x) => x.id === aid && (x.state === 'active' || x.state === 'ready')); return e ? { name: e.name, version: e.version, signed: e.reason !== 'unsigned-dev' } : null; } });
  const importerFor = (name) => { const n = String(name || '').toLowerCase(); return [...registry.importers.values()].find((e) => e.extensions.some((x) => n.endsWith(x))) || null; };
  const api = {
    loader,
    toolHub: full.toolHub,   // 1.6 (#1997): Settings › Add-ons lists, grants and revokes add-on assistant tools through it
    list: () => loader.list(), installPackage: (p) => loader.installPackage(p), uninstall: (id) => loader.uninstall(id),
    onChange: (fn) => { registry.listeners.add(fn); const off = loader.on(fn); return () => { registry.listeners.delete(fn); off(); }; },
    runCommand(key) { const c = full.commands.get(String(key)); if (!c) return false; try { c.run(); } catch (e) { console.warn('add-on command failed:', e); } return true; },   // i18n-ignore
    commandList: () => [...full.commands.entries()].map(([key, c]) => ({ key, addon: c.addon, name: c.name, label: c.label })),
    async propsSections(selection, model) {
      const out = [];
      for (const s of full.props.values()) {
        let fields;
        try { fields = await s.fields([...selection], model); } catch (e) { console.warn('add-on Properties section failed:', e); continue; }   // i18n-ignore
        if (!Array.isArray(fields) || !fields.length) continue;
        out.push({ key: s.key, label: s.label, fields: fields.filter((f) => f && typeof f.label === 'string').map((f) => ({ label: f.label, value: f.value === null || f.value === undefined ? '' : String(f.value), ...(typeof f.edit === 'function' ? { edit: f.edit } : {}) })) });
      }
      return out;
    },
    panelTabs: () => [...full.tabs.entries()].map(([key, x]) => ({ key, addon: x.addon, title: x.title })),
    importers: () => [...registry.importers.values()],
    exporters: () => [...registry.exporters.values()],
    importerFor,
    /** An add-on importer for this file → true when it opened it as IFC. */
    async openFromAddon(file) {
      const imp = importerFor(file?.name);
      if (!imp) return false;
      // Owner 2026-12-13: "anything that takes longer than 2 seconds should have [a spinner or progress bar]". An importer (the Revit reader: seconds to
      // minutes) runs its engine on this thread, so a delayed card could never open in time: the card opens at once, is painted, then the read starts.
      // The moving stripe runs off the page's thread (app-busy.js), so it keeps moving while the engine works. No Stop: the engine cannot be interrupted.
      const { busy } = await import('../app-busy.js');   // the size sits at the far right of the time line (owner 2026-12-14); the heading is "Reading <file>…"
      const { t } = await import('../i18n.js');
      const size = file.size >= 1e6 ? (file.size / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(file.size / 1e3)) + ' KB';
      const paint = () => new Promise((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => setTimeout(r, 0)) : r()));
      // MW.867: an importer that reads in a worker says so (job.canHide, and job.canStop when it honors job.signal): the card then has Hide. Hidden, this
      // call returns at once so the person goes on (ctx.later opens the model when the read ends and the app is free).
      let hid; const hidden = new Promise((r) => { hid = r; });
      const reading = busy({ title: t('fed.reading', { file: file.name }), detail: size, delayMs: 0, onHide: () => hid('hidden') }, async (job) => {
        job.canStop(false); job.progress(null); await paint(); await paint();
        let data;
        try { data = await imp.read(file, job); } catch (e) { if (job.stopped) return null; throw e; }
        if (job.stopped) return null;
        if (!data || !(data.ifc instanceof Uint8Array)) throw new Error('the add-on\'s importer returned no IFC bytes');   // i18n-ignore
        return data;
      });
      // owner 2026-12-14: the document keeps the file's own name ("SOR-Architectural.rvt"); the model is IFC inside, and Save as IFC names it .ifc
      const show = async (data) => { if (data) await ctx.openIfc(data.ifc, String(data.name || file.name.replace(/\.[^.]+$/, '') + '.ifc'), file.name); };
      if ((await Promise.race([reading.then(() => 'read'), hidden])) === 'hidden' && ctx.later) {
        reading.then((data) => ctx.later(() => show(data)), (e) => ctx.later(() => { throw e; }));   // a failure still shows its message
        return true;
      }
      await show(await reading);
      return true;
    },
    /** What an exporter's write() gets. */
    exportInput: (name) => ({ save: () => ctx.editor()?.save() ?? null, name: name || ctx.name() }),
    changed: (why) => { for (const fn of full.changeListeners) fn(why); },
  };
  if (typeof window !== 'undefined' && !ctx.noGlobal) window.ccAddons = api;
  loader.on(() => full.toolHub.refresh());   // 1.6 (#1997): a granted add-on's tools once it is active (its tools.add ran while it was still starting)
  await loader.start();
  full.toolHub.refresh();
  return api;
}
