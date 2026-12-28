/* SPDX-License-Identifier: Apache-2.0 */
/**
 * embed-mode.js: BimCraft inside a frame of another web page (MW.1214; /lab/bimcraft?embed=view). A DOM-free core (the address, the
 * allowed lists, the message listener) and a small mount.
 *
 *   view  the model to look at: orbit, pan, zoom, Fit, Levels, saved Views, Hide, Isolate, Show all, Section, Measure and a card for
 *         the picked element. Anything that would change the model is refused in one place (IfcEditor, every method that is not in
 *         EDITOR_READS), then keys, drop, paste and assistant tools that are not marked read. Nothing is kept for recovery.
 *
 * An address that holds the model itself (`#m1=`, share-link.js, MW.1680) is look-only in a top window too: the same refusals, the same
 * bar with Walk and Save a copy, assistants off, and no talking to a page unless it is framed. Nothing is fetched and nothing sent.
 *
 * `?embed=edit` is not built for models: the address is read as if it had no `embed`.
 *
 * The `message` listener exists only in a frame in look mode. It answers only the frame's parent window, only from an allowed origin
 * (the frame's own, or one in the page's `cc-embed` list), always names that one origin when it posts, and never answers a message from
 * anywhere else, not even with an error. Nothing from a message is put into HTML or into location; `open { url }` takes the same fetch
 * rules as `src` (credentials omitted, http and https, size capped).
 */
import * as P from './embed-protocol.js';
import { tw, EMBED_EDIT_WORDS } from './embed-edit-words.js';
import * as S from './share-link.js';
import './share-words.js';
import { stampedIfc } from './checksum/notice.js';

/** The IfcEditor members that read the model (`placer` hands out the reader of placements the view itself uses). EVERY OTHER method is refused in look mode, so a new editing method can never be missed. */
export const EDITOR_READS = Object.freeze(['constructor', 'markSaved', 'assertOpen', 'placer', 'snapshot', 'save', 'reindex', 'now', 'typedValue', 'index']);
/** Assistant tool groups a connected assistant keeps in look mode. */
export const TOOL_GROUPS = Object.freeze(['read']);
/** Plain keys that only look: the app's own Fit, Hide, Isolate, See-through, Section, Measure, and moving about. */
export const LOOK_KEYS = Object.freeze(['tab', 'escape', 'enter', ' ', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'home', 'end', 'pageup', 'pagedown', '+', '-', '=', 'shift', 'control', 'alt', 'meta', 'f', 'h', 'i', 't', 'x', 'm']);
/** More keys while walking a model opened from its own link. */
export const WALK_KEYS = Object.freeze(['w', 'a', 's', 'd', 'q', 'e']);
/** With Ctrl or Cmd: the browser's own keys that change nothing here. */
export const LOOK_CTRL_KEYS = Object.freeze(['c', 'a', 'r', 'f', '+', '-', '=', '0', 'shift', 'control', 'alt', 'meta']);

/**
 * What the address asks for. mode is null unless embed is `view` or `edit` (`1` is the Studio panel's and is never a frame mode).
 * canEdit: the address allows editing (embed=edit, or embed=view&allow=edit). download=1: a looking frame may hand the model out.
 * drop=1: the person may open a file of their own in an editing frame.
 */
export function readAddress(search) {
  const q = new URLSearchParams(String(search || ''));
  const e = q.get('embed');
  const mode = e === 'view' || e === 'edit' ? e : null;
  const src = q.get('src') || '';
  return {
    mode, canEdit: mode === 'edit' || (mode === 'view' && q.get('allow') === 'edit'), download: !!mode && q.get('download') === '1', drop: !!mode && q.get('drop') === '1',
    src: mode && src.length <= 2048 ? src : '', name: mode ? (q.get('name') || '').slice(0, P.MAX_NAME) : '', view: mode ? (q.get('view') || '').slice(0, P.MAX_VIEW_NAME) : '',
  };
}

/** Was this window started by an address that holds the model (#m1=, MW.1680; a later key counts too, to say it cannot be read)? */
export const isLinkWindow = (win = globalThis.window) => S.linkKind(win?.location?.hash) !== null;

/** The frame mode this window was started in: 'view', 'edit', or null (a top window, or no frame mode in the address). A link window is 'view' wherever it is. */
export function frameMode(win = globalThis.window) {
  if (!win?.location) return null;
  if (isLinkWindow(win)) return 'view';   // a link with the model is for looking, whatever else the address says
  let framed = true;
  try { framed = win.parent !== win; } catch { framed = true; }
  return framed ? readAddress(win.location.search).mode : null;
}
/** Asked while the app starts: a frame started to look, one started to edit, or either (what is off in every frame). */
export const isLookFrame = (win = globalThis.window) => frameMode(win) === 'view';
export const isEditFrame = (win = globalThis.window) => frameMode(win) === 'edit';
export const isFrame = (win = globalThis.window) => !!frameMode(win);

/** The file name an address shows: its last path piece, decoded, with no folder; '' when there is none. */
export function nameFromUrl(u) {
  try { const p = new URL(u, 'http://x.invalid/').pathname.split('/').filter(Boolean).pop() || ''; return decodeURIComponent(p).replace(/[\\/]/g, '').slice(0, P.MAX_NAME); } catch { return ''; }
}

/** Does this key only look? `e` is a keydown; `typing` = the focus is in a box of the frame's own section or measure bar. */
export function lookKey(e, typing = false, walking = false) {
  const k = String(e?.key || '').toLowerCase();
  if (/^f\d{1,2}$/.test(k)) return true;
  if (e.ctrlKey || e.metaKey) return LOOK_CTRL_KEYS.includes(k);
  if (typing) return true;
  return LOOK_KEYS.includes(k) || (walking && WALK_KEYS.includes(k));
}

/** Could these first bytes be a building model? Drawings and plain text are not; an IFC is STEP text, and a zipped one starts `PK`. */
export function looksLikeModel(name, head) {
  const n = String(name || '').toLowerCase(), h = String(head || '').replace(/^\uFEFF/, '').trimStart();
  if (/\.(dwg|dxf|rvt|rfa|rte|rft)$/.test(n) || h.startsWith('AC10')) return false;
  if (/\.ifc$/.test(n)) return h.startsWith('ISO-10303-21');
  return true;
}

/** Refuse every method of `proto` that is not in `reads` while `looking()` says so: `refuse()` is told, then the call throws. → the guarded names. */
export function guardEditor(proto, refuse, reads = EDITOR_READS, looking = () => true) {
  const refused = [];
  for (const name of Object.getOwnPropertyNames(proto)) {
    const d = Object.getOwnPropertyDescriptor(proto, name);
    if (reads.includes(name) || typeof d.value !== 'function') continue;
    const real = d.value;
    proto[name] = function (...args) { if (!looking()) return real.apply(this, args); throw Object.assign(new Error(refuse()), { userFacing: true, code: 'refused' }); };
    refused.push(name);
  }
  return refused;
}

/**
 * The frame's side of the conversation. `o`: { win, parent, own, allowed, state: { mode, canEdit, download }, version, post(msg, origin, transfer), handlers, referrerOrigin }.
 * handlers[type](message) → fields of the answer (`_type` names it, `_transfer` lists buffers to hand over; else `ack`); a thrown { code, message } becomes `error`.
 * A page is answered in the protocol version it speaks. → { connected(), send(type, fields, transfer), destroy() }.
 */
export function createFrameSide(o) {
  let peer = '';            // the one origin we post to (set by a valid message or an allowed referrer)
  let readySent = false;
  const state = o.state || { mode: 'view' };
  let spoken = state.canEdit ? P.VERSION : 1;   // a look-only address says `ready` as it always did, so an older page hears it
  const origins = P.cleanOrigins(o.allowed);
  const sendTo = (origin, type, fields, id, transfer, v = spoken) => { if (!origin) return; o.post(P.make(type, fields, id, v), origin, transfer); };
  const sendReady = (origin) => { if (readySent || !origin) return; readySent = true; peer = origin; sendTo(origin, 'ready', { mode: state.mode, canEdit: !!state.canEdit, app: 'bimcraft', version: o.version || '', protocol: P.NAME, versions: P.VERSIONS }, null); };
  let queue = Promise.resolve();   // one at a time, in the order they came: a `select` sent right after `open` sees the new model
  async function handle(ev, m) {
    const id = m.id ?? null;
    try {
      const h = Object.prototype.hasOwnProperty.call(o.handlers, m.type) ? o.handlers[m.type] : null;
      if (!h) { sendTo(ev.origin, 'error', { code: 'unknown', message: 'unknown type', of: m.type }, id); return; }   // i18n-ignore: the protocol's answer to the outer page
      const out = await h(m);
      if (out === null) return;
      const { _type, _transfer, ...rest } = out || {};
      sendTo(ev.origin, _type || 'ack', { of: m.type, ...rest }, id, _transfer);
    } catch (err) {
      sendTo(ev.origin, 'error', { code: P.ERROR_CODES.includes(err?.code) ? err.code : 'bad', message: String(err?.message || err).slice(0, 300), of: m.type }, id);
    }
  }
  function onMessage(ev) {
    if (!ev || ev.source !== o.parent) return;                       // only the page that holds this frame
    if (!P.checkOrigin(ev.origin, origins, o.own)) return;           // a wrong origin gets no answer at all, not even an error
    const m = ev.data;
    if (!P.isEnvelope(m)) return;                                    // not ours: ignored
    const check = P.checkPageMessage(m, { mode: state.mode, download: state.download });
    if (!check.ok) { sendTo(ev.origin, 'error', { code: check.code, message: check.message, ...(check.versions ? { versions: check.versions } : {}), of: String(m.type).slice(0, 40) }, m.id ?? null, undefined, P.VERSIONS.includes(m.v) ? m.v : spoken); return; }
    peer = ev.origin;
    spoken = m.v;
    if (m.type === 'hello') { readySent = false; sendReady(ev.origin); return; }
    // the answer to a save must not wait behind a request that is itself waiting for the person
    if (m.type === 'saved') return handle(ev, m);
    queue = queue.then(() => handle(ev, m));
    return queue;
  }
  o.win.addEventListener('message', onMessage);
  // `ready` goes to the parent when the page that framed us is one we may speak to; else it waits for the first valid `hello`
  const ref = o.referrerOrigin || '';
  if (ref && P.checkOrigin(ref, origins, o.own)) sendReady(ref);
  return {
    connected: () => !!peer,
    send(type, fields = {}, transfer) { sendTo(peer, type, fields, null, transfer); },
    destroy() { o.win.removeEventListener('message', onMessage); },
  };
}

/**
 * The save hand-back: the model's bytes go to the page, the page answers `saved { n }`. → { give(file) → Promise<boolean>, saved(m), pending() }.
 * `file`: { name, format, bytes: ArrayBuffer }. Resolves false when the page says no, or does not answer in time.
 */
export function createSaveHandBack({ send, connected, timeout = P.REQUEST_TIMEOUT_MS, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let n = 0;
  const waiting = new Map();
  return {
    give({ name, format, bytes }) {
      if (!connected()) return Promise.resolve(false);
      const no = ++n, size = bytes.byteLength;
      return new Promise((resolve) => {
        const timer = setTimer(() => { waiting.delete(no); resolve(false); }, timeout);
        waiting.set(no, (ok) => { clearTimer(timer); waiting.delete(no); resolve(ok); });
        send('save', { n: no, name: String(name).slice(0, P.MAX_NAME), format, size, bytes }, [bytes]);
      });
    },
    saved(m) { const done = waiting.get(m.n); if (done) done(m.ok !== false); return !!done; },
    pending: () => waiting.size,
  };
}

/** The format a file name stands for ('ifc', 'ifcxml', or its ending). */
export const formatOfName = (name) => (/\.([a-z0-9]{1,12})$/i.exec(String(name || ''))?.[1] || 'ifc').toLowerCase();
/** The name a handed-over file gets: the opened file's own name, without the "(edited)" a download would add. */
export const handedName = (name) => String(name || 'model.ifc').replace(/ \(edited\)(?=\.[^.]+$)/, '');   // i18n-ignore: a file name
/** A file the person could open as a model or drawing: what an editing frame takes from the computer only with drop=1. */
export const isModelFileName = (name) => /\.(ifc|ifczip|ifcxml|ifcjson|ifcx|rvt|rfa|rte|rft|dwg|dxf|step|stp|obj|sqlite3?|db|h5|hdf5|sh3d|gbxml|citygml|gml|rvm|pln|ccbundle|zip)$/i.test(String(name || ''));

/** Fetch a model for `src` / `open { url }`: the visitor's browser, no cookies, http and https only, capped. → File. Throws { code, message }. */
export async function fetchModel(url, { name = '', fetchFn = globalThis.fetch, max = P.MAX_BYTES, base = globalThis.location?.href } = {}) {
  let u;
  try { u = new URL(String(url), base); } catch { throw Object.assign(new Error('not an address'), { code: 'bad' }); }   // i18n-ignore: the protocol's answer to the outer page
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw Object.assign(new Error('only http and https addresses'), { code: 'bad' });   // i18n-ignore: the protocol's answer to the outer page
  let res;
  try { res = await fetchFn(u.href, { credentials: 'omit', redirect: 'follow', referrerPolicy: 'no-referrer' }); } catch (err) { throw Object.assign(new Error('the file could not be fetched (' + (err?.message || 'network') + ')'), { code: 'fetch' }); }   // i18n-ignore: the protocol's answer to the outer page
  if (!res.ok) throw Object.assign(new Error('the file could not be fetched (' + res.status + ')'), { code: 'fetch' });   // i18n-ignore: the protocol's answer to the outer page
  const len = Number(res.headers?.get?.('content-length') || 0);
  if (len > max) throw Object.assign(new Error('the file is too big'), { code: 'toobig' });   // i18n-ignore: the protocol's answer to the outer page
  const buf = await res.arrayBuffer();
  if (buf.byteLength > max) throw Object.assign(new Error('the file is too big'), { code: 'toobig' });   // i18n-ignore: the protocol's answer to the outer page
  let nm = name || nameFromUrl(u.href) || 'model';
  if (!nm.includes('.')) nm += '.ifc';
  return new File([buf], nm);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The mount (DOM): called once by bimcraft.js at the end of init(), only in a frame.

/**
 * The classes the stylesheet and the app key on, set at once so the wrong interface never shows: embed-frame (any frame mode: nothing from
 * outside the frame, nothing kept), embed-can-edit, embed-may-open, and embed-look or embed-edit (the mode now). In a frame what would be
 * written to this browser's storage is kept for this visit only.
 */
export function markFrame(win = globalThis.window) {
  watchLinkAddress(win);
  const mode = frameMode(win);
  if (!mode) return false;
  const a = readAddress(win.location.search), cl = win.document.body.classList;
  cl.add('embed-frame', mode === 'view' ? 'embed-look' : 'embed-edit');
  if (isLinkWindow(win)) cl.add('embed-link');
  else if (a.canEdit) cl.add('embed-can-edit');
  if (a.drop) cl.add('embed-may-open');
  keepStorageForTheVisit(win);
  return true;
}

/** A link pasted into a window that is already open changes only what follows '#', which loads nothing by itself: start again. */
export function watchLinkAddress(win = globalThis.window) {
  if (!win?.addEventListener || !win.location) return;
  let was = S.linkKind(win.location.hash) === null ? '' : win.location.hash;
  win.addEventListener('hashchange', () => {
    const now = S.linkKind(win.location.hash) === null ? '' : win.location.hash;
    if (now !== was) { was = now; win.location.reload(); }
  });
}

/** localStorage writes and removals stay in memory: saved layouts, recent names and settings of a frame never reach the browser's storage. */
export function keepStorageForTheVisit(win) {
  let store;
  try { store = win.localStorage; } catch { return; }
  const proto = win.Storage?.prototype;
  if (!store || !proto) return;
  const mine = new Map(), real = { get: proto.getItem, set: proto.setItem, remove: proto.removeItem };
  proto.getItem = function (k) { if (this !== store) return real.get.call(this, k); return mine.has(String(k)) ? mine.get(String(k)) : real.get.call(this, k); };
  proto.setItem = function (k, v) { if (this !== store) return real.set.call(this, k, v); mine.set(String(k), String(v)); };
  proto.removeItem = function (k) { if (this !== store) return real.remove.call(this, k); mine.set(String(k), null); };
}

/**
 * ctx: { root, ui, ST, t, open(file, name), cur(), guidOf(key), keysOfGuids(ids), frameC(), toIfcPoint, toIfcDir, fromIfcPoint, fromIfcDir,
 *        readViews, ensureViews(), afterPick(), showProps(key), showMany(), clearProps(), syncVis(), treeSync(), control, IfcEditor, fileHost, status(text, bad), endTools() }
 */
export function mountEmbed(ctx) {
  if (!isFrame()) return null;
  const { root, ui, ST, t, cur } = ctx;
  const link = isLinkWindow(window);
  const addr = link ? readAddress('?embed=view') : readAddress(location.search);   // a link ignores src, allow, drop and download
  const state = { mode: link ? 'view' : addr.mode, canEdit: addr.canEdit, download: addr.download, dirty: false, saveFormat: 'ifc' };
  const toolGroups = link ? [] : TOOL_GROUPS;   // no assistants on a model opened from its link
  const looking = () => state.mode === 'view';
  let cfg = {};
  try { cfg = JSON.parse(document.getElementById('cc-embed')?.textContent || '{}') || {}; } catch { cfg = {}; }
  const allowed = P.cleanOrigins(cfg.origins);
  const $ = (s) => root.querySelector(s);
  const el = (tag, attrs = {}, text = '') => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text) e.textContent = text; return e; };

  // ---- the bar, the card ----
  const bar = el('div', { class: 'bc-embed-bar', role: 'group', 'aria-label': t('embed.bar') });
  const nameEl = el('span', { class: 'bc-embed-name', 'data-embed-name': '' });
  const msgEl = el('span', { class: 'bc-embed-msg', 'data-embed-msg': '', role: 'status' });
  const card = el('div', { class: 'bc-embed-card', 'data-embed-card': '', role: 'region', 'aria-label': t('embed.card') });
  card.hidden = true;
  const button = (key, label, fn) => { const b = el('button', { type: 'button', ['data-embed-' + key]: '' }, t(label)); b.addEventListener('click', fn); return b; };
  const pop = (key, label, fill) => {
    const wrap = el('span', { class: 'bc-embed-pop' }), list = el('div', { class: 'bc-embed-list', ['data-embed-' + key + '-list']: '' });
    list.hidden = true;
    const b = button(key, label, () => { const open = list.hidden; closePops(); if (open) { fill(list); list.hidden = false; b.setAttribute('aria-expanded', 'true'); } });
    b.setAttribute('aria-haspopup', 'true'); b.setAttribute('aria-expanded', 'false');
    wrap.append(b, list);
    return wrap;
  };
  const closePops = () => { for (const l of bar.querySelectorAll('.bc-embed-list')) { l.hidden = true; l.previousElementSibling.setAttribute('aria-expanded', 'false'); } };
  const press = (sel) => { closePops(); $(sel)?.click(); };   // the full app's own control: one implementation

  let msgTimer = 0;
  const say = (text, sticky = false, bad = false) => { msgEl.textContent = text; clearTimeout(msgTimer); if (text && !sticky) msgTimer = setTimeout(() => { msgEl.textContent = ''; }, 6000); if (text && !looking()) ctx.status?.(text, bad); };
  const refuse = () => { say(t('embed.look.refused')); return t('embed.look.refused'); };

  // ---- the doors: all ask the mode each time, so a switch takes effect at once ----
  const refusedMethods = guardEditor(ctx.IfcEditor.prototype, refuse, EDITOR_READS, looking);
  const control = ctx.control;
  let groupsAsked = null, configure = null;
  const applyGroups = () => { if (configure && groupsAsked) configure({ groups: looking() ? groupsAsked.filter((g) => toolGroups.includes(g)) : [...groupsAsked] }); };
  if (control?.configure) {
    configure = control.configure.bind(control);
    groupsAsked = Array.isArray(control.groups) ? control.groups : null;
    control.configure = (o = {}) => {
      if (o.groups) groupsAsked = [...o.groups];
      return configure({ ...o, ...(o.groups && looking() ? { groups: o.groups.filter((g) => toolGroups.includes(g)) } : {}) });
    };
    if (looking()) { groupsAsked = groupsAsked || [...toolGroups]; applyGroups(); }
  }
  const stop = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
  const filesOf = (e) => [...(e.dataTransfer?.files || e.clipboardData?.files || [])];
  const hasFiles = (e) => !!(e.dataTransfer || e.clipboardData) && [...(e.dataTransfer || e.clipboardData).types].includes('Files');
  for (const type of ['drop', 'paste']) window.addEventListener(type, (e) => {
    if (looking()) { stop(e); refuse(); return; }
    if (!addr.drop && filesOf(e).some((f) => isModelFileName(f.name))) { stop(e); say(tw('embed.edit.no_open'), false, true); }   // a file of the person's own opens only when the page allowed it
  }, true);
  window.addEventListener('dragover', (e) => { if (!looking()) return; stop(e); if (e.dataTransfer && hasFiles(e)) e.dataTransfer.dropEffect = 'none'; }, true);
  window.addEventListener('keydown', (e) => {
    if (!looking()) {
      const k = String(e.key || '').toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'o' && !addr.drop) { stop(e); say(tw('embed.edit.no_open'), false, true); }
      return;
    }
    const typing = !!e.target?.closest?.('input, select, textarea');   // i18n-ignore: a CSS selector
    if (lookKey(e, typing, link && !!$('[data-toggle="walk"][aria-pressed="true"]'))) return;
    stop(e); refuse();
  }, true);
  // never the browser's own "save this page" (also with nothing to save): after the app has heard the key
  window.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && String(e.key || '').toLowerCase() === 's') e.preventDefault(); });
  // Open (the button, the start card, the menu) all click the one file input
  window.addEventListener('click', (e) => { if (!addr.drop && (e.target === ui.file || e.target === ui.folderInput)) { stop(e); say(tw('embed.edit.no_open'), false, true); } }, true);

  // ---- the model ----
  const model = () => (ST.mode === 'ifc' && ST.model ? cur() : null);
  const failWith = (code, message) => Object.assign(new Error(message), { code });
  const need = () => { if (!model() || !ST.viewer) throw failWith('bad', t('embed.no_model')); return model(); };
  const clip = (s) => String(s ?? '').slice(0, P.MAX_NAME);
  const line = (key) => { const e = model(); try { return e.ifc.api.GetLine(e.model.modelID, key - e.model.keyBase); } catch { return null; } };
  const classOfKey = (key) => clip(model()?.model.classOf.get(key - model().model.keyBase) || line(key)?.constructor?.name || '');
  const nameOfKey = (key) => clip(line(key)?.Name?.value || '');
  const levels = () => {
    const e = model();
    if (!e) return [];
    return [...ui.storeyList.querySelectorAll('input[data-storey]')].slice(0, P.MAX_LIST).map((box) => {
      const id = Number(box.dataset.storey);
      return { id: id >= 0 ? ctx.guidOf(e.model.keyBase + id) || '' : '', name: clip(box.parentElement.textContent), on: box.checked };
    });
  };
  const savedViews = () => { try { const ed = ST.editor; return ed ? ctx.readViews(ed.api, ed.mid).views.slice(0, P.MAX_LIST) : []; } catch { return []; } };
  const views = () => savedViews().map((v) => ({ id: clip(v.name), name: clip(v.name) }));
  let fileName = '';
  const openedInfo = () => {
    const e = model();
    return { name: clip(fileName), elements: e ? e.model.types.reduce((n, x) => n + x.count, 0) : 0, levels: levels(), views: views() };
  };

  async function openFile(file) {
    if (file.size > P.MAX_BYTES) throw failWith('toobig', t('embed.err.toobig'));
    if (!looksLikeModel(file.name, await file.slice(0, 256).text())) throw failWith('format', t('embed.err.format'));   // nothing changes
    const before = ST.model;
    say(t('embed.loading'), true);
    let why = null, asked = false;
    const watch = setInterval(() => { if (document.querySelector('dialog[open]')) asked = true; }, 100);
    try { await ctx.open(file, null); } catch (err) { why = err; } finally { clearInterval(watch); }
    if (why || ST.mode !== 'ifc' || !ST.model || ST.model === before) {
      console.warn('embed open:', why || 'no model');
      if (!why && asked) throw failWith('refused', tw('embed.err.refused'));   // a question (a unit, a large file, unsaved changes) was answered with Cancel
      throw failWith('format', t('embed.err.format'));
    }
    fileName = file.name;
    if (link) { linkFile = null; const b = bar.querySelector('[data-embed-save-copy]'); if (b) b.disabled = true; }   // Save a copy is for the link's own model
    state.dirty = false;
    nameEl.textContent = file.name;
    lastPick = '';
    card.hidden = true;
    say(looking() && ui.canvasWrap.hidden ? String(ui.status.textContent || '') : '', true);
    side.send('opened', openedInfo());
    return openedInfo();
  }

  async function goView(name) {
    need();
    if (!savedViews().some((v) => v.name === name)) throw failWith('bad', t('embed.no_view'));
    const api = await ctx.ensureViews();
    api.go(name);
    side.send('view', { view: clip(name), name: clip(name) });
  }

  // ---- ids ----
  function keysOf(ids) {
    need();
    const keys = [];
    for (const id of ids) {
      const k = ctx.keysOfGuids([id]);
      if (!k.length) throw failWith('bad', t('embed.no_id', { id: String(id).slice(0, P.MAX_ID_LEN) }));   // nothing has changed yet
      keys.push(...k);
    }
    return [...new Set(keys)];
  }
  const shown = () => { ST.viewer.applyVisibility(); ctx.syncVis(); ctx.treeSync(); };
  const select = (keys) => {
    ST.viewer.select(keys.length ? keys : null);
    ctx.afterPick();
    if (keys.length > 1) ctx.showMany(); else if (keys.length) ctx.showProps(keys[0]); else ctx.clearProps();
  };

  // ---- camera: the model's own coordinates (metres, Z up) ----
  function camera() {
    need();
    const v = ST.viewer, C = ctx.frameC(), cam = v.camera;
    return { eye: ctx.toIfcPoint(C, cam.position.toArray()), target: ctx.toIfcPoint(C, v.controls.target.toArray()), up: ctx.toIfcDir(C, cam.up.toArray()), fov: cam.fov, units: 'm', upAxis: 'z' };
  }
  function setCamera(m) {
    need();
    const v = ST.viewer, C = ctx.frameC(), cam = v.camera;
    cam.position.fromArray(ctx.fromIfcPoint(C, m.eye));
    v.controls.target.fromArray(ctx.fromIfcPoint(C, m.target));
    if (m.up && Math.hypot(...m.up) > 1e-9) cam.up.fromArray(ctx.fromIfcDir(C, m.up)).normalize();
    if (m.fov) { cam.fov = m.fov; cam.updateProjectionMatrix(); }
    v.controls.update();
    v.render();
  }

  // ---- the pick ----
  let lastPick = '';
  function picked() {
    const keys = ST.viewer && model() ? [...ST.viewer.selection] : [];
    const sig = keys.join(',');
    if (keys.length !== 1) card.hidden = true;
    if (sig === lastPick) return;
    lastPick = sig;
    const ids = keys.slice(0, P.MAX_EVENT_IDS).map((k) => ctx.guidOf(k)).filter(Boolean);
    side.send('selection', { ids, count: keys.length, class: keys.length ? classOfKey(keys[0]) : '', name: keys.length ? nameOfKey(keys[0]) : '' });
    if (keys.length === 1) fillCard();   // and again when the panel has read the element (the observer below)
  }
  /** What the properties panel shows for the one picked element (the panel's own read, ST.selInfo), as text only. */
  function fillCard() {
    const e = model(), info = ST.selInfo;
    if (!looking() || !e || !ST.viewer || ST.viewer.selection.size !== 1 || !info || e.model.keyBase + info.id !== [...ST.viewer.selection][0]) { card.hidden = true; return; }
    const p = info.p;
    const list = (rows) => {
      const dl = el('dl', { class: 'bc-dl' });
      for (const [k, v] of rows) if (v !== null && v !== undefined && v !== '') dl.append(el('dt', {}, String(k)), el('dd', {}, String(v)));
      return dl;
    };
    const close = button('card-close', 'embed.close', () => { card.hidden = true; });
    card.replaceChildren(close,
      el('p', { class: 'bc-prop-cls' }, String(p.cls || '').replace(/^Ifc/, '')),
      el('p', { class: 'bc-prop-name' }, p.name || t('prop.unnamed')),
      list([[t('prop.type'), p.typeName], [t('prop.objtype'), p.objectType], [t('prop.tag'), p.tag], [t('prop.desc'), p.description]]),
      el('p', { class: 'bc-embed-id', 'data-embed-id': '' }, p.guid ? t('prop.guid') + ': ' + p.guid : ''),
      ...(p.sets || []).map((s, i) => { const d = el('details', { class: 'bc-set' }); d.open = i < 2; d.append(el('summary', {}, String(s.name)), list(s.rows.map((r) => [r.name, r.value]))); return d; }));
    card.hidden = false;
  }
  new MutationObserver(fillCard).observe(ui.props, { childList: true, subtree: true });
  new MutationObserver(() => { const s = String(ui.status.textContent || ''); if (s && looking()) say(s); }).observe(ui.status, { childList: true, characterData: true, subtree: true });

  // ---- bar ----
  const levelsPop = pop('levels', 'embed.levels', (list) => {
    list.replaceChildren(...[...ui.storeyList.querySelectorAll('input[data-storey]')].map((real) => {
      const lab = el('label'), cb = el('input', { type: 'checkbox', 'data-embed-level': real.dataset.storey });
      cb.checked = real.checked;
      cb.addEventListener('change', () => real.click());
      lab.append(cb, document.createTextNode(' ' + real.parentElement.textContent));   // text only: a level name is data
      return lab;
    }));
  });
  const viewsPop = pop('views', 'embed.views', (list) => {
    const vs = views();
    if (!vs.length) { list.replaceChildren(el('p', {}, t('embed.views.none'))); return; }
    list.replaceChildren(...vs.map((v) => { const b = el('button', { type: 'button', 'data-embed-view': v.id }, v.name); b.addEventListener('click', () => { closePops(); goView(v.id).catch((err) => say(err.message)); }); return b; }));
  });
  bar.append(nameEl,
    button('fit', 'embed.fit', () => press('[data-toolbar] [data-view="iso"]')),
    levelsPop, viewsPop,
    button('hide', 'embed.hide', () => press('[data-vis="hide"]')),
    button('isolate', 'embed.isolate', () => press('[data-vis="isolate"]')),
    button('showall', 'embed.showall', () => press('[data-vis="all"]')),
    button('section', 'embed.section', () => press('[data-toggle="section"]')),
    button('measure', 'embed.measure', () => press('[data-toggle="measure"]')),
    msgEl);
  // ---- a model that came in the address (MW.1680): Walk, Save a copy, and what to say when the link cannot be read ----
  let linkFile = null;
  if (link) {
    const save = button('save-copy', 'share.save_copy', () => {
      if (!linkFile) return;
      const url = URL.createObjectURL(new Blob([linkFile.bytes], { type: 'application/x-step' }));
      const a = el('a', { href: url, download: linkFile.name });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      say(t('share.saved', { file: linkFile.name }));
    });
    save.disabled = true;
    bar.insertBefore(button('walk', 'walk.button', () => press('[data-toggle="walk"]')), msgEl);
    bar.insertBefore(save, msgEl);
  }
  function linkProblem(err) {
    const text = err?.code === 'cut' ? (err.need ? t('share.err.cut', { have: n0(err.have), need: n0(err.need) }) : t('share.err.cut_start'))
      : err?.code === 'version' ? t('share.err.version') : err?.code === 'toobig' ? t('share.err.toobig') : t('share.err.bad');
    const box = el('div', { class: 'bc-embed-problem', 'data-embed-problem': err?.code || 'bad', role: 'alert' });
    box.append(el('p', {}, text), button('empty', 'share.empty', () => box.remove()));
    root.append(box);
    say('', true);
  }
  const n0 = (v) => Number(v).toLocaleString(document.documentElement.lang || undefined);
  async function openFromAddress() {
    say(t('embed.loading'), true);
    try {
      const got = await S.openLink(location.hash, { before: location.href.length - location.hash.length });
      await openFile(new File([got.bytes], got.name));
      linkFile = got;
      bar.querySelector('[data-embed-save-copy]').disabled = false;
    } catch (err) {
      if (!(err instanceof S.ShareError)) console.warn('share link:', err?.message || err);   // never the address: it holds the model
      linkProblem(err);
    }
  }

  root.prepend(bar);
  root.append(card);

  // ---- the page around it ----
  const referrerOrigin = (() => {
    try { const a = location.ancestorOrigins; if (a && a.length) return a[0]; } catch { /* not there */ }
    try { return P.originOf(document.referrer); } catch { return ''; }
  })();
  const levelsAnswer = () => ({ _type: 'levels', levels: levels() });
  // ---- the mode ----
  let layoutBefore = '';
  function setMode(to) {
    if (to === state.mode) return;
    if (to === 'edit' && !state.canEdit) throw failWith('refused', tw('embed.err.look_only'));
    if (to === 'view') {
      ctx.endTools?.();   // an open tool ends before the doors close
      for (const d of document.querySelectorAll('dialog[open]')) d.close();
    }
    // a viewer shows the model in 3D: a plan or split layout is left for it, and comes back with the editor
    const layout = () => root.querySelector('[data-model-layout][aria-pressed="true"]')?.dataset.modelLayout || '';
    if (to === 'view') { layoutBefore = layout(); if (layoutBefore && layoutBefore !== '3d') press('[data-model-layout="3d"]'); }
    state.mode = to;
    applyMode();
    if (to === 'edit' && layoutBefore && layoutBefore !== '3d') press(`[data-model-layout="${layoutBefore}"]`);
  }
  function applyMode() {
    document.body.classList.toggle('embed-look', looking());
    document.body.classList.toggle('embed-edit', !looking());
    bar.hidden = !looking();
    closePops();
    card.hidden = true;
    lastPick = '';
    msgEl.textContent = '';
    applyGroups();
    window.dispatchEvent(new Event('resize'));
    requestAnimationFrame(() => { window.dispatchEvent(new Event('resize')); if (ST.viewer) ST.viewer.draw?.(true); });
  }

  // a top window opened from a link has no page around it to talk to
  const side = link && window.parent === window ? { connected: () => false, send() {}, destroy() {} } : createFrameSide({
    win: window, parent: window.parent, own: location.origin, allowed, referrerOrigin, state, version: cfg.version || '',
    post: (msg, origin, transfer) => { try { window.parent.postMessage(msg, origin, transfer && transfer.length ? transfer : undefined); } catch (err) { console.warn('embed post:', err); } },
    handlers: {
      mode: (m) => { setMode(m.to); return { mode: state.mode }; },
      get: async (m) => {
        const format = m.format || state.saveFormat;
        const bytes = await modelBytes(format);
        return { _type: 'got', format, name: withFormat(fileName || ST.ifcName || 'model.ifc', format), size: bytes.byteLength, bytes, _transfer: [bytes] };
      },
      saved: (m) => { if (!hand.saved(m)) throw failWith('bad', tw('embed.err.no_save', { n: m.n })); return null; },
      open: async (m) => {
        if (m.saveFormat) state.saveFormat = m.saveFormat;
        const file = m.bytes ? new File([m.bytes], m.name || 'model.ifc') : await fetchModel(m.url, { name: m.name }).catch(fail);
        const info = await openFile(file).catch(fail);
        return { _type: 'ack', ...info };
      },
      fit: () => { need(); press('[data-toolbar] [data-view="iso"]'); return {}; },
      levels: () => { need(); return levelsAnswer(); },
      views: () => { need(); return { _type: 'views', views: views() }; },
      view: async (m) => { await goView(m.view); return { view: m.view }; },
      camera: () => ({ _type: 'camera', ...camera() }),
      setCamera: (m) => { setCamera(m); return {}; },
      select: (m) => { const keys = keysOf(m.ids); select(keys); return { count: keys.length }; },
      hide: (m) => {
        const keys = keysOf(m.ids);
        ST.viewer.vis.hide(keys);
        if (keys.some((k) => ST.viewer.selection.has(k))) select([]);
        shown();
        return { count: keys.length };
      },
      isolate: (m) => { const keys = keysOf(m.ids); if (keys.length) { ST.viewer.vis.isolate(keys, { ghost: false }); shown(); } return { count: keys.length }; },
      showAll: () => { need(); ST.viewer.vis.showAll(); shown(); return {}; },
    },
  });
  // ---- the save hand-back (only in a frame that can edit) ----
  const hand = createSaveHandBack({ send: (type, fields, transfer) => side.send(type, fields, transfer), connected: () => side.connected() });
  const withFormat = (name, format) => handedName(name).replace(/\.[^.]+$/, '') + '.' + format;
  const capped = (bytes) => { if (bytes.byteLength > P.MAX_BYTES) throw failWith('toobig', t('embed.err.toobig')); return bytes; };
  async function toBuffer(data) {
    if (data instanceof Blob) return data.arrayBuffer();
    if (typeof data === 'string') return new TextEncoder().encode(data).buffer;
    return data instanceof ArrayBuffer ? data.slice(0) : data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
  }
  async function asFormat(buffer, format, name) {
    if (format !== 'ifcxml') return buffer;
    const { stepToIfcxml } = await import('./ifcxml-write.js');
    const x = stepToIfcxml(new Uint8Array(buffer), { name });
    const out = x.data;
    return toBuffer(out);
  }
  async function modelBytes(format) {
    need();
    const ed = ST.editor;
    if (!ed) throw failWith('bad', t('embed.no_model'));
    if (!looking()) { try { ST.placesUi?.beforeSave(); } catch (err) { console.warn('embed get:', err); } }
    const { tidyForExport } = await import('./ifc-export-tidy.js');
    return capped(await asFormat(await toBuffer(await stampedIfc(tidyForExport(ed.save()).bytes)), format, fileName));   // MW.1726
  }
  /** Where the editor's changes stand: a save answered after a later edit must not mark that edit saved. */
  const stamp = () => { const e = ST.editor; return e ? [e, e.changes.length, e.changes[e.changes.length - 1], e.unsavedSteps] : []; };
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  /** Every way a file leaves the app ends here: → { ok, how: 'downloaded', name } like a download, or { ok: false, error }. */
  async function handOver(data, name) {
    const no = (key) => { const error = new Error(EMBED_EDIT_WORDS[key] ? tw(key) : t(key)); say(error.message, false, true); return { ok: false, error }; };
    try {
      if (looking() && !state.download) return no('embed.look.refused');
      const before = stamp();
      let format = formatOfName(name), out = handedName(name), bytes = await toBuffer(data);
      if (format === 'ifc' && state.saveFormat !== 'ifc') { format = state.saveFormat; bytes = await asFormat(bytes, format, out); out = withFormat(out, format); }
      capped(bytes);
      if (!(await hand.give({ name: out, format, bytes }))) return no('embed.save.not_taken');
      if (P.SAVE_FORMATS.includes(format) && !same(before, stamp())) return no('embed.save.edited');
      return { ok: true, how: 'downloaded', name: out };
    } catch (error) { say(String(error?.message || error), false, true); return { ok: false, error }; }
  }
  if (state.canEdit && ctx.fileHost) {
    const h = ctx.fileHost;
    h.saveAs = (o = {}) => handOver(o.data, o.name || 'model.ifc');
    h.save = (o = {}) => handOver(o.data, o.name || o.target?.name || 'model.ifc');
    h.download = (data, name) => { handOver(data, name || 'file'); };
    try { Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true, writable: true }); } catch { /* not there */ }
    // a link with `download` that the app presses itself is handed over too
    const press = HTMLAnchorElement.prototype.click;
    const blobs = new Map();   // kept by address: some exports take the address back at once
    const make = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (o) => { const u = make(o); if (o instanceof Blob) blobs.set(u, o); return u; };
    URL.revokeObjectURL = (u) => { blobs.delete(u); revoke(u); };
    HTMLAnchorElement.prototype.click = function () {
      if (!this.hasAttribute('download') || !/^(blob|data):/.test(this.href)) return press.call(this);
      const name = this.download || 'file';
      const held = blobs.get(this.href);
      (held ? Promise.resolve(held) : fetch(this.href).then((r) => r.blob())).then((b) => handOver(b, name)).catch((err) => say(String(err?.message || err), false, true));
    };
    window.addEventListener('click', (e) => {
      const a = e.target?.closest?.('a[download]');
      if (!a || !/^(blob|data):/.test(a.href)) return;
      stop(e); a.click();
    }, true);
  }

  // ---- the page is told when the model has changes it has not taken ----
  const dirtyNow = () => { const e = ST.mode === 'ifc' ? ST.editor : null; return !!(e && (e.dirty || e.recovered)); };
  if (state.canEdit) setInterval(() => { const d = dirtyNow(); if (d !== state.dirty) { state.dirty = d; side.send('changed', { dirty: d }); } }, 250);

  /** An open that failed: the frame says so in words, in the person's language; the asker (or, for `src`, the page) gets the code. */
  function words(err) { return ['fetch', 'format', 'toobig', 'bad', 'refused'].includes(err?.code) ? tw('embed.err.' + err.code) : String(err?.message || err); }
  function fail(err) { say(words(err), true); throw err; }

  // ---- src ----
  if (link) openFromAddress();
  if (addr.src) {
    say(t('embed.loading'), true);
    fetchModel(addr.src, { name: addr.name }).then(openFile)
      .then(() => (addr.view ? goView(addr.view) : null))
      .catch((err) => { say(words(err), true); side.send('error', { code: P.ERROR_CODES.includes(err?.code) ? err.code : 'bad', message: String(err?.message || err).slice(0, 300) }); });
  }
  bar.hidden = !looking();
  return { side, picked, refusedMethods, state, destroy() { side.destroy(); } };
}
