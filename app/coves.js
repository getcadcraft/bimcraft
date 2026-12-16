/* SPDX-License-Identifier: Apache-2.0 */
/**
 * coves.js — MW.878: a ceiling cove with a light strip, made in ONE undo step from two swept trims (sweeps-model.js): the cove (our own
 * trough-and-lip profile, one covering element) and the strip laid in it (a second covering: On, kelvin, brightness). No DOM.
 * The shapes and colours are coves-shape.js.
 *
 *   addCove({ mode: 'room' | 'walls', host | hosts, drop, strip?: {on, kelvin, brightness} | false, material? }) → op   drop mm below the wall top (≥ 170)
 *   changeCove(group, { drop?, strip? }) → op · deleteCove(group) → op
 *   readCoves(w) → [{ group, cove, strip, drop, length, stripLength, state }] (a cove whose strip was deleted has strip null)
 *   Errors: cove.err.drop (fill: min)
 */
import { op } from './model-ops.js';
import { val } from './ifc-util.js';
import { readSweeps, addSweepIn, changeSweepIn } from './sweeps-model.js';
import { t as tr } from './i18n.js';
import { coveProfile, stripProfile, cleanStrip, DROP_MIN } from './coves-shape.js';

const refuse = (key, fill) => { throw Object.assign(new Error(key), { key, ...(fill ? { fill } : {}) }); };

export function addCove(spec) {
  const drop = Number(spec.drop);
  if (!Number.isFinite(drop) || drop < DROP_MIN) refuse('cove.err.drop', { min: DROP_MIN });
  const withStrip = spec.strip !== false, strip = cleanStrip(spec.strip || {});
  let made = null;
  return op((w) => {
    made ||= val(w.guid());
    const group = String(made).slice(0, 12);
    const base = { mode: spec.mode === 'walls' ? 'walls' : 'room', where: 'top', host: spec.host || '', hosts: spec.hosts || [], up: -drop, stop: false, group, storey: spec.storey };
    const a = addSweepIn(w, { ...base, profile: coveProfile(), role: 'cove', material: spec.material || 'Plaster' });
    const ids = [a.id];
    if (withStrip) ids.push(addSweepIn(w, { ...base, profile: stripProfile(), role: 'strip', strip, material: tr('sweep.strip.matname') }).id);
    return { id: a.id, ids, guid: a.guid };
  });
}

export function readCoves(w) {
  const by = new Map();
  for (const s of readSweeps(w)) {
    if (!s.role || !s.group) continue;
    const c = by.get(s.group) || { group: s.group, cove: null, strip: null };
    c[s.role] = s;
    by.set(s.group, c);
  }
  return [...by.values()].filter((c) => c.cove).map((c) => ({ group: c.group, cove: c.cove, strip: c.strip, drop: -c.cove.up, length: c.cove.length, stripLength: c.strip?.length || 0,
    state: c.cove.state === 'lost' || c.strip?.state === 'lost' ? 'lost' : 'ok' }));
}

/** Change a cove's drop (both parts follow) and / or its strip's light. */
export function changeCove(group, ch) {
  return op((w) => {
    const c = readCoves(w).find((x) => x.group === group);
    if (!c) refuse('sweep.err.none');
    const ids = [];
    let up = c.cove.up;
    if (ch.drop !== undefined) {
      const drop = Number(ch.drop);
      if (!Number.isFinite(drop) || drop < DROP_MIN) refuse('cove.err.drop', { min: DROP_MIN });
      up = -drop;
    }
    ids.push(changeSweepIn(w, c.cove.guid, { up }).id);
    if (c.strip) ids.push(changeSweepIn(w, c.strip.guid, { up, strip: ch.strip ? { ...c.strip.strip, ...ch.strip } : c.strip.strip }).id);
    return { id: ids[0], ids };
  });
}

export function deleteCove(group) {
  return op((w) => {
    const c = readCoves(w).find((x) => x.group === group);
    if (!c) refuse('sweep.err.none');
    w.dropProduct([c.cove.id, ...(c.strip ? [c.strip.id] : [])]);
    return { id: c.cove.id, ids: [] };
  });
}
