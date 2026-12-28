/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ventilation-need.js : the fresh air each room needs against what its air terminals supply, and the air speed in every duct (MW.574).
 * No DOM, no imports: tools/bimcraft-test/ventilation-need-test.mjs runs it in Node. Everything is SI inside (L/s, m/s, m, m², m³);
 * mep-calc-units.js turns it into cfm and ft/min for an inch project. No rate is built in: the rates are the ones the person types
 * and keeps in the model (a table per room use); a row says "Meets" or "Short by N" against THAT need, never that anything complies.
 *
 *   rule  = { mode: 'people' | 'ach', perPersonLps, perM2Lps, areaPerPersonM2, ach }
 *   room  = { id, name, level, use, areaM2, volumeM3, people?, poly: [[x,y]…] (model units, mm) }
 *   need(room, rule) → { lps, people, notes: [key…] }
 *   terminalsIn(rooms, terminals) → { by: Map room id → { supply, exhaust, ret, ids, air: [{ id, name, lps, kind }] }, outside: ids of terminals outside every room }
 *   balance(supply, return, exhaust, pct) → { lps, tolLps, state: 'in' | 'even' | 'out' }   (MW.1547)
 *   rows(rooms, rules, terminals, { balancePct }) → one row per room, + totals. room.wet = the room's use is one with exhaust (ventilation-model.js says)
 *   ductRows(segs, limits) → one row per duct run with its air speed against the limit of its system kind
 */
export const DEFAULT_TABLE_KEY = 'all';
/** A new model has ONE row: all rooms, by the air changes the heating load uses. Nothing else is filled in. */
export const defaultRules = (ach = 0.5) => ({ all: { mode: 'ach', ach, perPersonLps: 0, perM2Lps: 0, areaPerPersonM2: 0 } });
const num = (x) => (Number.isFinite(Number(x)) && Number(x) > 0 ? Number(x) : 0);

/** The need of one room in L/s. people = its own count, else area / area per person, else 0 with a note. */
export function need(room, rule) {
  const notes = [], area = num(room.areaM2), vol = num(room.volumeM3);
  let people = 0, lps = 0;
  if (!rule) return { lps: 0, people: 0, notes: ['vent.norule'] };
  if (rule.mode === 'ach') {
    lps = num(rule.ach) * vol * 1000 / 3600;
    if (!(vol > 0)) notes.push('vent.novolume');
  } else {
    if (num(room.people) > 0) people = num(room.people);
    else if (num(rule.areaPerPersonM2) > 0 && area > 0) people = area / num(rule.areaPerPersonM2);
    else notes.push('vent.nopeople');
    lps = people * num(rule.perPersonLps) + area * num(rule.perM2Lps);
  }
  return { lps, people, notes };
}

/** MW.1418: does a rates row say any need at all? 'missing' = no row; 'zero' = every rate its rule works with is 0 or empty; else null. */
export function ruleGap(rule) {
  if (!rule) return 'missing';
  return (rule.mode === 'ach' ? num(rule.ach) : num(rule.perPersonLps) + num(rule.perM2Lps)) > 0 ? null : 'zero';
}

/** Even-odd test. A point on the outline counts as inside (so a terminal on a wall belongs to a room). */
export function inside(p, poly) {
  const n = poly?.length || 0;
  if (n < 3) return false;
  let c = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const a = poly[i], b = poly[j], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
    const t = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
    if (Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy)) < 1e-6) return true;
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}

const kindOf = (system) => (system === 'exhaust' || system === 'return' ? 'exhaust' : 'supply');   // supply and outside-air bring air in; exhaust takes it out
/**
 * terminal = { id, p: [x,y], level, lps, system, neck?: [x,y] }. By the terminal's point inside the room outline on its level; on a boundary
 * (inside two rooms) the room its neck points into if the neck is known, else the first room (a case the test names as untested).
 * Return systems are not counted as exhaust: only 'exhaust'. A return grille takes room air back to the handler and brings none in,
 * so it is kept apart (`ret`, MW.1547) and never added to supply or exhaust; one outside every room is not listed.
 */
export function terminalsIn(rooms, terminals) {
  const by = new Map(rooms.map((r) => [r.id, { supply: 0, exhaust: 0, ret: 0, ids: [], air: [] }])), outside = [];
  for (const t of terminals || []) {
    const sys = String(t.system || 'supply');
    const hits = rooms.filter((r) => (r.level == null || t.level == null || r.level === t.level) && inside(t.p, r.poly));
    let room = hits[0];
    if (hits.length > 1 && t.neck) room = hits.find((r) => inside(t.neck, r.poly) && !inside(t.p, r.poly)) || hits.find((r) => inside(t.neck, r.poly)) || room;
    if (!room) { if (sys !== 'return') outside.push(t.id); continue; }
    const o = by.get(room.id), kind = sys === 'return' ? 'return' : kindOf(sys);
    if (num(t.lps) > 0) o.air.push({ id: t.id, name: t.name || '', lps: num(t.lps), kind });
    if (kind === 'return') { o.ret += num(t.lps); continue; }
    o[kind] += num(t.lps);
    o.ids.push(t.id);
  }
  return { by, outside };
}
/** supplied(room, terminals) → { supply, exhaust } for one room (the others in `rooms` decide a boundary terminal). */
export function supplied(room, terminals, rooms = [room]) { const r = terminalsIn(rooms, terminals).by.get(room.id); return { supply: r.supply, exhaust: r.exhaust }; }

/** MW.1547: a room's balance is called even within this many L/s, or within the tolerance (%) of its largest figure, whichever is larger. */
export const EVEN_LPS = 5;
export const DEFAULT_BALANCE_PCT = 5;
/** supply - return - exhaust. 'in' = it draws that much transfer air from its neighbors; 'out' = it pushes that much out to them. */
export function balance(supply, ret, exhaust, pct = DEFAULT_BALANCE_PCT) {
  const lps = supply - ret - exhaust, tolLps = Math.max(EVEN_LPS, (num(pct) / 100) * Math.max(supply, ret, exhaust));
  return { lps, tolLps, state: Math.abs(lps) <= tolLps + 1e-9 ? 'even' : lps < 0 ? 'in' : 'out' };
}

const R = (x, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
export function rows(rooms, rules, terminals, { balancePct = DEFAULT_BALANCE_PCT } = {}) {
  const T = terminalsIn(rooms, terminals), out = [];
  for (const room of rooms) {
    const rule = rules?.[room.use] || rules?.[DEFAULT_TABLE_KEY] || null, n = need(room, rule), s = T.by.get(room.id);
    // MW.1418: a use with no row still takes All rooms for the number, but says so; a row with nothing typed says that
    if (room.noRow) n.notes.push('vent.norow'); else if (ruleGap(rule) === 'zero') n.notes.push('vent.norate');
    const gap = n.lps - s.supply, short = gap > 1e-9 && R(gap, 2) > 0;   // Short by the whole need when no terminal (supply 0)
    const vol = num(room.volumeM3);
    // MW.1547: a room with exhaust has an exhaust terminal with airflow, or a use that calls for one; only such a room can have the two findings
    const bal = balance(s.supply, s.ret, s.exhaust, balancePct), exhaustRoom = s.exhaust > 0 || !!room.wet;
    if (room.wet && !(s.exhaust > 0)) n.notes.push('vent.noexhaust');
    const findings = exhaustRoom ? [...(s.ret > 0 ? ['return'] : []), ...(bal.state === 'out' ? ['surplus'] : [])] : [];
    out.push({
      id: room.id, name: room.name, level: room.level, use: room.use || DEFAULT_TABLE_KEY, saidUse: room.saidUse || '', areaM2: num(room.areaM2), volumeM3: vol, people: n.people,
      needLps: n.lps, supplyLps: s.supply, exhaustLps: s.exhaust, achReached: vol > 0 ? (s.supply * 3.6) / vol : null,
      meets: !short, shortLps: short ? gap : 0, notes: n.notes, terminals: s.ids,
      returnLps: s.ret, balanceLps: bal.lps, balance: bal.state, exhaustRoom, findings, air: s.air,
    });
  }
  const sum = (f, a = out) => a.reduce((t, r) => t + f(r), 0), levels = {};
  for (const r of out) { const l = (levels[r.level ?? ''] ||= { need: 0, supply: 0, exhaust: 0, ret: 0, balance: 0 }); l.need += r.needLps; l.supply += r.supplyLps; l.exhaust += r.exhaustLps; l.ret += r.returnLps; l.balance += r.balanceLps; }
  return { rows: out, outsideTerminals: T.outside, totals: { need: sum((r) => r.needLps), supply: sum((r) => r.supplyLps), exhaust: sum((r) => r.exhaustLps), ret: sum((r) => r.returnLps), balance: sum((r) => r.balanceLps), short: out.filter((r) => !r.meets).length, levels } };
}

/**
 * Duct rows from what mep-calc.js calcDucts already computed (res.segs: { run, flow (m³/s), V (m/s), size }): the speed is NOT worked out a second way.
 * A run is shown at its largest speed. limits = { supply: m/s, return: …, exhaust: …, outside: … } typed by the person and kept in the model; no limit typed → 'none'.
 */
export function ductRows(segs, limits, system = 'supply') {
  const byRun = new Map();
  for (const s of segs || []) {
    const cur = byRun.get(s.run);
    if (!cur || (s.V || 0) > cur.V) byRun.set(s.run, { run: s.run, size: s.size, flowLps: (s.flow || 0) * 1000, V: s.V || 0 });
  }
  const limit = num(limits?.[system]);
  return [...byRun.values()].map((r) => ({ ...r, system, limit: limit || null, status: !limit ? 'none' : r.V > limit + 1e-9 ? 'over' : 'under' }));
}
