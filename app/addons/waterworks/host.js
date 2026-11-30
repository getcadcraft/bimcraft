/* SPDX-License-Identifier: Apache-2.0 */
/**
 * host.js — WaterWorks' adapter for BimCraft (copied from tools/waternet-engine/hosts/src/bimcraft.js by tools/waternet-engine/hosts/sync.mjs). 0.12 WN.16.
 *
 * The network is read from the model's PIPE RUNS (api.mep.runs(): the centre line with its heights above the level, the size from the pipe table's inside diameter,
 * the valves on it). Runs of the chosen systems (default cw, hw, hwr, fire) become mains; run ends that meet, or an end on another run's line, are one node; a valve on a
 * run is a short link (open or closed); the level's height is added to every point. Reservoirs, tanks, hydrants and demands are not model objects here: they are
 * `mark` lines in the mapping box, x and y in metres in the model's plan axes (the panel's "Mark a point" button writes one at the first run's end).
 * Results are written as elements: a thin coloured solid along every main and a marker at every node, each with the result in its Name and in the property set
 * `CadCraft_WaterWorks` (Job = waterworks), ONE undo step through api.model.write; "Remove" takes only those away.
 *
 *   system cw hw fire          # the pipe systems that are the water network
 *   c copper=140 steel=120     # Hazen-Williams C by the run's material (default C: the panel's)
 *   mark reservoir 0 0 name=Source head=60       # head in metres (total head)
 *   mark hydrant 25 10 demand=500                # demand in gpm or L/s
 *   mark tank 40 40 level=3 min=1 max=6 diameter=8
 *   mark valve 12 0 status=closed vkind=gate
 */
import { ids } from '../../ifc-util.js';
import { sectionOf } from '../../mep-model.js';
import { parseMap, toMetres } from './lib/hosts/hostnet.js';

export const PSET = 'CadCraft_WaterWorks';
const JOB = 'waterworks';
export const DEFAULT_MAP = ['system cw hw hwr fire', 'c copper=130 steel=120 pvc=150', '# mark reservoir 0 0 name=Source head=60', '# mark hydrant 25 10 demand=500'].join('\n');
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const rgb = (hex) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(hex)); const n = m ? parseInt(m[1], 16) : 0xb8b8b0; return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const CLASS = 'IFCBUILDINGELEMENTPROXY';
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function mine(w) { const out = []; let list = []; try { list = ids(w.api, w.mid, CLASS); } catch { list = []; } for (const id of list) { let ps = null; try { ps = w.readPset(id, PSET); } catch { ps = null; } if (ps && ps.Job === JOB) out.push(id); } return out; }
export function dropJob(w) { const old = mine(w); if (old.length) w.dropProduct(old); return old.length; }
const ring = (r, n = 12) => Array.from({ length: n }, (_, i) => [r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n)]);

/** Write the painted network (mm, plan axes of the level at `elev` mm) into the model. */
export function writeResults(w, storeyGuid, items, elev) {
  const st = w.byGuid(storeyGuid);
  if (!st) throw new Error('storey');
  const stl = w.api.GetLine(w.mid, st, false);
  dropJob(w);
  const styles = new Map(), style = (hex) => { if (!styles.has(hex)) styles.set(hex, w.surfaceStyle('WaterWorks ' + hex, rgb(hex), 0)); return styles.get(hex); };
  let n = 0;
  for (const e of items) {
    const lp = w.placeAt(stl.ObjectPlacement.value, 0, 0, 0, 0), g = w.gid();
    const id = w.make(CLASS, g, w.ownerHistory(), w.L(e.name), null, w.L('WaterWorks result'), w.H(lp), null, w.L(e.key), ...w.occExtra(CLASS, { ifc: { predefined: 'USERDEFINED' } }));
    w.noteGuid(g, id);
    const item = w.extrudeAt(w.profile(ring(e.r)), w.axisFrame(e.origin, e.z, e.x), e.depth);
    w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', [item])]);
    w.styleItem(item, style(e.color));
    w.contain(id, st);
    w.upsertPset(id, PSET, [['Job', 'IFCLABEL', JOB], ['Kind', 'IFCLABEL', e.kind], ['Id', 'IFCLABEL', e.key], ['Result', 'IFCLABEL', e.text || '']]);
    n++;
  }
  return n;
}

export function makeHost(api) {
  const t = api.t;
  const last = { storey: null, elevation: 0 };
  return {
    id: 'bimcraft', objects: true, inheritZ: false,
    mapping: DEFAULT_MAP, notes: [t('wnh.bim.note')],
    defaultUnits() { return 'ft'; },
    read({ units, mapping }) {
      const rules = parseMap(mapping);
      const sys = new Set(rules.filter((r) => r.head === 'system').flatMap((r) => r.args.map((a) => a.toLowerCase())));
      if (!sys.size) ['cw', 'hw', 'hwr', 'fire'].forEach((s) => sys.add(s));
      const cBy = {}; for (const r of rules.filter((q) => q.head === 'c')) for (const [k, v] of Object.entries(r.kv)) cBy[k] = Number(v);
      const levels = typeof api.model.levels === 'function' ? api.model.levels() : [];
      const lev = new Map(levels.map((l) => [l.guid, l]));
      const runs = (api.mep && typeof api.mep.runs === 'function' ? api.mep.runs() : []).filter((r) => r.kind === 'pipe' && sys.has(String(r.system).toLowerCase()));
      const lines = [], notes = [];
      let skipped = 0;
      for (const r of runs) {
        const sec = sectionOf({ kind: 'pipe', mat: r.mat, cls: r.cls, size: r.size });
        if (!sec || !(sec.id > 0)) { skipped++; continue; }
        const el = (lev.get(r.storey) || { elevation: 0 }).elevation || 0;
        if (!last.storey || lev.get(r.storey)) { last.storey = r.storey; last.elevation = el; }
        const idMm = sec.id, dia = units === 'm' ? idMm : idMm / 25.4;
        lines.push({ id: 'R' + (r.guid || lines.length).toString().slice(-8), name: '', pts: r.points.map((q) => [q[0] / 1000, q[1] / 1000, (q[2] + el) / 1000]), d: dia, c: cBy[String(r.mat).toLowerCase()] || null,
          valves: (r.valves || []).map((v) => ({ s: v.s / 1000, kind: String(v.kind || 'gate').toLowerCase(), status: 'open' })) });
      }
      if (skipped) notes.push(t('wnh.bim.skipped', { n: skipped }));
      if (!runs.length) notes.push(t('wnh.bim.noruns'));
      const marks = rules.filter((r) => r.head === 'mark' && r.args.length >= 3).map((r) => {
        const num = (k) => (r.kv[k] === undefined ? undefined : Number(r.kv[k]));
        return { id: 'M' + r.args[1] + '_' + r.args[2], name: r.kv.name || '', kind: r.args[0].toLowerCase(), x: Number(r.args[1]), y: Number(r.args[2]), z: num('z') === undefined ? undefined : num('z') + 0, demand: num('demand') || 0, head: num('head'), level: num('level'), minLevel: num('min'), maxLevel: num('max'), diameter: num('diameter'), status: r.kv.status === 'closed' ? 'closed' : 'open', vkind: r.kv.vkind || 'gate' };
      }).filter((m) => Number.isFinite(m.x) && Number.isFinite(m.y));
      return { lines, marks, notes, anchor: lines.length ? { x: lines[0].pts[0][0], y: lines[0].pts[0][1] } : null };
    },
    async draw(p, { units, source }) {
      const lv = typeof api.model.levels === 'function' ? api.model.levels() : [];
      const level = lv.find((l) => l.guid === last.storey) || lv[0];
      if (!level) throw new Error(t('wnh.bim.nolevel'));
      const keep = source === 'host', elev = level.elevation || 0;
      const P = (q) => [toMetres(q.x, units) * 1000, toMetres(q.y, units) * 1000, keep ? toMetres(q.z, units) * 1000 - elev : 0];
      const items = [];
      for (const q of p.pipes.slice(0, 4000)) {
        const a = P(q.a), b = P(q.b), v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...v);
        if (!(len > 1)) continue;
        const z = unit(v), x0 = Math.abs(z[2]) < 0.9 ? unit(cross([0, 0, 1], z)) : [1, 0, 0];
        const dmm = units === 'm' ? q.d : q.d * 25.4;
        items.push({ name: 'WaterWorks ' + q.id + (q.text ? ': ' + q.text : ''), key: q.id, kind: 'pipe', text: q.text, color: q.color, r: Math.max(25, Math.min(dmm, 600)) * 0.25, origin: a, z, x: x0, depth: len });
      }
      for (const q of p.nodes.slice(0, 4000)) {
        const o = P(q);
        items.push({ name: 'WaterWorks ' + q.id + (q.text ? ': ' + q.text : ''), key: q.id, kind: q.kind, text: q.text, color: q.color, r: 90, origin: [o[0], o[1], o[2] - 150], z: [0, 0, 1], x: [1, 0, 0], depth: 300 });
      }
      const r = await api.model.write(t('wnh.bim.draw.label'), (w) => writeResults(w, level.guid, items, elev));
      return t('wnh.bim.drawn', { n: r.value, level: level.name || '' });
    },
    async clear() {
      const r = await api.model.write(t('wnh.bim.remove.label'), (w) => dropJob(w));
      return r.value ? t('wnh.bim.removed', { n: r.value }) : t('wnh.bim.none');
    },
    count() { try { return api.model.read((w) => mine(w).length); } catch { return 0; } },
  };
}
