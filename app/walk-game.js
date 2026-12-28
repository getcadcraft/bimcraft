/* SPDX-License-Identifier: Apache-2.0 */
/**
 * walk-game.js (MW.1684): one game inside a walk. DOM-free and clockless (tools/bimcraft-test/walk-game-api-test.mjs, walk-npc-test.mjs).
 * The window that runs the game (alone, or the host of a session) holds a HostGame; the others hold a Mirror that reads what the host
 * shares (characters as their current way and speed, never poses; things; the clock; the board) and send their own "near" and "use"
 * claims back, which the host takes in the order they arrive (who was first).
 *
 *   new HostGame(def, { world, rnd, me }) · start() → calls def.setup(api) · step(dt, walkers) · claim(who, 'near'|'use', thingId | charId)
 *   share() → a small object (≤ 2 KB with 8 characters and 40 things) · view() → what is drawn · finish(why)
 *   new Mirror() · read(shared, localSeconds) · view(localSeconds)
 *
 * def = { id, name, howToPlay, setup(walk), onEvent(event, walk), end(walk) → optional result text }.
 */
import { makeChar, behave, stepChar, pointAlong } from './walk-npc.js';

export const SHAPES = ['key', 'flag', 'ring', 'box'];
export const MAX_THINGS = 40, MAX_CHARS = 8, TICK = 0.1, STATE_MAX = 2048;
export const REACH = { thing: 600, char: 900, use: 1500 };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const color = (c, d) => (/^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : d);
const text = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, n);
const b36 = (n) => Math.round(n).toString(36);
const un36 = (s) => parseInt(s, 36);
const dm = (p) => b36(p[0] / 100) + ',' + b36(p[1] / 100);
const undm = (s) => { const [x, y] = s.split(','); return [un36(x) * 100, un36(y) * 100]; };

export class HostGame {
  constructor(def, { world, rnd = Math.random, me = 'me' } = {}) {
    this.def = def; this.world = world; this.rnd = rnd; this.me = me;
    this.now = 0; this.acc = 0; this.over = null; this.nextId = 1; this.run = 1;
    this.things = new Map(); this.chars = new Map(); this.board = new Map(); this.frozen = new Map();
    this.clock = null; this.message = ''; this.walkers = []; this.inRoom = new Map(); this.near = new Set();
    this.listeners = []; this.api = makeGameApi(this);
  }
  start(walkers = []) {
    this.setWalkers(walkers);
    for (const w of this.walkers) this.row(w.id, w.name);
    this.def.setup?.(this.api);
    this.emit({ type: 'start' });
  }
  setWalkers(list) {
    this.walkers = list.map((w) => ({ id: w.id, name: text(w.name, 24), at: w.at, facing: w.facing || null }));
    for (const w of this.walkers) if (!this.board.has(w.id)) this.row(w.id, w.name); else this.board.get(w.id).name = w.name;
  }
  row(id, name) {
    let r = this.board.get(id);
    if (!r && this.board.size < 16) { r = { id, name: text(name, 24), points: 0 }; this.board.set(id, r); }
    return r;
  }
  who(id) {
    const c = this.chars.get(id);
    if (c) return { id, name: c.name, kind: 'character', at: c.at.slice() };
    const w = this.walkers.find((x) => x.id === id);
    return w ? { id, name: w.name, kind: 'walker', at: w.at.slice(), room: this.world.roomAt(w.at) } : null;
  }
  emit(event) {
    if (this.over && event.type !== 'end') return;
    try { this.def.onEvent?.(event, this.api); } catch (e) { console.warn('walk game onEvent', e); }
    for (const fn of this.listeners) { try { fn(event, this.api); } catch (e) { console.warn('walk game listener', e); } }
  }
  /** A walker (or character) says they reached or used something. The host takes claims in the order they arrive. → true when it counted */
  claim(who, type, target, stood = null) {
    if (this.over || !['near', 'use'].includes(type)) return false;
    let from = this.who(who);
    // where that window says its walker stands: its presence may still be on the way
    if (from?.kind === 'walker' && Array.isArray(stood) && Number.isFinite(stood[0]) && Number.isFinite(stood[1])) from = { ...from, at: [stood[0], stood[1]], room: this.world.roomAt(stood) };
    if (!from) return false;
    const thing = this.things.get(target), char = this.chars.get(target);
    if (!thing && !char) return false;   // already taken: someone else was first
    const at = thing ? thing.at : char.at, far = type === 'use' ? REACH.use : thing ? REACH.thing : REACH.char;
    if (dist(from.at, at) > far + 700) return false;   // a claim from nowhere near (700 mm: the walker moved on while it travelled)
    this.emit({ type, who: from, thing: thing ? { ...thing, at: thing.at.slice() } : null, character: char ? this.api.characters.get(char.id) : null });
    return true;
  }
  /** Advance the game. walkers = [{ id, name, at, facing }]; local = the ids whose reach this window tests (the others send claims). */
  step(dt, walkers, local = null) {
    if (this.over) return;
    this.setWalkers(walkers);
    this.acc += Math.min(2, dt);
    while (this.acc >= TICK - 1e-9 && !this.over) { this.acc -= TICK; this.tick(TICK, local || walkers.map((w) => w.id)); }
  }
  tick(dt, local) {
    this.now += dt;
    const rnd = this.rnd;
    for (const c of this.chars.values()) {
      const people = [...this.walkers.map((w) => w.at), ...[...this.chars.values()].filter((o) => o !== c && o.id < c.id).map((o) => o.at)];
      // a chaser does not stop for the one it is after, short of touching them
      stepChar(c, this.now, dt, this.world, { walkers: this.walkers.filter((w) => !(this.frozen.get(w.id) > this.now)), people: c.behavior === 'chase' ? [] : people, rnd });
    }
    for (const w of this.walkers) {
      const room = this.world.roomAt(w.at), was = this.inRoom.get(w.id);
      if (room === null || room === was) continue;
      this.inRoom.set(w.id, room);
      if (was !== undefined) this.emit({ type: 'leave', who: this.who(w.id), room: was });
      this.emit({ type: 'enter', who: this.who(w.id), room });
    }
    const movers = [...this.walkers.filter((w) => local.includes(w.id)), ...this.chars.values()];
    for (const m of movers) {
      for (const [list, reach] of [[this.things, REACH.thing], [this.chars, REACH.char]]) {
        for (const t of [...list.values()]) {
          if (t.id === m.id || (this.chars.has(m.id) && list === this.chars)) continue;
          const key = m.id + '>' + t.id, d = dist(m.at, t.at);
          if (d > reach * 1.2) { this.near.delete(key); continue; }
          if (d <= reach && !this.near.has(key)) { this.near.add(key); this.claim(m.id, 'near', t.id); }
        }
      }
    }
    this.emit({ type: 'tick', time: Math.round(this.now * 10) / 10 });
    if (this.clock && !this.over) {
      this.clock.sec += this.clock.down ? -dt : dt;
      if (this.clock.down && this.clock.sec <= 1e-6) { this.clock.sec = 0; this.finish('time'); }
    }
  }
  winners() {
    const rows = [...this.board.values()].sort((a, b) => b.points - a.points);
    return rows.length ? rows.filter((r) => r.points === rows[0].points) : [];
  }
  /** why = 'time' | 'done' | 'stopped' | 'left'. result = the add-on's own words, else who has most points. */
  finish(why = 'done', result = '') {
    if (this.over) return;
    this.over = { why, result: text(result, 160) };
    let own = '';
    try { own = this.def.end?.(this.api) || ''; } catch (e) { console.warn('walk game end', e); }
    if (!this.over.result && typeof own === 'string') this.over.result = text(own, 160);
    if (why === 'time' || why === 'done') this.over.win = this.winners().map((r) => [r.name, r.points]).slice(0, 4);
    this.emit({ type: 'end', why, result: this.over.result, winners: this.over.win || [] });
  }
  view() {
    return {
      game: this.def.id, run: this.run, over: this.over, message: this.message, time: this.now,
      clock: this.clock && { down: this.clock.down, sec: this.clock.sec },
      chars: [...this.chars.values()].map((c) => ({ id: c.id, name: c.name, color: c.color, height: c.height, at: c.at, heading: c.heading, moving: c.moving, frozen: c.frozen > this.now })),
      things: [...this.things.values()],
      board: [...this.board.values()].map((r) => ({ id: r.id, name: r.name, points: r.points })),
      frozen: Object.fromEntries([...this.frozen].filter(([, t]) => t > this.now).map(([id, t]) => [id, t - this.now])),
    };
  }
  share() {
    const chars = [...this.chars.values()].map((c) => {
      const moving = c.frozen > this.now ? false : c.moving;
      // the way ahead from where it is now, a few corners: enough until the next share
      const way = [c.at, ...(moving ? c.path.slice(1) : [])].filter((p, i, a) => i === 0 || dist(p, a[i - 1]) > 120 || i === a.length - 1).slice(0, 7);
      return [c.id, c.name.slice(0, 12), c.color.slice(1), b36(c.height / 10), moving ? b36(c.speed) : '0', way.map(dm).join(';'), b36(Math.atan2(c.heading[1], c.heading[0]) * 57.3 + 360), c.frozen > this.now ? 1 : 0];
    });
    const things = [...this.things.values()].map((t) => [b36(t.id), SHAPES.indexOf(t.shape) + (t.lit ? 4 : 0), t.color.slice(1), dm(t.at), ...(t.label ? [t.label.slice(0, 8)] : [])].join(' ')).join('|');
    const s = {
      g: this.def.id, r: this.run, n: Math.round(this.now * 100) / 100,
      k: this.clock ? [this.clock.down ? 1 : 0, Math.round(this.clock.sec * 10) / 10] : null,
      c: chars, t: things,
      b: [...this.board.values()].map((r) => [r.id, r.name.slice(0, 12), r.points]),
    };
    if (this.message) s.m = this.message.slice(0, 80);
    const fz = Object.entries(this.view().frozen).map(([id, t]) => [/^\d+$/.test(id) ? Number(id) : id, Math.round(t * 10) / 10]);
    if (fz.length) s.z = fz;
    if (this.over) s.o = [this.over.why, this.over.result.slice(0, 100), (this.over.win || []).map(([n, p]) => [n.slice(0, 12), p])];
    return s;
  }
}

/** What the host of the session shares, read back in another window. */
export class Mirror {
  constructor() { this.s = null; this.at = 0; }
  read(shared, local) {
    if (!shared || typeof shared !== 'object' || typeof shared.g !== 'string' || !Array.isArray(shared.c)) return false;
    if (this.s && shared.r === this.s.r && shared.n === this.s.n && !!shared.o === !!this.s.o && shared.t === this.s.t) return false;
    // the host's game time against this window's clock, from the message that was quickest to arrive (a busy window reads some late)
    const off = local - shared.n;
    this.off = !this.s || shared.r !== this.s.r ? off : Math.min(this.off + 0.02 * (local - this.at), off);
    this.s = shared; this.at = local;
    return true;
  }
  view(local) {
    const s = this.s;
    if (!s) return null;
    const passed = s.o ? 0 : Math.max(0, Math.min(3, local - this.off - s.n));
    return {
      game: s.g, run: s.r, time: s.n + passed, message: String(s.m || ''),
      over: s.o ? { why: s.o[0], result: s.o[1], win: s.o[2] } : null,
      clock: s.k && { down: !!s.k[0], sec: Math.max(0, s.k[1] + (s.k[0] ? -passed : passed)) },
      chars: s.c.map(([id, name, col, h, sp, way, head, frozen]) => {
        const path = String(way).split(';').map(undm), speed = un36(sp) || 0;
        const p = speed && path.length > 1 ? pointAlong(path, speed * passed) : { at: path[0], heading: null, rest: [] };
        const a = un36(head) / 57.3;
        return { id, name, color: '#' + col, height: un36(h) * 10, at: p.at, heading: p.heading || [Math.cos(a), Math.sin(a)], moving: speed > 0 && p.rest.length > 0, frozen: !!frozen };
      }),
      things: s.t ? String(s.t).split('|').map((x) => { const [id, k, col, at, label] = x.split(' '); return { id: un36(id), shape: SHAPES[Number(k) % 4], lit: Number(k) >= 4, color: '#' + col, at: undm(at), label: label || '' }; }) : [],
      board: (s.b || []).map(([id, name, points]) => ({ id, name, points })),
      frozen: Object.fromEntries((s.z || []).map(([id, t]) => [id, Math.max(0, t - passed)])),
    };
  }
}

/** The calls a game's functions get (help/addon-api.md, "Walk games"); api.walk hands the running game's. */
export function makeGameApi(g) {
  const need = () => { if (g.over) throw new Error('walk: the game has ended'); };
  const pt = (p, what) => { if (!Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) throw new Error('walk: ' + what + ' needs a point [x, y] in plan millimeters'); return [p[0], p[1]]; };
  const charInfo = (c) => c && { id: c.id, name: c.name, kind: 'character', at: c.at.slice(), room: g.world.roomAt(c.at), behavior: c.behavior, arrived: c.arrived, frozen: c.frozen > g.now };
  const char = (id) => { const c = g.chars.get(id); if (!c) throw new Error('walk: no character ' + id); return c; };
  return {
    time: () => Math.round(g.now * 10) / 10,
    random: () => g.rnd(),
    walkers: () => g.walkers.map((w) => g.who(w.id)),
    who: (id) => g.who(id),
    places: {
      rooms: () => g.world.rooms.map((r) => ({ id: r.id, name: r.name, point: g.world.freePoint(r.id, g.rnd) })),
      roomAt: (p) => g.world.roomAt(pt(p, 'roomAt')),
      freePoint: (room = null) => g.world.freePoint(room, g.rnd),
      way: (a, b) => { const w = g.world.way(pt(a, 'way'), pt(b, 'way')); return { ok: w.ok, length: Math.round(w.length), path: w.path }; },
    },
    things: {
      put({ shape = 'box', color: col, label = '', at } = {}) {
        need();
        if (g.things.size >= MAX_THINGS) throw new Error('walk: at most ' + MAX_THINGS + ' things');
        const t = { id: g.nextId++, shape: SHAPES.includes(shape) ? shape : 'box', color: color(col, '#f5b301'), label: text(label, 8).replace(/[ |]+/g, ' ').trim().replace(/ /g, '\u00a0'), lit: false, at: pt(at, 'things.put') };
        g.things.set(t.id, t);
        return t.id;
      },
      remove: (id) => g.things.delete(id),
      light: (id, on = true) => { const t = g.things.get(id); if (t) t.lit = !!on; return !!t; },
      list: () => [...g.things.values()].map((t) => ({ ...t, at: t.at.slice() })),
    },
    characters: {
      add({ name = '', color: col, height = 1700, speed = 1100, at, behavior = 'stand', settings = {} } = {}) {
        need();
        if (g.chars.size >= MAX_CHARS) throw new Error('walk: at most ' + MAX_CHARS + ' characters');
        const id = 'n' + g.nextId++;
        const c = makeChar({ id, name: text(name, 24) || id, color: color(col, '#e5484d'), height, speed, at: pt(at || g.world.freePoint(null, g.rnd), 'characters.add'), behavior, settings });
        g.chars.set(id, c);
        g.row(id, c.name);
        return id;
      },
      behave: (id, behavior, settings) => { need(); behave(char(id), behavior, settings); },
      speed: (id, mmPerSecond) => { char(id).speed = Math.max(0, Math.min(4000, mmPerSecond)); },
      remove: (id) => { g.board.delete(id); return g.chars.delete(id); },
      get: (id) => charInfo(g.chars.get(id)) || null,
      list: () => [...g.chars.values()].map(charInfo),
    },
    board: {
      set: (id, points) => { const r = g.row(id, g.who(id)?.name); if (r) r.points = Math.round(points) || 0; },
      add: (id, points = 1) => { const r = g.row(id, g.who(id)?.name); if (r) r.points += Math.round(points) || 0; },
      get: (id) => g.board.get(id)?.points || 0,
    },
    clock: {
      down: (seconds) => { g.clock = { down: true, sec: Math.max(1, Number(seconds) || 0) }; },
      up: () => { g.clock = { down: false, sec: 0 }; },
      seconds: () => (g.clock ? g.clock.sec : 0),
    },
    /** Hold a walker or a character still for some seconds. */
    freeze: (id, seconds) => {
      const c = g.chars.get(id);
      if (c) c.frozen = g.now + seconds; else g.frozen.set(id, g.now + seconds);
    },
    frozen: (id) => (g.chars.get(id)?.frozen || g.frozen.get(id) || 0) > g.now,
    say: (line) => { g.message = text(line, 80); },
    end: (result = '') => g.finish('done', result),
  };
}
