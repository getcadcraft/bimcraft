/* SPDX-License-Identifier: Apache-2.0 */
/**
 * how-work-card.js — "How do you want to work?" (how-work.js) in the shell's welcome card, "I'm new…" (assets/js/app-newhere.js).
 * The card is the one every app shares and is used here as it is; everything BimCraft adds is in this file. Its second step is
 * "Choose your layout". An answer picks the layout too, so in BimCraft that step shows the question in place of the previews and nobody
 * is asked about the screen twice. A card without that step (a phone) stays as it is: Settings has the question.
 *
 * On a first visit the card opens by itself at the question, a moment before the shell would show its one-line offer. It does not where
 * the shell would not come by itself either (tours off, a class window, ?nonewhere, a dialog open, already drawing), nor for someone who
 * said no to the tour, here or in another app. Starting to draw puts it away again.
 *
 *   mountWorkCard({ t, win, answers, current, choose, note, due, asked }) → { open }
 *     answers    [{ id, icon }], in order; their words are howwork.<id> and howwork.<id>.what
 *     current()  the answer in force, or ''      choose(id)  sets one up      note(id)  a node shown under the answers, or null
 *     due()      this person is still owed the question
 *     asked()    they closed a card that showed it
 *     open()     opens the card at the question; false when the card has no place for it
 *   maker(doc)   a small element maker, shared with how-work.js
 */
const LOOKS = '.nh-looks';       // the card's layout previews ("Choose your layout")
const LAYOUTS = '#nh-layout';    // the layout list in its Settings step
const STEPS = 8;                 // more than the card has
const COME_AT = 3300;            // ms after the page started: the shell's offer comes at 3500 or later

export const maker = (doc) => (tag, props = {}, ...kids) => {
  const n = doc.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === 'className') n.className = v; else if (k === 'checked') n.checked = v; else n.setAttribute(k, v); }
  n.append(...kids);
  return n;
};

export function mountWorkCard({ t, win, answers, current, choose, note, due, asked }) {
  const doc = win.document, make = maker(doc);
  const card = doc.querySelector('[data-newhere]');
  const body = card?.querySelector('[data-newhere-body]'), title = card?.querySelector('[data-newhere-title]');
  if (!body || !title) return { open: () => false };
  const isOpen = () => card.dataset.open === '1';
  const layouts = () => { try { return win.ccWorkspaceEngine?.layouts?.() || []; } catch { return []; } };
  const narrow = () => !!win.matchMedia?.('(max-width: 760px)').matches;   // where the card leaves its layout step out
  let shown = false;     // the card has shown the question since it was opened
  let came = false;      // it opened by itself
  let working = false;   // drawing has started

  /** A layout switch puts new things over the page: the card goes back on top, the keyboard where it was. */
  function lift() {
    if (!card.matches(':popover-open')) return;
    const was = doc.activeElement;
    card.hidePopover(); card.showPopover();
    if (was && card.contains(was)) was.focus({ preventScroll: true });
  }

  function question() {
    const more = make('div', { 'aria-live': 'polite' });
    const say = (id) => { const n = id ? note(id) : null; more.replaceChildren(...(n ? [n] : [])); };
    const list = make('div', { className: 'bc-ways', role: 'radiogroup', 'aria-label': t('howwork.title') });
    for (const a of answers) {
      const pick = () => { choose(a.id); say(a.id); win.setTimeout(lift, 120); };
      const input = make('input', { type: 'radio', name: 'bc-way', value: a.id, checked: current() === a.id });
      input.addEventListener('change', pick);
      input.addEventListener('click', () => { if (current() === a.id) pick(); });   // the answer in force again: its screen is set up again (no change event)
      list.append(make('label', { className: 'bc-way' }, input, make('i', { className: 'bi bi-' + a.icon, 'aria-hidden': 'true' }),
        make('span', {}, make('strong', {}, t('howwork.' + a.id)), make('small', {}, t('howwork.' + a.id + '.what')))));
    }
    say(current());
    return [make('p', {}, t('howwork.text')), list, more];
  }

  /** The card drew a step: the question goes where the layout previews are. */
  function fill() {
    if (body.querySelector(LOOKS)) { title.textContent = t('howwork.title'); body.replaceChildren(...question()); shown = true; }
    // an answer can pick a layout the Settings step does not list, and its list would name another one as the layout in use
    const list = body.querySelector(LAYOUTS), key = win.ccShellWorkspace?.get?.();
    const name = list && key && list.value !== key ? layouts().find((l) => l.key === key)?.name : '';
    if (name) { list.append(make('option', { value: key }, name)); list.value = key; }
  }

  function open() {
    const shell = win.cadcraftNewHere;
    if (!shell || narrow() || !layouts().length) return false;
    for (let step = 0; step < STEPS; step++) { shell.open(step); fill(); if (body.querySelector('.bc-ways')) return true; }
    shell.close();
    return false;
  }

  /** Runs what moves the keyboard to the card, or away from it, and puts it back: nobody asked for it to move. */
  function quietly(act) {
    const was = doc.activeElement, done = act(), now = doc.activeElement;
    if (now !== was) { if (was && was !== doc.body) was.focus?.({ preventScroll: true }); else now?.blur?.(); }
    return done;
  }

  let tries = 40;   // a slow start: until the app's layouts are there
  function come() {
    const kept = (k) => { try { return win.localStorage.getItem(k); } catch { return null; } };
    if (working || isOpen() || !due()) return;
    if (doc.documentElement.hasAttribute('data-cc-class') || ['embed-frame', 'app-embedded'].some((c) => doc.body.classList.contains(c))) return;
    if (kept('cc-tours') === 'off' || kept('cc-newhere') === 'skipped') return;
    if (doc.querySelector('dialog[open], [data-autosave-dialog]')) { win.setTimeout(come, 4000); return; }   // a dialog, or the recovery card in the same corner
    if (!layouts().length) { if (tries-- > 0) win.setTimeout(come, 500); return; }
    came = quietly(open);
  }

  // left to draw without an answer: nothing is recorded, so it comes again next time
  win.addEventListener('cc-work-started', () => {
    working = true;
    if (came && isOpen()) quietly(() => win.cadcraftNewHere.close());
    if (!isOpen()) shown = false;
  });
  new win.MutationObserver(() => { if (isOpen()) return; if (shown) asked(); shown = came = false; }).observe(card, { attributes: true, attributeFilter: ['data-open'] });
  new win.MutationObserver(fill).observe(body, { childList: true });
  fill();   // the app was slower than the person: the card may be at that step already
  if (!/[?&]nonewhere\b/.test(win.location?.search || '')) win.setTimeout(come, Math.max(500, COME_AT - (win.performance?.now() || 0)));

  return { open };
}
