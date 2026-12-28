/* SPDX-License-Identifier: Apache-2.0 */
/**
 * frame-combos.js — load combinations generated from a design code (0.7 SU.878, session make-07). DOM-free, imports
 * nothing. The code-neutral half of the structural-design step: it only turns the model's load cases (by kind) into
 * combinations `{ id, name, factors: [{ case, f }], limit, clause }` that frame-solve.js solves like any typed one; the
 * member checks (frame-design.js) then read the combinations marked `limit: 'strength'`.
 *
 * Two families, chosen per project:
 *   'asce-aisc'  ASCE 7-16 §2.3.1 and, with earthquake, §2.3.6 combinations for strength design (LRFD), with W taken as the strength-level wind
 *                load; serviceability: D + L, D + (Lr or S), D + 0.6 W (a common reading of ASCE 7 Appendix C, the engineer
 *                sets the project's own)
 *   'en'         EN 1990 Eq. (6.10), or (6.10a) + (6.10b) with ξ, for the persistent and transient STR/GEO situation;
 *                seismic Eq. (6.12b) = G + E + Σψ2 Q; serviceability, characteristic Eq. (6.14). The factors are the
 *                RECOMMENDED values of EN 1990 Annex A1 (Tables A1.1, A1.2(B)); a country's National Annex changes them,
 *                so they are an editable table (`EN_NA`, `cleanNA`) kept with the project.
 *
 * Case kinds (frame-model.js CASE_KINDS): dead → D / G; live → L / imposed; roof → Lr / roof imposed (category H);
 * snow → S; wind → W; seismic → E. Several cases of one kind: dead and live (ASCE) add up as one action; every wind,
 * snow, roof and seismic case is its own alternative (one combination each). Cases of kind 'other' are not combined
 * (warning code 'other-skipped'). A combination whose leading action has no case is not made.
 *
 * EN: a wind, a snow and a roof case go along at most one of each (two winds never blow at once), and every action beside the leading one is also left
 * out, for where it helps (a live load against uplift). Of two live cases each also goes alone; three or more go all together or not at all.
 * ASCE seismic: with SDS the vertical effect 0.2 SDS D is in, and rho multiplies E, as combos-asce7.js has them; without SDS the warning is 'no-sds'.
 * An earthquake may push either way, so every seismic case enters with + and with −.
 *
 *   CODES, EN_NA, cleanNA(obj) → table with every value a finite number in range
 *   generateCombos(code, cases, { na, eq: '6.10' | '6.10ab', service: true, max, SDS, rho }) → { combos, warnings, table }
 *     table: [{ name, clause, limit, terms: [[kind, f]] }] — the factors as the report prints them
 */
export const CODES = ['asce-aisc', 'en'];

export const EN_NA = Object.freeze({
  gammaG: 1.35,            // γG,sup — permanent, unfavourable (Table A1.2(B))
  gammaGinf: 1.0,          // γG,inf — permanent, favourable
  gammaQ: 1.5,             // γQ — variable
  xi: 0.85,                // ξ of Eq. (6.10b)
  psi0: Object.freeze({ live: 0.7, roof: 0, snow: 0.5, wind: 0.6 }),     // Table A1.1: imposed (category A), category H, snow (CEN, ≤ 1000 m), wind
  psi1: Object.freeze({ live: 0.5, roof: 0, snow: 0.2, wind: 0.2 }),
  psi2: Object.freeze({ live: 0.3, roof: 0, snow: 0, wind: 0 }),
});
const VAR = ['live', 'roof', 'snow', 'wind'], GRAV = ['live', 'roof', 'snow'];

export function cleanNA(x) {
  const n = (v, d, lo = 0, hi = 3) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : d);
  const set = (o, d, hi) => Object.fromEntries(VAR.map((k) => [k, n(o?.[k], d[k], 0, hi)]));
  return {
    gammaG: n(x?.gammaG, EN_NA.gammaG, 0.5, 3), gammaGinf: n(x?.gammaGinf, EN_NA.gammaGinf, 0.5, 3), gammaQ: n(x?.gammaQ, EN_NA.gammaQ, 0.5, 3),
    xi: n(x?.xi, EN_NA.xi, 0.5, 1),
    psi0: set(x?.psi0, EN_NA.psi0, 1), psi1: set(x?.psi1, EN_NA.psi1, 1), psi2: set(x?.psi2, EN_NA.psi2, 1),
  };
}

const num = (f) => String(Math.round(f * 1e4) / 1e4);

/** Cartesian product of the alternatives, `pick` = [slotName → [caseIds]] in order. */
function product(slots) {
  let out = [{}];
  for (const [name, ids] of slots) out = out.flatMap((o) => ids.map((id) => ({ ...o, [name]: id })));
  return out;
}

export function generateCombos(code, cases, { na = null, eq = '6.10', service = true, max = 190, SDS = 0, rho = 1 } = {}) {
  const warnings = [];
  const of = (k) => cases.filter((c) => c.kind === k).map((c) => c.id);
  const byId = new Map(cases.map((c) => [c.id, c]));
  if (cases.some((c) => c.kind === 'other')) warnings.push({ code: 'other-skipped' });
  const rows = [];   // { name, clause, limit, terms: [[caseId, f, kind]] }
  const seen = new Set();
  const add = (clause, limit, terms, rank = 0) => {      // rank: the highest are left out first when there are more than `max`
    const t = terms.map(([c, f]) => [c, Math.round(f * 1e6) / 1e6]).filter(([, f]) => f !== 0);
    if (!t.length) return;
    const key = limit + '|' + t.map(([c, f]) => c + '*' + f).sort().join('+');
    if (seen.has(key)) return;
    seen.add(key);
    rows.push({ clause, limit, terms: t, rank });
  };

  if (code === 'asce-aisc') {
    const D = of('dead'), L = of('live'), Lr = of('roof'), S = of('snow'), W = of('wind'), E = of('seismic');
    const LrS = [...Lr, ...S], ev = 0.2 * SDS;
    if (E.length && !(SDS > 0)) warnings.push({ code: 'no-sds' });
    const all = (ids, f) => ids.map((c) => [c, f]);
    // a table row = ordered [slot, factor]; slots: 'D','L' add up; 'LrS','S','W','E' take one case at a time
    const spec = [
      ['ASCE 7-16 §2.3.1 (1)', null, [['D', 1.4]]],
      ['ASCE 7-16 §2.3.1 (2)', 'L', [['D', 1.2], ['L', 1.6], ['LrS', 0.5]]],
      ['ASCE 7-16 §2.3.1 (3)', 'LrS', [['D', 1.2], ['LrS', 1.6], ['L', 1]]],
      ['ASCE 7-16 §2.3.1 (3)', 'LrS', [['D', 1.2], ['LrS', 1.6], ['W', 0.5]], 'W'],
      ['ASCE 7-16 §2.3.1 (4)', 'W', [['D', 1.2], ['W', 1], ['L', 1], ['LrS', 0.5]]],
      ['ASCE 7-16 §2.3.6 (6)', 'E', [['D', 1.2 + ev], ['E', rho], ['L', 1], ['S', 0.2]]],
      ['ASCE 7-16 §2.3.1 (5)', 'W', [['D', 0.9], ['W', 1]]],
      ['ASCE 7-16 §2.3.6 (7)', 'E', [['D', 0.9 - ev], ['E', rho]]],
    ];
    const pool = { D, L, LrS, S, W, E };
    for (const [clause, lead, terms, need] of spec) {
      if (lead && !pool[lead].length) continue;
      if (need && !pool[need].length) continue;
      const each = terms.filter(([s]) => s === 'LrS' || s === 'S' || s === 'W' || s === 'E').map(([s]) => [s, pool[s].length ? pool[s] : [null]]);
      for (const pick of product(each)) {
        const t = [];
        for (const [s, f] of terms) {
          if (s === 'D' || s === 'L') t.push(...all(pool[s], f));
          else if (pick[s]) t.push([pick[s], f]);
        }
        add(clause, 'strength', t);
        if (pick.E) add(clause, 'strength', t.map(([c, f]) => [c, c === pick.E ? -f : f]));
      }
    }
    /* i18n-ignore-start: clause names of the design codes, the same in every language */
    if (service) {
      add('ASCE 7 App. C: D + L', 'service', [...all(D, 1), ...all(L, 1)]);
      for (const c of LrS) add('ASCE 7 App. C: D + (Lr or S)', 'service', [...all(D, 1), [c, 1]]);
      for (const c of W) add('ASCE 7 App. C: D + 0.6 W', 'service', [...all(D, 1), [c, 0.6]]);
    }
    /* i18n-ignore-end */
  } else if (code === 'en') {
    const T = cleanNA(na);
    const G = of('dead'), Q = VAR.flatMap((k) => of(k).map((id) => ({ id, kind: k }))), E = of('seismic');
    const g = (f) => G.map((c) => [c, f]);
    /**
     * What stands beside the leading action, factors f(kind): the other live cases together or none (when they are two, each alone too), and one or none of
     * the roof, snow and wind cases. `rank`, for when there are too many: 0 everything or nothing beside, 1 all the gravity or only a wind, 2 the rest.
     */
    const beside = (lead, f) => {
      const ids = (k) => (f(k) ? of(k).filter((id) => id !== lead?.id) : []), live = ids('live');
      const one = (k) => [...(lead?.kind !== k ? ids(k).map((id) => [id]) : []), []];
      const slots = { live: live.length ? [live, ...(live.length === 2 ? live.map((id) => [id]) : []), []] : [[]], roof: one('roof'), snow: one('snow'), wind: one('wind') };
      return product(Object.entries(slots)).map((p) => {
        const terms = VAR.flatMap((k) => p[k].map((id) => [id, f(k)])), less = (k) => p[k].length < slots[k][0].length;
        const some = GRAV.some(less), none = GRAV.every((k) => !p[k].length);
        return { terms, rank: !terms.length ? 0 : some && !none ? 2 : some !== less('wind') ? 1 : 0 };
      });
    };
    const variants = eq === '6.10ab'
      ? [['6.10a', 'all0', 1], ['6.10b', 'lead', T.xi]]
      : [['6.10', 'lead', 1]];
    for (const [name, mode, xi] of variants) {
      for (const [gf, gname] of [[T.gammaG * xi, 'sup'], [T.gammaGinf, 'inf']]) {
        if (gname === 'inf' && mode === 'all0') continue;      // (6.10a) is written for the unfavourable permanent actions
        for (const lead of mode === 'lead' ? Q : [null]) for (const b of beside(lead, (k) => T.gammaQ * T.psi0[k])) add('EN 1990 Eq. (' + name + ')', 'strength', [...g(gf), ...(lead ? [[lead.id, T.gammaQ]] : []), ...b.terms], b.rank < 2 ? b.rank : lead?.kind !== 'wind' ? 4 : gname === 'inf' ? 2 : 3);      // of the rest, uplift stays the longest
        if (G.length) add('EN 1990 Eq. (' + name + ')', 'strength', g(gf));      // every variable action helps, or there is none
      }
    }
    for (const e of E) for (const sg of [1, -1]) for (const b of beside(null, (k) => T.psi2[k])) add('EN 1990 Eq. (6.12b)', 'strength', [...g(1), [e, sg], ...b.terms], b.rank);
    if (service) {
      for (const lead of Q) for (const b of beside(lead, (k) => T.psi0[k])) add('EN 1990 Eq. (6.14)', 'service', [...g(1), [lead.id, 1], ...b.terms], b.rank < 2 ? b.rank : 5);
      if (!Q.length) add('EN 1990 Eq. (6.14)', 'service', g(1));
    }
  } else warnings.push({ code: 'bad-code' });

  let rowsOut = rows;
  if (rowsOut.length > max) { warnings.push({ code: 'too-many', n: rowsOut.length, max }); rowsOut = [0, 1, 2, 3, 4, 5].flatMap((n) => rowsOut.filter((r) => r.rank === n)).slice(0, max); }
  // strength first, then service; stable numbering
  rowsOut = [...rowsOut.filter((r) => r.limit === 'strength'), ...rowsOut.filter((r) => r.limit !== 'strength')];
  const combos = rowsOut.map((r, k) => ({
    id: 'k' + (k + 1),
    name: r.terms.map(([c, f], i) => (i ? (f < 0 ? ' − ' : ' + ') : f < 0 ? '−' : '') + num(Math.abs(f)) + ' ' + (byId.get(c)?.name || c)).join(''),
    factors: r.terms.map(([c, f]) => ({ case: c, f })),
    limit: r.limit, clause: r.clause,
  }));
  const table = rowsOut.map((r) => ({ name: r.clause, clause: r.clause, limit: r.limit, terms: r.terms.map(([c, f]) => [byId.get(c)?.kind || '', f]) }));
  return { combos, warnings, table };
}

/** What to say of generated combinations: no SDS, or more of them than are kept. */
export const madeNotes = (gen, t) => gen.warnings.map((w) => (w.code === 'no-sds' ? ' ' + t('frame.ld.c.no-sds') : w.code === 'too-many' ? ' ' + t('frame.des.too-many', { n: w.n, max: w.max }) : '')).join('');
