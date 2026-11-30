/* SPDX-License-Identifier: Apache-2.0 */
/**
 * addon-dev-ui.js — Settings › Add-ons in BimCraft: the developer-mode switch and the assistant-tool grants (0.12, suggestion #1997).
 *
 *   mountAddonDev(addons, { root, storage, bundled }) — addons = what startAddons returned (its toolHub); root = the settings dialog
 *
 * Developer mode: the loader's own flag (addons.js: localStorage "cc-addons-dev" = "1" loads installed packages CadCraft has not
 * signed, marked "unsigned" in the list); until now it could only be set by hand in the browser's storage. The switch writes the same
 * flag, says what it means, and takes effect on reload. A store build (bundled add-ons only) shows no switch: there it never applies.
 *
 * Assistant tools from add-ons (ADDONS-SPEC § 11, add-on API 1.6 tools.add): one checkbox per add-on that offers tools, naming its
 * version and its tools; ticking it grants that add-on (and that version, signed or not) until it is unticked; the grant is kept in
 * this browser (bimcraft-api-more.js makeGrants). An update or a changed package is not granted until the person ticks it again.
 * Settings › Assistants still decides whether assistants may connect at all and which groups (read, edit, save, export) they get.
 */
import { t } from './i18n.js';

export const DEV_KEY = 'cc-addons-dev';

export function mountAddonDev(addons, { root = typeof document !== 'undefined' ? document : null, storage = null, bundled = false } = {}) {
  const set = root?.querySelector?.('[data-addons-set]');
  if (!set || set.parentElement?.querySelector('[data-bc-addon-dev]')) return null;
  const store = storage || (() => { try { return window.localStorage; } catch { return null; } })();
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined && v !== false) n.setAttribute(k, v === true ? '' : v);
    for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) n.append(c);
    return n;
  };
  // its own fieldset after the add-on list: the shared loader hides [data-addons-set] while it lists nothing, and the switch must stay reachable then
  const box = el('fieldset', { class: 'shell-set shell-set-wide', 'data-bc-addon-dev': '' }, el('legend', {}, t('addons.dev.legend')));

  // ---- developer mode
  if (!bundled) {
    let on = false;
    try { on = store?.getItem(DEV_KEY) === '1'; } catch { on = false; }
    const id = 'bc-addons-devmode';
    const cb = el('input', { type: 'checkbox', id, 'data-bc-devmode': '' });
    cb.checked = on;
    const note = el('p', { class: 'shell-hint-text', 'data-bc-devmode-reload': '', role: 'status', hidden: true }, t('addons.dev.reload'));
    cb.addEventListener('change', () => {
      try { if (cb.checked) store?.setItem(DEV_KEY, '1'); else store?.removeItem(DEV_KEY); } catch { /* storage blocked */ }
      note.hidden = cb.checked === on;
    });
    box.append(el('h4', { class: 'shell-set-sub' }, t('addons.dev.title')),
      el('label', { class: 'shell-check', for: id }, cb, ' ', t('addons.dev.switch')),
      el('p', { class: 'shell-hint-text' }, t('addons.dev.warn')), note);
  }

  // ---- assistant tools from add-ons
  const hub = addons?.toolHub;
  const list = el('ul', { class: 'shell-addons', 'data-bc-addon-tools': '' });
  const none = el('p', { class: 'shell-hint-text', 'data-bc-addon-tools-none': '' }, t('addons.tools.none'));
  box.append(el('h4', { class: 'shell-set-sub' }, t('addons.tools.title')), el('p', { class: 'shell-hint-text' }, t('addons.tools.hint')), list, none);
  const render = () => {
    const rows = hub ? hub.list() : [];
    none.hidden = rows.length > 0;
    list.replaceChildren(...rows.map((r) => {
      const id = 'bc-addon-tools-' + r.id.replace(/[^a-z0-9-]/g, '-');
      const cb = el('input', { type: 'checkbox', id, 'data-bc-addon-grant': r.id });
      cb.checked = r.granted;
      cb.addEventListener('change', () => { if (cb.checked) hub.grant(r.id); else hub.revoke(r.id); });
      return el('li', { class: 'shell-addon', 'data-addon': r.id },
        el('label', { class: 'shell-check', for: id }, cb, ' ', t('addons.tools.allow', { name: r.name, version: r.version }), r.signed ? '' : ' ' + t('addons.tools.unsigned')),
        el('p', { class: 'shell-hint-text' }, t('addons.tools.list', { tools: r.tools.join(', ') })),
        r.granted && r.at ? el('p', { class: 'shell-hint-text', 'data-bc-addon-grant-at': '' }, t('addons.tools.since', { when: new Date(r.at).toLocaleString() })) : null);
    }));
  };
  hub?.on(render);
  addons?.onChange?.(render);
  render();
  set.after(box);
  return { render };
}
