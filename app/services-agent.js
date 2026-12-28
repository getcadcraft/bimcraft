/* SPDX-License-Identifier: Apache-2.0 */
/**
 * services-agent.js — MW.1704: `view_services`, the assistant's switch for the Services view (window only). The model is not changed.
 *
 *   viewServicesTool(page, { ToolError }) → tool definition for C.tool()      page() → services-view-ui.js's api, or null
 */
export function viewServicesTool(page, { ToolError }) {
  return {
    name: 'view_services', group: 'edit', title: 'Services view',
    description: 'Turn the 3D view’s Services view on or off: pipes, ducts, cables and their devices in their system colors over a pale building. storey: a storey name to show only that storey, or "all". systems: the names of the only systems to show (the reply lists the names; "" is the parts with no system). view_screenshot then shows the picture. Only the view changes, not the model.',
    inputSchema: {
      type: 'object',
      properties: {
        on: { type: 'boolean', description: 'false turns the view off; the default is true.' },
        storey: { type: 'string' },
        systems: { type: 'array', items: { type: 'string' }, maxItems: 500 },
      },
      additionalProperties: false,
    },
    run: async (a) => {
      const view = page();
      if (!view) throw new ToolError('not_open', 'No IFC model is open in BimCraft.', { next: ['Ask the person to open a model.'] });
      if (a.on === false) { view.off(); return { on: false }; }
      const was = view.on();
      if (!was && !view.set({ storey: null, hidden: [] })) throw new ToolError('no_services', 'No IFC model is open, or it has no pipes, ducts, cables or service devices.');
      let info = view.info();
      const spec = view.get();
      if (a.storey !== undefined) {
        const want = a.storey.trim().toLowerCase();
        const level = info.storeys.find((s) => s.name.toLowerCase() === want);
        if (want !== 'all' && !level) throw new ToolError('not_found', 'No storey is named "' + a.storey + '". Storeys: ' + info.storeys.map((s) => s.name).join(', '));
        spec.storey = level ? level.guid : null;
      }
      if (a.systems !== undefined) {
        const unknown = a.systems.filter((n) => !info.systems.some((s) => s.name === n));
        if (unknown.length) throw new ToolError('not_found', 'No such system: ' + unknown.join(', ') + '. Systems: ' + info.systems.map((s) => s.name || '""').join(', '));
        spec.hidden = info.systems.map((s) => s.name).filter((n) => !a.systems.includes(n));
      }
      view.set(spec);
      info = view.info();
      return { on: true, storey: info.storey, storeys: info.storeys.map((s) => s.name), systems: info.systems, partsWithoutSystem: info.none };
    },
  };
}
