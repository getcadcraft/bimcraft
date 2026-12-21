/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — errors here are for add-on developers; every word a person reads comes from the add-on or the app's language file. */
/**
 * bimcraft-api-more.js — BimCraft add-on API 1.6 (0.12, suggestion #1997): equipment, fixtures, electrical devices and refrigerant
 * line sets as public calls, so an add-on no longer imports the app's own modules (`host:` imports) for them; and assistant tools
 * from add-ons (ADDONS-SPEC § 11) behind a grant the person gives per add-on, keeps, sees and takes back. DOM-free: bin/test-bimcraft.mjs
 * --addonapi16 runs it in Node. bimcraft-api.js merges it into each add-on's api; the reference for authors is the help topic
 * `addon-api` (help/addon-api.md).
 *
 * 1.7 (0.13 FX.746; an addition for add-ons that feature-test `typeof api.analysis`): the structural analysis the person runs in Analysis, for an add-on that makes loads:
 *   api.analysis.read()                              → { settings, elements: [{ gid, cls, type, name, a, b, size, section }] }   settings = the project's CadCraft_Analysis (or null);
 *                                                      elements = the beams, columns and members the analysis reads, axis ends a → b in the model's world mm (Z up), size = the section's largest side
 *   api.analysis.provideLoads(owner, cases)          → Promise<{ cases, loads }>   ONE undo step. owner = the add-on's short id (kept in the label); cases [{ id (≤ 20 characters),
 *                                                      name, kind dead|live|…, selfWeight?, loads: [{ type: 'node', at: [x, y, z] (world mm), F: [Fx, Fy, Fz, Mx, My, Mz] (N, N·mm) }] }]. The cases are
 *                                                      MERGED into the settings by id: a case with the same id is replaced whole, nothing else is touched (a model with no settings starts from
 *                                                      the Analysis panel's own Dead and Live). Member loads (udl, point) are accepted as the Analysis stores them. The add-on owns the ids it sends.
 *
 * Every write is ONE undo step labelled "<add-on name>: <what>", through the same ops the person's tools commit (no second copy):
 *   api.mep.equipmentKinds()                         → [{ kind, values: [{ name, type, default, choices? }] }]
 *   api.mep.placeEquipment({ storey, kind, values?, x, y, z?, rot?, tag?, name? }) → Promise<{ guid, created }>   (mep/equipment.js placeEquipment)
 *   api.mep.changeEquipment(guid, { values?, x?, y?, z?, rot?, tag? }) → Promise<{ guid }>                  (changeEquipment)
 *   api.mep.removeEquipment([guid…])                 → Promise<{ n }>                                       (removeEquipment)
 *   api.mep.lineSetFor(kW)                           → { liquid, gas } ACR sizes (the line set table in force; mep/hvac.js lineSetFor)
 *   api.mep.placeLineSet(guidA, guidB)               → Promise<{ guids, created }>   the liquid and gas runs between two split / VRF units or
 *                                                      refnets on one level, as MEP › Line set draws them (hvac.js planLineSet + placeRun)
 *   api.fixtures.kinds()                             → [{ kind, ifc, dfu, trapIn, uhc, dnMin }]          (mep/fixtures.js)
 *   api.fixtures.families()                          → [{ key, name, fixture, starter }]   families a fixture can be placed from
 *   api.fixtures.list()                              → [{ guid, family, fixture, storey (GlobalId), x, y, z, rot, size }]
 *   api.fixtures.place({ storey, family, values?, x, y, rot? }) → Promise<{ guid, created }>              (family-ops.js placeFamily)
 *   api.elec.kinds()                                 → [{ kind, mount }]                                    (res-elec.js DEVICES)
 *   api.elec.devices()                               → [{ guid, kind, tag, storey (GlobalId), at, height, circuit, load, wall, controls }]
 *   api.elec.placeDevices([{ storey, kind, at, wall?, height?, angle?, circuit?, load?, tag? }]) → Promise<{ guids }>   one step for all;
 *                                                      a wall device lands on the nearest wall face within 600 mm, as a click does
 *   api.elec.changeDevice(guid, { tag?, circuit?, load?, height?, at?, angle? }) → Promise<{ guid }>
 *   api.elec.removeDevices([guid…])                  → Promise<{ n }>
 *   api.tools.add({ name, title?, description, group: 'read' | 'edit' | 'save' | 'export', inputSchema?, run(args) }) → off()
 *       an assistant tool `addon_<id>_<name>`. It is offered to assistants ONLY while the person has granted this add-on its tools
 *       (Settings › Add-ons › Assistant tools from add-ons); the grant is per add-on and per version, kept in this browser, listed with
 *       the add-on's tool names, and taken back with one click. Settings › Assistants still decides the groups (read, edit, …).
 *   api.tools.granted()                              → bool   whether the person has granted this add-on's tools
 */
import { EQUIPMENT, equipmentDefaults, placeEquipment, changeEquipment, removeEquipment, readEquipment } from '../mep/equipment.js';
import { planLineSet, chainOps, lineSetFor, roleOf } from '../mep/hvac.js';
import { placeRun } from '../mep-model.js';
import { readPorts } from '../mep/ports.js';
import { FIXTURES } from '../mep/fixtures.js';
import { placeFamily, readFamilyElements, unhostedFamilies } from '../family-ops.js';
import { familyFor } from '../family-model.js';
import { DEVICES, KINDS as DEVICE_KINDS, wallSpot, readDevices, placeDevices, changeDevice, removeDevices } from '../res-elec.js';
import { readWalls } from '../model-walls.js';
import { readFrameElements, readAnalysis, writeAnalysis } from '../analysis-bim.js';   // 1.7 (0.13 FX.746): analysis.read / provideLoads
import { defaultAnalysis, cleanAnalysis } from '../frame/frame-panel.js';
import { ModelWriter } from '../model-write.js';
import { val } from '../ifc-util.js';
import { makeGrants as sharedGrants, makeToolHub as sharedToolHub, makeToolsApi } from './tool-hub.js';   // AC.23: one implementation for BimCraft and CadCraft (canonical public_html/assets/js/addons-tool-hub.js)

const clone = (v) => (v === undefined || v === null ? v ?? null : JSON.parse(JSON.stringify(v)));
export const GRANTS_KEY = 'bimcraft.addonToolGrants';

/** The grants the person gave (addons-tool-hub.js makeGrants), kept under BimCraft's own storage key. */
export const makeGrants = (storage) => sharedGrants(storage, GRANTS_KEY);

/**
 * The extra parts of one add-on's api. h = { needEditor(), writer(), commit(op, label) → Promise<op result>, addonName, id, version,
 * signed, track(fn), toolHub } where toolHub = the app's registry of add-on tools (makeToolHub below), shared by every add-on.
 */
export function moreApi(h) {
  const made = (r) => { const m = r?.made instanceof Map ? r.made : new Map(); return { guids: [...m.keys()], created: [...(r?.ids || [])] }; };
  const label = (what) => h.addonName + ': ' + String(what || '').slice(0, 120);
  const storeyGuid = (w, sid) => (sid === null || sid === undefined ? null : w.guidOf ? w.guidOf(sid) : val(w.api.GetLine(w.mid, sid, false)?.GlobalId));
  const guids = (list, what) => { if (!Array.isArray(list) || !list.length || list.length > 2000) throw new Error(what + ': 1 to 2000 GlobalIds'); return list.map(String); };

  const mep = {
    equipmentKinds: () => Object.entries(EQUIPMENT).map(([kind, def]) => clone({ kind, values: (def.fields || []).map(([name, type, d]) => ({ name, type: Array.isArray(type) ? 'choice' : String(type), ...(Array.isArray(type) ? { choices: type } : {}), default: equipmentDefaults(kind)?.[name] ?? d })) })),
    async placeEquipment(spec = {}) {
      const s = spec && typeof spec === 'object' ? spec : {};
      if (!EQUIPMENT[s.kind]) throw new Error('mep.placeEquipment: kind is one of ' + Object.keys(EQUIPMENT).join(', '));
      if (![s.x, s.y].every(Number.isFinite)) throw new Error('mep.placeEquipment: x and y in mm (the storey\'s plan)');
      h.needEditor();
      const r = await h.commit(placeEquipment({ storey: String(s.storey || ''), kind: s.kind, values: s.values && typeof s.values === 'object' ? clone(s.values) : {}, x: Number(s.x), y: Number(s.y), z: Number(s.z) || 0, rot: Number(s.rot) || 0, tag: String(s.tag || '').slice(0, 40), ...(s.name ? { name: String(s.name).slice(0, 120) } : {}) }), label(s.label || s.kind));
      const m = made(r);
      return { guid: m.guids[0] ?? null, created: m.created };
    },
    async changeEquipment(guid, changes = {}) {
      const c = changes && typeof changes === 'object' ? changes : {};
      const ch = {};
      for (const k of ['x', 'y', 'z', 'rot']) if (c[k] !== undefined) { if (!Number.isFinite(Number(c[k]))) throw new Error('mep.changeEquipment: ' + k + ' is a number'); ch[k] = Number(c[k]); }
      if (c.tag !== undefined) ch.tag = String(c.tag).slice(0, 40);
      if (c.values && typeof c.values === 'object') ch.values = clone(c.values);
      if (!Object.keys(ch).length) throw new Error('mep.changeEquipment: (guid, { values, x, y, z, rot, tag })');
      h.needEditor();
      await h.commit(changeEquipment(String(guid), ch), label(c.label || 'equipment changed'));
      return { guid: String(guid) };
    },
    async removeEquipment(list) {
      const g = guids(list, 'mep.removeEquipment');
      h.needEditor();
      const have = new Set(readEquipment(h.writer()).map((e) => e.guid)), n = g.filter((x) => have.has(x)).length;
      if (n) await h.commit(removeEquipment(g), label(n + ' equipment removed'));
      return { n };
    },
    lineSetFor: (kw) => { if (!(Number(kw) > 0)) throw new Error('mep.lineSetFor: (kW > 0)'); return clone(lineSetFor(Number(kw))); },
    async placeLineSet(guidA, guidB) {
      h.needEditor();
      const w = h.writer(), eqs = readEquipment(w);
      const two = [String(guidA), String(guidB)].map((g) => eqs.find((e) => e.guid === g));
      if (two.some((e) => !e)) throw new Error('mep.placeLineSet: two equipment GlobalIds (split / VRF units or refnets)');
      const rank = { outdoor: 0, refnet: 1, indoor: 2 };
      two.sort((a, b) => (rank[roleOf(a.kind)] ?? 9) - (rank[roleOf(b.kind)] ?? 9));
      if (two[0].storey !== two[1].storey) throw new Error('mep.placeLineSet: both on one level');
      const free = new Set();
      for (const p of readPorts(w)) if (p.role === 'equipment' && !p.connectedTo) free.add(p.owner + '#' + p.portName);
      const plan = planLineSet(two[0], two[1], { free });
      if (plan.error) throw new Error('mep.placeLineSet: ' + plan.error);
      const storey = storeyGuid(w, two[0].storey);
      const r = await h.commit(chainOps(plan.runs.map((x) => placeRun({ storey, kind: 'pipe', system: x.system, mat: x.mat, cls: x.cls, size: x.size, points: x.points, ends: x.ends }))), label('line set'));
      return made(r);
    },
  };

  const isFixtureFamily = (w, key) => { const f = familyFor(w, key); return f && f.host !== 'wall' && (f.fixture || f.kind === 'fixture') ? f : null; };
  const fixtures = {
    kinds: () => Object.entries(FIXTURES).map(([kind, x]) => clone({ kind, ifc: x.ifc, dfu: x.dfu, trapIn: x.trapIn, uhc: x.uhc, dnMin: x.dnMin })),
    families() {
      const w = h.writer();
      return unhostedFamilies(w).map((f) => ({ f, fam: isFixtureFamily(w, f.key) })).filter((x) => x.fam).map(({ f, fam }) => clone({ key: f.key, name: f.name, fixture: fam.fixture || null, starter: !!f.starter }));
    },
    list() {
      const w = h.writer(), out = [];
      for (const e of readFamilyElements(w)) { const fam = isFixtureFamily(w, e.family); if (fam) out.push(clone({ guid: e.guid, family: e.family, fixture: fam.fixture || null, storey: storeyGuid(w, e.storey), x: e.x, y: e.y, z: e.z, rot: e.rot, size: e.size })); }
      return out;
    },
    async place(spec = {}) {
      const s = spec && typeof spec === 'object' ? spec : {};
      h.needEditor();
      if (!isFixtureFamily(h.writer(), String(s.family || ''))) throw new Error('fixtures.place: family is the key of a fixture family (fixtures.families())');
      if (![s.x, s.y].every(Number.isFinite)) throw new Error('fixtures.place: x and y in mm (the storey\'s plan)');
      const r = await h.commit(placeFamily({ storey: String(s.storey || ''), family: String(s.family), values: s.values && typeof s.values === 'object' ? clone(s.values) : {}, x: Number(s.x), y: Number(s.y), rot: Number(s.rot) || 0 }), label(s.label || 'fixture'));
      const m = made(r);
      return { guid: m.guids[0] ?? null, created: m.created };
    },
  };

  const elec = {
    kinds: () => DEVICE_KINDS.map((kind) => ({ kind, mount: DEVICES[kind].mount })),
    devices() {
      const w = h.writer();
      return readDevices(w).map((d) => clone({ guid: d.guid, kind: d.kind, tag: d.tag, storey: storeyGuid(w, d.storey), at: d.at, angle: d.angle, height: d.height, circuit: d.circuit, load: d.load, wall: d.wall || null, controls: d.controls || [] }));
    },
    async placeDevices(list) {
      if (!Array.isArray(list) || !list.length || list.length > 500) throw new Error('elec.placeDevices: 1 to 500 devices');
      h.needEditor();
      const w = h.writer();
      const specs = list.map((d0, i) => {
        const d = d0 && typeof d0 === 'object' ? d0 : {};
        const D = DEVICES[d.kind];
        if (!D) throw new Error('elec.placeDevices[' + i + ']: kind is one of ' + DEVICE_KINDS.join(', '));
        if (!Array.isArray(d.at) || !d.at.slice(0, 2).every(Number.isFinite)) throw new Error('elec.placeDevices[' + i + ']: at [x, y] mm');
        const sid = w.byGuid(String(d.storey || ''));
        if (!sid) throw new Error('elec.placeDevices[' + i + ']: storey is a level\'s GlobalId');
        let sp = { at: [Number(d.at[0]), Number(d.at[1])], angle: Number.isFinite(d.angle) ? Number(d.angle) : (D.mount === 'wall' ? 0 : Math.PI / 2) };
        if (D.mount === 'wall') {
          const walls = readWalls(w, sid).map((x) => ({ guid: x.guid, a: x.a, b: x.b, t: x.t })), pool = d.wall ? walls.filter((x) => x.guid === d.wall) : walls;
          const hit = wallSpot(pool, sp.at, 600);
          if (!hit) throw new Error('elec.placeDevices[' + i + ']: a ' + d.kind + ' needs a wall face within 600 mm of at');
          sp = { at: hit.at, angle: hit.angle, wall: hit.wall, side: hit.side, offset: hit.offset };
        }
        return { level: String(d.storey), kind: d.kind, units: 'mm', circuit: String(d.circuit ?? ''), ...(Number.isFinite(d.height) ? { height: Number(d.height) } : {}), ...(Number.isFinite(d.load) ? { load: Number(d.load) } : {}), ...(d.tag ? { tag: String(d.tag).slice(0, 20) } : {}), ...sp };
      });
      const r = await h.commit(placeDevices(specs), label(specs.length + ' device' + (specs.length > 1 ? 's' : '')));
      return { guids: made(r).guids };
    },
    async changeDevice(guid, changes = {}) {
      const c = changes && typeof changes === 'object' ? changes : {}, ch = {};
      for (const k of ['tag', 'circuit']) if (c[k] !== undefined) ch[k] = String(c[k]).slice(0, 20);
      for (const k of ['load', 'height', 'angle']) if (c[k] !== undefined) { if (!Number.isFinite(Number(c[k]))) throw new Error('elec.changeDevice: ' + k + ' is a number'); ch[k] = Number(c[k]); }
      if (Array.isArray(c.at) && c.at.slice(0, 2).every(Number.isFinite)) ch.at = [Number(c.at[0]), Number(c.at[1])];
      if (!Object.keys(ch).length) throw new Error('elec.changeDevice: (guid, { tag, circuit, load, height, at, angle })');
      h.needEditor();
      await h.commit(changeDevice(String(guid), ch), label(c.label || 'device changed'));
      return { guid: String(guid) };
    },
    async removeDevices(list) {
      const g = guids(list, 'elec.removeDevices');
      h.needEditor();
      const have = new Set(readDevices(h.writer()).map((d) => d.guid)), n = g.filter((x) => have.has(x)).length;
      if (n) await h.commit(removeDevices(g), label(n + ' device' + (n > 1 ? 's' : '') + ' removed'));
      return { n };
    },
  };

  const analysis = {
    read() {
      const w = h.writer();
      const settings = readAnalysis(w.W, w.api, w.mid);
      const r = readFrameElements(w.W, w.api, w.mid);
      return clone({ settings, elements: r.elements.map((e) => ({ gid: e.gid, cls: e.cls, type: e.type, name: e.name, a: e.a, b: e.b, size: e.size, section: e.sec?.name || '' })), slabs: r.slabs || [], walls: r.walls || [] });   // FX.1359: slabs and walls too (the fixing finder)
    },
    async provideLoads(owner, cases) {
      if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(String(owner))) throw new Error('analysis.provideLoads: owner is the add-on\'s short id');
      if (!Array.isArray(cases) || !cases.length || cases.length > 10) throw new Error('analysis.provideLoads: 1 to 10 cases');
      h.needEditor();
      const w = h.writer();
      const english = { 'frame.case.dead': 'Dead', 'frame.case.live': 'Live', 'frame.case.dl': 'Dead + Live' };
      const have = readAnalysis(w.W, w.api, w.mid) || defaultAnalysis((k) => english[k] || k);
      const mine = cases.map((c) => ({ id: String(c && c.id || '').slice(0, 20), name: String(c && c.name || c && c.id || ''), kind: c && c.kind, selfWeight: Number(c && c.selfWeight) || 0, loads: Array.isArray(c && c.loads) ? c.loads : [] }));
      if (mine.some((c) => !c.id)) throw new Error('analysis.provideLoads: every case needs an id');
      const ids = new Set(mine.map((c) => c.id));
      const byId = new Map(mine.map((c) => [c.id, c])), seen = new Set();
      const next = have.cases.map((c) => { if (!byId.has(c.id)) return c; seen.add(c.id); return byId.get(c.id); });   // a case with the same id is replaced where it stands
      const merged = cleanAnalysis({ ...have, cases: [...next, ...mine.filter((c) => !seen.has(c.id))] });
      if (!merged) throw new Error('analysis.provideLoads: the analysis settings could not be read');
      const kept = new Set(merged.cases.map((c) => c.id));
      if (mine.some((c) => !kept.has(c.id))) throw new Error('analysis.provideLoads: too many cases in the analysis (50)');
      await h.commit(writeAnalysis(JSON.stringify(merged)), label('loads from ' + owner));
      return { cases: mine.length, loads: merged.cases.filter((c) => ids.has(c.id)).reduce((n, c) => n + c.loads.length, 0) };
    },
  };

  const tools = makeToolsApi(h);
  return { mep, fixtures, elec, tools, analysis };
}

/** The app's registry of add-on tools (addons-tool-hub.js makeToolHub), with BimCraft's grants key. */
export const makeToolHub = (o = {}) => sharedToolHub({ ...o, grantsKey: GRANTS_KEY });
