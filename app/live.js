/* SPDX-License-Identifier: Apache-2.0 */
/**
 * live.js — BimCraft's Studio Live adapter (0.5 LV.21, session live-apps; spec docs/STUDIO-LIVE-SPEC.md § 4, keys and
 * `touched` rules docs/LIVE-PROTOCOL.md § 6). DOM-free: tools/live-apps-test/test-bimcraft-live.mjs drives it in Node with
 * cc-ifc and BimCraft's own IfcEditor against the real session server.
 *
 *   const live = createLive({ editor: () => ed, open, refresh })   → the adapter (spec § 4)
 *   live.bind(client) / live.unbind();  live.reloading() / live.loaded()   around the app reloading its model
 *   createLiveAdapter({ host })                                    → Studio's entry point, for window.bimcraftLive
 *
 * An IFC model is lines (#id = TYPE(params)). Every edit BimCraft makes (IfcEditor: names, properties, library items placed
 * or swapped, elements removed or pasted, and modelChange: the building tools' walls, doors, roofs …) writes lines
 * through cc-ifc's IfcFile (set / remove); the adapter watches those writes during an edit and sends, when the edit is
 * recorded (editor.record):
 *   {o:'line', id, t, p}    the line as it is now (type + cc-ifc's raw parameters)    key e:<id>: a new line (c) or a
 *                           rewritten one (p, field 'line': the later one wins)
 *   {o:'gone', id}          the line removed                                           (d)
 * The inverse is the same lines as they were before the edit. New lines take ids from the client's own range
 * (1e9 + c × 1e7 + n), so two people's new lines never share an id; the file's own ids stay. Keys are STEP ids (spec § 4).
 * Holds and locks name elements by their STEP id too.
 * The model BimCraft shows is rebuilt from the edited file; while it reloads (rebuild(), a joiner opening the snapshot),
 * others' edits wait in a queue and land in the new file as soon as it is open.
 */

import { pack, unpack, joinPageInvite } from './live-client.js';
import { t } from './i18n.js';
import { attachPresence, threeView } from './live-presence.js';
import { threeFollow } from './live-follow.js';   // 0.9 ED.1: follow a view (the camera)
import { viewOf, shown, merged, remainder, listing } from './party-live.js';   // MW.1639: private notes stay on this computer
import { copyFor } from './party-copy.js';
import { tw } from './party-words.js';
import { readGuestSchedules } from './party-private.js';
import { readResponsibilities } from './responsibilities.js';
import { ModelWriter } from './model-write.js';

export const SCHEMA = 1;
export const ID_BASE = 1e9, ID_BLOCK = 1e7;
const DER = { derived: 1 };   // cc-ifc's DERIVED ('*') on the wire
/** Attribute positions an attribute edit touches on an element (Name, Description, ObjectType, Tag): no new geometry. */
const ATTR_AT = new Set([2, 3, 4, 7]);
const PROP_TYPES = /^IFC(PROPERTYSINGLEVALUE|PROPERTYSET|RELDEFINESBYPROPERTIES|PROPERTYENUMERATEDVALUE|ELEMENTQUANTITY|QUANTITY\w+)$/;

export function createLive(opts) {
  const ed = () => opts.editor();
  const file = () => { const e = ed(); return e && e.api && typeof e.api.file === 'function' && e.mid !== null && e.mid !== undefined ? e.api.file(e.mid) : null; };
  let client = null, g = 0, step = null, applying = false, hooked = null, myMax = 0, waiting = false, buffer = [], DERIVED = null, refreshKind = null;

  // ---- raw parameters ↔ wire values (cc-ifc's DERIVED is one frozen object; MessagePack carries plain data) ----------
  const enc = (v) => (v === DERIVED ? DER : Array.isArray(v) ? v.map(enc) : v);
  const dec = (v) => (v && typeof v === 'object' && !Array.isArray(v) && v.derived && Object.keys(v).length === 1 ? DERIVED : Array.isArray(v) ? v.map(dec) : v);
  // MW.1639: what this window keeps to itself (party-live.js); a model with no party list shares everything, as before
  function privacy() {
    const f = file(), e = ed();
    if (!f || !e?.W) return viewOf(null);
    let parties = [], allOnly = false;
    try { const w = new ModelWriter(e.W, e.api, e.mid); parties = readResponsibilities(w).parties.map((p) => p.id); allOnly = readGuestSchedules(w); } catch { /* a model without a project */ }
    return parties.length ? viewOf(f, { parties, allOnly }) : viewOf(null);
  }
  let history = [], future = [], reverting = false;
  const skip = new Set();   // the session's undo never takes back a step that touched a private note: this window does it
  const clone = (v) => (v === DERIVED ? v : Array.isArray(v) ? v.map(clone) : v && typeof v === 'object' ? { ...v } : v);

  /** The file's own writes, while an edit runs: the first time each line is touched, how it was before. */
  function hook(f) {
    if (!f || hooked === f) return;
    unhook();
    const set = f.set, remove = f.remove;
    const before = (id) => { if (!step || applying || step.prev.has(id)) return; step.prev.set(id, f.has(id) && f.type(id) ? { t: f.type(id), p: clone(f.params(id)) } : null); step.order.push(id); };
    f.set = function (id, type, params) { id = Number(id); before(id); const r = set.call(f, id, type, params); if (!applying && inMine(id)) myMax = Math.max(myMax, id); if (!applying) f.maxId = Math.max(myMax, lo()); return r; };
    f.remove = function (id) { before(Number(id)); return remove.call(f, id); };
    hooked = f; hooked.__live = { set, remove };
    if (!DERIVED) DERIVED = findDerived(f);
    claimIds();
  }
  function unhook() { if (hooked && hooked.__live) { hooked.set = hooked.__live.set; hooked.remove = hooked.__live.remove; delete hooked.__live; } hooked = null; }
  const lo = () => (client && client.c ? ID_BASE + client.c * ID_BLOCK : 0);
  const inMine = (id) => client && client.c && id > lo() && id < lo() + ID_BLOCK;
  /** New lines number from this client's range (cc-ifc gives a new line maxId + 1). */
  function claimIds() {
    const f = hooked;
    if (!f || !client || !client.c) return;
    let m = lo();
    for (const id of f.newIds ? f.newIds() : []) if (inMine(id) && id > m) m = id;
    myMax = Math.max(myMax, m);
    f.trueMax = Math.max(f.trueMax || 0, f.maxId);
    f.maxId = myMax;
  }
  function findDerived(f) {
    // the sentinel is cc-ifc's step.js export; read it off any line that has one, else keep a stand-in that never matches
    try { for (const id of f.ids()) { const p = f.params(id); if (Array.isArray(p)) { const d = p.find((x) => x && typeof x === 'object' && x.derived === true && Object.isFrozen(x)); if (d) return d; } } } catch { /* a complex line */ }
    return Object.freeze({ derived: true });
  }

  // ---- an edit of ours: open it, then send it when the editor records it ---------------------------------------------
  function begin() { if (!step) step = { prev: new Map(), order: [], view: privacy() }; }
  function end(label) {
    const s = step; step = null;
    const f = file();
    if (!s || !f || !client || !s.order.length) return;
    const ops = [], inv = [];
    const hb = s.view, ha = privacy();   // MW.1639: compared as the others see it, before and after
    const flipped = [...hb.hidden].filter((id) => !ha.hidden.has(id)).concat([...ha.hidden].filter((id) => !hb.hidden.has(id)));
    let ours = flipped.length > 0;
    for (const id of new Set([...s.order, ...flipped, ...listing(f, new Set(flipped)), ...[hb.dates, ha.dates].filter((x) => x !== null)])) {
      const now = f.has(id) && f.type(id) ? { t: f.type(id), p: f.params(id) } : null;
      const was = s.prev.has(id) ? s.prev.get(id) : now;
      if (hb.hidden.has(id) || ha.hidden.has(id)) ours = true;
      const seenBefore = was && !hb.hidden.has(id) ? { t: was.t, p: shown(hb, id, was.p) } : null;
      const seenNow = now && !ha.hidden.has(id) ? { t: now.t, p: shown(ha, id, now.p) } : null;
      if (!seenBefore && !seenNow) continue;
      if (seenBefore && seenNow && seenBefore.t === seenNow.t && JSON.stringify(enc(seenBefore.p)) === JSON.stringify(enc(seenNow.p))) continue;
      ops.push(seenNow ? { o: 'line', id, t: seenNow.t, p: enc(seenNow.p), ...(seenBefore ? {} : { n: 1 }) } : { o: 'gone', id });
      inv.push(seenBefore ? { o: 'line', id, t: seenBefore.t, p: enc(seenBefore.p), ...(seenNow ? {} : { n: 1 }) } : { o: 'gone', id });
    }
    const mark = { o: 'g', g: 's' + (++g) };
    if (ours) skip.add(mark.g);
    if (!reverting && (ours || ops.length)) {
      history.push(ours ? { label: label || '', lines: s.order.map((id) => [id, s.prev.get(id), f.has(id) && f.type(id) ? { t: f.type(id), p: clone(f.params(id)) } : null]) } : null);
      future = [];
    }
    if (!ops.length) return;
    client.localChange({ label: label || '', ops: [mark, ...ops], inverse: [mark, ...inv.reverse()] });
  }

  /** MW.1639: puts this window's own private step back (or again), then tells the others what that changed for them. */
  function revert(entry, back) {
    const f = file();
    if (!f) return false;
    reverting = true;
    begin();
    try {
      for (const [id, prev, after] of back ? [...entry.lines].reverse() : entry.lines) {
        const from = back ? after : prev, to = back ? prev : after, here = f.has(id) && !!f.type(id);
        if (!to) { if (here) f.remove(id); continue; }
        if (!from || !here) { f.set(id, to.t, clone(to.p)); continue; }
        const cur = f.params(id);
        f.set(id, to.t, to.p.map((x, i) => {
          if (!Array.isArray(x) || !Array.isArray(cur[i]) || !Array.isArray(from.p[i])) return clone(x);
          const key = (y) => JSON.stringify(enc(y)), was = new Set(from.p[i].map(key)), will = new Set(x.map(key));
          const out = cur[i].filter((y) => !was.has(key(y)) || will.has(key(y))), have = new Set(out.map(key));   // what others added stays
          return [...out, ...x.filter((y) => !was.has(key(y)) && !have.has(key(y)))].map(clone);
        }));
      }
    } finally { end(entry.label); reverting = false; }
    const e = ed();
    e?.reindex?.();
    try { e?.api.dirty?.(e.mid); } catch { /* web-ifc */ }
    queueRefresh(true);
    return true;
  }
  /** → true when the step to take back (again) was a private one and is done here; false: the session's own undo / redo. */
  function localStep(back) {
    const from = back ? history : future, to = back ? future : history;
    if (!from.length) return false;
    const entry = from.pop();
    to.push(entry);
    if (entry) return revert(entry, back);
    if (skip.size) for (const k of ['undoStack', 'redoStack']) if (client?.[k]) client[k] = client[k].filter((x) => !skip.has(x.ops?.[0]?.g));
    return false;
  }

  // ---- someone else's lines --------------------------------------------------------------------------------------------
  function applyOps(ops) {
    const f = file();
    if (!f || waiting) { buffer.push(ops); return; }
    const v = privacy();   // MW.1639
    applying = true;
    let geometry = false;
    try {
      for (const op of ops) {
        if (v.hidden.has(op.id)) continue;   // a line this window keeps to itself is never written or removed from outside
        if (op.o === 'line') {
          const p = merged(f, v, op.id, dec(op.p));
          if (!geometry) geometry = needsGeometry(f, op.id, op.t, p);
          f.set(op.id, op.t, p);
        } else if (op.o === 'gone') {
          const rest = remainder(f, v, op.id);
          if (rest) f.set(op.id, f.type(op.id), rest); else f.remove(op.id);
          geometry = true;
        }
      }
    } finally {
      applying = false;
      f.trueMax = Math.max(f.trueMax || 0, f.maxId);
      if (client && client.c) f.maxId = Math.max(myMax, lo());
    }
    const e = ed();
    if (e) { e.reindex?.(); try { e.api.dirty?.(e.mid); } catch { /* web-ifc */ } }
    queueRefresh(geometry);
  }
  function needsGeometry(f, id, type, p) {
    if (!f.has(id)) return !PROP_TYPES.test(type);
    if (PROP_TYPES.test(type)) return false;
    const old = f.params(id);
    if (f.type(id) !== type || !Array.isArray(old) || old.length !== p.length) return true;
    for (let i = 0; i < p.length; i++) if (!ATTR_AT.has(i) && JSON.stringify(enc(old[i])) !== JSON.stringify(enc(p[i]))) return true;
    return false;
  }
  function queueRefresh(geometry) {
    const first = refreshKind === null;
    refreshKind = refreshKind || (geometry ? 'geometry' : 'props');
    if (geometry) refreshKind = 'geometry';
    if (first) Promise.resolve().then(() => { const k = refreshKind; refreshKind = null; opts.refresh?.(k === 'geometry'); });
  }
  function invertOp(op) {
    const f = file();
    if (!f) return null;
    if (op.o === 'g') return op;
    if (op.o !== 'line' && op.o !== 'gone') return null;
    // a removal comes back as a line created again (n); a rewrite as the line it was
    const v = privacy();
    return f.has(op.id) && f.type(op.id) && !v.hidden.has(op.id) ? { o: 'line', id: op.id, t: f.type(op.id), p: enc(clone(shown(v, op.id, f.params(op.id)))), ...(op.o === 'gone' ? { n: 1 } : {}) } : { o: 'gone', id: op.id };
  }

  function touched(ops) {
    const out = [], seen = new Set();
    for (const op of ops) {
      const k = 'e:' + op.id;
      if (op.o === 'line') { const x = op.n ? { k, m: 'c' } : { k, m: 'p', f: 'line' }; const key = k + x.m; if (!seen.has(key)) { seen.add(key); out.push(x); } }
      else if (op.o === 'gone') { const key = k + 'd'; if (!seen.has(key)) { seen.add(key); out.push({ k, m: 'd' }); } }
    }
    return out;
  }

  /** The host's checks: every line an edit writes points only at lines that exist once it is applied. */
  function validate(ops) {
    const f = file();
    if (!f) return null;
    const born = new Set(ops.filter((o) => o.o === 'line').map((o) => o.id)), gone = new Set(ops.filter((o) => o.o === 'gone').map((o) => o.id));
    const refs = (v, out) => { if (Array.isArray(v)) v.forEach((x) => refs(x, out)); else if (v && typeof v === 'object' && 'ref' in v) out.push(v.ref); return out; };
    for (const op of ops) {
      if (op.o !== 'line') continue;
      if (typeof op.t !== 'string' || !/^IFC[A-Z0-9]+$/.test(op.t) || !Array.isArray(op.p) || !f.schema.entity(op.t)) return 'invalid';
      for (const r of refs(op.p, [])) if (gone.has(r) || (!born.has(r) && !f.has(r))) return 'invalid';
    }
    return null;
  }

  const live = {
    app: 'bimcraft', schema: SCHEMA,
    get client() { return client; },
    onLocalChange(cb) { live.report = cb; },
    // presence (0.6 LC.19, session lc-model): only design review in a headset (xr/xr-session.js) sends any — heads, hands and
    // pointers of the people in VR; the client keeps the newest of each peer and hands them here
    others: new Map(),
    drawPresence(peers) { live.others = new Map(peers); },
    // merged: the shared layer's pointer (sp, cur, sel) and the headset's `xr` travel in one presence (0.9 SU.1112)
    setPresence(p) { client?.setPresence({ ...(client.lastPresence || {}), ...p }); },
    peers() { return live.others; },
    nameOf(c) { const p = client && client.peers && client.peers.get(c); return (p && p.name) || t('live.someone'); },
    apply(ops) { applyOps(ops); },
    invert(ops) { const out = []; for (let i = ops.length - 1; i >= 0; i--) { const r = invertOp(ops[i]); if (r) out.push(r); } const gi = out.findIndex((o) => o.o === 'g'); if (gi > 0) out.unshift(out.splice(gi, 1)[0]); return out; },
    touched, validate,
    /** EG.41 (studio_PART_2; bim_PART_3): where a step landed — the storey it is on is the "sheet" (its Name), the IFC classes of the elements it writes are
     *  the `tags` (so a discipline can be held to walls or pipes). Containment is read from the file, or from the step's own IfcRelContainedInSpatialStructure
     *  lines when the elements are new. No box: the IFC lines carry no plan extent here. null = nothing in the step is an element, or the file is not open. */
    where(ops) {
      const f = file();
      if (!f || !Array.isArray(ops)) return null;
      const REL = 'IFCRELCONTAINEDINSPATIALSTRUCTURE';
      const home = new Map();   // element id → storey id (file first, then the step's own relations)
      try { for (const [el, rels] of f.inverse(REL, 'RelatedElements')) for (const r of rels) { const st = f.attr(r, 'RelatingStructure'); if (st && st.ref) home.set(el, st.ref); } } catch { /* a file without the relation */ }
      for (const op of ops) {
        if (!op || op.o !== 'line' || op.t !== REL || !Array.isArray(op.p)) continue;
        const to = op.p[5], list = op.p[4];
        if (to && to.ref && Array.isArray(list)) for (const r of list) if (r && r.ref) home.set(r.ref, to.ref);
      }
      let sheet, tags = new Set(), any = false;
      const nameOf = (id) => { try { const n = f.has(id) ? f.attr(id, 'Name') : null; return typeof n === 'string' ? n : String(id); } catch { return String(id); } };
      for (const op of ops) {
        if (!op || (op.o !== 'line' && op.o !== 'gone')) continue;
        const type = op.o === 'line' ? op.t : (f.has(op.id) ? f.type(op.id) : null);
        let element = false;
        try { element = !!type && f.schema.isA(type, 'IFCPRODUCT'); } catch { element = false; }
        if (!element) continue;
        any = true;
        tags.add(type);
        const st = home.get(op.id);
        if (st !== undefined) { const name = nameOf(st); if (sheet === undefined) sheet = name; else if (sheet !== name) sheet = '\u0000mixed'; }
      }
      if (!any) return null;
      return { sheet, box: null, tags: [...tags].slice(0, 8) };
    },
    snapshot() {
      const e = ed(), v = privacy();
      let bytes = e.save();
      // MW.1639: a model with a party list is sent without any private note (and without the earlier copies kept in it)
      if (v.parties.length) bytes = copyFor({ WebIFC: e.W, api: e.api }, bytes, '', { schedules: v.allOnly ? 'everyone' : 'all' }).bytes;
      return pack({ v: SCHEMA, name: opts.name?.() || 'model.ifc', bytes });
    },
    localStep,
    load(bytes) {
      const s = unpack(bytes);
      if (!s || s.v !== SCHEMA || !(s.bytes instanceof Uint8Array)) throw new Error('live snapshot: unknown format');   // i18n-ignore (protocol)
      waiting = true;   // the app opens it in its own time; commits until then wait in the queue
      opts.open(s.bytes, s.name || 'model.ifc');
    },
    /** The app is about to reload its model from editor.save(): others' edits wait until it is open again. */
    reloading() { waiting = true; unhook(); },
    /** …and it is open: hook the new file, then let the waiting edits in. */
    loaded() {
      waiting = false;
      hook(file());
      live.onLoaded?.();   // watchEditor: the (new) editor gets its hooks before anyone can edit
      const q = buffer; buffer = [];
      for (const ops of q) applyOps(ops);
    },
    /** IfcEditor.record (one finished edit): what our writes did goes out. */
    recorded(label) { end(label); },
    begin,
    get busy() { return waiting; },
    hash() { const f = file(); if (!f) return ''; const v = privacy(), lines = []; for (const id of f.ids()) if (!v.hidden.has(id)) lines.push(id + '=' + f.type(id) + JSON.stringify(enc(shown(v, id, f.params(id))))); return lines.sort().join('\n'); },
    bind(c) {
      client = c; history = []; future = []; skip.clear();
      c.on('welcome', () => claimIds());
      hook(file());
      return live;
    },
    unbind() { const f = hooked; unhook(); if (f && f.trueMax) f.maxId = Math.max(f.maxId, f.trueMax); client = null; step = null; buffer = []; },
  };
  return live;
}

/**
 * Hooks on the app's IfcEditor while live: every recorded change goes out; undo / redo are per person. `editor` is read
 * each time (BimCraft makes a new editor for each model it opens). Returns the function that removes the hooks.
 */
export function watchEditor(getEditor, a, client) {
  let wrapped = null;
  const wrap = () => {
    const e = getEditor();
    if (!e || e === wrapped) return e;
    unwrap();
    const orig = { record: e.record, undo: e.undo, redo: e.redo, setAttribute: e.setAttribute, setProperty: e.setProperty, placeItem: e.placeItem, placeLike: e.placeLike, swapItem: e.swapItem, removeElements: e.removeElements, pasteElements: e.pasteElements, modelChange: e.modelChange };
    // an edit opens before its first write, and goes out when the editor records it
    for (const k of ['setAttribute', 'setProperty', 'placeItem', 'placeLike', 'swapItem', 'removeElements', 'pasteElements', 'modelChange']) {
      e[k] = function (...args) { const rec = args[args.length - 1]; if (!(rec && typeof rec === 'object' && rec.record === false)) a.begin(); return orig[k].apply(e, args); };
    }
    e.record = function (c) { const r = orig.record.call(e, c); a.recorded(c && (c.label || (c.kind === 'attr' ? c.attr : c.propName) || c.kind)); return r; };
    const top = (st) => (st.length ? st[st.length - 1].label || '' : '');
    e.undo = () => { if (a.localStep(true)) return { kind: 'live', label: '', journal: [] }; const l = top(client.undoStack); return client.undo() ? { kind: 'live', label: l, journal: [] } : null; };
    e.redo = () => { if (a.localStep(false)) return { kind: 'live', label: '', journal: [] }; const l = top(client.redoStack); return client.redo() ? { kind: 'live', label: l, journal: [] } : null; };
    e.__live = orig;
    wrapped = e;
    return e;
  };
  const unwrap = () => { if (wrapped && wrapped.__live) { Object.assign(wrapped, wrapped.__live); for (const k of Object.keys(wrapped.__live)) delete wrapped[k]; delete wrapped.__live; } wrapped = null; };
  wrap();
  a.onLoaded = wrap;
  const timer = setInterval(wrap, 500);   // a new model opened some other way: its editor gets the hooks
  return { wrap, stop: () => { clearInterval(timer); a.onLoaded = null; unwrap(); } };
}

/** MW.1599: the walking figures of the session, loaded in the page only (they draw with three.js). → the function that takes them away. */
function walkFigures(client, app) {
  let off = null, gone = false;
  import('./walk-figures.js').then((m) => { if (!gone) off = m.mountWalkFigures(client, app); }, (e) => console.error(e));   // i18n-ignore
  return () => { gone = true; off?.(); };
}

/** MW.1600: vehicles driven in the session, loaded in the page only. → the function that takes them away. */
function driveLive(client, app) {
  let off = null, gone = false;
  import('./walk-drive.js').then((m) => { if (!gone) off = m.mountDriveLive(client, app); }, (e) => console.error(e));   // i18n-ignore
  return () => { gone = true; off?.(); };
}

/** Studio's entry point: the adapter for the IFC model open in this window (window.bimcraftLive), or null. */
export function createLiveAdapter({ host } = {}) {
  const app = globalThis.bimcraftLive;
  if (!app) return null;
  // pinned to the model the session shares: activating another model of the scene changes app.editor, not this one
  let pinned = null;
  const editor = () => pinned || (pinned = app.editor || null);
  const a = createLive({ editor, open: (bytes, name) => { pinned = null; return app.open(bytes, name); }, refresh: (geometry) => app.refresh(geometry), name: () => app.name });
  if (app.editor && !(app.editor.api && typeof app.editor.api.file === 'function')) return null;   // web-ifc (old builds): no line-level access
  const lv = host && host.live;
  if (lv && lv.on) {
    let w = null, offs = [];
    const say = (m) => { try { app.status && app.status(m); } catch { /* no status bar */ } };
    const off = lv.on((c) => {
      if (c && c.adapter === a) {
        a.bind(c); w = watchEditor(editor, a, c);
        app.live = a;
        offs = [
          attachPresence(c, a, presenceView(app), { t }),
          walkFigures(c, app),   // MW.1599: the walking people as figures
          driveLive(c, app),     // MW.1600: the vehicles others drive
          c.on('refused', (r) => say(t(r.reason === 'locked' ? 'live.refused.locked' : r.reason === 'role' ? 'live.refused.role' : 'live.refused', { what: r.label || '', name: r.byName || t('live.someone') }))),
          c.on('undo-skipped', (r) => say(t('live.undo_skipped', { what: r.label || '', name: r.byName || t('live.someone') }))),
          c.on('ended', () => say(t('live.ended'))),
          c.on('status', ({ status, first }) => {
      // a drop that heals within a moment (or the socket closing as the host ends) is not worth a message
      if (status === 'live') { if (first !== false || c.toldDrop) say(t('live.status.live') + ' ' + tw('party.live.note')); c.toldDrop = false; }
      else if (status === 'reconnecting') setTimeout(() => { if (c.status === 'reconnecting') { c.toldDrop = true; say(t('live.status.reconnecting')); } }, 1500);
      else if (status === 'waiting') say(t('live.status.waiting'));
    }),
        ];
      } else if (!c && a.client) { offs.forEach((f) => f()); if (w) w.stop(); a.unbind(); app.live = null; off(); }
    });
  }
  return a;
}

/**
 * Where BimCraft's pointer is and where others' go (0.9 SU.1112, live-presence.js): the 3D viewer's world, the point on
 * the element under the pointer (else the plane through the view's centre); each selected element as its own box.
 * `app.viewer` is the Viewer3D (bimcraft.js hands it to window.bimcraftLive); no viewer yet = nothing to draw on.
 */
export function presenceView(app) {
  const v = () => app.viewer;
  let cache = { k: '', boxes: [] };
  const tv = threeView({
    camera: () => v() && v().camera,
    target: () => { const c = v() && v().controls && v().controls.target; return c ? [c.x, c.y, c.z] : null; },
    hit: (x, y) => {
      const view = v();
      if (!view || !view.hitAt || !view.canvas) return null;
      const r = view.canvas.getBoundingClientRect(), h = view.hitAt(r.left + x, r.top + y);
      return h && Array.isArray(h.point) ? h.point : null;
    },
  });
  return {
    get el() { return v() && v().canvas; },
    figure: (c) => !!app.figures?.has(c) || !!app.drive?.has(c),   // MW.1600: a driver sits in their vehicle   // MW.1599: a walking person is a figure, not a camera mark
    toModel: tv.toModel, toScreen: tv.toScreen,
    ...threeFollow({ camera: () => v() && v().camera, controls: () => v() && v().controls, scale: 1, render: () => { const x = v(); if (x && x.render) x.render(); } }),   // 0.9 ED.1
    selection: () => {
      const view = v();
      if (!view || !view.selection || !view.selection.size || !view.keyBoundsMap) return [];
      const keys = [...view.selection].slice(0, 64), k = keys.join() + '|' + (view.meshes ? view.meshes.length : 0) + '|' + ((app.live && app.live.client && app.live.client.q) || 0);
      if (k !== cache.k) cache = { k, boxes: [...view.keyBoundsMap(keys).values()].map((b) => [...b.min, ...b.max]) };   // one pass over the batches per change
      return cache.boxes;
    },
    // plan alone keeps the 3D canvas laid out but invisible: nobody looks through it, so no camera and no pointers (MW.210)
    hidden: () => { const c = v() && v().canvas; return !c || !c.isConnected || c.offsetParent === null || !!(c.closest && c.closest('.is-plan-only')); },
  };
}

/** A browser opening a link with #live=<code> (a page a host serves on the LAN) or ?live=<ROOM>#<secret> joins. */
export async function joinFromPage(app, fileHost, w = globalThis) {
  return joinPageInvite(app, fileHost, w, createLiveAdapter, () => t('live.guest'));
}
