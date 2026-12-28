/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * energy-agents.js — the EnergyPlus step (0.8 EG.13, session `energy_PART_2`) as tools for the person's assistant, to the AI tool contract
 * (docs/AI-CONNECT-SPEC.md § 2, rule 34): `<area>_<verb>` names, short descriptions, bounded schemas, errors that say what to try next, results
 * marked as content (rule 36). Each runs the SAME functions the pane calls (energy-ep.js, energy-ep-run.js). Neither changes the file.
 *
 *   energyTools(env) → [tool definitions]      env = { ed() (an IfcEditor) } as mep-agents.js
 *   room_loads_get     read  the heating and cooling loads as last worked out: each room's parts, the inputs and the totals (MW.1288)
 *   energyplus_export  read  the model written as an EnergyPlus input file: counts, anything skipped, and the text itself (bounded)
 *   energyplus_run   read  runs the person's EnergyPlus engine (when they have set one up) on the model: design-day loads against the design aid's, or a year on an .epw they give as text
 */
import { ToolError } from './host.js';
import { prepareModel, EP_NAME } from './energy-ep.js';
import { epGate, epAddonOn, getEngine, simulate } from './energy-ep-run.js';
import { DETAIL_HEAT, DETAIL_COOL, hourText } from './room-loads-schedule.js';
import { UT } from './energy-units-strings.js';
/** MW.1617: why a unit is run from its room, and a room's zone name in the file (the readers upper-case them). */
const whyRun = (m) => (m?.why === 'sensor' ? 'its linked room sensor ' + m.sensor.name + ' is in this room' : 'no linked sensor in a served room: the room with the largest design cooling load');
const zoneName = (r, id) => [...r.zoneOf].find(([, x]) => x.id === id)?.[0];
import { val } from './ifc-util.js';

const obj = (properties, required = [], description) => ({ type: 'object', ...(description ? { description } : {}), properties, required, additionalProperties: false });
const r1 = (v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null);
const MAX_IDF = 60000;
const NOT_YET = 'The heating and cooling loads have not been worked out yet: open the Daylight tab, Heating and cooling loads, Work out the loads, then call this tool again.';

/** MW.1288: loads()'s rows as the tool answers them. `rooms` null (not worked out) → no figures, a sentence saying so. */
export function roomLoadsAnswer(rooms, { inputs = {}, levelName = () => '', storey = '', linked = [] } = {}) {
  const more = linked.flatMap((g) => g.rooms);   // 0.16: the rooms of linked models, each with `link`
  if (!rooms?.length && !more.length) return { worked_out: false, message: NOT_YET };
  const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, r1(o[k])]));
  const want = String(storey || '').trim().toLowerCase();
  const all = [...(rooms || []).map((r) => ({ r, level: String(levelName(r.storey) || '') })), ...more.map((r) => ({ r, level: String(r.level || '') }))];
  const kept = all.filter((x) => !want || x.level.toLowerCase() === want);
  if (!kept.length) throw new ToolError('not_found', 'No worked-out room on the storey "' + storey + '".', { next: ['Storeys with rooms: ' + [...new Set(all.map((x) => x.level))].join(', ') + '.'] });
  const sum = (part, k) => r1(kept.reduce((s, x) => s + x.r[part][k], 0));
  return {
    worked_out: true, unit: 'W', inputs: { ...inputs },
    rooms: kept.map(({ r, level }) => ({ ...(r.link ? { link: r.linkName, link_id: r.link, solar_gain_counted: !!r.sunAt, ...(r.sunAt ? { sun_place: { latitude: r.sunAt.lat, longitude: r.sunAt.lon } } : {}) } : {}), guid: r.guid, name: [r.name, r.longName].filter(Boolean).join(' '), level, area_m2: r1(r.floorArea),
      heat: pick(r.heat, DETAIL_HEAT), cool: { ...pick(r.cool, DETAIL_COOL), peak_at: hourText(r.cool.at) || null },
      ...(!r.link && r.own?.size ? { own_inputs: Object.fromEntries([...r.own].map((k) => [k, r.inputs[k]])) } : {}),
      ...(r.link && Object.keys(r.over || {}).length ? { own_inputs: { ...r.over } } : {}) })),
    totals: { rooms: kept.length, ...(more.length ? { of_which_linked_rooms: kept.filter((x) => x.r.link).length } : {}), area_m2: r1(kept.reduce((s, x) => s + x.r.floorArea, 0)), heat: Object.fromEntries(DETAIL_HEAT.map((k) => [k, sum('heat', k)])), cool: Object.fromEntries(DETAIL_COOL.map((k) => [k, sum('cool', k)])) },
  };
}

export function energyTools(env) {
  const E = () => { const ed = env.ed(); if (!ed) throw new ToolError('not_open', 'No IFC model is open in BimCraft.', { next: ['Open a model, then call this tool again.'] }); return ed; };
  const model = (mode, mass) => {
    const ed = E(), r = prepareModel(ed.W, ed.api, ed.mid, { mode, mass: !!mass });
    if (!r.ok) throw new ToolError('not_found', 'The model has no rooms (IfcSpace with geometry) to write.', { next: ['Draw closed walls and create rooms, then try again.'] });
    return r;
  };
  const gated = () => { if (!epAddonOn()) throw new ToolError('unsupported', 'The EnergyPlus add-on is switched off.', { next: ['Ask the person to switch on the EnergyPlus check add-on in Settings › Add-ons.'] }); if (epGate()) throw new ToolError('unsupported', 'The EnergyPlus step is not offered in this build yet.', { next: ['Use the lab build, or ask the owner for the status of the licence answers.'] }); };
  return [
    {
      name: 'room_loads_get', group: 'read', untrusted: true, title: 'Read the room heating and cooling loads',
      description: 'The heating and cooling loads as last worked out in the Daylight tab: for each room the heat loss (fabric, ground, ventilation, total) and the cooling peak (fabric, ventilation, people, lights, equipment, sun, total, hour of the peak) in watts, the project inputs, the rooms\' own inputs and the totals. Rooms of loaded linked models are listed too, with link set; solar_gain_counted says whether their sun is in the cooling peak and sun_place the place used (the open model\'s). Before the loads are worked out, worked_out is false and there are no figures. Changes nothing.',
      inputSchema: obj({ storey: { type: 'string', maxLength: 120, description: 'Only the rooms of the storey with this name.' } }),
      run: async (a) => {
        const ed = E(), { ENERGY, linkedLoadsNow } = await import('./energy-bim-ui.js');   // the figures the screen shows (loaded when asked, as hvac-agents.js does)
        const guid = (id) => { try { return val(ed.api.GetLine(ed.mid, id, false)?.GlobalId); } catch { return null; } };
        const here = ENERGY.rooms?.length && ENERGY.rooms.every((r) => guid(r.id) === r.guid);   // figures of a model that is no longer open are not this one's
        const levelName = (id) => { try { return id == null ? '' : String(val(ed.api.GetLine(ed.mid, id, false)?.Name) ?? ''); } catch { return ''; } };
        let linked = [];
        {   // 0.16: the linked models' rooms, read first when they are not kept yet
          const view = { editor: () => ed };
          let now = linkedLoadsNow(view);
          if (now.pending) { const { workLink } = await import('./energy-link.js'); await Promise.all(now.links.map((l) => workLink(l).catch(() => null))); now = linkedLoadsNow(view); }
          linked = now.groups;
        }
        return roomLoadsAnswer(here ? ENERGY.rooms : null, { inputs: ENERGY.inputs || {}, levelName, storey: a?.storey, linked });
      },
    },
    {
      name: 'energyplus_export', group: 'read', untrusted: true, title: 'Export the model as an EnergyPlus file',
      description: 'Writes the open model\'s rooms, walls, floors, roofs, windows and loads as an EnergyPlus input file (IDF): one zone per room, design days or a year. Rooms served by an air handling unit (through its supply runs) get that unit (fan, coils, outdoor air, heat recovery, as its sections say); a unit whose Return is through the ceiling space has its rooms split at their suspended ceilings, with a return plenum (rooms kept ducted are listed in the notes); the others get ideal loads. Returns the units written and notes. Returns counts, anything skipped and the text (cut at ' + MAX_IDF + ' characters).',
      inputSchema: obj({
        mode: { type: 'string', enum: ['design', 'year'], description: 'design: two design days, no weather file (default). year: a run period for a weather file you run it with.' },
        mass: { type: 'boolean', description: 'true: walls with known material layers get thermal mass (layer by layer). Default false: no-mass at their U-values.' },
      }),
      run: (a) => {
        gated();
        const r = model(a.mode || 'design', a.mass);
        return { engine: EP_NAME, units_written: r.units.map((u) => ({ name: u.name, sections: u.sections, supply_lps: u.flowLps, rooms: u.rooms.map((x) => x.name), run_from_room: r.modelUnits.find((m) => m.key === u.key)?.controlName, run_from_why: whyRun(r.modelUnits.find((m) => m.key === u.key)) })), unit_notes: r.unitNotes.map((n) => UT(n.key, n.vars)), zones: r.zones, surfaces: r.surfaces, windows: r.windows, skipped: r.skipped.slice(0, 50), notes: r.notes, truncated: r.text.length > MAX_IDF, idf: r.text.slice(0, MAX_IDF) };
      },
    },
    {
      name: 'energyplus_run', group: 'read', untrusted: true, title: 'Simulate with EnergyPlus',
      description: 'Runs the person\'s EnergyPlus engine (their address is set in the pane; nothing is downloaded unless it is) on the open model. Design mode returns each room\'s design heating and cooling in watts beside the design aid\'s, with Problems. Year mode needs a weather file (.epw text) and returns heating and cooling kWh per room.',
      inputSchema: obj({
        mode: { type: 'string', enum: ['design', 'year'], description: 'design (default) or year.' },
        epw: { type: 'string', description: 'The weather file as EPW text, for year mode only.', maxLength: 3000000 },
        mass: { type: 'boolean', description: 'true: layered constructions with thermal mass where the file has layers.' },
      }),
      run: async (a) => {
        gated();
        if (!getEngine()) throw new ToolError('unsupported', 'No EnergyPlus engine is set up in this browser.', { next: ['Ask the person to enter the engine address in the Check with EnergyPlus pane, or use energyplus_export and run the file themselves.'] });
        const mode = a.mode || 'design';
        if (mode === 'year' && !a.epw) throw new ToolError('invalid_argument', 'Year mode needs a weather file.', { next: ['Give the .epw text in epw, or use mode design.'] });
        const r = model(mode, a.mass);
        let s;
        try { s = await simulate({ idf: r.text + (mode === 'year' ? r.setpointAsk : ''), epw: mode === 'year' ? new TextEncoder().encode(a.epw) : null, mode, zoneOf: r.zoneOf, ours: r.ours, returns: r.returns }); } catch (e) { throw new ToolError('failed', 'The EnergyPlus run failed: ' + String(e.key || e.message), { next: ['Check the engine address and that its files are reachable.'] }); }
        return {
          engine: EP_NAME, completed: s.err.completed, severe: s.err.severe, warnings: s.err.warnings, messages: s.err.messages,
          design: s.cmp.map((c) => ({ room: c.name, epHeatingW: r1(c.ep.heating), oursHeatingW: r1(c.ours.heating), heatingDiff: r1(c.dHeating * 100), epCoolingW: r1(c.ep.cooling), oursCoolingW: r1(c.ours.cooling) })),
          units: s.unitYear ? Object.fromEntries(s.unitYear) : Object.fromEntries(s.unitSizes),
          unitRooms: r.units.map((u) => { const m = r.modelUnits.find((x) => x.key === u.key); return { unit: u.name, run_from_room: m?.controlName, run_from_why: whyRun(m), rooms: u.rooms.map((x) => { const h = s.setpoints?.get(zoneName(r, x.id)); return { room: x.name, hoursAboveCooling: h ? r1(h.aboveH) : undefined, hoursBelowHeating: h ? r1(h.belowH) : undefined }; }) }; }),
          returnAir: s.unitReturns.size ? Object.fromEntries(s.unitReturns) : undefined,
          yearKwh: s.year ? [...s.year].map(([z, v]) => ({ room: r.zoneOf.get(z)?.name || z, heating: r1(v.heating), cooling: r1(v.cooling) })) : undefined,
          problems: s.problems.map((p) => ({ code: p.code, severity: p.severity, text: p.text })),
        };
      },
    },
  ];
}
