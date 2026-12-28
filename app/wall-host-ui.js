/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wall-host-ui.js — MW.1653: walls hosted on walls, on the page, through model-ui.js `extend()`. With ONE drawn wall picked, Properties
 * gets: "Host on a wall" [data-mp-host] (then click the host near the face the wall is to lie against), or, for a hosted wall, the host
 * named [data-mp-hostname], Face [data-mp-hostface], Gap / From the host start / From the host end [data-mp-hostgap] [data-mp-hoststart]
 * [data-mp-hostend] and "Set free" [data-mp-hostfree]. The ops are wall-host.js. Test hook: window.bimcraftWallHost = { walls(), openings() }.
 */
import { hostWallOn, setHostValues, setFree, faceAt, tieFrom, hostedOf } from './wall-host.js';
import { readWalls, typeName, wallType } from './model-walls.js';
import { readWallOpenings } from './wall-shape.js';
import { ModelWriter } from './model-write.js';
import { ensureWords } from './wall-host-words.js';
import { fmtLen } from './model-units.js';

const TOOL = 'hostwall';

export function mountWallHost(modelUi) {
  ensureWords();
  let A = null, from = null;
  const t = (k, v) => A.t('hostwall.' + k, v);
  const writer = () => { const ed = A.ed(); return ed ? new ModelWriter(ed.W, ed.api, ed.mid) : null; };
  const meta = (keys) => ({ label: A.t('model.wall'), verb: A.t('model.verb.changed'), select: keys || A.selectedKeys() });
  const wallsNow = () => A.S.data?.walls || [];
  const levelName = (id) => A.S.data?.levels?.find((l) => l.id === id)?.name || '';
  const nameOf = (w) => t('named', { type: w.assembly ? typeName(w.assembly) : typeName(wallType(w.typeKey)) || w.typeName, level: levelName(w.storey), length: fmtLen(w.len, A.units()) });

  /** The wall under the point (the nearest centre line within reach), the picked one left out. */
  function hostAt(p) {
    let best = null;
    for (const w of wallsNow()) {
      if (w.guid === from || w.storey !== A.S.level) continue;
      const u = [w.b[0] - w.a[0], w.b[1] - w.a[1]], L = Math.hypot(u[0], u[1]) || 1;
      const s = Math.max(0, Math.min(L, ((p[0] - w.a[0]) * u[0] + (p[1] - w.a[1]) * u[1]) / L));
      const d = Math.hypot(p[0] - w.a[0] - u[0] / L * s, p[1] - w.a[1] - u[1] / L * s) - w.t / 2;
      if (d < 250 && (!best || d < best.d)) best = { d, w };
    }
    return best?.w || null;
  }
  function start(guid) {
    from = guid;
    modelUi.useTool(TOOL);
  }
  function done() { from = null; modelUi.useTool('select'); }
  async function click(p) {
    const host = hostAt(p), me = from && wallsNow().find((w) => w.guid === from);
    if (!me) { done(); return; }
    if (!host) return;
    const key = A.kb() + me.id, face = faceAt(host, p);
    done();
    await A.commit(hostWallOn(me.guid, host.guid, face), meta([key]));
  }

  function wallProps(w0, kit) {
    const wall = wallsNow().find((x) => x.guid === w0.guid) || w0, { rows, el, lenInput, select, button } = kit;
    const field = (label, ...kids) => rows.push(el('dt', {}, label), el('dd', {}, ...kids));
    const run = (op) => A.commit(op, meta());
    const host = wall.hostTie && wallsNow().find((x) => x.guid === wall.hostTie.host);
    if (!host) {
      field('', button(t('button'), 'data-mp-host', () => start(wall.guid)));
    } else {
      const tie = wall.hostTie.side !== null && wall.hostTie.start !== null ? wall.hostTie : tieFrom(host, wall) || wall.hostTie;
      const pick = button(nameOf(host), 'data-mp-hostname', () => A.host.select([A.kb() + host.id]));
      field(t('row'), pick);
      const inside = host.extSide === 'right' ? 'left' : 'right';
      field(t('face'), select([['inside', t('face.inside')], ['outside', t('face.outside')]], (tie.side < 0 ? 'right' : 'left') === inside ? 'inside' : 'outside', 'data-mp-hostface',
        (v) => run(setHostValues(wall.guid, { face: v === 'inside' ? inside : inside === 'left' ? 'right' : 'left' }))));
      for (const [k, attr] of [['gap', 'data-mp-hostgap'], ['start', 'data-mp-hoststart'], ['end', 'data-mp-hostend']]) field(t(k), lenInput(tie[k], attr, (mm) => run(setHostValues(wall.guid, { [k]: mm })), { any: true }));
      field('', button(t('free'), 'data-mp-hostfree', () => run(setFree([wall.guid]))), el('div', { className: 'bc-muted', 'data-mp-hostnote': '' }, t('note')));
    }
    const hosted = hostedOf(wallsNow(), [wall.guid]).length;
    if (hosted) rows.push(el('dt', {}), el('dd', { className: 'bc-muted', 'data-mp-hosted': '' }, t('hosted', { n: hosted })));
  }

  A = modelUi.extend({
    tools: [TOOL],
    hint: () => 'hostwall.tool.hint',
    wallProps,
    click(p) { click(p); },
    escape() { if (!from) return false; done(); return true; },
    toolChanged(name) { if (name !== TOOL) from = null; },
  });
  if (typeof window !== 'undefined') window.bimcraftWallHost = {
    walls: () => { const w = writer(); return w ? readWalls(w).map((x) => ({ guid: x.guid, id: x.id, key: A.kb() + x.id, a: x.a, b: x.b, t: x.t, len: x.len, storey: x.storey, hostTie: x.hostTie || null })) : []; },
    openings: () => { const w = writer(); return w ? readWallOpenings(w) : []; },
  };
}
