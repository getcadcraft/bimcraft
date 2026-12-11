/* SPDX-License-Identifier: Apache-2.0 */
/**
 * match-props-ui.js — the Match properties tool (match-props.js does the changes). With one element picked it starts a
 * brush: each click, or window dragged over the plan, writes the picked element's ticked settings onto elements of the same
 * kind; each is one undo step; Esc ends. The ticks are kept per kind while the page is open.
 * Mounted from model-ui.js (mountModel): the Draw bar button [data-model-match] (command edit.match-props, Shift+P), the
 * Properties button and the right-click menu all call MS.matchProps().
 */
import { turnPt } from './plan-turn.js';   // MW.246
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { MATCH_FIELDS, sourceFor, changeFor, matchOp } from './match-props.js';
import { ModelWriter } from './model-write.js';
import { readColumns } from './model-columns.js';
import { readBeams } from './model-beams.js';
import { readLevels } from './model-levels.js';
import { inPoly } from './model-plan.js';

const TOOL = 'matchprops';

export function mountMatchProps(ctx) {
  const { MS, S, ui, root, exts, ed, kb, host, setTool, commit, readPicked, selectedKeys } = ctx;
  const TICKS = {};   // kind → { field: false } for what is unticked
  let M = null;   // { src, srcKey, panel }
  let last = '';   // the last result, said again once the model is back

  const ticks = (kind) => (TICKS[kind] ||= Object.fromEntries(MATCH_FIELDS[kind].map((f) => [f, true])));
  const writer = () => { const e = ed(); return new ModelWriter(e.W, e.api, e.mid); };
  const kindName = (k) => t('similar.tool.' + k);
  const say = (text, bad) => { last = text; host.status(text, bad); };

  /** The element a key stands for, as match-props.js reads it; { kind } for something with nothing to match; null for another program's. */
  function describe(key) {
    const k = kb(), d = S.data;
    const w = d.walls.find((x) => k + x.id === key); if (w) return { ...w, kind: 'wall' };
    const o = d.openings.find((x) => k + x.id === key); if (o) return { ...o };
    const D = d.derived || {};
    const f = (D.floors || []).find((x) => k + x.id === key); if (f) return { ...f, kind: 'floor', floorKind: f.kind };
    for (const [list, kind] of [[D.spaces, 'room'], [D.ceilings, 'ceiling'], [D.roofs, 'roof']]) if ((list || []).some((x) => k + x.id === key || x.parts?.some((p) => k + p === key))) return { kind };
    for (const x of exts) { const it = x.pick?.(key); if (it) return x.similarSource?.(it) || { kind: it.kind }; }
    return null;
  }

  function panel() {
    const kind = M.src.kind, tk = ticks(kind);
    const done = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-match-done': '', onClick: () => setTool('select') }, t('match.done'));
    return el('div', { className: 'bc-match', 'data-match-panel': '', role: 'group', 'aria-label': t('match.button') },
      el('p', { className: 'bc-match-h' }, t('match.from', { kind: kindName(kind) })),
      ...MATCH_FIELDS[kind].map((f) => {
        const box = el('input', { type: 'checkbox', 'data-match-field': f });
        box.checked = tk[f];
        box.addEventListener('change', () => { tk[f] = box.checked; });
        return el('label', { className: 'bc-check' }, box, el('span', {}, t('match.f.' + f)));
      }),
      done);
  }

  function stop() {
    if (!M) return;
    M.panel?.remove();
    M = null;
    ui.canvas.classList.remove('is-matching');
  }

  function matchProps() {
    if (!S.on || !S.data) { say(t('match.err.none'), true); return false; }
    const r = readPicked();
    if (!r.picks) { say(t('match.err.none'), true); return false; }
    if (r.foreign || !r.elements.length) { say(t('match.err.foreign'), true); return false; }
    if (r.elements.length > 1) { say(t('match.err.one'), true); return false; }
    const src = sourceFor(r.elements[0], S.data.levels);
    if (src.refuse) { say(t(src.refuse.replace(/^similar\./, 'match.')), true); return false; }
    const srcKey = selectedKeys()[0];
    setTool(TOOL);
    if (S.tool !== TOOL) return false;   // a drafting view takes no model tool
    M = { src, srcKey, panel: null };
    M.panel = panel();
    ui.wrap.append(M.panel);
    ui.canvas.classList.add('is-matching');
    say(t('match.started', { kind: kindName(src.kind) }));
    return true;
  }

  const line = (n) => [t('match.done.changed', { n: n.changed }), n.same ? t('match.done.same', { n: n.same }) : '', n.other ? t('match.done.other', { n: n.other }) : '',
    n.nofit ? t('match.done.nofit', { n: n.nofit }) : '', n.library ? t('match.done.library', { n: n.library }) : ''].filter(Boolean).join(' ');

  /** Match what was clicked or boxed. `elements` as describe() gives them; `foreign` how many were another program's. */
  function apply(elements, foreign = 0) {
    const src = M.src, tk = { ...ticks(src.kind) }, levels = readLevels(writer());
    const n = { changed: 0, same: 0, other: foreign, nofit: 0, library: 0 }, guids = [];
    for (const e of elements) {
      if (e.guid === src.guid) continue;
      if (e.kind !== src.kind) { n.other++; continue; }
      if (e.library) { n.library++; continue; }
      if (!changeFor(src, e.kind === 'floor' ? { ...e, kind: e.floorKind } : e, tk, levels)) { n.same++; continue; }
      guids.push(e.guid);
    }
    if (!guids.length) { say(line(n), n.same === 0); return; }
    const run = matchOp(src, guids, tk);
    let told = false;
    commit((editor) => {
      const r = run(editor);
      if (!told) {
        told = true;
        if (!r.changed && r.nofit) throw Object.assign(new Error('match.err.nofit'), { key: 'match.err.nofit' });
        const text = line({ ...n, changed: r.changed, same: n.same + r.same, other: n.other + r.other, nofit: r.nofit, library: n.library + r.library });
        queueMicrotask(() => say(text));
      }
      return r;
    }, { label: kindName(src.kind), verb: t('match.verb'), select: [M.srcKey] });
  }

  function clickAt(clientX, clientY) {
    const key = MS.pv.hit(clientX, clientY);
    if (key === null || key === undefined) return;
    let e = describe(key);
    // the plan picks the room that lies on a floor: with a floor as the source, that room's floor is the one meant
    if (M.src.kind === 'floor' && e?.kind === 'room') {
      const room = (MS.pv.scene.rooms || []).find((r) => r.key === key);
      const f = room?.poly && (S.data.derived?.floors || []).find((x) => x.storey === S.level && inPoly(x.seed[0], x.seed[1], room.poly));
      if (f) e = { ...f, kind: 'floor', floorKind: f.kind };
    }
    if (!e) {
      if (host.model()?.classOf?.has(key - kb())) say(t('match.err.foreign'), true);
      return;
    }
    apply([e]);
  }

  /** The window: left to right takes what is wholly inside, right to left what it touches. */
  function boxAt(a0, b0) {
    // MW.246: the window is drawn on the page, so everything is compared there
    const T = MS.pv.turn || 0, V = (p) => turnPt(p, T), from = V(a0), to = V(b0);
    const x0 = Math.min(from[0], to[0]), x1 = Math.max(from[0], to[0]), y0 = Math.min(from[1], to[1]), y1 = Math.max(from[1], to[1]);
    const crossing = to[0] < from[0];
    const inside = (p) => p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1;
    const touches = (a, b) => {
      // clip the segment to the box (Liang–Barsky): anything left means it touches
      let lo = 0, hi = 1;
      for (const [p, q] of [[a[0] - b[0], a[0] - x0], [b[0] - a[0], x1 - a[0]], [a[1] - b[1], a[1] - y0], [b[1] - a[1], y1 - a[1]]]) {
        if (p === 0) { if (q < 0) return false; continue; }
        const r = q / p;
        if (p < 0) lo = Math.max(lo, r); else hi = Math.min(hi, r);
      }
      return lo <= hi;
    };
    const hit = (a, b) => (crossing ? touches(V(a), V(b)) : inside(V(a)) && inside(V(b)));
    const found = [], walls = S.data.walls.filter((x) => x.storey === S.level);
    for (const x of walls) {
      if (hit(x.a, x.b)) found.push({ ...x, kind: 'wall' });
      const L = Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]) || 1, at = (s) => [x.a[0] + (x.b[0] - x.a[0]) / L * s, x.a[1] + (x.b[1] - x.a[1]) / L * s];
      for (const o of S.data.openings) if (o.wallGuid === x.guid && hit(at(o.offset), at(o.offset + o.width))) found.push({ ...o });
    }
    const w = writer();
    for (const c of readColumns(w, S.level)) if (inside(V(c.at))) found.push({ ...c, kind: 'column' });
    for (const b of readBeams(w, S.level)) if (hit(b.a, b.b)) found.push({ ...b, kind: 'beam' });
    if (M.src.kind === 'floor') for (const f of S.data.derived?.floors || []) if (f.storey === S.level && inside(V(f.seed))) found.push({ ...f, kind: 'floor', floorKind: f.kind });
    // the element matched from counts for nothing
    apply(found.filter((e) => e.guid !== M.src.guid));
  }

  // the tool takes the left button on the plan for itself (a click or a window); the middle and right buttons still pan
  ui.canvas.addEventListener('pointerdown', (e) => {
    if (!M || S.tool !== TOOL || e.button !== 0 || !MS.pv) return;
    e.stopImmediatePropagation(); e.preventDefault();
    const x0 = e.clientX, y0 = e.clientY;
    const rub = el('div', { className: 'bc-match-rub', 'data-match-rubber': '' });
    const move = (ev) => {
      if (Math.hypot(ev.clientX - x0, ev.clientY - y0) <= 4) return;
      if (!rub.isConnected) document.body.append(rub);
      Object.assign(rub.style, { left: Math.min(x0, ev.clientX) + 'px', top: Math.min(y0, ev.clientY) + 'px', width: Math.abs(ev.clientX - x0) + 'px', height: Math.abs(ev.clientY - y0) + 'px' });
      rub.classList.toggle('is-crossing', ev.clientX < x0);
    };
    const end = (ev) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end);
      rub.remove();
      if (!M || ev.type !== 'pointerup') return;
      if (Math.hypot(ev.clientX - x0, ev.clientY - y0) <= 4) clickAt(x0, y0);
      else boxAt(MS.pv.toPlan(x0, y0), MS.pv.toPlan(ev.clientX, ev.clientY));
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  }, true);

  exts.push({
    tools: [TOOL],
    hint: () => 'match.hint',
    toolChanged: (name) => { if (name !== TOOL) stop(); },
    escape: () => { if (S.tool !== TOOL) return false; setTool('select'); return true; },
    key: (e, low) => { if (low !== 'p' || !e.shiftKey || e.ctrlKey || e.metaKey) return false; matchProps(); return true; },
    settled: () => { if (last && M) host.status(last); last = ''; },
    // a click in the 3D view picks an element: with the brush out that is a target
    picked: () => {
      const keys = selectedKeys();
      if (!M || S.tool !== TOOL || keys.length !== 1 || keys[0] === M.srcKey || S.busy || S.reloading) return;
      const e = describe(keys[0]);
      if (e) apply([e]); else say(t('match.err.foreign'), true);
    },
  });
  MS.matchProps = matchProps;
  root.querySelector('[data-model-match]')?.addEventListener('click', () => matchProps());
  return { matchProps };
}
