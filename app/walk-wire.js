/* SPDX-License-Identifier: Apache-2.0 */
/**
 * walk-wire.js: bimcraft.js's 0 bindings for this topic, moved out of init() unchanged (0.10 PERF.71, code-mains-10; no behaviour change).
 * mountWalkWire(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { t } from './i18n.js';
import { wheelMode, setWheelMode } from './walk-wheel.js';
import { tw } from './walk-figures-words.js';

export function mountWalkWire(ctx) {
  const { ST, status, walkOpts, eyeShow, eyeBad, walkOff, walkOn, uw } = ctx;

  ST.walking = false;
  // MW.1599: "Show my hand at doors", beside the doors' tick (on by default)
  if (uw.doors && !uw.hand) {
    const label = document.createElement('label'), box = document.createElement('input');
    box.type = 'checkbox'; box.checked = true; box.dataset.walkHand = '';
    label.title = tw('walk.hand.title');
    label.append(box, ' ' + tw('walk.hand'));
    uw.doors.closest('label').after(label);
    uw.hand = box;
  }
  uw.height.addEventListener('change', () => { walkOpts(); });   // a typed height is kept (in metres) when the unit changes
  eyeShow();
  window.addEventListener('bimcraft-units', eyeShow);
  uw.bar.addEventListener('change', (e) => {
    if (e.target.type === 'checkbox') e.target.blur();   // the walking keys go on working after a tick
    if (!ST.viewer?.walk) return;
    const o = walkOpts();
    if (!(o.height > 0 && o.height < 10)) { eyeBad(); return; }
    const old = ST.viewer.walk.o.height;
    Object.assign(ST.viewer.walk.o, o);
    ST.viewer.walk.pos.y += o.height - old;
    ST.viewer.settle();
    ST.viewer.applyWalk();
  });
  // GH.3: what the mouse wheel does while walking (walk-wheel.js keeps the choice)
  const wheelBtns = uw.bar.querySelectorAll('[data-walk-wheel]');
  const wheelShow = () => { for (const b of wheelBtns) b.setAttribute('aria-pressed', String(b.dataset.walkWheel === wheelMode())); };
  wheelShow();
  for (const b of wheelBtns) b.addEventListener('click', () => {
    setWheelMode(b.dataset.walkWheel);
    if (ST.viewer?.walk) ST.viewer.walk.roll = 0;
    wheelShow();
    b.blur();   // the walking keys go on working
    status(t(wheelMode() === 'zoom' ? 'walk.wheel.zoom.said' : 'walk.wheel.move.said'));
  });
  uw.bar.querySelector('[data-walk-done]').addEventListener('click', () => { walkOff(); status(t('walk.off')); });
  // MW.1767: flashlight (also L) and Reset lights
  const flashBtn = uw.bar.querySelector('[data-walk-flash]'), resetBtn = uw.bar.querySelector('[data-walk-lights-reset]');
  flashBtn?.addEventListener('click', () => { const v = ST.viewer; if (v?.walk) v.setFlashlight(!v.flashOn); flashBtn.blur(); });
  resetBtn?.addEventListener('click', () => { ST.viewer?.resetLights(); resetBtn.blur(); });
  // the on-screen walk pad (touch screens): held = the key held
  for (const b of uw.bar.querySelectorAll('[data-walk-key]')) {
    const k = b.dataset.walkKey;
    const off = () => ST.viewer?.walkKey(k, false);
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); ST.viewer?.walkKey(k, true); });
    b.addEventListener('pointerup', off);
    b.addEventListener('pointercancel', off);
    b.addEventListener('lostpointercapture', off);
    b.addEventListener('contextmenu', (e) => e.preventDefault());   // a long press on a pad button is not a right-click
  }
  window.bimcraftWalk = { on: walkOn, off: walkOff, state: () => ST.viewer?.walk && { pos: ST.viewer.walk.pos.toArray(), o: { ...ST.viewer.walk.o }, fov: ST.viewer.camera.fov, wheel: wheelMode() } };   // for tests
}
