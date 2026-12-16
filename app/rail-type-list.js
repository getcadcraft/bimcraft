/* SPDX-License-Identifier: Apache-2.0 */
/**
 * rail-type-list.js — 0.15 MW.683: where the Railing tool's types come from, and where Save as type keeps one. No DOM.
 * Sources: the Library's published Barriers types (guard, balustrade, handrail), the person's My objects (with the Library panel's sign-in:
 * sessionStorage bimcraft.library.token), and this browser (what Save as type keeps when My objects cannot take it). The types of the open
 * file are rail-types.js readRailingTypes. Rows: [{ key, name, spec }].
 */
import { railingTypeFromItem, railingTypeItem } from './rail-types.js';

const API = '/api/v1/library', TOKEN_KEY = 'bimcraft.library.token', LOCAL_KEY = 'bimcraft.railtypes';
const QUERY = 'kind=type&category=' + encodeURIComponent('types/barriers') + '&per=100';

/** The packaged edition with the Library off makes no calls to it. */
const libraryOn = () => { try { const ed = JSON.parse(globalThis.document?.getElementById('cc-edition')?.textContent || 'null'); return !ed || ed.library !== false; } catch { return true; } };
export function libraryToken() {
  try {
    const o = JSON.parse(globalThis.sessionStorage.getItem(TOKEN_KEY) || 'null');
    return o && o.token && (!o.expires_at || Date.parse(o.expires_at) > Date.now()) ? o.token : null;
  } catch { return null; }
}
async function getJson(url, init) { try { const r = await fetch(url, init); return r.ok ? await r.json() : null; } catch { return null; } }

/** The types of a list answer: each row's item JSON read once, kept when it is a railing type. */
async function typesOf(list, prefix, itemUrl, init) {
  const rows = (Array.isArray(list) ? list : []).filter((x) => x && x.kind === 'type' && x.category === 'types/barriers').slice(0, 100);
  const got = await Promise.all(rows.map(async (x) => {
    const url = itemUrl(x);
    const item = url ? await getJson(url, init) : null;
    const spec = item ? railingTypeFromItem({ ...item, uuid: item.uuid || x.uuid }) : null;
    return spec ? { key: prefix + x.uuid, uuid: x.uuid, name: String(x.name || spec.name).slice(0, 120), spec } : null;
  }));
  return got.filter(Boolean);
}
const view = (u) => u + (u.includes('?') ? '&' : '?') + 'view=1';   // a look is not an install
export async function publicTypes() {
  if (!libraryOn()) return [];
  const j = await getJson(API + '/items?' + QUERY, { credentials: 'same-origin' });
  return typesOf(j?.data?.items, 'u:', (x) => (x.item_url ? view(x.item_url) : null), { credentials: 'same-origin' });
}
export async function myTypes() {
  const token = libraryOn() ? libraryToken() : null;
  if (!token) return [];
  const init = { headers: { Accept: 'application/json', Authorization: 'Bearer ' + token }, credentials: 'omit' };
  const j = await getJson(API + '/my-items?' + QUERY, init);
  return typesOf(j?.data?.items, 'm:', (x) => (x.version ? API + '/items/' + encodeURIComponent(x.uuid) + '/' + encodeURIComponent(x.version) + '/item.json' : null), init);
}
function localItems() { try { const a = JSON.parse(globalThis.localStorage.getItem(LOCAL_KEY) || '[]'); return Array.isArray(a) ? a.slice(0, 200) : []; } catch { return []; } }
export function localTypes() {
  return localItems().map((it) => { const spec = railingTypeFromItem(it); return spec ? { key: 'l:' + spec.name, name: spec.name, spec } : null; }).filter(Boolean);
}
function keepLocal(item) {
  try { globalThis.localStorage.setItem(LOCAL_KEY, JSON.stringify([...localItems().filter((x) => x.name !== item.name), item])); return true; } catch { return false; }
}
function dropLocal(name) { try { globalThis.localStorage.setItem(LOCAL_KEY, JSON.stringify(localItems().filter((x) => x.name !== name))); } catch { /* storage off */ } }

/**
 * Save as type: into My objects (a new version of one's own type of the same name), else into this browser.
 * → { where: 'mine' | 'browser' | 'file', why: 'signin' | 'closed' | 'refused' | 'off' | '', message }
 */
export async function keepType(spec, name) {
  const item = railingTypeItem(spec, name);
  if (!item) return { where: 'file', why: 'refused', message: '' };
  const local = (why, message = '') => ({ where: keepLocal(item) ? 'browser' : 'file', why, message });
  if (!libraryOn()) return local('off');
  const token = libraryToken();
  if (!token) return local('signin');
  const headers = { Accept: 'application/json', Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  const have = (await myTypes()).find((x) => x.name === item.name);
  try {
    const r = await fetch(API + '/my-items', { method: 'POST', headers, credentials: 'omit', body: JSON.stringify({ item, source_name: 'BimCraft', ...(have ? { uuid: have.uuid } : {}) }) });
    const j = await r.json().catch(() => null);
    if (r.ok && j && j.status !== 'error') { dropLocal(item.name); return { where: 'mine', why: '', message: '' }; }
    return local(r.status === 404 ? 'closed' : r.status === 401 ? 'signin' : 'refused', String(j?.message || r.status).slice(0, 200));
  } catch { return local('refused'); }
}
