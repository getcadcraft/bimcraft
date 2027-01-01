/* SPDX-License-Identifier: Apache-2.0 */
/**
 * library-view.js — BimCraft's Library panel (docs/LIBRARY-SPEC.md §3.1, §3.3, §3.4). Sources:
 *   This file    the blocks of the open DWG/DXF (libitem.js itemsFromDwg)
 *   Files…       a DWG, DXF, IFC, glTF/GLB, OBJ, RFA or CSV picked here, read by the adapters in this tab
 *   LibraryCraft the same-origin public API (/api/v1/library/*); team items too once signed in (Bearer token)
 *   My objects   PO.1: the person's own private objects (/api/v1/library/my-items, Bearer): kept from a file read here (an .rfa family, IFC,
 *                DWG, glTF, OBJ), then placed like any Library item, in every app, on every computer they sign in on. Only they see them.
 *   Other feeds  base URLs the user adds that speak the same API (kept in localStorage; CORS is their side's job)
 * Search, category filter, cards (preview, name, maker/model, license badge, version, "Withdrawn"), and a detail view
 * whose buttons hand an entry { item, meta } to the host to place or to swap in.
 * Library data is untrusted: every string goes in through el() (text nodes); previews are <img> only.
 *
 *   const lib = new LibraryPanel(container, host);
 *   host = { mode() 'ifc'|'dwg'|'none', dwg() {db, fileName}|null, ifcApi() Promise<IfcAPI>, readDrawing(bytes, 'dwg'|'dxf') Promise<model>,
 *            readRevit(bytes, name), status(msg, isError), place(entry), swapTarget() {id, name, uuid?, version?, variant?, library?}|null, swap(entry),
 *            swapCheck?(item) → swap-check.js compareSides | null (0.12 SU.1813: what differs, shown in the detail before "Swap … to this") }
 * 0.7 W3.19: an item with `variants` shows a Variant choice in its detail (the plan, size and body follow it) and is placed as the
 * chosen one (entry.meta.variant = { id, name, values }); a swap target that is a variant of a LibraryCraft item lists its other
 * variants at the top of the panel, each one click away.
 *   lib.open(uuid)  lib.refresh()  lib.updates(refs)  lib.fetchItem(uuid, version)  lib.registerUse(entry, fileLabel)
 */
import { changelogNewestFirst } from './packver.js';   // 0.10 BK.154: a kit's changelog, newest first
import { el } from './ui-util.js';
import { contentNotes } from './content-check.js';   // 0.12 BK.18: the LOD content check on a Library item
import * as L from './libitem.js';
import * as PBI from './paramblock-item.js';   // 0.12 PB.2: a parametric block's sizes are set here, before it is placed (lib/paramblock)
import { advance as fontAdvance } from './font.js';
import { resolveConnectors, readyConnectors, cleanConnectors } from './connectors.js';   // 0.14 MW.447: connectors on a block
import { connectorSection } from './block-connect-ui.js';
/** A line of text's width in item units (mm), as CadCraft measures it (Helvetica metrics; height = cap height): a centred label keeps its place (PB.1 review). */
const pbTextWidth = (str, h, wf) => fontAdvance(String(str)) / 1000 * h / 0.718 * (wf || 1);
import { BUILTIN_SYMBOLS } from './library-symbols.js';
import { t, locale } from "./i18n.js";
import { busy } from './app-busy.js';
import { itemsFromDownload } from './libdownload.js';   // a drawing that is itself the block
import { readSolidAsync, stoppedError } from './library-read-async.js';   // MW.1626: STEP, glTF and OBJ read off the page
import { word } from './library-read.js';
/** 0.9 (owner 2026-11-09): a Library card or detail picture dragged onto the plan / the 3D view carries this type (not a file: the page's own
 *  file-drop handling checks for it first). The item itself is read when it is dropped (the card's load()). */
export const DRAG_TYPE = 'application/x-cadcraft-library-item';
const NATIVE_DND = !/Firefox\//.test(globalThis.navigator?.userAgent || '');   // Firefox does not start a drag on a <button>: its pointer fallback does the work
import { getDisplayUnits, localizeQuantities } from './model-units.js';   // GH.3-A: a note's lengths in the display unit

const API = '/api/v1/library';
const extOf = (f) => (f.name.split('.').pop() || '').toLowerCase();
/** MW.1626: the kinds read under the card with Stop. */
const SOLID_FILES = ['step', 'stp', 'glb', 'gltf', 'obj'];
/** 2026-11-02: the axes ('x' | 'y' | 'z') an item may be stretched along, as the Library says ([] = none, the default). */
export const stretchAxes = (v) => (Array.isArray(v) ? ['x', 'y', 'z'].filter((a) => v.includes(a)) : []);
const TOKEN_KEY = 'bimcraft.library.token';
const FEEDS_KEY = 'bimcraft.library.feeds';
/** SU.812: the sources a packaged edition keeps (read on this computer, no request to any site). */
export const LOCAL_SOURCES = ['symbols', 'plants', 'this', 'files'];
// Creative Commons license names are the same in every language; the other two are words, looked up when shown.
const LICENSE_NAMES = { 'CC0-1.0': 'CC0', 'CC-BY-4.0': 'CC BY', 'CC-BY-SA-4.0': 'CC BY-SA' };   // i18n-ignore: license names
const LICENSE_KEYS = { 'MAKER-TERMS': 'lib.license.maker', 'TEAM-ONLY': 'lib.license.team', PRIVATE: 'lib.license.private' };
export const licenseLabel = (id) => LICENSE_NAMES[id] || (LICENSE_KEYS[id] ? t(LICENSE_KEYS[id]) : id ? String(id) : t('lib.license.none'));

function readJson(key, dflt) { try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v ?? dflt; } catch (e) { return dflt; } }
function writeJson(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* private mode */ } }

export class LibraryPanel {
  constructor(container, host) {
    this.box = container;
    this.host = host;
    this.drag = null;           // { name, resolve() → { item, meta }, got, promise } while a card / picture is being dragged
    this.host.onViewMode?.(() => this.syncPlaceButtons());   // the Place button's default follows the view, as soon as it changes
    this.source = 'symbols';
    this.query = '';
    this.category = '';
    this.itemClass = '';        // 0.10 BK.21: '' | symbol | type | asset (the Symbols / Types / Assets tabs; libitem.js ITEM_CLASSES)
    this.feed = null;
    this.entries = [];          // [{ key, name, maker, model, category, license, version, preview (url|svg), withdrawn, load() → entry }]
    this.fileEntries = [];      // from Files…
    this.fileNotes = [];
    this.detail = null;
    this.swapVars = null;       // { key, item, got, list } | { key, loading } | { key, error }: the other variants of the swap target
    this.page = 1;
    this.total = 0;
    this.token = this.readToken();
    window.addEventListener('message', (e) => this.onMessage(e));
    this.render();
  }

  // ---- identity (§3.4): a personal token from /library/connect, kept in sessionStorage only ----
  readToken() {
    try {
      const tok = JSON.parse(sessionStorage.getItem(TOKEN_KEY) || 'null');
      if (tok && tok.token && (!tok.expires_at || Date.parse(tok.expires_at) > Date.now())) return tok;
    } catch (e) { /* none */ }
    return null;
  }
  onMessage(e) {
    if (e.origin !== location.origin || !e.data || e.data.type !== 'cadcraft-library-token' || e.data.app !== 'bimcraft') return;
    if (typeof e.data.token !== 'string' || !/^ccu_[A-Za-z0-9]{20,80}$/.test(e.data.token)) return;
    this.token = { token: e.data.token, expires_at: e.data.expires_at || null };
    try { sessionStorage.setItem(TOKEN_KEY, JSON.stringify(this.token)); } catch (err) { /* ignore */ }
    this.host.status(t('lib.signed_in'));
    this.render();
    if (this.source === 'librarycraft' || this.source === 'mine') this.load();
  }
  signOut() {
    this.token = null;
    try { sessionStorage.removeItem(TOKEN_KEY); } catch (e) { /* ignore */ }
    this.render();
  }
  headers(base) {
    const h = { Accept: 'application/json' };
    if (this.token && (!base || base === API)) h.Authorization = 'Bearer ' + this.token.token;
    return h;
  }

  // ---- API ----
  async getJson(url, base, init = {}) {
    const r = await fetch(url, { ...init, headers: { ...this.headers(base), ...(init.headers || {}) }, credentials: base === API ? 'omit' : 'omit' });
    if (r.status === 401 && base === API && this.token) {
      // The sign-in ended (expired or revoked): forget it, say so, and retry once without it (public items still load).
      this.signOut();
      this.host.status(t('lib.signin_ended'));
      return this.getJson(url, base, init);
    }
    if (r.status === 451) throw new Error(t('lib.err.withdrawn_copyright'));
    if (!r.ok) throw new Error(t('lib.err.status', { status: r.status }));
    const j = await r.json();
    if (j && j.status === 'error') throw new Error(j.message || t('lib.err.refused'));
    return j && 'data' in j ? j.data : j;
  }
  baseOf() { return this.source === 'feed' ? this.feed : API; }

  async fetchItem(uuid, version, base = API) {
    const meta = await this.getJson(base + '/items/' + encodeURIComponent(uuid), base);
    const it = meta.item || meta;
    const versions = it.versions || [];
    const v = version ? versions.find((x) => x.version === version) : versions.filter((x) => x.status !== 'withdrawn').sort((a, b) => b.version - a.version)[0] || versions[0];
    const url0 = v?.item_url || base + '/items/' + uuid + '/' + (version || it.version) + '/item.json';
    const url = url0 + (url0.includes('?') ? '&' : '?') + 'dynamic=1';   // 0.12 PB.2: with a parametric block's section (the Library leaves it out for apps that do not ask)
    const r = await fetch(url, { headers: this.headers(base), credentials: 'omit' });
    if (r.status === 451) throw new Error(t('lib.err.withdrawn_copyright'));
    if (!r.ok) throw new Error(t('lib.err.download', { status: r.status }));
    const item = normalizeEmpty(await r.json());
    // The library fills uuid, version, license and provenance; older copies may not carry them all.
    if (!item.uuid) item.uuid = it.uuid || uuid;
    if (!item.version) item.version = v?.version || version || it.version;
    if (!item.license && (v?.license || it.license)) item.license = { id: v?.license || it.license, holder: '', attribution: '', url: '' };
    const check = L.validateItem(item);
    if (!check.ok) throw new Error(t('lib.err.format', { errors: check.errors.slice(0, 2).join('; ') }));
    return { item, info: it, version: v || null };
  }

  /** §6.3: [{uuid, version}] → results. */
  async updates(refs, base = API) {
    const r = await this.getJson(base + '/updates', base, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: refs.slice(0, 500) }) });
    return r.results || [];
  }

  /** §6.5: register a use (signed in only). Failures are quiet: placing never depends on it. */
  async registerUse(entry, fileLabel) {
    if (!this.token || !entry.item.uuid || entry.meta.library !== 'librarycraft') return;
    try {
      await fetch(API + '/uses', { method: 'POST', credentials: 'omit', headers: { ...this.headers(API), 'Content-Type': 'application/json' },
        body: JSON.stringify({ uuid: entry.item.uuid, version: entry.item.version, app: 'bimcraft', file_label: String(fileLabel || '').slice(0, 200) }) });
    } catch (e) { /* offline: fine */ }
  }

  // ---- sources ----
  setSource(s) { if (this.host.localOnly && LOCAL_SOURCES.indexOf(s) < 0) return; this.source = s; this.detail = null; this.page = 1; this.render(); this.load(); }
  refresh() { if (this.source === 'this') this.load(); else this.render(); }

  async load() {
    const token = (this.loadToken = (this.loadToken || 0) + 1);
    this.error = null;
    if (this.source === 'symbols') {
      this.entries = BUILTIN_SYMBOLS.map((item, i) => ({
        key: 'symbol:' + i, name: item.name, maker: '', model: '', category: item.category, local: true, item,
        load: async () => ({ item, meta: { library: 'file', source: t('lib.src.symbols'), sourceFile: 'BimCraft built-in symbols (Apache-2.0)', sha256: await L.itemHash(item), notes: [t('lib.src.symbols.license')] } }),
      }));
    } else if (this.source === 'plants') {
      // 0.8 LD.1: the plant list written by CadCraft (CC0, plants/plants-seed.json) as library items; one list for CivilCraft, BimCraft and ModelCraft
      try {
        const P = await import('./plants/plants.js');
        const bundled = P.readPlants(await (await fetch(new URL('./plants/plants-seed.json', import.meta.url))).json()).library.species;
        // 0.8 LD.1 (landscape_PART_4): live Library plants, the bundled list on any failure
        let sp = bundled;
        try { const { loadPlants } = await import('./plants/plants-live.js'); sp = (await loadPlants({ seed: bundled })).species; } catch (e) { sp = bundled; }
        if (token !== this.loadToken) return;
        this.entries = sp.map((s) => {
          const item = P.libraryItem(s, { lang: locale() });
          return { key: 'plant:' + s.key, name: item.name, maker: '', model: '', category: item.category, local: true, item,
            load: async () => ({ item, meta: { library: 'file', source: t('lib.src.plants'), sourceFile: 'plants-seed.json (CC0)', sha256: await L.itemHash(item), notes: [] } }) }; // i18n-ignore: seed file name and licence id (data identifier)
        });
      } catch (e) { this.entries = []; this.error = (e && e.message) || t('lib.err.unreachable'); }
    } else if (this.source === 'this') {
      const d = this.host.dwg();
      this.entries = d ? this.dwgEntries(d.db, d.fileName) : [];
    } else if (this.source === 'kitmembers') {
      /* the items of the kit that was opened: entries were set by showKitItems */
    } else if (this.source === 'files') {
      this.entries = this.fileEntries;
    } else {
      const base = this.baseOf();
      if (!base || (this.source === 'mine' && !this.token)) { this.entries = []; this.total = 0; this.render(); return; }   // My objects needs the sign-in
      this.loading = true; this.render();
      try {
        const q = new URLSearchParams({ q: this.query, category: this.category, page: String(this.page), per: '24', openings: '1' });
        if (this.source === 'mine') { if (this.mineFolder) q.set('folder', this.mineFolder); if (this.mineTag) q.set('tag', this.mineTag); }   // 0.12 SU.1978
        if (this.source === 'kits') q.set('kind', 'kit');   // 0.10 BK.98: project templates and Quick Kits
        else if (this.itemClass && L.ITEM_CLASSES.includes(this.itemClass)) q.set('class', this.itemClass);   // 0.10 BK.21   // doors and windows: this build places them (the API leaves them out otherwise)
        const d = await this.getJson(base + (this.source === 'mine' ? '/my-items?' : '/items?') + q, base);
        if (token !== this.loadToken) return;
        this.total = d.total || 0;
        if (this.source === 'mine') { this.mineFolders = Array.isArray(d.folders) ? d.folders : []; this.mineTags = Array.isArray(d.tags) ? d.tags : []; }   // 0.12 SU.1978
        this.entries = (d.items || []).map((x) => this.apiEntry(x, base));
      } catch (e) {
        if (token !== this.loadToken) return;
        this.entries = [];
        this.error = this.source === 'mine' && /\b404\b/.test((e && e.message) || '') ? t('lib.mine.closed') : (e && e.message) || t('lib.err.unreachable');
      }
      this.loading = false;
    }
    this.render();
  }

  apiEntry(x, base) {
    const library = base === API ? 'librarycraft' : base;
    return {
      key: x.uuid, name: x.name, maker: x.maker, model: x.model, category: x.category, license: x.license, version: x.version, kind: x.kind || '',
      preview: safeUrl(x.preview_url, base), withdrawn: x.status === 'withdrawn', team: x.visibility === 'team', mine: x.visibility === 'private', uuid: x.uuid, base,
      folder: typeof x.folder === 'string' ? x.folder : '', tags: Array.isArray(x.tags) ? x.tags.filter((s) => typeof s === 'string') : [],   // 0.12 SU.1978
      load: async () => {
        const { item, info, version } = await this.fetchItem(x.uuid, x.version, base);
        // i18n-ignore: product name (LibraryCraft)
        return { item, meta: { library, source: base === API ? 'Library' : t('lib.source.feed'), sha256: item.provenance?.sha256 || await L.itemHash(item), info, version, withdrawn: version?.status === 'withdrawn',
          stretch: stretchAxes(version?.stretch ?? info?.stretch) } };   // 2026-11-02: the axes the Library lets it be stretched along
      },
    };
  }

  dwgEntries(db, fileName) {
    let r;
    try { r = L.itemsFromDwg(db, { list: true, fileName }); } catch (e) { this.error = e.message; return []; }
    this.fileNotes = r.notes;
    return r.candidates.filter((c) => c.entities > 0).map((c) => ({
      key: 'this:' + c.key, name: (c.attrs['KCL-CATEGORY'] || c.name), sub: c.name, maker: c.attrs['KCL-MFR-SCHDNAME'] || c.attrs['KCL-MFR'] || '', model: c.attrs['KCL-MODEL'] || '',
      category: '', license: null, version: null, local: true,
      load: async () => {
        const one = L.itemFromBlock(db, c.name, { fileName });
        if (!one.item) throw new Error(one.notes.join(' '));
        const item = L.cleanItem(one.item);
        return { item, meta: { library: 'file', source: t('lib.source.drawing'), sourceFile: fileName, sha256: await L.itemHash(item), notes: one.notes } };
      },
    }));
  }

  /**
   * PO.1 / PO.4: several files (or a whole folder) picked at once. Each is read in turn and their items listed together; a file that
   * cannot be read is named in the notes. Files with the same name in the same folder go together:
   *   Chair.rfa + Chair.txt           the type catalog's rows become the family's types (variants)
   *   Chair.rfa + Chair.ifc|glb|gltf|obj   the family gives the data, the other file the real shape (one item instead of two)
   */
  async readFiles(files) {
    const READ = ['dwg', 'dxf', 'ifc', 'glb', 'gltf', 'obj', 'step', 'stp', 'rfa', 'csv'], SHAPES = ['ifc', 'glb', 'gltf', 'obj', 'step', 'stp'];
    const ext = extOf;
    const stem = (f) => ((f.webkitRelativePath || '').replace(/[^/]*$/, '') + f.name.replace(/\.[^.]+$/, '')).toLowerCase();
    const catalogs = new Map(), shapes = new Map(), families = new Set();
    for (const f of files) { if (ext(f) === 'txt') catalogs.set(stem(f), f); else if (ext(f) === 'rfa') families.add(stem(f)); }
    for (const f of files) if (SHAPES.includes(ext(f)) && families.has(stem(f)) && !shapes.has(stem(f))) shapes.set(stem(f), f);
    const paired = new Set(shapes.values());
    const todo = files.filter((f) => READ.includes(ext(f)) && !paired.has(f));
    if (!todo.length) { this.host.status(word('lib.files.none.step'), true); return; }
    const one = todo.length === 1 && !catalogs.has(stem(todo[0])) && !shapes.has(stem(todo[0]));
    const solid = todo.slice(0, 200).map((f) => (ext(f) === 'rfa' ? shapes.get(stem(f)) : f)).filter((f) => f && SOLID_FILES.includes(ext(f)));
    if (solid.length) return this.readUnderCard(todo, solid, (run) => (one ? this.readFile(todo[0], run) : this.readMany(todo, catalogs, shapes, stem, run)));
    this.readStop?.abort();
    this.readToken = (this.readToken || 0) + 1;
    return one ? this.readFile(todo[0]) : this.readMany(todo, catalogs, shapes, stem);
  }

  /**
   * MW.1626: STEP, glTF and OBJ are read under the shared card (stage, bar, count of files, Stop). The units of OBJ files are asked
   * before the card opens. Stop leaves the previous list as it was; a newer read ends this one, and a late result is ignored.
   */
  async readUnderCard(todo, solid, work) {
    const asked = new Map();
    for (const f of solid) {
      if (extOf(f) !== 'obj' || this.box.querySelector('[data-lib-units]')?.value || !window.ccImportUnits) continue;
      const a = await window.ccImportUnits.resolve({ file: f, format: 'OBJ', stated: null, choices: ['mm', 'cm', 'm', 'in', 'ft'] });
      asked.set(f, a ? { units: a.unit, text: a.text } : null);
    }
    this.readStop?.abort();
    const stop = this.readStop = new AbortController();
    const token = this.readToken = (this.readToken || 0) + 1;
    const before = { entries: this.fileEntries, notes: this.fileNotes };
    const both = new AbortController();   // Stop on the card, or a newer read
    const size = solid.reduce((n, f) => n + (f.size || 0), 0);
    const title = word('lib.read.title', { file: solid[0].name + (solid.length > 1 ? ' +' + (solid.length - 1) : '') });
    try {
      await busy({ title, delayMs: size < 1048576 ? 1500 : 300, detail: size ? (size / 1048576).toFixed(1) + ' MB' : '' }, (job) => {
        for (const s of [job.signal, stop.signal]) s.addEventListener('abort', () => both.abort(), { once: true });
        return work({ job, asked, token, signal: both.signal });
      });
    } catch (e) {
      if (token !== this.readToken) return;   // a newer read has taken over
      if (!e?.stopped) throw e;
      this.fileEntries = before.entries; this.fileNotes = before.notes;
      this.host.status('');
    }
  }

  /** One STEP, glTF or OBJ file → { items, notes } (library-read.js, in a worker); rejects with `stopped` after Stop. */
  async readSolidFile(bytes, kind, file, opts, how = {}) {
    const job = opts.job;
    try {
      return await readSolidAsync(bytes, kind, { name: file.name.replace(/\.[^.]+$/, ''), ...how }, {
        signal: opts.signal || null,
        onStage: (stage, fraction) => { job?.stage((opts.prefix || '') + word('lib.read.stage.' + stage)); job?.progress(fraction ?? null); },
        onPage: () => { job?.canStop(false); job?.stage(word('lib.read.stage.on_page')); },
      });
    } catch (e) {
      if (/^step\./.test(e?.code || '')) throw new Error(word(e.code, e.vars || {}));
      throw e;
    } finally { job?.canStop(true); }
  }

  /** Several files, one after another; their items are listed together. `run` = the card's (readUnderCard), when there is one. */
  async readMany(todo, catalogs, shapes, stem, run = {}) {
    const ext = extOf, paired = new Set(shapes.values());
    const check = () => { if (run.signal?.aborted || (run.token && run.token !== this.readToken)) throw stoppedError(); };
    const all = [], notes = [];
    let failed = 0, done = 0;
    for (const f of todo.slice(0, 200)) {
      check();
      const n = Math.min(todo.length, 200);
      this.host.status(t('lib.files.reading', { i: ++done, n, file: f.name }));
      run.job?.count(word('lib.read.count', { i: done, n }));
      run.job?.stage(f.name); run.job?.progress(null);
      const opts = { ...run, quiet: true, prefix: f.name + ': ' };
      try {
        let types = null;
        const cat = ext(f) === 'rfa' ? catalogs.get(stem(f)) : null;
        if (cat && cat.size < 4 * 1024 * 1024) types = L.parseTypeCatalog(await cat.text());
        await this.readFile(f, { ...opts, types });
        let entries = this.fileEntries, fnotes = this.fileNotes;
        const sh = ext(f) === 'rfa' ? shapes.get(stem(f)) : null;
        if (sh && entries.length === 1) {
          try {
            const data = entries[0];
            await this.readFile(sh, { ...opts, prefix: sh.name + ': ' });
            const got = this.fileEntries.filter((x) => x.item && x.item.body);
            if (got.length) {
              // several objects in the shape file: the one that fills the most space is taken, and the note says so
              const size = (x) => { const b = L.bodyBox(x.item.body); return b ? b.w * b.d * b.h : 0; };
              const pick = got.slice().sort((p, q) => size(q) - size(p))[0];
              const item = L.cleanItem(L.itemWithShape(data.item, pick.item));
              fnotes = fnotes.filter((n) => !/^Geometry not read/.test(n)).concat([t('lib.files.shape', { file: sh.name }) + (got.length > 1 ? ' ' + t('lib.files.shape.picked', { n: got.length, name: pick.name }) : '')]);
              const metaNotes = fnotes.slice();
              entries = [{ ...data, item, load: async () => ({ item, meta: { library: 'file', source: f.name, sourceFile: f.name + ' + ' + sh.name, sha256: await L.itemHash(item), notes: metaNotes } }) }];
            } else { entries = [data]; fnotes = fnotes.concat([t('lib.files.shape.none', { file: sh.name })]); paired.delete(sh); }
          } catch (e) { if (e?.stopped) throw e; entries = [entries[0]]; fnotes = fnotes.concat([sh.name + ': ' + ((e && e.message) || String(e))]); }
        }
        all.push(...entries); notes.push(...fnotes.map((n) => f.name + ': ' + n));
      } catch (e) { if (e?.stopped) throw e; failed++; notes.push(f.name + ': ' + ((e && e.message) || String(e))); }
    }
    check();
    if (todo.length > 200) notes.push(t('lib.files.toomany', { n: 200 }));
    all.forEach((x, i) => { x.key = 'file:' + i + ':' + x.name; });
    this.fileEntries = all; this.fileNotes = notes;
    this.source = 'files'; this.detail = null;
    await this.load();
    this.host.status(t('lib.read_files', { files: Math.min(todo.length, 200) - failed, n: all.length }), failed > 0 && !all.length);
  }

  /** Keep items read from files in My objects (POST /my-items, one at a time: the server checks and draws each). */
  async keepMine(entries, button) {
    if (!entries.length) return;
    if (!this.token) { this.host.status(t('lib.mine.signin'), true); this.setSource('mine'); return; }
    if (button) button.disabled = true;
    let done = 0, lastError = '';
    for (const x of entries) {
      try {
        const { item, meta } = await x.load();
        this.host.status(t('lib.mine.keeping', { i: done + 1, n: entries.length, name: x.name }));
        const d = await this.getJson(API + '/my-items', API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ item, source_name: meta.sourceFile || '' }) });
        x.kept = d.uuid || true;
        done++;
      } catch (e) {
        lastError = /\b404\b/.test((e && e.message) || '') ? t('lib.mine.closed') : (e && e.message) || String(e);
        if (!this.token || /\b(404|429)\b/.test((e && e.message) || '')) break;   // signed out, not open, or too many: stop the batch
      }
    }
    this.render();
    if (done === entries.length) this.host.status(t('lib.mine.kept_n', { n: done }));
    else this.host.status(t('lib.mine.kept_some', { n: done, of: entries.length, why: lastError }), true);
  }

  /** 0.12 SU.1978: a folder ("Pumps/Circulators") and tags for one of My objects; filing makes no new version. */
  filingForm(e) {
    const folder = el('input', { type: 'text', className: 'bc-input', value: e.folder || '', 'data-lib-mine-setfolder': '', placeholder: t('lib.mine.folder.hint'), 'aria-label': t('lib.mine.folder'), list: 'bc-lib-folders' });
    const tags = el('input', { type: 'text', className: 'bc-input', value: (e.tags || []).join(', '), 'data-lib-mine-settags': '', placeholder: t('lib.mine.tags.hint'), 'aria-label': t('lib.mine.tags') });
    const known = el('datalist', { id: 'bc-lib-folders' }, (this.mineFolders || []).map((f) => el('option', { value: f.folder })));
    const save = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-lib-mine-file': '', onClick: () => this.fileMine(e, folder.value, tags.value, save) },
      el('i', { className: 'bi bi-folder-check', 'aria-hidden': 'true' }), ' ' + t('lib.mine.file'));
    return el('div', { className: 'bc-lib-filing', 'data-lib-filing': '' }, el('dl', { className: 'bc-dl' }, el('dt', {}, t('lib.mine.folder')), el('dd', {}, folder, known), el('dt', {}, t('lib.mine.tags')), el('dd', {}, tags)), el('p', {}, save));
  }
  async fileMine(entry, folder, tags, button) {
    if (!this.token || !entry.uuid) return;
    if (button) button.disabled = true;
    try {
      const d = await this.getJson(API + '/my-items', API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'file', uuid: entry.uuid, folder, tags }) });
      entry.folder = d.folder || ''; entry.tags = Array.isArray(d.tags) ? d.tags : [];
      this.host.status(t('lib.mine.filed', { name: entry.name }));
      const keep = this.detail;
      await this.load();
      this.detail = keep;
      this.render();
    } catch (err) { this.host.status((err && err.message) || String(err), true); }
    if (button) button.disabled = false;
  }

  async removeMine(entry) {
    if (!this.token || !entry.uuid) return;
    if (!window.confirm(t('lib.mine.remove.confirm', { name: entry.name }))) return;
    try {
      await this.getJson(API + '/my-items?uuid=' + encodeURIComponent(entry.uuid), API, { method: 'DELETE' });
      this.host.status(t('lib.mine.removed', { name: entry.name }));
      this.detail = null;
      await this.load();
    } catch (e) { this.host.status((e && e.message) || String(e), true); }
  }

  /** Files…: run the adapters here, in the browser. */
  async readFile(file, opts = {}) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const bytes = new Uint8Array(await file.arrayBuffer());
    const head = new TextDecoder('latin1').decode(bytes.subarray(0, 16));
    let units = this.box.querySelector('[data-lib-units]')?.value || '';
    const up = this.box.querySelector('[data-lib-up]')?.value || '';
    // 0.10 BK.8 (units on import): with "Units: as the file says", a file that says nothing is asked about before an item is made
    // (the shell's one dialog, remembered per file). It was read as millimeters (OBJ) or guessed from the drawing's measurement flag (DWG).
    let unitsSaid = '';
    const askUnits = async (format) => {
      if (units || !window.ccImportUnits) return true;
      const a = await window.ccImportUnits.resolve({ file, format, stated: null, choices: ['mm', 'cm', 'm', 'in', 'ft'] });
      if (!a) return false;
      units = a.unit; unitsSaid = a.text;
      return true;
    };
    const notAsked = () => new Error(t('lib.err.nounits', { file: file.name }));
    let r;
    if (head.startsWith('AC10') || ext === 'dwg' || ext === 'dxf') {
      let db;
      try { db = await this.host.readDrawing(bytes, head.startsWith('AC10') || ext === 'dwg' ? 'dwg' : 'dxf'); }
      catch (e) { console.warn(e); throw new Error(t('lib.err.read_here', { file: file.name })); }
      if (!(db.header?.INSUNITS > 0) && !(await askUnits(ext === 'dxf' ? 'DXF' : 'DWG'))) throw notAsked();
      r = L.itemsFromDwg(db, { fileName: file.name, units: units || null });
      if (!r.items.length) {   // no block in it: a download is mostly the block itself, so the drawing is the item
        const whole = itemsFromDownload(db, { fileName: file.name, units: units || null });
        const why = [...(whole.hidden ? [t('lib.files.dwg.hidden')] : []), ...(whole.tooMany ? [t('lib.files.dwg.toomany')] : whole.items.length ? [] : [t('lib.files.dwg.nothing')])];
        r = { items: whole.items, notes: [...new Set([...(whole.items.length ? [] : r.notes), ...whole.notes]), ...why] };
      }
    } else if (ext === 'step' || ext === 'stp') {   // MW.1626: by the name, before the IFC test (both are ISO-10303-21)
      r = await this.readSolidFile(bytes, 'step', file, opts);
    } else if (head.startsWith('ISO-10303-21') || ext === 'ifc') {
      const api = await this.host.ifcApi();
      const { itemsFromIfc } = await import('./libitem-ifc.js');
      const mid = api.OpenModel(bytes, { COORDINATE_TO_ORIGIN: false });
      try { r = itemsFromIfc(api, mid); } finally { api.CloseModel(mid); }
    } else if (ext === 'glb' || ext === 'gltf' || head.startsWith('glTF')) {
      r = await this.readSolidFile(bytes, ext === 'gltf' ? 'gltf' : 'glb', file, opts, { units: units || null, upAxis: up || null });
    } else if (ext === 'obj') {
      if (opts.asked?.has(file)) {   // asked before the card opened
        const a = opts.asked.get(file);
        if (!a) throw notAsked();
        units = a.units; unitsSaid = a.text;
      } else if (!(await askUnits('OBJ'))) throw notAsked();
      r = await this.readSolidFile(bytes, 'obj', file, opts, { units: units || null, upAxis: up || null });
    } else if (ext === 'rfa' || (bytes[0] === 0xd0 && bytes[1] === 0xcf)) {
      const info = await this.host.readRevit(bytes, file.name);
      r = L.itemFromRfa(info, opts.types && opts.types.length ? { types: opts.types } : {});
      // PO.4: the picture saved in the family file, shown beside our own plan drawing (it stays in this tab: it is not part of the item)
      if (info.preview && info.preview.png && info.preview.png.length < 4 * 1024 * 1024) { try { r.picture = URL.createObjectURL(new Blob([info.preview.png], { type: 'image/png' })); } catch (e) { /* no picture */ } }
    } else if (ext === 'csv') {
      r = L.itemsFromCsv(new TextDecoder().decode(bytes));
    } else throw new Error(word('lib.err.unsupported.step', { file: file.name }));
    if (opts.signal?.aborted || (opts.token && opts.token !== this.readToken)) throw stoppedError();
    const wholeFile = SOLID_FILES.includes(ext);   // a mesh or STEP file is one item: every note is about it
    this.fileNotes = unitsSaid ? [unitsSaid, ...r.notes] : r.notes;
    this.fileEntries = r.items.map((raw, i) => {
      const item = L.cleanItem(raw);
      return { key: 'file:' + i + ':' + item.name, name: L.localized(item, locale()).name, maker: item.maker, model: item.model, category: item.category, license: null, version: null, local: true, item, picture: r.picture || null,
        load: async () => ({ item, meta: { library: 'file', source: file.name, sourceFile: file.name, sha256: await L.itemHash(item), notes: wholeFile ? r.notes : r.notes.filter((n) => n.startsWith(raw.name) || !/: /.test(n)) } }) };
    });
    if (opts.quiet) return;   // readFiles gathers several and lists them once
    this.source = 'files';
    this.detail = null;
    await this.load();
    this.host.status(t('lib.read_file', { file: file.name, n: this.fileEntries.length }));
  }

  // ---- deep link ----
  async open(uuid) {
    this.source = 'librarycraft';
    this.render();
    try { await this.showDetail(this.apiEntry({ uuid, name: t('clip.name.libitem'), version: null }, API)); }
    catch (e) { this.host.status(e.message || String(e), true); }
  }

  async showDetail(entry) {
    this.detail = { entry, loading: true };
    this.render();
    try {
      const got = await entry.load();
      if (this.detail?.entry !== entry) return;
      this.detail = { entry, ...got };
    } catch (e) {
      this.detail = { entry, error: e.message || String(e) };
    }
    this.render();
  }

  // ---- rendering ----
  render() {
    const mode = this.host.mode();
    const src = (key, label, title) => el('button', { type: 'button', className: 'bc-lib-src btn-line btn-xs-cc', 'aria-pressed': this.source === key ? 'true' : 'false', title, onClick: () => this.setSource(key) }, label);
    const feeds = readJson(FEEDS_KEY, []);
    const local = !!this.host.localOnly;
    if (local && LOCAL_SOURCES.indexOf(this.source) < 0) this.source = 'symbols';
    const kids = [
      el('div', { className: 'bc-lib-srcs', role: 'group', 'aria-label': t('lib.sources') },
        src('symbols', t('lib.src.symbols'), t('lib.src.symbols.title')),
        src('plants', t('lib.src.plants'), t('lib.src.plants.title')),
        // SU.812: a packaged edition (Studio, browser zip) keeps the sources that need nothing from a site: no Library, kits or feeds
        local ? null : src('librarycraft', 'Library', t('lib.src.librarycraft.title')),   // i18n-ignore: product name
        local ? null : src('kits', t('lib.src.kits'), t('lib.src.kits.title')),
        local ? null : src('mine', t('lib.src.mine'), t('lib.src.mine.title')),
        src('this', t('lib.src.this'), t('lib.src.this.title')),
        src('files', t('lib.src.files'), t('lib.src.files.title')),
        local ? null : src('feed', t('lib.src.feed'), t('lib.src.feed.title'))),
    ];
    const swapV = this.swapVariantsBlock();
    // 2026-11-02 (owner: "the place button should be higher … small viewports"): one item stands on its own — its name and Place first,
    // without the list's source buttons and sign-in line above it
    if (this.detail) {
      kids.length = 0;
      if (swapV) kids.push(swapV);
      kids.push(this.detailView());
      this.box.replaceChildren(...kids.filter(Boolean));
      // opened from far down the list: bring its name and Place to the top of the panel (once per item, not on every redraw)
      const key = this.detail.entry?.key ?? null;
      if (key !== this._shownDetail) { this._shownDetail = key; scrollPanelTo(this.box.querySelector('.bc-lib-detail')); }
      return;
    }
    this._shownDetail = null;
    if (swapV) kids.unshift(swapV);
    if (this.source === 'librarycraft' || this.source === 'kits' || this.source === 'mine') kids.push(this.signInRow());
    if (this.source === 'mine') kids.push(el('p', { className: 'bc-muted', 'data-lib-mine-intro': '' }, t(this.token ? 'lib.mine.intro' : 'lib.mine.signin')));
    if (this.source === 'kits' && this.host.quickKit) kids.push(el('p', {}, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-lib-kit-make': '', onClick: () => this.host.quickKit() }, t('lib.kit.make'))));
    if (this.source === 'kitmembers') kids.push(el('p', { className: 'bc-muted' }, el('button', { type: 'button', className: 'bc-linkbtn', onClick: () => this.setSource('kits') }, el('i', { className: 'bi bi-arrow-left', 'aria-hidden': 'true' }), ' ' + t('lib.kit.back'))));
    if (this.source === 'feed') kids.push(this.feedRow(feeds));
    if (this.source === 'files') kids.push(this.filesRow());
    if (this.source === 'this' && mode !== 'dwg') kids.push(el('p', { className: 'bc-muted' }, t('lib.this.needs_dwg')));
    if (this.source === 'this' && mode === 'dwg') kids.push(el('p', { className: 'bc-muted' }, t('lib.this.intro')));

    if (this.detail) kids.push(this.detailView());
    else {
      kids.push(this.filterRow());
      if (this.loading) kids.push(el('p', { className: 'bc-muted', 'aria-live': 'polite' }, t('lib.loading')));
      else if (this.error) kids.push(el('p', { className: 'bc-input-err', role: 'alert' }, this.error));
      const shown = this.filtered();
      if (!this.loading && !this.error && !shown.length) kids.push(el('p', { className: 'bc-muted' }, this.emptyText()));
      kids.push(el('ul', { className: 'bc-lib-cards' }, shown.slice(0, 300).map((e) => this.card(e))));
      if ((this.source === 'librarycraft' || this.source === 'feed' || this.source === 'kits' || this.source === 'mine') && this.total > this.page * 24) {
        kids.push(el('p', {}, el('button', { type: 'button', className: 'btn-line btn-sm-cc', onClick: () => { this.page++; this.load(); } }, t('lib.next_page'))));
      }
      if ((this.source === 'files' || this.source === 'this') && this.fileNotes.length) {
        kids.push(el('details', { className: 'bc-lib-notes' }, el('summary', {}, t('lib.notes.file', { n: this.fileNotes.length })),
          el('ul', {}, this.fileNotes.slice(0, 200).map((n) => el('li', {}, localizeQuantities(n, getDisplayUnits()))))));
      }
    }
    this.box.replaceChildren(...kids.filter(Boolean));
  }

  /** 0.12 SU.1813: what differs between the placed object being swapped and this item (host.swapCheck → swap-check.js compareSides). */
  swapCheckBlock(swapT, item) {
    const chk = this.host.swapCheck?.(item);
    if (!chk) return null;
    const fill = (d) => ({ ...d.fill, ...(d.fill.dim ? { dim: t('swapcheck.dim.' + d.fill.dim) } : {}), ...(d.fill.group ? { name: t('swapcheck.' + d.fill.group) + ' ' + d.fill.name } : {}) });
    return el('div', { className: 'bc-lib-swapcheck', 'data-lib-swapcheck': chk.ok ? 'same' : chk.stop ? 'stop' : 'check' },
      el('p', { className: 'bc-h' }, t('swapcheck.title', { name: swapT.name })),
      chk.ok ? el('p', { className: 'bc-muted' }, t('swapcheck.same', { name: swapT.name }))
        : el('ul', { className: 'bc-lib-swapcheck-list' }, chk.diffs.map((d) => el('li', { className: d.level === 'stop' ? 'bc-input-err' : '', 'data-swapcheck': d.what }, t(d.key, fill(d))))),
      chk.stop ? el('p', { className: 'bc-input-err', role: 'alert' }, t('swapcheck.stop')) : null);
  }

  /** The other variants of the item the swap target is a variant of (0.7 W3.19): read once per item version, then one button each. */
  swapVariantsBlock() {
    const tg = this.host.swapTarget();
    if (!tg || !tg.uuid || tg.library !== 'librarycraft' || this.host.mode() !== 'ifc') return null;
    const key = tg.uuid + '@' + tg.version;
    if (!this.swapVars || this.swapVars.key !== key) { this.swapVars = { key, loading: true }; this.loadSwapVariants(tg, key); return null; }
    const sv = this.swapVars;
    if (!sv.list || sv.list.length < 2) return null;
    return el('div', { className: 'bc-lib-swapvars', 'data-lib-swapvars': '' },
      el('p', { className: 'bc-h' }, t('lib.swap.variants.title', { name: sv.item.name })),
      el('ul', { className: 'bc-lib-variants' }, sv.list.map((v) => {
        const vi = L.itemAsVariant(sv.item, v.id), here = v.id === tg.variant;
        return el('li', {}, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-lib-swap-variant': v.id, disabled: here,
          onClick: () => this.host.swap(this.variantEntry(sv.item, v, sv.got)) },
          el('i', { className: 'bi bi-arrow-left-right', 'aria-hidden': 'true' }), ' ' + (here ? t('lib.swap.variants.placed', { name: v.name }) : t('lib.swap.variants.to', { name: v.name })),
          el('span', { className: 'bc-sub' }, ' ' + this.variantSize(vi))));
      })));
  }
  async loadSwapVariants(tg, key) {
    try {
      const got = await this.fetchItem(tg.uuid, tg.version);
      const item = L.localizedItem(got.item, locale());
      this.swapVars = { key, item, got, list: L.variantList(item) };
    } catch (e) { this.swapVars = { key, error: (e && e.message) || String(e) }; }
    this.render();
  }
  /** An entry for the host to place or swap in: the item read as that variant, and the meta that says which. */
  variantEntry(item, v, got) {
    return {
      item: L.itemAsVariant(item, v.id, { named: true }),
      meta: { library: 'librarycraft', source: 'Library', sha256: got?.item?.provenance?.sha256 || item.provenance?.sha256 || '', info: got?.info, version: got?.version,   // i18n-ignore: product name
        withdrawn: got?.version?.status === 'withdrawn', variant: { id: v.id, name: v.name, values: v.values } },
    };
  }
  /** "180 × 90 × 10 mm" of an item read as a variant, or ''. */
  variantSize(vi) {
    const p = vi.params || {};
    const parts = [p.width, p.depth, p.height].filter((x) => x > 0).map((x) => String(Math.round(x * 100) / 100));
    return parts.length ? parts.join(' × ') + ' mm' : '';
  }

  emptyText() {
    if (this.source === 'files') return t('lib.empty.files');
    if (this.source === 'mine') return !this.token ? '' : this.query || this.category ? t('lib.empty.nomatch') : t('lib.empty.mine');
    if (this.source === 'feed') return this.feed ? t('lib.empty.feed') : t('lib.empty.nofeed');
    if (this.source === 'this') return this.host.mode() === 'dwg' ? t('lib.empty.noblocks') : '';
    return this.query || this.category ? t('lib.empty.nomatch') : t('lib.empty.library');
  }

  filtered() {
    if (this.source === 'librarycraft' || this.source === 'feed' || this.source === 'mine') return this.entries;
    const words = this.query.toLowerCase().split(/\s+/).filter(Boolean);
    return this.entries.filter((e) => (!this.category || e.category === this.category)
      && words.every((w) => [e.name, e.sub, e.maker, e.model].join(' ').toLowerCase().includes(w)));
  }

  filterRow() {
    const search = el('input', { type: 'search', className: 'bc-lib-search field-cc', placeholder: t('lib.search.placeholder'), 'aria-label': t('lib.search'), value: this.query });
    let timer = 0;
    search.addEventListener('input', () => {
      this.query = search.value.trim();
      clearTimeout(timer);
      timer = setTimeout(() => {
        this.page = 1;
        // 2026-11-25 (PB.1 review follow-up): an item opened before the search ran (typed, then a card picked within 300 ms) keeps the panel;
        // reloading the list under it redrew the detail while one of its fields was being left ('replaceChildren … blur'). Back runs the search.
        if (this.detail) { this.searchStale = true; return; }
        if (this.source === 'librarycraft' || this.source === 'feed' || this.source === 'kits' || this.source === 'mine') this.load(); else this.renderListOnly();
      }, 300);
    });
    const cat = el('select', { className: 'select-cc bc-lib-cat', 'aria-label': t('lib.category') },
      el('option', { value: '' }, t('lib.category.any')),
      Object.entries(L.CATEGORIES).map(([k, v]) => el('option', { value: k, selected: this.category === k }, t('lib.category.option', { group: k.split('/')[0].replace(/^./, (c) => c.toUpperCase()), label: v }))));
    cat.addEventListener('change', () => { this.category = cat.value; this.page = 1; if (this.source === 'librarycraft' || this.source === 'feed' || this.source === 'kits' || this.source === 'mine') this.load(); else this.render(); });
    // 0.10 BK.21: Symbols, Types, Assets: one picker for the three kinds of Library item (the Library's class filter, libitem.js ITEM_CLASSES)
    const cls = this.source === 'librarycraft' ? el('select', { className: 'select-cc bc-lib-class', 'aria-label': t('lib.class'), 'data-lib-class': '' },
      el('option', { value: '' }, t('lib.class.any')), L.ITEM_CLASSES.map((c) => el('option', { value: c, selected: this.itemClass === c }, t('lib.class.' + c)))) : null;
    cls?.addEventListener('change', () => { this.itemClass = cls.value; this.page = 1; this.load(); });
    // 0.12 SU.1978: My objects sorted into folders and tags (the server keeps them: /api/v1/library/my-items folder= tag=)
    let fold = null, tagSel = null;
    if (this.source === 'mine' && this.token) {
      const mf = this.mineFolders || [], mt = this.mineTags || [];
      fold = el('select', { className: 'select-cc', 'aria-label': t('lib.mine.folder'), 'data-lib-mine-folder': '' }, el('option', { value: '' }, t('lib.mine.folder.all')), el('option', { value: '-', selected: this.mineFolder === '-' }, t('lib.mine.folder.none')),
        mf.map((f) => el('option', { value: f.folder, selected: this.mineFolder === f.folder }, '\u2003'.repeat(f.folder.split('/').length - 1) + f.folder.split('/').pop() + ' (' + f.n + ')')));
      fold.addEventListener('change', () => { this.mineFolder = fold.value; this.page = 1; this.load(); });
      tagSel = mt.length ? el('select', { className: 'select-cc', 'aria-label': t('lib.mine.tags'), 'data-lib-mine-tag': '' }, el('option', { value: '' }, t('lib.mine.tag.all')), mt.map((x) => el('option', { value: x.tag, selected: this.mineTag === x.tag }, x.tag + ' (' + x.n + ')'))) : null;
      tagSel?.addEventListener('change', () => { this.mineTag = tagSel.value; this.page = 1; this.load(); });
    }
    return el('div', { className: 'bc-lib-filter' }, search, cls, cat, fold, tagSel);
  }
  renderListOnly() {
    const list = this.box.querySelector('.bc-lib-cards');
    if (!list) return this.render();
    list.replaceChildren(...this.filtered().slice(0, 300).map((e) => this.card(e)));
  }

  signInRow() {
    if (this.token) {
      return el('p', { className: 'bc-muted bc-lib-signin' }, el('i', { className: 'bi bi-person-check', 'aria-hidden': 'true' }), ' ' + t('lib.signin.done') + ' ',
        el('button', { type: 'button', className: 'bc-linkbtn', onClick: () => this.signOut() }, t('lib.signin.forget')));
    }
    // 2026-11-02 (BIMBro: "sign in is wrong, I'm signed in"): signed in to the site, the panel says so; the link only connects the team library
    let member = null;
    try { member = JSON.parse(document.getElementById('cc-account')?.textContent || 'null'); } catch (e) { member = null; }
    // One sentence with the link inside it: the words round {link} come from the same string.
    const [before, after = ''] = t(member ? 'lib.signin.member' : 'lib.signin.prompt', { link: '{link}', name: member?.name || '' }).split('{link}');
    return el('p', { className: 'bc-muted bc-lib-signin' }, before || null,
      el('a', { href: '/library/connect?app=bimcraft', className: 'bc-linkbtn', 'data-lib-signin': '', onClick: (e) => {
        e.preventDefault();
        const w = window.open('/library/connect?app=bimcraft', 'cc-library-connect', 'width=600,height=720');
        if (!w) location.assign('/library/connect?app=bimcraft');
      } }, t(member ? 'lib.signin.link.member' : 'lib.signin.link')),
      after);
  }

  feedRow(feeds) {
    const input = el('input', { type: 'url', className: 'bc-lib-search field-cc', placeholder: 'https://example.org/api/v1/library', 'aria-label': t('lib.feed.address') });   // i18n-ignore: example address
    const add = el('button', { type: 'button', className: 'btn-line btn-sm-cc', onClick: () => {
      let u;
      try { u = new URL(input.value.trim()); } catch (e) { this.host.status(t('lib.feed.bad_url'), true); return; }
      if (u.protocol !== 'https:' && u.hostname !== 'localhost') { this.host.status(t('lib.feed.https'), true); return; }
      const url = u.href.replace(/\/+$/, '');
      const list = readJson(FEEDS_KEY, []).filter((x) => x !== url);
      list.unshift(url);
      writeJson(FEEDS_KEY, list.slice(0, 20));
      this.feed = url; this.page = 1;
      this.render(); this.load();
    } }, t('lib.feed.add'));
    return el('div', { className: 'bc-lib-feeds' },
      el('p', { className: 'bc-muted' }, t('lib.feed.intro', { uuid: '{uuid}' })),
      el('div', { className: 'bc-lib-filter' }, input, add),
      feeds.length ? el('ul', { className: 'bc-lib-feedlist' }, feeds.map((f, i) => el('li', {},
        el('button', { type: 'button', className: 'bc-feed-name btn-line btn-xs-cc', 'aria-pressed': this.feed === f ? 'true' : 'false', onClick: () => { this.feed = f; this.page = 1; this.render(); this.load(); } }, f),
        el('button', { type: 'button', className: 'bc-forget btn-icon-cc', title: t('lib.feed.remove', { feed: f }), 'aria-label': t('lib.feed.remove', { feed: f }), onClick: () => {
          const list = readJson(FEEDS_KEY, []); list.splice(i, 1); writeJson(FEEDS_KEY, list); if (this.feed === f) { this.feed = null; this.entries = []; } this.render();
        } }, el('i', { className: 'bi bi-x', 'aria-hidden': 'true' }))))) : null);
  }

  filesRow() {
    const input = el('input', { type: 'file', className: 'visually-hidden', accept: '.dwg,.dxf,.ifc,.glb,.gltf,.obj,.step,.stp,.rfa,.csv,.txt', 'data-lib-file': '' });
    // PO.4: a whole folder (and the folders inside it): families with their type catalogs and same-name shape files
    const dir = el('input', { type: 'file', className: 'visually-hidden', 'data-lib-folder': '' });
    dir.webkitdirectory = true; dir.multiple = true;
    dir.addEventListener('change', () => {
      const files = Array.from(dir.files || []);
      dir.value = '';
      if (files.length) this.readFiles(files).catch((e) => { console.error(e); this.host.status(e.message || String(e), true); });
    });
    input.multiple = true;   // PO.1: a folder's worth of families in one go
    input.addEventListener('change', () => {
      const files = Array.from(input.files || []);
      input.value = '';
      if (files.length) this.readFiles(files).catch((e) => { console.error(e); this.host.status(e.message || String(e), true); });
    });
    const unitSel = el('select', { className: 'select-cc', 'data-lib-units': '', 'aria-label': t('lib.files.units') },
      el('option', { value: '' }, t('lib.files.units.file')), ...[['mm', 'lib.files.units.mm'], ['cm', 'lib.files.units.cm'], ['m', 'lib.files.units.m'], ['in', 'lib.files.units.in'], ['ft', 'lib.files.units.ft']].map(([k, key]) => el('option', { value: k }, t(key))));
    const upSel = el('select', { className: 'select-cc', 'data-lib-up': '', 'aria-label': t('lib.files.up') }, el('option', { value: '' }, t('lib.files.up.y')), el('option', { value: 'z' }, t('lib.files.up.z')));
    return el('div', { className: 'bc-lib-files' },
      el('p', {}, el('button', { type: 'button', className: 'btn-line btn-sm-cc', onClick: () => input.click() }, el('i', { className: 'bi bi-file-earmark-plus', 'aria-hidden': 'true' }), ' ' + t('lib.files.choose')), input, ' ',
        'webkitdirectory' in dir ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-lib-folder-btn': '', title: t('lib.files.folder.title'), onClick: () => dir.click() }, el('i', { className: 'bi bi-folder-plus', 'aria-hidden': 'true' }), ' ' + t('lib.files.folder')) : null, dir),
      el('p', { className: 'bc-muted' }, word('lib.files.intro.step')),
      !this.host.localOnly && this.fileEntries.some((x) => !x.kept) ? el('p', {}, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-lib-keep-all': '', title: t('lib.mine.keep.title'),
        onClick: (ev) => this.keepMine(this.fileEntries.filter((x) => !x.kept), ev.currentTarget) }, el('i', { className: 'bi bi-lock', 'aria-hidden': 'true' }), ' ' + t('lib.mine.keep_all', { n: this.fileEntries.filter((x) => !x.kept).length }))) : null,
      el('div', { className: 'bc-lib-filter' }, unitSel, upSel));
  }

  previewImg(e) {
    if (e.preview) return el('img', { src: e.preview, alt: '', loading: 'lazy', decoding: 'async', width: 72, height: 72 });
    if (e.item) {
      return el('img', { src: svgUrl(L.previewSvg(e.item)), alt: '', width: 72, height: 72 });
    }
    return el('span', { className: 'bc-lib-noprev', 'aria-hidden': 'true' }, el('i', { className: 'bi bi-box' }));
  }

  card(e) {
    const btn = el('button', { type: 'button', className: 'bc-lib-card', 'data-lib-card': '', onClick: () => { if (!this.justDragged) this.showDetail(e); } },
      el('span', { className: 'bc-lib-prev' }, this.previewImg(e)),
      el('span', { className: 'bc-lib-body' },
        el('span', { className: 'bc-lib-name' }, e.name || t('clip.unnamed')),
        e.sub && e.sub !== e.name ? el('span', { className: 'bc-sub' }, e.sub) : null,
        (e.maker || e.model) ? el('span', { className: 'bc-sub' }, [e.maker, e.model].filter(Boolean).join(', ')) : null,
        el('span', { className: 'bc-lib-tags' },
          e.local ? el('span', { className: 'bc-pill is-info' }, t('lib.card.fromfile')) : el('span', { className: 'bc-pill' }, licenseLabel(e.license)),
          e.version ? el('span', { className: 'bc-pill is-info' }, t('lib.card.version', { version: e.version })) : null,
          e.team ? el('span', { className: 'bc-pill is-info' }, t('lib.card.team')) : null,
          e.mine ? el('span', { className: 'bc-pill is-info', 'data-lib-private': '' }, t('lib.card.mine')) : null,
          e.withdrawn ? el('span', { className: 'bc-pill is-bad' }, t('lib.card.withdrawn')) : null)));
    // a card is draggable onto the plan or the 3D view: it is placed there, through the same process as the Place button
    if (!e.withdrawn && !NOT_PLACED.includes(e.kind)) this.dragSource(btn, e.name || t('clip.unnamed'), async () => {
      const got = await e.load();
      return { item: L.localizedItem(got.item, locale()), meta: got.meta };
    });
    return el('li', {}, btn);
  }

  // ---- drag a card / picture onto the plan or the 3D view (mouse: HTML5 drag and drop; touch and pen: press and drag) ----
  /** Make `node` draggable. `resolve()` gives the { item, meta } to place (read when it is dropped, or earlier to show the ghost). */
  dragSource(node, name, resolve) {
    node.setAttribute('draggable', 'true');
    let ptype = 'mouse';
    const spec = { name, resolve };
    node.addEventListener('pointerdown', (ev) => { ptype = ev.pointerType || 'mouse'; this.pointerDrag(ev, node, spec); });
    node.addEventListener('dragstart', (ev) => {
      if (ptype !== 'mouse' || !NATIVE_DND) { ev.preventDefault(); return; }   // the pointer fallback owns touch and pen
      ev.dataTransfer.setData(DRAG_TYPE, '1');
      ev.dataTransfer.setData('text/plain', name);
      ev.dataTransfer.effectAllowed = 'copy';
      this.beginDrag(spec);
    });
    node.addEventListener('dragend', (ev) => { const none = ev.dataTransfer?.dropEffect === 'none'; this.endDrag(); if (none) this.host.dragRefused?.(ev.clientX, ev.clientY); });   // released where nothing takes it
  }
  beginDrag(spec) {
    const d = this.drag = { name: spec.name, resolve: spec.resolve, got: null, promise: null };
    d.load = () => (d.promise ||= spec.resolve().then((g) => { d.got = g; return g; }));
    d.load().catch(() => { /* shown when it is dropped */ });
  }
  endDrag() { this.drag = null; this.host.dragEnd?.(); }
  /** Touch and pen (and Firefox's mouse): press, hold (touch) or move (pen, mouse), then drag; a quick swipe on the list still scrolls it. */
  pointerDrag(ev, node, spec) {
    const type = ev.pointerType || 'mouse';
    if ((type === 'mouse' && NATIVE_DND) || (type === 'mouse' && ev.button > 0)) return;
    const x0 = ev.clientX, y0 = ev.clientY, touch = type === 'touch';
    let active = false, chip = null, timer = null;
    const block = (te) => { if (active && te.cancelable) te.preventDefault(); };   // once the drag has begun the finger no longer scrolls
    const noMenu = (ce) => { if (touch) ce.preventDefault(); };
    const begin = () => {
      active = true; this.beginDrag(spec);
      chip = el('div', { className: 'bc-lib-dragchip', 'aria-hidden': 'true' }, spec.name);
      document.body.append(chip);
      try { node.setPointerCapture(ev.pointerId); } catch { /* gone */ }
    };
    const clean = () => {
      clearTimeout(timer);
      document.removeEventListener('pointermove', move, true); document.removeEventListener('pointerup', up, true); document.removeEventListener('pointercancel', cancel, true);
      document.removeEventListener('touchmove', block, true); node.removeEventListener('contextmenu', noMenu);
      chip?.remove(); chip = null;
    };
    const move = (m) => {
      if (m.pointerId !== ev.pointerId) return;
      if (!active) {
        if (Math.hypot(m.clientX - x0, m.clientY - y0) <= 8) return;
        if (touch) { clean(); return; }   // moved before the hold: it is a scroll
        begin();
      }
      chip.style.left = m.clientX + 12 + 'px'; chip.style.top = m.clientY + 12 + 'px';
      this.host.dragOver?.(this.drag, m.clientX, m.clientY);
    };
    const up = (u) => {
      if (u.pointerId !== ev.pointerId) return;
      const was = active, d = this.drag;
      clean();
      if (!was) return;
      this.justDragged = true; setTimeout(() => { this.justDragged = false; }, 400);   // the click that follows is not "open this card"
      this.drag = null; this.host.dragEnd?.();
      this.host.dropIt?.(d, u.clientX, u.clientY);
    };
    const cancel = (c) => { if (c.pointerId !== ev.pointerId) return; clean(); if (active) { this.drag = null; this.host.dragEnd?.(); } };
    document.addEventListener('pointermove', move, true); document.addEventListener('pointerup', up, true); document.addEventListener('pointercancel', cancel, true);
    if (touch) { document.addEventListener('touchmove', block, { capture: true, passive: false }); node.addEventListener('contextmenu', noMenu); timer = setTimeout(() => { if (!active) begin(); }, 350); }
  }

  /** What the Place control is for the view showing: Plan -> one plain "Place in plan"; 3D alone -> one plain "Place in model";
   *  Split (both showing) -> the split button: main "Place in plan", its menu "Place in model". */
  placeForm() { const v = this.host.viewMode?.() || 'model'; return v === 'plan' ? 'plan' : v === 'split' ? 'split' : 'model'; }
  /** One function draws it. The slot is refilled in place when the view changes, so the open item, its variant and the focus stay. */
  placeSplit(put, m) {
    const slot = el('span', { className: 'bc-place-slot', 'data-lib-place-slot': '' });
    slot._put = put; slot._meta = m;
    this.fillPlaceSlot(slot);
    return slot;
  }
  fillPlaceSlot(slot) {
    const put = slot._put, m = slot._meta, form = this.placeForm();
    if (slot.dataset.form === form) return;
    const hadFocus = slot.contains(document.activeElement);
    slot.dataset.form = form;
    const go = (where) => this.host.place({ item: put, meta: m, where });
    const where = form === 'model' ? 'model' : 'plan';
    const main = el('button', { type: 'button', className: 'btn-plot btn-sm-cc bc-place-main' + (form === 'split' ? '' : ' bc-place-plain'), 'data-lib-place': '', 'data-lib-where': where, onClick: () => go(where) },
      el('i', { className: 'bi bi-plus-square', 'aria-hidden': 'true' }), ' ' + t('lib.place.' + where));
    if (form !== 'split') { slot.replaceChildren(main); if (hadFocus) main.focus(); return; }
    const toggle = el('button', { type: 'button', className: 'btn-plot btn-sm-cc dropdown-toggle dropdown-toggle-split bc-place-toggle', 'data-lib-place-toggle': '', 'data-bs-toggle': 'dropdown', 'data-bs-popper-config': '{"strategy":"fixed"}',
      'aria-expanded': 'false', 'aria-haspopup': 'menu', 'aria-label': t('lib.place.choose'), title: t('lib.place.choose') });
    const menu = el('ul', { className: 'dropdown-menu bc-place-menu' }, el('li', {}, el('button', { type: 'button', className: 'dropdown-item', 'data-lib-place-where': 'model', onClick: () => go('model') },
      el('i', { className: 'bi bi-box', 'aria-hidden': 'true' }), ' ' + t('lib.place.model'))));
    slot.replaceChildren(el('div', { className: 'btn-group bc-place-split', role: 'group', 'aria-label': t('lib.place.choose'), 'data-lib-place-group': '' }, main, toggle, menu));
    if (hadFocus) main.focus();
  }
  /** The view changed: every Place control on screen takes the form for it. */
  syncPlaceButtons() { for (const slot of this.box.querySelectorAll('[data-lib-place-slot]')) this.fillPlaceSlot(slot); }

  /** 0.10 BK.21 / BK.98: the buttons of a Type, a project template and a Quick Kit (their handlers are BimCraft's: library-kinds-bim.js). */
  kindActions(kind, put, withdrawn) {
    if (withdrawn) return [];
    const btn = (attr, icon, label, fn) => el('button', { type: 'button', className: 'btn-plot btn-sm-cc', [attr]: '', onClick: fn }, el('i', { className: 'bi ' + icon, 'aria-hidden': 'true' }), ' ' + label);
    if (kind === 'type') return this.host.addType ? [btn('data-lib-type-add', 'bi-plus-square', t('lib.type.add'), () => this.host.addType(put))] : [];
    if (kind === 'kit' && put.kit?.type === 'project-template') return this.host.saveKitTemplate ? [btn('data-lib-kit-template', 'bi-download', t('lib.kit.template.save'), () => this.host.saveKitTemplate(put))] : [];
    if (kind === 'kit' && put.kit?.type === 'quick-kit') return [btn('data-lib-kit-items', 'bi-list-ul', t('lib.kit.items.show'), () => this.showKitItems(put))];
    return [];
  }
  /** A Quick Kit's items as cards, to place like any item. */
  showKitItems(item) {
    this.source = 'kitmembers'; this.detail = null; this.page = 1; this.query = ''; this.category = '';
    this.entries = (item.kit.members || []).map((m) => this.apiEntry({ uuid: m.uuid, name: m.name || t('clip.name.libitem'), version: null }, API));
    this.total = this.entries.length;
    this.render();
  }

  /**
   * 0.12 PB.2: the sizes of a parametric block (paramblock-item.js dynamicFields): its size tables, its states and each value, held to
   * the steps and limits the block allows. A change draws the detail again with the item those sizes give.
   */
  sizesForm(dyn, d) {
    const redraw = () => this.render();
    const num = (v) => (Number.isFinite(v) ? String(Math.round(v * 1e6) / 1e6) : '');
    const rows = PBI.dynamicFields(dyn, d.pb.vals, d.pb.vis).map((f, i) => {
      const id = 'bc-lib-pb-' + i;
      let field;
      if (f.kind === 'table') {
        field = el('select', { id, className: 'select-cc', 'data-lib-pb-table': f.name }, [...f.rows.map((r) => el('option', { value: r, selected: r === f.value }, r)), f.value === '' ? el('option', { value: '', selected: true }, t('lib.pb.custom')) : null]);
        field.addEventListener('change', () => { const set = PBI.tableChoice(dyn, f.name, field.value); if (set) Object.assign(d.pb.vals, set); redraw(); });
      } else if (f.kind === 'state') {
        field = el('select', { id, className: 'select-cc', 'data-lib-pb-state': f.name }, f.states.map((s) => el('option', { value: s, selected: s === f.value }, s)));
        field.addEventListener('change', () => { d.pb.vis[f.name] = field.value; redraw(); });
      } else if (f.kind === 'yesno') {
        field = el('input', { id, type: 'checkbox', checked: f.value ? true : null, 'data-lib-pb': f.name });
        field.addEventListener('change', () => { d.pb.vals[f.name] = field.checked ? 1 : 0; redraw(); });
      } else if (f.kind === 'list') {
        field = el('select', { id, className: 'select-cc', 'data-lib-pb': f.name }, f.list.map((x) => el('option', { value: String(x), selected: Math.abs(x - f.value) < 1e-9 }, num(x))));
        field.addEventListener('change', () => { d.pb.vals[f.name] = Number(field.value); redraw(); });
      } else {
        field = el('input', { id, type: 'number', className: 'input-cc field-cc', value: num(f.value), min: f.min ?? null, max: f.max ?? null, step: f.step ?? 'any', 'data-lib-pb': f.name, inputmode: 'decimal' });
        field.addEventListener('change', () => { const v = Number(field.value); if (field.value.trim() === '' || !Number.isFinite(v)) delete d.pb.vals[f.name]; else d.pb.vals[f.name] = PBI.fitDynamicValue(dyn, f.name, v); redraw(); });
        field.addEventListener('keydown', (ev) => ev.stopPropagation());
      }
      const range = f.kind === 'number' && (f.min !== undefined || f.max !== undefined) ? t('lib.pb.range', { min: f.min !== undefined ? num(f.min) : '…', max: f.max !== undefined ? num(f.max) : '…' }) + (f.step ? ', ' + t('lib.pb.step', { step: num(f.step) }) : '') : '';
      const hint = [f.note, f.worked ? t('lib.pb.worked') : '', range].filter(Boolean).join(' · ');
      return el('div', { className: 'bc-lib-pb-row' }, el('label', { for: id }, f.name), field, hint ? el('span', { className: 'bc-sub' }, hint) : null);
    });
    const touched = Object.keys(d.pb.vals).length + Object.keys(d.pb.vis).length > 0;
    return el('div', { className: 'bc-lib-variant bc-lib-pb', 'data-lib-pb-form': '' },
      el('p', { className: 'bc-h' }, t('lib.pb.title')),
      ...rows,
      el('p', { className: 'bc-muted' }, t('lib.pb.note')),
      touched ? el('p', {}, el('button', { type: 'button', className: 'bc-linkbtn', 'data-lib-pb-reset': '', onClick: () => { d.pb = { vals: {}, vis: {} }; redraw(); } }, t('lib.pb.reset'))) : null);
  }

  detailView() {
    const d = this.detail, e = d.entry;
    const back = el('p', {}, el('button', { type: 'button', className: 'bc-linkbtn', onClick: () => { this.detail = null; if (this.searchStale) { this.searchStale = false; if (['librarycraft', 'feed', 'kits', 'mine'].includes(this.source)) { this.load(); return; } } this.render(); } }, el('i', { className: 'bi bi-arrow-left', 'aria-hidden': 'true' }), ' ' + t('lib.back')));
    if (d.loading) return el('div', { className: 'bc-lib-detail' }, back, el('p', { className: 'bc-muted', 'aria-live': 'polite' }, t('lib.detail.reading')));
    if (d.error) return el('div', { className: 'bc-lib-detail' }, back, el('p', { className: 'bc-input-err', role: 'alert' }, d.error));
    const it = d.item, m0 = d.meta;
    const loc = L.localized(it, locale()), put0 = L.localizedItem(it, locale());   // 0.6 WL.7: the item in the page's language
    // 0.7 W3.19: an item with variants: the chosen one (the default until a choice is made) is what is shown and placed
    const vlist = L.variantList(put0);
    const vid = vlist.length ? (vlist.some((v) => v.id === d.variant) ? d.variant : vlist.find((v) => v.default).id) : null;
    const vrow = vid ? vlist.find((v) => v.id === vid) : null;
    let shown = vid ? L.itemAsVariant(it, vid) : it;
    let put = vid ? L.itemAsVariant(put0, vid, { named: true }) : put0;
    let m = vid ? { ...m0, variant: { id: vid, name: vrow.name, values: vrow.values } } : m0;
    // 0.12 PB.2: a parametric block (lib/paramblock): its sizes are set in this panel, and what is shown and placed is the item those sizes
    // give. It is placed as a variant of the item (its values go on the element as a variant's do), so swap, copy and schedules treat it as one.
    const dyn = !vid ? PBI.dynamicOf(put0) : null;
    let sizesForm = null, cvals = new Map();
    if (dyn) {
      d.pb ||= { vals: {}, vis: {} };
      const c = PBI.configureItem(put0, d.pb, { textWidth: pbTextWidth });
      shown = PBI.configureItem(it, d.pb, { textWidth: pbTextWidth }).item;
      put = c.label ? { ...c.item, name: (c.item.name + ' — ' + c.label).slice(0, 200) } : c.item;
      if (c.id) m = { ...m0, variant: { id: c.id, name: c.label, values: c.values } };
      cvals = new Map(Object.entries(c.values));
      sizesForm = this.sizesForm(dyn, d);
    }
    // 0.14 MW.447: the connectors being edited in this panel (d.conn: the person's list, formulas allowed) replace the item's own for placing
    const connBase = Array.isArray(it.dynamic?.connectors) ? it.dynamic.connectors : Array.isArray(it.connectors) ? it.connectors : readyConnectors(it) || [];
    const connList = d.conn || connBase.map((c) => ({ ...c }));
    if (d.conn) put = { ...put, connectors: resolveConnectors(d.conn, cvals) };
    else if (!dyn && Array.isArray(put.connectors)) put = { ...put, connectors: cleanConnectors(put.connectors) };
    const connSection = !NOT_PLACED.includes(it.kind) && it.kind !== 'data' && (it.plan?.entities?.length || shown.plan?.entities?.length)
      ? connectorSection({ item: it, shown, list: connList, names: dyn ? dyn.params.map((q) => q.name) : [], onChange: (next) => { d.conn = next; this.render(); } }) : null;
    const p = shown.params || {};
    const fmt = (v) => (v > 0 ? Math.round(v) + ' mm' : '');
    const mode = this.host.mode(), swapT = this.host.swapTarget();
    const lic = it.license;
    const rows = [[t('lib.row.type'), loc.type || ''], [t('lib.row.category'), L.CATEGORIES[it.category] ? t('lib.category.option', { group: it.category.split('/')[0], label: L.CATEGORIES[it.category] }) : it.category], [t('lib.row.kind'), it.kind],
      [t('lib.row.maker'), it.maker], [t('lib.row.model'), it.model], [t('lib.row.width'), fmt(p.width)], [t('lib.row.depth'), fmt(p.depth)], [t('lib.row.height'), fmt(p.height)],
      [t('lib.row.elec'), p.elec ? Object.entries(p.elec).map(([k, v]) => loc.label('elec.' + k, k) + ' ' + v).join(', ') : ''], [t('lib.row.plumb'), p.plumb ? Object.entries(p.plumb).map(([k, v]) => loc.label('plumb.' + k, k.toUpperCase()) + ' ' + v).join(', ') : ''],
      [t('lib.row.remarks'), p.remarks], [t('lib.row.body'), NOT_PLACED.includes(it.kind) ? '' : shown.body ? (shown.body.type === 'box' ? t('lib.body.box') : t('lib.body.mesh', { n: shown.body.indices.length / 3 })) : t('lib.body.none')],
      [t('lib.row.ports'), (shown.ports || []).length ? t('lib.ports.count', { n: shown.ports.length }) : ''],
      [t('lib.row.connectors'), (put.connectors || []).length ? t('lib.connectors.count', { n: put.connectors.length }) : ''],   // 0.14 MW.447
      [t('lib.row.version'), it.version ? String(it.version) : ''], [t('lib.row.from'), m.source],
      [t('lib.row.stretch'), m.stretch ? (m.stretch.length ? m.stretch.map((a) => t('lib.stretch.' + a)).join(', ') : t('lib.stretch.none')) : ''],
      // 0.10 BK.18 / BK.21 / BK.98: LOD, classification codes, a Type's build-up and a kit's version
      [t('lib.row.lod'), (it.lod ?? it.type?.lod) ? 'LOD ' + (it.lod ?? it.type.lod) : ''],
      [t('lib.row.placing'), (() => { try { const i = window.bimcraftLod?.libraryInfo?.(shown); return i ? [i.line, i.advice].filter(Boolean).join(' · ') : ''; } catch (e) { return ''; } })()],   // 0.11 BK.95 (bim-inbox-11): the same "Placing as" line the site prints (lib/lod/library.js placeLine)
      [t('lib.row.contentnotes'), contentNotes(shown).join(' ')],   // 0.12 BK.18: named and ignored, never blocks
      [t('lib.row.classification'), (it.classification || []).map((c) => c.system + ' ' + c.code).join('; ')],
      [t('lib.row.buildup'), it.type ? t('lib.buildup', { element: it.type.element, mm: it.type.thickness, n: it.type.layers }) : ''],
      [t('lib.row.kitversion'), it.kit ? t('lib.kit.versionline', { version: it.kit.version }) : '']];
    const techLabels = new Set(['body', 'ports', 'connectors', 'stretch', 'placing', 'lod', 'contentnotes'].map((k) => t('lib.row.' + k)));
    const url = svgUrl(L.previewSvg(shown));
    const withdrawn = m.withdrawn || e.withdrawn;
    let variantPick = null;
    if (vid) {
      const sel = el('select', { id: 'bc-lib-variant', className: 'select-cc', 'data-lib-variant': '' },
        vlist.map((v) => el('option', { value: v.id, selected: v.id === vid }, t('lib.variant.option', { name: v.name, size: this.variantSize(L.itemAsVariant(it, v.id)) }))));
      sel.addEventListener('change', () => { d.variant = sel.value; this.render(); });
      variantPick = el('div', { className: 'bc-lib-variant' }, el('label', { for: 'bc-lib-variant', className: 'bc-h' }, t('lib.variant.label', { n: vlist.length })), sel);
    }
    const bigprev = NOT_PLACED.includes(it.kind) ? null : el('div', { className: 'bc-lib-bigprev' }, el('img', { src: url, alt: t('lib.detail.plan_alt', { name: it.name }), draggable: 'false' }));   // a Type or kit has no drawing
    // the detail picture drags too, with the variant chosen here
    if (bigprev && mode === 'ifc' && !withdrawn) this.dragSource(bigprev, loc.name, async () => ({ item: put, meta: m }));
    const kind = it.kind || '';
    const kindActions = this.kindActions(kind, put, withdrawn);
    const actions = el('div', { className: 'bc-lib-actions bc-lib-actions-top', 'data-lib-actions': '' },
      ...kindActions,
      mode === 'ifc' && !withdrawn && !NOT_PLACED.includes(kind) ? this.placeSplit(put, m) : null,
      mode === 'ifc' && swapT && !withdrawn ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', onClick: () => this.host.swap({ item: put, meta: m }) },
        el('i', { className: 'bi bi-arrow-left-right', 'aria-hidden': 'true' }), ' ' + t('lib.swap', { name: swapT.name })) : null,
      // PO.1: an item read from a file here can be kept in My objects (private, the account's own); one of My objects can be taken out
      !this.host.localOnly && m0.library === 'file' && e.local ? el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-lib-keep': '', disabled: e.kept ? true : null, title: t('lib.mine.keep.title'),
        onClick: (ev) => this.keepMine([e], ev.currentTarget) }, el('i', { className: 'bi bi-lock', 'aria-hidden': 'true' }), ' ' + t(e.kept ? 'lib.mine.kept' : 'lib.mine.keep')) : null,
      e.mine ? el('button', { type: 'button', className: 'btn-line btn-danger btn-sm-cc', 'data-lib-unkeep': '', onClick: () => this.removeMine(e) }, el('i', { className: 'bi bi-x', 'aria-hidden': 'true' }), ' ' + t('lib.mine.remove')) : null);
    const filing = e.mine && this.token ? this.filingForm(e) : null;   // 0.12 SU.1978
    // FX.1324: no model open: say what to do in plain words, with the two ways to get one (the item stays here, so it is placed in the first model opened)
    const docClick = (sel) => this.box.ownerDocument.querySelector(sel)?.click();
    const needsModel = mode !== 'ifc' && !NOT_PLACED.includes(kind) && !withdrawn
      ? el('div', { className: 'bc-lib-needs', 'data-lib-needs-model': '', role: 'status' },
        el('p', { className: 'bc-h' }, t('lib.ready.title')), el('p', {}, t('lib.ready.body')),
        el('p', {}, el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-lib-needs-new': '', onClick: () => docClick('.bc-left [data-new]') }, t('lib.ready.new')), ' ',
          el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-lib-needs-open': '', onClick: () => docClick('[data-file]') }, t('lib.ready.open')))) : null;
    // FX.1324: the technical rows (3D body, ports, connectors, stretching, how it is placed, LOD, content notes) sit under Advanced
    const techRows = rows.filter(([k, v]) => v && techLabels.has(k));
    const advanced = connSection || techRows.length
      ? el('details', { className: 'bc-lib-advanced', 'data-lib-advanced': '' }, el('summary', {}, t('lib.advanced')),
        el('dl', { className: 'bc-dl' }, techRows.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, String(v))])), connSection) : null;
    return el('div', { className: 'bc-lib-detail' }, back,
      el('p', { className: 'bc-prop-name', 'data-lib-name': '' }, loc.name),
      loc.translated && loc.name !== it.name ? el('p', { className: 'bc-muted', 'data-lib-original': '' }, t('lib.detail.original', { name: it.name })) : null,
      needsModel,
      variantPick,
      sizesForm,
      mode === 'ifc' && swapT && !withdrawn && !NOT_PLACED.includes(kind) ? this.swapCheckBlock(swapT, put) : null,   // 0.12 SU.1813
      withdrawn ? el('p', { className: 'bc-input-err', role: 'alert' }, m.version?.withdrawn_reason ? t('lib.withdrawn.reason', { reason: m.version.withdrawn_reason }) : t('lib.withdrawn.default')) : null,
      actions,
      filing,
      bigprev,
      e.picture ? el('figure', { className: 'bc-lib-picture', 'data-lib-picture': '' }, el('img', { src: e.picture, alt: t('lib.picture.alt', { name: loc.name }), loading: 'lazy', style: 'max-width:100%;height:auto' }), el('figcaption', { className: 'bc-muted' }, t('lib.picture.caption'))) : null,
      loc.description ? el('p', { className: 'bc-lib-desc', 'data-lib-desc': '' }, loc.description) : null,
      el('dl', { className: 'bc-dl', 'data-lib-facts': '' }, rows.filter(([k, v]) => v && !techLabels.has(k)).flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, String(v))])),
      advanced,
      el('div', { className: 'bc-lib-license' },
        el('p', { className: 'bc-h' }, t('lib.license.heading')),
        lic ? el('p', {}, el('span', { className: 'bc-pill' }, licenseLabel(lic.id)), ' ', lic.attribution || lic.holder || '') : el('p', { className: 'bc-muted' }, t('lib.license.fromfile')),
        lic && lic.url && /^https?:/.test(lic.url) ? el('p', {}, el('a', { href: lic.url, rel: 'noopener noreferrer', target: '_blank' }, t('lib.license.link'))) : null),   // i18n-ignore: rel attribute value
      it.kit?.changelog?.length ? el('details', { className: 'bc-lib-notes', 'data-lib-changelog': '' }, el('summary', {}, t('lib.kit.changelog')), el('ul', {}, changelogNewestFirst(it.kit.changelog).map((c) => el('li', {}, c.version + ' ' + c.date + ': ' + ['added', 'changed', 'fixed'].filter((k) => c[k]?.length).map((k) => t('lib.kit.' + k) + ' ' + c[k].join('; ')).join(' · '))))) : null,
      m.notes && m.notes.length ? el('details', { className: 'bc-lib-notes' }, el('summary', {}, t('lib.notes', { n: m.notes.length })), el('ul', {}, m.notes.map((n) => el('li', {}, localizeQuantities(n, getDisplayUnits()))))) : null,
      it.uuid && m.library === 'librarycraft' ? el('p', {}, el('a', { className: 'bc-linkbtn', href: '/library/item/' + encodeURIComponent(m.info?.slug || ''), target: '_blank', rel: 'noopener' }, t('lib.open_on'))) : null);
  }
}

/** Scroll only the panel's own scroll box so `node` is at its top (scrollIntoView would also move the page and the drawing under the pointer). */
function scrollPanelTo(node) {
  if (!node) return;
  let sc = node.parentElement;
  while (sc && sc !== document.body && sc !== document.documentElement) {
    const oy = getComputedStyle(sc).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && sc.scrollHeight > sc.clientHeight) break;
    sc = sc.parentElement;
  }
  if (!sc || sc === document.body || sc === document.documentElement) return;
  sc.scrollTop += node.getBoundingClientRect().top - sc.getBoundingClientRect().top;
}

/** A PHP server writes an empty object as []: take [] as {} where the format has an object. */
function normalizeEmpty(item) {
  const fix = (o, k) => { if (o && Array.isArray(o[k]) && o[k].length === 0) o[k] = {}; };
  for (const k of ['source_attrs', 'params', 'ifc', 'license', 'provenance']) fix(item, k);
  if (item && item.params) { fix(item.params, 'elec'); fix(item.params, 'plumb'); }
  return item;
}
/** Library kinds that are not drawn or placed: a Type is added to the project, a kit is a template or a list of items (0.10 BK.21 / BK.98). */
const NOT_PLACED = ['type', 'kit'];
const svgUrl = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

function safeUrl(u, base) {
  if (!u) return null;
  try {
    const url = new URL(u, base === API ? location.origin : base);
    return url.protocol === 'https:' || url.origin === location.origin ? url.href : null;
  } catch (e) { return null; }
}
