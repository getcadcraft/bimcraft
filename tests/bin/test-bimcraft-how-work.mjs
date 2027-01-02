#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-how-work.mjs — "How do you want to work?" (how-work.js): the four answers and what each sets up, how an
 * open model is shown, Settings › BimCraft › How you work, and the question in the welcome card (how-work-card.js on the shell's
 * app-newhere.js, which stays as it is): in place of "Choose your layout", by itself on a first visit only, not again once answered
 * or closed, again from Help and Settings. The real card script and the real modules, on a small stand-in page.
 *   node bin/test-bimcraft-how-work.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const CARD = fs.readFileSync(path.join(ROOT, 'public_html/assets/js/app-newhere.js'), 'utf8');
const VERBOSE = process.argv.includes('--verbose');
const src = (f) => fs.readFileSync(path.join(APP, f), 'utf8');
const EN = JSON.parse(src('lang/en.json'));
const t = (k) => EN[k] ?? k;
const H = await import(pathToFileURL(path.join(APP, 'how-work.js')).href);

let pass = 0, fail = 0;
const ok = (c, m, detail) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (detail !== undefined ? '  -> ' + JSON.stringify(detail) : '')); } };
const section = (s) => console.log('\n== ' + s);

// ---- a stand-in page: elements that keep their children and listeners ----
const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const words = (s) => ({ nodeType: 3, textContent: s, text: s, all: () => [] });
/** page: what the elements of one page share: { active, focused: [], flush() }. An event reaches the page's observers when its listeners are done. */
function node(tag, page = {}) {
  const is = (n, one) => (one[0] === '.' ? (n.attrs.class || '').split(' ').includes(one.slice(1)) : one[0] === '#' ? n.attrs.id === one.slice(1) : one.slice(1, -1) in n.attrs);
  const n = {
    nodeType: 1, tagName: String(tag).toUpperCase(), attrs: {}, kids: [], on: {}, dataset: {}, style: {}, textContent: '', checked: false, open: false, kept: null,
    // a list shows the option last set, else the one marked, else its first
    get value() { const o = this.tagName === 'SELECT' && this.kept === null ? this.kids.find((k) => 'selected' in (k.attrs || {})) || this.kids[0] : null; return o ? o.value : this.kept ?? ''; },
    set value(v) { this.kept = String(v); },
    set className(v) { this.attrs.class = v; }, get className() { return this.attrs.class || ''; },
    setAttribute(k, v) { this.attrs[k] = String(v); if (k.startsWith('data-')) this.dataset[camel(k.slice(5))] = String(v); if (k === 'value') this.value = String(v); },
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
    hasAttribute(k) { return k in this.attrs; },
    addEventListener(type, f) { (this.on[type] ||= []).push(f); },
    removeEventListener(type, f) { this.on[type] = (this.on[type] || []).filter((x) => x !== f); },
    dispatchEvent(e) { for (const f of this.on[e.type] || []) f(e); return true; },
    emit(type, extra = {}) { this.dispatchEvent({ type, target: this, preventDefault() {}, stopPropagation() {}, ...extra }); page.flush?.(); },
    append(...k) { this.kids.push(...k.map((x) => (x?.nodeType ? x : words(String(x))))); },   // as the DOM does
    replaceChildren(...k) { this.kids = []; this.append(...k); page.changed?.(this); },
    remove() { this.gone = true; },
    focus() { page.focused?.push(this); page.active = this; },
    blur() { page.active = null; },
    contains(x) { return x === this || this.all().includes(x); },
    querySelector(s) { return this.all().find((k) => k.nodeType === 1 && s.split(', ').some((one) => is(k, one))) || null; },
    click() { this.emit('click'); },
    showPopover() { this.open = true; }, hidePopover() { this.open = false; },
    matches(s) { return s === ':popover-open' && this.open; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0 }; },
    closest() { return null; },
    get classList() { return { contains: (c) => (this.attrs.class || '').split(' ').includes(c) }; },
    all() { return this.kids.flatMap((k) => [k, ...k.all()]); },
    get text() { return this.textContent + this.kids.map((k) => k.text).join(''); },
  };
  return n;
}
const ANSWER_LAYOUTS = H.ANSWERS.map((a) => a.layout);
/** Watches as a browser does: told after the script that made the change is done (page.flush), not in the middle of it. */
function watcher(page) {
  const all = [];
  page.changed = (n) => { for (const o of all) if (o.node === n && o.what.childList) o.due = true; };
  page.flush = () => {
    for (let again = true, i = 0; again && i < 20; i++) {
      again = false;
      for (const o of all) {
        if (o.what.attributes && o.node.dataset.open !== o.was) { o.was = o.node.dataset.open; o.due = true; }
        if (o.due) { o.due = false; again = true; o.f(); }
      }
    }
  };
  return class { constructor(f) { this.f = f; } observe(n, what) { all.push({ node: n, what, f: this.f, due: false, was: n.dataset.open }); } };
}
const storageOf = (store) => ({
  get length() { return Object.keys(store).length; },
  key: (i) => Object.keys(store)[i] ?? null,
  getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; },
});

/**
 * One visit: the card script loaded into a page that keeps `store` from the last one. As in a browser, the module reads what
 * BimCraft kept before this visit (`used`), and every visit then keeps its input style. `page` is what stands in the page
 * besides the card: { classWindow, frame, dialog }; or `bare`, a page that has no card at all.
 */
function visit(store = {}, { search = '', card = true, phone = false, webdriver = false, scope = 'app', engine = true, now = 0, ...stands } = {}) {
  const used = H.usedBefore(storageOf(store));
  store['bimcraft.input'] ||= '{}';
  const page = { focused: [], active: null }, clock = { now, timers: [] };
  const hub = node('window', page), body = node('body', page), root = node('aside', page), parts = {};
  const { focused } = page;
  if (stands.frame) body.className = stands.frame;
  for (const [k, v] of Object.entries({ 'data-app': 'bimcraft', 'data-name': 'BimCraft', class: 'newhere tour-toast' })) root.setAttribute(k, v);
  for (const k of ['body', 'title', 'step', 'dots', 'back', 'next', 'skip', 'close']) parts[k] = node('div', page);
  root.querySelector = (s) => parts[s.match(/data-newhere-([a-z]+)/)[1]];
  root.contains = (x) => x === root || Object.values(parts).some((p) => p.contains(x));
  const html = node('html', page);
  if (stands.classWindow) html.setAttribute('data-cc-class', '1');
  const document = {
    body, documentElement: html, querySelectorAll: () => [], getElementById: () => null, addEventListener() {},
    get activeElement() { return page.active || body; },
    querySelector: (s) => (s === '[data-newhere]' ? (stands.bare ? null : root) : s.includes('dialog[open]') && stands.dialog?.() ? node('dialog') : null),
    createElement: (tag) => node(tag, page), createElementNS: (_, tag) => node(tag, page), createTextNode: words,
  };
  const layouts = [], helped = [];
  let own = false, inUse = 'standard';
  const win = {
    document, location: { search, pathname: '/try/bimcraft' }, navigator: { webdriver }, Event, CustomEvent, localStorage: storageOf(store), MutationObserver: watcher(page),
    performance: { now: () => clock.now }, setTimeout: (f, ms = 0) => { clock.timers.push({ f, at: clock.now + ms }); }, matchMedia: () => ({ matches: phone }),
    addEventListener: (type, f) => hub.addEventListener(type, f), dispatchEvent: (e) => hub.dispatchEvent(e),
    ccShellWorkspace: { scope: () => scope, hasOwn: () => own, setPerApp: (on) => { own = on; layouts.push('this app'); }, set: (key) => { inUse = key; layouts.push(key); }, get: () => inUse },
    cadcraftHelp: { open: (id) => helped.push(id) },
  };
  win.window = win;
  // the layout engine, for the card's "Choose your layout" step
  const startEngine = () => { win.ccWorkspaceEngine = { layouts: () => ANSWER_LAYOUTS.map((key) => ({ key, name: 'the ' + key + ' layout', ok: true })), exportText: () => ({ text: '{"blocks":[]}' }) }; };
  if (engine) startEngine();
  if (card && !stands.bare) vm.runInNewContext(CARD, win);
  /** The page's clock goes on: every timer due by then, in order. */
  const run = (ms = 9000) => {
    const end = clock.now + ms;
    for (;;) {
      const next = clock.timers.filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      clock.timers.splice(clock.timers.indexOf(next), 1); clock.now = Math.max(clock.now, next.at);
      next.f(); page.flush();
    }
    clock.now = end;
  };
  const radios = () => parts.body.all().filter((n) => n.attrs?.name === 'bc-way');
  const radio = (id) => radios().find((n) => n.value === id);
  const pick = (id) => { const r = radio(id); if (!r) return ok(false, 'the card has the answer ' + id); r.checked = true; r.emit('click'); r.emit('change'); };
  const ticks = () => parts.body.all().filter((n) => n.attrs?.type === 'checkbox');
  const title = () => parts.title.textContent;
  const offer = () => body.kids.find((k) => !k.gone);
  const offerButton = (k) => offer()?.all().find((n) => n.dataset?.k === k);
  const show = (step) => { win.cadcraftNewHere.open(step); page.flush(); };
  const previews = () => parts.body.all().filter((n) => n.attrs?.name === 'nh-look');
  const asks = () => open() && title() === t('howwork.title') && radios().length === 4 && !previews().length;
  const open = () => root.dataset.open === '1';
  return { win, store, used, page, root, parts, hub, focused, layouts, helped, clock, run, startEngine, radios, radio, pick, ticks, title, offer, offerButton, show, previews, asks, open };
}

/** BimCraft's Settings: the section, the Assistants tick and the DWG start view beside it. */
function settings() {
  const els = {};
  for (const [s, tag] of [['[name="bcHowWork"]', 'select'], ['[data-bc-howwork-what]', 'p'], ['[data-bc-howwork-ask]', 'button'], ['[name="bcAssist"]', 'input'], ['[name="bcDwgStart"][value="2d"]', 'input'], ['[name="bcDwgStart"][value="3d"]', 'input']]) els[s] = node(tag);
  const dlg = { els, closed: 0, ticked: [], dwg: '3d', querySelector: (s) => els[s] || null, close() { this.closed++; } };
  els['[name="bcAssist"]'].addEventListener('change', () => dlg.ticked.push(els['[name="bcAssist"]'].checked));
  els['[name="bcDwgStart"][value="3d"]'].checked = true;
  for (const v of ['2d', '3d']) els[`[name="bcDwgStart"][value="${v}"]`].addEventListener('change', () => { dlg.dwg = v; els[`[name="bcDwgStart"][value="${v === '2d' ? '3d' : '2d'}"]`].checked = false; });
  return dlg;
}
const mount = (v, dlg = settings(), more = {}) => { const views = []; const how = H.mountHowWork({ t, settingsDlg: dlg, view: (x) => views.push(x), win: v.win, used: v.used, ...more }); return { how, views, dlg }; };
/** A visit with BimCraft started in it, the card's timer run. */
const start = (store, options) => { const v = visit(store, options), m = mount(v); v.run(); return { v, m }; };

section('the four answers');
{
  ok(H.ANSWERS.map((a) => a.id).join() === 'assistant,model,simple,drafting', 'assistant, by hand, simple 3D, 2D drafting');
  const want = { assistant: ['rail', '3d'], model: ['docked', 'plan'], simple: ['simple', '3d'], drafting: ['pro-cad1', 'plan'] };
  for (const [id, [layout, view]] of Object.entries(want)) {
    const v = visit({}, { card: false }), m = mount(v);
    m.how.choose(id);
    ok(v.layouts.join() === 'this app,' + layout && m.views.join() === view, id + ': the ' + layout + ' layout for BimCraft only, the model as ' + view, [v.layouts, m.views]);
    ok(m.dlg.dwg === (id === 'drafting' ? '2d' : '3d'), id + ': a DWG or DXF starts in ' + (id === 'drafting' ? '2D' : '3D, as before'), m.dlg.dwg);
    m.views.length = 0; m.how.opened();
    ok(m.views.join() === (view === '3d' ? '' : view), id + ': a model opened later shows that way too', m.views);
  }
  const v = visit({}, { card: false }), m = mount(v);
  m.how.opened();
  ok(m.views.length === 0 && v.layouts.length === 0 && m.how.current() === '', 'no answer: BimCraft opens as it always did');
  ok(m.how.choose('nonsense') === false && v.layouts.length === 0, 'an answer it does not know changes nothing');
  v.store['bimcraft.howwork'] = 'x<script>';
  ok(m.how.current() === '', 'and neither does one in storage');
  m.how.choose('drafting'); m.how.choose('simple');
  ok(m.dlg.dwg === '3d', 'leaving drafting gives the 3D start of a DWG back');
  const flat = settings(); flat.dwg = '2d';
  flat.els['[name="bcDwgStart"][value="2d"]'].checked = true; flat.els['[name="bcDwgStart"][value="3d"]'].checked = false;
  const own = mount(visit({}, { card: false }), flat);
  own.how.choose('drafting'); own.how.choose('model');
  ok(flat.dwg === '2d', 'a 2D start the person chose themselves stays when they change the answer', flat.dwg);
  const kept = visit({}, { card: false }); mount(kept).how.choose('drafting');
  const later = settings(); later.dwg = '2d';
  later.els['[name="bcDwgStart"][value="2d"]'].checked = true; later.els['[name="bcDwgStart"][value="3d"]'].checked = false;
  mount(visit(kept.store, { card: false }), later).how.choose('model');
  ok(later.dwg === '3d', 'and one the answer set is taken back on a later visit too', later.dwg);
  const none = mount(visit({}, { card: false })); none.how.choose('drafting'); none.how.choose('');
  ok(none.dlg.dwg === '3d', '"Not chosen" gives it back too', none.dlg.dwg);
  const hand = mount(visit({}, { card: false })); hand.how.choose('drafting');
  const pickStart = (value) => { const box = hand.dlg.els[`[name="bcDwgStart"][value="${value}"]`]; box.checked = true; box.emit('change'); };   // the person, in Settings
  pickStart('3d'); pickStart('2d'); hand.how.choose('model');
  ok(hand.dlg.dwg === '2d', 'a start picked by hand after the answer is the person\'s: it stays', hand.dlg.dwg);
  const order = [], told = settings();
  told.els['[name="bcDwgStart"][value="2d"]'].addEventListener('change', () => order.push('dwg'));
  mount(visit({}, { card: false }), told, { refresh: () => order.push('read') }).how.choose('drafting');
  ok(order.join() === 'read,dwg', 'the stored settings are read again before the answer changes one', order);
  ok(/refresh: \(\) => ST\.rereadSettings\?\.\(\)/.test(src('bimcraft.js')) && /ST\.rereadSettings = reread;/.test(src('bimcraft.js')), 'BimCraft reads its settings again for the card');
  const every = visit({}, { card: false, scope: 'all' }); mount(every).how.choose('model');
  ok(every.layouts.join() === 'docked', 'with one layout kept for every app, the answer keeps it that way', every.layouts);
  const blocked = visit({}, { card: false });
  blocked.win.localStorage = { getItem: () => { throw new Error('private'); }, setItem: () => { throw new Error('private'); }, removeItem: () => { throw new Error('private'); } };
  const p = mount(blocked); p.how.choose('drafting');
  ok(p.how.current() === 'drafting', 'a private window keeps the answer for the visit');
}

section('how an open model is shown');
{
  const shown = (how, over) => {
    const calls = [], queued = [];
    const ST = { mode: 'ifc', model: { storeys: [{ id: 1 }] }, workspace: null, modelUi: { showAs: (x) => calls.push('view ' + x) }, ...over };
    if (ST.workspace) Object.assign(ST.workspace, { activatePlanWhenReady: () => calls.push('tab plan'), activate3d: () => calls.push('tab 3d') });
    H.showModel(how, ST, (f) => queued.push(f));
    const before = calls.length;
    for (const f of queued) f();
    return { calls: calls.join(), before };
  };
  ok(shown('plan').calls === 'view plan' && shown('3d').calls === 'view 3d', 'classic screen: the plan, or 3D');
  ok(shown('plan', { workspace: { tabs: false } }).calls === 'view plan', 'a layout without view tabs: the same');
  const tabbed = shown('plan', { workspace: { tabs: true } });
  ok(tabbed.calls === 'tab plan' && tabbed.before === 0, 'view tabs: the plan tab, after the frame that lays the tabs out', tabbed);
  ok(shown('3d', { workspace: { tabs: true } }).calls === 'tab 3d', 'view tabs: the {3D} tab');
  ok(shown('plan', { model: { storeys: [] } }).calls === '' && shown('plan', { model: {} }).calls === '', 'a model without levels stays in 3D: there is no plan to show');
  ok(shown('3d', { model: { storeys: [] } }).calls === 'view 3d', 'and can still be asked for 3D');
  ok(shown('plan', { mode: 'dwg' }).calls === '' && shown('plan', { model: null }).calls === '', 'a DWG, or nothing open: left alone');
  ok(/ST\.workspace\?\.opened\(\);\s*if \(!adopt\) ST\.howWork\?\.opened\(\);/.test(src('ifc-open-ui.js')), 'a model that opens is shown the way the answer says; one whose tab comes forward is left to its tab');
  for (const frame of ['', 'app-shell embed-frame embed-look']) {
    const m = mount(visit({ 'bimcraft.howwork': 'model' }, { card: false, frame }));
    m.how.opened();
    ok(m.views.join() === (frame ? '' : 'plan'), frame ? 'in a frame of another web page a model opens as that page expects, whatever the answer' : 'by hand: a model that opens shows its plan', m.views);
  }
  ok(/view: \(how\) => showModel\(how, ST\)/.test(src('bimcraft.js')), 'BimCraft hands the answer\'s view to showModel');
  ok(/get tabs\(\) \{ return tracks\(\); \}/.test(src('workspace-bimcraft.js')), 'the workspace says whether it shows views as tabs');
  ok(/showAs\(how\) \{[^}]*setLayout\(how\)/.test(src('model-ui.js')), 'the classic screen shows it as the View group\'s buttons do');
}

section('Settings › BimCraft › How you work');
{
  const v = visit({ 'bimcraft.howwork': 'model' }, { card: false }), m = mount(v);
  const select = m.dlg.els['[name="bcHowWork"]'], said = m.dlg.els['[data-bc-howwork-what]'];
  ok(select.value === 'model' && said.textContent === t('howwork.model.what'), 'shows the stored answer', [select.value, said.textContent]);
  select.value = 'drafting'; select.emit('change');
  ok(v.store['bimcraft.howwork'] === 'drafting' && v.layouts.includes('pro-cad1') && said.textContent === t('howwork.drafting.what'), 'changing it sets the new answer up');
  select.value = ''; select.emit('change');
  ok(!('bimcraft.howwork' in v.store) && m.how.current() === '' && said.textContent === '', 'back to "Not chosen"');
  const again = visit({ 'bimcraft.howwork': 'model' }), s = mount(again);
  s.dlg.els['[data-bc-howwork-ask]'].emit('click');
  again.page.flush();
  ok(s.dlg.closed === 1 && again.asks() && again.radio('model').checked, '"Show the question again" closes Settings and opens the card at the question, the answer in force picked', again.title());
  const listed = [...(src('settings.inc').match(/<select id="bc-howwork"[\s\S]*?<\/select>/)?.[0] || '').matchAll(/value="([a-z]+)"/g)].map((x) => x[1]).join();
  ok(listed === H.ANSWERS.map((a) => a.id).join(), 'the section lists the same four answers');
  const asked = [...(src('how-work.js') + src('how-work-card.js') + src('settings.inc')).matchAll(/'((?:set\.)?howwork\.[a-z.]*[a-z])'/g)].map((x) => x[1]);
  const own = [...asked, ...H.ANSWERS.flatMap((a) => ['howwork.' + a.id, 'howwork.' + a.id + '.what'])];
  const missing = [...own.filter((k) => !EN[k] || !EN['@context'][k]), ...['set.assist.on'].filter((k) => !EN[k])];
  ok(asked.length > 8 && missing.length === 0, 'every word it shows is in en.json with its context', missing);
}

section('another tab, and storage that cannot be written');
{
  const v = visit({ 'bimcraft.howwork': 'model' }, { card: false }), m = mount(v);
  const select = m.dlg.els['[name="bcHowWork"]'], said = m.dlg.els['[data-bc-howwork-what]'];
  v.store['bimcraft.howwork'] = 'simple';   // as another tab would
  v.hub.dispatchEvent({ type: 'storage', key: 'bimcraft.howwork' });
  ok(select.value === 'simple' && said.textContent === t('howwork.simple.what'), 'an answer changed in another tab shows in Settings', [select.value, said.textContent]);
  delete v.store['bimcraft.howwork'];
  v.hub.dispatchEvent({ type: 'storage', key: null });
  ok(select.value === '' && said.textContent === '', 'and so does a cleared storage', select.value);

  const shut = visit({}, { card: false });
  shut.win.localStorage = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => { throw new Error('blocked'); } };
  const b = mount(shut);
  b.how.choose('drafting'); b.how.choose('model');
  ok(b.dlg.dwg === '3d' && b.how.current() === 'model', 'blocked storage: leaving drafting still gives the 3D start of a DWG back', [b.dlg.dwg, b.how.current()]);

  const full = visit({ 'bimcraft.howwork': 'model' }, { card: false });
  full.win.localStorage = Object.assign(storageOf(full.store), { setItem: () => { throw new Error('full'); } });
  const u = mount(full), list = u.dlg.els['[name="bcHowWork"]'];
  list.value = 'drafting'; list.emit('change');
  ok(list.value === 'drafting' && u.how.current() === 'drafting', 'full storage: a new pick stays for the visit', [list.value, u.how.current()]);
  list.value = 'simple'; list.emit('change');
  ok(u.dlg.dwg === '3d', 'and leaving drafting there gives the 3D start back', u.dlg.dwg);
  full.store['bimcraft.howwork'] = 'assistant';
  full.hub.dispatchEvent({ type: 'storage', key: 'bimcraft.howwork' });
  ok(list.value === 'assistant', 'a later change in another tab is the newer one', list.value);
}

section('the welcome card asks on a first visit');
{
  const { v, m } = start();
  ok(v.asks(), 'the card opens by itself at the question', v.title());
  ok(v.radios().map((r) => r.value).join() === 'assistant,model,simple,drafting' && v.radios().every((r) => !r.checked), 'four answers, none picked');
  ok(!v.offer() && v.page.active === null, 'in place of the one-line offer, and the keyboard stays where it was');
  v.pick('drafting');
  ok(v.store['bimcraft.howwork'] === 'drafting' && v.layouts.includes('pro-cad1') && m.views.join() === 'plan', 'picking an answer sets it up at once');
  ok(v.ticks().length === 0, 'no assistant tick on another answer');
  v.radio('drafting').focus(); v.root.hidePopover(); v.root.showPopover(); v.focused.length = 0; v.run(200);
  ok(v.root.open && v.focused.at(-1) === v.radio('drafting'), 'after the layout switch the card is on top again, the keyboard on the answer');
  v.layouts.length = 0; v.radio('drafting').emit('click');
  ok(v.layouts.join() === 'pro-cad1', 'a click on the answer in force sets its screen up again', v.layouts);
  v.pick('assistant');
  const [tick] = v.ticks(), real = m.dlg.els['[name="bcAssist"]'];
  ok(tick && !tick.checked && !real.checked && m.dlg.ticked.length === 0, 'the assistant answer switches nothing on: its tick is empty');
  ok(v.parts.body.text.includes(t('howwork.assistant.connect')) && v.parts.body.text.includes(t('howwork.assistant.off')), 'it says how one connects and that the tick starts off');
  ok(v.parts.body.all().some((n) => (n.attrs?.class || '').split(' ').includes('shell-assist') && n.all().includes(tick)), 'and an assistant cannot press the tick (host.js keeps .shell-assist off limits)');
  if (tick) { tick.checked = true; tick.emit('change'); }
  ok(real.checked && m.dlg.ticked.join() === 'true', 'ticking it is the Settings tick');
  v.parts.body.all().find((n) => n.tagName === 'BUTTON' && n.text === t('howwork.assistant.help'))?.emit('click');
  ok(!v.open() && v.helped.join() === 'assistants', '"How assistants work" puts the card away and opens that help page', v.helped);
}
{
  const typing = visit(); mount(typing);
  const line = node('input', typing.page); line.focus(); typing.run();
  ok(typing.asks() && typing.page.active === line, 'someone typing keeps the keyboard when the card comes');
  typing.hub.emit('cc-work-started');
  ok(!typing.open() && typing.page.active === line, 'and when it goes');
  const drawing = visit(); node('input', drawing.page).focus(); mount(drawing); drawing.run();
  const plan = node('canvas', drawing.page); plan.focus(); drawing.hub.emit('cc-work-started');
  ok(!drawing.open() && drawing.page.active === plan, 'also when they went somewhere else in between');
  const soon = visit(); mount(soon); soon.run(3400);
  ok(soon.asks() && !soon.offer(), 'it comes before the one-line offer would, so the offer does not flash up first');
}
{
  const { v } = start();
  v.parts.next.emit('click');
  ok(v.title() !== t('howwork.title') && v.open(), 'Next goes on to the rest of the tour');
  v.parts.close.emit('click');
  const { v: next } = start(v.store);
  ok(!next.open() && !next.offer(), 'closed without an answer: it does not come back by itself');
  next.show(0); next.parts.next.emit('click');
  ok(next.asks(), 'Help\'s "I\'m new…" has it as the card\'s second step', next.title());
  next.store['bimcraft.howwork'] = 'simple';
  next.show(1);
  ok(next.radios().find((r) => r.checked)?.value === 'simple', 'with the answer in force picked');
}
{
  const first = visit(); mount(first);   // the browser is closed before the card shows
  const { v } = start(first.store);
  ok(v.asks(), 'a first visit that ended too soon: asked on the next one');
  v.hub.emit('cc-work-started');
  ok(!v.open() && v.store['bimcraft.howwork.ask'] === '1' && !v.store['cc-newhere'], 'starting to draw puts the card away and records nothing');
  ok(start(v.store).v.asks(), 'so it asks again next time');
  const busy = visit(); mount(busy); busy.hub.emit('cc-work-started'); busy.run();
  ok(!busy.open(), 'and not over someone already drawing');
  const reading = start({ 'bimcraft.input': '{}' }).v;
  reading.show(1); reading.hub.emit('cc-work-started');
  ok(reading.asks(), 'a card opened from Help stays while drawing');
}
{
  const { v } = start({ 'cc-newhere': 'done' });
  ok(v.asks(), 'the tour taken in another app: still asked on BimCraft\'s first visit');
  v.parts.close.emit('click');
  ok(!start(v.store).v.open(), 'once');
  ok(!start({ 'cc-newhere': 'skipped' }).v.open(), 'someone who said no to the tour, here or in another app, is not asked by itself');
  const old = start({ 'bimcraft.input': '{}' });
  ok(!old.v.open() && !!old.v.offer(), 'someone who used BimCraft before keeps their screen: no card by itself, the one-line offer as before');
  old.v.offerButton('start').emit('click'); old.v.parts.next.emit('click');
  ok(old.v.asks(), 'and finds the question in the card');
  ok(!start({ 'bimcraft.settings': '{}', 'cc-newhere': 'done' }).v.open(), 'whatever BimCraft kept counts as used');
  const off = start({ 'cc-tours': 'off' });
  ok(!off.v.open() && !off.v.offer(), 'not with first-time tours off');
  const quiet = start({}, { search: '?nonewhere' });
  ok(!quiet.v.open() && !quiet.v.offer(), 'nor on ?nonewhere pages');
  ok(!start({}, { webdriver: true }).v.open(), 'nor by itself under automation (page tests)');
  ok(!start({}, { classWindow: true }).v.open(), 'nor in a class window');
  ok(!start({}, { frame: 'embed-frame embed-look' }).v.open() && !start({}, { frame: 'app-embedded' }).v.open(), 'nor in a frame of another page');
  let dialog = true;
  const waits = visit({}, { dialog: () => dialog }); mount(waits); waits.run();
  const before = waits.open(); dialog = false; waits.run();
  ok(!before && waits.asks(), 'a dialog or the recovery card is open: the question waits for it');
}
{
  const { v } = start({}, { phone: true });
  ok(!v.open() && !!v.offer(), 'on a phone the card has no layout step: the one-line offer, as before');
  v.offerButton('start').emit('click');
  const titles = []; for (let i = 0; i < 10 && v.open(); i++) { titles.push(v.title()); v.parts.next.emit('click'); }
  ok(titles.length > 3 && !titles.includes(t('howwork.title')) && v.store['bimcraft.howwork.ask'] === '1', 'its steps are the shell\'s own, and the question is still to be asked on a wider screen', titles);
  ok(/@media \(max-width: 760px\) \{ \[data-bc-howwork-ask\] \{ display: none; \} \}/.test(src('bimcraft.css')), 'Settings has the list there, without the button that opens the card');
}
{
  const s = (keys) => H.usedBefore(storageOf(Object.fromEntries(keys.map((k) => [k, '1']))));
  ok(!s([]) && !s(['cc-newhere', 'cc-workspace', 'markupcraft.input', 'cc-lessons:cadcraft']), 'other apps\' and shared keys are not a sign of BimCraft');
  ok(s(['bimcraft.input']) && s(['cc-lessons:bimcraft']), 'BimCraft\'s own are');
  ok(!H.usedBefore({ get length() { throw new Error('blocked'); } }), 'blocked storage reads as a first visit');
}

{
  const v = visit(), order = [], dlg = settings();
  dlg.els['[name="bcAssist"]'].addEventListener('change', () => order.push('tick'));
  mount(v, dlg, { refresh: () => order.push('read') }); v.run();
  v.pick('assistant'); order.length = 0;
  const [tick] = v.ticks(); if (tick) { tick.checked = true; tick.emit('change'); }
  ok(order.join() === 'read,tick', 'the card\'s tick reads the stored settings first, so it saves over nothing newer', order);
}
{
  // the module looks for an earlier visit as it loads: a fresh copy of it for each case
  const load = async (kept, tag) => { globalThis.window = { localStorage: storageOf(kept) }; try { return await import(pathToFileURL(path.join(APP, 'how-work.js')).href + '?' + tag); } finally { delete globalThis.window; } };
  for (const [tag, kept, asks] of [['first', {}, true], ['returning', { 'bimcraft.input': '{}' }, false]]) {
    const own = await load(kept, tag), v = visit({});
    own.mountHowWork({ t, win: v.win });
    v.run();
    ok(v.asks() === asks, (asks ? 'a first visit' : 'someone who used BimCraft before') + ', as the module itself finds out', v.title());
  }
}

section('the card asks about the screen once');
{
  /** Every step of the card, from the first one by Next: its title, whether it has layout previews, the layout its list names. */
  const steps = (v) => {
    const seen = []; v.show(0);
    for (let i = 0; i < 10 && v.open(); i++) { const list = v.parts.body.querySelector('#nh-layout'); seen.push({ title: v.title(), previews: v.previews().length, layout: list?.value }); v.parts.next.emit('click'); }
    return seen;
  };
  const LOOKS = 'Choose your layout';
  const plain = visit(); plain.run();
  const shell = steps(plain);
  ok(shell[1]?.title === LOOKS && shell[1].previews > 1, 'the shell\'s own card has "Choose your layout" as its second step', shell);
  for (const [answer, layout] of [['', 'standard'], ...H.ANSWERS.map((a) => [a.id, a.layout])]) {
    const v = visit(answer ? { 'bimcraft.howwork': answer } : {}), m = mount(v);
    if (answer) m.how.choose(answer);
    const seen = steps(v);
    ok(seen.length === shell.length && seen[1].title === t('howwork.title') && seen.every((s, i) => s.title !== LOOKS && !s.previews && (i === 1 || s.title === shell[i].title)),
      (answer || 'no answer') + ': BimCraft\'s card asks how you want to work in that step\'s place, and never for a layout again', seen);
    ok(seen.find((s) => s.layout)?.layout === layout, (answer || 'no answer') + ': the card\'s Settings step names the layout in use', seen.find((s) => s.layout));
  }
  const { v } = start();
  v.pick('model'); v.parts.next.emit('click'); v.show(1);
  ok(v.asks() && v.radio('model').checked, 'going back to the step shows the answer picked');
}

section('a slow start');
{
  const late = visit(); late.run(6000);
  ok(!!late.offer(), 'BimCraft is not there yet: the shell\'s offer shows');
  mount(late); late.run();
  ok(late.asks() && !late.offer(), 'when it is, the question takes the offer\'s place');
  const no = visit(); no.run(6000);
  no.offerButton('no')?.emit('click');
  mount(no); no.run();
  ok(!no.open() && !no.offer(), '"No thanks" to the early offer counts for the question too: nothing pops up later');
  const there = visit(); there.run(6000);
  there.offerButton('start')?.emit('click'); there.parts.next.emit('click');
  mount(there); there.page.flush();
  ok(there.asks(), 'someone already at the layout step gets the question there');
  const reads = visit(); reads.run(6000);
  reads.offerButton('start')?.emit('click');
  mount(reads); reads.run();
  ok(reads.open() && reads.title() === 'shell.newhere.welcome.h', 'and someone reading the step before it is not moved on', reads.title());
  const slow = visit({}, { engine: false }); mount(slow); slow.run(3400);
  const early = slow.open(); slow.startEngine(); slow.run(1000);
  ok(!early && slow.asks(), 'BimCraft\'s layouts are not ready: the card waits for them');
  const never = visit({}, { engine: false }); mount(never); never.run(60000);
  ok(!never.open() && !!never.offer(), 'no layouts at all: the shell\'s offer, as before');
  const bare = visit({}, { bare: true }), b = mount(bare); bare.run();
  ok(b.how.choose('simple') === true && bare.layouts.includes('simple'), 'a page without the card: Settings still works');
}
{
  const { v } = start();
  v.win.ccScreenTour = { has: () => true, open() {} };
  let button = null;
  for (let i = 0; i < 8 && !button; i++) { button = v.parts.body.all().find((n) => n.dataset?.k === 'tour'); if (!button) v.parts.next.emit('click'); }
  button?.emit('click');
  ok(!!button && !v.open() && !('bimcraft.howwork.ask' in v.store), 'leaving by "Tour of the screen" counts as asked');
}

console.log('\n' + (fail ? 'FAILED' : 'PASSED') + ': ' + pass + ' checks passed' + (fail ? ', ' + fail + ' failed' : ''));
process.exit(fail ? 1 : 0);
