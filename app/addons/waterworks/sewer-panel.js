// SPDX-License-Identifier: Apache-2.0
/* WaterWorks in BimCraft, CadCraft and SuperCad Studio (WN.16): this file is the host copy of `sewer-panel.js`. CivilCraft's real one imports CivilCraft's own
 * hydro.js, sewer.js, storm-route.js, rain.js and pipes.js (the project's drainage network), which a host build does not carry, so loading it there
 * failed the whole add-on with `failed(import)`. A host shows one line instead; the sewer engine copy (lib-sewer/) stays where `tools/sewernet-engine/sync.mjs` put it. */
import { el } from './ui.js';

export function mountSewer(ctx, root) {
  root.append(el('p', { className: 'wn-note', 'data-sw-host-note': '' }, ctx.t('wnh.sewer.none')));
  return { host: true };
}
