#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-how-work.mjs — "How do you want to work?" (how-work.js): the four answers and what each sets up, how an
 * open model is shown, Settings › BimCraft › How you work, and the welcome card (the shell's app-newhere.js) asking: by itself on
 * a first visit only, not again once answered or closed, again from Help. The real card script and the real module, on a small
 * stand-in page.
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
function node(tag, focused = []) {
  return {
    nodeType: 1, tagName: String(tag).toUpperCase(), attrs: {}, kids: [], on: {}, dataset: {}, style: {}, textContent: '', value: '', checked: false, open: false,
    set className(v) { this.attrs.class = v; }, get className() { return this.attrs.class || ''; },
    setAttribute(k, v) { this.attrs[k] = String(v); if (k.startsWith('data-')) this.dataset[camel(k.slice(5))] = String(v); if (k === 'value') this.value = String(v); },
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
    hasAttribute(k) { return k in this.attrs; },
    addEventListener(type, f) { (this.on[type] ||= []).push(f); },
    removeEventListener(type, f) { this.on[type] = (this.on[type] || []).filter((x) => x !== f); },
    dispatchEvent(e) { for (const f of this.on[e.type] || []) f(e); return true; },
    emit(type, extra = {}) { this.dispatchEvent({ type, target: this, preventDefault() {}, stopPropagation() {}, ...extra }); },
    append(...k) { this.kids.push(...k.map((x) => (x?.nodeType ? x : words(String(x))))); },   // as the DOM does
    replaceChildren(...k) { this.kids = []; this.append(...k); },
    remove() { this.gone = true; },
    focus() { focused.push(this); },
    click() { this.emit('click'); },
    showPopover() { this.open = true; }, hidePopover() { this.open = false; },
    matches(s) { return s === ':popover-open' && this.open; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0 }; },
    closest() { return null; },
    get classList() { return { contains: (c) => (this.attrs.class || '').split(' ').includes(c) }; },
    all() { return this.kids.flatMap((k) => [k, ...k.all()]); },
    get text() { return this.textContent + this.kids.map((k) => k.text).join(''); },
  };
}
const ANSWER_LAYOUTS = H.ANSWERS.map((a) => a.layout);
const storageOf = (store) => ({
  get length() { return Object.keys(store).length; },
  key: (i) => Object.keys(store)[i] ?? null,
  getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; },
});

/**
 * One visit: the card script loaded into a page that keeps `store` from the last one. As in a browser, the module reads what
 * BimCraft kept before this visit (`used`), and every visit then keeps its input style.
 */
function visit(store = {}, { search = '', card = true, phone = false, webdriver = false, scope = 'app', engine = false } = {}) {
  const used = H.usedBefore(storageOf(store));
  store['bimcraft.input'] ||= '{}';
  const focused = [], timers = [], hub = node('window'), body = node('body');
  const root = node('aside', focused), parts = {};
  for (const [k, v] of Object.entries({ 'data-app': 'bimcraft', 'data-name': 'BimCraft', class: 'newhere tour-toast' })) root.setAttribute(k, v);
  for (const k of ['body', 'title', 'step', 'dots', 'back', 'next', 'skip', 'close']) parts[k] = node('div', focused);
  root.querySelector = (s) => parts[s.match(/data-newhere-([a-z]+)/)[1]];
  const document = {
    body, activeElement: body, documentElement: node('html'), querySelectorAll: () => [], getElementById: () => null, addEventListener() {},
    querySelector: (s) => (s === '[data-newhere]' ? root : null),
    createElement: (tag) => node(tag, focused), createElementNS: (_, tag) => node(tag, focused), createTextNode: words,
  };
  const layouts = [], helped = [];
  let own = false;
  const win = {
    document, location: { search, pathname: '/try/bimcraft' }, navigator: { webdriver }, Event, CustomEvent, localStorage: storageOf(store),
    setTimeout: (f) => { timers.push(f); }, matchMedia: () => ({ matches: phone }),
    addEventListener: (type, f) => hub.addEventListener(type, f), dispatchEvent: (e) => hub.dispatchEvent(e),
    ccShellWorkspace: { scope: () => scope, hasOwn: () => own, setPerApp: (on) => { own = on; layouts.push('this app'); }, set: (key) => layouts.push(key), get: () => 'standard' },
    cadcraftHelp: { open: (id) => helped.push(id) },
  };
  win.window = win;
  // the layout engine, for the card's "Choose your layout" step
  if (engine) win.ccWorkspaceEngine = { layouts: () => ANSWER_LAYOUTS.map((key) => ({ key, name: key, ok: true })), exportText: () => ({ text: '{"blocks":[]}' }) };
  if (card) vm.runInNewContext(CARD, win);
  const run = () => { for (const f of timers.splice(0)) f(); };
  const radios = () => parts.body.all().filter((n) => n.attrs?.name === 'nh-way');
  const radio = (id) => radios().find((n) => n.value === id);
  const pick = (id) => { const r = radio(id); if (!r) return ok(false, 'the card has the answer ' + id); r.checked = true; r.emit('click'); r.emit('change'); };
  const ticks = () => parts.body.all().filter((n) => n.attrs?.type === 'checkbox');
  const title = () => parts.title.textContent;
  const offer = () => body.kids.find((k) => !k.gone);
  const offerButton = (k) => offer()?.all().find((n) => n.dataset?.k === k);
  return { win, store, used, root, parts, hub, focused, layouts, helped, timers, run, radios, radio, pick, ticks, title, offer, offerButton, open: () => root.dataset.open === '1' };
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
  ok(/ST\.workspace\?\.opened\(\);\s*ST\.howWork\?\.opened\(\);/.test(src('ifc-open-ui.js')), 'a model that opens is shown the way the answer says');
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
  let opened = null; v.win.cadcraftNewHere = { open: (step) => { opened = step; } };
  m.dlg.els['[data-bc-howwork-ask]'].emit('click');
  ok(m.dlg.closed === 1 && opened === 0, '"Show the question again" closes Settings and opens the card at the question');
  const listed = [...(src('settings.inc').match(/<select id="bc-howwork"[\s\S]*?<\/select>/)?.[0] || '').matchAll(/value="([a-z]+)"/g)].map((x) => x[1]).join();
  ok(listed === H.ANSWERS.map((a) => a.id).join(), 'the section lists the same four answers');
  const asked = [...(src('how-work.js') + src('settings.inc')).matchAll(/'((?:set\.)?howwork\.[a-z.]*[a-z])'/g)].map((x) => x[1]);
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
  ok(v.open() && v.title() === t('howwork.title'), 'the card opens by itself at the question', v.title());
  ok(v.radios().map((r) => r.value).join() === 'assistant,model,simple,drafting' && v.radios().every((r) => !r.checked), 'four answers, none picked');
  ok(!v.offer() && v.focused.length === 0, 'in place of the one-line offer, and without taking the keyboard');
  v.pick('drafting');
  ok(v.store['bimcraft.howwork'] === 'drafting' && v.layouts.includes('pro-cad1') && m.views.join() === 'plan', 'picking an answer sets it up at once');
  ok(v.ticks().length === 0, 'no assistant tick on another answer');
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
  const { v } = start();
  v.parts.next.emit('click');
  ok(v.title() !== t('howwork.title') && v.open(), 'Next goes on to the rest of the tour');
  v.parts.close.emit('click');
  const { v: next } = start(v.store);
  ok(!next.open() && !next.offer(), 'closed without an answer: it does not come back by itself');
  next.win.cadcraftNewHere.open(0);
  ok(next.open() && next.title() === t('howwork.title'), 'Help\'s "I\'m new…" asks it again');
  next.store['bimcraft.howwork'] = 'simple';
  next.win.cadcraftNewHere.open(0);
  ok(next.radios().find((r) => r.checked)?.value === 'simple', 'with the answer in force picked');
}
{
  const first = visit(); mount(first);   // the browser is closed before the card shows
  const { v } = start(first.store);
  ok(v.open() && v.title() === t('howwork.title'), 'a first visit that ended too soon: asked on the next one');
  v.hub.emit('cc-work-started');
  ok(!v.open() && !v.store['cc-newhere.work.bimcraft'] && !v.store['cc-newhere'], 'starting to draw puts the card away and records nothing');
  ok(start(v.store).v.open(), 'so it asks again next time');
  const busy = visit(); mount(busy); busy.hub.emit('cc-work-started'); busy.run();
  ok(!busy.open(), 'and not over someone already drawing');
}
{
  const { v } = start({ 'cc-newhere': 'done' });
  ok(v.open() && v.title() === t('howwork.title'), 'the tour taken in another app: still asked on BimCraft\'s first visit');
  const old = start({ 'bimcraft.input': '{}' });
  ok(!old.v.open() && !!old.v.offer(), 'someone who used BimCraft before keeps their screen: no card by itself, the one-line offer as before');
  old.v.win.cadcraftNewHere.open(0);
  ok(old.v.title() === t('howwork.title') && old.v.radios().length === 4, 'and finds the question in Help');
  ok(!start({ 'bimcraft.settings': '{}', 'cc-newhere': 'skipped' }).v.open(), 'whatever BimCraft kept counts as used');
  const off = start({ 'cc-tours': 'off' });
  ok(!off.v.open() && !off.v.offer(), 'not with first-time tours off');
  const quiet = start({}, { search: '?nonewhere' });
  ok(!quiet.v.open() && !quiet.v.offer(), 'nor on ?nonewhere pages');
  ok(!start({}, { webdriver: true }).v.open(), 'nor by itself under automation (page tests)');
  const phone = start({}, { phone: true });
  ok(phone.v.open() && phone.v.parts.body.text.includes(t('howwork.text.phone')), 'on a phone it says the screen layout stays', phone.v.title());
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
    const own = await load(kept, tag), v = visit({}, { card: false });
    own.mountHowWork({ t, win: v.win });
    ok(v.win.ccShellWork.due() === asks, (asks ? 'a first visit' : 'someone who used BimCraft before') + ', as the module itself finds out', v.win.ccShellWork.due());
  }
}

section('apps without answers, and slow ones');
{
  const v = visit(); v.run();
  ok(!v.open() && !!v.offer(), 'an app that lists no answers gets the one-line offer, as before');
  v.win.cadcraftNewHere.open(0);
  ok(v.open() && v.title() === 'shell.newhere.welcome.h', 'and its card starts at Welcome', v.title());
  const other = visit(); other.run();
  other.win.ccShellWork = { app: 'markupcraft', title: () => 'x', text: () => 'x', answers: () => [{ id: 'x', icon: 'box', name: 'x', what: 'x' }], current: () => '', choose() {} };
  other.win.cadcraftNewHere.open(0);
  ok(other.title() === 'shell.newhere.welcome.h', 'another app\'s answers are not asked');
  const late = visit(); late.run();
  ok(!!late.offer(), 'answers that are not there yet: the offer shows');
  mount(late); late.run();
  ok(late.open() && !late.offer() && late.title() === t('howwork.title'), 'when they arrive, the question takes its place');
  const no = visit(); no.run();
  no.offerButton('no')?.emit('click');
  mount(no); no.run(); no.run();
  ok(!no.open() && !no.offer(), '"No thanks" to the early offer also answers the question: nothing pops up later');
}
{
  const { v } = start();
  v.win.ccScreenTour = { has: () => true, open() {} };
  let button = null;
  for (let i = 0; i < 8 && !button; i++) { button = v.parts.body.all().find((n) => n.dataset?.k === 'tour'); if (!button) v.parts.next.emit('click'); }
  button?.emit('click');
  ok(!!button && !v.open() && v.store['cc-newhere.work.bimcraft'] === '1', 'leaving by "Tour of the screen" counts as asked');
}

section('the card asks about the screen once');
{
  /** The titles of the card's steps, from the first one, by Next. */
  const steps = (v) => { const seen = []; v.win.cadcraftNewHere.open(0); for (let i = 0; i < 10 && v.open(); i++) { seen.push(v.title()); v.parts.next.emit('click'); } return seen; };
  const looks = 'Choose your layout';
  const plain = visit({}, { engine: true }); plain.run();
  const before = steps(plain);
  ok(before.includes(looks), 'an app that lists no answers offers "Choose your layout", as before', before);
  const first = start({}, { engine: true }).v, asked = steps(first);
  ok(asked[0] === t('howwork.title') && !asked.includes(looks), 'where the card asks how you want to work, it does not ask for a layout again', asked);
  const answered = steps(start({ 'bimcraft.howwork': 'model' }, { engine: true }).v);
  ok(!answered.includes(looks) && answered.length === asked.length, 'nor once that is answered', answered);
}

console.log('\n' + (fail ? 'FAILED' : 'PASSED') + ': ' + pass + ' checks passed' + (fail ? ', ' + fail + ' failed' : ''));
process.exit(fail ? 1 : 0);
