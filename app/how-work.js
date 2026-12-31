/* SPDX-License-Identifier: Apache-2.0 */
/**
 * how-work.js — "How do you want to work?": BimCraft's four answers and the screen each one sets up.
 * The shell's welcome card (assets/js/app-newhere.js) asks it through window.ccShellWork: by itself on a first visit, again from
 * Help's "I'm new…". Settings › BimCraft › How you work changes the answer. An answer picks the screen layout (still changeable
 * in Settings › Global › Layout) and how a model opens: on its floor plan, or in 3D; drafting also starts a DWG or DXF in 2D.
 * Whoever used BimCraft before the question existed is not asked by itself, so their screen stays as it is.
 * Nothing is switched on for anyone: the assistant answer says how one connects and offers the Settings › Assistants tick,
 * empty until ticked. Stored in localStorage bimcraft.howwork (the answer), .ask ('1': a first visit's) and .dwg ('1': we set 2D).
 *
 *   mountHowWork({ t, settingsDlg, view, refresh, win, used }) → { current, choose, opened }
 *     view(how)   shows the open model as 'plan' | '3d' (showModel below; nothing when none is open)
 *     refresh()   reads the stored settings again: the card changes one with Settings shut, and another tab may have changed them
 *     used        BimCraft was used in this browser before this visit
 *     opened()    a model was opened or made
 *   showModel(how, ST, frame)   view() on BimCraft's state ST
 */
export const KEY = 'bimcraft.howwork';
const OWED = KEY + '.ask';
const TURNED = KEY + '.dwg';   // '1': the drafting answer turned the 2D start of a DWG on, so leaving it turns that off again

/** The answers: the screen layout each picks and how a model then opens. */
export const ANSWERS = Object.freeze([
  { id: 'assistant', icon: 'chat-square-dots', layout: 'rail', view: '3d' },
  { id: 'model', icon: 'building', layout: 'docked', view: 'plan' },
  { id: 'simple', icon: 'box', layout: 'simple', view: '3d' },
  { id: 'drafting', icon: 'rulers', layout: 'pro-cad1', view: 'plan' },
]);
const answerOf = (id) => ANSWERS.find((a) => a.id === id) || null;

/** BimCraft kept something in this browser on an earlier visit (each visit keeps at least its input style). */
export function usedBefore(storage) {
  try {
    for (let i = 0; i < storage.length; i++) { const k = String(storage.key(i)); if (k.startsWith('bimcraft.') || k.endsWith(':bimcraft')) return true; }
  } catch { /* blocked storage: as a first visit */ }
  return false;
}
// read as the module loads, before this visit keeps anything
const USED = (() => { try { return typeof window !== 'undefined' && usedBefore(window.localStorage); } catch { return false; } })();

/** Shows the open model as 'plan' or '3d', the way the screen in use does it. */
export function showModel(how, ST, frame = (f) => requestAnimationFrame(f)) {
  if (ST.mode !== 'ifc' || !ST.model) return;
  if (how === 'plan' && !ST.model.storeys?.length) return;   // no levels, no plan: 3D still shows the model
  const ws = ST.workspace;
  if (!ws?.tabs) ST.modelUi?.showAs(how);
  // view tabs: a layout just picked lays them out on the next frame, starting at {3D}, so ours opens after that
  else frame(() => (how === 'plan' ? ws.activatePlanWhenReady() : ws.activate3d()));
}

export function mountHowWork({ t, settingsDlg = null, view = () => {}, refresh = () => {}, win = window, used = USED }) {
  const doc = win.document;
  const unstored = new Map();   // what blocked or full storage did not take: kept for this visit, and newer than what is stored
  const read = (k) => { if (unstored.has(k)) return unstored.get(k); try { return win.localStorage.getItem(k); } catch { return null; } };
  const keep = (k, v) => { try { if (v === null) win.localStorage.removeItem(k); else win.localStorage.setItem(k, v); unstored.delete(k); } catch { unstored.set(k, v); } };
  const current = () => answerOf(read(KEY))?.id || '';
  // a first visit is owed the question, also when this visit ends before the answer
  if (!used) keep(OWED, '1');
  const due = () => !current() && !win.navigator?.webdriver && (!used || read(OWED) === '1');   // not by itself under automation (page tests)

  const make = (tag, props = {}, ...kids) => {
    const n = doc.createElement(tag);
    for (const [k, v] of Object.entries(props)) { if (k === 'className') n.className = v; else if (k === 'checked') n.checked = v; else n.setAttribute(k, v); }
    n.append(...kids);
    return n;
  };
  let ticking = false;
  /** Sets a box in Settings as a click there would, so its own handler saves it. */
  const tickSetting = (box, on) => {
    if (!box || box.checked === on) return;
    box.checked = on;
    ticking = true;
    box.dispatchEvent(new win.Event('change', { bubbles: true }));
    ticking = false;
  };

  const dwgBox = (v) => settingsDlg?.querySelector(`[name="bcDwgStart"][value="${v}"]`);
  /** Drafting starts a DWG or DXF in 2D too (Settings shows it). Leaving that answer gives the 3D start back, but only one it took. */
  function dwgStart(flat) {
    const box = dwgBox(flat ? '2d' : '3d');
    if (!box || (flat ? box.checked : !read(TURNED))) return;
    keep(TURNED, flat ? '1' : null);
    tickSetting(box, true);
  }
  // a start the person picks in Settings is theirs from then on
  for (const v of ['2d', '3d']) dwgBox(v)?.addEventListener('change', () => { if (!ticking) keep(TURNED, null); });

  const select = settingsDlg?.querySelector('[name="bcHowWork"]');
  const said = settingsDlg?.querySelector('[data-bc-howwork-what]');
  function sync() {
    const id = current();
    if (select) select.value = id;
    if (said) said.textContent = id ? t('howwork.' + id + '.what') : '';
  }

  function choose(id) {
    const a = answerOf(id);
    keep(KEY, a ? a.id : null);
    if (a) {
      const ws = win.ccShellWorkspace;
      if (ws) {
        // for BimCraft alone, unless the person keeps one layout for every app
        if (ws.scope?.() !== 'all' && ws.hasOwn && !ws.hasOwn()) ws.setPerApp?.(true);
        ws.set(a.layout);
      }
    }
    refresh();   // before a setting changes with Settings shut
    dwgStart(a?.id === 'drafting');
    if (a) view(a.view);
    sync();
    return !!a;
  }

  /** A model opens in 3D of itself, so only the plan answers have anything to do here. In a frame of another page the page decides. */
  function opened() { const a = answerOf(current()); if (a && a.view !== '3d' && !doc.body.classList.contains('embed-frame')) view(a.view); }

  /** Under the assistant answer: how one connects, and the same tick as Settings › Assistants. */
  function assistantNote() {
    const box = make('div', { className: 'nh-way-note shell-assist' });   // shell-assist: an assistant cannot press anything in here (host.js)
    box.append(make('p', {}, t('howwork.assistant.connect')));
    refresh();   // what the tick shows, and what it saves over, is what is stored now
    const real = settingsDlg?.querySelector('[name="bcAssist"]');
    if (real) {
      const tick = make('input', { type: 'checkbox', checked: real.checked });
      tick.addEventListener('change', () => { refresh(); tickSetting(real, tick.checked); });
      box.append(make('label', { className: 'nh-check' }, tick, ' ', t('set.assist.on')), make('p', { className: 'nh-note' }, t('howwork.assistant.off')));
    }
    const help = make('button', { type: 'button', className: 'nh-btn nh-sm' }, t('howwork.assistant.help'));
    help.addEventListener('click', () => { win.cadcraftNewHere?.close(); win.cadcraftHelp?.open('assistants'); });   // the card sits above the Help panel
    box.append(help);
    return box;
  }

  select?.addEventListener('change', () => choose(select.value));
  settingsDlg?.querySelector('[data-bc-howwork-ask]')?.addEventListener('click', () => { settingsDlg.close(); win.cadcraftNewHere?.open(0); });
  sync();
  // another tab changed something, or the storage was cleared
  win.addEventListener?.('storage', (e) => {
    if (e.key === null) unstored.clear(); else unstored.delete(e.key);
    if (e.key === null || e.key === KEY) sync();
  });

  win.ccShellWork = {
    app: 'bimcraft',
    title: () => t('howwork.title'),
    text: () => t(win.matchMedia?.('(max-width: 760px)').matches ? 'howwork.text.phone' : 'howwork.text'),
    answers: () => ANSWERS.map((a) => ({ id: a.id, icon: a.icon, name: t('howwork.' + a.id), what: t('howwork.' + a.id + '.what') })),
    current,
    due,
    choose,
    note: (id) => (id === 'assistant' ? assistantNote() : null),
  };
  win.dispatchEvent(new win.Event('cc-shell-work'));

  return { current, choose, opened };
}
