/* SPDX-License-Identifier: Apache-2.0 */
/**
 * walk-drive-keep.js (MW.1600): "Keep it here" after driving. The vehicle's element is moved (and turned) to where it was
 * left, as ONE ordinary model change: one undo step, sent to a session like any other. Heights move; the tilt of a ramp is
 * not written (the element stays level).
 */
import { xformElements } from './model-xform.js';
import { rotation } from './xform.js';
import { movables, moveElements } from './model-modify.js';
import { ModelWriter } from './model-write.js';
import { mergeJournals } from './trust-agents.js';
import { keepTransform } from './walk-drive-model.js';
import { tw } from './walk-drive-words.js';

/** items [{ guid, home, to }], host { editor(), place([mm, mm, mm]) → viewer, afterEdit() }. → true when the model was changed. */
export function keepVehicles(items, host) {
  const ed = host?.editor?.();
  if (!ed || !items.length) return false;
  let known;
  try { known = new Set(movables(new ModelWriter(ed.W, ed.api, ed.mid)).map((e) => e.guid)); } catch (e) { return false; }
  const runs = [];
  for (const it of items) {
    if (!known.has(it.guid)) return false;
    const f = keepTransform(it.home, it.to, host.place);
    if (f.deg) runs.push(xformElements([it.guid], rotation(f.centre, f.deg)));
    runs.push(moveElements([{ guid: it.guid, dx: f.dx, dy: f.dy, dz: f.dz }]));
  }
  try {
    ed.modelChange((e) => {
      let out = null;
      for (const run of runs) { const r = run(e); out = out ? { ...out, journal: mergeJournals(out.journal, r.journal) } : r; }
      return out;
    }, { label: tw('drive.kept'), verb: tw('drive.kept') });
  } catch (e) { console.warn(e); return false; }   // i18n-ignore
  host.afterEdit?.();
  return true;
}
