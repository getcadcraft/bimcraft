/* SPDX-License-Identifier: Apache-2.0 */
/**
 * walk-npc.js (MW.1684): computer-run characters for Walk games. DOM-free and clockless: the game time is passed in, so Node tests step
 * it. Plan millimeters, one level. Ways go through doors and round furniture (walk-route.js).
 *
 *   makeWorld({ rooms: [{ id, name, poly, holes?, obstacles? }], doors: [{ id, x, y, w, rooms: [a, b|null] }] }) → world
 *        world.roomAt([x, y]) → id | null · world.freePoint(room?, rnd) → [x, y] | null · world.way(a, b) → { ok, path, length }
 *   makeChar({ id, name, color, height, speed, at, behavior, settings }) → char
 *   stepChar(char, now, dt, world, { walkers: [{ id, at }], people: [[x, y]…], rnd })
 *   pointAlong(path, distance) → { at, heading [dx, dy], rest: [points still ahead] }
 */
import { routeThrough } from './walk-route.js';
import { pointInPoly } from './furnish.js';

export const BEHAVIORS = ['stand', 'wander', 'round', 'goto', 'chase', 'flee'];
export const WIDTH = 450;          // how wide a character is for finding its way
export const REPLAN = 0.5;         // s: a way is worked out at most this often for one character
export const MOVED = 1000;         // mm: the target has to move this far before the way is worked out again
export const PEOPLE_STOP = 550;    // mm: a character stops before another person this close ahead

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const inRoom = (r, p) => pointInPoly(r.poly, p) && !(r.holes || []).some((h) => pointInPoly(h, p));
function edgeDist(poly, p) {
  let m = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
    m = Math.min(m, Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t));
  }
  return m;
}

export function makeWorld({ rooms = [], doors = [] } = {}) {
  const roomAt = (p) => rooms.find((r) => inRoom(r, p))?.id ?? null;
  // a point in a doorway belongs to no room: the nearest room's
  const roomNear = (p) => roomAt(p) ?? rooms.slice().sort((a, b) => edgeDist(a.poly, p) - edgeDist(b.poly, p))[0]?.id ?? null;
  const clearOf = (r, p, m) => inRoom(r, p) && edgeDist(r.poly, p) >= m && !(r.holes || []).some((h) => edgeDist(h, p) < m) &&
    !(r.obstacles || []).some((o) => pointInPoly(o, p) || edgeDist(o, p) < m);
  function freePoint(room = null, rnd = Math.random) {
    const list = room === null ? rooms : rooms.filter((r) => r.id === room);
    if (!list.length) return null;
    for (let i = 0; i < 200; i++) {
      const r = list[Math.floor(rnd() * list.length) % list.length];
      const xs = r.poly.map((p) => p[0]), ys = r.poly.map((p) => p[1]);
      const x0 = Math.min(...xs), y0 = Math.min(...ys);
      const p = [Math.round(x0 + rnd() * (Math.max(...xs) - x0)), Math.round(y0 + rnd() * (Math.max(...ys) - y0))];
      if (clearOf(r, p, i < 150 ? 400 : 230)) return p;
    }
    return null;
  }
  function way(a, b, width = WIDTH) {
    const from = roomNear(a), to = roomNear(b);
    if (from === null || to === null) return { ok: false, path: [], length: 0, why: 'no-room' };
    return routeThrough(rooms, doors, { room: from, at: a }, { room: to, at: b }, { width });
  }
  return { rooms, doors, roomAt, roomNear, freePoint, way };
}

export function makeChar({ id, name = '', color = '#3b82f6', height = 1700, speed = 1100, at = [0, 0], behavior = 'stand', settings = {} } = {}) {
  return { id, name: String(name).slice(0, 24), color, height: Math.max(800, Math.min(2500, height)), speed: Math.max(0, Math.min(4000, speed)),
    at: [at[0], at[1]], heading: [0, 1], behavior: BEHAVIORS.includes(behavior) ? behavior : 'stand', settings: { ...settings }, path: [], goal: null, planned: -1e9,
    moving: false, arrived: false, frozen: 0, leg: 0 };
}
export function behave(c, behavior, settings = {}) {
  if (!BEHAVIORS.includes(behavior)) throw new Error('walk: no behavior "' + behavior + '" (' + BEHAVIORS.join(', ') + ')');
  c.behavior = behavior; c.settings = { ...settings }; c.path = []; c.goal = null; c.arrived = false; c.leg = 0; c.planned = -1e9;
}

export function pointAlong(path, d) {
  let heading = null;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], l = dist(a, b);
    if (l < 1e-9) continue;
    heading = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    if (d < l) return { at: [a[0] + heading[0] * d, a[1] + heading[1] * d], heading, rest: path.slice(i) };
    d -= l;
  }
  const last = path[path.length - 1];
  return { at: [last[0], last[1]], heading, rest: [] };
}

function plan(c, goal, now, world) {
  c.planned = now; c.goal = [goal[0], goal[1]];
  const w = world.way(c.at, goal);
  c.path = w.ok ? [c.at.slice(), ...w.path.slice(1)] : [];
  return w.ok;
}
const nearestOf = (c, list) => list.reduce((best, w) => (!best || dist(c.at, w.at) < dist(c.at, best.at) ? w : best), null);

/** Where the behavior wants to be, or null to stand. */
function goalOf(c, now, world, ctx) {
  const rnd = ctx.rnd || Math.random;
  switch (c.behavior) {
    case 'wander': return !c.goal || c.arrived || !c.path.length ? (now - c.planned >= REPLAN ? world.freePoint(null, rnd) : c.goal) : c.goal;
    case 'round': {
      const pts = c.settings.points || [];
      if (!pts.length) return null;
      if (c.arrived) { c.leg++; c.arrived = false; }
      return pts[c.leg % pts.length];
    }
    case 'goto': return c.settings.point || null;
    case 'chase': {
      const list = ctx.walkers || [];
      const t = c.settings.target !== undefined ? list.find((w) => w.id === c.settings.target) : nearestOf(c, list);
      return t ? t.at : null;
    }
    case 'flee': {
      const t = nearestOf(c, ctx.walkers || []);
      if (!t || dist(c.at, t.at) > (c.settings.from || 3500)) return c.goal && !c.arrived ? c.goal : null;
      if (c.goal && !c.arrived && c.path.length && now - c.planned < 1.5) return c.goal;
      let best = null, bd = -Infinity;
      for (let i = 0; i < 12; i++) {
        const p = world.freePoint(null, rnd);
        if (!p) continue;
        const d = dist(p, t.at) - dist(p, c.at) * 0.3;
        if (d > bd) { bd = d; best = p; }
      }
      return best;
    }
    default: return null;
  }
}

export function stepChar(c, now, dt, world, ctx = {}) {
  c.moving = false;
  if (c.frozen > now) return;
  const goal = goalOf(c, now, world, ctx);
  if (!goal) { c.path = []; return; }
  const close = c.behavior === 'chase' ? 500 : 60;
  const moved = !c.goal || dist(c.goal, goal) > (c.behavior === 'chase' ? MOVED : 30);
  if (moved) c.arrived = false;
  if (dist(c.at, goal) <= close) { c.arrived = true; c.path = []; c.goal = [goal[0], goal[1]]; return; }
  if (c.arrived) return;
  // a chaser whose way has run out, but whose target has moved a little, plans again (never more often than REPLAN)
  if ((moved || !c.path.length) && now - c.planned >= REPLAN) plan(c, goal, now, world);
  if (c.path.length < 2) return;
  const next = pointAlong(c.path, c.speed * dt);
  const h = next.heading || c.heading;
  c.heading = h;
  // stop before people: someone close ahead of the way it goes
  const blocked = (ctx.people || []).some((p) => {
    const d = dist(next.at, p);
    return d < PEOPLE_STOP && d < dist(c.at, p) && (p[0] - c.at[0]) * h[0] + (p[1] - c.at[1]) * h[1] > 0;
  });
  if (blocked) return;
  c.moving = dist(c.at, next.at) > 0.5;
  c.at = next.at;
  c.path = next.rest.length ? [c.at.slice(), ...next.rest] : [];
  if (!c.path.length && c.goal && dist(c.at, c.goal) <= Math.max(close, 80)) c.arrived = true;
}
