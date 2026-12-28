/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * hvac-agents.js — the HVAC workflow (0.16 FX.1354 part 5) as tools for the person's assistant, to the AI tool contract (docs/AI-CONNECT-SPEC.md § 2): `<area>_<verb>` names,
 * bounded schemas, errors that say what to try next, results marked as content. They work from the loads the person has already worked out in the Heating and cooling
 * section; two only READ, hvac_zones_write is an `edit` tool the host asks the person about first.
 *
 *   hvacTools(env) → [tool definitions]      env = { ed() } as energy-agents.js
 *   hvac_zones_write edit  the same zones written into the model as IfcZone (the host asks the person first)
 *   hvac_zones    read  the thermal and HVAC zones made from the rooms: rooms, area, heating and cooling
 *   hvac_modelica read  the heating system as Modelica text for Buildings, IBPSA or AixLib, with the quick check's figures (not run through OpenModelica)
 */
import { ToolError } from './host.js';
import { makeZones, zoneTotals } from './hvac-zones.js';
import { readIfcZones, writeIfcZones } from './hvac-ifczones.js';
import { ModelWriter } from './model-write.js';
import { buildSystem, toModelica, simulate, LIBRARIES } from './hvac-modelica.js';

const obj = (properties, required = [], description) => ({ type: 'object', ...(description ? { description } : {}), properties, required, additionalProperties: false });
const r1 = (v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null);
const MAX_TEXT = 60000;

export function hvacTools(env) {
  const loadsOrThrow = async () => {
    if (!env.ed()) throw new ToolError('not_open', 'No IFC model is open in BimCraft.', { next: ['Open a model, then call this tool again.'] });
    const { ENERGY } = await import('./energy-bim-ui.js');
    if (!ENERGY.rooms?.length) throw new ToolError('not_found', 'The heating and cooling loads have not been worked out yet.', { next: ['Ask the person to open the Daylight tab, run Heating and cooling, then call this tool again.'] });
    return ENERGY.rooms;
  };
  const by = { type: 'string', enum: ['storey,use,facing', 'storey,use', 'storey', 'none', 'ifczone'], description: 'How rooms are grouped into zones (default storey,use,facing). ifczone follows the IfcZone groups already in the model.' };
  const zonesOf = (rooms, g) => { const ed = env.ed(); return makeZones(rooms, { by: groups(g), ifcZones: ed && g === 'ifczone' ? readIfcZones(new ModelWriter(ed.W, ed.api, ed.mid)) : null }); };
  const groups = (g) => (g && g !== 'none' ? g.split(',') : g === 'none' ? [] : ['storey', 'use', 'facing']);
  return [
    {
      name: 'hvac_zones_write', group: 'edit', rollbackPreview: true, title: 'Write the thermal zones into the model',
      description: 'Writes the zones made from the rooms (see hvac_zones) into the model as IfcZone groups, so other programs read them. The person is asked before it runs. Replaces the zones this tool wrote before; zones made by other programs are not touched. One undo step.',
      inputSchema: obj({ by }),
      run: async (a) => {
        const rooms = await loadsOrThrow();
        const Z = zonesOf(rooms, a.by);
        const r = await env.apply('write thermal zones', writeIfcZones(Z.zones));
        return { zones: r.zones, roomsZoned: r.roomsZoned, replaced: r.replaced };
      },
    },
    {
      name: 'hvac_zones', group: 'read', untrusted: true, title: 'Thermal zones from the rooms',
      description: 'Groups the model\'s rooms into thermal and HVAC zones by level, use and the side that loses the most heat, from the loads already worked out. Returns each zone\'s rooms, area, heating and cooling in watts. Changes nothing.',
      inputSchema: obj({ by }),
      run: async (a) => {
        const rooms = await loadsOrThrow();
        const Z = zonesOf(rooms, a.by), tot = zoneTotals(Z.zones);
        return { zones: Z.zones.map((z) => ({ id: z.id, name: z.name, use: z.use, side: z.facing, rooms: z.rooms.map((r) => r.name), areaM2: r1(z.area), heatingW: Math.round(z.heat), coolingW: Math.round(z.cool), windowShare: r1(z.windowShare * 100) })), totals: { rooms: tot.rooms, heatingW: Math.round(tot.heat), coolingW: Math.round(tot.cool) }, changed: false };
      },
    },
    {
      name: 'hvac_modelica', group: 'read', untrusted: true, title: 'Heating system as a Modelica model',
      description: 'Writes the heating system (zones, radiators, valves, manifolds, pump, boiler) as a connected Modelica model using the Buildings, IBPSA or AixLib library, and runs BimCraft\'s own quick check for 24 hours. The Modelica text has NOT been run through OpenModelica. Changes nothing in the model.',
      inputSchema: obj({
        library: { type: 'string', enum: Object.keys(LIBRARIES), description: 'Modelica library (default buildings).' },
        supplyC: { type: 'number', minimum: 30, maximum: 95, description: 'Supply temperature in degrees C (default 70).' },
        returnC: { type: 'number', minimum: 20, maximum: 90, description: 'Return temperature in degrees C (default 55).' },
        by,
      }),
      run: async (a) => {
        const rooms = await loadsOrThrow();
        const supply = a.supplyC ?? 70, ret = a.returnC ?? 55;
        if (!(supply > ret)) throw new ToolError('invalid_argument', 'Supply must be warmer than return.', { next: ['Give supplyC higher than returnC.'] });
        const Z = zonesOf(rooms, a.by);
        const sys = buildSystem({ zones: Z.zones, supplyT: supply, returnT: ret });
        const m = toModelica(sys, { library: a.library || 'buildings' });
        const sim = simulate(sys, { hours: 24 });
        return { library: m.library, ok: m.ok, problems: m.problems.map((p) => ({ code: p.code, severity: p.severity, text: p.text })), runThroughOpenModelica: false,
          quickCheck: { solver: 'BimCraft own, not OpenModelica', heatKwh24h: r1(sim.energy.heat), peakW: Math.round(sim.energy.peak), zones: sim.zones.map((z) => ({ id: z.id, endC: r1(z.Tend) })) },
          truncated: m.text.length > MAX_TEXT, modelica: m.text.slice(0, MAX_TEXT), changed: false };
      },
    },
  ];
}
