/* SPDX-License-Identifier: Apache-2.0 */
/**
 * main.js — the Building regulations add-on for BimCraft (0.8 REG.1, owner 2026-10-25; docs/0.8-ZA-STANDARDS.md § 1a), on add-on API 1.2. Since 0.8 (regs_PART_3) the screens live in lib/ui.js, shared with the other apps; this file is BimCraft's adapter.
 * Off until the person switches it on (Settings › Add-ons). It fills the building-regulations hook (rules-hook.js through api.rules):
 *
 *   Settings    Building regulations (owner 2026-10-26): the packs as a checkbox tree in sets by place (country, then the state, county and
 *               city packs under it), each pack opening to its trust state, edition, source, maker, price and rules; paid packs and sets
 *               with paid packs are marked; how ticked packs that disagree are handled; "Upload a regulations file" adds a pack of the
 *               person's own (kept on this computer, "Your pack", never shown as reviewed)
 *   Stairs      a new stair starts from the tightest riser and tread of the ticked packs; Properties says what each ticked pack makes of it
 *   Schedules   "Building regulations": every named room (wall height, window and openable area) and every stair against each ticked pack
 *   Check stairs  0.14 MW.219 (lib/stairs-ui.js): every stair in one table, Select failing, Fit to the rules; a button in the
 *               Regulations tab and in the Stair tool's options
 *   Assistant   regulations_check (0.14 MW.255; lib/agent.js): the same check as data for the person's own assistant, only with their grant
 *   Problems    the same check, live: each rule a stair or room does not meet is a regulation problem in the shell's ⚠ panel, with the
 *               pack, edition and clause (provider.problems / provider.packs; core BimCraft re-checks after each edit)
 *
 * The packs are data (packs/*.json, format lib/regs.js): numbers, units and clause numbers, never the standard's text. Today they are
 * the files beside this add-on and the person's uploads; they are meant to come from LibraryCraft as their own kind of item, so loading
 * goes through ONE place (lib/active.js) and a library source changes nothing else. A guide only: the registered professional and the
 * local authority decide.
 *
 *   Global      Settings › Global › Building regulations (owner decision 8): a tree of the Library's countries, each a checkbox (ticked =
 *               installed on this computer for every app, lib/library.js) opening to its packs; Check for updates
 *   Panel       the Regulations tab in the right panel (owner decision 7): the listed packs by country, each ticked or not for THIS drawing
 *               and opening to its rules (each a checkbox); how disagreeing packs combine; Use my defaults. Saved in the IFC as
 *               CadCraft_Regulations on IfcProject (Settings = JSON {format cc-regs-drawing, packs, rulesOff, mode, versions}), one undo step
 */
import { setActivePacks, activeIds, profiles, onRegsChange, packVersion, setLimitsApplier, setAppliesFilter, mode as regsMode } from './lib/active.js';
import { stairLimitsFrom, strictest, setReleaseCheck } from './lib/regs.js';
import { validatePackVersion } from '../../packver.js';   // BK.153/154: the shared pack version + changelog rule
import * as BK from '../../study/breakit.js';   // 0.8 EG.31: escape routes through the pack's egress rule (lib/study, copied by tools/study/sync.mjs bimcraft)
import { routeFindings } from './lib/route.js';
import { travelRows } from './lib/travel.js';   // 0.13 FX.722: escape travel distance
import { readRamps } from '../../model-ramps.js';   // 0.13 FX.722: ramp gradients
import { stairRows, guardRows, roomRows, doorRows, accessRows, elecRows, foundRows, framingRows, joistRows, rafterRows, ceilingJoistRows, energyRows, regsSchedule, limitText } from './lib/check.js';
import { setupRegs, mountRegsUi, packLabel, pct } from './lib/ui.js';
import { mountStairCheck, readStairHeadrooms } from './lib/stairs-ui.js';   // 0.14 MW.219: Check stairs
import { parseMarkdown } from '../../doc-template.js';
import { docPdf } from '../../doc-pdf.js';
import { wallTypes, typeName } from '../../model-walls.js';
import { readDerived } from '../../model-slabs.js';
import { LAMBDA } from '../../energy-bim.js';   // keyword → conductivity, for the energy rows
import { readRailings } from '../../res-railing.js';   // 0.11 T24.7: the guards drawn on a level
import { readDevices } from '../../res-elec.js';   // tier 3: outlets, lights and alarms the electrical tools placed
import { readFoundations, foundationParams, loadsOn } from '../../res-foundation.js';   // tier 3: footings and slabs
import { readFraming, LUMBER_PSET } from '../../res-framing.js';   // tier 3: wall studs and headers
import { regsProblems, packRef } from './lib/problems.js';   // 0.7.1 → 0.8: the shell's Problems (docs/0.8-PROBLEMS-SPEC.md § Regulations)
import { useStairLimits, readStairs, stairLayout, stairHeight } from '../../res-stair.js';
import { checkResult, storeysOf } from './lib/agent.js';   // 0.14 MW.255: the check as an assistant reads it
import { snapshotModel, loopsOf } from '../../model-ops.js';
import { activeTji, tjiMaxSpan } from '../../tji-table.js';   // GH.3-E: used only while the person has loaded a joist maker's table
/** The loaded TJI table as the joist check wants it, or null (then TJI joists stay skipped, as before). */
const tjiForRules = () => { const a = activeTji(); return a ? { table: a.table, caseId: a.caseId, maxSpan: (size, spacing) => { const h = tjiMaxSpan(a.table, size, spacing, a.caseId); return h ? { span: h.span, name: a.table.id + ' (' + a.table.edition + ')' } : null; } } : null; };
import { fmtLen, fmtArea, getDisplayUnits } from '../../model-units.js';   // the person's units (7¾" or 197 mm), as the rest of BimCraft writes them

const PSET = 'CadCraft_Regulations';

export async function activate(api) {
  setReleaseCheck(validatePackVersion);   // a pack's release record is checked by the one shared validator
  setLimitsApplier(useStairLimits);   // the engine (lib/active.js) has no app imports; BimCraft applies the limits through its stair tool
  const t = api.t;
  setAppliesFilter(['stair', 'railing', 'room', 'door', 'window', 'ramp', 'building', 'storey', 'foundation', 'wall', 'header', 'floor', 'roof'], { sections: true });   // the packs for drawing practice, zoning, roads and connections belong to the other apps
  await setupRegs(api);
  api.onDeactivate(() => useStairLimits(null));

  // The model's electrical devices, read once per model change (the checks run often; the model changes less)
  let devCache = null;
  let rampCache = null, foundCache = null, frameCache = null, typeCache = null, railCache = null;
  api.model.onChange(() => { rampCache = null; railCache = null; devCache = null; foundCache = null; frameCache = null; typeCache = null; });
  const devices = () => {
    if (devCache) return devCache;
    try { devCache = api.model.current() ? api.model.read((w) => readDevices(w)) || [] : []; } catch (e) { devCache = []; }
    return devCache;
  };
  const railings = () => {
    if (railCache) return railCache;
    try { railCache = api.model.current() ? api.model.read((w) => readRailings(w)) || [] : []; } catch (e) { railCache = []; }
    return railCache;
  };
  const ramps = () => {
    if (rampCache) return rampCache;
    try { rampCache = api.model.current() ? api.model.read((w) => readRamps(w)) || [] : []; } catch (e) { rampCache = []; }
    return rampCache;
  };
  const foundations = () => {
    if (foundCache) return foundCache;
    try {
      foundCache = api.model.current() ? api.model.read((w) => readFoundations(w).map((f) => {
        const loads = loadsOn(w, f.storey);
        return { ...f, loads, params: foundationParams(f.kind, f.stored, loads) };
      })) || [] : [];
    } catch (e) { foundCache = []; }
    return foundCache;
  };
  const typesByKey = () => {   // the wall types in the model (starter + the model's own), by key
    if (typeCache) return typeCache;
    try { typeCache = new Map((api.model.current() ? api.model.read((w) => wallTypes(w)) || [] : []).map((x) => [x.key, x])); } catch (e) { typeCache = new Map(); }
    return typeCache;
  };
  const framings = () => {
    if (frameCache) return frameCache;
    try {
      frameCache = api.model.current() ? api.model.read((w) => (() => { const roofs = readDerived(w).roofs; return readFraming(w).filter((f) => f.kind === 'wall' || f.kind === 'floor' || f.kind === 'roof').map((f) => ({ guid: f.guid, kind: f.kind, storey: f.storey, host: f.host, spacing: f.spacing, pitch: f.kind === 'roof' ? roofs.find((r) => r.guid === f.host)?.pitch ?? 0 : 0,
        pieces: f.parts.map((pid) => { const ps = w.readPset(pid, LUMBER_PSET) || {}; const l = w.api.GetLine(w.mid, pid, false);
          return { role: String(ps.Role || ''), size: String(ps.Size || ''), length: Number(ps.Length) * w.unitMm || 0, guid: l?.GlobalId?.value || '' }; }) })); })()) || [] : [];
    } catch (e) { frameCache = []; }
    return frameCache;
  };
  // 0.14 MW.219: the clear height over each stair, measured once per model change and only for a pack that has a headroom rule
  let headCache = null;
  api.model.onChange(() => { headCache = null; });
  const headroomsFor = (prof, stairs) => {
    if (!prof.rule('stair.headroom.min') || !stairs?.length) return () => undefined;
    const key = stairs.map((s) => s.guid + ':' + (s.parts || []).join()).join('|');
    if (!headCache || headCache.key !== key) {
      let map = {};
      try { map = api.model.current() ? api.model.read((w) => readStairHeadrooms(w)) || {} : {}; } catch (e) { map = {}; }
      headCache = { key, map };
    }
    return (st) => headCache.map[st.guid];
  };
  let lastCtx = null;   // the last model the app had checked (the code summary sheet reads it)
  const allRows = (prof, { snap, loops, stairs, levelName, stairWord }) => [
    ...stairRows(stairs, prof, { whereOf: (st) => stairWord + ' ' + levelName(st.storey), headroomOf: headroomsFor(prof, stairs), walkNote: t('regs.stairs.walk') }), ...roomRows(snap, loops, prof),
    ...doorRows(snap, loops, prof, { where: t('regs.where.egress') }), ...guardRows(railings(), prof, { levelName, word: t('regs.where.guard') }),
    ...accessRows(snap, ramps(), prof, { doorWord: t('regs.where.door'), rampWord: t('regs.where.ramp'), levelName }), ...travelRows(snap, loops, stairs, prof, { levelName }), ...elecRows(snap, loops, devices(), prof),
    ...foundRows(foundations(), prof, { levelName }), ...framingRows(framings().filter((f) => f.kind === 'wall'), snap, loops, prof, { levelName }),
    ...joistRows(framings().filter((f) => f.kind === 'floor'), prof, { levelName, tji: tjiForRules() }),
    ...rafterRows(framings().filter((f) => f.kind === 'roof'), prof, { levelName }), ...ceilingJoistRows(framings().filter((f) => f.kind === 'roof'), prof, { levelName }),
    ...energyRows(snap, prof, { typeOf: (k) => typesByKey().get(k) || null, typeName, lambdaOf: (name) => { const k = name.toLowerCase(); return (LAMBDA.find(([kw]) => k.includes(kw)) || [])[1] ?? null; } })];

  // ---- what the app asks (rules-hook.js): the stair limits are applied by active.js; the rest is asked for, for every ticked pack
  const provider = {
    stairStart() {
      const list = profiles();
      const lim = stairLimitsFrom(list.length > 1 ? strictest(list) : list[0] || null), out = {};
      if (lim.riserMax !== null) out.riserMax = lim.riserMax;
      if (lim.treadMin !== null) out.tread = lim.treadMin;
      return out;
    },
    stairLine(st, layout, fmt) {
      const list = profiles();
      if (!list.length) return null;
      return list.map((prof) => {
        const rows = stairRows([{ ...st, layout }], prof);
        if (!rows.length) return t('regs.st.none', { pack: packLabel(t, prof) });
        const bad = rows.filter((r) => r.ok === false);
        if (!bad.length) return t('regs.st.ok', { pack: packLabel(t, prof), list: rows.map((r) => r.label + ' ' + limitText(r, fmt, t)).join(', ') });
        return t('regs.st.bad', { pack: packLabel(t, prof), list: bad.map((r) => t('regs.st.row', { label: r.label, found: fmt(r.found, r.unit), need: limitText(r, fmt, t) })).join('; ') });
      }).join(' ');
    },
    tag() { const list = profiles(); return list.length ? t('regs.tag', { pack: list.map((p) => packLabel(t, p)).join(', ') }) : ''; },
    schedule({ snap, loops, stairs, levelName, stairWord, fmtLen }) {
      const list = profiles();
      if (!list.length || !snap) return null;
      const rows = list.flatMap((prof) => allRows(prof, { snap, loops, stairs, levelName, stairWord }).map((r) => ({ ...r, pack: prof.name })));
      return { key: 'regs', ...regsSchedule(rows, list, { fmtLen, fmtArea: (m2) => fmtArea(m2 * 1e6, getDisplayUnits()), t }) };
    },
    problems({ snap, loops, stairs, levelName, stairWord, fmtLen }) {
      if (!snap) return [];
      lastCtx = { snap, loops, stairs, levelName, stairWord, fmtLen };
      return profiles().flatMap((prof) => {
        const rows = allRows(prof, { snap, loops, stairs, levelName, stairWord });
        let ways = [];   // EG.31: the way out of every room against the pack's egress door rule (the narrowest door on its best route); nothing when the pack has no such rule
        try { ways = BK.findingProblems(routeFindings(snap, loops, prof, BK).findings, { source: 'bimcraft.regs' }); } catch { /* a model the graph cannot read gives no route findings */ }
        // owner 2026-10-26: a failed regulation rule is a warning ("failed regulation"); a route that meets the rule, however close, is a note, never that label
        ways = ways.map((p) => ({ ...p, severity: p.msg?.key?.endsWith('.fail') ? 'warning' : 'note' }));
        return ways.concat(regsProblems(rows, prof, { t, versionOf: packVersion, fmt: (v, unit) => (unit === 'pct' ? pct(v) : unit === 'm2' ? fmtArea(v * 1e6, getDisplayUnits()) : unit === 'count' ? String(Math.round(v)) : unit === 'deg' ? (Math.round(v * 10) / 10) + '°' : unit === 'ratio' ? String(Math.round(v * 100) / 100) : unit === 'r' ? 'R-' + (Math.round(v * 10) / 10) : unit === 'u' ? 'U-' + (Math.round(v * 100) / 100) : fmtLen(v)) }));
      });
    },
    packs() { return profiles().flatMap((p) => (p.parts || [p]).map((x) => packRef(x, packVersion))).filter(Boolean); },
    /** 0.12 DOME.31 (Design checks): the places of the ticked packs, the building kinds those packs cover and, only when a pack carries one with its dated source,
     *  what a structural review costs there. Core BimCraft asks this; it knows no regulations itself. */
    coverage() {
      const list = profiles(), places = [], covers = new Set(), docs = [];   // 0.14 MW.595: docs = the packs' document names (what the 'covers' list rests on)
      for (const p of list) {
        for (const x of p.parts || [p]) {
          const j = x.jurisdiction || {}, label = [j.name, j.region, j.country].map((v) => String(v || '').trim()).filter((v, i, a) => v && a.indexOf(v) === i).join(', ');
          if (label && !places.includes(label)) places.push(label);
        }
        for (const k of p.covers || []) covers.add(k);
        for (const x of p.parts || [p]) { const d = [x.name, x.edition].filter((v) => v && String(v).trim()).map((v) => String(v).trim()).join(', '); if (d && !docs.includes(d)) docs.push(d); }
      }
      const rv = list.map((p) => p.engineerReview).find(Boolean) || null;
      return { places, docs, covers: [...covers], review: rv ? { text: rv.text, low: rv.low, high: rv.high, currency: rv.currency, source: rv.source } : null };
    },
    /** Opens Settings at the place picker (Settings › Global › Building regulations); false when the settings are not on this page. */
    openPlaces() { try { return !!window.ccShellSettingsAt?.('[data-addon-settings="regs:regs-regions"]'); } catch (e) { return false; } },
  };
  // 0.14 MW.219: Check stairs, opened from the Regulations tab and from the Stair tool's options (rsu-stairs.js)
  const stairCheck = mountStairCheck(api, { profiles, packVersion });
  provider.stairCheck = { label: () => t('regs.stairs.check'), open: () => stairCheck.open() };
  api.rules.provide(provider);
  onRegsChange(() => { api.rules.changed(); stairCheck.refresh(); });

  // ---- 0.14 MW.255: the check for the person's assistant (offered only while the person allows this add-on's tools). It reads the model
  // as it is now (not the last context the Problems panel saw: Draw may be off) and runs the same rows as the panel and the schedule.
  const checkNow = (args) => {
    if (!api.model.current()) throw new Error('No IFC model is open in BimCraft.');   // i18n-ignore: error text for the AI assistant tool, not for a person
    // all of it inside one read: api.model.read copies what it returns (a Map or a function would not survive), so only the answer leaves
    return api.model.read((w) => {
      const snap = snapshotModel(w), loops = new Map();
      for (const l of snap.levels) if ((snap.derived?.spaces || []).some((x) => x.storey === l.id)) loops.set(l.id, loopsOf(w, l.id));
      const stairs = readStairs(w);
      for (const st of stairs) { const lay = stairLayout({ ...st, height: stairHeight(w, st).height }); st.layout = lay.error ? null : lay; }
      const ctx = { snap, loops, stairs, levelName: (id) => snap.levels.find((l) => l.id === id)?.name || '', stairWord: 'Stair', fmtLen: (mm) => fmtLen(mm, getDisplayUnits()) };   // i18n-ignore: read by the assistant
      let storey = null;
      if (args.storey) {
        const s = String(args.storey).trim().toLowerCase(), l = snap.levels.find((x) => x.guid === args.storey) || snap.levels.find((x) => String(x.name).toLowerCase() === s);
        if (!l) throw new Error('No level "' + args.storey + '". Levels: ' + snap.levels.map((x) => x.name).join(', ') + '.');   // i18n-ignore: read by the assistant
        storey = l.id;
      }
      devCache = null; rampCache = null; foundCache = null; frameCache = null; typeCache = null; railCache = null; headCache = null;
      const checked = profiles().map((prof) => {
        let routes = [];
        try { routes = routeFindings(snap, loops, prof, BK).rows; } catch (e) { /* a model the graph cannot read gives no route findings */ }
        return { profile: prof, rows: allRows(prof, ctx), routes };
      });
      const wallStorey = new Map(snap.walls.map((x) => [x.id, x.storey]));
      const storeyOf = storeysOf(snap.walls, snap.openings.map((o) => ({ guid: o.guid, storey: wallStorey.get(o.wall) })), snap.derived?.spaces, stairs, railings(), ramps(), foundations(), framings(),
        framings().flatMap((f) => f.pieces.map((p) => ({ guid: p.guid, storey: f.storey }))), devices());
      return checkResult({ checked, packs: provider.packs(), mode: regsMode(), storeyOf, storey, elements: Array.isArray(args.elements) ? args.elements.map(String) : null });
    });
  };
  if (typeof api.tools?.add === 'function') api.tools.add({
    name: 'regulations_check', group: 'read', title: 'Check against the building regulations', kind: 'check',   // i18n-ignore: read by the assistant
    description: 'Checks the open model against the regulation packs ticked for it and returns each rule not met: rule id and name, clause, the pack it comes from, the figure found, the limit and the GlobalIds of the elements (also what could not be worked out). storey (a level name or GlobalId) or elements (GlobalIds) narrow the answer. Changes nothing. A guide only.',   // i18n-ignore
    inputSchema: { type: 'object', additionalProperties: false, properties: { storey: { type: 'string', maxLength: 255, description: 'Only findings about elements on this level (name or GlobalId).' }, elements: { type: 'array', maxItems: 5000, items: { type: 'string', maxLength: 64 }, description: 'Only findings about these elements (GlobalIds).' } } },   // i18n-ignore
    run: (args) => checkNow(args || {}),
  });


  // ---- the screens (lib/ui.js, the same in every app); this app tells it where its model, units and drawing ticks are
  // the engine's Regulations tab gets the Check stairs button above it (lib/ui.js is the same in every app and is not changed)
  const withStairs = { ...api, ui: { ...api.ui, panelTab: (def) => api.ui.panelTab({ ...def, render: (pane) => { def.render(pane); const row = document.createElement('div'); row.style.padding = '.75rem .75rem 0'; row.append(stairCheck.button()); pane.prepend(row); } }) } };
  mountRegsUi(withStairs, {
    allRows: (prof, ctx) => allRows(prof, ctx),
    ctx: () => lastCtx,
    hasModel: () => !!api.model.current(),
    modelName: () => api.model.current()?.name || '',
    onModelChange: (fn) => api.model.onChange(fn),
    drawing: {   // the drawing's own ticks: CadCraft_Regulations on IfcProject (Settings = JSON text)
      read: () => api.model.read((w) => { const v = w.api.GetLineIDsWithType(w.mid, w.W.IFCPROJECT); return v.size() ? (w.readPset(v.get(0), PSET) || {}).Settings ?? null : null; }),
      write: (label, json) => api.model.write(label, (w) => { const v = w.api.GetLineIDsWithType(w.mid, w.W.IFCPROJECT); if (v.size()) w.upsertPset(v.get(0), PSET, [['Settings', 'IFCTEXT', json]]); }),
    },
    lenText: (mm) => fmtLen(mm, getDisplayUnits()),
    areaText: (m2) => fmtArea(m2 * 1e6, getDisplayUnits()),
    pdf: (md, opts) => docPdf(parseMarkdown(md), opts),
  });
  api.onDeactivate(() => { lastCtx = null; });
}

export function deactivate() { useStairLimits(null); }
