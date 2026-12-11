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
 *   terminalsIn(rooms, terminals) → Map room id → { supply: lps, outside: lps, exhaust: lps }; outside = terminals outside every room
 *   rows(rooms, rules, terminals) → one row per room, + totals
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
 * Return systems are not counted as exhaust: only 'exhaust'. A return grille takes room air back to the handler and brings none in.
 */
export function terminalsIn(rooms, terminals) {
  const by = new Map(rooms.map((r) => [r.id, { supply: 0, exhaust: 0, ids: [] }])), outside = [];
  for (const t of terminals || []) {
    const sys = String(t.system || 'supply');
    if (sys === 'return') continue;
    const hits = rooms.filter((r) => (r.level == null || t.level == null || r.level === t.level) && inside(t.p, r.poly));
    let room = hits[0];
    if (hits.length > 1 && t.neck) room = hits.find((r) => inside(t.neck, r.poly) && !inside(t.p, r.poly)) || hits.find((r) => inside(t.neck, r.poly)) || room;
    if (!room) { outside.push(t.id); continue; }
    const o = by.get(room.id);
    o[kindOf(sys)] += num(t.lps);
    o.ids.push(t.id);
  }
  return { by, outside };
}
/** supplied(room, terminals) → { supply, exhaust } for one room (the others in `rooms` decide a boundary terminal). */
export function supplied(room, terminals, rooms = [room]) { const r = terminalsIn(rooms, terminals).by.get(room.id); return { supply: r.supply, exhaust: r.exhaust }; }

const R = (x, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
export function rows(rooms, rules, terminals) {
  const T = terminalsIn(rooms, terminals), out = [];
  for (const room of rooms) {
    const rule = rules?.[room.use] || rules?.[DEFAULT_TABLE_KEY] || null, n = need(room, rule), s = T.by.get(room.id);
    const gap = n.lps - s.supply, short = gap > 1e-9 && R(gap, 2) > 0;   // Short by the whole need when no terminal (supply 0)
    const vol = num(room.volumeM3);
    out.push({
      id: room.id, name: room.name, level: room.level, use: room.use || DEFAULT_TABLE_KEY, areaM2: num(room.areaM2), volumeM3: vol, people: n.people,
      needLps: n.lps, supplyLps: s.supply, exhaustLps: s.exhaust, achReached: vol > 0 ? (s.supply * 3.6) / vol : null,
      meets: !short, shortLps: short ? gap : 0, notes: n.notes, terminals: s.ids,
    });
  }
  const sum = (f, a = out) => a.reduce((t, r) => t + f(r), 0), levels = {};
  for (const r of out) { const l = (levels[r.level ?? ''] ||= { need: 0, supply: 0, exhaust: 0 }); l.need += r.needLps; l.supply += r.supplyLps; l.exhaust += r.exhaustLps; }
  return { rows: out, outsideTerminals: T.outside, totals: { need: sum((r) => r.needLps), supply: sum((r) => r.supplyLps), exhaust: sum((r) => r.exhaustLps), short: out.filter((r) => !r.meets).length, levels } };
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
