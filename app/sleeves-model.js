/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sleeves-model.js — MW.1279: sleeves made by a rule where pipes and ducts cross walls, floors and roofs. No DOM:
 * node bin/test-bimcraft.mjs --sleeves runs it.
 *
 * A sleeve is a Cutting solid (cutters-model.js: a cylinder for a round run, a box for a rectangular or oval duct) that may cut one
 * element only, tagged with the property set CadCraft_Sleeve: Run (the run's GlobalId), Host (the element's GlobalId), At "x,y,z"
 * (the middle of the crossing, plan mm on the run's level), System, Size, State ('' | moved | norun | nohost).
 * The size is the project's rule table (mep/structure.js sizeByRule). followSleeves(w), called by syncCutters while no sleeve is
 * cut yet (the walls and floors are whole), puts each sleeve on its run again after every change, or flags it.
 *
 *   readSleeves(w) → [{ guid, run, host, at, system, sizeLabel, state, shape, width, depth, diameter, failed }]
 *   addSleeves(rows) → op   rows: openings() rows with `runGuid`-less fields run, hostId (express id), storey, at; ONE undo step.
 *                           A crossing that has a sleeve already gets that one changed. → { added, changed, skipped: [{ why }], ids }
 *   removeSleeves(guids) → op
 *   followSleeves(w, cutters)
 */
import { op } from './model-ops.js';
import { ids, val, apply4 } from './ifc-util.js';
import { readLevels } from './model-levels.js';
import { readCutters, addCutter, changeCutter, removeCutters, candidatesOf, meshesOf } from './cutters-model.js';
import { readRuns, planLayout, sectionOf, systemLabel } from './mep-model.js';
import { runPieces, crossingsOf, sizeByRule, readSleeveRules } from './mep/structure.js';
import { t as tr } from './i18n.js';

export const SLEEVE_PSET = 'CadCraft_Sleeve';
/** How much longer than the crossing the solid is, at least (mm): it must come out of both faces. */
const PAST = 40;
const num = (s) => String(s || '').split(',').map(Number);
const near2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function readSleeves(w) {
  const out = [];
  for (const c of readCutters(w)) {
    const ps = w.readPset(c.id, SLEEVE_PSET);
    if (!ps) continue;
    out.push({ id: c.id, guid: c.guid, run: String(ps.Run || ''), host: String(ps.Host || ''), at: num(ps.At), system: String(ps.System || ''), sizeLabel: String(ps.Size || ''),
      state: String(ps.State || ''), shape: c.shape, width: c.width, depth: c.depth, diameter: c.diameter, storey: c.storey, openings: c.openings.length, failed: c.failed });
  }
  return out;
}
const writeTag = (w, id, t) => w.upsertPset(id, SLEEVE_PSET, [['Run', 'IFCIDENTIFIER', t.run], ['Host', 'IFCIDENTIFIER', t.host], ['At', 'IFCTEXT', t.at.map((v) => Math.round(v * 1000) / 1000).join(',')],
  ['System', 'IFCLABEL', t.system || ''], ['Size', 'IFCLABEL', t.sizeLabel || ''], ['State', 'IFCLABEL', t.state || '']]);

/** The solid for one crossing: cylinder or box along the run at the crossing, sized by the rule. c: crossingsOf row. */
export function sleeveSolid(run, c, rules) {
  const sec = sectionOf(run), round = sec.round;
  const size = sizeByRule({ kind: run.kind, system: run.system, insulation: Number(run.insulation) || 0, outer: { w: sec.w, h: round ? sec.w : sec.h } }, rules);
  const d = c.dir, height = c.through + 2 * Math.max(size.w, size.h) + PAST;
  // turn the solid's axis (its own +Z) along the run: about X by the angle from vertical, then about Z; the box's width stays level
  const vertical = Math.abs(d[2]) > 0.999;
  const tilt = Math.acos(Math.max(-1, Math.min(1, d[2]))) * 180 / Math.PI;
  const turn = vertical ? Math.atan2(c.wd?.[1] ?? 0, c.wd?.[0] ?? 1) * 180 / Math.PI : Math.atan2(d[0], -d[1]) * 180 / Math.PI;
  const angles = [vertical ? (d[2] > 0 ? 0 : 180) : tilt, 0, turn].map((a) => Math.round(a * 1e6) / 1e6);
  const origin = [0, 1, 2].map((k) => c.at[k] - d[k] * height / 2);
  return { ...(round ? { shape: 'cylinder', diameter: size.w, width: 0, depth: 0 } : { shape: 'box', width: size.w, depth: size.h, diameter: 0 }), height, origin, angles, size };
}

const levelGuid = (w, storeyId) => readLevels(w).find((l) => l.id === storeyId)?.guid || '';
const storeyIdOf = (w, guid) => readLevels(w).find((l) => l.guid === guid)?.id ?? null;

export function addSleeves(list, { drop = [] } = {}) {
  const rows = list.map((r) => ({ ...r }));
  return op((w) => {
    const dropped = drop.length ? removeCutters(w, drop) : 0;
    const runs = new Map(readRuns(w).map((r) => [r.guid, r])), rules = readSleeveRules(w);
    const cands = new Map(candidatesOf(w).filter((c) => c.kind !== 'mass').map((c) => [c.id, c]));
    const have = readSleeves(w);
    const out = { added: 0, changed: 0, dropped, skipped: [], ids: [], id: null };   // not `made`: a change's `made` is its id map
    for (const o of rows) {
      const run = runs.get(o.run), host = cands.get(o.hostId);
      if (!run || !host || host.curved) { out.skipped.push({ run: o.run, why: !run ? 'norun' : 'nocut' }); continue; }
      const storey = levelGuid(w, run.storey);
      const s = sleeveSolid(run, o, rules);
      const old = have.find((h) => h.run === o.run && h.host === host.own && near2(h.at, o.at) < Math.max(s.size.w, s.size.h, 100));
      const spec = { shape: s.shape, width: s.width, depth: s.depth, diameter: s.diameter, height: s.height, origin: s.origin, angles: s.angles, targets: [host.guid] };
      const tag = { run: o.run, host: host.own, at: o.at, system: run.system, sizeLabel: sectionOf(run).label, state: '' };
      let id;
      if (old) { changeCutter(w, old.guid, spec); id = old.id; out.changed++; }
      else {
        id = addCutter(w, { ...spec, storey, name: tr('mep.st.sl.name', { size: sectionOf(run).label, system: systemLabel(run.kind, run.system) }) }).id;
        out.added++;
      }
      writeTag(w, id, tag); out.ids.push(id); out.id ??= id;
    }
    if (!out.added && !out.changed && !dropped) throw Object.assign(new Error('mep.st.sl.err.none'), { key: 'mep.st.sl.err.none', report: out });
    return out;
  });
}
export function removeSleeves(guids) {
  return op((w) => ({ id: null, ids: [], count: removeCutters(w, guids) }));
}

/** The triangles (world mm) of one element as it stands. */
function trisOf(w, id) {
  const out = [];
  for (const { mesh, m } of meshesOf(w, id)) {
    const P = mesh.pos, at = (i) => [0, 1, 2].map((k) => (m[k] * P[3 * i] + m[4 + k] * P[3 * i + 1] + m[8 + k] * P[3 * i + 2] + m[12 + k]) * w.unitMm);
    for (let t = 0; t + 2 < mesh.idx.length; t += 3) out.push([at(mesh.idx[t]), at(mesh.idx[t + 1]), at(mesh.idx[t + 2])]);
  }
  return out;
}

/** Every sleeve put on its run again (position, direction, size by the rule), or flagged. Call only while the sleeves' own openings
 *  are not in the model: the run is crossed with the whole wall or floor. */
export function followSleeves(w) {
  const list = readSleeves(w);
  if (!list.length || !w.api.geometry) return;
  const runs = readRuns(w), byGuid = new Map(runs.map((r) => [r.guid, r])), rules = readSleeveRules(w);
  const cands = candidatesOf(w), layouts = new Map(), tris = new Map();
  for (const s of list) {
    const run = byGuid.get(s.run), host = cands.find((c) => c.own === s.host);
    let state = !host ? 'nohost' : !run ? 'norun' : '';
    let hit = null;
    if (!state) {
      if (!layouts.has(run.storey)) { try { layouts.set(run.storey, planLayout(runs.filter((r) => r.storey === run.storey).map((r) => ({ ...r })))); } catch (e) { layouts.set(run.storey, null); } }
      const lay = layouts.get(run.storey)?.runs.get(run.guid);
      if (!tris.has(host.id)) tris.set(host.id, trisOf(w, host.id));
      if (lay) {
        const M = w.storeyWorld(run.storey);
        const found = crossingsOf(runPieces(run, lay, (x) => x), tris.get(host.id), (p) => apply4(M, p[0], p[1], p[2]));
        // the sleeve's crossing: the one nearest where it was (the level may have changed: plan only)
        for (const c of found) { const d = Math.hypot(c.at[0] - s.at[0], c.at[1] - s.at[1]); if (!hit || d < hit.d) hit = { c, d }; }
      }
      if (!hit) state = 'moved';
    }
    if (state) { if (state !== s.state) writeTag(w, s.id, { ...s, state }); continue; }
    const sol = sleeveSolid(run, hit.c, rules);
    const same = storeyIdOf(w, s.storey) === run.storey && !s.state && near2(s.at, hit.c.at) < 0.01 && Math.abs((s.diameter || s.width) - (sol.diameter || sol.width)) < 0.01 && Math.abs(s.depth - sol.depth) < 0.01 && s.shape === sol.shape;
    if (same) continue;
    changeCutter(w, s.guid, { width: sol.width, depth: sol.depth, diameter: sol.diameter, height: sol.height, origin: sol.origin, angles: sol.angles, shape: sol.shape, storey: levelGuid(w, run.storey) });
    writeTag(w, s.id, { ...s, at: hit.c.at, sizeLabel: sectionOf(run).label, system: run.system, state: '' });
  }
}
