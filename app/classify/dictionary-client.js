// SPDX-License-Identifier: Apache-2.0
/* i18n-ignore-file — no words for the person here: error details are for developers and the panel says its own words by `kind`. */
/**
 * dictionary-client.js — reading the buildingSMART Data Dictionary's public read API. Host-free: no DOM, no imports; `fetch` is passed in.
 * The person switches the lookup on (dictionaryOn / setDictionaryOn, off to start); while it is off NO request is made at all.
 *
 *   createDictionaryClient({ fetch, enabled, base?, timeoutMs?, sleep? }) →
 *     dictionaries()                              → [{ uri, name, version, code, owner, licence, licenceUrl, status, languages:[{code,name}], lang, latest }]
 *     search(dictionaryUri, text, { lang, offset, limit })  → { total, rows: [{ uri, code, name, definition, classType }] }
 *     classDetail(classUri, { lang })             → { uri, code, name, definition, status, dictionaryUri, properties:[property], more }
 *     property(propertyUri, { lang })             → property
 *     clear()                                     forgets what this session has read
 *   property = { uri, code, name, set, dataType, ifcType, unit, allowed: [text], predefined, definition }
 *
 * Every failure is a DictionaryError with `kind`: 'off' | 'offline' (not reached: no network, or the service does not take requests from
 * this page) | 'timeout' | 'refused' (the service said no) | 'rate' | 'notfound' | 'shape' (the answer is not what was read before).
 * Paths (API description "v1" published by buildingSMART, read 2026-12-23): /api/Dictionary/v1 · /api/SearchInDictionary/v1 ·
 * /api/Class/v1 · /api/Class/Properties/v1 · /api/Property/v5. None of them needs a key or a sign-in. Everything answered is untrusted
 * text: it is cut to length, control characters go, and nothing is ever built into markup from it.
 */

export const DICTIONARY_BASE = 'https://api.bsdd.buildingsmart.org';
export const DICTIONARY_STORE = 'bimcraft.dictionary';
export const PROPERTY_CAP = 500;
export const LIST_CAP = 2000;

export function dictionaryOn() { try { return globalThis.localStorage?.getItem(DICTIONARY_STORE) === '1'; } catch (e) { return false; } }
export function setDictionaryOn(on) {
  try { if (on) globalThis.localStorage.setItem(DICTIONARY_STORE, '1'); else globalThis.localStorage.removeItem(DICTIONARY_STORE); return true; } catch (e) { return false; }
}

export class DictionaryError extends Error {
  constructor(kind, detail = '') { super('dictionary ' + kind + (detail ? ': ' + detail : '')); this.name = 'DictionaryError'; this.kind = kind; this.detail = detail; }
}

export const clean = (s, n = 255) => String(s ?? '').replace(/\[\[([^\]]*)\]\]/g, '$1').replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
/** An entry's address: https only, no spaces; '' for anything else. */
export const cleanUri = (s) => { const u = String(s ?? '').trim(); return /^https:\/\/[^\s<>"'\\]{1,500}$/.test(u) ? u : ''; };

const need = (cond, what) => { if (!cond) throw new DictionaryError('shape', what); };
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

function toProperty(p) {
  need(isObj(p) && typeof p.name === 'string', 'property');
  const allowed = (Array.isArray(p.allowedValues) ? p.allowedValues : []).slice()
    .sort((a, b) => (a?.sortNumber ?? 0) - (b?.sortNumber ?? 0)).map((v) => clean(v?.value)).filter(Boolean);
  const set = clean(p.propertySet);
  return {
    uri: cleanUri(p.propertyUri || p.uri), code: clean(p.propertyCode || p.code, 120), name: clean(p.name, 120),
    set: set === 'undefined_set' ? '' : set,
    dataType: clean(p.dataType, 40), ifcType: clean(p.ifcDataType, 60),
    unit: (Array.isArray(p.units) ? p.units : []).map((u) => clean(u, 40)).filter(Boolean).join(', '),
    allowed: [...new Set(allowed)].slice(0, 200), predefined: clean(p.predefinedValue), definition: clean(p.definition || p.description, 600),
  };
}

export function createDictionaryClient({ fetch: fetchFn, enabled = () => true, base = DICTIONARY_BASE, timeoutMs = 15000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const cache = new Map();

  async function once(url) {
    const ctl = new AbortController();
    let timedOut = false, timer = null;
    const late = new Promise((resolve, reject) => { timer = setTimeout(() => { timedOut = true; ctl.abort(); reject(new DictionaryError('timeout')); }, timeoutMs); });
    try {
      return await Promise.race([late, (async () => {
        const r = await fetchFn(url, { method: 'GET', headers: { Accept: 'application/json' }, credentials: 'omit', referrerPolicy: 'origin', signal: ctl.signal });
        const text = await r.text();
        let body = null;
        try { body = text ? JSON.parse(text) : null; } catch (e) { body = undefined; }
        const said = clean(body?.message, 200);
        if (r.status === 429 || body?.error === 'Rate limit exceeded') { const e = new DictionaryError('rate', said); e.wait = Math.min(5, Number(/in (\d+) second/.exec(said)?.[1]) || 2); throw e; }
        if (!r.ok) throw new DictionaryError(r.status === 404 || /not found/i.test(said) ? 'notfound' : 'refused', said || String(r.status));
        if (!text) throw new DictionaryError('refused', 'empty answer');
        need(body !== undefined && isObj(body), 'not JSON');
        return body;
      })()]);
    } catch (e) {
      if (e instanceof DictionaryError) throw e;
      throw new DictionaryError(timedOut ? 'timeout' : 'offline', clean(e?.message, 200));
    } finally { clearTimeout(timer); }
  }

  async function get(path, params, read) {
    if (!enabled()) throw new DictionaryError('off');
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') q.set(k, String(v));
    const url = base + path + '?' + q.toString();
    if (cache.has(url)) return cache.get(url);
    let body;
    try { body = await once(url); }
    catch (e) {
      // one retry, and only where trying again can help
      if (!['offline', 'timeout', 'rate'].includes(e.kind) && !(e.kind === 'refused' && /^5\d\d$/.test(e.detail))) throw e;
      await sleep(e.kind === 'rate' ? e.wait * 1000 : 600);
      if (!enabled()) throw new DictionaryError('off');
      body = await once(url);
    }
    const out = read(body);
    cache.set(url, out);
    return out;
  }

  const uriOf = (u) => { const c = cleanUri(u); if (!c) throw new DictionaryError('notfound', 'address'); return c; };

  return {
    clear: () => cache.clear(),
    async dictionaries() {
      const all = [];
      for (let offset = 0; offset < LIST_CAP;) {
        const page = await get('/api/Dictionary/v1', { Offset: offset, Limit: 500 }, (b) => {
          need(Array.isArray(b.dictionaries), 'dictionaries');
          return { total: Number(b.totalCount) || 0, n: b.dictionaries.length, rows: b.dictionaries.filter((d) => cleanUri(d?.uri) && d.name).map((d) => ({
            uri: cleanUri(d.uri), name: clean(d.name, 120), version: clean(d.version, 40), code: clean(d.code, 60), owner: clean(d.organizationNameOwner, 120),
            licence: clean(d.license, 120), licenceUrl: cleanUri(d.licenseUrl), status: clean(d.status, 30), latest: d.isLatestVersion !== false,
            languages: (Array.isArray(d.availableLanguages) ? d.availableLanguages : []).map((l) => ({ code: clean(l?.code, 12), name: clean(l?.name, 60) })).filter((l) => l.code),
            lang: clean(d.defaultLanguageCode, 12),
          })) };
        });
        all.push(...page.rows);
        offset += page.n;
        if (!page.n || offset >= page.total) break;
      }
      return all.sort((a, b) => a.name.localeCompare(b.name) || b.version.localeCompare(a.version, 'en', { numeric: true }));
    },
    async search(dictionaryUri, text, { lang = '', offset = 0, limit = 50 } = {}) {
      return get('/api/SearchInDictionary/v1', { DictionaryUri: uriOf(dictionaryUri), SearchText: clean(text, 100), LanguageCode: lang, Offset: offset, Limit: limit }, (b) => {
        need(isObj(b.dictionary), 'search');
        const list = b.dictionary.classes || [];
        need(Array.isArray(list), 'search classes');
        const rows = list.filter((c) => cleanUri(c?.uri) && c.name).map((c) => ({ uri: cleanUri(c.uri), code: clean(c.referenceCode || c.code, 60), name: clean(c.name), definition: clean(c.definition || c.description, 600), classType: clean(c.classType, 40) }));
        return { total: Number(b.totalCount) || rows.length, rows };
      });
    },
    async classDetail(classUri, { lang = '' } = {}) {
      const uri = uriOf(classUri);
      const head = await get('/api/Class/v1', { Uri: uri, languageCode: lang }, (b) => {
        need(typeof b.name === 'string' && typeof b.code === 'string', 'class');
        return { uri: cleanUri(b.uri) || uri, code: clean(b.referenceCode || b.code, 60), name: clean(b.name), definition: clean(b.definition || b.description, 1200), status: clean(b.status, 30), dictionaryUri: cleanUri(b.dictionaryUri) };
      });
      const properties = [];
      let total = 0;
      for (let offset = 0; offset < PROPERTY_CAP;) {
        const page = await get('/api/Class/Properties/v1', { ClassUri: uri, Offset: offset, Limit: 100, languageCode: lang }, (b) => {
          need(Array.isArray(b.classProperties), 'class properties');
          return { total: Number(b.totalCount) || 0, n: b.classProperties.length, rows: b.classProperties.map(toProperty).filter((p) => p.name) };
        });
        total = page.total;
        properties.push(...page.rows);
        offset += page.n;
        if (!page.n || offset >= page.total) break;
      }
      return { ...head, properties, more: Math.max(0, total - PROPERTY_CAP) };
    },
    async property(propertyUri, { lang = '' } = {}) {
      return get('/api/Property/v5', { uri: uriOf(propertyUri), languageCode: lang }, toProperty);
    },
  };
}
