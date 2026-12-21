/* SPDX-License-Identifier: Apache-2.0 */
/**
 * service-marks-read.js (MW.607): what a mark on a duct, pipe, air terminal, fixture or equipment piece needs from the model, for one level.
 *   (MW.712: a run also carries zs, a device z: heights above the level, for elevations and sections)
 *   readServices(w, storey) → { runs: [{ id, guid, of: 'duct' | 'pipe', storey, pts: [[x, y]], half, words: { size, sys, slope }, typeKey, typeName, mark: '' }],
 *                               devices: [{ id, guid, of: 'terminal' | 'fixture' | 'equipment', storey, p: [x, y], rot (deg), half, mark, typeName, typeKey, words: { flow } }] }
 * The words are plain: a size as the run's section writes it, a short system code, a slope in per cent, a flow in L/s. plan-marks.js picks among them.
 */
import { readRuns, sectionOf, readFixturePorts, placeIn, drainMinimum } from './mep-model.js';
import { readEquipment, buildEquipment, EQUIPMENT } from './mep/equipment.js';
import { val } from './ifc-util.js';

/** The drawing codes of the services (as printed on a plan; not words of the app). */
const CODE = { supply: 'SA', return: 'RA', exhaust: 'EA', outside: 'OA', tray: 'TRAY', conduit: 'CND', cw: 'CW', hw: 'HW', hwr: 'HWR', san: 'SAN', vent: 'V', storm: 'STM', chw: 'CHW', hhw: 'HHW', gas: 'G', fire: 'FP', refl: 'RL', refg: 'RG', cond: 'CD', cdw: 'CDW' };   // i18n-ignore: drawing codes
export const sysCode = (k) => CODE[k] || String(k || '').toUpperCase();
const isTerminal = (k) => EQUIPMENT[k]?.cls?.[0] === 'IFCAIRTERMINAL';   // MW.1121: every air terminal kind (the round diffuser too)
const pct = (s) => { const v = Math.abs(s) * 100; return v ? (v < 1 ? v.toFixed(2) : v.toFixed(1)).replace(/\.?0+$/, '') + '%' : ''; };

/** MW.1093: the keynote an element carries (CadCraft_Keynote.Key), as { keynote } or nothing. */
const kn = (w, id) => { try { const k = w.readPset(id, 'CadCraft_Keynote')?.Key; return k ? { keynote: String(k) } : {}; } catch (e) { return {}; } };

export function readServices(w, storey) {
  const runs = [], devices = [];
  for (const r of readRuns(w)) {
    if (r.storey !== storey) continue;
    const sec = sectionOf(r);
    if (!sec) continue;
    const drain = drainMinimum(r) !== null;
    runs.push({ id: r.id, guid: r.guid, of: r.kind, storey, pts: r.points.map((q) => [q[0], q[1]]), zs: r.points.map((q) => q[2] || 0), half: Math.max(sec.w, sec.h) / 2, words: { size: sec.label, sys: sysCode(r.system), slope: drain ? pct(r.slope) : '' },
      typeKey: r.kind + ':' + r.system + ':' + sec.label, typeName: sec.label + ' ' + sysCode(r.system), mark: '', ...kn(w, r.id) });
  }
  const taken = new Set();
  let eq = [];
  try { eq = readEquipment(w); } catch (e) { eq = []; }
  for (const e of eq) {
    if (e.storey !== storey) continue;
    taken.add(e.guid);
    let b = null; try { b = buildEquipment(e.kind, e.values).built; } catch (x) { b = null; }
    let name = '', calc = null;
    try { name = String(val(w.api.GetLine(w.mid, e.id, false).Name) || ''); } catch (x) { name = ''; }
    try { calc = w.readPset(e.id, 'CadCraft_MepCalc'); } catch (x) { calc = null; }
    const q = Number(calc && calc.AirflowLps) || 0;
    devices.push({ id: e.id, guid: e.guid, of: isTerminal(e.kind) ? 'terminal' : 'equipment', storey, p: [e.x, e.y], z: e.z || 0, rot: e.rot || 0, half: Math.max(b?.w || 300, b?.d || 300) / 2,
      mark: e.tag, typeName: name || e.kind, typeKey: e.kind + ':' + JSON.stringify(e.values), words: { flow: q > 0 ? Math.round(q * 10) / 10 + ' L/s' : '' }, ...kn(w, e.id) });
  }
  // fixtures: the elements that own a fixture's connectors
  const seen = new Set();
  let ports = [];
  try { ports = readFixturePorts(w); } catch (e) { ports = []; }
  const st = storey ? w.api.GetLine(w.mid, storey, false) : null;
  for (const q of ports) {
    if (q.storey !== storey || !q.fixture || seen.has(q.owner) || !st?.ObjectPlacement) continue;
    seen.add(q.owner);
    const line = w.api.GetLine(w.mid, q.owner, false), guid = val(line.GlobalId);
    if (!guid || taken.has(guid)) continue;
    let at; try { at = placeIn(w, st.ObjectPlacement.value, q.owner); } catch (e) { continue; }
    devices.push({ id: q.owner, guid, of: 'fixture', storey, p: [at.p[0], at.p[1]], z: at.p[2] || 0, rot: 0, half: 350, mark: String(val(line.Tag) || ''), typeName: String(val(line.Name) || q.fixture), typeKey: String(q.fixture), words: { flow: '' }, ...kn(w, q.owner) });
  }
  return { runs, devices };
}
