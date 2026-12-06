/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hosts/bimcraft.js — the BimCraft adapter (copied to host.js by tools/fluidpower3d/sync.mjs). The one file that knows BimCraft's add-on API.
 * makeHost(api) returns plain-data methods for the panel; each model write is one undo step. Engine API: lib/fluidpower3d/README.md and docs/0.13-fx/fluid3d-engine.md.
 * Lengths mm in the storey's plan axes, pressure Pa, angles degrees at the edges.
 */
import { writeComponent, writeHose, writeTube, writeManifold, linkElement, dropHoses, writeCircuit, readCircuit as readStoredCircuit, readLinked } from './ifc-write.js';
import * as E from './lib/fluidpower3d/index.js';
import { openLink } from './ui/channel.js';

const TABLES = E.defaultTables();
const BOX = { tank: [300, 200, 160], reservoir: [300, 200, 160], pump: [120, 90, 90], motor: [120, 90, 90], accumulator: [90, 90, 260], filter: [90, 70, 120], default: [110, 80, 70] };
const boxMesh = (w, d, h) => {
  const x = w / 2, y = d / 2, P = [[-x, -y, 0], [x, -y, 0], [x, y, 0], [-x, y, 0], [-x, -y, h], [x, -y, h], [x, y, h], [-x, y, h]];
  return { positions: P.flat(), indices: [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7] };
};
const cylMesh = (len, r, x0 = 0, n = 24) => {   // along +X
  const P = [], I = [];
  for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n; P.push(x0, r * Math.cos(a), r * Math.sin(a)); }
  for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n; P.push(x0 + len, r * Math.cos(a), r * Math.sin(a)); }
  P.push(x0, 0, 0, x0 + len, 0, 0);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(i, n + j, n + i, i, j, n + j, 2 * n, j, i, 2 * n + 1, n + i, n + j); }
  return { positions: P, indices: I };
};
const merge = (a, b) => ({ positions: [...a.positions, ...b.positions], indices: [...a.indices, ...b.indices.map((i) => i + a.positions.length / 3)] });

/** A placeholder body and port layout for one diagram part (spec 2.3). The cylinder's axis is the element's +X. */
export function placeholder(part) {
  const ports = (part.ports || []).filter((p) => !E.isShaftPort(part.type, p)), params = part.params || {};
  if (/^cylinder/.test(part.type)) {
    const bore = Math.max(20, (Number(params.bore) || Number(params.pistonDia) || 0.05) * 1000), stroke = Math.max(50, (Number(params.stroke) || 0.2) * 1000), r = bore / 2 + 8, L = stroke + 60;
    const mesh = merge(cylMesh(L, r), cylMesh(stroke, Math.max(6, bore * 0.2), L));
    const at = { A: [20, 0, r], B: [L - 20, 0, r] };
    return { mesh, ports: ports.map((n, i) => { const p = at[n] || [20 + 40 * i, 0, r]; return { name: n, x: p[0], y: p[1], z: p[2], axis: [0, 0, 1], size: 12 }; }) };
  }
  const [w, d, h] = BOX[part.type] || BOX.default, n = Math.max(1, ports.length), pitch = Math.min(30, (w - 20) / n);
  return { mesh: boxMesh(w, d, h), ports: ports.map((name, i) => ({ name, x: (i - (n - 1) / 2) * pitch, y: 0, z: h, axis: [0, 0, 1], size: 12 })) };
}

const tagNext = (list, prefix) => { let m = 0; for (const t of list) { const k = /^([A-Z]+)-(\d+)$/.exec(t || ''); if (k && k[1] === prefix) m = Math.max(m, Number(k[2])); } return prefix + '-' + String(m + 1).padStart(3, '0'); };

export function makeHost(api) {
  const need = () => { if (!api.model.current()) throw new Error(api.t('fp3d.err.nomodel')); };
  const host = {
    kind: 'bimcraft', E, tables: TABLES,
    levels() { try { return api.model.levels(); } catch { return []; } },
    /** false when the open model is not IFC4 (the add-on writes IFC4 classes). null when no model is open. */
    ifc4() { if (!api.model.current()) return null; try { return !!api.model.read((w) => !!w.v4); } catch { return null; } },
    storedCircuit() {
      try { const r = api.model.read((w) => readStoredCircuit(w)); if (r && r.text) return r; } catch { /* no model */ }
      const s = api.storage.get('circuit');
      return s ? { text: s, id: '', hash: '' } : null;
    },
    circuit() { const s = host.storedCircuit(); if (!s) return null; const r = E.readCircuit(s.text); return r.ok ? r.circuit : null; },
    async linkCircuit(text) {
      need();
      const r = E.readCircuit(text);
      if (!r.ok) throw new Error(api.t('fp3d.err.circuit', { why: (r.problems.find((p) => p.severity === 'error') || r.problems[0] || {}).text || '' }));
      const when = new Date().toISOString();   // outside the write fn: a redo writes the same text
      await api.model.write(api.t('fp3d.undo.link-circuit'), (w) => { writeCircuit(w, text, { id: r.circuit.id, hash: r.circuit.hash, linkedAt: when }); return null; });
      api.storage.set('circuit', text);
      return r;
    },
    snapshot() { need(); return { linked: api.model.read((w) => readLinked(w)), ports: api.mep.ports() }; },
    /** The port of whatever element carries the diagram port "V1.P": a placed component (Part + PortMap) or a manifold (PortMap names the full ref). */
    frameOf(snap, ref) {
      const [part, port] = ref.split('.');
      for (const el of snap.linked) {
        if (el.link.Role !== 'component' && el.link.Role !== 'manifold') continue;
        let map = {}; try { map = JSON.parse(el.link.PortMap || '{}'); } catch { map = {}; }
        const name = Object.keys(map).find((k) => (el.link.Role === 'manifold' ? map[k] === ref : el.link.Part === part && map[k] === port));
        if (!name) continue;
        const p = snap.ports.find((q) => q.ownerGuid === el.guid && (q.name === name || q.portName === name));
        if (p && p.at) return { guid: el.guid, port: name, storey: p.storey, port3: { p: p.at, n: p.out || [0, 0, 1] }, size: p.size || 12, diagram: ref };
      }
      return null;
    },
    async placeParts(circuit, storeyGuid) {
      need();
      const snap = host.snapshot(), have = new Set(snap.linked.filter((x) => x.link.Role === 'component').map((x) => x.link.Part));
      const todo = circuit.parts.filter((p) => !have.has(p.id) && p.ports.some((n) => !E.isShaftPort(p.type, n)));
      const lv = host.levels().find((l) => l.guid === storeyGuid) || host.levels()[0];
      if (!lv) throw new Error(api.t('fp3d.err.nomodel'));
      const specs = todo.map((p, k) => ({ part: p, ph: placeholder(p), at: [(k % 5) * 400, Math.floor(k / 5) * 400, 0] }));
      const r = await api.model.write(api.t('fp3d.undo.place-parts'), (w) => {
        const st = w.byGuid(lv.guid);
        for (const s of specs) writeComponent(w, api, st, { tag: s.part.id, part: s.part.id, type: s.part.type, at: s.at, mesh: s.ph.mesh, ports: s.ph.ports.map((p) => ({ ...p, diagramPort: p.name })), link: { circuit: circuit.id, hash: circuit.hash }, params: JSON.stringify(s.part.params || {}) });
        return null;
      });
      return { n: specs.length, guids: r.guids };
    },
    /** Elements the person could link to a diagram part: the current selection, with their ports. */
    selectionForLink() {
      need();
      const snap = host.snapshot(), sel = api.model.selection();
      const out = [];
      for (const id of sel) {
        const ports = snap.ports.filter((p) => p.owner === id);
        out.push({ id, ports: ports.map((p) => p.name), guid: ports[0] ? ports[0].ownerGuid : null });
      }
      return out.filter((x) => x.guid);
    },
    async linkExisting(circuit, guid, partId, map) {
      need();
      const part = circuit.parts.find((p) => p.id === partId);
      await api.model.write(api.t('fp3d.undo.link-element'), (w) => { linkElement(w, api, guid, { circuit: circuit.id, hash: circuit.hash, part: partId, type: part ? part.type : '', map }); return null; });
    },

    // ---------------------------------------------------------------------------------------- hoses
    pressureFor(circuit, net, enteredBar, override) {
      const sim = E.simulatedOf(circuit);
      const p = E.workingPressure({ net, circuit, simulated: sim, entered: enteredBar > 0 ? enteredBar * 1e5 : null, override: !!override });
      return { ...p, label: p.source === 'simulated' && sim ? sim.label : '' };
    },
    /** One hose from the engine: ports -> frames -> shape -> record. o = options (type, dash, fittingA/B, rotA/B, length, step, allowance, pressureBar). */
    buildOne(circuit, snap, seg, o, tag) {
      const a = host.frameOf(snap, seg.from), b = host.frameOf(snap, seg.to);
      if (!a || !b) return { missing: !a ? seg.from.split('.')[0] : seg.to.split('.')[0] };
      const built = E.hoseBuild({ portA: a.port3, portB: b.port3, type: o.type, dash: o.dash, fittingA: o.fittingA || '', fittingB: o.fittingB || '', rotA: o.rotA || 0, rotB: o.rotB || 0, length: o.length > 0 ? o.length : 'auto',
        net: seg.net, from: seg.from, to: seg.to, tag, pressure: host.pressureFor(circuit, seg.net, o.pressureBar, o.pressureOverride), tables: TABLES, step: o.step || 5, allowance: o.allowance === undefined ? 0.02 : o.allowance });
      return { a, b, built, seg, tag };
    },
    async makeHoses(circuit, o = {}) {
      need();
      const snap = host.snapshot(), existing = snap.linked.filter((x) => x.link.Role === 'hose');
      const have = new Set(existing.map((h) => h.hose && h.hose.From + '>' + h.hose.To));
      const segs = E.expectedSegments(circuit).filter((s) => (!o.net || s.net === o.net) && !have.has(s.from + '>' + s.to));
      const tags = existing.map((h) => h.tag), made = [], missing = new Set();
      for (const s of segs) {
        const tag = tagNext([...tags, ...made.map((m) => m.tag)], 'H');
        const r = host.buildOne(circuit, snap, s, { ...o, ...(api.storage.get('over:' + tag) || {}) }, tag);
        if (r.missing) missing.add(r.missing); else made.push(r);
      }
      if (missing.size) throw new Error(api.t('fp3d.err.noparts', { missing: [...missing].join(', ') }));
      if (made.length) await host.writeHoses(circuit, made, snap);
      return { n: made.length, problems: made.flatMap((m) => m.built.problems), made };
    },
    async writeHoses(circuit, made, snap) {
      const lv = host.levels();
      await api.model.write(api.t('fp3d.undo.hoses'), (w) => {
        for (const m of made) {
          const st = w.byGuid(m.a.storey || (lv[0] && lv[0].guid));
          writeHose(w, api, st, { tag: m.tag, net: m.seg.net, points: m.built.shape.points, od: m.built.record.props.OuterDiameter || 20, bore: m.built.record.props.InnerDiameter || 12, circuit: circuit.id, hash: circuit.hash, props: m.built.record.props,
            a: { guid: m.a.guid, port: m.a.port, diagram: m.seg.from }, b: { guid: m.b.guid, port: m.b.port, diagram: m.seg.to } });
        }
        return null;
      });
    },
    /** Hoses made again from the ports as they are now (a part moved): same tag, same options, the person's per-hose settings kept. */
    async updateHoses(circuit, o = {}) {
      need();
      const snap = host.snapshot(), hoses = snap.linked.filter((x) => x.link.Role === 'hose' && x.hose);
      const made = [], gone = [];
      for (const h of hoses) {
        const ov = api.storage.get('over:' + h.tag) || {}, hp = h.hose;
        const r = host.buildOne(circuit, snap, { net: hp.Net, from: hp.From, to: hp.To }, { type: hp.HoseType, dash: hp.DashSize, fittingA: hp.FittingA, fittingB: hp.FittingB, length: hp.Shape === 'length' ? hp.OverallLength : 0, pressureBar: o.pressureBar, ...ov }, h.tag);
        if (r.missing) continue;
        gone.push(h.guid); made.push(r);
      }
      if (gone.length) { await api.model.write(api.t('fp3d.undo.remove-old-hoses'), (w) => { dropHoses(w, gone); return null; }); await host.writeHoses(circuit, made, snap); }
      return { n: made.length, problems: made.flatMap((m) => m.built.problems), made };
    },
    setOverride(tag, patch) { api.storage.set('over:' + tag, { ...(api.storage.get('over:' + tag) || {}), ...patch }); },
    async removeHoses(guids) { return api.model.write(api.t('fp3d.undo.remove-hoses'), (w) => { dropHoses(w, guids); return null; }); },
    /** Hose against the model's own surfaces and against other hoses (points near the two ends are left out: they are the joined parts). */
    checkClearance(clearance = 5) {
      need();
      const snap = host.snapshot(), hoses = snap.linked.filter((x) => x.link.Role === 'hose' && x.hose), out = [];
      const pts = new Map(hoses.map((h) => [h.tag, JSON.parse(h.hose.PointsMm || '[]')]));
      for (const h of hoses) {
        const P = pts.get(h.tag); if (P.length < 2) continue;
        const r = (h.hose.OuterDiameter || 20) / 2, pad = r + clearance + 5, ends = [P[0], P[P.length - 1]];
        const box = { x0: Math.min(...P.map((p) => p[0])) - pad, x1: Math.max(...P.map((p) => p[0])) + pad, y0: Math.min(...P.map((p) => p[1])) - pad, y1: Math.max(...P.map((p) => p[1])) + pad, z0: Math.min(...P.map((p) => p[2])) - pad, z1: Math.max(...P.map((p) => p[2])) + pad };
        const st = (snap.ports.find((q) => q.ownerGuid === h.guid) || {}).storey;
        let tris = [];
        try { tris = st ? api.model.triangles(st, { box }).flatMap((g) => g.tris) : []; } catch { tris = []; }
        const hits = E.clearanceHits(P, r, tris, { clearance, max: 50 }).filter((x) => ends.every((e) => E.dist(e, x.point) > 150));
        if (hits.length) out.push(E.problem('hose.clearance', 'warning', { tag: h.tag, distance: Math.round(Math.min(...hits.map((x) => x.distance)) * 10) / 10, need: clearance }, [{ kind: 'hose', id: h.tag }]));
        for (const g of hoses) {
          if (g.tag <= h.tag) continue;
          const d = E.polyPolyDist(P, pts.get(g.tag)).d - r - (g.hose.OuterDiameter || 20) / 2;
          if (d < clearance) out.push(E.problem('hose.hoseHose', 'warning', { tag: h.tag, other: g.tag, distance: Math.round(d * 10) / 10 }, [{ kind: 'hose', id: h.tag }]));
        }
      }
      return out;
    },
    /** Moving ends: a cylinder's port B on a hose, retracted / mid / extended (the axis is the line from the cylinder's port A to its port B, so a linked cylinder's real axis). */
    strokeFor(circuit, tag) {
      const snap = host.snapshot(), h = snap.linked.find((x) => x.link.Role === 'hose' && x.tag === tag && x.hose);
      if (!h) return null;
      const hp = h.hose;
      for (const [side, ref] of [['portA', hp.From], ['portB', hp.To]]) {
        const [part, port] = ref.split('.'), stroke = E.strokeMm(circuit, part);
        const pdef = circuit.parts.find((p) => p.id === part);
        if (!stroke || !pdef || !/^cylinder/.test(pdef.type) || port !== 'B') continue;
        const a = host.frameOf(snap, hp.From), b = host.frameOf(snap, hp.To);
        const fa = host.frameOf(snap, part + '.A'), fb = host.frameOf(snap, part + '.B');
        const axis = fa && fb ? E.unit(E.sub(fb.port3.p, fa.port3.p)) : [1, 0, 0];   // the rod end moves away from the cap end: the real axis of the linked cylinder
        const ov = api.storage.get('over:' + tag) || {};
        const base = { portA: a.port3, portB: b.port3, type: hp.HoseType, dash: hp.DashSize, fittingA: hp.FittingA, fittingB: hp.FittingB, rotA: ov.rotA || 0, rotB: ov.rotB || 0, net: hp.Net, from: hp.From, to: hp.To, tag, tables: TABLES };
        return E.hoseStrokeCheck({ base, moving: side, travel: { dir: axis, stroke }, length: hp.Shape === 'length' ? hp.OverallLength : 'auto' });
      }
      return null;
    },

    // ---------------------------------------------------------------------------------------- tubes
    async makeTube(circuit, seg, o) {
      need();
      const snap = host.snapshot(), a = host.frameOf(snap, seg.from), b = host.frameOf(snap, seg.to);
      if (!a || !b) throw new Error(api.t('fp3d.err.noparts', { missing: !a ? seg.from.split('.')[0] : seg.to.split('.')[0] }));
      const tags = snap.linked.filter((x) => x.link.Role === 'tube').map((x) => x.tag), tag = tagNext(tags, 'T');
      let points = o.points;
      if (!points) {
        const lead = Math.max(o.clr * 2, o.od * 2);
        const r = E.routeTube({ boxes: [], a: a.port3.p, b: b.port3.p, radius: o.od / 2, clearance: 0, clr: o.clr, lead, aDir: a.port3.n, bDir: b.port3.n, tag });
        if (!r.ok) throw new Error(r.reason || api.t('fp3d.err.noroute'));
        points = r.points;
      }
      const input = { points, od: o.od, wall: o.wall, clr: o.clr, minStraight: o.minStraight || 0, minFirst: o.minFirst || 0, springback: Number.isFinite(o.springback) ? o.springback : undefined, endAllowance: o.endAllowance || 0, signFlip: !!o.signFlip, tag };
      const tube = E.tubeFromPoints(input);
      const rec = E.tubeRecord({ tube, input, net: seg.net, from: seg.from, to: seg.to, tag, material: o.material || 'ex-steel', signFlip: !!o.signFlip });
      const lv = host.levels();
      await api.model.write(api.t('fp3d.undo.tube'), (w) => { writeTube(w, api, w.byGuid(a.storey || (lv[0] && lv[0].guid)), { tag, net: seg.net, od: o.od, centerline: E.tubeCenterline(points, o.clr), polygonal: E.tubePolygonal(points, o.clr), props: rec.props, circuit: circuit.id, hash: circuit.hash, bore: o.od - 2 * o.wall,
        a: { guid: a.guid, port: a.port, diagram: seg.from }, b: { guid: b.guid, port: b.port, diagram: seg.to } }); return null; });
      return { tag, tube, record: rec, problems: [...tube.problems, ...rec.problems] };
    },

    // ---------------------------------------------------------------------------------------- manifolds
    manifoldState(tag) { return api.storage.get('mf:' + tag) || null; },
    saveManifold(tag, st) { api.storage.set('mf:' + tag, st); },
    manifoldList() { const k = api.storage.get('mf:list'); return Array.isArray(k) ? k : []; },
    startManifold(circuit, partId, tag) {
      const part = circuit.parts.find((p) => p.id === partId);
      if (!part) return null;
      const ports = part.ports.filter((n) => !E.isShaftPort(part.type, n)).map((n) => ({ diagramPort: partId + '.' + n, net: circuit.portNet[partId + '.' + n] }));
      const st = { tag, part: partId, material: 'ex-steel', minWall: 3, ...E.manifoldStart({ ports, dia: 10 }) };
      host.saveManifold(tag, st);
      const list = host.manifoldList(); if (!list.includes(tag)) api.storage.set('mf:list', [...list, tag]);
      return st;
    },
    manifoldCheck(st) { return E.manifoldCheck({ size: st.size, drills: st.drills, ports: st.ports, minWall: st.minWall, stress: st.stress || null, pressures: st.pressures || null }); },
    /** Writes (or rewrites) the block in the model; the old element with the same Tag goes first. One undo step per call. */
    async applyManifold(circuit, st, storeyGuid) {
      need();
      const snap = host.snapshot(), old = snap.linked.find((x) => x.link.Role === 'manifold' && x.tag === st.tag);
      const check = host.manifoldCheck(st), csg = E.manifoldCsg({ size: st.size, drills: st.drills });
      const rec = E.manifoldRecord({ tag: st.tag, part: st.part, size: st.size, drills: st.drills, ports: st.ports, check, material: st.material, minWall: st.minWall, stress: st.stress });
      const lv = host.levels().find((l) => l.guid === storeyGuid) || host.levels()[0];
      const at = old ? null : [-600, 0, 0];
      if (old) await api.model.write(api.t('fp3d.undo.remove-manifold'), (w) => { dropHoses(w, [old.guid]); return null; });
      const r = await api.model.write(api.t('fp3d.undo.manifold-block'), (w) => writeManifold(w, api, w.byGuid(lv.guid), { tag: st.tag, at: at || [-600, 0, 0], size: st.size, csg, ports: st.ports, props: rec.props, circuit: circuit.id, hash: circuit.hash }) && null);
      return { check, problems: rec.problems, guids: r.guids };
    },

    // ---------------------------------------------------------------------------------------- the link with the CadCraft diagram (phase 4)
    /** What the 3D model holds, in the shape FluidLink.merge('three', ...) takes. A hose's end is "ok" when it is still where its port is. */
    threeSnapshot() {
      const snap = host.snapshot(), parts = [], segments = [];
      for (const el of snap.linked) {
        if (el.link.Role === 'component') { let map = {}; try { map = JSON.parse(el.link.PortMap || '{}'); } catch { map = {}; } parts.push({ tag: el.link.Part, type: el.link.PartType || '', ports: Object.values(map), guid: el.guid }); }
        else if ((el.link.Role === 'hose' && el.hose) || (el.link.Role === 'tube' && el.tube)) {
          const p = el.hose || el.tube; let ends = null; try { ends = JSON.parse(p.Ends || 'null'); } catch { ends = null; }
          let endsOk;
          if (ends && ends.a && ends.b) { const a = host.frameOf(snap, p.From), b = host.frameOf(snap, p.To); endsOk = !!(a && b && E.dist(a.port3.p, ends.a.port.p) < 1 && E.dist(b.port3.p, ends.b.port.p) < 1); }
          segments.push({ guid: el.guid, net: p.Net, from: p.From, to: p.To, role: el.link.Role, endsOk });
        }
      }
      return { parts, segments };
    },
    /** The two lists (what 3D still owes the diagram, what the diagram lacks) from the circuit in the model. The link's memory is kept in add-on storage. */
    linkReport(circuit) {
      const fl = new E.FluidLink(api.storage.get('link') || null);
      fl.merge('diagram', circuit); fl.merge('three', host.threeSnapshot());
      api.storage.set('link', fl.json());
      return { to3d: fl.pending('three'), toDiagram: fl.pending('diagram'), states: fl.states() };
    },
    ackLink(circuit, view, id) {
      const fl = new E.FluidLink(api.storage.get('link') || null);
      fl.merge('diagram', circuit); fl.merge('three', host.threeSnapshot());
      const ok = fl.acknowledge(view, id); api.storage.set('link', fl.json()); return ok;
    },
    /** A rename the diagram made: the 3D object takes the new tag (its link set, name and tag). */
    async renameInModel(guid, to) {
      await api.model.write(api.t('fp3d.undo.rename-part'), (w) => { const id = w.productByGuid(guid); if (!id) throw new Error(api.t('fp3d.err.gone')); w.upsertPset(id, 'CadCraft_FluidLink', [['Part', 'IFCLABEL', to]]); return null; });
      const id = api.model.read((w) => w.productByGuid(guid));
      if (id) { try { api.edit.setAttribute(id, 'Name', to); } catch { /* the name stays */ } }
    },
    _link: null,
    linkChannel() { if (!host._link) host._link = openLink(); return host._link; },
    /** The circuit CadCraft sent that the model has not taken yet (newer than the one it holds), or null. */
    async waiting() {
      const m = await host.linkChannel().get('circuit');
      if (!m || !m.sentAt || api.storage.get('dismissed') === m.sentAt) return null;
      const have = host.circuit();
      if (have && have.link && have.link.sentAt === m.sentAt) return null;
      return m;
    },
    /** What CadCraft last said about its diagram: { file, sig, at }, or null. */
    async diagram() { return host.linkChannel().get('diagram'); },
    dismissWaiting(m) { api.storage.set('dismissed', m.sentAt); },
    async takeWaiting(m) { return host.linkCircuit(JSON.stringify(m)); },
    async sendPending(rows, hash) {
      const ch = host.linkChannel();
      await ch.put('pending', { circuitHash: hash, at: new Date().toISOString(), rows: rows.map((r) => ({ id: r.id, kind: r.kind, action: r.action, text: r.text, part: r.part || '' })) });
      ch.post({ kind: 'pending' });
    },
    dispose() { if (host._link) { host._link.close(); host._link = null; } },

    // ---------------------------------------------------------------------------------------- schedules
    records() {
      const snap = host.snapshot(), by = (role, k) => snap.linked.filter((x) => x.link.Role === role && x[k]);
      return { snap, hoses: by('hose', 'hose'), tubes: by('tube', 'tube'), manifolds: by('manifold', 'manifold') };
    },
    select(ids) { api.model.select(ids); },
    download(name, text, type = 'text/csv') {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([type === 'text/csv' ? '﻿' + text : text], { type })); a.download = name;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    },
  };
  return host;
}
