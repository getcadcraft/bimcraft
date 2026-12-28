/* SPDX-License-Identifier: Apache-2.0 */
/**
 * documents-revnew.js (MW.1715): BimCraft's Documents panel with one button on each saved revision, New project from this revision. The
 * revision is read from the project folder (hash checked) and opened in a tab of its own, unsaved until it is given a name.
 *
 *   installBimDocuments(the options of vault/vault-app.js installVaultPanel, plus tabs, guard) → the panel
 *   revisionModel(bytes, path, name) → File | null    the revision as a file BimCraft opens
 *
 * The adapter below is vault/vault-app.js's with `revActions` added: that file is shared and passes no revision buttons through. If it
 * ever does, this adapter goes away and `revActions` is handed to installVaultPanel.
 */
import { createVaultPanel } from './vault/vault-panel.js';
import { readRevision } from './rev-history.js';
import { has, lazyStrings, t as tr } from './i18n.js';

/** English until the keys are in lang/en.json (as tabs-words.js does). */
export const REVNEW_WORDS = {
  // translator: a button on each saved revision in Documents; it starts a new project from that revision, in a new tab
  'tabs.fromrev': 'New project from this revision',
  // translator: the name of the new project's file (without ending); {name} is the file's name, {rev} a revision label such as A.1
  'tabs.fromrev.file': '{name} (revision {rev})',
  'tabs.fromrev.done': '{name} is a project of its own, not saved yet. Save asks for a name and a place; the file in Documents stays as it is.',
  'tabs.fromrev.notmodel': 'Revision {rev} of {name} is not a model BimCraft opens. Nothing was opened.',
};
const s = lazyStrings();
for (const [k, v] of Object.entries(REVNEW_WORDS)) if (!has(k)) s[k] = v;

const base = (p) => String(p).split('/').pop();
const text = (b, n) => new TextDecoder().decode(b.subarray(0, n));
const isIfcStep = (b) => { const h = text(b, 262144); return /^\uFEFF?\s*ISO-10303-21/.test(h) && /FILE_SCHEMA\s*\(\s*\(\s*'IFC/i.test(h); };

export async function revisionModel(bytes, path, name) {
  const file = (data, ext) => new File([data], name + ext);
  if (isIfcStep(bytes)) return file(bytes, '.ifc');
  if (/\.ifczip$/i.test(path)) {
    try {
      const { unpackIfcZip } = await import('./ifc-pack.js');
      const u = await unpackIfcZip(bytes);
      if (/\.ifcxml$/i.test(u.name)) return file(u.data, '.ifcxml');
      return isIfcStep(u.data) ? file(u.data, '.ifc') : null;
    } catch (e) { return null; }
  }
  return /^\uFEFF?\s*\{/.test(text(bytes, 64)) && /"ifcJSON"/i.test(text(bytes, 65536)) ? file(bytes, '.json') : null;
}

export function installBimDocuments({ stage, el, t, print, focusCommandLine, fileHost, kinds, openFile, currentFile, getRef, setRef, afterCheckin, saveBlob, facts, tabs, guard }) {
  let panel = null;
  async function fromRevision(rec, r, H) {
    const st = H.st;
    const refuse = (why) => { st.notice = ''; st.error = why; print(why); };
    const why = tabs.blocked();
    if (why) { refuse(why); H.render(); return; }
    let file = null;
    await H.run(async () => {
      let bytes = null;
      try { bytes = await readRevision(st.fsx, rec.id, r.sha); } catch (e) { console.warn(e); }
      if (!bytes) { refuse(tr('rev.err.read', { rev: r.rev })); return; }
      const name = tr('tabs.fromrev.file', { name: base(rec.path).replace(/\.[^.]+$/, ''), rev: r.rev }).replace(/[\\/:*?"<>|]+/g, '-');
      file = await revisionModel(bytes, rec.path, name);
      if (!file) refuse(tr('tabs.fromrev.notmodel', { name: rec.path, rev: r.rev }));
      else st.error = '';
    });
    if (!file) return;
    panel.close();
    await guard(() => tabs.openUnsaved(file));
  }
  const app = {
    kinds,
    saveBlob,
    facts,
    factKinds: facts ? kinds : [],
    async open(rec, bytes, folder) {
      await openFile(new File([bytes], base(rec.path)));
      setRef({ id: rec.id, path: rec.path, folder });
    },
    openRef: () => { const r = getRef(); return r ? { id: r.id, folder: r.folder } : null; },
    current: (rec) => currentFile(rec),
    afterCheckin: (rec) => afterCheckin?.(rec),
    revActions: (rec, r, H) => H.btn(tr('tabs.fromrev'), () => fromRevision(rec, r, H), 'btn-line', { vaultRevNew: r.rev }),
  };
  Object.defineProperty(app, 'cloud', { get: () => (typeof window !== 'undefined' && window.ccVaultCloud) || null, configurable: true });
  panel = createVaultPanel({ stage, el, t, print, focusCommandLine, fileHost, app });
  return panel;
}
