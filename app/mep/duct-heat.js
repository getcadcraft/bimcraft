/* SPDX-License-Identifier: Apache-2.0 */
/**
 * duct-heat.js — heat lost or gained along a duct run (FX.1215, key bf-fan-point). DOM-free, SI inside (m, m³/s, W, °C, W/(m·K)).
 * Clean room: published steady-state formulas, written here, no copied tables. Sources:
 *
 *   OVERALL RESISTANCE of a duct in still surroundings, per metre of run (resistances in series across a cylindrical wall):
 *       R' = 1 / (hi · π · Di)  +  ln(Do / Di) / (2 π k)  +  1 / (ho · π · Do)         [K·m/W]
 *     Di inside diameter, Do = Di + 2 t the outside diameter with insulation of thickness t and conductivity k; hi the film inside, ho the film
 *     outside. A bare duct has Do = Di (no middle term). The sheet-metal wall is neglected (its resistance is a thousandth of the rest).
 *     Source: ASHRAE Handbook, Fundamentals, "Heat Transfer" chapter, steady conduction through a cylindrical wall and thermal resistances in
 *     series; the same derivation is in F. P. Incropera et al., Fundamentals of Heat and Mass Transfer, the composite-cylinder section of the
 *     chapter on one-dimensional steady conduction. A rectangular or oval duct is treated as a cylinder of the same PERIMETER (Di = P / π), the
 *     usual engineering substitution; it is least exact for a very flat duct.
 *
 *   FILM INSIDE (forced convection, turbulent): Dittus–Boelter, Nu = 0.023 Re^0.8 Pr^n with n = 0.4 when the air is heated and 0.3 when it is
 *     cooled (Incropera, internal-flow chapter); hi = Nu · k_air / Dh, Dh = 4 A / P the hydraulic diameter. Below Re 2300 the fully developed
 *     laminar value Nu = 3.66 (constant wall temperature, same chapter) is used, and Nu is never taken under that. Air at about 20 °C: k_air =
 *     0.0257 W/(m·K), Pr = 0.713, kinematic viscosity from sizing.js AIR (ASHRAE standard air). The transition range (2300 to 10000) is the
 *     rough part of the method and is said so in the help.
 *   FILM OUTSIDE: a labelled default of 8.3 W/(m²·K), the usual published combined (convection + radiation) surface film of still indoor air
 *     (ASHRAE Handbook, Fundamentals, "Thermal and Water Vapor Transmission Data", surface conductances; R = 0.12 m²·K/W). The person can type
 *     another value for the system.
 *   AIR: density from sizing.js (1.204 kg/m³) and specific heat 1006 J/(kg·K), dry air (ASHRAE Handbook, Fundamentals, "Psychrometrics").
 *
 *   AIR TEMPERATURE ALONG THE RUN: with the run's surroundings at Ta and the air carrying m cp = ρ Q cp (W/K), the air temperature changes by
 *       T(x) = Ta + (T0 − Ta) · exp(− x / (R' · m · cp))
 *     (the steady energy balance m cp dT = (Ta − T) dx / R'; Incropera, "Heat exchanger" / internal-flow chapters, the case of constant
 *     surroundings, NTU = L / (R' m cp)). Heat lost by the air over a run of length L: q = m cp (T0 − T(L)), negative when the air gains heat.
 *   MIXING at a junction (return or exhaust air flowing toward the fan): the mean of the incoming temperatures weighted by their airflow
 *     (energy balance of an adiabatic mixing tee, same specific heat).
 */
import { AIR } from './sizing.js';

export const CP_AIR = 1006;                 // J/(kg·K)
export const K_AIR = 0.0257;                // W/(m·K), about 20 °C
export const PR_AIR = 0.713;
/** Labelled defaults the pane shows. The temperatures are never defaulted: they are the person's. */
export const HEAT_DEFAULTS = {
  filmOut: 8.3,        // W/(m²·K), still indoor air, combined film (ASHRAE Fundamentals, thermal and water vapor transmission data)
  insK: 0.04,          // W/(m·K), glass-fiber / mineral-wool duct insulation at about 24 °C, typical published figure: the person replaces it by the product's
  maxDevK: 3,          // K, the least departure of a terminal's air from the supply temperature that is worth a Problem: the person's own limit
};

/** Geometry of one run's section → { Pi (perimeter, m), A (area, m²), Dh }. shape: 'round' | 'rect' | 'oval'; w, h in mm. */
export function sectionGeometry(shape, wMm, hMm) {
  const w = wMm / 1000, h = (shape === 'round' ? wMm : hMm) / 1000;
  if (!(w > 0) || !(h > 0)) return null;
  let P, A;
  if (shape === 'round') { P = Math.PI * w; A = Math.PI * w * w / 4; }
  else if (shape === 'oval') { const a = w / 2, b = h / 2; P = Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b))); A = Math.PI * a * b; }   // Ramanujan's perimeter of an ellipse
  else { P = 2 * (w + h); A = w * h; }
  return { Pi: P, A, Dh: 4 * A / P };
}

/** Film inside the duct, W/(m²·K), for the flow Q (m³/s). `heating`: the air is being heated (it is colder than its surroundings). */
export function filmInside(Q, g, heating = false) {
  if (!(Q > 0) || !g) return 0;
  const V = Q / g.A, Re = V * g.Dh / AIR.nu;
  const Nu = Re < 2300 ? 3.66 : Math.max(3.66, 0.023 * Re ** 0.8 * PR_AIR ** (heating ? 0.4 : 0.3));
  return Nu * K_AIR / g.Dh;
}

/** Resistance per metre of run, K·m/W. ins: { mm, k } (mm 0 = bare). */
export function resistancePerM(g, hi, ho, ins) {
  const Di = g.Pi / Math.PI, t = Math.max(0, (ins?.mm || 0) / 1000), k = ins?.k > 0 ? ins.k : HEAT_DEFAULTS.insK;
  const Do = Di + 2 * t;
  return 1 / (hi * Math.PI * Di) + (t > 0 ? Math.log(Do / Di) / (2 * Math.PI * k) : 0) + 1 / (ho * Math.PI * Do);
}

/** Air temperature after a length L (m) of a run carrying Q (m³/s): from T0, in surroundings Ta, resistance R' (K·m/W). */
export function airAfter(T0, Ta, L, Q, Rp) {
  const mcp = AIR.rho * Q * CP_AIR;
  if (!(mcp > 0) || !(Rp > 0)) return T0;
  return Ta + (T0 - Ta) * Math.exp(-L / (Rp * mcp));
}

/**
 * heatAlong(res, { attrs, toFan, s }) → { ok, segs, runs, terminals, totalW, atFanC? }
 *   res: analyzeDucts result (tree, segs with run / flow / length, terminals);   attrs[run] = { shape, wMm, hMm };
 *   s: { supplyC (air entering the system), ambientC, insMm, insK, filmOut, maxDevK, runs: { runId: { insMm, insK, ambientC } } } (all optional but the two temperatures).
 */
export function heatAlong(res, { attrs = {}, toFan = false, s = {} } = {}) {
  if (!Number.isFinite(s.supplyC) || !Number.isFinite(s.ambientC)) return { ok: false, key: 'heat.notemps' };
  const tree = res.tree, segById = new Map(res.segs.map((x) => [x.id, x]));
  const ho = s.filmOut > 0 ? s.filmOut : HEAT_DEFAULTS.filmOut;
  const out = new Map();                                                     // seg id → { tIn, tOut, qW, Rp, ... }
  const per = (run) => {
    const o = s.runs?.[run] || {};
    return { ambientC: Number.isFinite(o.ambientC) ? o.ambientC : s.ambientC, insMm: Number.isFinite(o.insMm) ? o.insMm : (s.insMm || 0), insK: o.insK > 0 ? o.insK : (s.insK > 0 ? s.insK : HEAT_DEFAULTS.insK) };
  };
  const calc = (id, tIn) => {                                                // one piece from the air temperature entering it
    const sg = segById.get(id), a = attrs[sg.run] || {}, g = sectionGeometry(a.shape, a.wMm, a.hMm), p = per(sg.run);
    if (!g || !(sg.flow > 0)) return { id, run: sg.run, tIn, tOut: tIn, qW: 0, Rp: null, skipped: true, ...p };
    const hi = filmInside(sg.flow, g, tIn < p.ambientC), Rp = resistancePerM(g, hi, ho, { mm: p.insMm, k: p.insK });
    const tOut = airAfter(tIn, p.ambientC, sg.length, sg.flow, Rp);
    return { id, run: sg.run, tIn, tOut, qW: AIR.rho * sg.flow * CP_AIR * (tIn - tOut), Rp, hi, ...p };
  };
  const nodeT = new Map();                                                   // node → air temperature there
  if (!toFan) {                                                              // supply: the air runs down the tree from the source
    nodeT.set(tree.root, s.supplyC);
    for (const id of tree.order) { const sg = tree.segOf.get(id), r = calc(id, nodeT.get(sg.a)); out.set(id, r); nodeT.set(sg.b, r.tOut); }
  } else {                                                                   // return / exhaust: the air enters at the grilles and mixes toward the fan
    const termQ = new Map(); for (const t of res.terminals) if (t.reached !== false) termQ.set(t.node, (termQ.get(t.node) || 0) + t.lps / 1000);
    const mix = (n) => {                                                     // [Q·T sum, Q sum] arriving at node n from below and from terminals there
      let qt = 0, q = 0;
      if (termQ.has(n)) { qt += termQ.get(n) * s.supplyC; q += termQ.get(n); }
      for (const c of tree.children.get(n) || []) {
        const sg = tree.segOf.get(c), [bt, bq] = mix(sg.b);
        if (bq > 0) { const t0 = bt / bq, r = calc(c, t0); out.set(c, r); qt += bq * r.tOut; q += bq; }
      }
      return [qt, q];
    };
    const [qt, q] = mix(tree.root);
    nodeT.set(tree.root, q > 0 ? qt / q : s.supplyC);
    for (const t of res.terminals) if (t.reached !== false && !nodeT.has(t.node)) nodeT.set(t.node, s.supplyC);
  }
  const segs = [...out.values()];
  const runs = new Map();
  for (const r of segs) { const x = runs.get(r.run) || { run: r.run, qW: 0, lengthM: 0, tIn: r.tIn, tOut: r.tOut, insMm: r.insMm, ambientC: r.ambientC }; x.qW += r.qW; x.lengthM += segById.get(r.id).length; x.tOut = r.tOut; runs.set(r.run, x); }
  const terminals = res.terminals.map((t) => {
    if (t.reached === false) return { key: t.key, label: t.label || t.key, reached: false };
    const tC = toFan ? s.supplyC : (nodeT.get(t.node) ?? s.supplyC);
    return { key: t.key, label: t.label || t.key, reached: true, tC, devK: tC - s.supplyC };
  });
  const maxDev = s.maxDevK > 0 ? s.maxDevK : HEAT_DEFAULTS.maxDevK;
  return { ok: true, segs, runs: [...runs.values()], terminals, totalW: segs.reduce((a, r) => a + r.qW, 0), atFanC: toFan ? nodeT.get(tree.root) : null, maxDevK: maxDev, toFan,
    used: { supplyC: s.supplyC, ambientC: s.ambientC, filmOut: ho, insMm: s.insMm || 0, insK: s.insK > 0 ? s.insK : HEAT_DEFAULTS.insK } };
}
