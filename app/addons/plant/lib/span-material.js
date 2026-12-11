/* SPDX-License-Identifier: Apache-2.0 */
/**
 * span-material.js — what the span rule of a pipe needs from its material (FX.894 part ii). DOM-free, no imports (tested in Node).
 *
 * The span rule itself is the beam formula of support-place.js (a pipe as a continuous beam under its own weight, contents and insulation; the
 * longest span is the smaller of the stress limit and the deflection limit). FX.746 had it for steel only. This file gives it the three numbers
 * it takes from the material: the modulus E, the density and the stress Sh the span's bending stress is held to (`fraction` of it, 0.5 as set).
 *
 *   GROUPS · groupOf(mat) → 'steel' | 'copper' | 'pvc' | 'pex' | null    (null = no table: a person's own spec, or a material we do not know)
 *   propsFor(mat, over?) → { group, E, rho, Sh, creep, Eeff, status, over: { E, Sh } } | null     over = { [group]: { E?, Sh? } } typed by the person
 *   cleanOver(raw) → the same, held to its limits
 *
 * WHERE THE VALUES COME FROM (said in the panel and the report; none is a maker's catalog value; ALL are `unverified` starting values like Sh = 138 for steel):
 *   steel   E 200 GPa, density 7850, Sh 138 MPa: the starting values support-place.js already had (carbon steel).
 *   copper  density 8940 kg/m3: the density the weights of ASTM B88 tube are worked from (hanger-calc.js). E 117 GPa: the modulus copper tube handbooks give
 *           for drawn tube (17.0 million psi). Sh 41 MPa: the allowable stress for annealed copper tube at room temperature in the pressure-piping codes (about 6 ksi), rounded.
 *           Annealed is the weaker temper, so a drawn tube is held to the lower stress.
 *   pvc     E 2760 MPa = 400,000 psi and the hydrostatic design basis 27.6 MPa = 4,000 psi at 23 C of PVC 1120 (ASTM D1784 / PPI TR-4); the 0.5 of `fraction`
 *           makes the hydrostatic design stress of 13.8 MPa (2,000 psi). Density 1400 kg/m3 (specific gravity 1.40). Used as a stand-in for the long-term
 *           bending stress: a hoop-stress rating, so conservative for a beam.
 *   pex     E 700 MPa (a typical flexural modulus of crosslinked polyethylene tube), hydrostatic design basis 17.2 MPa = 2,500 psi at 23 C so the 0.5 gives the
 *           1,250 psi hydrostatic design stress of ASTM F876 at 23 C. Density 940 kg/m3.
 *   Plastic creeps: it keeps deflecting under a steady load, so the deflection limit uses `creep` (0.4) of the short-term modulus: the value of first principles
 *   (a long-held load), not of a standard. Every plastic value is for 23 C; a warm or hot service shortens the span a lot, so the report says to check the
 *   service temperature. Typed values (`over`) replace E and Sh of a material; the density and creep are not typed.
 */
export const GROUPS = {
  steel: { E: 200000, rho: 7850, Sh: 138, creep: 1 },
  copper: { E: 117000, rho: 8940, Sh: 41, creep: 1 },
  pvc: { E: 2760, rho: 1400, Sh: 27.6, creep: 0.4 },
  pex: { E: 700, rho: 940, Sh: 17.2, creep: 0.4 },
};
const OF = { steel: 'steel', copper: 'copper', acr: 'copper', pvc: 'pvc', 'pvc-sold': 'pvc', 'pvc-esg': 'pvc', pex: 'pex' };
export const groupOf = (mat) => OF[String(mat || '')] || null;
const fin = (v) => typeof v === 'number' && Number.isFinite(v);

export function cleanOver(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const g of Object.keys(GROUPS)) {
    const r = raw[g]; if (!r || typeof r !== 'object') continue;
    const E = Number(r.E), Sh = Number(r.Sh), o = {};
    if (fin(E) && E > 0 && E <= 1e6) o.E = E;
    if (fin(Sh) && Sh > 0 && Sh <= 1000) o.Sh = Sh;
    if (Object.keys(o).length) out[g] = o;
  }
  return out;
}

export function propsFor(mat, over = {}) {
  const group = groupOf(mat);
  if (!group) return null;
  const base = GROUPS[group], o = cleanOver(over)[group] || {};
  const E = o.E ?? base.E, Sh = o.Sh ?? base.Sh;
  return { group, E, rho: base.rho, Sh, creep: base.creep, Eeff: E * base.creep, status: o.E !== undefined || o.Sh !== undefined ? 'typed' : 'unverified', over: o };
}
