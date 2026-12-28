/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: errors here are developer text for add-on authors (help/addon-api.md). */
/**
 * bimcraft-api-walk.js: api.walk (add-on API 1.9, MW.1684): games inside Walk. Permission "walk" (with "live" too, a game is shared
 * by everyone in a TeamWork session). The calls are listed in help/addon-api.md and docs/ADDONS-SPEC.md, "Walk games".
 *
 *   api.walk.game({ id, name, howToPlay, setup(walk), onEvent(event, walk), end(walk) }) → remove()   listed under Games on the Walk bar
 *   api.walk.on(type, fn) → off()      'walkstart' 'walkend' and the game's own 'start' 'tick' 'enter' 'leave' 'near' 'use' 'end'
 *   api.walk.look({ time, fog, fittings, flashlight }) → the state   light, fog, fittings and flashlight of the view (view-lamps.js lookCommand)
 *   api.walk.walker()                  where this person stands { id, name, at: [x, y] plan mm, level } | null
 *   api.walk.running() · time, random, walkers, who, places, things, characters, board, clock, freeze, frozen, say, end
 *                                      the running game's calls (the same `walk` object its functions get)
 *
 * The drawing and the session side (walk-game-view.js, which needs the 3D view) is fetched with the first game.
 */
const PARTS = { places: ['rooms', 'roomAt', 'freePoint', 'way'], things: ['put', 'remove', 'light', 'list'], characters: ['add', 'behave', 'speed', 'remove', 'get', 'list'], board: ['set', 'add', 'get'], clock: ['down', 'up', 'seconds'] };
const CALLS = ['time', 'random', 'walkers', 'who', 'freeze', 'frozen', 'say', 'end'];

export function walkApi(ctx, addon, base, track, load = () => import('../walk-game-view.js')) {
  const id = String(addon.id);
  let center = null, ready = null;
  const start = () => ready || (ready = (ctx.walkCenter ? Promise.resolve(ctx.walkCenter) : load().then((m) => {
    if (!ctx.walkEnv) throw new Error('walk: BimCraft has no Walk here');
    const c = m.gameCenter(ctx.walkEnv);
    if (ctx.status) c.onNote(ctx.status);
    return c;
  })).then((c) => (center = c)));
  const later = (fn) => {
    let off = null, gone = false;
    start().then((c) => { if (!gone) off = fn(c); }, (e) => base.log('walk', e));
    const remove = () => { gone = true; off?.(); off = null; };
    track(remove);
    return remove;
  };
  const running = () => {
    const g = center?.api(id);
    if (!g) throw new Error('walk: no game of this add-on is running');
    return g;
  };
  const out = {
    game(def) {
      if (!def || !/^[a-z0-9-]{1,40}$/.test(def.id || '') || typeof def.name !== 'string' || !def.name.trim() || typeof def.setup !== 'function') {
        throw new Error('walk.game: { id: "letters-and-dashes", name, howToPlay, setup(walk), onEvent?, end? }');
      }
      const own = { id: def.id, name: def.name.trim().slice(0, 40), howToPlay: String(def.howToPlay || '').slice(0, 300), setup: def.setup, onEvent: def.onEvent, end: def.end };
      return later((c) => c.add(id, own, base.live));
    },
    on(type, fn) {
      if (typeof fn !== 'function') throw new Error('walk.on: (type, fn)');
      return later((c) => c.on(id, String(type), fn));
    },
    look(spec) {
      if (!ctx.walkEnv?.look) throw new Error('walk.look: BimCraft has no 3D view here');
      return ctx.walkEnv.look(spec);
    },
    walker: () => center?.walker() || null,
    running: () => !!center?.api(id),
  };
  for (const [part, names] of Object.entries(PARTS)) out[part] = Object.fromEntries(names.map((n) => [n, (...args) => running()[part][n](...args)]));
  for (const n of CALLS) out[n] = (...args) => running()[n](...args);
  return out;
}
