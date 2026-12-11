/* SPDX-License-Identifier: Apache-2.0 */
/**
 * host.js — the Lightning, earthing and busbars adapter for BimCraft (copied from tools/substation/src/substation/hosts/bimcraft.js by
 * tools/substation/sync.mjs). 0.12 EC.13; drawing on the roof MW.278.
 *
 * Reading: the open model's solid shapes (every product that has a shape, as triangles, z up) for the rolling sphere. A very large model is
 * thinned: at most MAX_TRIANGLES triangles are kept.
 * Writing (only when the person draws, and only through the add-on API): the drawn list as one property set on the project, each drawn part as a
 * thin solid (IfcBuildingElementProxy with the same property set) in one api.model.write, and the plan symbols with api.drafting.put on the
 * level chosen for the drawing. The drawn parts are never read back as structure. Points are picked with api.planPick.
 */
import { apply4, ids, inv4, lengthUnitMm, productTriangles } from '../../ifc-util.js';
import { TAG_PSET as DRAFT_TAG } from '../../drafting.js';
import * as LPS from './lib/lps.js';

const CLASSES = ['IFCWALL', 'IFCWALLSTANDARDCASE', 'IFCSLAB', 'IFCROOF', 'IFCCOLUMN', 'IFCBEAM', 'IFCMEMBER', 'IFCPLATE', 'IFCCURTAINWALL', 'IFCSTAIR', 'IFCRAILING', 'IFCCOVERING', 'IFCBUILDINGELEMENTPROXY', 'IFCCHIMNEY'];
const MAX_TRIANGLES = 60000;
const PSET = 'CadCraft_Lightning', PART_CLASS = 'IFCBUILDINGELEMENTPROXY';
const DIA = { rod: 40, roofc: 25, down: 25, electrode: 35, ring: 35 };

const listOf = (w, cls) => { try { return ids(w.api, w.mid, cls); } catch { return []; } };
/** The drawn parts already in the file: express id → the id in the drawn list. */
const partsOf = (w) => { const out = new Map(); for (const id of listOf(w, PART_CLASS)) { const p = w.readPset(id, PSET); if (p) out.set(id, Number(p.Id)); } return out; };

function thin(indices) {
  const n = indices.length / 3;
  if (n <= MAX_TRIANGLES) return indices;
  const keep = Math.ceil(n / MAX_TRIANGLES), idx = [];
  for (let k = 0; k < n; k += keep) idx.push(indices[k * 3], indices[k * 3 + 1], indices[k * 3 + 2]);
  return idx;
}

/** The structure's triangles, the drawn parts left out. C = a matrix that undoes the view's shift, or null. Positions in file units × k. */
function solids(w, C, k) {
  const mm = lengthUnitMm(w.api, w.mid), pos = [], idx = [], drawn = partsOf(w);
  for (const cls of CLASSES) {
    for (const id of listOf(w, cls)) {
      if (drawn.has(id)) continue;
      let tri = null;
      try { tri = productTriangles(w.api, w.mid, id, mm, C); } catch { tri = null; }
      if (!tri || !tri.indices.length) continue;
      const base = pos.length / 3;
      for (let i = 0; i < tri.positions.length; i++) pos.push(tri.positions[i] * mm * k);
      for (let i = 0; i < tri.indices.length; i++) idx.push(base + tri.indices[i]);
    }
  }
  return { positions: pos, indices: idx };
}

export function makeHost(api) {
  const t = api.t;
  const read = () => {
    const r = api.model.read((w) => solids(w, null, 1 / 1000));   // meters
    if (!r || !r.indices || !r.indices.length) return null;
    let zMin = Infinity;
    for (let i = 2; i < r.positions.length; i += 3) zMin = Math.min(zMin, r.positions[i]);
    if (Number.isFinite(zMin)) for (let i = 2; i < r.positions.length; i += 3) r.positions[i] -= zMin;   // the lowest point is the ground
    r.indices = thin(r.indices);
    const cur = api.model.current && api.model.current();
    r.name = cur && cur.name ? '(' + cur.name + ')' : '';
    return r;
  };
  const canDraw = !!(api.planPick && typeof api.planPick.start === 'function' && api.drafting && typeof api.drafting.put === 'function' && typeof api.model.write === 'function');
  return { id: 'bimcraft', notes: [t('substation.bim.note')], actions: [], structure: async () => read(), lps: canDraw ? makeLps(api) : null };
}

function makeLps(api) {
  const t = api.t;
  /** The levels with their matrix (mm), lowest first: a level's plan axes ↔ the model's own. */
  const levels = () => api.model.read((w) => api.model.levels().map((l) => ({ guid: l.guid, name: l.name, M: [...w.storeyWorld(w.byGuid(l.guid))] })))
    .map((l) => ({ ...l, z: l.M[14] })).sort((a, b) => a.z - b.z);
  const levelOf = (data, list = levels()) => list.find((l) => l.guid === data.level) || list[list.length - 1] || null;
  const toWorld = (L, p) => apply4(L.M, p[0], p[1], 0).slice(0, 2);
  const toPlan = (L) => { const Mi = inv4(L.M); return (p) => apply4(Mi, p[0], p[1], p[2] ?? L.z).slice(0, 2); };

  function load() {
    const got = api.model.read((w) => {
      const pid = listOf(w, 'IFCPROJECT')[0], p = pid === undefined ? null : w.readPset(pid, PSET);
      return { text: p ? String(p.Data || '') : '', parts: [...partsOf(w).values()] };
    });
    const data = LPS.clean(got.text), have = new Set(got.parts);
    data.items = data.items.filter((it) => have.has(it.id));   // a part deleted in the model is no longer part of the system
    return data;
  }

  function writeParts(w, data) {
    const old = [...partsOf(w).keys()];
    if (old.length) w.dropProduct(old);
    const pid = listOf(w, 'IFCPROJECT')[0];
    w.upsertPset(pid, PSET, [['Data', 'IFCTEXT', JSON.stringify(data)]]);
    const st = w.byGuid(data.level);
    if (!st) { if (data.items.length) throw new Error(t('substation.lps.nolevel')); return 0; }
    const sl = w.api.GetLine(w.mid, st, false), Mi = inv4(w.storeyWorld(st)), local = (p) => apply4(Mi, p[0], p[1], p[2]);
    const style = w.surfaceStyle('Lightning protection', [0.72, 0.42, 0.15], 0);   // i18n-ignore: a style name kept in the file
    for (const it of data.items) {
      let item, type;
      if (it.kind === 'joint') {
        const [x, y, z] = local(it.pts[0]);
        item = w.box(x - 60, y - 60, z - 60, x + 60, y + 60, z + 60); type = 'SweptSolid';
      } else {
        const a = it.pts[0];
        const path = (it.kind === 'rod' ? [a, [a[0], a[1], a[2] + it.height]] : it.kind === 'electrode' ? [a, [a[0], a[1], a[2] - it.length]] : it.kind === 'ring' ? [...it.pts, a] : it.pts).map(local);
        const run = path.filter((p, i) => !i || Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1], p[2] - path[i - 1][2]) > 1);
        if (run.length < 2) continue;
        const line = w.polyline3(run), radius = Math.round(w.u(DIA[it.kind] / 2) * 1e6) / 1e6;
        item = w.v4 ? w.make('IFCSWEPTDISKSOLID', w.H(line), radius, null, null, null) : w.make('IFCSWEPTDISKSOLID', w.H(line), radius, null, 0, run.length - 1);
        type = 'AdvancedSweptSolid';
      }
      const g = w.gid();
      const id = w.make(PART_CLASS, g, w.ownerHistory(), w.L(t('substation.lps.kind.' + it.kind) + ' ' + it.label), null, w.L('Lightning protection'), w.H(w.placeAt(sl.ObjectPlacement.value, 0, 0, 0, 0)), null, w.L(it.label), ...w.occExtra(PART_CLASS, { ifc: { predefined: 'NOTDEFINED' } }));   // i18n-ignore: the ObjectType kept in the file
      w.noteGuid(g, id);
      w.setShape(id, [w.rep('body', 'Body', type, [item])]);
      w.styleItem(item, style);
      w.contain(id, st);
      w.upsertPset(id, PSET, [['Id', 'IFCINTEGER', it.id], ['Kind', 'IFCLABEL', it.kind]]);
    }
    return data.items.length;
  }

  const draft = async (tag, data, marks) => {
    const L = levelOf(data);
    if (!L) return;
    const plan = toPlan(L);
    await api.drafting.put(tag, marks.map((m) => ({ level: L.guid, kind: m.kind, pts: m.pts.map(plan), closed: m.closed, pattern: m.pattern, order: 0 })), { label: t('substation.lps.step.plan') });
  };

  return {
    levels: () => levels().map(({ guid, name, z }) => ({ guid, name, z })),
    open: () => !!(api.model.current && api.model.current()),
    load,
    /** The list, its parts and its plan symbols into the model: two undo steps (the parts, then the symbols). */
    async save(data, label) {
      await api.model.write(label, (w) => writeParts(w, data));
      await draft('lps', data, LPS.planMarks(data));
    },
    /** Crosses where the sphere touches (points in mm, the model's x and y); an empty list removes them. Nothing to draw or remove = no undo step. */
    async touches(data, points) {
      if (!points.length && !api.model.read((w) => listOf(w, 'IFCANNOTATION').some((id) => w.readPset(id, DRAFT_TAG)?.Tag === 'lps-touch'))) return;
      await draft('lps-touch', data, LPS.touchMarks(points));
    },
    /** The structure as triangles in mm, the model's own axes. `light` = thinned for the sphere; the roof is read from every triangle. */
    scene(light = false) {
      const r = api.model.read((w) => solids(w, inv4(w.api.GetCoordinationMatrix(w.mid)), 1));
      if (!r || !r.indices.length) return null;
      if (light) r.indices = thin(r.indices);
      const cur = api.model.current && api.model.current();
      r.name = cur && cur.name ? '(' + cur.name + ')' : '';
      return r;
    },
    /** Points picked on the plan of the drawing's level, handed over in the model's x and y (mm). session = { level, click(p), lines(p) → [[x, y]…][], status(), cancel() } → { redraw, stop } | null */
    pick(session) {
      const L = levels().find((l) => l.guid === session.level);
      if (!L) return null;
      const plan = toPlan(L);
      let at = null;
      return api.planPick.start({
        storey: L.guid,
        move: (p) => { at = toWorld(L, p); },
        click: (p) => { at = toWorld(L, p); session.click(at); },
        typed: () => false,
        cancel: () => session.cancel(),
        outline: () => ({ lines: session.lines(at).map((pts) => ({ pts: pts.map(plan), closed: false, dashed: true })), at: null, hud: '', status: session.status() }),
      });
    },
    onChange: (fn) => api.model.onChange(fn),
  };
}
