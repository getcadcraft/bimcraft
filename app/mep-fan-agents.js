/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * mep-fan-agents.js — the assistant tool of FX.1215 (key bf-fan-point), beside ducts_check in mep-agents.js:
 *   ducts_fan_check   read   the fan's working point against a fan curve, the balancing table and the heat lost or gained along the ducts.
 * It runs the same function the panel does (mep-fan-model.js fanResults on a calcDucts result): no second copy of the maths. Arguments given here
 * replace what the file holds for this call only; nothing is written.
 */
import { calcDucts } from './mep-calc.js';
import { readDuctCalc, fanResults, cleanSettings, terminalLabels } from './mep-fan-model.js';

const r1 = (v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null);
const r2 = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
const num = (description, min, max) => ({ type: 'number', description, minimum: min, maximum: max });

export function fanTools({ W, ToolError, failed, problemsOut, notesOut }) {
  return [{
    name: 'ducts_fan_check', group: 'read', untrusted: true, title: 'Fan point, balancing, duct heat',
    description: 'For a duct system: the fan\'s working point against a typed fan curve (airflow, pressure, percent of design, shaft power), the balancing table (each terminal\'s design airflow, damper pressure, and the airflow with every damper open, index run first), and the temperature at each terminal with the heat lost or gained per run. Uses the curve and temperatures saved in the file unless given here. Nothing is changed.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['system'], properties: {
      system: { type: 'string', description: 'Duct system key: supply, return, exhaust or outside.', minLength: 1, maxLength: 20 },
      ratePaPerM: num('Friction rate for equal friction, pascals per meter.', 0.05, 10), vmaxMs: num('Velocity limit, meters per second.', 1, 25), equipPa: num('Pressure lost in coils, filters and silencers, pascals.', 0, 5000),
      fanPoints: { type: 'array', maxItems: 60, description: 'Fan curve points, each [airflow in liters per second, total pressure in pascals].', items: { type: 'array', minItems: 2, maxItems: 2, items: { type: 'number', minimum: 0, maximum: 1e7 } } },
      shutoffPa: num('Fan shut-off pressure in pascals (airflow zero).', 0, 1e6), efficiencyPercent: num('Fan total efficiency, percent.', 1, 100), terminalDropPa: num('Pressure each terminal takes at its design airflow, pascals (default 0: free outlet).', 0, 1e5),
      candidates: { type: 'array', maxItems: 6, description: 'Other fans to compare against the same duct system for this call only: each { name, points [[airflow L/s, pressure Pa]…], shutoffPa, efficiencyPercent }.', items: { type: 'object', additionalProperties: false, properties: {
        name: { type: 'string', maxLength: 60 }, points: { type: 'array', maxItems: 60, items: { type: 'array', minItems: 2, maxItems: 2, items: { type: 'number', minimum: 0, maximum: 1e7 } } }, shutoffPa: num('Shut-off pressure, pascals.', 0, 1e6), efficiencyPercent: num('Total efficiency, percent.', 1, 100) } } },
      supplyTempC: num('Air temperature entering the system, degrees Celsius.', -90, 150), surroundingTempC: num('Temperature around the ducts, degrees Celsius.', -90, 150),
      insulationMm: num('Insulation thickness on every run, millimeters (0 = bare).', 0, 500), insulationK: num('Insulation conductivity, W/(m K).', 0.005, 5), outsideFilm: num('Outside film coefficient, W/(m2 K).', 0.5, 100),
    } },
    run: (a) => {
      const w = W();
      const r = calcDucts(w, { system: a.system, opts: { method: 'friction', rate: a.ratePaPerM ?? 0.8, vmax: a.vmaxMs ?? 7.5, equipDp: a.equipPa ?? 0 } });
      if (!r.ok) failed(r, ['Draw ducts of system ' + a.system + ', or check the system key.']);
      const s = readDuctCalc(w, a.system, r.rootGuid);
      const over = cleanSettings({
        fan: { points: a.fanPoints ?? s.fan.points, shutoffPa: a.shutoffPa ?? s.fan.shutoffPa, effPct: a.efficiencyPercent ?? s.fan.effPct, termDpPa: a.terminalDropPa ?? s.fan.termDpPa },
        candidates: a.candidates ? a.candidates.map((c) => ({ name: c.name, points: c.points, shutoffPa: c.shutoffPa, effPct: c.efficiencyPercent })) : s.candidates,
        heat: { ...s.heat, supplyC: a.supplyTempC ?? s.heat.supplyC, ambientC: a.surroundingTempC ?? s.heat.ambientC, insMm: a.insulationMm ?? s.heat.insMm, insK: a.insulationK ?? s.heat.insK, filmOut: a.outsideFilm ?? s.heat.filmOut },
      });
      const x = fanResults(r, over, terminalLabels(w, r.res.terminals.map((q) => q.label))), f = x.fan, b = x.balance, h = x.heat;
      return {
        system: a.system, designAirflowLps: r1(b.ok ? b.designTotalLps : 0), fanPaNeeded: r1(r.res.fanPa),
        fan: f.ok ? { status: f.status, curveKind: f.kind, airflowLps: r1(f.q), pressurePa: r1(f.p), percentOfDesign: r1(f.pct), leftOfPeak: f.leftOfPeak, shaftPowerW: r1(f.shaftW), specificFanPowerWPerLps: r2(f.sfp) } : { status: 'none', reason: f.key },
        balancing: b.ok ? { indexTerminal: b.index, openTotalLps: r1(b.openTotalLps), openPressurePa: r1(b.openPa), fanAssumed: b.fanAssumed, terminalDropPa: b.termDpPa,
          terminals: b.rows.map((t) => ({ key: t.key, label: t.label, designLps: r1(t.designLps), lossToTerminalPa: r1(t.pathPa), damperPa: r1(t.damperPa), openLps: r1(t.openLps), openPercentOfDesign: r1(t.openPct) })) } : { reason: b.key },
        heat: h.ok ? { totalW: r1(h.totalW), airAtFanC: r1(h.atFanC), terminals: h.terminals.map((t) => ({ key: t.key, label: t.label, reached: t.reached, airC: r1(t.tC), differenceK: r2(t.devK) })),
          runs: h.runs.map((q) => ({ run: q.run, lengthM: r1(q.lengthM), heatW: r1(q.qW), airOutC: r1(q.tOut) })) } : { reason: h.key },
        compare: x.compare.rows.length ? { bestIndex: x.compare.best, rows: x.compare.rows.map((c) => (c.ok ? { name: c.name, status: c.status, airflowLps: c.status === 'ok' ? r1(c.q) : null, pressurePa: c.status === 'ok' ? r1(c.p) : null, percentOfDesign: c.status === 'ok' ? r1(c.pct) : null, shortOfDesign: c.short, leftOfPeak: c.leftOfPeak, shaftPowerW: r1(c.shaftW), specificFanPowerWPerLps: r2(c.sfp) } : { name: c.name, status: 'error', reason: c.key })) } : null,
        problems: problemsOut(x.problems), notes: notesOut(r.notes),
      };
    },
  }];
}
