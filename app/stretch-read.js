/* SPDX-License-Identifier: Apache-2.0 */
/**
 * stretch-read.js — MW.55: the stretch ceilings of a model with their take-off: one entry for each ceiling of Kind 'stretch'.
 *   stretchTakeoff(w, snap, loopsFor, { devices }) → [{ c, loop, lay, platforms, finished }]
 *     c         the ceiling as readDerived gives it;  loop  its outline and holes (model mm);  lay  stretchLayout(...) or null when it has none
 *     platforms the number of ceiling-hosted devices (res-elec.js DEVICES with mount 'ceiling': lights of every kind, movement sensors,
 *               smoke and heat detectors, junction boxes) of the ceiling's level whose insert point lies in the ceiling
 *     finished  the finished height: the ceiling's Height above the floor
 * Devices come from res-elec.js readDevices; air terminals and fixtures from other programs are not counted (said in the help).
 */
import { ceilingLoop } from './model-rooms.js';
import { stretchLayout, platformsFor, stretchSpecOf, isPlatformDevice } from './stretch-ceiling.js';
import { readDevices, DEVICES } from './res-elec.js';

export function stretchTakeoff(w, snap, loopsFor, { devices = null } = {}) {
  const cs = (snap.derived?.ceilings || []).filter((c) => c.ceilingKind === 'stretch');
  if (!cs.length) return [];
  let devs = devices;
  if (!devs) { try { devs = readDevices(w); } catch (e) { devs = []; } }
  devs = devs.filter((d) => isPlatformDevice(d.kind, DEVICES));
  const out = [];
  for (const c of cs) {
    let loop = null;
    try { const L = loopsFor(c.storey); loop = L && ceilingLoop(c, L); } catch (e) { loop = null; }
    const lay = loop ? stretchLayout(loop.poly, loop.holes || [], stretchSpecOf(c)) : null;
    const platforms = loop ? platformsFor(loop.poly, loop.holes || [], devs.filter((d) => d.storey === c.storey)).length : 0;
    out.push({ c, loop, lay, platforms, finished: c.height });
  }
  return out;
}
