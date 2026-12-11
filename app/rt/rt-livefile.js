/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the page inside a LiveFile; its words arrive in the manifest's `words` (English here is only the fallback) */
/**
 * rt-livefile.js — what a LiveFile (`*.sclivefile.html`, SuperCad LiveFile, spec SLF.3/5/9/10) runs when the client opens it. Canonical in
 * modelcraft/dev/rt/ (tools/rt/sync.mjs). Apache-2.0 like the rest of the viewer: the runtime ships to the client readable (spec section 8); the
 * packager that writes the file (supercadcraft/dev/super-livefile.js) is SuperCad's own and stays private.
 *
 *   start({ manifest, payload, root }) → page   manifest = the file's manifest (plain JSON), payload = the stored bytes as base64 text
 *     manifest.crypt present: a password screen first (AES-GCM 256, key from the password by PBKDF2-SHA-256); nothing of the drawing is readable before
 *     the payload is gzip (DecompressionStream) → JSON { scene: 'cadcraft-live-scene' 1 | null, title, notes? }
 *     The 3D is rt-standalone.js start(): orbit, saved views, Walk. The page adds the top bar, the tabs (3D model, Plan, Pictures), Measure, click-a-part, the
 *     sender's option sets, the firm's branding, comments and "Save my reply" (picks and comments only, never the drawing).
 *   decryptPayload(bytes, crypt, password), gunzip(bytes), b64ToBytes(text), sha256Hex(bytes), replyHtml(reply) — also used by the packager's tests.
 *
 * The file's Content-Security-Policy forbids every request: no account, no tracking, no network.
 */
// rt-standalone.js is loaded when there is a 3D scene (a pictures-only file does not carry it)

export const EN = {
  opens: 'Opens offline', noaccount: 'No account, no install', madewith: 'Made with SuperCad Studio', reply: 'Save my reply', tab3d: '3D model', about: 'About this file',
  comments: 'Your comments', commentsHint: 'Write what you would change or ask. Each comment is saved with the view you were looking at.', add: 'Add comment', none: 'No comments yet.',
  commentLabel: 'Comment', unlockTitle: 'This file is locked', unlockText: 'The password came to you separately, by phone or text. Nothing of the drawing shows until it opens.',
  password: 'Password', open: 'Open', wrong: 'That password does not open this file. Ask the firm for it again.', opening: 'Opening…', failed: 'This file could not be opened here.',
  noGpu: 'This browser cannot draw 3D (it needs WebGPU or WebGL 2). Try a recent Chrome, Edge, Safari or Firefox.', hint: 'Drag to turn, scroll to zoom, right-drag or Shift-drag to move.',
  canvas: '3D view of the model', walk: 'Walk through', walkTitle: 'Walk at eye level', walkKeys: 'W A S D to walk, drag to look, Shift runs, Esc stops.',
  aboutFormat: 'Format', aboutMadeBy: 'Made by', aboutMade: 'Made', aboutLevel: 'Data level', aboutInside: 'Inside', aboutNetwork: 'Network', aboutNetworkNone: 'None: this file cannot reach the internet.',
  aboutLock: 'Lock', aboutLocked: 'Locked with a password', aboutOpen: 'Not locked', aboutHash: 'File fingerprint', level_geometry: 'Geometry', level_properties: 'Geometry and properties',
  level_pictures: 'Pictures', cap_3d: '3D model and saved views', cap_walk: 'Walk through at eye level', cap_comments: 'Comments and a reply file',
  replyTitle: 'Your reply', replyWhat: 'The reply file holds only your comments and the view each was written on. It never holds the drawing.', replySave: 'Save the reply file',
  replyNotSent: 'Nothing has been sent. Save the file, then send it to the firm in your own email.', replyTo: 'Send it to', close: 'Close', replyNone: 'Write at least one comment first.',
  viewLabel: 'View', startView: 'Opening view',
  tabPlan: 'Plan', tabPictures: 'Pictures', layers: 'Layers', planHint: 'Drag to move, scroll to zoom.', pictureHint: 'Pictures of the design from the firm. Pick a view.',
  measure: 'Measure', measureOn: 'Measure: on', measureHint: 'Click two points on the model.', measureOne: 'Now click the second point.', measureResult: 'Distance', measureClear: 'Clear',
  partTitle: 'Part', partSize: 'Size', partFinish: 'Finish', partHint: 'Click a part of the model to see what it is.', partNone: 'Nothing there.',
  options: 'Choose an option', yourPicks: 'Your choices', contact: 'Contact', cap_plans: 'Plans and sheets', cap_options: 'Switch between options', cap_measure: 'Measure', cap_parts: 'Click a part for its details',
  pickedLine: 'Choices',
  save: 'Save my changes', saveTitle: 'Save my changes', saveWhat: 'This saves your comments, choices and details into this same file, so it opens with them next time. Then you can send the file back, or send your changes straight to the firm if they set that up.',
  saveFile: 'Save into this file', saveSent: 'Send my changes to the firm', saveReplyFile: 'Save a separate reply file', yourDetails: 'Your details (optional)', yourName: 'Your name', yourEmail: 'Your email', yourNote: 'Anything else the firm should know',
  savedFile: 'Saved into {name}. Open that file again and your changes are there.', savedDownload: 'Your browser saved a copy as {name}. Use that copy: it has your changes.', saveCancelled: 'Nothing was saved.',
  sending: 'Sending…', sentOk: 'Sent to the firm. Reference {ref}. You can keep working and send again.', sentFail: 'It could not be sent ({why}). Your changes are still in this page: save the file and email it instead.',
  netNote: 'When you press Send, your comments, choices, the details above and a list of what you did here go to {host}, for the firm. Nothing is sent until you press it.', aboutNetworkSend: 'Only when you press Send my changes: your reply goes to {host}.',
  restored: 'Your saved changes were put back.',
  // the client-friendly page (2026-12-10): cards, the parts list, the look-around buttons, what is shown now
  optionsHint: '{maker} put these choices in. What you pick goes into your reply.', optionsHintPlain: 'What you pick goes into your reply.',
  partsTitle: 'Parts', partsHint: 'Pick a part, here or in the model, to see it outlined with its finish and size.',
  lookTitle: 'Look around', turnLeft: 'Turn left', turnRight: 'Turn right', tiltUp: 'Tilt up', tiltDown: 'Tilt down', zoomIn: 'Closer', zoomOut: 'Further', resetView: 'Reset view',
  viewsTitle: 'Views', showing: 'Showing', commentAbout: 'About', remove: 'Remove', removeTitle: 'Remove this comment', commentPlace: 'What would you change, or what do you want to ask?',
};

/* ---------------------------------------------------------------- bytes, hash, gzip, password */

export const b64ToBytes = (s) => { const bin = atob(String(s).replace(/\s+/g, '')), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
export async function sha256Hex(bytes) { const d = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)); return [...d].map((b) => b.toString(16).padStart(2, '0')).join(''); }
export async function gunzip(bytes) {
  const ds = new DecompressionStream('gzip'), w = ds.writable.getWriter();
  w.write(bytes).catch(() => {}); w.close().catch(() => {});
  return new Uint8Array(await new Response(ds.readable).arrayBuffer());
}
export async function decryptPayload(bytes, crypt, password) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64ToBytes(crypt.salt), iterations: crypt.iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(crypt.iv) }, key, bytes));   // throws when the password is wrong
}

/** The client's saved state goes into the file itself, as one readable JSON element before the manifest (replaced each save). The payload and the fingerprint do not change. */
export function withState(source, state) {
  // Only the part BEFORE the manifest is looked at: the state element sits there, and the runtime's own text (further down, in a module) contains these very strings.
  const tag = '<script type="application/json" id="sclivefile-state">' + JSON.stringify(state).replace(/</g, '\\u003c') + '</script>\n';
  const at = source.indexOf('<script type="application/json" id="sclivefile-manifest">');
  if (at < 0) return source;
  const head = source.slice(0, at), re = /<script type="application\/json" id="sclivefile-state">[\s\S]*?<\/script>\n?/;
  return (re.test(head) ? head.replace(re, () => tag) : head + tag) + source.slice(at);
}
export const stateOf = (doc) => { try { const e = doc.getElementById('sclivefile-state'); return e ? JSON.parse(e.textContent) : null; } catch { return null; } };

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ').slice(0, n);

/** The reply file (`*.screply.html`, spec section 5): a small readable page that also carries the reply as JSON. Nothing of the drawing. */
/** The reply as data: what the client's page sends to the firm (Send my changes) and what the reply file and the saved file carry. Nothing of the drawing. */
export function replyObject({ title, comments, manifest, picks = [], actions = [], client = null }) {
  const c = client || {};
  return { format: 'screply', version: 1, title, made: new Date().toISOString(), answers: manifest.payload_sha256, client: { name: clean(c.name, 120), email: clean(c.email, 190), note: clean(c.note, 500) },
    picks: picks.map((p) => ({ set: p.set, choice: p.choice })), actions: actions.slice(0, 500).map((a) => ({ at: a.at, kind: a.kind, detail: a.detail })),
    comments: comments.map((x) => ({ text: x.text, view: x.view, at: x.at, picks: x.picks || '' })) };
}
/** The separate reply file (`*.screply.html`, spec section 5): a small readable page that also carries the reply as JSON. */
export function replyHtml({ title, answers, comments, manifest, words = {}, picks = [], actions = [], client = null }) {
  const w = (k) => words[k] || EN[k] || k;
  const reply = replyObject({ title, comments, manifest, picks, actions, client });
  const rows = comments.map((c, i) => '<li><b>' + (i + 1) + '.</b> ' + esc(c.text) + ' <small>(' + esc(w('viewLabel')) + ': ' + esc(c.view || '') + ')</small></li>').join('');
  const who = client && (client.name || client.email) ? '<p>' + esc([client.name, client.email].filter(Boolean).join(' · ')) + '</p>' : '';
  return '<!doctype html>\n<html lang="' + esc(words.lang || 'en') + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">\n'
    + '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'">\n<title>' + esc(w('replyTitle') + ' · ' + title) + '</title>\n'
    + '<style>body{font:15px/1.45 system-ui,sans-serif;max-width:42rem;margin:2rem auto;padding:0 1rem;color:#222}li{margin:.5rem 0}small{color:#666}</style></head><body>\n'
    + '<h1>' + esc(w('replyTitle')) + '</h1><p>' + esc(title) + '</p>' + who + (picks.length ? '<p><b>' + esc(w('yourPicks')) + ':</b> ' + esc(picks.map((p) => p.setLabel + ' = ' + p.choiceLabel).join('; ')) + '</p>' : '') + '<ol>' + rows + '</ol>\n'
    + '<script type="application/json" id="screply">' + JSON.stringify(reply).replace(/</g, '\\u003c') + '</script></body></html>\n';
}

/* ---------------------------------------------------------------- the page */

const h = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (k === 'text') e.textContent = v; else if (k === 'class') e.className = v; else if (k.startsWith('on')) e[k] = v; else e.setAttribute(k, v); } e.append(...kids.filter((x) => x != null)); return e; };

export async function start({ manifest, payload, root = document.body }) {
  const words = manifest.words || {};
  const w = (k) => words[k] || EN[k] || k;
  const caps = new Set(manifest.capabilities || []);
  const stored = b64ToBytes(payload);
  const saved = stateOf(document);   // the client's earlier Save my changes, put back below
  root.textContent = '';
  const page = { manifest, data: null, comments: [], picks: {}, actions: [], client: { name: '', email: '', note: '' }, root };
  if (saved && saved.version === 1) {
    page.comments = (Array.isArray(saved.comments) ? saved.comments : []).slice(0, 500).map((c) => ({ text: clean(c && c.text, 2000), view: clean(c && c.view, 120), picks: clean(c && c.picks, 400), at: clean(c && c.at, 40) })).filter((c) => c.text);
    page.actions = (Array.isArray(saved.actions) ? saved.actions : []).slice(0, 400).map((a) => ({ at: clean(a && a.at, 40), kind: clean(a && a.kind, 20), detail: clean(a && a.detail, 200) })).filter((a) => a.kind);
    const c = saved.client || {}; page.client = { name: clean(c.name, 120), email: clean(c.email, 190), note: clean(c.note, 500) };
    page.restoredPicks = saved.picks && typeof saved.picks === 'object' ? saved.picks : {};
  }
  globalThis.ccLiveFile = page;   // for tests
  /* LIVE (only a file the sender opened from Studio's "Open it here, live"): the picks and comments go to the Studio window of the SAME browser as they happen. A BroadcastChannel
     reaches only pages of this browser's own origin, so a file emailed and opened from a folder (its own opaque origin) has nobody to tell, and still asks the network for nothing. */
  const live = manifest.live && /^[a-z0-9]{6,32}$/.test(manifest.live) && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('sclivefile-' + manifest.live) : null;
  const tell = () => { if (live) live.postMessage({ t: 'lf', id: manifest.live, hash: manifest.payload_sha256, picks: picksNow(), comments: page.comments.map((c) => ({ text: c.text, view: c.view, picks: c.picks, at: c.at })), actions: page.actions.slice(-100) }); };
  page.tell = tell;
  /** Every thing the client does is written down (opened, tab, view, part clicked, measure, choice, comment, reply opened and saved): it goes into the reply file and, live, to Studio. Nothing else is read. */
  const act = (kind, detail = '') => { if (page.actions.length < 500) page.actions.push({ at: new Date().toISOString(), kind, detail: clean(detail, 200) }); tell(); };
  page.act = act;
  const brand = manifest.brand || {};
  if (brand.accent && /^#[0-9a-f]{6}$/i.test(brand.accent)) document.documentElement.style.setProperty('--lf-accent', brand.accent);
  const logoImg = () => (brand.logo && /^data:image\/(png|jpeg|svg\+xml|webp);base64,/.test(brand.logo) ? h('img', { class: 'lf-logo', src: brand.logo, alt: '' }) : null);

  const openWith = async (password) => {
    let bytes = stored;
    if (manifest.crypt) bytes = await decryptPayload(bytes, manifest.crypt, password);
    return JSON.parse(new TextDecoder().decode(await gunzip(bytes)));
  };

  if (manifest.crypt) {
    await new Promise((resolve) => {
      const msg = h('p', { class: 'lf-msg', role: 'alert' });
      const pw = h('input', { type: 'password', id: 'lf-pw', autocomplete: 'off', required: '' });
      const form = h('form', { class: 'lf-lock' }, logoImg(), h('h1', { text: manifest.title || '' }), h('h2', { text: w('unlockTitle') }), h('p', { text: w('unlockText') }),
        h('label', { for: 'lf-pw', text: w('password') }), pw, h('button', { type: 'submit', class: 'lf-primary', text: w('open') }), msg);
      form.onsubmit = async (e) => {
        e.preventDefault(); msg.textContent = w('opening');
        try { page.data = await openWith(pw.value); resolve(); } catch { msg.textContent = w('wrong'); pw.select(); }
      };
      root.append(form); pw.focus();
    });
    root.textContent = '';
  } else {
    try { page.data = await openWith(''); } catch { root.append(h('p', { class: 'lf-msg', text: w('failed') })); throw new Error('livefile: payload'); }
  }
  const data = page.data;

  /* top bar */
  const count = h('span', { class: 'lf-count', text: '0' });
  const replyBtn = caps.has('comments') || caps.has('options') ? h('button', { type: 'button', class: 'lf-primary' }, w('save') + ' (', count, ')') : null;
  const initials = String(manifest.maker || manifest.title || '').split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase() || 'LF';
  const mark = logoImg() || h('span', { class: 'lf-mark', 'aria-hidden': 'true', text: initials });   // the firm's logo, else its initials on its color
  const top = h('header', { class: 'lf-top' }, mark, h('div', { class: 'lf-id' }, manifest.maker ? h('span', { class: 'lf-firm', text: manifest.maker }) : null, h('h1', { class: 'lf-title', text: manifest.title || '' })),
    h('ul', { class: 'lf-facts' }, h('li', { text: w('opens') }), h('li', { text: w('noaccount') }), h('li', { text: w('madewith') })), replyBtn);
  const tabs = h('div', { class: 'lf-tabs', role: 'tablist' });
  const panes = h('div', { class: 'lf-panes' });
  const side = h('aside', { class: 'lf-side' });
  const dialog = h('dialog', { class: 'lf-dialog' });
  const nowLine = h('p', { class: 'lf-now', 'aria-live': 'polite' });   // what is shown now: the choices picked
  const ctl = h('div', { class: 'lf-ctl' });                             // under the 3D view: the saved views, walk, look-around buttons, measure
  root.append(top, h('main', { class: 'lf-main' }, h('section', { class: 'lf-left lf-card' }, h('div', { class: 'lf-head' }, tabs, nowLine), panes, ctl), side), dialog);
  if (!caps.has('walk')) root.classList.add('lf-nowalk');

  const showTab = (id, byPerson = false) => { if (byPerson) act('tab', id); for (const b of tabs.children) b.setAttribute('aria-selected', String(b.dataset.tab === id)); for (const p of panes.children) p.hidden = p.dataset.pane !== id; ctl.hidden = id !== '3d' || !ctl.childElementCount; window.dispatchEvent(new Event('resize')); };
  const addTab = (id, label, pane) => { const b = h('button', { type: 'button', role: 'tab', 'data-tab': id, text: label, onclick: () => showTab(id, true) }); tabs.append(b); pane.dataset.pane = id; panes.append(pane); return b; };

  /* the pictures level */
  let currentView = w('startView');
  if (data.pictures && data.pictures.length) {
    const img = h('img', { class: 'lf-pic', alt: '' }), bar = h('div', { class: 'lf-picbar' });
    const pick = (p, b, byPerson = false) => { if (byPerson) act('view', p.name || ''); img.src = p.jpg; img.alt = p.name || ''; currentView = p.name || w('startView'); for (const x of bar.children) x.setAttribute('aria-pressed', String(x === b)); };
    for (const p of data.pictures) { const b = h('button', { type: 'button', text: p.name || w('startView') }); b.onclick = () => pick(p, b, true); bar.append(b); }
    addTab('pictures', w('tabPictures'), h('div', { class: 'lf-pane lf-picpane' }, h('p', { class: 'lf-hint', text: w('pictureHint') }), bar, img));
    pick(data.pictures[0], bar.firstChild);
  }

  /* the 3D */
  let viewer = null;
  if (data.scene) {
    const stage = h('div', { class: 'lf-stage' });
    addTab('3d', w('tab3d'), stage);
    data.scene.words = { walk: w('walk'), walkTitle: w('walkTitle'), walkKeys: w('walkKeys'), hint: w('hint'), canvas: w('canvas'), noGpu: w('noGpu'), failed: w('failed') };
    data.scene.title = '';
    try {
      const { start: startViewer } = await import('./rt-standalone.js');
      viewer = await startViewer(data.scene, { root: stage });
      const bar = stage.querySelector('.bar');   // the viewer's own saved views and Walk button: shown under the model, with the look-around buttons
      if (bar) {
        const nav = viewer.nav, step = (label, sym, fn) => { const b = h('button', { type: 'button', class: 'lf-nav', title: label, 'aria-label': label, text: sym }); b.onclick = () => { fn(); act('look', label); }; return b; };
        const look = nav ? h('div', { class: 'lf-look', role: 'group', 'aria-label': w('lookTitle') },
          step(w('turnLeft'), '◀', () => nav.turn(-60, 0)), step(w('turnRight'), '▶', () => nav.turn(60, 0)), step(w('tiltUp'), '▲', () => nav.turn(0, -40)), step(w('tiltDown'), '▼', () => nav.turn(0, 40)),
          step(w('zoomIn'), '+', () => nav.zoom(0.8)), step(w('zoomOut'), '−', () => nav.zoom(1.25)), step(w('resetView'), '⟲', () => { nav.reset(); currentView = w('startView'); })) : null;
        ctl.append(bar, look);
        ctl.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('.views button'); if (b) { currentView = b.textContent; act('view', b.textContent); for (const x of bar.querySelectorAll('.views button')) x.setAttribute('aria-pressed', String(x === b)); } });
      }
      const st = stage.querySelector('.st'); if (st) st.classList.add('lf-chip');
    } catch { /* the viewer shows its own message */ }
    if (viewer) await pickingAndOptions(viewer, stage);
  }

  /* the plan (2D): the sender's layers, switched on and off */
  if (data.plan && data.plan.svg) {
    const doc = new DOMParser().parseFromString(data.plan.svg, 'image/svg+xml'), svg = doc.documentElement;
    const pane = h('div', { class: 'lf-plan' }), box = h('div', { class: 'lf-layers' }, h('b', { text: w('layers') }));
    if (svg && svg.nodeName === 'svg') {
      const vb = (svg.getAttribute('viewBox') || '0 0 100 100').split(/\s+/).map(Number), view = { x: vb[0], y: vb[1], w: vb[2], h: vb[3] };
      const node = document.importNode(svg, true); node.removeAttribute('width'); node.removeAttribute('height'); node.setAttribute('class', 'lf-svg'); node.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      const apply = () => node.setAttribute('viewBox', [view.x, view.y, view.w, view.h].join(' '));
      for (const l of data.plan.layers || []) {
        const cb = h('input', { type: 'checkbox', checked: '' }); cb.checked = true;
        cb.onchange = () => { act('layer', l.name + (cb.checked ? ' on' : ' off')); for (const g of node.querySelectorAll('g[data-layer]')) if (g.getAttribute('data-layer') === l.name) g.style.display = cb.checked ? '' : 'none'; };
        box.append(h('label', {}, cb, ' ', l.name));
      }
      let drag = null;
      node.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; node.setPointerCapture(e.pointerId); });
      node.addEventListener('pointermove', (e) => { if (!drag) return; const k = view.w / (node.clientWidth || 1); view.x -= (e.clientX - drag.x) * k; view.y -= (e.clientY - drag.y) * k; drag = { x: e.clientX, y: e.clientY }; apply(); });
      node.addEventListener('pointerup', () => { drag = null; });
      node.addEventListener('wheel', (e) => { e.preventDefault(); const f = Math.exp(e.deltaY * 0.001), r = node.getBoundingClientRect(), cx = view.x + ((e.clientX - r.left) / r.width) * view.w, cy = view.y + ((e.clientY - r.top) / r.height) * view.h; view.x = cx - (cx - view.x) * f; view.y = cy - (cy - view.y) * f; view.w *= f; view.h *= f; apply(); }, { passive: false });
      page.planSync = () => { const hid = page.hidden || new Set(); for (const n of node.querySelectorAll('[data-part]')) n.style.display = hid.has(n.getAttribute('data-part')) ? 'none' : ''; };   // a layout choice hides its parts in the plan too
      page.planSync();
      pane.append(box, h('p', { class: 'lf-hint', text: w('planHint') }), node);
    }
    addTab('plan', w('tabPlan'), pane);
  }
  if (tabs.children.length) showTab(tabs.children[0].dataset.tab);
  if (tabs.children.length < 2) tabs.hidden = true;

  /* option sets, measure, click a part (3D) */
  async function pickingAndOptions(v, stage) {
    const THREE = v.rt.THREE, items = data.scene.items, plain = v.plain;
    const opts = caps.has('options') ? data.options || [] : [];
    const info = h('div', { class: 'lf-info', 'aria-live': 'polite' });
    let bvh = null, idx = [], hit = null;
    const hiddenNow = () => { const hid = new Set(); for (const o of opts) { const ch = o.choices.find((c) => c.id === page.picks[o.id]); if (ch && ch.show) for (const n of o.target) if (!ch.show.includes(n)) hid.add(n); } return hid; };
    const isHid = (i) => !!(items[i].part && page.hidden && page.hidden.has(items[i].part));
    const shown = () => (page.hidden && page.hidden.size ? { ...plain, items: plain.items.filter((_, i) => !isHid(i)) } : plain);
    const wantMeasure = caps.has('measure'), wantParts = caps.has('parts') && items.some((it) => it.part);
    if (opts.length) {
      const base = items.map((it) => it.look), looks = data.scene.resolved;
      const set = h('section', { class: 'lf-card lf-options' }, h('h2', { text: w('options') }), h('p', { class: 'lf-hint', text: manifest.maker ? w('optionsHint').replace('{maker}', manifest.maker) : w('optionsHintPlain') }));
      const lin = (c) => { const x = parseInt(c.slice(1), 16), f = (n) => { n /= 255; return n <= 0.04045 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4); }; return [f((x >> 16) & 255), f((x >> 8) & 255), f(x & 255)]; };
      const apply = async () => {
        items.forEach((it, i) => { plain.items[i].look = base[i]; });
        for (const o of opts) {
          const ch = o.choices.find((c) => c.id === page.picks[o.id]); if (!ch || !ch.color) continue;
          const key = 'opt:' + o.id + ':' + ch.id;
          items.forEach((it, i) => {
            if (!it.part || !o.target.includes(it.part)) return;
            const src = looks[plain.items[i].look] || looks.default;
            if (!looks[key + ':' + base[i]]) looks[key + ':' + base[i]] = { params: { ...src.params, color: lin(ch.color), texture: null }, bumpScale: 0 };
            plain.items[i].look = key + ':' + base[i];
          });
        }
        page.hidden = hiddenNow(); bvh = null;
        const now = shown(); if (v.shows) v.shows(now);
        await v.rt.setScene(now, data.scene.settings || {});
        if (page.planSync) page.planSync();
        if (page.chipSync) page.chipSync();
        if (page.remark) page.remark();
        v.redraw();   // draw now, with the camera as it was: the change shows without a touch
      };
      for (const o of opts) {
        const rp = page.restoredPicks && page.restoredPicks[o.id]; page.picks[o.id] = o.choices.some((c) => c.id === rp) ? rp : o.choices[0].id;
        const grp = h('fieldset', { class: 'lf-opt' }, h('legend', { text: o.label }));
        for (const c of o.choices) {
          const r = h('input', { type: 'radio', name: 'lf-opt-' + o.id, value: c.id }); r.checked = c.id === page.picks[o.id];
          r.onchange = () => { page.picks[o.id] = c.id; apply(); renderPicks(); act('choice', o.label + ' = ' + c.label); };
          grp.append(h('label', { class: 'lf-choice' }, r, c.color ? h('i', { class: 'lf-sw', style: 'background:' + c.color }) : null, h('span', { text: c.label })));
        }
        set.append(grp);
      }
      side.prepend(set);
      page.applyOptions = apply; apply();
    }
    const marks = [];
    const clearMarks = () => { for (const m of marks.splice(0)) { v.rt.scene.remove(m); } };
    const redraw = () => v.redraw();
    const mark = (box, color) => { const m = new THREE.Box3Helper(box, color); v.rt.scene.add(m); marks.push(m); };
    const prepare = async () => {
      if (bvh) return;
      const [{ walkScene }, { sceneHit }] = await Promise.all([import('./rt-walk.js'), import('../compute/bvh-scene.js')]);
      bvh = walkScene(shown(), { ground: false }); hit = sceneHit;
      idx = []; plain.items.forEach((it, i) => { if (it && !isHid(i) && !it.lines && it.geometry && !it.walkThrough && it.geometry.getAttribute('position')) idx.push(i); });
    };
    const ray = (e, canvas) => {
      const r = canvas.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * 2 - 1, y = -((e.clientY - r.top) / r.height) * 2 + 1, cam = v.rt.camera;
      const inv = new THREE.Matrix4().copy(cam.projectionMatrix).invert(), o = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld);
      const p = new THREE.Vector3(x, y, 0.5).applyMatrix4(inv).applyMatrix4(cam.matrixWorld), d = p.sub(o).normalize();
      return { o: o.toArray(), d: d.toArray() };
    };
    const boxOf = (it) => { const g = it.geometry; g.computeBoundingBox(); return g.boundingBox.clone().applyMatrix4(new THREE.Matrix4().fromArray(it.matrix || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])); };
    const mm = (n) => (n >= 1 ? String(parseFloat(n.toFixed(3))) + ' m' : Math.round(n * 1000) + ' mm');   // 8 m, 3.25 m, 450 mm: no trailing zeros
    let measuring = false, pts = [];
    const measureBtn = wantMeasure ? h('button', { type: 'button', class: 'lf-measure', text: w('measure') }) : null;
    if (measureBtn) { measureBtn.setAttribute('aria-pressed', 'false'); ctl.append(measureBtn); }
    const say = (text) => { info.replaceChildren(...(text ? [h('p', { text })] : [])); info.hidden = !text; };
    info.hidden = true; stage.append(info);
    if (measureBtn) measureBtn.onclick = () => { measuring = !measuring; measureBtn.setAttribute('aria-pressed', String(measuring)); measureBtn.textContent = measuring ? w('measureOn') : w('measure'); pts = []; clearMarks(); say(measuring ? w('measureHint') : ''); redraw(); };
    const canvas = stage.querySelector('canvas');
    let down = null;
    canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
    canvas.addEventListener('pointerup', async (e) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4 || (!measuring && !wantParts) || (v.walker)) return;   // a drag turns the view; a click picks
      await prepare();
      const r = ray(e, canvas), out = hit(bvh, r.o, r.d, Infinity);
      if (!out || out.inst < 0) { if (!measuring) { clearMarks(); say(w('partNone')); redraw(); } return; }
      const it = items[idx[out.inst]], pt = r.o.map((c, k) => c + r.d[k] * out.t);
      if (measuring) {
        if (pts.length >= 2) { pts = []; clearMarks(); }
        pts.push(pt); const s = 0.02 * Math.max(1, out.t); mark(new THREE.Box3(new THREE.Vector3(pt[0] - s, pt[1] - s, pt[2] - s), new THREE.Vector3(pt[0] + s, pt[1] + s, pt[2] + s)), 0xff3b30);
        if (pts.length === 1) say(w('measureOne')); else { const d = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1], pts[1][2] - pts[0][2]); say(w('measureResult') + ': ' + mm(d)); act('measure', mm(d)); }
      } else {
        clearMarks();
        if (it && it.part) showPart(it.part, true);
        else { say(w('partNone')); markChip(''); }
      }
      redraw();
    });
    /* a part, picked in the model or in the Parts list: outlined in the model (every piece of it), its name, finish and size on a card over the view */
    const chips = h('div', { class: 'lf-chips' });
    const markChip = (name) => { for (const b of chips.children) b.setAttribute('aria-pressed', String(b.dataset.part === name)); };
    let shownPart = '';
    function showPart(name, fromModel = false, again = false) {
      clearMarks(); shownPart = '';
      const box = new THREE.Box3(); let one = null;
      if (page.hidden && page.hidden.has(name)) { say(''); markChip(''); return; }   // a part the picked layout does not have
      items.forEach((it, i) => { if (it.part !== name || !plain.items[i] || !plain.items[i].geometry) return; one = one || it; box.union(boxOf(plain.items[i])); });
      if (!one) { say(w('partNone')); markChip(''); return; }
      mark(box, 0x1f4fd8); shownPart = name; if (!again) act('part', name + (fromModel ? '' : ' (list)'));
      // the finish in words: the choice picked for this part when an option set covers it, else the sender's own name for it; a bare color code is shown as a swatch, never as text
      const picked = (data.options || []).filter((o) => o.target.includes(name)).map((o) => o.choices.find((c) => c.id === page.picks[o.id]) || {}).filter((c) => c.color).map((c) => c.label).filter(Boolean).join(', ');
      const raw = one.finish || '', isCode = /^#[0-9a-f]{3,8}$/i.test(raw), fin = picked || (isCode ? '' : raw);
      const sz = one.size ? one.size.map(mm).join(' × ') : '';
      info.replaceChildren(h('b', { class: 'lf-info-h', text: name }), fin ? h('p', { text: fin }) : (isCode ? h('p', {}, h('i', { class: 'lf-sw', style: 'width:14px;height:14px;vertical-align:-2px;background:' + raw })) : null), sz ? h('p', { class: 'lf-info-size', text: sz }) : null);
      info.hidden = false; markChip(name); redraw();
    }
    if (wantParts) {
      const names = [...new Set(items.map((it) => it.part).filter(Boolean))].sort((a, b) => a.localeCompare(b));
      for (const n of names) { const b = h('button', { type: 'button', class: 'lf-chipbtn', 'data-part': n, text: n }); b.setAttribute('aria-pressed', 'false'); b.onclick = () => (b.getAttribute('aria-pressed') === 'true' ? (clearMarks(), say(''), markChip(''), redraw()) : showPart(n)); chips.append(b); }
      page.chipSync = () => { for (const b of chips.children) b.hidden = !!(page.hidden && page.hidden.has(b.dataset.part)); }; page.chipSync();
      const card = h('section', { class: 'lf-card lf-parts' }, h('h2', { text: w('partsTitle') }), h('p', { class: 'lf-hint', text: w('partsHint') }), chips);
      const opt = side.querySelector('.lf-options'); if (opt) opt.after(card); else side.prepend(card);
    }
    page.pick = { prepare, showPart };
    page.remark = () => { if (shownPart) showPart(shownPart, true, true); };   // a finish choice rebuilds the scene: the picked part is outlined again, with its new finish
  }

  /* comments */
  const list = h('ol', { class: 'lf-comments' });
  const box = h('textarea', { rows: '3', 'aria-label': w('commentLabel'), maxlength: '2000', placeholder: w('commentPlace') });
  const addBtn = h('button', { type: 'button', class: 'lf-secondary', text: w('add') });
  const picksText = () => (data.options || []).filter((o) => page.picks[o.id]).map((o) => o.label + ' = ' + (o.choices.find((c) => c.id === page.picks[o.id]) || {}).label).join('; ');
  const picksNow = () => (data.options || []).filter((o) => page.picks[o.id]).map((o) => { const c = o.choices.find((x) => x.id === page.picks[o.id]) || {}; return { set: o.id, choice: c.id, setLabel: o.label, choiceLabel: c.label }; });
  const picksView = h('p', { class: 'lf-picks' });
  const renderPicks = () => { const t = picksText(); picksView.textContent = w('commentAbout') + ': ' + [currentView, t].filter(Boolean).join('; '); nowLine.textContent = t ? t.replace(/ = /g, ': ') : ''; };
  const paint = () => {
    count.textContent = String(page.comments.length);
    list.replaceChildren(...(page.comments.length ? page.comments.map((c, i) => h('li', {}, h('span', { text: c.text }), h('small', { text: ' (' + c.view + (c.picks ? '; ' + c.picks : '') + ')' }),
      h('button', { type: 'button', class: 'lf-x', title: w('removeTitle'), 'aria-label': w('removeTitle'), text: '×', onclick: () => { page.comments.splice(i, 1); paint(); act('comment-removed'); } }))) : [h('li', { class: 'lf-none', text: w('none') })]));
  };
  addBtn.onclick = () => { const text = clean(box.value, 2000).trim(); if (!text) return; page.comments.push({ text, view: currentView, picks: picksText(), at: new Date().toISOString() }); box.value = ''; paint(); act('comment', text.slice(0, 80)); };
  paint(); renderPicks();

  /* about */
  const levelName = w('level_' + manifest.data_level);
  const contact = brand.contact ? [brand.contact.email, brand.contact.phone, brand.contact.site].filter(Boolean).join(' · ') : '';
  const about = h('details', { class: 'lf-card lf-about' }, h('summary', { text: w('about') }),
    h('dl', {},
      h('dt', { text: w('aboutFormat') }), h('dd', { text: 'sclivefile ' + manifest.version }),
      h('dt', { text: w('aboutMadeBy') }), h('dd', { text: manifest.maker || '' }),
      contact ? h('dt', { text: w('contact') }) : null, contact ? h('dd', { text: contact }) : null,
      h('dt', { text: w('aboutMade') }), h('dd', { text: manifest.made || '' }),
      h('dt', { text: w('aboutLevel') }), h('dd', { text: levelName }),
      h('dt', { text: w('aboutInside') }), h('dd', { text: (manifest.capabilities || []).map((c) => w('cap_' + c)).join(', ') }),
      h('dt', { text: w('aboutNetwork') }), h('dd', { text: manifest.inbox && manifest.inbox.url ? w('aboutNetworkSend').replace('{host}', (() => { try { return new URL(manifest.inbox.url).host; } catch { return ''; } })()) : w('aboutNetworkNone') }),
      h('dt', { text: w('aboutLock') }), h('dd', { text: manifest.crypt ? w('aboutLocked') : w('aboutOpen') }),
      h('dt', { text: w('aboutHash') }), h('dd', { class: 'lf-hash', text: manifest.payload_sha256 || '' })));
  if (caps.has('comments')) side.append(h('section', { class: 'lf-card lf-notes' }, h('h2', { text: w('comments') }), h('p', { class: 'lf-hint', text: w('commentsHint') }), picksView, box, addBtn, list));
  box.addEventListener('focus', renderPicks);   // the label says what the comment will be about: the view and the choices as they are now
  side.append(about);

  act('opened', manifest.title || '');   // hello: the Studio window learns the file is open

  /* Save my changes: into THIS file (the page writes itself again with the client's state inside), and, when the firm set it up, straight to the firm through getcadcraft.com */
  if (page.comments.length || Object.keys(page.restoredPicks || {}).length) act('reopened');
  const host = (() => { try { return new URL(manifest.inbox.url).host; } catch { return ''; } })();
  if (replyBtn) replyBtn.onclick = () => {
    act('save-open');
    const note = h('p', { class: 'lf-hint', role: 'status', 'aria-live': 'polite' });
    const field = (key, label, max, type = 'text') => { const i = h('input', { type, maxlength: String(max), 'aria-label': label, value: page.client[key] || '' }); i.oninput = () => { page.client[key] = i.value; }; return h('label', { class: 'lf-field' }, h('span', { text: label }), i); };
    const any = page.comments.length || Object.keys(page.picks).length;
    const saveFile = h('button', { type: 'button', class: 'lf-primary', text: w('saveFile') });
    saveFile.onclick = async () => {
      const src = globalThis.__sclivefileSource;
      if (!src) { note.textContent = w('failed'); return; }
      act('saved-file');
      const state = { version: 1, saved: new Date().toISOString(), client: page.client, comments: page.comments, picks: page.picks, actions: page.actions };
      const blob = new Blob([withState(src, state)], { type: 'text/html' }), name = (manifest.file_base || 'LiveFile') + '.sclivefile.html';
      try {
        if (typeof globalThis.ccLiveFileSaver === 'function') { await globalThis.ccLiveFileSaver(blob, name); note.textContent = w('savedFile').replace('{name}', name); return; }   // an embedder's own saver (tests)
        if (typeof globalThis.showSaveFilePicker === 'function') {
          try { const hd = await globalThis.showSaveFilePicker({ suggestedName: name, types: [{ description: 'LiveFile', accept: { 'text/html': ['.html'] } }] }); const wr = await hd.createWritable(); await wr.write(blob); await wr.close(); note.textContent = w('savedFile').replace('{name}', hd.name); return; }
          catch (e) { if (e && e.name === 'AbortError') { note.textContent = w('saveCancelled'); return; } }   // anything else: a download below
        }
        const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove();
        note.textContent = w('savedDownload').replace('{name}', name);
      } catch (e) { note.textContent = String((e && e.message) || e); }
    };
    const send = manifest.inbox && host ? h('button', { type: 'button', class: 'lf-primary', text: w('saveSent') }) : null;
    if (send) send.onclick = async () => {
      act('sent'); note.textContent = w('sending'); send.disabled = true;
      try {
        const body = JSON.stringify(replyObject({ title: manifest.title || '', comments: page.comments, manifest, picks: picksNow(), actions: page.actions, client: page.client }));
        const r = await fetch(manifest.inbox.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body, credentials: 'omit', referrerPolicy: 'no-referrer', mode: 'cors' });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error((j && j.message) || String(r.status));
        note.textContent = w('sentOk').replace('{ref}', String(j && j.data && j.data.reference || ''));
        try { if (typeof BroadcastChannel !== 'undefined') { const ch = new BroadcastChannel('sclivefile-inbox-' + manifest.inbox.id); ch.postMessage({ t: 'sent' }); ch.close(); } } catch { /* Studio in another browser finds it on its next check */ }
      } catch (e) { note.textContent = w('sentFail').replace('{why}', String((e && e.message) || e)); }
      send.disabled = false;
    };
    const separate = h('button', { type: 'button', text: w('saveReplyFile') });
    separate.onclick = () => {
      act('reply-saved');
      const html = replyHtml({ title: manifest.title || '', comments: page.comments, manifest, words, picks: picksNow(), actions: page.actions, client: page.client });
      const a = h('a', { href: URL.createObjectURL(new Blob([html], { type: 'text/html' })), download: (manifest.file_base || 'reply') + '.screply.html' });
      document.body.append(a); a.click(); a.remove();
    };
    [saveFile, separate].forEach((b) => { b.disabled = !any; if (send) send.disabled = !any; });
    dialog.replaceChildren(h('h2', { text: w('saveTitle') }), h('p', { text: w('saveWhat') }), manifest.reply_to ? h('p', { text: w('replyTo') + ': ' + manifest.reply_to }) : null,
      h('fieldset', { class: 'lf-details' }, h('legend', { text: w('yourDetails') }), field('name', w('yourName'), 120), field('email', w('yourEmail'), 190, 'email'), field('note', w('yourNote'), 500)),
      send ? h('p', { class: 'lf-hint', text: w('netNote').replace('{host}', host) }) : null, any ? null : h('p', { class: 'lf-hint', text: w('replyNone') }), note,
      h('div', { class: 'lf-row' }, saveFile, send, separate, h('button', { type: 'button', text: w('close'), onclick: () => dialog.close() })));
    dialog.showModal();
  };
  return page;
}
