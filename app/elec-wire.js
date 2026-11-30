/* SPDX-License-Identifier: Apache-2.0 */
/**
 * elec-wire.js — conductor resistance, voltage drop and wire size from physics (0.12 FX.480, /suggest #1991). No DOM, no model: plain numbers in,
 * plain numbers out; bin/test-bimcraft.mjs --circuits runs it in Node.
 *
 * The method, all of it (nothing here is taken from a code book's tables):
 *   resistivity at 20 °C   annealed copper 1.7241e-8 Ω·m (the International Annealed Copper Standard, IEC 60028); aluminium 2.8264e-8 Ω·m
 *                          (61 % IACS, IEC 60889)
 *   temperature            ρ(T) = ρ20 · (1 + α · (T − 20)), α = 0.00393 / K for copper and 0.00403 / K for aluminium (at 20 °C)
 *   resistance             R = ρ(T) · L / A per conductor, A the nominal cross-section; `factor` (default 1) multiplies it for stranding and lay,
 *                          which this file does not know
 *   current                single phase I = P / (V · pf); three phase I = P / (√3 · V · pf), V line to line
 *   voltage drop           single phase ΔV = 2 · I · L · (R′ · pf + X′ · sin φ) (out and back); three phase ΔV = √3 · I · L · (R′ · pf + X′ · sin φ);
 *                          R′ and X′ per metre of one conductor; X′ is 0 unless given (short building circuits at power factor 1 are resistive)
 *   sizes                  metric: the nominal cross-sections of IEC 60228; AWG: the gauge's own definition, d = 0.127 mm · 92^((36 − n) / 39);
 *                          kcmil: 1 kcmil = 0.5067075 mm²
 *   current-carrying       NOT computed: it depends on insulation, installation method, grouping and ambient temperature, which the code in force
 *   capacity (ampacity)    tabulates. The person enters or pastes the table they work to (parseAmpacity); with no table a size is chosen on voltage
 *                          drop alone and the result says the capacity was not checked.
 *
 *   MATERIALS, METRIC_MM2, AWG_SIZES, BREAKERS_IEC, BREAKERS_US
 *   sizeArea(label) → mm² | null         '2.5', '2.5 mm2', '12 AWG', '#12', '1/0', '250 kcmil'
 *   sizeLabel(label) → the tidy label     ('12 awg' → '12 AWG')
 *   sizeList(system) → [{ label, mm2 }]   system 'metric' | 'awg', small to large
 *   resistancePerM(material, mm2, tempC = 75, factor = 1) → Ω / m of one conductor
 *   current({ watts, volts, phases = 1, pf = 1 }) → A
 *   voltageDrop({ amps, lengthM, phases = 1, rPerM, xPerM = 0, pf = 1 }) → volts
 *   chainDrop({ taps: [{ atM, amps }], phases, rPerM, xPerM, pf }) → volts at the last tap: each load leaves the cable where it stands
 *   parseAmpacity(text) → { ok, rows: Map(label → amps), errors }       lines "size, amps" (a header line and # comments are skipped)
 *   pickSize({ amps, minAmps, taps | lengthM, volts, phases, material, tempC, factor, xPerM, pf, maxDropPct, system, ampacity }) →
 *        { size, mm2, dropV, dropPct, ampacity (A | null), ampacityChecked } | null (no size in the list does it)
 */

export const MATERIALS = {
  cu: { rho20: 1.7241e-8, alpha: 0.00393, ifc: 'COPPER' },
  al: { rho20: 2.8264e-8, alpha: 0.00403, ifc: 'ALUMINIUM' },
};
/** IEC 60228 nominal cross-sections, mm². */
export const METRIC_MM2 = [0.5, 0.75, 1, 1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240, 300, 400, 500, 630];
/** AWG gauges offered, small to large; n = 0, −1, −2, −3 are 1/0 … 4/0. Then kcmil sizes. */
const AWG_N = [18, 16, 14, 12, 10, 8, 6, 4, 3, 2, 1, 0, -1, -2, -3];
const KCMIL = [250, 300, 350, 400, 500, 600, 750, 1000];
const KCMIL_MM2 = 0.5067075;
const awgName = (n) => (n > 0 ? n + ' AWG' : (1 - n) + '/0');
const awgArea = (n) => { const d = 0.127 * 92 ** ((36 - n) / 39); return Math.PI * d * d / 4; };
export const AWG_SIZES = [...AWG_N.map((n) => ({ label: awgName(n), mm2: awgArea(n) })), ...KCMIL.map((k) => ({ label: k + ' kcmil', mm2: k * KCMIL_MM2 }))];
/** Usual breaker ratings, amperes (the preferred values makers sell; any number can be typed). */
export const BREAKERS_IEC = [6, 10, 13, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125];
export const BREAKERS_US = [15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 110, 125, 150, 175, 200];

const tidy = (s) => String(s ?? '').trim().toLowerCase().replace(/mm²|mm\^2|sq\.?\s*mm|mm2/g, '').replace(/^#/, '').replace(/\s+/g, ' ').trim();
/** A size label → { label, mm2 } | null. */
function parseSize(label) {
  let s = tidy(label);
  if (!s) return null;
  if (/^\s*#/.test(String(label)) && /^\d+$/.test(s)) s += ' awg';   // "#12" is a gauge
  let m = /^(\d+)\s*\/\s*0(\s*awg)?$/.exec(s);
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 4) { const n = 1 - Number(m[1]); return { label: awgName(n), mm2: awgArea(n) }; }
  m = /^(\d+)\s*(awg|ga|gauge)$/.exec(s);
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 40) { const n = Number(m[1]); return { label: awgName(n), mm2: awgArea(n) }; }
  m = /^(\d+(?:\.\d+)?)\s*(kcmil|mcm)$/.exec(s);
  if (m && Number(m[1]) > 0) return { label: Number(m[1]) + ' kcmil', mm2: Number(m[1]) * KCMIL_MM2 };
  m = /^(\d+(?:\.\d+)?)$/.exec(s);
  if (m && Number(m[1]) > 0 && Number(m[1]) <= 2000) return { label: String(Number(m[1])), mm2: Number(m[1]) };
  return null;
}
export const sizeArea = (label) => parseSize(label)?.mm2 ?? null;
export const sizeLabel = (label) => parseSize(label)?.label ?? '';
export const sizeList = (system) => (system === 'awg' ? AWG_SIZES.map((x) => ({ ...x })) : METRIC_MM2.map((a) => ({ label: String(a), mm2: a })));

export function resistancePerM(material, mm2, tempC = 75, factor = 1) {
  const M = MATERIALS[material] || MATERIALS.cu;
  if (!(mm2 > 0)) return NaN;
  return M.rho20 * (1 + M.alpha * (tempC - 20)) / (mm2 * 1e-6) * (factor > 0 ? factor : 1);
}
export function current({ watts, volts, phases = 1, pf = 1 }) {
  if (!(volts > 0) || !(pf > 0)) return NaN;
  return (watts || 0) / ((phases === 3 ? Math.sqrt(3) : 1) * volts * pf);
}
const dropK = (phases) => (phases === 3 ? Math.sqrt(3) : 2);
const zPerM = (rPerM, xPerM, pf) => { const c = Math.min(1, Math.max(0, pf)); return rPerM * c + (xPerM || 0) * Math.sqrt(1 - c * c); };
export function voltageDrop({ amps, lengthM, phases = 1, rPerM, xPerM = 0, pf = 1 }) {
  return dropK(phases) * amps * lengthM * zPerM(rPerM, xPerM, pf);
}
/** Loads along one cable: each tap { atM (metres of cable from the breaker), amps } leaves the cable there; the drop at the last one. */
export function chainDrop({ taps, phases = 1, rPerM, xPerM = 0, pf = 1 }) {
  const list = (taps || []).filter((t) => t.amps > 0 && t.atM >= 0).sort((a, b) => a.atM - b.atM);
  let rest = list.reduce((s, t) => s + t.amps, 0), at = 0, moment = 0;
  for (const t of list) { moment += rest * (t.atM - at); at = t.atM; rest -= t.amps; }   // Σ (current in the piece × its length)
  return dropK(phases) * moment * zPerM(rPerM, xPerM, pf);
}

/** The person's own table of current-carrying capacity: lines "size, amps". */
export function parseAmpacity(text) {
  const rows = new Map(), errors = [];
  String(text || '').split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) return;
    const cells = line.split(/[,;\t]/).map((c) => c.trim());
    if (cells.length < 2) { errors.push({ line: i + 1, key: 'cells' }); return; }
    const sz = parseSize(cells[0]), a = Number(cells[1]);
    if (!sz || !(a > 0)) { if (i === 0 && !rows.size && !/\d/.test(cells[1])) return; errors.push({ line: i + 1, key: sz ? 'amps' : 'size' }); return; }   // a header line is skipped
    rows.set(sz.label, a);
  });
  return { ok: rows.size > 0, rows, errors };
}

/** The smallest size that keeps the drop within the limit and, when a capacity table is given, carries `minAmps` (the breaker's rating). */
export function pickSize(o) {
  const amp = o.ampacity instanceof Map && o.ampacity.size ? o.ampacity : null;
  let list = sizeList(o.system);
  if (amp) { const own = [...amp.keys()].map((l) => parseSize(l)).filter(Boolean).sort((a, b) => a.mm2 - b.mm2); if (own.length) list = own; }   // only sizes the table lists can be judged
  const need = Math.max(o.minAmps || 0, 0);
  for (const s of list) {
    const cap = amp ? amp.get(s.label) ?? null : null;
    if (amp && !(cap >= need)) continue;
    const rPerM = resistancePerM(o.material, s.mm2, o.tempC ?? 75, o.factor ?? 1);
    const dropV = o.taps ? chainDrop({ taps: o.taps, phases: o.phases, rPerM, xPerM: o.xPerM, pf: o.pf ?? 1 }) : voltageDrop({ amps: o.amps, lengthM: o.lengthM, phases: o.phases, rPerM, xPerM: o.xPerM, pf: o.pf ?? 1 });
    const dropPct = dropV / o.volts * 100;
    if (o.maxDropPct > 0 && dropPct > o.maxDropPct) continue;
    return { size: s.label, mm2: s.mm2, dropV, dropPct, ampacity: cap, ampacityChecked: !!amp };
  }
  return null;
}
