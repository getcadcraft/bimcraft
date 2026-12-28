/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: errors here are developer text for add-on authors (help/addon-api.md). */
/**
 * bimcraft-api-app.js — api.app (add-on API 1.8, MW.969): the app's commands beside drawing, as tools an add-on can list and
 * run. Permission "views": plan views, sheets, schedules read, the pictures of views. Permission "export": files.
 *
 *   api.app.tools()              → [{ name, group, title, description, inputSchema, outputs? }], what the permissions allow
 *   api.app.run(name, args)      → the tool's answer; a file it writes is not downloaded but returned in `files`
 *                                  [{ name, mime, data }] for the add-on to save (api.app.saveTarget)
 *   api.app.made() / remove(ids) → the sheets this add-on made, and removing them (only those)
 *   api.app.saveTarget({ name, mime }) → { name, how, write(data) } | null (cancelled): the file is asked for once (call it from a
 *                                  click) and write() replaces its content each time
 *
 * ctx.appEnv (addons-wire.js) = { tools() → the window's own tool definitions, sheetsPdf(ids), sheetFacts(sheet), schedules(), units(), fileName(),
 *   saveTarget(spec) }; ctx.draw = { ed, apply } as for api.draw.
 */
import { checkSchema } from '../host.js';
import { sheetTools, sheetsStill } from '../sheet-tools.js';
import { scheduleTools } from '../schedule-agents.js';

/** Which permission a tool needs. A tool in neither list is not offered. */
export const VIEW_TOOLS = ['plan_view_set', 'sheet_list', 'sheet_add', 'sheet_view_place', 'sheet_view_remove', 'sheet_legend', 'sheet_paper_set', 'section_add', 'callout_add', 'sheet_field_set', 'sheet_delete', 'schedule_list', 'schedule_read', 'views_list', 'view_picture', 'view_active', 'issue_picture'];
export const EXPORT_TOOLS = ['schedule_export', 'sheets_export_pdf', 'usd_export', 'render_still', 'render_queue', 'model_save'];

const clone = (v) => (v === undefined || v === null ? null : JSON.parse(JSON.stringify(v)));

export function appApi(ctx, addon) {
  const perms = addon.manifest?.permissions || [];
  const addonName = String(addon.manifest?.name || addon.id);
  const prefix = addonName + ': ';
  const by = { kind: 'addon', id: String(addon.id), name: addonName.slice(0, 40) };
  const madeSheets = new Set();
  const allowed = (name) => (VIEW_TOOLS.includes(name) && perms.includes('views')) || (EXPORT_TOOLS.includes(name) && perms.includes('export'));
  const need = () => {
    if (!perms.includes('views') && !perms.includes('export')) throw new Error('app: add "views" or "export" to the permissions in addon.json');
    if (!ctx.draw || !ctx.appEnv) throw new Error('app: BimCraft has no commands here');
    return ctx.appEnv;
  };
  /** The definitions for one call: a file a tool writes goes into `files`. */
  const defs = (files) => {
    const app = need();
    const apply = (label, op) => ctx.draw.apply(label, op, prefix, by);
    const deliver = (name, data, mime) => { files.push({ name, mime, data }); };
    const all = [
      ...sheetTools({ ed: ctx.draw.ed, apply, sheetsPdf: app.sheetsPdf, sheetFacts: app.sheetFacts, deliver, base: app.fileName }),
      ...scheduleTools({ ed: ctx.draw.ed, apply, schedules: app.schedules, units: app.units, download: deliver }),
      ...(app.tools?.() || []),
    ];
    const out = new Map();
    for (const d of all) if (allowed(d.name) && !out.has(d.name)) out.set(d.name, d);
    return out;
  };
  return {
    tools: () => [...defs([]).values()].map((d) => clone({ name: d.name, group: d.group, title: d.title, description: d.description, inputSchema: d.inputSchema || { type: 'object', properties: {} }, ...(d.outputs ? { outputs: d.outputs } : {}) })),
    async run(name, args = {}) {
      const files = [];
      const def = defs(files).get(String(name));
      if (!def) throw new Error('app.run: no tool "' + name + '"' + (VIEW_TOOLS.includes(name) ? ' (permission "views")' : EXPORT_TOOLS.includes(name) ? ' (permission "export")' : ''));
      const a = clone(args) || {};
      const bad = checkSchema(def.inputSchema || { type: 'object', properties: {} }, a, def.name);
      if (bad.length) throw new Error(bad.slice(0, 3).join(' '));
      const result = clone(await def.run(a, {}));
      if (def.name === 'sheet_add' && result?.sheet) madeSheets.add(result.sheet);
      return files.length ? { ...result, files } : result;
    },
    made: () => [...madeSheets],
    async remove(ids) {
      need();
      if (!perms.includes('views')) throw new Error('app.remove: add "views" to the permissions in addon.json');
      const list = [...new Set([...ids].map(String))];
      const foreign = list.filter((id) => !madeSheets.has(id));
      if (foreign.length) throw new Error('app.remove: only what this add-on made (' + foreign.slice(0, 3).join(', ') + ')');
      const ed = ctx.draw.ed();
      if (!ed) throw new Error('no IFC model is open');
      const still = sheetsStill(ed, list), mark = ed.changes.length;
      const del = defs([]).get('sheet_delete');
      for (const id of still) await del.run({ sheet: id }, {});
      if (still.length > 1) { const step = ed.group(mark, prefix + 'remove ' + still.length + ' sheets'); if (step) step.by = by; }
      for (const id of list) madeSheets.delete(id);
      return { removed: still.length };
    },
    async saveTarget(spec = {}) {
      if (!perms.includes('export')) throw new Error('app.saveTarget: add "export" to the permissions in addon.json');
      const app = need();
      if (!app.saveTarget) throw new Error('app.saveTarget: not available here');
      return app.saveTarget({ name: String(spec.name || 'export').replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 160), mime: String(spec.mime || 'application/octet-stream') });
    },
  };
}
