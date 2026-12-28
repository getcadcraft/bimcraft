/* SPDX-License-Identifier: Apache-2.0 */
/**
 * nudge-ui.js — the arrow keys nudge what is picked (MW.651), on the plan and in the 3D view, without starting Move.
 * Mounted by modify-ui.js (mountModify), which hands it what is picked. The maths and the undo step: nudge.js.
 *   Arrows move by the step (Settings › BimCraft › Arrow keys, 10 mm to start; Shift: ten times). Presses less than 0.8 s
 *   apart are one undo step. On the plan the arrows follow the screen (a turned plan too); in 3D they go along the level's two
 *   axes nearest to the view. Keys in a text box, list, menu, panel tabs or dialog are left alone.
 *   Pinned elements and elements of another (linked) model stay, and the status line names them.
 * The step is kept in localStorage bimcraft.nudge { step (mm) }. Test hook: window.bimcraftNudge.
 */
import { tagArrange } from './tag-arrange-ui.js';   // MW.1706
import { ARROWS, BURST_MS, DEFAULT_STEP, SHIFT_TIMES, okStep, planStep, groundStep, nudgeRun } from './nudge.js';
import { ModelWriter } from './model-write.js';
import { moveElements } from './model-modify.js';
import { readWalls } from './model-walls.js';
import { moveJoined } from './wall-square.js';
import { isPinned, pinWho } from './pin-core.js';
import { isDraftingId } from './drafting-views.js';
import { KEY_SPAN } from './ifc-model.js';
import { fmtFine, parseLen } from './model-units.js';

const STORE = 'bimcraft.nudge';
/** Where the arrows belong to the thing that has the focus. */
const OWN_ARROWS = 'input, textarea, select, [contenteditable=""], [contenteditable="true"], dialog, summary, details[open], audio, video, ' +
  '[role="textbox"], [role="combobox"], [role="listbox"], [role="option"], [role="menu"], [role="menubar"], [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], ' +
  '[role="tree"], [role="treeitem"], [role="grid"], [role="gridcell"], [role="tablist"], [role="tab"], [role="radiogroup"], [role="radio"], [role="slider"], [role="spinbutton"], [role="separator"], ' +
  '[role="dialog"], [data-help-panel], [data-app-settings]';

export function loadStep() {
  try { const v = JSON.parse(localStorage.getItem(STORE) || '{}')?.step; if (okStep(v)) return v; } catch { /* private window or a damaged value */ }
  return DEFAULT_STEP;
}
function saveStep(mm) { try { localStorage.setItem(STORE, JSON.stringify({ step: mm })); } catch { /* not kept */ } }

export function mountNudge(A, { selected, gridSel }) {
  const t = (...a) => A.t(...a);
  let step = loadStep();
  let burst = null, n = 0, view = null;

  // ---------------------------------------------------------------------------------------------- which view the arrows mean
  const planShown = () => !!(A.S.on && A.S.layout !== 'model' && A.pv());
  document.addEventListener('pointerdown', (e) => {
    if (e.target === A.pv()?.canvas) view = 'plan';
    else if (e.target === A.host.viewer()?.canvas) view = '3d';
  }, true);
  const inView = () => (!planShown() ? '3d' : A.S.layout === 'plan' ? 'plan' : view || 'plan');

  /** The level's move for this arrow, or null when the view takes no nudge (a drafting view, an elevation in the plan pane). */
  function moveFor(key, by, storey, where) {
    if (where === 'plan') {
      if (isDraftingId(A.S.callout) || A.ask('elevationKey')) return null;
      return planStep(key, A.pv().turn || 0, by);
    }
    const v = A.host.viewer(), cam = v?.camera;
    if (!cam) return null;
    cam.updateMatrixWorld();
    const e = cam.matrixWorld.elements, right = v.unturnDir(cam.position.clone().set(e[0], e[1], e[2]));
    const below = -e[9] > 1e-6;   // the view direction points up: seen from underneath
    return groundStep(key, [right.x, -right.z], below, by, A.storeyMatrix(storey));
  }

  /** Names of the picked elements that belong to another model (a linked or added one): they are not moved. */
  function foreign() {
    const v = A.host.viewer(), ed = A.ed(), mine = Math.floor(A.kb() / KEY_SPAN), out = [];
    for (const k of v?.selection || []) {
      const mi = Math.floor(k / KEY_SPAN);
      if (mi === mine) continue;
      let name = '';
      try { const m = v.layers.get(mi)?.model; name = String(ed.api.GetLine(m.modelID, k - m.keyBase)?.Name?.value || '').trim(); } catch { /* the number will do */ }
      out.push(name || '#' + (k % KEY_SPAN));
    }
    return out;
  }
  const names = (list) => (list.length > 3 ? t('model.nudge.more', { names: list.slice(0, 3).join(', '), n: list.length - 3 }) : list.join(', '));
  const count = (k) => (k === 1 ? t('model.move.one') : t('model.move.n', { n: k }));

  function nudge(key, times) {
    const ed = A.ed();
    if (!ed) return false;
    const where = inView(), by = step * times, now = performance.now();
    let list = selected(), grids = list.length ? [] : gridSel();
    // the model is being drawn again after the last press and the pick is not back yet: the same elements as that press
    if (!list.length && !grids.length && burst && (A.S.busy || A.S.reloading)) ({ list, grids } = burst);
    const linked = foreign();
    if (!list.length && !grids.length) {
      if (where === 'plan' && tagArrange()?.nudge(key, times)) return true;   // MW.1706: picked tags move one paper millimeter (Shift: ten)
      // doors, windows, rooms and the like are picked: say why nothing moved. Nothing picked: the key is not ours.
      if (linked.length) { A.host.status(t('model.nudge.linked', { names: names(linked) }), true); return true; }
      if (!A.host.viewer()?.selection?.size) return false;
      A.host.status(t('model.nudge.none'), true); return true;
    }
    const d = moveFor(key, by, list[0]?.storey ?? A.S.level, where);
    if (!d) return false;
    const w = list.length ? new ModelWriter(ed.W, ed.api, ed.mid) : null, pinned = [], free = [];
    for (const e of list) {
      const id = w.productByGuid(e.guid);
      if (id !== null && id !== undefined && isPinned(w, id)) pinned.push(pinWho(w, id)); else free.push(e);
    }
    const stays = [pinned.length ? t('model.nudge.pinned', { names: names(pinned) }) : '', linked.length ? t('model.nudge.linked', { names: names(linked) }) : ''].filter(Boolean).join(' ');
    if (!free.length && !grids.length) { burst = null; A.host.status(stays, true); return true; }
    // a joined wall moves only square to itself (as with Move): pushed along its own line it would not change, so say so
    if (free.length && free.every((e) => e.kind === 'wall') && (d[0] || d[1])) {
      const walls = readWalls(w), plan = moveJoined(walls, new Map(free.map((e) => [e.guid, d])));
      const same = (g, p) => { const x = walls.find((y) => y.guid === g); return !!x && Math.hypot(p.a[0] - x.a[0], p.a[1] - x.a[1], p.b[0] - x.b[0], p.b[1] - x.b[1]) < 1e-6; };
      if ([...plan].every(([g, p]) => same(g, p))) { A.host.status([t('model.nudge.along'), stays].filter(Boolean).join(' '), true); return true; }
    }
    const sig = where + '|' + (free.length ? free.map((e) => e.guid) : grids.map((x) => x.tag)).sort().join(' ');
    if (!burst || burst.sig !== sig || (now - burst.at > BURST_MS)) burst = { key: 'nudge:' + (++n) + ':' + Date.now(), sig, done: [0, 0] };
    Object.assign(burst, { at: now, list, grids });
    const b = burst, size = free.length || grids.length;
    let failed = false;
    const meta = {
      label: t('model.nudge.label', { what: count(size) }), verb: t('model.verb.moved'), coalesce: b.key, coalesceMs: Number.MAX_SAFE_INTEGER,   // the burst's key decides what joins
      onError: (e, why) => { failed = true; if (burst === b) burst = null; A.host.status(why, true); },
    };
    if (free.length) {
      A.commit(nudgeRun(b, d, ([dx, dy]) => moveElements(free.map((e) => ({ guid: e.guid, dx, dy })))), meta);
    } else if (!window.bimcraftGrids?.moveAxes(d, false, meta, (make) => nudgeRun(b, d, make))) return false;
    if (!failed) A.host.status([t('model.nudge.moved', { what: count(size), len: fmtFine(by, A.S.units) }), stays].filter(Boolean).join(' '), !!stays);
    return true;
  }

  // the bubble phase, last: a view, list or tool that used the key has said so (defaultPrevented)
  window.addEventListener('keydown', (e) => {
    if (!ARROWS[e.key] || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    if (e.target.closest?.(OWN_ARROWS) || document.querySelector('dialog[open]')) return;
    const v = A.host.viewer();
    if (!v || v.walk || v.placing) return;
    if (A.S.on && (A.S.tool !== 'select' || A.S.drag)) return;
    if (nudge(e.key, e.shiftKey ? SHIFT_TIMES : 1)) e.preventDefault();
  });

  // ---------------------------------------------------------------------------------------------- Settings › BimCraft › Arrow keys
  const dlg = document.querySelector('[data-app-settings]'), box = dlg?.querySelector('[data-nudge-step]');
  if (box) {
    const show = () => { box.value = fmtFine(step, A.S.units); };
    show();
    new MutationObserver(() => { if (dlg.open) { step = loadStep(); show(); } }).observe(dlg, { attributes: true, attributeFilter: ['open'] });
    box.addEventListener('change', (e) => {
      e.stopPropagation();
      const mm = parseLen(box.value, A.S.units);
      if (okStep(mm)) { step = mm; saveStep(mm); }
      show();
    });
    dlg.addEventListener('cc-settings-reset', () => { step = DEFAULT_STEP; saveStep(step); show(); });
  }

  if (typeof window !== 'undefined') window.bimcraftNudge = { nudge, step: () => step, view: inView };
}
