/* SPDX-License-Identifier: Apache-2.0 */
/**
 * energy-link-ui.js — the linked rooms in Daylight › Heating and cooling and in the Room loads schedule (0.16), over energy-link.js.
 * The rooms of a link are read a room at a time after the first paint; 'cc-bimcraft-links' says they are ready (and, from links-ui.js, that
 * the loaded links changed). Values typed for a linked room are kept in the OPEN model; the linked file is never written.
 *
 *   linkedNow(host, { inputs, lambdas, include }) → { links: [loaded], groups: linkLoads() of the ones read, pending, failed: [{ name, why }], overrides }
 *   setLinkRoomInput(host, edits) → true | false (said in the status line)       edits = [{ link, guid, key, value }] | { link, guid, remove }
 *   linkSection(host, ctx, now, { include, onInclude }) → elements for the section
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { pickLinks } from './link-source.js';
import { readLinks } from './model-links.js';
import { ModelWriter } from './model-write.js';
import { linkWorked, linkFailed, workLink, linkLoads, readOverrides, linkOverrideOp, lostOverrides, pruneLinks } from './energy-link.js';
import { shellSwitch, pickShellRoom, SHELL } from './energy-shell-ui.js';

const waiting = new WeakSet();
const ready = () => globalThis.dispatchEvent?.(new Event('cc-bimcraft-links'));
const W0 = (x) => Math.round(x).toLocaleString('en-US').replace(/,/g, ' ');   // i18n-ignore: a number format

export function linkedNow(host, { inputs, lambdas, include = true, sun = null } = {}) {
  const links = pickLinks('links'), e = host.editor();
  pruneLinks(links);
  const out = { links, groups: [], pending: false, failed: [], overrides: {} };
  if (!e) return out;
  try { out.overrides = readOverrides(new ModelWriter(e.W, e.api, e.mid)); } catch (err) { console.error(err); }
  if (!include) return out;
  const read = [];
  for (const link of links) {
    if (linkWorked(link)) { read.push(link); continue; }
    const why = linkFailed(link);
    if (why) { out.failed.push({ name: link.name, why }); continue; }
    out.pending = true;
    const job = workLink(link, { pause: () => new Promise((r) => setTimeout(r, 30)) });
    if (!waiting.has(job)) { waiting.add(job); job.then(ready, (err) => { console.error(err); ready(); }); }
  }
  for (const link of read) {
    try { out.groups.push(...linkLoads([link], inputs, out.overrides, { lambdas, sun })); }
    catch (err) { out.failed.push({ name: link.name, why: String(err.message || err).slice(0, 200) }); }
  }
  return out;
}

export function setLinkRoomInput(host, edits) {
  const ed = host.editor();
  if (!ed || !edits.length) return false;
  if (typeof host.afterEdit !== 'function') { host.status(t('energy.u.readonly'), true); return false; }
  try {
    ed.modelChange(linkOverrideOp(edits), { label: t('rl.label', { n: edits.length }) });
    host.afterEdit();
    host.status(edits.some((x) => x.remove) ? t('energy.link.removed') : t('energy.link.saved', { n: edits.length }));
    ready();
    return true;
  } catch (err) { host.status(err.key ? t(err.key) : String(err.message || err), true); return false; }
}

/** Overrides whose link is no longer in the model, or whose room is not in that link any more. */
function lost(host, now) {
  const e = host.editor();
  let ids = [];
  try { ids = readLinks(new ModelWriter(e.W, e.api, e.mid)).map((l) => l.id); } catch { return []; }
  return lostOverrides(now.overrides, ids, now.groups);
}

export function linkSection(host, ctx, now, { include, onInclude }) {
  const gone = lost(host, now);
  if (!now.links.length && !gone.length) return [];
  const box = el('input', { type: 'checkbox', 'data-energy-link-include': '', onchange: (ev) => onInclude(ev.target.checked) });
  box.checked = include;
  const out = [el('h4', { className: 'bc-h fa-h3' }, t('energy.link.h'))];
  if (now.links.length) {
    out.push(el('label', {}, box, ' ', el('span', {}, t('energy.link.include'))),
      el('p', { className: 'bc-muted' }, t('energy.link.hint')));
    if (include && now.groups.some((g) => g.rooms.length)) out.push(shellSwitch());
  }
  if (include && now.pending) out.push(el('p', { className: 'bc-muted', 'data-energy-link-working': '', role: 'status' }, t('energy.link.working')));
  for (const f of now.failed) out.push(el('p', { className: 'fa-warn' }, t('energy.link.failed', { name: f.name, why: f.why })));
  for (const g of now.groups) {
    const sec = el('section', { 'data-energy-link': g.id }, el('h4', { className: 'bc-h fa-h3' }, t('energy.link.of', { name: g.name })));
    if (!g.rooms.length) sec.append(el('p', { className: 'bc-muted' }, t('energy.link.norooms')));
    else {
      sec.append(el('div', { className: 'fa-wrap' }, el('table', { className: 'bc-qto-table fa-table', 'data-energy-link-table': '' },
        el('thead', {}, el('tr', {}, el('th', {}, t('day.col.room')), el('th', {}, t('energy.col.heat')), el('th', {}, t('energy.col.year')), el('th', {}, t('energy.col.cool')))),
        el('tbody', {}, ...g.rooms.map((r) => el('tr', { 'data-energy-link-row': r.guid, 'data-shell-row': g.id + ':' + r.id, tabindex: '0', onclick: (ev) => { if (!SHELL.on) return; const on = pickShellRoom(g.id, r.id); for (const x of ev.currentTarget.closest('section').querySelectorAll('tr')) x.classList.toggle('is-on', on && x === ev.currentTarget); } }, el('td', {}, [r.name, r.longName].filter(Boolean).join(' '), r.defaults ? el('span', { className: 'bc-muted', 'data-energy-link-default': '' }, ' ' + t('energy.link.defaults')) : null),
          el('td', {}, W0(r.heat.total) + ' W'), el('td', {}, W0(r.annual)), el('td', {}, W0(r.cool.total) + ' W')))))),
      g.sun ? el('p', { className: 'bc-muted', 'data-energy-link-sun': '' }, t('energy.link.sun'))
        : el('p', { className: 'fa-warn', 'data-energy-link-nosun': '' }, t('energy.sun.none') + ' ' + t('energy.link.sun.noplace')));
      if (g.cut) sec.append(el('p', { className: 'fa-warn' }, t('energy.link.cut', { n: g.rooms.length, more: g.cut })));
    }
    out.push(sec);
  }
  if (gone.length) {
    out.push(el('ul', { className: 'as-log', 'data-energy-link-lost': '' }, ...gone.map((k) => {
      const [link, guid] = k.split('|');
      return el('li', {}, t('energy.link.lost', { link, room: guid }), ' ', el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-energy-link-remove': k,
        onclick: () => { if (setLinkRoomInput(host, [{ link, guid, remove: true }])) ctx.render(); } }, t('energy.link.remove')));
    })));
  }
  return out;
}
