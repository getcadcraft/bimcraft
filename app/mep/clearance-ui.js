/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/clearance-ui.js: "Service clearances" inside the Clash check (s-3357; the geometry is mep/clearance.js). Nothing is drawn or
 * checked until a person opens it or ticks Show or Warn; both ticks are off by default and are kept in this browser.
 * ctx = { t, el, viewer(), models(), host() (the active model's federation entry, else null), editor(), entryOf(key), nameOfKey(key),
 *         status(text, isError), download(name, data, type), show(keys), apply(run, label) (a property-only change) }
 */
import * as THREE from 'three';
import { PSET, SIDES, PROP, headingOf, boxOf, zoneCorners, checkSides } from './clearance.js';
import { elementsOf } from '../clash.js';
import { ModelWriter } from '../model-write.js';
import { readRuns } from '../mep-model.js';
import { connectedPairs } from './ports.js';
import { fmtLength } from '../measure.js';
import { parseLen, getDisplayUnits } from '../model-units.js';
import { ids, val } from '../ifc-util.js';

const KEY = 'bimcraft.svcclear';
const NOT_IN_THE_WAY = new Set(['IfcSpace', 'IfcOpeningElement', 'IfcVirtualElement', 'IfcAnnotation', 'IfcGrid', 'IfcSpatialZone']);

export function mountClearance(ctx) {
  const { t, el } = ctx;
  const opt = (() => { try { return { show: false, warn: false, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { return { show: false, warn: false }; } })();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(opt)); } catch (e) { /* this page only */ } };
  const body = el('div', { className: 'bc-clash' });
  const root = el('details', { className: 'bc-find-details', 'data-clr': '' }, el('summary', { className: 'bc-h' }, t('svcclear.title')), body);
  let report = null, blocked = null, group = null, seen = '', done = '', timer = null;
  const batchIds = new WeakMap(); let batchN = 0;

  function writer() {
    const ed = ctx.editor(), ent = ctx.host();
    return ed && ent ? { w: new ModelWriter(ed.W, ed.api, ed.mid), ent } : null;
  }
  /** Every element of the active model that keeps a clearance: express id → { values (m), own (its connected pipes may enter) }. */
  function holders(w) {
    const out = new Map();
    for (const rid of ids(w.api, w.mid, 'IFCRELDEFINESBYPROPERTIES')) {
      const rel = w.api.GetLine(w.mid, rid, false), dh = rel?.RelatingPropertyDefinition;
      if (!dh || val(w.api.GetLine(w.mid, dh.value, false)?.Name) !== PSET) continue;
      for (const h of rel.RelatedObjects || []) {
        const p = w.readPset(h.value, PSET) || {}, values = {};
        for (const s of SIDES) values[s] = (Number(p[PROP[s]]) || 0) * w.unitMm / 1000;
        if (SIDES.some((s) => values[s] > 0)) out.set(h.value, { values, own: p.ConnectionsMayEnter !== 'no' });
      }
    }
    return out;
  }
  /** The horizontal axes of an element in the viewer's frame, from its placement. */
  function heading(w, ent, id) {
    const line = w.api.GetLine(w.mid, id, false), lp = line?.ObjectPlacement;
    if (!lp) return headingOf([1, 0, 0]);
    const M = w.api.GetWorldTransformMatrix(w.mid, lp.value);
    let v = [M[0], M[2], -M[1]];
    for (const R of [ent.ifc.api.GetCoordinationMatrix(ent.model.modelID), ctx.viewer().modelMatrix(ent.mi)]) if (R) v = [0, 1, 2].map((k) => R[k] * v[0] + R[4 + k] * v[1] + R[8 + k] * v[2]);
    return headingOf(v);
  }
  const elements = () => {
    const v = ctx.viewer(), M = new Map();
    for (const L of v.layers.values()) for (const bt of L.batches) M.set(bt, L.group.matrix.elements);
    const keys = [...v.allKeys()].filter((k) => { const e = ctx.entryOf(k); return !e || !NOT_IN_THE_WAY.has(e.model.classOf.get(k - e.model.keyBase)); });
    return elementsOf(v.batches, keys, (bt) => M.get(bt));
  };

  /** Check these holders (id → holder): [{ key, id, box, F, values, sides }]. */
  function check(W, list) {
    if (!list.size) return [];
    const { w, ent } = W, base = ent.model.keyBase || 0, els = elements(), byKey = new Map(els.map((e) => [e.key, e]));
    let pairs = null, runs = null;
    const out = [];
    for (const [id, h] of list) {
      const me = byKey.get(base + id);
      if (!me) continue;
      const skip = new Set([me.key]);
      if (h.own) {
        if (!pairs) { try { pairs = connectedPairs({ api: w.api, mid: w.mid }); runs = readRuns(w); } catch (e) { console.error(e); pairs = new Map(); runs = []; } }
        for (const c of pairs.get(id) || []) { skip.add(base + c); for (const r of runs) if (r.parts.includes(c)) for (const p of r.parts) skip.add(base + p); }
      }
      const F = heading(w, ent, id), box = boxOf(me.tris, F);
      out.push({ key: me.key, id, box, F, values: h.values, sides: checkSides({ box, F, values: h.values, obstacles: els, skip }) });
    }
    return out;
  }
  const shortSides = (res) => res.flatMap((r) => r.sides.filter((s) => s.missing > 0.0005).map((s) => ({ ...s, key: r.key })));

  // ---- the clearance volumes in the 3D view ----
  function undraw() {
    if (!group) return;
    group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    group.removeFromParent(); group = null;
    ctx.viewer()?.render();
  }
  function draw(res) {
    undraw();
    if (!opt.show || !res.length) return;
    const FACES = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
    const EDGES = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7];
    group = new THREE.Group();
    for (const r of res) for (const s of r.sides) {
      const c = zoneCorners(r.box, r.F, s.side, s.need), color = s.missing > 0.0005 ? 0xdc2626 : 0x22a34a;
      const geo = (ix) => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(ix.flatMap((i) => c[i]), 3));
      const faces = new THREE.Mesh(geo(FACES), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
      const lines = new THREE.LineSegments(geo(EDGES), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.8, depthTest: false }));
      faces.renderOrder = lines.renderOrder = 10;
      group.add(faces, lines);
    }
    ctx.viewer().scene.add(group);
    ctx.viewer().render();
  }

  // ---- the block ----
  const len = (m) => fmtLength(m);
  function shortRow(s) {
    const side = t('svcclear.side.' + s.side);
    return el('li', {}, el('button', { type: 'button', className: 'bc-clash-row', 'data-clr-short': s.side, onClick: () => ctx.show([s.key, s.by]) },
      el('span', {}, t('svcclear.short', { name: ctx.nameOfKey(s.key), side, by: ctx.nameOfKey(s.by), need: len(s.need), have: len(s.have), missing: len(s.missing) }))));
  }
  function render() {
    const W = root.open || opt.show || opt.warn ? writer() : null;
    if (!W) { undraw(); body.replaceChildren(el('p', { className: 'bc-muted' }, t('svcclear.nomodel'))); return; }
    const { w, ent } = W, base = ent.model.keyBase || 0;
    const all = holders(w);
    const picked = [...ctx.viewer().selection].filter((k) => ctx.entryOf(k) === ent).map((k) => k - base);
    const mine = new Map(picked.filter((id) => all.has(id)).map((id) => [id, all.get(id)]));
    const res = opt.show || root.open || opt.warn ? check(W, opt.warn || !mine.size ? all : mine) : [];
    const shown = mine.size ? res.filter((r) => mine.has(r.id)) : res;
    draw(shown);

    const kids = [el('p', { className: 'bc-muted' }, t('svcclear.intro'))];
    const tick = (name) => {
      const c = el('input', { type: 'checkbox', checked: !!opt[name], ['data-clr-' + name]: '' });
      c.addEventListener('change', () => { opt[name] = c.checked; save(); blocked = null; render(); });
      return el('label', { className: 'bc-check' }, c, ' ', t('svcclear.' + name));
    };
    kids.push(tick('show'), tick('warn'));

    if (picked.length) {
      let runParts = new Set();
      try { runParts = new Set(readRuns(w).flatMap((r) => r.parts)); } catch (e) { console.error(e); }
      const can = picked.filter((id) => !runParts.has(id));
      if (can.length < picked.length) kids.push(el('p', { className: 'bc-muted', 'data-clr-runpart': '' }, t('svcclear.runpart')));
      if (can.length) {
        const first = all.get(can[0]), inputs = {};
        kids.push(el('p', {}, can.length === 1 ? ctx.nameOfKey(base + can[0]) : t('svcclear.picked', { n: can.length })));
        for (const s of SIDES) {
          const mm = first?.values[s] || 0;
          inputs[s] = el('input', { type: 'text', className: 'bc-input', inputMode: 'decimal', value: mm ? len(mm) : '', placeholder: '0', ['data-clr-v']: s });
          kids.push(el('label', {}, t('svcclear.side.' + s), inputs[s]));
        }
        const own = el('input', { type: 'checkbox', checked: first ? first.own : true, 'data-clr-own': '' });
        kids.push(el('label', { className: 'bc-check' }, own, ' ', t('svcclear.own')));
        kids.push(el('div', { className: 'bc-find-row' }, el('button', { type: 'button', className: 'btn-plot btn-sm-cc', 'data-clr-apply': '', onClick: () => {
          const values = {};
          for (const s of SIDES) {
            const text = inputs[s].value.trim(), mm = text === '' ? 0 : parseLen(text, getDisplayUnits());
            if (!Number.isFinite(mm) || mm < 0 || mm > 100000) { ctx.status(t('svcclear.bad', { side: t('svcclear.side.' + s) }), true); return; }
            values[s] = mm;
          }
          const mayEnter = own.checked ? 'yes' : 'no';
          ctx.apply((ed) => new ModelWriter(ed.W, ed.api, ed.mid).run((m) => {
            for (const id of can) {
              if (!all.has(id) && !SIDES.some((s) => values[s] > 0)) continue;
              m.upsertPset(id, PSET, [...SIDES.map((s) => [PROP[s], 'IFCLENGTHMEASURE', m.u(values[s])]), ['ConnectionsMayEnter', 'IFCLABEL', mayEnter]]);
            }
            return {};
          }), t('svcclear.title'));
          ctx.status(t('svcclear.saved', { n: can.length }));
          report = null; blocked = null; render();
        } }, t('svcclear.apply'))));
        const sh = shortSides(shown);
        if (mine.size) kids.push(el('p', { 'data-clr-state': '' }, sh.length ? t('svcclear.blocked', { n: sh.length }) : t('svcclear.clear')));
        if (sh.length) kids.push(el('ul', { className: 'bc-clash-results', 'data-clr-shorts': '' }, sh.map(shortRow)));
      }
    } else kids.push(el('p', { className: 'bc-muted' }, t('svcclear.pick')));

    kids.push(el('div', { className: 'bc-find-row' },
      el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-clr-checkall': '', onClick: () => { const W2 = writer(); if (!W2) return; const h = holders(W2.w), r = check(W2, h); report = { n: r.length, short: shortSides(r) }; render(); } }, t('svcclear.checkall'))));
    if (report) {
      kids.push(el('p', { 'data-clr-report': '' }, t('svcclear.report', { n: report.n, short: report.short.length })));
      if (report.short.length) {
        kids.push(el('ul', { className: 'bc-clash-results' }, report.short.map(shortRow)));
        kids.push(el('div', { className: 'bc-find-row' }, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-clr-csv': '', onClick: () => {
          const q = (x) => '"' + String(x).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""') + '"';
          const rows = [['component', 'side', 'required_mm', 'available_mm', 'missing_mm', 'blocked_by'], ...report.short.map((s) => [ctx.nameOfKey(s.key), s.side, Math.round(s.need * 1000), Math.round(s.have * 1000), Math.round(s.missing * 1000), ctx.nameOfKey(s.by)])];
          ctx.download('service-clearances.csv', rows.map((r) => r.map(q).join(',')).join('\r\n') + '\r\n', 'text/csv');
        } }, t('svcclear.csv'))));
      }
    }
    body.replaceChildren(...kids);

    if (opt.warn) {
      const now = shortSides(res), keys = new Set(now.map((s) => s.key + ':' + s.side + ':' + s.by));
      const fresh = now.filter((s) => !blocked || !blocked.has(s.key + ':' + s.side + ':' + s.by));
      if (fresh.length) { const s = fresh[0]; ctx.status(t('svcclear.warning', { name: ctx.nameOfKey(s.key), side: t('svcclear.side.' + s.side), by: ctx.nameOfKey(s.by), missing: len(s.missing), n: now.length }), true); }
      blocked = keys;
    } else blocked = null;
  }

  // ---- following the model and the selection ----
  /** What the block depends on: the model's undo history, the drawn geometry, the pick and the display unit. */
  function stamp() {
    const v = ctx.viewer(), ed = ctx.editor();
    if (!v || !ed) return '';
    const b = v.batches.map((x) => { let n = batchIds.get(x); if (!n) batchIds.set(x, n = ++batchN); return n; }).join('.');
    return [ed.serial, ed.changes.length, ed.undone.length, b, [...v.selection].join('.'), getDisplayUnits().system || '', ctx.host()?.mi].join('|');
  }
  function tick() {
    if (!(opt.show || opt.warn || root.open)) return;
    const now = stamp();
    // a change is read once it has settled: the view is made again after the model is written
    if (now !== done && now === seen) { done = now; if (now) { if (root.contains(document.activeElement) && document.activeElement.matches('input[type=text]')) { done = ''; return; } report = null; try { render(); } catch (e) { console.error(e); } } else { undraw(); blocked = null; } }
    seen = now;
  }
  function start() { if (!timer) timer = setInterval(tick, 500); }
  root.addEventListener('toggle', () => { if (root.open) { done = stamp(); render(); } });
  start();

  return { node: () => root };
}
