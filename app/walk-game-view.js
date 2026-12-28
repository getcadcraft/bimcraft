/* SPDX-License-Identifier: Apache-2.0 */
/**
 * walk-game-view.js (MW.1684): Walk games on the screen and in the session. It draws the characters (the walking figures of
 * walk-figures.js) and the things, the score board and the Games button, opens doors for the characters, and keeps the windows of a
 * session together: the host's window runs the game and shares it through the add-on's api.live; the others draw from that and send
 * what their own walker reached. The rules are walk-game.js, the characters walk-npc.js (both DOM-free).
 *
 *   gameCenter(env) → { add(addonId, def, live) → remove(), current(), advance(seconds) }   one per window
 *     env = { viewer(), editor(), coordMatrix(), toWorld(p), toLocal(p) }
 */
import * as THREE from 'three';
import { HostGame, Mirror, REACH } from './walk-game.js';
import { makeWorld } from './walk-npc.js';
import { buildFigure, pose, dropFigure } from './walk-figures.js';
import { BODY, legSwing, readWk } from './walk-hands.js';
import { gw } from './walk-game-words.js';
import { toViewer, fromViewer } from './ifc-place.js';
import { ModelWriter } from './model-write.js';
import { readLevels } from './model-levels.js';
import { storeyLoops } from './model-slabs.js';
import { placedFurniture, roomOpenings } from './furnish-model.js';
import { attachDoors } from './people-sim.js';
import { pieceRect } from './fit-check.js';

const PERIOD = 100, SHARE_EVERY = 0.2, LOST = 3;
const now = () => performance.now() / 1000;

// ---- things (our own, low-poly) ---------------------------------------------------------------------------------------
function buildThing(t) {
  const group = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: t.color });
  const add = (geo, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); group.add(m); return m; };
  if (t.shape === 'key') {
    add(new THREE.TorusGeometry(0.1, 0.03, 8, 16), -0.13, 0, 0);
    add(new THREE.BoxGeometry(0.26, 0.045, 0.045), 0.1, 0, 0);
    add(new THREE.BoxGeometry(0.04, 0.09, 0.045), 0.2, -0.06, 0);
    add(new THREE.BoxGeometry(0.04, 0.07, 0.045), 0.12, -0.05, 0);
  } else if (t.shape === 'flag') {
    add(new THREE.CylinderGeometry(0.02, 0.02, 1.2, 8), 0, 0.3, 0);
    add(new THREE.BoxGeometry(0.4, 0.26, 0.02), 0.21, 0.76, 0);
  } else if (t.shape === 'ring') add(new THREE.TorusGeometry(0.22, 0.045, 8, 24), 0, 0, 0);
  else add(new THREE.BoxGeometry(0.3, 0.3, 0.3), 0, 0, 0);
  if (t.label) {
    const c = document.createElement('canvas'), g = c.getContext('2d'), font = '600 40px system-ui, sans-serif';
    g.font = font; c.width = Math.ceil(g.measureText(t.label).width) + 24; c.height = 56;
    g.font = font; g.fillStyle = '#111827'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(t.label, 12, 30);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex })); s.scale.set(0.14 * c.width / c.height, 0.14, 1); s.position.y = t.shape === 'flag' ? 1.1 : 0.34; group.add(s);
  }
  return { group, mat };
}
const dropThing = (x) => { x.group.removeFromParent(); x.group.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); };

let center = null;
export function gameCenter(env) {
  if (center) { center.env = env; return center; }
  const games = new Map();   // key → { addonId, def, live, offs }
  let timer = null, button = null, menu = null, panel = null;
  let host = null;      // { key, game, level, model, sharedAt, shared }
  const heard = new Set();   // api.walk.on: { addonId, type, fn }
  const tell = (type, data, addonId = null) => { for (const l of heard) if (l.type === type && (!addonId || l.addonId === addonId)) { try { l.fn(data); } catch (e) { console.warn('walk ' + type, e); } } };
  let guest = null;     // { key, mirror, hostId, seen, over, sent: Set }
  let level = null;     // { guid, M, inv, floor, world } of the running game
  let figs = new Map(), props = new Map(), last = 0, panelText = '', dismissed = '', wasUp = false, walkedNow = false, drawnAt = 0, cost = 0, unseen = false;

  const viewer = () => center.env.viewer();
  const client = () => { const c = window.ccLive?.client; return c && !c.final ? c : null; };
  const isGuest = () => !!client() && client().role !== 'host';
  const me = () => client()?.c ?? 'me';
  const myName = () => client()?.o?.name || gw('walk.games.you');

  // ---- plan millimeters of the game's level ↔ the 3D view ------------------------------------------------------------
  function writer() { const ed = center.env.editor(); return ed ? new ModelWriter(ed.W, ed.api, ed.mid) : null; }
  function levelOf(guid) {
    const w = writer();
    if (!w) return null;
    const l = readLevels(w).find((x) => x.guid === guid);
    if (!l) return null;
    const M = new THREE.Matrix4().fromArray(w.storeyWorld(l.id));
    const out = { guid, id: l.id, M, inv: M.clone().invert(), w };
    out.floor = toView(out, [0, 0])[1];
    return out;
  }
  function toView(L, p) {
    const q = new THREE.Vector3(p[0], p[1], 0).applyMatrix4(L.M);
    return center.env.toWorld(toViewer(center.env.coordMatrix(), [q.x, q.y, q.z]));
  }
  function toPlan(L, at) {
    const w = fromViewer(center.env.coordMatrix(), center.env.toLocal([at[0], at[1], at[2]]));
    const q = new THREE.Vector3(w[0], w[1], w[2]).applyMatrix4(L.inv);
    return [q.x, q.y];
  }
  /** The level whose floor the walker stands on: the highest one not above the feet. */
  function levelUnderWalker() {
    const v = viewer(), w = writer();
    if (!v?.walk || !w) return null;
    const feet = v.walk.pos.y - v.walk.o.height;
    let best = null;
    for (const l of readLevels(w)) {
      const L = levelOf(l.guid);
      if (L && L.floor <= feet + 0.35 && (!best || L.floor > best.floor)) best = L;
    }
    return best;
  }
  function worldOf(L) {
    const ed = center.env.editor(), loops = storeyLoops(L.w, L.id).rooms || [];
    const rooms = loops.map((r, i) => ({ id: i, name: r.name || String(i + 1), poly: r.poly, holes: r.holes || [], centroid: r.centroid }));
    for (const r of rooms) {
      try { r.obstacles = placedFurniture(ed, L.guid, { ...r, index: r.id }).map((p) => pieceRect(p)); } catch { r.obstacles = []; }
    }
    const doors = attachDoors(rooms, roomOpenings(ed, L.guid).doors.map((d, i) => ({ id: 'd' + i, x: d.x, y: d.y, w: d.w, thickness: 300 })));
    return makeWorld({ rooms, doors });
  }

  // ---- who walks ------------------------------------------------------------------------------------------------------
  function walkers(L) {
    const v = viewer(), out = [];
    const onLevel = (y) => y > L.floor - 0.6 && y < L.floor + 2;
    if (v?.walk) {
      const feet = [v.walk.pos.x, v.walk.pos.y - v.walk.o.height, v.walk.pos.z];
      if (onLevel(feet[1])) {
        const f = v.walkForward(false), a = toPlan(L, feet), b = toPlan(L, [feet[0] + f.x, feet[1], feet[2] + f.z]);
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        out.push({ id: me(), name: myName(), at: a, facing: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] });
      }
    }
    // the others' feet straight from their presence: it arrives also while this window draws nothing (in the background)
    const c = client();
    for (const [id, raw] of c?.presence || []) {
      const peer = c.peers?.get(id), wk = id !== c.c && raw && !raw.xr ? readWk(raw.wk) : null;
      if (wk && !['gone', 'removed', 'left'].includes(peer?.state) && onLevel(wk.f[1])) out.push({ id, name: peer?.name || gw('walk.games.you'), at: toPlan(L, wk.f) });
    }
    return out;
  }

  // ---- the game's end and the clean-up -------------------------------------------------------------------------------
  function clearScene() {
    for (const r of figs.values()) dropFigure(r.fig);
    for (const x of props.values()) dropThing(x);
    figs = new Map(); props = new Map();
    const v = viewer();
    if (v) { v.walkOthers = null; if (v.walkDoors) v.walkLoop(); v.render(); }   // the doors held open for them shut again
  }
  function removePanel() { panel?.remove(); panel = null; panelText = ''; }
  function dropHost(why) {
    if (!host) return;
    if (!host.game.over) host.game.finish(why);
    share(true);
    const view = host.game.view();
    host.ended = view;
  }
  /** Everything gone: no figure, marker, panel or timer of the game. The shared state stays, so the others see the result. */
  function forget() {
    host = null; guest = null; level = null;
    clearScene(); removePanel();
  }

  // ---- the session ----------------------------------------------------------------------------------------------------
  function share(force = false) {
    if (!host || !client()) return;
    if (!force && now() - host.sharedAt < SHARE_EVERY) return;
    host.sharedAt = now();
    const g = games.get(host.key);
    g?.live?.state.set({ ...host.game.share(), l: level.guid });
  }
  function listen(key) {
    const g = games.get(key);
    if (!g.live) return;
    g.offs.push(g.live.on('message', (m) => {
      if (!host || host.key !== key || m.mine || !m.data || m.data.r !== host.game.run) return;
      host.game.claim(m.from, m.data.t, m.data.id, m.data.at);
    }));
    g.offs.push(g.live.on('players', () => {}));
  }
  const hostPlayer = (g) => (g.live ? g.live.players().find((p) => p.role === 'host') : null);
  function follow() {
    if (!isGuest()) { if (guest) forget(); return; }
    for (const [key, g] of games) {
      const p = hostPlayer(g), s = p?.state;
      // a finished game gives way to the next one the host starts
      if (guest && guest.key !== key) {
        if (s && s.g === g.def.id && !s.o && (guest.over || guest.mirror.s?.o)) forget(); else continue;
      }
      if (s && s.g === g.def.id) {
        if (!guest) {
          if (s.o) continue;   // a game that was over before this window saw it running
          guest = { key, mirror: new Mirror(), run: s.r, seen: now(), sent: new Map(), hostId: p.id, over: null };
        }
        if (s.r !== guest.run) { guest.run = s.r; guest.sent.clear(); guest.over = null; guest.mirror = new Mirror(); }
        guest.seen = now(); guest.hostId = p.id;
        guest.mirror.read(s, now());
        if (s.l && level?.guid !== s.l) { clearScene(); level = levelOf(s.l); }
      } else if (guest && guest.key === key && !guest.over && !guest.mirror.s?.o && now() - guest.seen > LOST) {
        const view = guest.mirror.view(now());
        guest.over = { ...view, over: { why: 'left', result: '', win: [] }, chars: [], things: [], frozen: {} };
        clearScene();
      }
    }
  }
  function claim(type, id) {
    const g = guest && games.get(guest.key);
    const own = walkers(level).find((w) => w.id === me());
    g?.live?.send({ t: type, id, r: guest.run, at: own && own.at.map(Math.round) }, { to: guest.hostId });
  }
  /** A guest's own walker reaching a thing or a character: told to the host, once until it walks away. */
  function reach(view) {
    const own = walkers(level).find((w) => w.id === me());
    if (!own) return;
    for (const [list, far] of [[view.things, REACH.thing], [view.chars, REACH.char]]) {
      for (const x of list) {
        const d = Math.hypot(own.at[0] - x.at[0], own.at[1] - x.at[1]);
        if (d > far * 1.2) guest.sent.delete(x.id);
        // said again after a second while still there: a message may have gone before the host had heard of this walker
        else if (d <= far && !(now() - guest.sent.get(x.id) < 1)) { guest.sent.set(x.id, now()); claim('near', x.id); }
      }
    }
  }
  /** F: a thing or character in front, within reach. → true when the game took the key. */
  function use() {
    const view = current();
    if (!view || view.over || !level) return false;
    const own = walkers(level).find((w) => w.id === me());
    if (!own?.facing) return false;
    let best = null, bd = REACH.use;
    for (const x of [...view.things, ...view.chars]) {
      const dx = x.at[0] - own.at[0], dy = x.at[1] - own.at[1], d = Math.hypot(dx, dy);
      if (d < bd && (dx * own.facing[0] + dy * own.facing[1]) / (d || 1) > 0.6) { bd = d; best = x; }
    }
    if (!best) return false;
    if (host) host.game.claim(me(), 'use', best.id); else claim('use', best.id);
    return true;
  }
  const current = () => (host ? host.ended || host.game.view() : guest ? guest.over || guest.mirror.view(now()) : null);

  // ---- drawing --------------------------------------------------------------------------------------------------------
  function draw(view, dt) {
    const v = viewer();
    if (!v?.walk || !level || !view || view.over) { if (figs.size || props.size) clearScene(); return false; }
    let changed = false;
    const here = new Set(), others = [];
    for (const c of view.chars) {
      here.add(c.id);
      let r = figs.get(c.id);
      if (!r) { r = { fig: buildFigure(c.name, c.color), swing: null, prev: null, movedAt: -1e9, shown: '' }; figs.set(c.id, r); changed = true; }
      if (r.fig.group.parent !== v.scene) v.scene.add(r.fig.group);
      const f = toView(level, c.at), ahead = toView(level, [c.at[0] + c.heading[0] * 1000, c.at[1] + c.heading[1] * 1000]);
      const h = Math.atan2(-(ahead[0] - f[0]), -(ahead[2] - f[2]));
      const moved = r.prev ? Math.hypot(f[0] - r.prev[0], f[2] - r.prev[2]) : 0;
      r.prev = f;
      if (moved > 0.002) r.movedAt = now();
      r.swing = legSwing(r.swing, moved, now() - r.movedAt < 0.3 ? 1 : 0, dt);
      pose(r, { f, h, e: BODY.eye * c.height / 1750 });
      r.at = f;
      others.push({ x: f[0], y: f[1] + 1.4, z: f[2] });
      const key = [f[0].toFixed(2), f[2].toFixed(2), h.toFixed(2), r.swing.angle.toFixed(2)].join();
      if (key !== r.shown) { r.shown = key; changed = true; }
    }
    for (const [id, r] of figs) if (!here.has(id)) { dropFigure(r.fig); figs.delete(id); changed = true; }
    const things = new Set();
    for (const t of view.things) {
      things.add(t.id);
      let x = props.get(t.id);
      if (!x) { x = buildThing(t); props.set(t.id, x); changed = true; }
      if (x.group.parent !== v.scene) v.scene.add(x.group);
      if (x.lit === t.lit && x.level === level) continue;
      x.lit = t.lit; x.level = level;
      const f = toView(level, t.at);
      x.group.position.set(f[0], f[1] + (t.shape === 'flag' ? 0.3 : 0.55), f[2]);
      x.group.rotation.y = 0.6;
      x.mat.emissive.set(t.lit ? t.color : '#000000');
      x.group.scale.setScalar(t.lit ? 1.35 : 1);
      changed = true;
    }
    for (const [id, x] of props) if (!things.has(id)) { dropThing(x); props.delete(id); changed = true; }
    // the doors a character comes to open in this window, from the same ways every window has
    v.walkOthers = others;
    unseen = unseen || changed;
    // a window that draws slowly (no graphics card, a loaded machine) draws less often, so that the game and the session go on
    if (now() - drawnAt < Math.max(PERIOD / 1000, cost * 4)) return changed;
    const W = v.walkDoors;
    const doorWork = !!W && (W.proxies.size > 0 || others.some((o) => W.doors.some((d) => Math.hypot(o.x - d.cx, o.z - d.cz) < d.len / 2 + 1)));
    if (!unseen && !doorWork) return changed;
    const t0 = now();
    if (doorWork) v.walkLoop(); else v.render();
    drawnAt = t0; unseen = false;
    // the draw itself happens with the next frame: what it took is known after it
    requestAnimationFrame(() => setTimeout(() => { cost = Math.min(1, now() - t0); }, 0));
    return changed;
  }

  // ---- the score board ------------------------------------------------------------------------------------------------
  const clockText = (c) => { const s = Math.max(0, Math.ceil(c.sec - 1e-6)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  function resultText(over) {
    if (over.why === 'left') return gw('walk.games.left');
    if (over.result) return over.result;
    if (over.why === 'stopped') return gw('walk.games.stopped');
    const win = over.win || [];
    if (win.length === 1) return gw('walk.games.wins', { name: win[0][0], n: win[0][1] });
    if (win.length > 1) return gw('walk.games.draw', { names: win.map((w) => w[0]).join(', '), n: win[0][1] });
    return gw('walk.games.over');
  }
  function board(view) {
    const v = viewer(), box = v?.canvas?.parentElement;
    const key = view && (host || guest) ? (host ? host.key : guest.key) + ':' + view.run : '';
    if (!view || !v?.walk || !box || (view.over && dismissed === key)) { removePanel(); return; }
    style();
    if (!panel) { panel = document.createElement('div'); panel.className = 'bc-walkgame'; panel.dataset.walkGamePanel = ''; panel.setAttribute('role', 'status'); panelText = ''; }
    if (panel.parentElement !== box) box.append(panel);
    place(v.canvas);
    const g = games.get(host ? host.key : guest.key);
    const rows = view.board.slice().sort((a, b) => b.points - a.points);
    const held = view.frozen?.[me()];
    const text = JSON.stringify([view.over, view.clock && clockText(view.clock), view.message, rows.map((r) => [r.name, r.points]), held && Math.ceil(held)]);
    if (text === panelText) return;
    panelText = text;
    const el = (tag, cls, content) => { const e = document.createElement(tag); if (cls) e.className = cls; if (content !== undefined) e.textContent = content; return e; };
    const head = el('div', 'bc-wg-head');
    head.append(el('strong', '', g?.def.name || ''), el('span', 'bc-wg-clock', view.clock ? clockText(view.clock) : ''));
    if (view.over) {
      const x = el('button', 'bc-wg-x', '×'); x.type = 'button'; x.setAttribute('aria-label', gw('walk.games.close'));
      x.addEventListener('click', () => { dismissed = key; removePanel(); });
      head.append(x);
    }
    panel.replaceChildren(head);
    if (view.over) panel.append(el('div', 'bc-wg-result', resultText(view.over)));
    if (view.message && !view.over) panel.append(el('div', 'bc-wg-say', view.message));
    if (held) panel.append(el('div', 'bc-wg-held', gw('walk.games.frozen', { n: Math.ceil(held) })));
    const list = el('ol', 'bc-wg-board');
    for (const r of rows) { const li = el('li', r.id === me() ? 'is-me' : ''); li.append(el('span', '', r.name), el('b', '', String(r.points))); list.append(li); }
    panel.append(list);
  }
  /** The top right corner of the 3D view itself, wherever the layout has put it. */
  function place(canvas) {
    const r = canvas.getBoundingClientRect(), narrow = window.innerWidth <= 700;
    // toolbars may float over the view's upper edge: the board goes just under what lies there
    let y = r.top + 8;
    for (; y < r.top + r.height * 0.45; y += 12) {
      const hit = document.elementFromPoint(r.right - 40, y);
      if (hit === canvas || panel.contains(hit)) break;
    }
    if (y >= r.top + r.height * 0.45) y = r.top + 8;
    const top = Math.round(y + 4) + 'px', right = Math.max(0, Math.round(window.innerWidth - r.right + 8)) + 'px';
    const wide = Math.round(Math.max(120, narrow ? r.width - 16 : Math.min(200, r.width * 0.42))) + 'px';
    if (panel.style.top !== top || panel.style.right !== right || panel.style.maxWidth !== wide) Object.assign(panel.style, { top, right, maxWidth: wide });
  }
  function style() {
    if (document.getElementById('bc-walkgame-css')) return;
    const s = document.createElement('style');
    s.id = 'bc-walkgame-css';
    s.textContent = '.bc-walkgame{position:fixed;z-index:6;width:12.5rem;padding:.4rem .55rem;border-radius:8px;background:rgba(17,24,39,.86);color:#fff;font-size:.8rem;line-height:1.3}' +
      '.bc-wg-head{display:flex;gap:.4rem;align-items:center}.bc-wg-head strong{flex:1;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.bc-wg-clock{font-variant-numeric:tabular-nums}' +
      '.bc-wg-x{border:0;background:transparent;color:#fff;font-size:1rem;line-height:1;cursor:pointer}.bc-wg-result{margin:.25rem 0;font-weight:600}.bc-wg-say,.bc-wg-held{margin:.2rem 0}' +
      '.bc-wg-board{list-style:none;margin:.25rem 0 0;padding:0}.bc-wg-board li{display:flex;justify-content:space-between;gap:.5rem}.bc-wg-board li.is-me{color:#fde047}' +
      '.bc-wg-menu{position:absolute;z-index:40;max-width:18rem;padding:.5rem;border:1px solid var(--bs-border-color,#8884);border-radius:8px;background:var(--bs-body-bg,#fff);color:var(--bs-body-color,#111);box-shadow:0 6px 24px #0004;font-size:.85rem}' +
      '.bc-wg-menu div+div{margin-top:.5rem}.bc-wg-menu p{margin:.15rem 0 .3rem;opacity:.8}' +
      '@media (max-width:700px){.bc-walkgame{width:auto;display:flex;gap:.5rem;align-items:center;white-space:nowrap;overflow:hidden}.bc-wg-head strong{display:none}.bc-wg-board{display:flex;gap:.6rem;margin:0}.bc-wg-result,.bc-wg-say,.bc-wg-held{margin:0}}';
    document.head.append(s);
  }

  // ---- the Games button and its list --------------------------------------------------------------------------------
  function closeMenu() { menu?.remove(); menu = null; }
  function bar() {
    const done = document.querySelector('[data-walk-done]'), show = games.size > 0 && !!viewer()?.walk;
    if (!show) { button?.remove(); button = null; closeMenu(); return; }
    if (!done || (button && button.isConnected)) return;
    button = document.createElement('button');
    button.type = 'button'; button.className = 'btn-line btn-sm-cc'; button.dataset.walkGames = '';
    button.textContent = gw('walk.games');
    button.setAttribute('aria-haspopup', 'true');
    button.addEventListener('click', () => { if (menu) closeMenu(); else openMenu(); button.blur(); });
    done.before(button);
  }
  function openMenu() {
    style();
    menu = document.createElement('div'); menu.className = 'bc-wg-menu'; menu.dataset.walkGameMenu = '';
    const running = host && !host.game.over;
    for (const [key, g] of games) {
      const row = document.createElement('div'), name = document.createElement('strong'), how = document.createElement('p'), b = document.createElement('button');
      name.textContent = g.def.name; how.textContent = g.def.howToPlay || '';
      b.type = 'button'; b.className = 'btn-line btn-sm-cc';
      const isRunning = running && host.key === key;
      b.textContent = gw(isRunning ? 'walk.games.end' : 'walk.games.start');
      b.dataset[isRunning ? 'gameEnd' : 'gameStart'] = g.def.id;
      b.disabled = isGuest();
      b.addEventListener('click', () => { closeMenu(); if (isRunning) dropHost('stopped'); else start(key); });
      row.append(name, how, b); menu.append(row);
    }
    if (isGuest()) { const p = document.createElement('p'); p.textContent = gw('walk.games.hostonly'); menu.append(p); }
    document.body.append(menu);
    const r = button.getBoundingClientRect();
    menu.style.left = Math.max(8, Math.min(window.innerWidth - menu.offsetWidth - 8, r.left)) + 'px';
    menu.style.top = Math.max(8, r.top - menu.offsetHeight - 6 < 8 ? r.bottom + 6 : r.top - menu.offsetHeight - 6) + 'px';
  }
  let note = () => {};
  function say(text) { const out = document.querySelector('[data-walk-out]'); if (out) out.textContent = text; note(text); }
  function start(key) {
    const g = games.get(key);
    if (!g || isGuest() || !viewer()?.walk) return false;
    if (host) forget();
    try {
      const L = levelUnderWalker();
      const world = L && worldOf(L);
      if (!world || !world.rooms.length) { say(gw('walk.games.norooms')); return false; }
      level = L;
      const game = new HostGame(g.def, { world, me: me() });
      game.run = (Date.now() % 1e9) | 0;
      host = { key, game, sharedAt: -1, model: center.env.editor(), away: 0 };
      dismissed = '';
      game.listeners.push((ev) => tell(ev.type, ev, g.addonId));
      game.start(walkers(L));
      share(true);
      return true;
    } catch (e) {
      console.warn('walk game', e);
      host = null;
      say(gw('walk.games.failed', { why: e.message || String(e) }));
      return false;
    }
  }

  // ---- the loop -------------------------------------------------------------------------------------------------------
  function frame() {
    const t = now(), dt = Math.min(2, last ? t - last : PERIOD / 1000);
    last = t;
    const v = viewer(), up = !!v?.walk;
    if (v && v.walkGameUse !== use) { v.walkGameUse = use; v.walkHeld = () => (current()?.frozen?.[me()] || 0) > 0; }
    bar();
    if (up !== walkedNow) { walkedNow = up; tell(up ? 'walkstart' : 'walkend', { type: up ? 'walkstart' : 'walkend' }); }
    if (host && !host.game.over) {
      if (center.env.editor() !== host.model) dropHost('stopped');
      else if (!up) dropHost(client() ? 'left' : 'stopped');
      else {
        const list = walkers(level);
        host.away = list.some((w) => w.id === me()) ? 0 : host.away + dt;
        if (host.away > 3) dropHost('stopped');   // another level
        else {
          host.game.step(dt, list, [me()]);
          if (host.game.over) dropHost(host.game.over.why); else share();
        }
      }
    } else if (host && host.game.over && !host.ended) dropHost(host.game.over.why);
    follow();
    // ending Walk ends the game for this window: nothing of it stays
    if (!up && wasUp) { clearScene(); removePanel(); if (host) { host = null; level = null; } }
    wasUp = up;
    const view = current();
    if (guest && view && !view.over && up && level) reach(view);
    draw(view, dt);
    board(view);
    if (!games.size && !host && !guest) stop();
  }
  function stop() { clearInterval(timer); timer = null; bar(); }

  center = {
    env,
    onNote(fn) { note = fn; },
    on(addonId, type, fn) { const l = { addonId, type, fn }; heard.add(l); return () => heard.delete(l); },
    /** The running game's calls for this add-on, or null. */
    api: (addonId) => (host && !host.game.over && games.get(host.key)?.addonId === addonId ? host.game.api : null),
    walker() {
      const v = viewer();
      if (!v?.walk) return null;
      const L = level || levelUnderWalker();
      if (!L) return null;
      const feet = [v.walk.pos.x, v.walk.pos.y - v.walk.o.height, v.walk.pos.z];
      return { id: me(), name: myName(), at: toPlan(L, feet), level: L.guid };
    },
    add(addonId, def, live) {
      const key = addonId + '/' + def.id;
      games.get(key)?.offs.splice(0).forEach((off) => off());
      games.set(key, { addonId, def, live: live || null, offs: [] });
      listen(key);
      closeMenu();
      if (!timer) { last = 0; timer = setInterval(frame, PERIOD); }
      return () => {
        const g = games.get(key);
        if (!g) return;
        if (host?.key === key) { dropHost('stopped'); forget(); }
        if (guest?.key === key) forget();
        g.offs.splice(0).forEach((off) => off());
        g.live?.state.clear();
        games.delete(key);
        closeMenu();
        if (!games.size) stop();
      };
    },
    host: () => host?.game || null,
    current,
    games: () => [...games.keys()],
    start,
    end: () => dropHost('stopped'),
    /** For tests: let the running game's time pass without waiting. */
    advance(seconds, step = 0.1) {
      for (let s = 0; s < seconds - 1e-9 && host && !host.game.over; s += step) host.game.step(step, walkers(level), [me()]);
      share(true);
      frame();
    },
    drawn: () => ({ figures: [...figs].map(([id, r]) => ({ id, at: r.at })), things: [...props.keys()] }),
    plan: (at) => (level ? toPlan(level, at) : null),
    view: (p) => (level ? toView(level, p) : null),
  };
  window.bimcraftGames = center;
  return center;
}
