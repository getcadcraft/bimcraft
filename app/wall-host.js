/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wall-host.js — MW.1653: a wall hosted on another wall. No DOM: tools/bimcraft-test/wall-host-test.mjs runs it in Node.
 *
 * The hosted wall keeps the tie (wall-host-read.js: host, side, gap, how far in from each end of the host, which way it runs).
 * A finish wall of a room (room-finish-walls.js) is a hosted wall; one made before this file has only the host's GlobalId, and
 * the rest is read from where it stands.
 *
 *   hostSnapshot(w) → snap | null      before a change (model-ops.js op)
 *   keepHosted(w, snap, hooks)         after it: each hosted wall is placed again against its host in its final place (in the same
 *                                      undo step), a hosted wall dragged along its host keeps the new ends, one dragged off is
 *                                      refused, a host that was split or joined hands its walls to the piece they lie on, and the
 *                                      host's door, window and wall openings are repeated through the hosted wall
 *   hostWallOn(guid, host, face) · setHostValues(guid, { gap, start, end, face }) · setFree(guids)     ops
 *   hostedOf(walls, guids) → the walls hosted (at any depth) on these, the given ones left out
 *   carryHosts(w, srcWalls, pairs)     copies: the copy of a hosted wall is hosted on the copy of its host, else it is free
 *   followHosts(W, api, mid)           after a delete that is not a building-tool step: ties to walls that are gone are cleared
 *
 * Openings repeated from a host are ordinary wall openings marked CadCraft_HostedOpening { Source: the host opening's GlobalId }.
 */
import { op, settleFor, afterWallMoveFor } from './model-ops.js';
import { readWalls, updateWall, regenWalls } from './model-walls.js';
import { readOpenings } from './model-openings.js';
import { readWallOpenings, putOpening } from './wall-shape.js';
import { ModelWriter } from './model-write.js';
import { HOST_PSET, readHostTie } from './wall-host-read.js';
import { ensureWords } from './wall-host-words.js';
import { t } from './i18n.js';

export { HOST_PSET, readHostTie };
export const MARK_PSET = 'CadCraft_HostedOpening';
const MIN_LEN = 20, MIN_OPEN = 50, TOL = 0.5;
const PARALLEL = Math.sin(0.5 * Math.PI / 180);
const fail = (key, fill) => { ensureWords(); throw Object.assign(new Error(t(key, fill)), { key, fill }); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const len = (a) => Math.hypot(a[0], a[1]);
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };
const mid = (x) => [(x.a[0] + x.b[0]) / 2, (x.a[1] + x.b[1]) / 2];
const near = (p, q, tol = 1e-6) => Math.abs(p[0] - q[0]) <= tol && Math.abs(p[1] - q[1]) <= tol;
const sameGeom = (x, y) => near(x.a, y.a) && near(x.b, y.b) && Math.abs(x.t - y.t) < 1e-6;
const parallel = (x, y) => Math.abs(cross(unit(sub(x.b, x.a)), unit(sub(y.b, y.a)))) <= PARALLEL;

/** Where a wall stands against a host: the tie's numbers, or null when the two do not run the same way. */
export function tieFrom(host, wall) {
  if (host.bulge || wall.bulge || !parallel(host, wall)) return null;
  const u = unit(sub(host.b, host.a)), L = len(sub(host.b, host.a)), off = cross(u, sub(mid(wall), host.a));
  const sa = dot(sub(wall.a, host.a), u), sb = dot(sub(wall.b, host.a), u);
  return { host: host.guid, side: off < 0 ? -1 : 1, gap: Math.abs(off) - (host.t + wall.t) / 2, start: Math.min(sa, sb), end: L - Math.max(sa, sb), dir: sb >= sa ? 1 : -1 };
}
/** The hosted wall's centre line for a tie: { a, b }, or null when the host is too short for it. */
export function placeFrom(host, tie, thickness) {
  const u = unit(sub(host.b, host.a)), L = len(sub(host.b, host.a)), lo = tie.start, hi = L - tie.end;
  if (!(hi - lo >= MIN_LEN)) return null;
  const d = tie.side * ((host.t + thickness) / 2 + tie.gap), n = [-u[1] * d, u[0] * d];
  const at = (s) => [host.a[0] + u[0] * s + n[0], host.a[1] + u[1] * s + n[1]];
  return tie.dir < 0 ? { a: at(hi), b: at(lo) } : { a: at(lo), b: at(hi) };
}
/** The stored tie, completed from the wall's place when the file has only the host (a finish wall made before MW.1653). */
function fullTie(stored, host, wall) {
  if (!stored) return null;
  if (stored.side !== null && stored.gap !== null && stored.start !== null && stored.end !== null) return stored;
  return host ? tieFrom(host, wall) : null;
}
export function writeTie(w, wallId, tie) {
  const L = (v) => Math.round(w.u(v) * 1e6) / 1e6;
  w.upsertPset(wallId, HOST_PSET, [['Host', 'IFCIDENTIFIER', tie.host], ['HostSide', 'IFCINTEGER', tie.side], ['HostGap', 'IFCLENGTHMEASURE', L(tie.gap)],
    ['HostStart', 'IFCLENGTHMEASURE', L(tie.start)], ['HostEnd', 'IFCLENGTHMEASURE', L(tie.end)], ['HostDir', 'IFCINTEGER', tie.dir]]);
}
const clearTie = (w, wallId) => w.upsertPset(wallId, HOST_PSET, [['Host', 'IFCIDENTIFIER', '']]);
const readMark = (w, openingId) => String(w.readPset(openingId, MARK_PSET)?.Source || '');
const writeMarkOn = (w, openingId, source) => w.upsertPset(openingId, MARK_PSET, [['Source', 'IFCIDENTIFIER', source]]);

/** The host's openings as they would go through the hosted wall: [{ of, offset, width, sill, height, head? }]. */
export function projectOpenings(host, wall, sources) {
  const u = unit(sub(wall.b, wall.a)), L = len(sub(wall.b, wall.a)), e = unit(sub(host.b, host.a)), out = [];
  const bottom = wall.baseOffset, roof = wall.shape ? Infinity : wall.baseOffset + wall.height;
  for (const o of sources) {
    if (o.wallGuid !== host.guid) continue;
    const at = (s) => dot(sub([host.a[0] + e[0] * s, host.a[1] + e[1] * s], wall.a), u);
    const s = [at(o.offset), at(o.offset + o.width)].sort((x, y) => x - y), lo = Math.max(0, s[0]), hi = Math.min(L, s[1]);
    const sill = Math.max(bottom, o.sill), top = Math.min(roof, o.sill + o.height);
    if (!(hi - lo >= MIN_OPEN && top - sill >= MIN_OPEN)) continue;
    const whole = Math.abs(hi - lo - o.width) < 1 && Math.abs(top - sill - o.height) < 1;
    out.push({ of: o.guid, offset: lo, width: hi - lo, sill, height: top - sill, ...(o.head && whole ? { head: o.head } : {}) });
  }
  return out;
}
const headKey = (h) => (h ? JSON.stringify(h) : '');
const sameHole = (a, b) => Math.abs(a.offset - b.offset) < TOL && Math.abs(a.width - b.width) < TOL && Math.abs(a.sill - b.sill) < TOL && Math.abs(a.height - b.height) < TOL;
const openingsOf = (w, walls) => [...readOpenings(w, null, walls), ...readWallOpenings(w, walls)];
const marked = (w, walls, wallGuid) => readWallOpenings(w, walls.filter((x) => x.guid === wallGuid)).map((o) => ({ ...o, from: o.from || readMark(w, o.id) }));

/** Before a change: the walls as they stand and the ties. null when nothing is hosted (a new tie is then seen as new). */
export function hostSnapshot(w) {
  const walls = readWalls(w);
  if (!walls.some((x) => x.hostTie)) return { walls: new Map(walls.map((x) => [x.guid, x])), ties: new Map(), list: walls };
  const byGuid = new Map(walls.map((x) => [x.guid, x])), ties = new Map(), sources = openingsOf(w, walls);
  for (const x of walls) {
    if (!x.hostTie) continue;
    const host = byGuid.get(x.hostTie.host);
    ties.set(x.guid, { stored: x.hostTie, tie: fullTie(x.hostTie, host, x) });
    // openings a finish wall took before MW.1653 carry no mark: the ones that stand where the host's stand are marked now
    if (!host) continue;
    const mine = marked(w, walls, x.guid), want = projectOpenings(host, x, sources);
    for (const o of want) {
      if (mine.some((m) => m.from === o.of)) continue;
      const hit = mine.find((m) => !m.from && sameHole(m, o));
      if (hit) { writeMarkOn(w, hit.id, o.of); hit.from = o.of; }
    }
  }
  return { walls: byGuid, ties, list: walls };
}

/** A wall on the same level, running the same way at the same distance, that covers the hosted wall's middle. */
function coveringWall(walls, hosted, tie, oldHost) {
  let best = null;
  for (const c of walls) {
    if (c.guid === hosted.guid || c.storey !== hosted.storey || c.bulge || c.ts || c.stack) continue;
    if (oldHost && !collinear(oldHost, c)) continue;
    const now = tieFrom(c, hosted);
    if (!now || now.side * (dot(sub(c.b, c.a), sub((oldHost || c).b, (oldHost || c).a)) < 0 ? -1 : 1) !== tie.side || Math.abs(now.gap - tie.gap) > 1) continue;
    const L = len(sub(c.b, c.a)), s = dot(sub(mid(hosted), c.a), unit(sub(c.b, c.a)));
    if (s < -1 || s > L + 1) continue;
    const over = Math.min(L - now.end, L) - Math.max(now.start, 0);
    if (!best || over > best.over) best = { over, host: c, tie: now };
  }
  return best;
}
const collinear = (h, c) => parallel(h, c) && Math.abs(cross(unit(sub(h.b, h.a)), sub(c.a, h.a))) < 1 && Math.abs(cross(unit(sub(h.b, h.a)), sub(c.b, h.a))) < 1;
/** Was the old host split, or joined with a neighbour, by this change? */
function recut(oldHost, host, snap, byGuid) {
  if (!collinear(oldHost, host)) return false;
  const u = unit(sub(oldHost.b, oldHost.a)), L = len(sub(oldHost.b, oldHost.a));
  const overlaps = (c) => { const s = [dot(sub(c.a, oldHost.a), u), dot(sub(c.b, oldHost.a), u)].sort((p, q) => p - q); return c.storey === oldHost.storey && collinear(oldHost, c) && Math.min(L, s[1]) - Math.max(0, s[0]) > 10; };
  for (const c of byGuid.values()) if (!snap.walls.has(c.guid) && overlaps(c)) return true;
  for (const c of snap.walls.values()) {
    if (c.guid === oldHost.guid || byGuid.has(c.guid) || c.storey !== oldHost.storey || !collinear(oldHost, c)) continue;
    return true;
  }
  return false;
}
/** Hosts before the walls hosted on them. */
function hostFirst(walls) {
  const byGuid = new Map(walls.map((x) => [x.guid, x])), out = [], seen = new Set();
  const add = (x) => { if (seen.has(x.guid)) return; seen.add(x.guid); const h = x.hostTie && byGuid.get(x.hostTie.host); if (h) add(h); out.push(x); };
  walls.forEach(add);
  return out;
}

/** Take the repeated openings off a wall; → Map source GlobalId → the opening's GlobalId, so it can be made again as the same one. */
function dropRepeats(w, walls, wallGuid) {
  const kept = new Map();
  for (const o of marked(w, walls, wallGuid)) if (o.from) { kept.set(o.from, o.guid); w.dropProduct(o.id); }
  return kept;
}
/** A change of a tied wall the walls' own function refuses because it is pinned: it stays, tie and all. */
const isPinRefusal = (e) => /pin/i.test(String(e?.key || ''));

export function keepHosted(w, snap, hooks) {
  let walls = readWalls(w);
  if (!walls.some((x) => x.hostTie) && !snap?.ties.size) return;
  const touched = new Set(), storeys = new Set(), kept = new Map();
  // set free by a command: the repeated openings stay, as ordinary ones
  for (const x of walls) if (!x.hostTie && snap?.ties.has(x.guid)) for (const o of marked(w, walls, x.guid)) if (o.from) writeMarkOn(w, o.id, '');

  for (const g of hostFirst(walls).map((x) => x.guid)) {
    walls = readWalls(w);
    const byGuid = new Map(walls.map((x) => [x.guid, x])), x = byGuid.get(g);
    if (!x?.hostTie) continue;
    const before = snap?.ties.get(g) || null, was = snap?.walls.get(g) || null, stored = x.hostTie;
    let host = byGuid.get(stored.host) || null, tie = null, write = false;
    const rewritten = !before || JSON.stringify(before.stored) !== JSON.stringify(stored);
    const oldHost = snap?.walls.get(stored.host) || null;
    if (!host) {
      const t0 = before?.tie || null, c = t0 && oldHost ? coveringWall(walls, x, t0, oldHost) : null;
      if (c) { host = c.host; tie = c.tie; write = true; } else {
        clearTie(w, x.id);
        for (const o of marked(w, walls, g)) if (o.from) writeMarkOn(w, o.id, '');
        continue;
      }
    } else if (rewritten) {
      tie = fullTie(stored, host, x); write = !!tie;
    } else {
      const t0 = before.tie;
      if (!t0 || !was || !oldHost) continue;   // a tie that did not fit its host before the change is left as it is
      const hostChanged = !sameGeom(oldHost, host), selfChanged = !sameGeom(was, x);
      tie = t0;
      if (hostChanged) {
        const c = recut(oldHost, host, snap, byGuid) ? coveringWall(walls, x, t0, oldHost) : null;
        if (c) { host = c.host; tie = c.tie; write = true; } else if (!selfChanged && near(host.a, oldHost.b, 1) && near(host.b, oldHost.a, 1)) {
          tie = { ...t0, side: -t0.side, start: t0.end, end: t0.start, dir: -t0.dir }; write = true;   // the host now runs the other way
        } else if (selfChanged) {
          const now = tieFrom(host, x);   // mirrored together: it is now on the host's other side
          if (now && now.side !== t0.side && Math.abs(now.gap - t0.gap) < 1) { tie = now; write = true; }
        }
      } else if (selfChanged) {
        const now = tieFrom(host, x);
        if (Math.abs(was.t - x.t) > 1e-6) {
          if (now) { tie = { ...t0, start: now.start, end: now.end, dir: now.dir }; write = true; }
        } else if (now && now.side === t0.side && Math.abs(now.gap - t0.gap) < 1) { tie = { ...now, gap: t0.gap }; write = true; }
        else fail('hostwall.err.off');
      }
    }
    if (!tie) continue;
    const to = placeFrom(host, tie, x.t);
    if (!to) continue;   // the host got too short: the wall stays, the tie too
    if (!near(to.a, x.a, 1e-3) || !near(to.b, x.b, 1e-3)) {
      const old = walls, ops0 = readOpenings(w, null, old);
      for (const [k, v] of dropRepeats(w, old, g)) kept.set(g + ' ' + k, v);
      try { updateWall(w, g, { a: to.a, b: to.b }, { carryJoined: false }); hooks.afterWallMove(w, old, ops0, [g], false); touched.add(g); storeys.add(x.storey); }
      catch (e) { if (!isPinRefusal(e)) throw e; }
    }
    if (write) writeTie(w, x.id, tie);
  }
  if (touched.size) hooks.settle(w, storeys, [...touched]);
  syncRepeats(w, kept);
}

/** The repeated openings as the hosts' openings now are. `kept`: GlobalIds to give openings that were taken off to be made again. */
function syncRepeats(w, kept) {
  const cut = new Map();   // storey → walls to make again
  for (const g of hostFirst(readWalls(w)).map((x) => x.guid)) {
    const walls = readWalls(w), x = walls.find((y) => y.guid === g);
    const host = x?.hostTie && walls.find((y) => y.guid === x.hostTie.host);
    if (!host) continue;
    const mine = marked(w, walls, g), want = projectOpenings(host, x, openingsOf(w, walls)), used = new Set();
    let changed = false;
    for (const o of want) {
      let have = mine.find((m) => m.from === o.of && !used.has(m.id));
      if (!have) { have = mine.find((m) => !m.from && !used.has(m.id) && sameHole(m, o)); if (have) { writeMarkOn(w, have.id, o.of); have.from = o.of; } }
      if (have && sameHole(have, o) && headKey(have.head) === headKey(o.head)) { used.add(have.id); continue; }
      const guid = have?.guid || kept.get(g + ' ' + o.of);
      if (have) { used.add(have.id); w.dropProduct(have.id); }
      try {
        const id = putOpening(w, x, o, w.gid(guid));
        writeMarkOn(w, id, o.of); changed = true;
      } catch (e) { if (!e.key) throw e; }
    }
    for (const m of mine) if (m.from && !used.has(m.id)) { w.dropProduct(m.id); changed = true; }
    if (changed || [...kept.keys()].some((k) => k.startsWith(g + ' '))) { if (!cut.has(x.storey)) cut.set(x.storey, []); cut.get(x.storey).push(g); }
  }
  for (const [st, list] of cut) regenWalls(w, st, list);
}

// ------------------------------------------------------------------------------------------------------------ the commands
/** Refuse a pair that cannot be tied. */
export function checkHost(walls, wall, host) {
  if (wall.guid === host.guid) fail('hostwall.err.same');
  for (const x of [wall, host]) {
    if (x.bulge) fail('hostwall.err.curved');
    if (x.ts) fail('hostwall.err.taper');
    if (x.shape?.slant) fail('hostwall.err.slant');
    if (x.stack || x.stackMark) fail('hostwall.err.stack');
  }
  if (wall.storey !== host.storey) fail('hostwall.err.level');
  const seen = new Set();
  for (let h = host; h?.hostTie && !seen.has(h.guid); ) { seen.add(h.guid); if (h.hostTie.host === wall.guid) fail('hostwall.err.cycle'); h = walls.find((y) => y.guid === h.hostTie.host); }
}
/** Which face of `host` a point is on: 'left' | 'right', seen from the host's start to its end. */
export const faceAt = (host, p) => (cross(unit(sub(host.b, host.a)), sub(p, host.a)) < 0 ? 'right' : 'left');

/** Host a wall: it is laid against the host's face ('left' | 'right'), covering the stretch of the host it stood beside. */
export function hostWallOn(guid, hostGuid, face = 'left') {
  return op((w) => {
    const walls = readWalls(w), x = walls.find((y) => y.guid === guid), host = walls.find((y) => y.guid === hostGuid);
    if (!x || !host) fail('model.err.nowall');
    checkHost(walls, x, host);
    const u = unit(sub(host.b, host.a)), L = len(sub(host.b, host.a));
    const sa = dot(sub(x.a, host.a), u), sb = dot(sub(x.b, host.a), u);
    let lo = Math.max(0, Math.min(sa, sb)), hi = Math.min(L, Math.max(sa, sb));
    if (hi - lo < MIN_OPEN) {   // it stood across the host or past its end: it keeps its length, inside the host
      const n = Math.min(L, x.len), c = Math.max(n / 2, Math.min(L - n / 2, (sa + sb) / 2));
      lo = c - n / 2; hi = c + n / 2;
    }
    const tie = { host: hostGuid, side: face === 'right' ? -1 : 1, gap: 0, start: lo, end: L - hi, dir: sb >= sa ? 1 : -1 };
    const to = placeFrom(host, tie, x.t);
    if (!to) fail('hostwall.err.short');
    // moved here (not by keepHosted), so that a pinned wall is refused in its own words and the walls joined to it stay
    const ops0 = readOpenings(w, null, walls);
    dropRepeats(w, walls, guid);   // hosted elsewhere before: that host's openings go first
    updateWall(w, guid, { a: to.a, b: to.b }, { carryJoined: false });
    afterWallMoveFor(w, walls, ops0, [guid]);
    writeTie(w, x.id, tie);
    settleFor(w, [x.storey], [guid]);
    return { id: w.byGuid(guid), ids: [w.byGuid(guid)] };
  });
}
/** The typed values of a hosted wall: gap, start and end (mm), face. */
export function setHostValues(guid, changes) {
  return op((w) => {
    const walls = readWalls(w), x = walls.find((y) => y.guid === guid), host = x?.hostTie && walls.find((y) => y.guid === x.hostTie.host);
    if (!host) fail('model.err.nowall');
    const tie = { ...fullTie(x.hostTie, host, x) };
    for (const k of ['gap', 'start', 'end']) if (changes[k] !== undefined) { if (!Number.isFinite(changes[k])) fail('hostwall.err.value'); tie[k] = changes[k]; }
    if (changes.face) tie.side = changes.face === 'right' ? -1 : 1;
    if (!placeFrom(host, tie, x.t)) fail('hostwall.err.short');
    writeTie(w, x.id, tie);
    return { id: w.byGuid(guid), ids: [w.byGuid(guid)] };
  });
}
export function setFree(guids) {
  return op((w) => {
    const list = readWalls(w).filter((x) => guids.includes(x.guid) && x.hostTie);
    for (const x of list) clearTie(w, x.id);
    const out = list.map((x) => x.id);
    return { id: out[0] ?? null, ids: out };
  });
}
export function hostedOf(walls, guids) {
  const all = new Set(guids);
  for (let grew = true; grew;) { grew = false; for (const x of walls) if (x.hostTie && all.has(x.hostTie.host) && !all.has(x.guid)) { all.add(x.guid); grew = true; } }
  return [...all].filter((g) => !guids.includes(g));
}
export function carryHosts(w, srcWalls, pairs) {
  const list = srcWalls.filter((x) => x.hostTie && pairs.has(x.guid) && pairs.has(x.hostTie.host));
  if (!list.length) return;
  const walls = readWalls(w);
  for (const src of list) {
    const x = walls.find((y) => y.guid === pairs.get(src.guid)), host = walls.find((y) => y.guid === pairs.get(src.hostTie.host));
    const tie = x && host && tieFrom(host, x);
    if (tie) writeTie(w, x.id, { ...tie, gap: src.hostTie.gap ?? tie.gap });
  }
}
/** ifc-edit.js removeElements (not a building-tool step): → a journal to join to the delete's, or null. */
export function followHosts(W, api, mid) {
  try {
    const w = new ModelWriter(W, api, mid);
    const walls = readWalls(w), here = new Set(walls.map((x) => x.guid));
    const lost = walls.filter((x) => x.hostTie && !here.has(x.hostTie.host));
    if (!lost.length) return null;
    return w.run((writer) => {
      for (const x of lost) { clearTie(writer, x.id); for (const o of marked(writer, walls, x.guid)) if (o.from) writeMarkOn(writer, o.id, ''); }
      return {};
    }).journal;
  } catch (e) { console.error(e); return null; }
}
