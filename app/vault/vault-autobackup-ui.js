/* SPDX-License-Identifier: Apache-2.0 */
/**
 * vault-autobackup-ui.js — "Back up automatically…" in the Documents panel's back up area (0.16). The work is in vault-autobackup.js.
 *
 *   createAutoBackupUi({ st, el, t, btn, fileHost, bridge, openBackup, projectName }) → { button(), section() }
 *     st is the panel's state; openBackup(file) is the existing "Restore a backup" flow.
 *
 * The setting is kept per project folder in this browser (IndexedDB, with the two folder handles); nothing goes into the project.
 * One timer per window; it works on the project folder the panel has now. Browser permission to a remembered folder is asked only
 * on a press, never by the timer. For tests: globalThis.ccVaultBackupMinuteMs shortens a "minute".
 */
import { clean, due, scanProject, changedCount, listBackups, runOnce, isInside, EVERY, KEEP } from './vault-autobackup.js';
import { browserFs, desktopFs } from './vault-fs.js';

const DB = 'cc-vault-autobackup', TABLE = 'projects';
const size = (n) => (n == null ? '' : n < 1024 * 1024 ? (n / 1024).toLocaleString(undefined, { maximumFractionDigits: 1 }) + ' KB' : (n / 1024 / 1024).toLocaleString(undefined, { maximumFractionDigits: 1 }) + ' MB');

function idb(mode, work) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(TABLE, { keyPath: 'id', autoIncrement: true });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result, tx = db.transaction(TABLE, mode), req = work(tx.objectStore(TABLE));
      tx.oncomplete = () => { db.close(); resolve(req.result); };
      tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}

export function createAutoBackupUi({ st, el, t, btn, fileHost, bridge, openBackup, projectName }) {
  if (typeof indexedDB === 'undefined' || typeof window === 'undefined') return { button: () => null, section: () => null };
  let cur = null;          // { fsx, rec, settings, allowed, list, changed, listError, note } for the folder the panel has
  let node = null, ui = null, shown = null, running = false, loading = null, looked = 0;   // shown: null = open when it is on

  const minute = () => Number(globalThis.ccVaultBackupMinuteMs) || 60000;
  const mine = () => !!st.fsx && st.fsx.kind !== 'cloud';
  const here = () => ({ handle: st.handle || null, path: st.handle ? '' : st.folder });

  async function findRecord() {
    const all = await idb('readonly', (s) => s.getAll());
    const me = here();
    for (const r of all) {
      if (me.handle) { if (r.project && await r.project.isSameEntry(me.handle).catch(() => false)) return r; } else if (!r.project && r.path === me.path) return r;
    }
    return { project: me.handle, path: me.path, backup: null, backupPath: '', backupName: '', settings: clean({}), files: {}, code: '', errPath: '' };
  }
  async function save(rec) {
    const id = await idb('readwrite', (s) => s.put(rec));
    rec.id = id;
  }
  const backupFs = (rec) => (rec.backup ? browserFs(rec.backup) : rec.backupPath && bridge ? desktopFs(bridge, rec.backupPath) : null);
  const allowedNow = async (rec) => !rec.backup?.queryPermission || (await rec.backup.queryPermission({ mode: 'readwrite' })) === 'granted';

  /** Read the setting and look at both folders again. */
  async function load() {
    if (!mine()) { cur = null; return; }
    if (loading) return loading;
    const fsx = st.fsx;
    loading = (async () => {
      const rec = cur?.fsx === fsx && cur.rec.id ? (await idb('readonly', (s) => s.get(cur.rec.id))) || cur.rec : await findRecord();
      const c = { fsx, rec, settings: clean(rec.settings), allowed: true, list: null, changed: null, listError: '', note: cur?.fsx === fsx ? cur.note : '' };
      const bfs = backupFs(rec);
      if (bfs) {
        c.allowed = await allowedNow(rec);
        if (c.allowed) {
          try { c.list = await listBackups(bfs, projectName()); } catch (e) { if (e?.name === 'NotAllowedError') c.allowed = false; else c.listError = 'gone'; }
        }
      }
      if (c.settings.last) c.changed = changedCount(rec.files, (await scanProject(fsx)).files);
      if (st.fsx === fsx) cur = c;
      looked = Date.now();
    })().catch((e) => { console.error(e); }).finally(() => { loading = null; });
    return loading;
  }
  const refresh = async () => { await loading; await load(); paint(); };

  async function turn() {
    if (running || !mine() || st.busy || (st.restore && !st.restore.result)) return;   // never two at once, never during a restore
    running = true;
    try {
      await load();
      const c = cur;
      if (!c || c.fsx !== st.fsx || !due(c.settings, Date.now(), minute()) || !c.rec.id) return;
      const work = async () => {
        const rec = (await idb('readonly', (s) => s.get(c.rec.id))) || c.rec;   // another window may have just had this turn
        const settings = clean(rec.settings);
        if (!due(settings, Date.now(), minute())) return;
        const bfs = backupFs(rec);
        if (bfs && !(await allowedNow(rec))) return;   // waits for a press
        paint();
        const r = await runOnce(c.fsx, bfs, settings, { project: projectName(), now: Date.now(), minuteMs: minute(),
          inside: await isInside(here(), { handle: rec.backup, path: rec.backupPath }) });
        const fresh = (await idb('readonly', (s) => s.get(c.rec.id))) || rec;   // keep what the person changed while it ran
        const now = clean(fresh.settings);
        fresh.settings = { ...r.settings, on: now.on, every: now.every, keep: now.keep };
        fresh.code = r.ok || r.code === 'taken' ? '' : r.code;
        fresh.errPath = r.path || '';
        if (r.ok) fresh.files = r.scan.files;
        await save(fresh);
      };
      if (navigator.locks) await navigator.locks.request(DB + ':' + c.rec.id, { ifAvailable: true }, (lock) => (lock ? work() : null));
      else await work();
    } catch (e) { console.error(e); } finally {
      running = false;
      if (mine()) await refresh();
    }
  }
  const tick = async () => {
    try { await turn(); } finally { setTimeout(tick, globalThis.ccVaultBackupMinuteMs ? 250 : 15000); }
  };
  setTimeout(tick, 1000);

  /** Save a change of the setting, then run at once when it asks for it. */
  async function change(patch, { now = false } = {}) {
    await loading; await load();
    if (!cur) return;
    const rec = cur.rec, settings = { ...clean(rec.settings), ...patch };
    if (now) { settings.tried = 0; if (settings.last) settings.last = { ...settings.last, checked: 0 }; }
    rec.settings = clean(settings);
    cur.settings = rec.settings;
    await save(rec);
    if (now && rec.settings.on) await turn();
    await refresh();
  }

  async function choose() {
    const f = await fileHost.pickFolder({ write: true, id: 'cadcraft-vault-backup', title: t('sx.vault.auto.pick') }).catch(() => null);
    if (!f) return;
    await load();
    if (!cur) return;
    const picked = { handle: f.handle || null, path: f.handle ? '' : f.path || '' };
    cur.note = '';
    if (await isInside(here(), picked)) { cur.note = 'inside'; paint(); return; }
    const rec = cur.rec;
    const same = picked.handle ? !!rec.backup && await rec.backup.isSameEntry(picked.handle) : picked.path === rec.backupPath;
    rec.backup = picked.handle; rec.backupPath = picked.path; rec.backupName = picked.path || f.name;
    rec.code = ''; rec.errPath = '';
    if (!same) { rec.settings = { ...clean(rec.settings), last: null, made: [], tried: 0 }; rec.files = {}; }
    await save(rec);   // before anything reads the setting again: a new project has no stored record yet
    await change({}, { now: true });
  }

  async function allow() {
    const rec = cur?.rec;
    if (!rec?.backup?.requestPermission) return;
    const got = await rec.backup.requestPermission({ mode: 'readwrite' }).catch(() => 'denied');
    if (got !== 'granted') return;
    await change({}, { now: true });
  }

  async function restoreFrom(name) {
    const bfs = cur && backupFs(cur.rec);
    if (!bfs) return;
    let bytes = null;
    try { bytes = await bfs.read(name); } catch { bytes = null; }
    if (!bytes) { await refresh(); return; }
    await openBackup({ name, size: bytes.length, arrayBuffer: async () => bytes.slice().buffer });
    document.querySelector('[data-vault-panel] .cc-vault-restore')?.scrollIntoView({ block: 'nearest' });
  }

  // ---- what is shown
  const when = (at) => {
    const d = new Date(at), time = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    return d.toDateString() === new Date().toDateString() ? t('sx.vault.auto.today', { time }) : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  };
  function status() {
    if (!cur) return { text: '' };
    if (cur.note === 'inside') return { text: t('sx.vault.auto.err.inside'), error: true };
    const code = cur.listError || cur.rec.code, last = cur.settings.last;
    if (running && cur.settings.on && due(cur.settings, Date.now(), minute())) return { text: t('sx.vault.auto.running') };
    if (code && code !== 'unchanged' && code !== 'no_access') {
      const own = ['inside', 'gone', 'full', 'write'].includes(code);
      return { text: own ? t('sx.vault.auto.err.' + code) : t('sx.vault.backup.err.' + code, { path: cur.rec.errPath || '', gb: '1', n: (60000).toLocaleString() }), error: true };
    }
    if (!last) return { text: t('sx.vault.auto.never') };
    if (cur.changed === 0 && code === 'unchanged') return { text: t('sx.vault.auto.unchanged', { when: when(last.at) }) };
    const key = cur.changed === 1 ? 'sx.vault.auto.last.one' : cur.changed ? 'sx.vault.auto.last' : 'sx.vault.auto.last.zero';
    return { text: t(key, { when: when(last.at), n: cur.changed }) };
  }

  function build() {
    const attr = (n, a) => { n.setAttribute(a, ''); return n; };
    const folder = attr(el('span', {}), 'data-vault-auto-folder');
    const pick = attr(el('button', { type: 'button', className: 'cc-vbtn btn-xs-cc btn-line', onclick: () => choose() }, t('sx.vault.auto.choose')), 'data-vault-auto-choose');
    const every = attr(el('select', { className: 'cc-vinput field-cc', onchange: () => change({ every: Number(every.value) }) },
      ...EVERY.map((m) => el('option', { value: String(m) }, t('sx.vault.auto.every.' + m)))), 'data-vault-auto-every');
    const keep = attr(el('input', { type: 'number', className: 'cc-vinput field-cc cc-vault-keep', min: String(KEEP.min), max: String(KEEP.max), step: '1',
      onchange: () => change({ keep: clean({ keep: keep.value }).keep }).then(() => { keep.value = String(cur?.settings.keep ?? KEEP.start); }) }), 'data-vault-auto-keep');
    const on = attr(el('input', { type: 'checkbox', className: 'cc-vault-tick', onchange: () => change({ on: on.checked }, { now: on.checked }) }), 'data-vault-auto-on');
    const line = attr(el('p', { className: 'cc-note', role: 'status' }), 'data-vault-auto-line');
    const ask = attr(el('button', { type: 'button', className: 'cc-vbtn btn-xs-cc btn-plot', onclick: () => allow() }, t('sx.vault.auto.allow')), 'data-vault-auto-allow');
    const first = el('p', { className: 'cc-note' }, t('sx.vault.auto.choosefirst'));
    const list = attr(el('div', {}), 'data-vault-auto-list');
    node = attr(el('section', { className: 'cc-vault-auto', 'aria-label': t('sx.vault.auto.title') },
      el('p', { className: 'cc-note' }, el('span', {}, t('sx.vault.auto.folder')), ' ', folder, ' ', pick),
      el('div', { className: 'cc-vault-auto-fields' },
        el('label', {}, el('span', {}, t('sx.vault.auto.every')), every),
        el('label', {}, el('span', {}, t('sx.vault.auto.keep')), keep),
        el('label', { className: 'cc-vault-auto-on' }, on, el('span', {}, t('sx.vault.auto.on')))),
      first, el('p', { className: 'cc-note' }, t('sx.vault.auto.keep.note')), el('p', { className: 'cc-note' }, t('sx.vault.auto.about')),
      line, ask, list), 'data-vault-auto');
    ui = { folder, pick, every, keep, on, line, ask, first, list, listKey: '' };
  }

  function paint() {
    if (!node) return;
    const c = cur, open = shown ?? !!c?.settings.on;
    node.hidden = !open;
    for (const b of document.querySelectorAll('[data-vault-auto-open]')) b.setAttribute('aria-expanded', String(open));
    if (!c) return;
    const chosen = !!(c.rec.backup || c.rec.backupPath);
    ui.folder.textContent = chosen ? c.rec.backupName : t('sx.vault.auto.none');
    if (document.activeElement !== ui.every) ui.every.value = String(c.settings.every);
    if (document.activeElement !== ui.keep) ui.keep.value = String(c.settings.keep);
    ui.on.checked = c.settings.on;
    ui.on.disabled = !chosen;
    ui.first.hidden = chosen;
    const s = status();
    if (ui.line.textContent !== s.text) ui.line.textContent = s.text;
    ui.line.classList.toggle('cc-vault-error', !!s.error);
    ui.line.hidden = !s.text || (!c.allowed && c.note !== 'inside');
    ui.ask.hidden = !chosen || c.allowed;
    const key = JSON.stringify([c.list, chosen && c.allowed, st.busy]);
    if (key === ui.listKey) return;
    ui.listKey = key;
    const parts = [];
    if (chosen && c.allowed && c.list) {
      parts.push(el('h3', { className: 'cc-vault-h' }, t('sx.vault.auto.list')));
      parts.push(c.list.length ? el('ul', { className: 'cc-vault-events cc-vault-auto-list' }, ...c.list.map((b) => {
        const go = el('button', { type: 'button', className: 'cc-vbtn btn-xs-cc btn-line', disabled: st.busy, onclick: () => restoreFrom(b.name), 'aria-label': t('sx.vault.backup.title', { name: b.name }) }, t('sx.vault.auto.restore'));
        go.setAttribute('data-vault-auto-restore', b.name);
        const li = el('li', {}, el('span', { className: 'cc-vault-path' }, b.name), el('span', { className: 'cc-note' }, when(b.at) + (b.size == null ? '' : ' · ' + size(b.size))), go);
        li.setAttribute('data-vault-auto-file', b.name);
        return li;
      })) : el('p', { className: 'cc-note' }, t('sx.vault.auto.empty')));
    }
    ui.list.replaceChildren(...parts);
  }

  function button() {
    const b = btn(t('sx.vault.auto.open'), async () => {
      shown = !(shown ?? !!cur?.settings.on);
      paint();
      if (shown) await refresh();
    }, 'btn-line', { vaultAutoOpen: '' });
    b.setAttribute('aria-expanded', String(shown ?? !!cur?.settings.on));
    return b;
  }

  /** Called with every redraw of the panel. */
  function section() {
    if (!node) build();
    if (cur && cur.fsx !== st.fsx) { cur = null; shown = null; ui.listKey = ''; ui.line.textContent = ''; ui.folder.textContent = ''; node.hidden = true; }
    if (!cur || Date.now() - looked > 2000) refresh(); else paint();
    return node;
  }

  return { button, section };
}
