/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * mep-agents.js — the MEP calculations of 0.8 round 2 (EG.1, EG.2, EG.4; session `mep_PART_2`) as tools for the person's assistant, written to the
 * AI tool contract (docs/AI-CONNECT-SPEC.md § 2, rule 34): `<area>_<verb>` names, short descriptions, bounded schemas, a preview for every edit
 * (rollback: one undo step), errors that say what to try next, and results marked as content (rule 36). Each tool runs the SAME function the panel
 * and menu call (mep-calc.js); none has a second copy of the maths. The apps contain no AI: this gives the assistant the engines.
 *
 *   mepTools(env) → [tool definitions]      env = { ed() (an IfcEditor), apply(label, op) → Promise<op result> } as agents.js modelTools(env)
 *
 *   pipes_check     read   supply pipes: fixture-unit demand, velocity, friction, fittings, static, pressure left at each load; Problems; sizes that fix it
 *   ducts_check     read   duct network: flow, velocity, friction, fittings, critical path, damper excess, fan pressure; Problems; sizes that fix it
 *   ducts_fan_check read   0.15 FX.1215: the fan's working point against a typed curve, the balancing table, heat along the ducts (mep-fan-agents.js)
 *   carriers_check  read   cables routed through the drawn trays and conduits, fill per run, the cable schedule (CSV text), Problems
 *   lighting_check  read   illuminance grid per room from the luminaires' IES / LDT files, statistics, targets, Problems
 *   runs_sizes_set  edit   apply sizes to pipe / duct / tray / conduit runs (what a check proposed), one undo step
 *   runs_slope_set  edit   0.15 MW.618: the fall of a pipe, duct or tray run or the heights of its ends; the runs joined to an end that moves go with it
 *   drains_reslope  edit   0.15 MW.618: Slope again from the outlet for every sanitary run, the same refusals as the panel
 *   ducts_add     edit   0.14 MW.352: Route ducts automatically (the panel's run), with the ceiling and inside preferences, the lengths in the answer
 *   loads_set       edit   a fixture's units, an equipment's flow or a diffuser's airflow, kept on the element
 *   photometry_set  edit   an IES / LDT file for luminaires, kept on each element (refused when it does not parse)
 *   carrier_add     edit   a cable tray or conduit run through points on a level
 * Sprinklers (EG.3) are the Fire sprinklers add-on; add-ons cannot register assistant tools yet (asked of ai-core_PART_2 in the log).
 */
import { ToolError } from './host.js';
import { ModelWriter } from './model-write.js';
import { snapshotModel } from './model-ops.js';
import { readRuns, carrierOf, setRunSizes, elementByGuid, setRunSlope, planReslope, reslopeDrains, runVertices } from './mep-model.js';
import { calcHydronic } from './mep/hydronic-model.js';   // MW.1587
import { calcPipes, calcDucts, calcCarriers, calcLighting, setLoad, setPhotometry, placeCarrier, CURVES } from './mep-calc.js';
import { parseCablesCsv, conduitSizes, CONDUIT_TYPES } from './mep/carrier.js';
import { ROOMS_FROM, roomsOrThrow } from './link-agents.js';   // 0.12 FX.481 (/suggest #1990): rooms from the loaded linked models
import { loadedLinks } from './link-source.js';
import { t } from './i18n.js';
import { stockTools } from './mep-stock-agents.js';   // s-3359: the pipe cut plan and purchasing list
import { fanTools } from './mep-fan-agents.js';   // FX.1215: the fan's working point, the balancing table and duct heat, beside ducts_check

const obj = (properties, required = [], description) => ({ type: 'object', ...(description ? { description } : {}), properties, required, additionalProperties: false });
const num = (description, min, max, extra = {}) => ({ type: 'number', description, minimum: min, maximum: max, ...extra });
const XYZ = { type: 'array', items: { type: 'number', minimum: -1e7, maximum: 1e7 }, minItems: 3, maxItems: 3 };
const POINT = { description: 'A point [x, y, z] in millimetres in the world of the model.', ...XYZ };
const SYSTEM = (d) => ({ type: 'string', description: d, minLength: 1, maxLength: 20 });
const LIMIT = 200;
const r2 = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
const r1 = (v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null);

/** Problems for the assistant: text and values only, the people-facing words marked as content (they name things from the file). */
const problemsOut = (list) => list.slice(0, LIMIT).map((p) => ({ code: p.code, severity: p.severity, text: p.text, about: (p.about || []).slice(0, 10).map((a) => a.id), req: p.req, found: p.found, fixes: (p.fixes || []).map((f) => ({ text: f.text, action: f.action, args: f.args })) }));
/** #1992: a calculation note in words, for the assistant's tools (the panel shows t('mepc.note.<key>') in the person's language). */
const NOTE_TEXT = {
  'calc.nounits': (v) => 'The fixture "' + v.fixture + '" has no fixture units: give it some with loads_set, or it adds no demand.',
  'calc.sourceguess': () => 'No equipment port of this system was found to start from, so the first end of a run was taken as the source: pass source to be sure.',
  'calc.sourcefound': (v) => 'Started from port "' + v.port + '" of equipment ' + v.name + '.',
  'calc.inlinenoloss': (v) => 'These in-line parts add no pressure loss here (no coefficient is known for them): ' + v.kinds + '.',
  'calc.loadoff': (v) => 'The load "' + v.load + '" is not on any run of the system, so it was left out.',
  'calc.noairflow': (v) => 'The terminal ' + v.name + ' has no airflow: give it one with loads_set (airflowLps), or it carries no air.',
  'calc.curveexample': () => 'The demand curve is the built-in example, not a code table: pass curveTable "hunter-1940-valves" or your code\'s table as curve.',
  'light.nofile': (v) => 'The luminaire ' + v.guid + ' has no photometric file yet: add one with photometry_set.',
  'calc.llfdefault': () => 'The light loss factor is the default; pass the one for your maintenance plan.',
};
const noteText = (n) => (NOTE_TEXT[n.key] ? NOTE_TEXT[n.key](n.vars || {}) : n.key);
/** Notes as sentences (#1992: they came out as raw keys such as calc.noairflow {"name":"return"}); `key` stays for programs. */
const notesOut = (notes) => (notes || []).map((n) => ({ key: n.key, text: noteText(n) }));
/** FX.891 (b): proposals leave every check under the name runs_sizes_set takes (`run`), so one passes straight back; `guid` stays an accepted alias on the way in. */
const proposalsOut = (list) => (list || []).map(({ guid, ...p }) => ({ run: guid, ...p }));
/** A size in words: a duct "400 x 250 mm" / "round 200 mm", a pipe or conduit "size 3/4". */
const sizeWords = (r) => (r.kind === 'duct' && !r.size ? (r.shape === 'round' ? t('mep.size.round', { w: Math.round(r.w) }) : t('mep.size.duct', { w: Math.round(r.w), h: Math.round(r.h) })) : t('mep.size.named', { size: r.size }));
const runWords = (r) => t('mep.run.named', { system: r.system, kind: r.kind === 'duct' && r.size ? 'conduit' : r.kind, size: sizeWords(r), id: r.guid });
const failed = (res, next) => { throw new ToolError(res.key === 'calc.norun' || res.key === 'calc.nocarrier' ? 'not_found' : 'failed', messages[res.key] || 'The calculation could not run (' + res.key + ').', { next }); };
const messages = {
  'calc.norun': 'There are no runs of that system in the model.', 'calc.nocarrier': 'There is no cable tray or conduit run in the model.',
  'calc.sourceoff': 'The source point is not on any run of the system, within a few centimetres.', 'calc.noluminaire': 'No luminaire has a photometric file yet.',
  'calc.noroom': 'There is no room to check: the open model has no room outline (closed walls), and no loaded linked model gives rooms.',
};

export function mepTools(env) {
  const E = () => { const ed = env.ed(); if (!ed) throw new ToolError('not_open', 'No IFC model is open in BimCraft.', { next: ['Open a model, then call this tool again.'] }); return ed; };
  const W = () => { const ed = E(); return new ModelWriter(ed.W, ed.api, ed.mid); };
  const edit = async (label, op) => { try { return await env.apply(label, op); } catch (e) { throw new ToolError(e?.key ? 'invalid_argument' : 'failed', String(e?.key || e?.message || e), { next: [] }); } };
  const segOut = (s) => ({ run: s.run, from: s.a, to: s.b, lengthM: r2(s.length), flowLps: r2(s.flow * 1000), velocityMs: r2(s.V), frictionPaPerM: r2(s.rate), lossPa: r1(s.dp), size: s.size, status: s.status, needs: s.need ?? undefined });

  return [
    {
      name: 'pipes_check', group: 'read', untrusted: true, title: 'Check supply pipe sizes',
      description: 'Sizes the supply pipes of one system by fixture units and pressure drop: demand per pipe, velocity, friction, fittings, static head and the pressure left at each load, with Problems and the sizes that fix them. Loads are fixtures with units, equipment with a typed flow (loads_set) or extraLoads. The demand curve: curveTable "hunter-1940-valves" (Hunter\'s published curve 1, NBS BMS65, public domain), or the table of the code in force as curve; with neither, a labeled example curve.',
      inputSchema: obj({
        system: SYSTEM('Pipe system key: cw (cold water), hw (hot water), hwr, chw, hhw, gas or fire.'),
        source: { description: 'Where the water enters, a point [x, y, z] in millimeters; default an equipment port that makes the system.', ...XYZ },
        extraLoads: { type: 'array', maxItems: 200, description: 'Loads not in the model: each { key, p: [x, y, z] mm, fu: fixture units, lps: fixed flow in liters per second }.',
          items: obj({ key: { type: 'string', description: 'A short name.', maxLength: 40 }, p: { description: 'Where it draws water, millimetres.', ...XYZ }, fu: num('Fixture units (a number from the code table).', 0, 100000), lps: num('Fixed flow in liters per second.', 0, 10000) }, ['key', 'p']) },
        curve: obj({ unit: { type: 'string', enum: ['gpm', 'lps'], description: 'The unit of the second number of each point.' }, points: { type: 'array', minItems: 2, maxItems: 60, description: 'Rising points [fixture units, flow] from the code table in force.', items: { type: 'array', items: { type: 'number', minimum: 0, maximum: 1e6 }, minItems: 2, maxItems: 2 } } }, ['points'], 'The demand curve of the code in force, from fixture units to flow; the built-in curve is only an example.'),
        curveTable: { type: 'string', enum: Object.keys(CURVES), description: 'A built-in demand curve by name: hunter-1940-valves (Hunter 1940 curve 1, flush valves; conservative for flush-tank systems) or example. Ignored when curve is given.' },
        vmax: num('Highest water velocity allowed, meters per second.', 0.3, 10, { default: 2.4 }),
        availKpa: num('Pressure at the source, kilopascals.', 0, 5000), minKpa: num('Least pressure wanted at a fixture, kilopascals.', 0, 1000),
        limit: { type: 'integer', description: 'Most pipe pieces to return.', minimum: 1, maximum: 1000, default: LIMIT },
      }, ['system']),
      run: (a) => {
        const r = calcPipes(W(), { system: a.system, source: a.source, extraLoads: a.extraLoads, curve: a.curve || a.curveTable, opts: { vmax: a.vmax ?? 2.4, availKpa: a.availKpa, minKpa: a.minKpa } });
        if (!r.ok) failed(r, ['Call runs with system ' + a.system + ' first, or check the system key.']);
        const segs = r.res.segs.map(segOut);
        return { system: a.system, total: segs.length, returned: Math.min(segs.length, a.limit ?? LIMIT), pipes: segs.slice(0, a.limit ?? LIMIT),
          loads: r.res.loads.map((l) => ({ key: l.key, label: l.label, reached: l.reached !== false, lossKpa: r1(l.dpKpa), leftKpa: r1(l.leftKpa), short: !!l.short })),
          worst: r.res.worst ? { key: r.res.worst.key, lossKpa: r1(r.res.worst.dpKpa) } : null, curve: r.res.curve.label,
          problems: problemsOut(r.problems), proposals: proposalsOut(r.proposals), notes: notesOut(r.notes) };
      },
    },
    {
      name: 'hydronic_check', group: 'read', untrusted: true, title: 'Size heating and chilled water pipes',
      description: 'Sizes the two-pipe heating (hhw) or chilled water (chw) pipes from terminal outputs or room loads: flows, proposed sizes, index run, pump duty, balancing.',
      inputSchema: obj({
        system: { type: 'string', enum: ['hhw', 'chw'], description: 'hhw heating, chw chilled water.' },
        supplyC: num('Flow temperature, Celsius.', 0, 100), returnC: num('Return temperature, Celsius.', 0, 100),
      }, ['system']),
      run: (a) => {
        const rooms = globalThis.bimcraftDesignLoads?.(W()) || [];
        const r = calcHydronic(W(), { system: a.system, rooms, settings: { supply: a.supplyC, ret: a.returnC } });
        if (!r.ok) failed(r, ['Draw flow and return pipes of system ' + a.system + ' from a boiler or chiller to the units.']);
        return { system: a.system, note: 'Designer is responsible for confirming values',
          pipes: r.pipes.slice(0, LIMIT).map((p) => ({ run: p.guid, leg: p.leg, flowLps: r1(p.flowLps * 100) / 100, size: p.size, proposed: p.proposed })),
          circuits: r.circuits.slice(0, LIMIT).map((c) => ({ name: c.name, outputW: Math.round(c.outputW), lossKpa: r1(c.totalKpa), surplusKpa: r1(c.surplusKpa), index: c.index })),
          pump: { flowLps: Math.round(r.pump.lps * 1000) / 1000, headKpa: r1(r.pump.headKpa) }, undecided: r.undecided.map((u) => u.id), notes: r.notes.map((n) => n.key) };
      },
    },
    {
      name: 'ducts_check', group: 'read', untrusted: true, title: 'Check duct sizes',
      description: 'Sizes a duct network by equal friction or velocity: airflow per piece from the terminals, velocity, friction, fitting losses, the critical path, the damper excess at each terminal and the fan pressure, with Problems and proposed sizes. Terminal airflows come from loads_set on diffusers and grilles or from terminals. On return, exhaust and outside-air systems the source is found at the fan or air handler inlet and the grilles are the terminals.',
      inputSchema: obj({
        system: SYSTEM('Duct system key: supply, return, exhaust or outside.'),
        source: { description: 'Where air enters the network, a point [x, y, z] in millimeters; default an equipment port that makes the system.', ...XYZ },
        terminals: { type: 'array', maxItems: 500, description: 'Terminals not in the model: each { key, p: [x, y, z] mm, lps: airflow in liters per second }.',
          items: obj({ key: { type: 'string', description: 'A short name.', maxLength: 40 }, p: { description: 'Where air leaves, millimetres.', ...XYZ }, lps: num('Airflow in liters per second.', 0.1, 100000) }, ['key', 'p', 'lps']) },
        method: { type: 'string', enum: ['friction', 'velocity'], description: 'Equal friction (default) or a velocity limit.' },
        ratePaPerM: num('Friction rate for equal friction, pascals per meter.', 0.05, 10, { default: 0.8 }), vmaxMs: num('Velocity limit, meters per second.', 1, 25, { default: 7.5 }),
        equipPa: num('Pressure lost in coils, filters and silencers, pascals.', 0, 5000, { default: 0 }),
        limit: { type: 'integer', description: 'Most duct pieces to return.', minimum: 1, maximum: 1000, default: LIMIT },
      }, ['system']),
      run: (a) => {
        const r = calcDucts(W(), { system: a.system, source: a.source, terminals: a.terminals, opts: { method: a.method || 'friction', rate: a.ratePaPerM ?? 0.8, vmax: a.vmaxMs ?? 7.5, equipDp: a.equipPa ?? 0 } });
        if (!r.ok) failed(r, ['Draw ducts of system ' + a.system + ', or check the system key.']);
        const segs = r.res.segs.map((s) => ({ ...segOut(s), sizeNow: s.size, roundEquivalentNeededMm: s.needDeMm ? Math.round(s.needDeMm) : undefined, aspect: r1(s.aspect) }));
        return { system: a.system, total: segs.length, returned: Math.min(segs.length, a.limit ?? LIMIT), ducts: segs.slice(0, a.limit ?? LIMIT),
          terminals: r.res.terminals.map((t) => ({ key: t.key, reached: t.reached !== false, lossPa: r1(t.dp), damperPa: r1(t.damperPa) })), criticalTerminal: r.res.critical?.key ?? null, fanPa: r1(r.res.fanPa),
          problems: problemsOut(r.problems), proposals: proposalsOut(r.proposals), notes: notesOut(r.notes) };
      },
    },
    {
      name: 'carriers_check', group: 'read', untrusted: true, title: 'Check tray and conduit fill',
      description: 'Routes cables through the cable trays and conduits drawn in the model and reports fill per run against the limits, the cable schedule as CSV text, and Problems. Give cables as CSV text (tag, od in mm, n, from, to; from and to are x,y,z in millimeters or the tag of equipment). Limits are percentages from the code in force.',
      inputSchema: obj({
        cablesCsv: { type: 'string', description: 'Cables as CSV with a header: tag, circuit, type, size, od (outside diameter, millimetres), n (count), from, to.', minLength: 10, maxLength: 200000 },
        conduitLimits: obj({ one: num('Fill limit for one cable, percent.', 1, 100), two: num('Fill limit for two cables, percent.', 1, 100), many: num('Fill limit for more than two, percent.', 1, 100) }, [], 'Conduit fill limits from the code in force; all three together, or leave out for the defaults.'),
        trayPercent: num('Fill limit for trays by area, percent.', 1, 100, { default: 50 }),
        trayMode: { type: 'string', enum: ['area', 'layer'], description: 'area: cross-section percentage; layer: cables in a single layer across the width.' },
      }, ['cablesCsv']),
      run: (a) => {
        const parsed = parseCablesCsv(a.cablesCsv);
        if (!parsed.cables.length) throw new ToolError('invalid_argument', 'The cable list has no valid rows' + (parsed.errors[0] ? ' (first problem: line ' + parsed.errors[0].line + ', ' + parsed.errors[0].key + ')' : '') + '.', { next: ['Use a header row with tag and od columns, e.g. "tag,od,n,from,to".'] });
        const r = calcCarriers(W(), { cables: parsed.cables, limits: a.conduitLimits && a.conduitLimits.one && a.conduitLimits.two && a.conduitLimits.many ? a.conduitLimits : undefined, trayPct: a.trayPercent, mode: a.trayMode });
        if (!r.ok) failed(r, ['Draw trays or conduits with carrier_add first.']);
        return { cables: parsed.cables.length, rowErrors: parsed.errors, fills: r.fills.map((f) => ({ run: f.run, kind: f.kind, label: f.label, cables: f.cables, pct: r1(f.fill.pct), limitPct: f.fill.limitPct, ok: f.fill.ok, biggerConduit: f.bigger?.size })),
          scheduleCsv: r.csv.slice(0, 40000), problems: problemsOut(r.problems), proposals: proposalsOut(r.proposals) };
      },
    },
    {
      name: 'cable_path_get', group: 'read', untrusted: true, title: 'Read the path of a routed cable',
      description: 'The path a cable takes through the cable trays and conduits of the model, worked out on the model as it is now: the carriers in order, the points from the first end to the second (millimeters), the bends with their angle and the length along each carrier. Give tag, or all: true for every cable of the list. The cable list is cablesCsv, or the list typed in Calculations > Cables when left out. A cable with no route answers found: false with the reason.',
      inputSchema: obj({
        tag: { type: 'string', description: 'The cable\'s tag in the list.', minLength: 1, maxLength: 40 },
        all: { type: 'boolean', description: 'Every cable of the list, at most 200.' },
        cablesCsv: { type: 'string', description: 'Cables as CSV, as carriers_check takes them; left out, the list in the Cables panel.', minLength: 10, maxLength: 200000 },
      }),
      run: (a) => {
        if (!a.all && !a.tag) throw new ToolError('invalid_argument', 'Give tag, or all: true.', { next: ['Call cable_path_get with the cable\'s tag.'] });
        const text = a.cablesCsv ?? env.cablesCsv?.() ?? (typeof window !== 'undefined' ? window.bimcraftMepCalc?.state.cables.csv : '') ?? '';
        const parsed = parseCablesCsv(text);
        if (!parsed.cables.length) throw new ToolError('invalid_argument', 'The cable list has no valid rows.', { next: ['Type the list in Calculations > Cables, or give cablesCsv with a header row such as "tag,od,n,from,to".'] });
        const chosen = a.all ? parsed.cables.slice(0, 200) : parsed.cables.filter((c) => c.tag === a.tag);
        if (!chosen.length) throw new ToolError('not_found', 'No cable with the tag ' + a.tag + ' in the list.', { next: ['Tags in the list: ' + parsed.cables.slice(0, 20).map((c) => c.tag).join(', ') + '.'] });
        const r = calcCarriers(W(), { cables: chosen });
        if (!r.ok) failed(r, ['Draw trays or conduits with carrier_add first.']);
        const mm = (x) => Math.round(x * 10) / 10, xyz = (p) => ({ x: mm(p[0]), y: mm(p[1]), z: mm(p[2]) });
        let room = 5000, cut = false;   // points per answer
        const one = (c) => {
          const route = r.routes.get(c.tag), path = r.paths.get(c.tag), row = r.rows.find((x) => x.tag === c.tag);
          if (!path) return { tag: c.tag, found: false, why: route.why, reason: row.note };
          const points = path.points.slice(0, room);
          room -= points.length;
          if (points.length < path.points.length) cut = true;
          return { tag: c.tag, found: true, length_mm: mm(route.lengthMm), schedule_length_m: row.lengthM, hops_mm: mm(path.hopsMm),
            carriers: path.runs.map((x) => x.run),
            runs: path.runs.map((x) => ({ run: x.run, ...r.runKind.get(x.run), length_mm: mm(x.mm) })),
            points: points.map((q) => ({ ...xyz(q.p), ...(q.hop ? { hop: true } : {}) })),
            bends: path.bends.map((b) => ({ ...xyz(b.p), angle_deg: mm(b.angleDeg) })) };
        };
        if (!a.all) { const out = one(chosen[0]); return { ...out, ...(cut ? { cut } : {}) }; }
        const cables = chosen.map(one);
        return { total: parsed.cables.length, returned: cables.length, cables, ...(cut || parsed.cables.length > cables.length ? { cut: true } : {}) };
      },
    },
    {
      name: 'lighting_check', group: 'read', untrusted: true, title: 'Check illuminance in rooms',
      description: 'Computes direct illuminance on a grid in each room from the luminaires that have a photometric file (photometry_set): minimum, average, maximum, uniformity and watts per square meter, checked against the targets you give. No inter-reflection and no shadows: a lower bound. Returns Problems for failed targets. Rooms come from the open model or, when its architecture is a linked model, from the loaded links (rooms_from).',
      inputSchema: obj({
        targets: obj({ avgLux: num('Required average illuminance, lux.', 0, 100000), minLux: num('Required lowest illuminance, lux.', 0, 100000), uniformity: num('Required lowest ÷ average, a ratio.', 0, 1), lpd: num('Highest power density, watts per square meter.', 0, 1000) }, [], 'Targets from the standard or the brief; leave out any you do not want checked.'),
        spacingMm: num('Grid spacing, millimetres.', 100, 5000, { default: 500 }), heightMm: num('Workplane height above the floor, millimeters.', 0, 5000, { default: 800 }),
        lightLossFactor: num('Light loss factor (maintenance), a ratio.', 0.1, 1, { default: 0.8 }),
        rooms_from: ROOMS_FROM,
      }),
      run: (a) => {
        // FX.481: the rooms of the open model, else (or when asked) the rooms and spaces of the loaded linked models, placed where each link is
        const src = roomsOrThrow(W(), a.rooms_from);
        const r = calcLighting(W(), { rooms: src.rooms, targets: a.targets, spacing: a.spacingMm, height: a.heightMm, llf: a.lightLossFactor });
        if (!r.ok) failed(r, r.key === 'calc.noroom' ? [loadedLinks().length ? 'Call link_rooms_list to see what the loaded links give, or draw closed walls.' : 'Load the linked architecture in the Linked models section (links_list shows what is loaded), or draw closed walls; then call lighting_check again.'] : ['Call photometry_set for the luminaires, and draw closed walls for the rooms.']);
        return { rooms_from: src.from, links: src.links, rooms: r.areas.map((x, i) => ({ name: x.name, link: src.rooms[i]?.linkName || undefined, luminaires: x.luminaires, points: x.res.stats.n, minLux: r1(x.res.stats.min), avgLux: r1(x.res.stats.avg), maxLux: r1(x.res.stats.max), uniformity: r2(x.res.stats.minAvg), wattsPerM2: r2(x.res.lpd), checks: x.checks })),
          problems: problemsOut(r.problems), notes: notesOut(r.notes) };
      },
    },
    {
      name: 'runs_sizes_set', group: 'edit', rollbackPreview: true, title: 'Set run sizes',
      description: 'Sets sizes on pipe, duct, cable tray and conduit runs in one undo step: a pipe or conduit size name, or a duct or tray width and height in millimeters. Use the proposals from pipes_check, ducts_check or carriers_check as they are (each names its run as run). Refuses a size the run cannot have, or whose fittings do not fit, and says which run and both sizes; then nothing is changed.',
      inputSchema: obj({ changes: { type: 'array', minItems: 1, maxItems: 200, description: 'One entry per run: what a check\'s proposals hold, passed back as they are.', items: obj({
        run: { type: 'string', description: 'The run\'s GlobalId, from a check\'s proposals (the old name guid is still read).', minLength: 1, maxLength: 64 },
        guid: { type: 'string', description: 'The old name of run; use run.', minLength: 1, maxLength: 64 },
        size: { type: 'string', description: 'A pipe size name such as "3/4" or "1-1/2", or a conduit trade size.', maxLength: 12 },
        w: num('Width in millimeters (duct or tray; a round duct\'s diameter).', 10, 5000), h: num('Height in millimetres (duct or tray).', 10, 5000),
        check: obj({ velocityMs: { type: ['number', 'null'], description: 'Velocity at the proposed size.' }, frictionPaPerM: { type: 'number', description: 'Friction at the proposed size.' }, aspect: { type: 'number', description: 'Long side over short side.' }, ok: { type: ['boolean', 'null'], description: 'Whether the proposal passed its check.' } }, [], 'The check a proposal carries; read back, not used.') }, []) } }, ['changes']),
      outputSchema: obj({ changed: { type: 'integer', description: 'How many runs were changed.', minimum: 0, maximum: 1000 } }),
      run: async (a) => {
        const changes = a.changes.map((c) => ({ ...c, run: c.run ?? c.guid }));
        const bad = changes.find((c) => !c.run);
        if (bad) throw new ToolError('invalid_argument', 'Each change needs run: the GlobalId of the run, as in a check\'s proposals.', { next: ['Pass the proposals of pipes_check, ducts_check or carriers_check as they are.'] });
        const before = new Map(readRuns(W()).map((r) => [r.guid, r]));
        const missing = changes.filter((c) => !before.has(c.run));
        if (missing.length) throw new ToolError('not_found', 'No run with GlobalId ' + missing[0].run + '.', { next: ['Call pipes_check, ducts_check or carriers_check and use the run ids in its proposals.'] });
        const label = 'set ' + changes.length + ' run size' + (changes.length > 1 ? 's' : '');
        // FX.891 (a): a size the fittings cannot hold is refused in words (the run, the size now and the size asked), not as its key; the
        // whole batch is one undo step, so nothing was changed
        try { await env.apply(label, setRunSizes(changes.map((c) => ({ guid: c.run, size: c.size, w: c.w, h: c.h })))); } catch (e) {
          if (e?.key === 'mep.err.short.at' && e.detail) {
            const r = before.get(e.detail.run) || before.get(changes[0].run), c = changes.find((x) => x.run === r.guid) || changes[0];
            const to = { ...r, ...(c.size !== undefined ? { size: c.size } : {}), ...(Number.isFinite(c.w) ? { w: c.w } : {}), ...(Number.isFinite(c.h) ? { h: c.h } : {}) };
            throw new ToolError('invalid_argument', t('mep.err.size.refused', { run: runWords(r), from: sizeWords(r), to: sizeWords(to), ...e.fill }), { next: ['Keep the old size for this run, or move the corner, tee or valve apart, then call runs_sizes_set again. The other sizes were not applied either: send them again without this one.'] });
          }
          throw new ToolError(e?.key ? 'invalid_argument' : 'failed', e?.key && /^mep\./.test(e.key) && t(e.key, e.fill || {}) !== e.key ? t(e.key, e.fill || {}) : String(e?.key || e?.message || e), { next: [] });
        }
        return { changed: changes.length };
      },
    },
    {
      name: 'runs_slope_set', group: 'edit', rollbackPreview: true, title: 'Set the slope of a run',
      description: 'Sets the fall of a pipe, duct or cable tray run, or the drawn heights of its two ends, in one undo step. The runs joined at an end that moves, and the runs that end on its legs (tees), move up or down with it and each keeps its own slope; the fittings are made again. Give slopePercent (1 = 1 %; the corner named in from keeps its height: first, last or middle) OR firstHeightMm and/or lastHeightMm (drawn heights in the model, the run falls from its first end). Refused, with the reason and nothing changed, when an end fixed to equipment would have to move, when a run would rise, or when the fall is 20 % or more.',
      inputSchema: obj({
        run: { type: 'string', description: 'The run\'s GlobalId (pipes_check, ducts_check, carriers_check give it).', minLength: 1, maxLength: 64 },
        slopePercent: num('The fall in per cent of the horizontal length (1 = 1 %, 0 = level).', 0, 19.99),
        from: { type: 'string', enum: ['first', 'last', 'middle'], description: 'With slopePercent: the corner that keeps its height (default first).' },
        firstHeightMm: num('The drawn height of the first end, in millimetres.', -1e6, 1e6),
        lastHeightMm: num('The drawn height of the last end, in millimetres.', -1e6, 1e6),
      }, ['run']),
      outputSchema: obj({ run: { type: 'string', description: 'The run changed.', maxLength: 64 }, slopePercent: num('The fall now.', 0, 20), firstHeightMm: num('The drawn height of the first end now.', -1e6, 1e6), lastHeightMm: num('The drawn height of the last end now.', -1e6, 1e6), movedRuns: { type: 'array', description: 'GlobalIds of the joined runs that moved with it.', items: { type: 'string', maxLength: 64 }, maxItems: 1000 } }),
      run: async (a) => {
        if (!readRuns(W()).some((r) => r.guid === a.run)) throw new ToolError('not_found', 'No run with GlobalId ' + a.run + '.', { next: ['Call pipes_check, ducts_check or carriers_check and use a run id from it.'] });
        const heights = a.firstHeightMm !== undefined || a.lastHeightMm !== undefined;
        if ((a.slopePercent === undefined) === !heights) throw new ToolError('invalid_argument', 'Give slopePercent, or firstHeightMm and/or lastHeightMm, one of them.', { next: [] });
        const ch = heights ? { first: a.firstHeightMm, last: a.lastHeightMm } : { slope: a.slopePercent / 100, from: a.from || 'first' };
        let res;
        try { res = await env.apply('set the slope of a run', setRunSlope(a.run, ch)); } catch (e) {
          throw new ToolError(e?.key ? 'invalid_argument' : 'failed', e?.key && t(e.key, e.fill || {}) !== e.key ? t(e.key, e.fill || {}) : String(e?.key || e?.message || e), { next: ['Keep the end that is fixed to equipment where it is (from: first or last), or move the equipment first.'] });
        }
        const r = readRuns(W()).find((x) => x.guid === a.run), V = r ? runVertices(r) : [];
        return { run: a.run, slopePercent: r2((r?.slope || 0) * 100), firstHeightMm: V.length ? r1(V[0][2]) : null, lastHeightMm: V.length ? r1(V[V.length - 1][2]) : null, movedRuns: res?.moved || [] };
      },
    },
    {
      name: 'drains_reslope', group: 'edit', rollbackPreview: true, title: 'Slope the drains again from the outlet',
      description: 'The panel\'s Slope again from the outlet for every sanitary run: each run falls toward the outlet from where its fixtures join, at the smallest slope its size allows (useMinimum) or the slope it has, in one undo step. Several outlets: give the outlet run\'s GlobalId. Refused, with each run and the fall it needs against the room it has, when a run would pass a ceiling or a fixed port.',
      inputSchema: obj({ outlet: { type: 'string', description: 'The GlobalId of the run that leaves the building (needed when the drains have more than one outlet).', minLength: 1, maxLength: 64 }, useMinimum: { type: 'boolean', description: 'true = every run at the smallest slope its size allows (default false: keep each slope when it is enough).' } }),
      outputSchema: obj({ runs: { type: 'integer', description: 'How many runs were sloped.', minimum: 0, maximum: 100000 }, moved: { type: 'integer', description: 'How many of them changed height.', minimum: 0, maximum: 100000 } }),
      run: async (a) => {
        let res;
        try { res = planReslope(W(), { outlet: a.outlet || null, useMin: !!a.useMinimum }); } catch (e) { throw new ToolError('failed', 'The drains could not be read: ' + String(e?.message || e), { next: [] }); }
        if (res.ask) throw new ToolError('invalid_argument', 'The drains have ' + res.outlets.length + ' outlets: give outlet, the GlobalId of one of these runs: ' + res.outlets.map((o) => o.guid || o).slice(0, 10).join(', ') + '.', { next: ['Call drains_reslope again with outlet.'] });
        if (!res.ok) throw new ToolError('failed', 'Not changed. ' + res.problems.slice(0, 20).map((q) => 'Run ' + q.guid + ' needs ' + r1(q.need) + ' mm of fall and has ' + r1(q.have) + ' mm.').join(' '), { next: ['Move the run higher or shorten it, or use a larger size; then call drains_reslope again.'] });
        await edit('slope the drains again', reslopeDrains({ outlet: a.outlet || null, useMin: !!a.useMinimum }));
        return { runs: res.count, moved: res.moved ?? 0 };
      },
    },
    {
      name: 'ducts_add', group: 'edit', rollbackPreview: true, title: 'Route ducts automatically',
      description: 'The Clash check\'s Route ducts automatically: finds a duct network from an air outlet to the terminals round the open model and draws it as duct runs in ONE undo step. keepAboveCeiling and stayInside (both default true) are preferences, never walls: level runs keep above the ceiling (or above head height where a room has none) and inside the building, and a route is still found when that is impossible. The answer gives the level meters below the ceiling, below head height and outside, as the panel shows. A drafting aid: a person checks every size and route.',
      inputSchema: obj({
        source: { type: 'string', description: 'The air outlet to start from: the equipment\'s GlobalId, tag or name, optionally "|port" after it (default: its first outlet port).', minLength: 1, maxLength: 120 },
        terminals: { type: 'array', minItems: 1, maxItems: 60, description: 'The terminals to reach.', items: obj({ equipment: { type: 'string', description: 'GlobalId, tag or name of the terminal, optionally "|port" after it.', minLength: 1, maxLength: 120 }, airflowLps: num('Airflow in liters per second.', 0.001, 100000) }, ['equipment', 'airflowLps']) },
        keepAboveCeiling: { type: 'boolean', description: 'Keep level runs above the ceiling (default true).' }, stayInside: { type: 'boolean', description: 'Stay inside the building (default true).' },
        headHeightMm: num('Head height in millimeters where a room has no ceiling (default 2100).', 1000, 5000),
      }, ['source', 'terminals']),
      outputSchema: obj({
        runs: { type: 'integer', description: 'How many duct runs were drawn.', minimum: 0, maximum: 100000 }, reached: { type: 'integer', description: 'How many terminals the network reaches.', minimum: 0, maximum: 1000 },
        notReached: { type: 'array', description: 'Terminals that could not be reached, with the reason.', items: { type: 'string', maxLength: 300 }, maxItems: 100 },
        lengthsMm: obj({ total: num('All level run length.', 0, 1e9), belowCeiling: num('Level run below a ceiling.', 0, 1e9), belowHead: num('Level run below head height where a room has no ceiling.', 0, 1e9), outside: num('Level run outside the building.', 0, 1e9) }, [], 'Null when both preferences are off.'),
        message: { type: 'string', description: 'The panel\'s own line.', maxLength: 600 },
      }),
      run: async (a) => {
        E();
        const ui = typeof window !== 'undefined' ? window.bimcraftMepRoute : null;
        if (!ui || !ui.routeWith) throw new ToolError('not_open', 'The duct router is not mounted: open an IFC model in BimCraft.', { next: ['Open a model, then call ducts_add again.'] });
        const list = ui.portList();
        const find = (ref, dir) => {
          const [who, port] = String(ref).split('|'), w = who.trim().toLowerCase();
          const hit = list.filter((x) => (x.guid.toLowerCase() === w || x.tag.toLowerCase() === w || x.name.toLowerCase() === w) && (!port || x.port === port) && (!dir || x.direction === dir));
          if (!hit.length) throw new ToolError('not_found', 'No ' + (dir === 'out' ? 'air outlet' : 'duct inlet') + ' port found for "' + ref + '".', { next: ['Equipment with duct ports: ' + [...new Set(list.map((x) => x.tag || x.name || x.guid))].slice(0, 12).join(', ') + '.'] });
          return hit[0];
        };
        const src = find(a.source, 'out');
        const terms = a.terminals.map((q) => ({ ...find(q.equipment, 'in'), airflowLps: q.airflowLps }));
        if (terms.some((x) => x.guid === src.guid)) throw new ToolError('invalid_argument', 'A terminal is the source itself.', { next: [] });
        const res = await ui.routeWith({ source: src.key, terminals: terms, keepCeil: a.keepAboveCeiling !== false, inside: a.stayInside !== false, headMm: a.headHeightMm });
        if (!res.last || !res.last.ok) throw new ToolError('failed', 'No network was drawn: ' + String(res.msg || '').slice(0, 400), { next: ['Check the outlet, the terminals and their airflows, then call ducts_add again.'] });
        const L = res.last.lengths;
        return { runs: res.last.runs, reached: res.last.reached, notReached: (res.last.missed || []).slice(0, 100), lengthsMm: L ? { total: r1(L.total), belowCeiling: r1(L.belowCeiling), belowHead: r1(L.belowHead), outside: r1(L.outside) } : undefined, message: String(res.msg || '').slice(0, 600) };
      },
    },
    {
      name: 'loads_set', group: 'edit', rollbackPreview: true, title: 'Set loads on elements',
      description: 'Keeps a calculation input on an element: a fixture\'s fixture units, equipment\'s water flow in liters per second, or a diffuser\'s airflow in liters per second. Read by pipes_check and ducts_check. Use the element\'s GlobalId.',
      inputSchema: obj({ element: { type: 'string', description: 'The element\'s GlobalId.', minLength: 1, maxLength: 64 }, fixtureUnits: num('Fixture units from the code table.', 0, 100000), flowLps: num('Water flow in liters per second.', 0, 10000), airflowLps: num('Airflow in liters per second.', 0, 100000) }, ['element']),
      outputSchema: obj({ element: { type: 'string', description: 'The element changed.', maxLength: 64 } }),
      run: async (a) => {
        if (!elementByGuid(W(), a.element)) throw new ToolError('not_found', 'No element with GlobalId ' + a.element + '.', { next: ['Use element_properties or elements_find to get the id.'] });
        if (a.fixtureUnits === undefined && a.flowLps === undefined && a.airflowLps === undefined) throw new ToolError('invalid_argument', 'Give at least one of fixtureUnits, flowLps or airflowLps.', { next: [] });
        await edit('set loads', setLoad(a.element, a));
        return { element: a.element };
      },
    },
    {
      name: 'photometry_set', group: 'edit', rollbackPreview: true, title: 'Set a luminaire\'s photometry',
      description: 'Stores an IES (LM-63) or EULUMDAT (LDT) file on luminaires so lighting_check can use it. The text is read first and refused with a reason if it does not parse. Content is kept in the model file with each element.',
      inputSchema: obj({ elements: { type: 'array', minItems: 1, maxItems: 500, description: 'GlobalIds of the luminaires.', items: { type: 'string', minLength: 1, maxLength: 64 } },
        name: { type: 'string', description: 'The file name, e.g. "downlight.ies" (its ending tells IES from LDT).', maxLength: 120 }, text: { type: 'string', description: 'The whole file as text.', minLength: 50, maxLength: 400000 } }, ['elements', 'text']),
      outputSchema: obj({ elements: { type: 'integer', description: 'How many elements got the file.', minimum: 0, maximum: 1000 } }),
      run: async (a) => {
        const ed = E(), w = W();
        const bad = a.elements.find((g) => !elementByGuid(w, g));
        if (bad) throw new ToolError('not_found', 'No element with GlobalId ' + bad + '.', { next: ['Use elements_find to get the luminaires\' ids.'] });
        try { setPhotometry(a.elements[0], a.name || '', a.text); } catch (e) { throw new ToolError('invalid_argument', 'The file did not read: ' + (e.key || e.message) + '.', { next: ['Send the whole text of an IES LM-63 type C file or an EULUMDAT file.'] }); }
        void ed;
        for (const g of a.elements) await edit('set photometry', setPhotometry(g, a.name || '', a.text));
        return { elements: a.elements.length };
      },
    },
    {
      name: 'carrier_add', group: 'edit', rollbackPreview: true, title: 'Add a cable tray or conduit',
      description: 'Draws a cable tray or a conduit through points on a level as a run (tray or conduit system, saved as IfcCableCarrierSegment), joined to others it touches, one undo step. A tray has a width and depth in millimeters; a conduit a type and trade size. Points are millimeters in the level\'s plan with z the height.',
      inputSchema: obj({ level: { type: 'string', description: 'A level\'s GlobalId, from model_describe.', minLength: 1, maxLength: 64 }, kind: { type: 'string', enum: ['tray', 'conduit'], description: 'tray or conduit.' },
        points: { type: 'array', minItems: 2, maxItems: 200, description: 'Centre-line points [x, y, z] in millimetres in the level\'s plan.', items: XYZ },
        widthMm: num('Tray width in millimetres.', 50, 1200, { default: 300 }), depthMm: num('Tray depth in millimetres.', 25, 300, { default: 100 }),
        type: { type: 'string', enum: Object.keys(CONDUIT_TYPES), description: 'Conduit type: emt or pvc40.' }, size: { type: 'string', enum: conduitSizes('emt'), description: 'Conduit trade size in inches, e.g. "3/4".' } }, ['level', 'kind', 'points']),
      outputSchema: obj({ run: { type: 'string', description: 'The new run\'s GlobalId, empty if none.', maxLength: 64 }, kind: { type: 'string', description: 'tray or conduit.', maxLength: 10 }, undo: { type: 'string', description: 'The undo label.', maxLength: 80 } }),
      run: async (a) => {
        const lvl = snapshotModel(E()).levels.find((l) => l.guid === a.level);
        if (!lvl) throw new ToolError('not_found', 'No level with GlobalId ' + a.level + '.', { next: ['Call model_describe to list the levels.'] });
        const r = await edit('add ' + a.kind, placeCarrier({ kind: a.kind, storey: a.level, points: a.points, width: a.widthMm ?? 300, depth: a.depthMm ?? 100, type: a.type || 'emt', size: a.size || '3/4' }));
        return { run: [...(r?.made?.keys?.() || [])][0] || '', kind: a.kind, undo: 'Assistant: add ' + a.kind };
      },
    },
    ...fanTools({ W, ToolError, failed, problemsOut, notesOut }),
    ...stockTools({ W, ToolError, edit }),
  ];
}
void carrierOf;
