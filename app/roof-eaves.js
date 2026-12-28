/* SPDX-License-Identifier: Apache-2.0 */
/**
 * roof-eaves.js — the eaves a roof TYPE keeps (0.16 MW.1708), pure data: no imports. Lengths are millimetres, as the rest of a type.
 *   eaves = { overhang?, rake? (gable overhang), fasciaHeight? (0 = no fascia), soffit? }   a field that is absent is not set by the type
 * cleanEaves(raw) → the block | null. eavesOfRoof(roof) → the block a roof's own settings give (its per-edge overhangs stay with it).
 */
const LIMITS = { overhang: 10000, rake: 10000, fasciaHeight: 2000 };

export function cleanEaves(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  for (const [k, hi] of Object.entries(LIMITS)) {
    const v = raw[k];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= hi) out[k] = Math.round(v * 1000) / 1000;
  }
  if (typeof raw.soffit === 'boolean') out.soffit = raw.soffit;
  return Object.keys(out).length ? out : null;
}

export const eavesOfRoof = (r) => cleanEaves({ overhang: r.overhang, rake: Number.isFinite(r.rake) ? r.rake : undefined, fasciaHeight: r.fascia, soffit: !!r.soffit });
