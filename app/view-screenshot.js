/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — a tool's name, description and errors are read by the assistant program, not shown to the person. */
/**
 * view-screenshot.js — MW.1396: `view_screenshot`, a picture of the view in front (BimCraft's own module; read only).
 * Same name, argument and result shape as the other apps' tool, so the Ask box's check by sight uses it.
 *
 *   viewScreenshotTool(host, { toolResult }) → tool definition for C.tool()
 *     host: { idle() → waits for the model to settle, isOpen() → boolean, covered() → 'sheet' | 'schedule' | null (a full view over it),
 *             plan() → { on, layout, kind, callout, evKey }, levelGuid() → the level of the plan on screen,
 *             three() → { viewer } | null, picture(args) → view_picture's result (the same drawing as the Sheets dialog), or null }
 *
 * The 3D view is read from its canvas; a plan, section or elevation is drawn by view_picture. A sheet, a schedule, and the views
 * view_picture does not draw (ceiling plan, callout, drafting view, unrolled elevation) answer with an error: no picture.
 * frontView() is DOM-free for Node tests.
 */
export const DEFAULT_SIZE = 1200;

const no = (why) => new Error('No picture: ' + why);

/** What is in front → { three: true } | { view: { level | section | elevation: ref } }; throws when it cannot be pictured. */
export function frontView(host) {
  if (!host.isOpen()) throw no('no building model is open.');
  const covered = host.covered();
  if (covered) throw no('a ' + covered + ' is in front.');
  const p = host.plan();
  if (p.evKey) {
    const m = /^(elevation|section):(.+)$/.exec(p.evKey);
    if (!m) throw no('this kind of view cannot be pictured.');
    return { view: { [m[1]]: m[2] } };
  }
  if (!p.on || p.layout === '3d') return { three: true };
  if (p.callout) throw no('a callout or drafting view is in front.');
  if (p.kind === 'rcp') throw no('a ceiling plan is in front.');
  const level = host.levelGuid();
  if (!level) throw no('no level is on screen.');
  return { view: { level } };
}

/** The 3D canvas as a PNG, the longest side at most maxSize. */
function canvasPicture(viewer, maxSize, toolResult) {
  const c = viewer && viewer.canvas;
  if (!c || !c.width || !c.height || typeof document === 'undefined') throw no('the 3D view is not on screen.');
  viewer.draw(true);
  const k = Math.min(1, maxSize / Math.max(c.width, c.height));
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(c.width * k)); out.height = Math.max(1, Math.round(c.height * k));
  out.getContext('2d').drawImage(c, 0, 0, out.width, out.height);
  return toolResult([{ type: 'image', data: out.toDataURL('image/png').replace(/^data:image\/png;base64,/, ''), mimeType: 'image/png' }], { width: out.width, height: out.height });
}

export function viewScreenshotTool(host, { toolResult }) {
  return {
    name: 'view_screenshot', group: 'read', untrusted: true, title: 'Picture of the view',
    description: 'A PNG of the view in front: the 3D view as shown, or the plan, section or elevation on screen drawn as view_picture draws it (up to 1600 px on the long side). A sheet, a schedule, a ceiling plan, a callout or a drafting view answers with an error: no picture. Nothing moves.',
    inputSchema: { type: 'object', properties: { maxSize: { description: 'Longest side of the picture in pixels (200 to 1600; default 1200).', type: 'integer', minimum: 200, maximum: 1600, default: DEFAULT_SIZE } }, required: [], additionalProperties: false },
    run: async (a) => {
      await host.idle?.();
      const front = frontView(host), maxSize = a.maxSize || DEFAULT_SIZE;
      if (front.three) return canvasPicture(host.three()?.viewer, maxSize, toolResult);
      const r = await host.picture({ view: front.view, maxSize });
      const image = r?.content?.find((x) => x.type === 'image');
      if (!image) throw no('this view cannot be drawn.');
      const [width, height] = r.structured?.size || [0, 0];
      return toolResult([image], { width, height });
    },
  };
}
