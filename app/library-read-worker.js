/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: worker plumbing; errors go back as they are, the page words them. */
/**
 * library-read-worker.js: one STEP, glTF or OBJ file read into a Library item off the page (MW.1626) by library-read.js.
 * Started by library-read-async.js; Stop on the card ends this worker.
 *   ← { ready: true }   → { bytes, kind, opts, lang }
 *   ← { stage, fraction } …   { out } | { error: { code, vars, message } }
 */
import { init } from './i18n.js';
import { readSolid } from './library-read.js';

self.onmessage = (e) => {
  const { bytes, kind, opts, lang } = e.data;
  let last = 0, was = '';
  const onStage = (stage, fraction) => {
    const now = Date.now();
    if (stage === was && now - last < 80) return;
    last = now; was = stage;
    self.postMessage({ stage, fraction });
  };
  try {
    if (lang) init(lang);
    self.postMessage({ out: readSolid(bytes, kind, { ...opts, onStage }) });
  } catch (err) {
    self.postMessage({ error: { code: err?.code || null, vars: err?.vars || null, message: String(err?.message || err) } });
  }
};
self.postMessage({ ready: true });
