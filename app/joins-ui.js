/* SPDX-License-Identifier: Apache-2.0 */
/**
 * joins-ui.js — Join, Unjoin and Switch join order on BimCraft's plan and in Properties (MW.1531), through model-ui.js extend();
 * mounted by wall-tools-ui.js. The record and the cuts are joins-model.js; every action is one undo step.
 *
 *   Edit › Walls › Join (jjoin): click the first element, then each one to join to it. The options row has "Join everything that
 *     touches the selection" for what was picked before the tool.
 *   Edit › Walls › Unjoin (junjoin) · Switch join order (jswitch): click an element; with several joins, then the other one.
 *   Properties of one joined element: "Joined with", which one wins, Switch and Unjoin for each.
 * Test hook: window.bimcraftJoins = { state, list }.
 */
import { readJoins, joinElements, loserOf } from './joins-model.js';
import { joinElementsOp, joinTouchingOp, unjoinOp, switchJoinOp } from './model-ops.js';
import { ModelWriter } from './model-write.js';
import { el } from './ui-util.js';

const TOOLS = ['jjoin', 'junjoin', 'jswitch'];
const within = (x, y, ring) => {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};

export function mountJoins(modelUi) {
  let A = null;
  const R = { first: null, sel: [], last: null };   // first: the GlobalId clicked first
  const t = (k, v) => A.t(k, v);
  const tool = () => A.S.tool;
  const status = (k, v, err = false) => A.host.status(t(k, v), err);
  const writer = () => new ModelWriter(A.ed().W, A.ed().api, A.ed().mid);
  const label = (e) => t('joins.kind.' + e.kind) + (e.name ? ' (' + e.name + ')' : '');
  const byKey = (E, key) => [...E.values()].find((e) => A.kb() + e.id === key) || null;
  /** What can be joined under a click: a column or beam standing in a wall is taken before the wall; `skip` = already clicked. */
  function under(p, ev, E, skip) {
    const sc = A.pv().scene, keys = [];
    for (const c of sc.cut || []) if ((c.loops || []).some((l) => { const ring = []; for (let i = 0; i + 1 < l.length; i += 2) ring.push([l[i], l[i + 1]]); return within(p[0], p[1], ring); })) keys.push(c.key);
    for (const w of sc.walls || []) if (w.poly && within(p[0], p[1], w.poly)) keys.push(w.key);
    if (ev?.clientX !== undefined) keys.push(A.pv().hit(ev.clientX, ev.clientY));
    for (const k of keys) { const e = k ? byKey(E, k) : null; if (e && e.guid !== skip) return e; }
    return null;
  }
  const partners = (guid) => readJoins(writer()).filter((j) => j.a === guid || j.b === guid).map((j) => (j.a === guid ? j.b : j.a));
  const how = (labelKey) => ({ label: t(labelKey), verb: t('model.verb.changed'), select: [] });
  function join(pairs, out, op) {
    A.commit(op, how('joins.tool.join'));
    if (out.made) status(out.refused?.length ? 'joins.done.some' : 'joins.done.join', { n: out.made, left: out.refused?.length || 0 });
  }
  const unjoin = (a, b) => { A.commit(unjoinOp([[a, b]]), how('joins.tool.unjoin')); status('joins.done.unjoin'); };
  const flip = (a, b) => { A.commit(switchJoinOp([[a, b]]), how('joins.tool.switch')); status('joins.done.switch'); };

  function click(p, ev) {
    const E = joinElements(writer()), e = under(p, ev, E, R.first);
    if (!e) { status('joins.err.pick', null, true); return; }
    if (!R.first) {
      if (tool() !== 'jjoin') {
        const others = partners(e.guid);
        if (!others.length) { status('joins.err.none', null, true); return; }
        if (others.length === 1) { (tool() === 'junjoin' ? unjoin : flip)(e.guid, others[0]); return; }
      }
      R.first = e.guid;
      status('joins.hint.second', { name: label(e) });
      return;
    }
    if (tool() === 'jjoin') { const out = {}; join([[R.first, e.guid]], out, joinElementsOp([[R.first, e.guid]], out)); return; }
    (tool() === 'junjoin' ? unjoin : flip)(R.first, e.guid);
    R.first = null;
  }
  function joinTouching() {
    const E = joinElements(writer()), now = A.selectedKeys();
    const guids = (now.length ? now : R.sel).map((k) => byKey(E, k)?.guid).filter(Boolean);
    if (!guids.length) { status('joins.err.selection', null, true); return; }
    const out = {};
    join(null, out, joinTouchingOp(guids, out));
  }
  function overlay(o) {
    if (!TOOLS.includes(tool()) || !R.first || !A.pv()) return;
    const E = joinElements(writer()), e = E.get(R.first);
    if (!e) return;
    const k = A.kb() + e.id, sc = A.pv().scene;
    for (const w of sc.walls || []) if (w.key === k && w.poly) o.dashed.push(...w.poly.map((q, i) => [...q, ...w.poly[(i + 1) % w.poly.length]]));
    for (const c of sc.cut || []) if (c.key === k) for (const l of c.loops || []) for (let i = 0; i + 3 < l.length; i += 2) o.dashed.push([l[i], l[i + 1], l[i + 2], l[i + 3]]);
  }

  /** Properties of one element: what it is joined with, and who wins. */
  function elementRows(keys, k) {
    if (keys.length !== 1 || !A.ed()) return;
    const w = writer(), list = readJoins(w);
    if (!list.length) return;
    const E = joinElements(w), me = byKey(E, keys[0]);
    if (!me) return;
    const mine = list.filter((j) => (j.a === me.guid || j.b === me.guid) && E.has(j.a) && E.has(j.b));
    if (!mine.length) return;
    const items = mine.map((j, i) => {
      const other = E.get(j.a === me.guid ? j.b : j.a);
      const btn = (text, attr, run) => { const b = el('button', { type: 'button', className: 'btn-line btn-sm-cc', [attr]: String(i) }, text); b.addEventListener('click', run); return b; };
      return el('li', { 'data-mp-join': String(i) }, label(other) + ': ' + t(loserOf(j) === me.guid ? 'joins.wins.other' : 'joins.wins.this') + ' ',
        btn(t('joins.switch'), 'data-mp-join-switch', () => flip(me.guid, other.guid)), ' ', btn(t('joins.unjoin'), 'data-mp-join-unjoin', () => unjoin(me.guid, other.guid)));
    });
    k.rows.push(el('dt', { className: 'bc-mp-wide' }, t('joins.with')), el('dd', { className: 'bc-mp-wide' }, el('ul', { className: 'bc-mp-joins' }, ...items)));
  }

  A = modelUi.extend({
    tools: TOOLS,
    hint: (name) => ({ jjoin: 'joins.hint.join', junjoin: 'joins.hint.unjoin', jswitch: 'joins.hint.switch' })[name],
    click,
    escape() { if (!TOOLS.includes(tool()) || !R.first) return false; R.first = null; status('joins.hint.' + ({ jjoin: 'join', junjoin: 'unjoin', jswitch: 'switch' })[tool()]); return true; },
    toolChanged() { R.first = null; if (A?.selectedKeys) { const s = A.selectedKeys(); if (s.length) R.sel = s; else if (!TOOLS.includes(tool())) R.sel = []; } },
    overlay,
    elementRows,
  });

  const bar = A.root.querySelector('[data-mopts="wall"]')?.parentElement;
  if (bar) {
    const all = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-join-touching': '' }, t('joins.touching'));
    all.addEventListener('click', joinTouching);
    bar.append(el('div', { className: 'bc-modelbar-row', 'data-mopts': 'jjoin', hidden: true }, all));
  }
  if (typeof window !== 'undefined') window.bimcraftJoins = { state: R, list: () => readJoins(writer()) };   // for tests
  return { state: R };
}
