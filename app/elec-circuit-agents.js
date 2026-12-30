/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * elec-circuit-agents.js — electrical circuits for the person's assistant (0.12 FX.480, /suggest #1991). The tools call the SAME functions the
 * Circuits tab calls (elec-circuits.js); there is no second copy of the rules or of the maths (elec-wire.js). Written to the AI tool contract
 * (docs/AI-CONNECT-SPEC.md § 2): `<area>_<verb>` names, bounded schemas, a preview for every edit (one undo step each), errors that say what to try
 * next, results marked as content.
 *
 *   circuitTools(env) → [tool definitions]      env = { ed() (an IfcEditor), apply(label, op) → Promise<op result> } as elec-agents.js
 *
 *   circuits_list          read  every circuit: panel, number, breaker, cable, its devices, load, current, cable length, voltage drop, status
 *   circuits_check         read  the same with Problems and the wire sizes that would pass; says which checks ran (capacity needs the person's table)
 *   panel_schedule_get     read  one panel's schedule from its circuits, as rows and as CSV text, with the load on each phase
 *   electrical_outage      read  MW.1299: the devices, dark rooms and emergency loads when breakers or a panel are off
 *   circuit_add            edit  a circuit on a panel with a breaker and a cable, feeding devices
 *   circuit_change         edit  name, number, poles, phase, volts, breaker, conductor material and size, typed cable length
 *   circuit_devices_set    edit  put devices on a circuit (they leave any other), or take them off every circuit
 *   circuits_delete        edit  remove circuits with their breaker and cable; the devices stay
 *   circuits_convert       edit  turn the circuit labels the devices already carry into circuits on a panel
 *   circuit_settings_set   edit  the limits and the person's own current-carrying capacity table, kept in the model
 */
import { ToolError } from './host.js';
import { ModelWriter } from './model-write.js';
import { readDevices, isBoard } from './res-elec.js';
import { readCircuits, readElecSettings, setElecSettings, addCircuit, changeCircuit, removeCircuits, assignDevices, circuitsFromLabels, checkCircuits, panelSchedule, scheduleCsv } from './elec-circuits.js';
import { checkPanelSpaces, spaceProblems } from './elec-panel-space.js';
import { readOutage, roomName } from './elec-outage.js';   // MW.1299: what goes dark
import { roomsFor } from './link-source.js';
import { t } from './i18n.js';

const obj = (properties, required = [], description) => ({ type: 'object', ...(description ? { description } : {}), properties, required, additionalProperties: false });
const GUID = (d) => ({ type: 'string', description: d, minLength: 1, maxLength: 64 });
const num = (description, min, max, extra = {}) => ({ type: 'number', description, minimum: min, maximum: max, ...extra });
const UNITS = { type: 'string', enum: ['mm', 'ftin'], description: 'Which default voltages apply where a circuit has none typed: mm = 230 / 400 V, ftin = 120 / 240 V.', default: 'mm' };
const r1 = (v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null), r2 = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null), r3 = (v) => (Number.isFinite(v) ? Math.round(v * 1000) / 1000 : null);
const REFUSALS = {
  'elc.err.panel': 'That is not a panel (a device of kind board or board.sub).', 'elc.err.number': 'That circuit number is empty or already used on this panel.', 'elc.err.device': 'One of the ids is not a device, or is a panel (a panel is never on a circuit).',
  'elc.err.gone': 'No such circuit.', 'elc.err.poles': 'Poles must be 1, 2 or 3.', 'elc.err.volts': 'Volts must be between 0 and 100000.', 'elc.err.breaker': 'The breaker rating must be between 0 and 10000 A.',
  'elc.err.material': 'The conductor material is cu or al.', 'elc.err.size': 'That is not a conductor size: use mm² such as 2.5, an AWG gauge such as "12 AWG" or "1/0", or kcmil such as "250 kcmil".',
  'elc.err.length': 'The cable length must be between 0 and 100000 m.', 'elc.err.nolabels': 'No device carries a circuit label that is not a circuit already.', 'elc.err.setting': 'A setting is out of range.',
  'elc.err.ampacity': 'The capacity table has no line that reads as "size, amps".', 'elc.err.noproject': 'The model has no project to keep the settings in.',
};
const CIRCUIT_FIELDS = {
  name: { type: 'string', description: 'What the circuit feeds, e.g. "Kitchen sockets".', minLength: 1, maxLength: 80 },
  number: { type: 'string', description: 'Its number on the panel, e.g. "3" (default: the next free one).', minLength: 1, maxLength: 20 },
  poles: { type: 'integer', enum: [1, 2, 3], description: 'Breaker poles: 1, 2, or 3 (three phase).' },
  phase: { type: 'string', description: 'The phase or phases it is on: A, B, C, AB, BC, AC or ABC.', maxLength: 3 },
  volts: num('Circuit voltage (three phase: line to line); 0 = the default for its devices.', 0, 100000),
  breaker_a: num('Breaker rating in amperes.', 0, 10000),
  material: { type: 'string', enum: ['cu', 'al'], description: 'Conductor material: cu (copper) or al (aluminium).' },
  size: { type: 'string', description: 'Conductor size: mm² such as "2.5", AWG such as "12 AWG" or "1/0", or "250 kcmil"; an empty string clears it.', maxLength: 20 },
  length_m: num('A typed cable length in meters; 0 = work it out from where the panel and the devices stand.', 0, 100000),
};
const specOf = (a) => ({ name: a.name, number: a.number, poles: a.poles, phase: a.phase, volts: a.volts, breakerA: a.breaker_a, material: a.material, size: a.size, lengthM: a.length_m });
const rowOut = (c) => ({ guid: c.guid, name: c.name, number: c.number, panel: c.panel, panel_tag: c.panelTag, poles: c.poles, phase: c.phase, volts: r1(c.volts), load_w: r1(c.watts), amps: r2(c.amps), breaker_a: c.breakerA || null, material: c.material,
  size: c.size, length_m: r2(c.lengthM), length_typed: c.lengthTyped, drop_v: r3(c.dropV), drop_pct: r2(c.dropPct), capacity_a: c.capacity, status: c.status, issues: c.issues, needs_size: c.needs ?? undefined, devices: c.devices.slice(0, 200) });

export function circuitTools(env) {
  const E = () => { const ed = env.ed(); if (!ed) throw new ToolError('not_open', 'No IFC model is open in BimCraft.', { next: ['Open a model, then call this tool again.'] }); return ed; };
  const W = () => { const ed = E(); return new ModelWriter(ed.W, ed.api, ed.mid); };
  const edit = async (label, op) => { try { return await env.apply(label, op); } catch (e) { throw new ToolError(e?.key ? 'invalid_argument' : 'failed', REFUSALS[e?.key] || String(e?.key || e?.message || e), { next: e?.key === 'elc.err.panel' ? ['Call devices_list with kind board to get a panel\'s GlobalId, or add one with devices_add.'] : [] }); } };
  const circuit = (guid) => { const c = readCircuits(W()).find((x) => x.guid === guid); if (!c) throw new ToolError('not_found', 'No circuit with GlobalId ' + guid + '.', { next: ['Call circuits_list to get the circuits\' ids.'] }); return c; };
  const settingsOut = (S) => ({ max_drop_pct: S.maxDropPct, conductor_temp_c: S.tempC, load_factor: S.loadFactor, power_factor: S.pf, resistance_factor: S.factor, reactance_mohm_per_m: S.xMohmPerM, sizes: S.sizes,
    capacity_table: S.ampacityRows ? { name: S.ampacityName.trim(), rows: S.ampacityRows } : null });
  const method = 'Resistance from resistivity (copper 1.7241e-8, aluminum 2.8264e-8 ohm meter at 20 C, corrected to the conductor temperature) and the nominal cross-section; drop = 2 I L R (one phase) or 1.732 I L R (three phase), each device taking its current where it stands along the cable. Current-carrying capacity is checked only against the table the person entered.';
  const checked = (r) => ({ load_against_breaker: true, voltage_drop: true, capacity: r.settings.ampacityRows > 0 });

  return [
    {
      name: 'circuits_list', group: 'read', untrusted: true, title: 'List electrical circuits',
      description: 'Every circuit in the model: its panel, number, breaker (rating, poles, phase), cable (material, size, length), the devices it feeds, and the worked-out load, current, voltage drop and status. Trace a device to its panel by finding it in a circuit\'s devices. Devices with a load that are on no circuit are listed too.',
      inputSchema: obj({ panel: GUID('Only this panel\'s circuits (its GlobalId).'), units: UNITS, limit: { type: 'integer', minimum: 1, maximum: 500, description: 'Most circuits to return.', default: 200 }, offset: { type: 'integer', minimum: 0, maximum: 100000, description: 'Circuits to skip.', default: 0 } }),
      run: (a) => {
        const r = checkCircuits(W(), { units: a.units || 'mm' }), o = a.offset ?? 0, n = a.limit ?? 200;
        const boards = readDevices(W()).filter((d) => isBoard(d.kind)).map((d) => ({ guid: d.guid, tag: d.tag, kind: d.kind }));
        const list = r.circuits.filter((c) => !a.panel || c.panel === a.panel);
        return { panels: boards, total: list.length, offset: o, returned: Math.min(Math.max(list.length - o, 0), n), circuits: list.slice(o, o + n).map(rowOut), unassigned: r.unassigned.slice(0, 200), settings: settingsOut(r.settings) };
      },
    },
    {
      name: 'circuits_check', group: 'read', untrusted: true, title: 'Check circuit load, wire and drop',
      description: 'Checks every circuit: the load current against the breaker, the voltage drop at the last device against the limit, and, only when the person has entered a current-carrying capacity table, the conductor against the breaker; also what stands in the working space in front of a panel or in the dedicated space above and below it (an aid, not a code check). Returns Problems and the conductor sizes that would pass (apply them with circuit_change). The result says which checks ran and the method used.',
      inputSchema: obj({ units: UNITS }),
      run: (a) => {
        const r = checkCircuits(W(), { units: a.units || 'mm' });
        const around = spaceProblems(checkPanelSpaces(W()));   // the space around each panel: listed with the circuits' findings
        return { circuits: r.circuits.slice(0, 500).map(rowOut), problems: [...r.problems, ...around.map((p) => ({ ...p, severity: p.severity === 'note' ? 'info' : p.severity, about: p.about }))].slice(0, 200).map((p) => ({ code: p.code, severity: p.severity, text: p.text, about: (p.about || []).map((x) => x.id), req: p.req, found: p.found })),
          proposals: r.proposals.map((p) => ({ circuit: p.guid, size: p.size, drop_pct: r2(p.dropPct), capacity_checked: p.ampacityChecked })), checks_run: checked(r), settings: settingsOut(r.settings), method,
          notes: r.notes.map((n) => n.key === 'elc.note.noampacity' ? 'No current-carrying capacity table is entered: sizes are judged on voltage drop only. Enter the table of the code in force with circuit_settings_set.' : 'Resistance is that of a solid conductor of the nominal area (resistance factor 1); stranding adds a few percent.') };
      },
    },
    {
      name: 'panel_schedule_get', group: 'read', untrusted: true, title: 'A panel\'s schedule',
      description: 'The schedule of one panel, derived from its circuits: number, name, breaker, poles, phase, volts, device count, load, current, wire, cable length, voltage drop and status per circuit, the totals, the load on each phase, and the same as CSV text.',
      inputSchema: obj({ panel: GUID('The panel\'s GlobalId (a device of kind board or board.sub, from devices_list).'), units: UNITS }, ['panel']),
      run: (a) => {
        const p = readDevices(W()).find((d) => d.guid === a.panel);
        if (!p || !isBoard(p.kind)) throw new ToolError('not_found', 'No panel with GlobalId ' + a.panel + '.', { next: ['Call devices_list with kind board to get the panels.'] });
        const en = (k) => ({ 'model.sch.total': 'Total', 'elc.status.ok': 'ok', 'elc.status.warn': 'check', 'elc.status.fail': 'fails' }[k] || k.replace(/^elc\.sch\./, ''));
        const s = panelSchedule(W(), a.panel, { units: a.units || 'mm', t: en });
        return { panel: { guid: p.guid, tag: p.tag }, head: s.head, rows: s.rows.slice(0, 500), total: s.total, phase_load_w: s.phases, csv: scheduleCsv(s).slice(0, 60000) };
      },
    },
    {
      name: 'electrical_outage', group: 'read', untrusted: true, title: 'What goes dark with a breaker off',
      description: 'For circuits whose breakers are off (circuits), or a whole panel (panel): every device cut, with its room, level, watts, whether the person ticked it as an emergency load and whether a standby supply feeds it; the rooms left with no lighting; the total watts; and the emergency loads with no standby supply. Changes nothing. Panels fed from another panel are not followed. It is an aid: it says nothing about whether an installation complies with a rule.',
      inputSchema: obj({ circuits: { type: 'array', minItems: 1, maxItems: 500, description: 'GlobalIds of the circuits whose breakers are off (from circuits_list).', items: GUID('A circuit\'s GlobalId.') }, panel: GUID('A panel\'s GlobalId: the whole panel is off.') }),
      run: (a) => {
        if (!!a.circuits === !!a.panel) throw new ToolError('invalid_argument', 'Give circuits or panel, one of the two.', { next: ['Call circuits_list to get the ids.'] });
        const w = W();
        if (a.circuits) { const have = new Set(readCircuits(w).map((c) => c.guid)), miss = a.circuits.find((g) => !have.has(g)); if (miss) throw new ToolError('not_found', 'No circuit with GlobalId ' + miss + '.', { next: ['Call circuits_list to get the circuits\' ids.'] }); }
        else if (!readDevices(w).some((d) => d.guid === a.panel && isBoard(d.kind))) throw new ToolError('not_found', 'No panel with GlobalId ' + a.panel + '.', { next: ['Call circuits_list to get the panels.'] });
        const o = readOutage(w, roomsFor(w, 'auto').rooms, a.circuits ? { off: a.circuits } : { panel: a.panel }), res = o.result;
        const rm = (i) => roomName(o.rooms, i);
        const out = (r) => ({ guid: r.guid, name: r.tag + ' ' + t('res.el.kind.' + r.kind), room: rm(r.room), level: r.level, watts: r1(r.watts), emergency: r.emergency, standby: r.standby });
        return { devices: res.devices.slice(0, 1000).map(out), rooms_dark: res.rooms_dark.map(rm), watts: r1(res.watts), emergency_without_standby: res.emergency_without_standby.slice(0, 500).map(out), not_on_a_circuit: res.unassigned.length, panels_fed_from_this_one_followed: false };
      },
    },
    {
      name: 'circuit_add', group: 'edit', rollbackPreview: true, title: 'Add an electrical circuit',
      description: 'Makes a circuit on a panel: a real object with its breaker and cable (saved as IfcDistributionCircuit, IfcProtectiveDevice and IfcCableSegment), feeding the devices you name. Devices leave any circuit they were on and get this circuit\'s number as their label. One undo step.',
      inputSchema: obj({ panel: GUID('The panel\'s GlobalId (a device of kind board or board.sub).'), ...CIRCUIT_FIELDS,
        devices: { type: 'array', maxItems: 500, description: 'GlobalIds of the devices it feeds.', items: GUID('A device\'s GlobalId.') }, units: UNITS }, ['panel']),
      outputSchema: obj({ circuit: { type: 'string', description: 'The new circuit\'s GlobalId.', maxLength: 64 }, number: { type: 'string', maxLength: 20 }, undo: { type: 'string', description: 'The undo label.', maxLength: 80 } }),
      run: async (a) => {
        const r = await edit('add circuit', addCircuit({ panel: a.panel, ...specOf(a), devices: a.devices || [] }, { units: a.units || 'mm' }));
        const g = r?.guid || [...(r?.made?.keys?.() || [])][0] || '';
        return { circuit: g, number: readCircuits(W()).find((c) => c.guid === g)?.number || '', undo: 'Assistant: add circuit' };
      },
    },
    {
      name: 'circuit_change', group: 'edit', rollbackPreview: true, title: 'Change an electrical circuit',
      description: 'Changes one circuit by GlobalId: name, number, poles, phase, volts, breaker rating, conductor material and size, or a typed cable length. Give at least one. The breaker and cable in the file follow. One undo step.',
      inputSchema: obj({ circuit: GUID('The circuit\'s GlobalId, from circuits_list.'), ...CIRCUIT_FIELDS, units: UNITS }, ['circuit']),
      outputSchema: obj({ circuit: { type: 'string', maxLength: 64 } }),
      run: async (a) => {
        const c = circuit(a.circuit), ch = Object.fromEntries(Object.entries(specOf(a)).filter(([, v]) => v !== undefined));
        if (!Object.keys(ch).length) throw new ToolError('invalid_argument', 'Give at least one of name, number, poles, phase, volts, breaker_a, material, size, length_m.', { next: [] });
        await edit('change circuit ' + c.number, changeCircuit(a.circuit, ch, { units: a.units || 'mm' }));
        return { circuit: a.circuit };
      },
    },
    {
      name: 'circuit_devices_set', group: 'edit', rollbackPreview: true, title: 'Put devices on a circuit',
      description: 'Puts devices on a circuit (they leave any other circuit and take its number as their label). Leave circuit out to take the devices off every circuit. One undo step.',
      inputSchema: obj({ circuit: GUID('The circuit\'s GlobalId; leave out to take the devices off their circuits.'), devices: { type: 'array', minItems: 1, maxItems: 500, description: 'GlobalIds of devices (not panels).', items: GUID('A device\'s GlobalId.') }, units: UNITS }, ['devices']),
      outputSchema: obj({ circuit: { type: 'string', maxLength: 64 }, devices: { type: 'integer', description: 'How many devices the circuit feeds now.', minimum: 0, maximum: 100000 } }),
      run: async (a) => {
        if (a.circuit) circuit(a.circuit);
        await edit(a.circuit ? 'put devices on a circuit' : 'take devices off their circuits', assignDevices(a.circuit || null, a.devices, { units: a.units || 'mm' }));
        return { circuit: a.circuit || '', devices: a.circuit ? readCircuits(W()).find((c) => c.guid === a.circuit)?.devices.length ?? 0 : 0 };
      },
    },
    {
      name: 'circuits_delete', group: 'edit', rollbackPreview: true, title: 'Delete electrical circuits',
      description: 'Removes circuits by GlobalId with their breaker and cable, in one undo step. The devices stay in the model and lose their circuit label. Nothing is removed if any id is not a circuit.',
      inputSchema: obj({ circuits: { type: 'array', minItems: 1, maxItems: 500, description: 'GlobalIds of the circuits to remove.', items: GUID('A circuit\'s GlobalId.') } }, ['circuits']),
      outputSchema: obj({ removed: { type: 'integer', description: 'How many circuits were removed.', minimum: 0, maximum: 100000 } }),
      run: async (a) => {
        const have = new Set(readCircuits(W()).map((c) => c.guid)), guids = [...new Set(a.circuits)], miss = guids.filter((g) => !have.has(g));
        if (miss.length) throw new ToolError('not_found', 'No circuit with GlobalId ' + miss[0] + '. Nothing was removed.', { next: ['Call circuits_list to get the circuits\' ids.'] });
        await edit('delete ' + guids.length + ' circuit' + (guids.length > 1 ? 's' : ''), removeCircuits(guids));
        return { removed: guids.length };
      },
    },
    {
      name: 'circuits_convert', group: 'edit', rollbackPreview: true, title: 'Make circuits from the device labels',
      description: 'Turns the circuit labels devices already carry (the Circuit text of the Electrical tool) into real circuits on one panel: one circuit per label, feeding the devices that carry it. Labels that are circuits already are skipped. One undo step.',
      inputSchema: obj({ panel: GUID('The panel\'s GlobalId.'), units: UNITS }, ['panel']),
      outputSchema: obj({ made: { type: 'integer', description: 'How many circuits were made.', minimum: 0, maximum: 100000 } }),
      run: async (a) => {
        const r = await edit('circuits from labels', circuitsFromLabels(a.panel, { units: a.units || 'mm' }));
        return { made: r?.made?.size ?? 0 };
      },
    },
    {
      name: 'circuit_settings_set', group: 'edit', rollbackPreview: true, title: 'Set circuit limits and capacity table',
      description: 'Keeps the circuit check\'s inputs in the model: the voltage drop limit, the conductor temperature the resistance is taken at, the share of a breaker\'s rating a load may use, the power factor, and the current-carrying capacity table of the code the person works to (lines "size, amps"). BimCraft ships no code table: capacity is checked only against a table entered here. One undo step.',
      inputSchema: obj({
        max_drop_pct: num('Highest voltage drop allowed, percent of the circuit voltage.', 0.1, 50), conductor_temp_c: num('Conductor temperature the resistance is taken at, degrees Celsius.', -50, 250),
        load_factor: num('The share of the breaker\'s rating a load may use, 0.1 to 1 (0.8 = 80 %).', 0.1, 1), power_factor: num('Power factor of the loads, 0.1 to 1.', 0.1, 1),
        resistance_factor: num('Multiplies the nominal resistance, for stranding and lay (1 = a solid conductor of the nominal area).', 0.5, 3), reactance_mohm_per_m: num('Cable reactance per conductor, milliohms per meter (0 = resistive only).', 0, 10),
        sizes: { type: 'string', enum: ['metric', 'awg'], description: 'Which sizes a proposed size is picked from when no capacity table is entered.' },
        capacity_name: { type: 'string', description: 'What the table is, e.g. the standard, table number and installation method.', maxLength: 120 },
        capacity_table: { type: 'string', description: 'The table as text, one line per size: "size, amps" (e.g. "2.5, 24" or "12 AWG, 20"). An empty string removes it.', maxLength: 20000 },
      }),
      outputSchema: obj({ capacity_rows: { type: 'integer', description: 'How many sizes the capacity table holds now.', minimum: 0, maximum: 10000 } }),
      run: async (a) => {
        const ch = { maxDropPct: a.max_drop_pct, tempC: a.conductor_temp_c, loadFactor: a.load_factor, pf: a.power_factor, factor: a.resistance_factor, xMohmPerM: a.reactance_mohm_per_m, sizes: a.sizes, ampacityName: a.capacity_name, ampacityText: a.capacity_table };
        if (Object.values(ch).every((v) => v === undefined)) throw new ToolError('invalid_argument', 'Give at least one setting.', { next: [] });
        await edit('circuit settings', setElecSettings(Object.fromEntries(Object.entries(ch).filter(([, v]) => v !== undefined))));
        void readElecSettings;
        return { capacity_rows: checkCircuits(W()).settings.ampacityRows };
      },
    },
  ];
}
