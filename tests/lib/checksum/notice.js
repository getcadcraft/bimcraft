/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English words of MW.1726, used until their keys are in the language files. */
/**
 * notice.js (MW.1726) — the page's side of checksum.js: the words, and check / stamp that stay off the page's back on a large file.
 * CANONICAL with checksum.js; apps hold byte copies under dev/checksum/ and import it as './checksum/notice.js'.
 */
import { t, has, fill } from '../i18n.js';
import { check, checkAsync, stampIfc, stampIfcAsync } from './checksum.js';

export const CHECKSUM_WORDS = {
  // translator: message after opening a file whose stored checksum does not fit its content. {name} is the file's name
  'checksum.changed': '{name} was changed or cut short after it was saved. It is opened as it is.',
  // translator: progress line while Save works on a very large file; {pct} is a whole number from 0 to 100
  'checksum.stamping': 'Adding the file checksum… {pct} %',
};
export const checksumWords = (key, vars = {}) => (has(key) ? t(key, vars) : fill(CHECKSUM_WORDS[key], vars));

const LARGE = 8 * 1024 * 1024;   // about a quarter of a second of hashing: above this the page is let draw in between

/** The message for a file that was changed since it was saved, else '' (a match, no checksum, or not a kind that has one). */
export async function changedNotice(bytes, name) {
  try {
    const r = bytes.length > LARGE ? await checkAsync(bytes) : check(bytes);
    return r.state === 'changed' ? checksumWords('checksum.changed', { name }) : '';
  } catch (e) { console.warn('checksum check:', e); return ''; }
}

/** IFC bytes with their checksum line, with a progress note (say(words)) on a large file. */
export async function stampedIfc(bytes, say = null) {
  if (bytes.length <= LARGE) return stampIfc(bytes);
  let shown = -1;
  return stampIfcAsync(bytes, (f) => { const pct = Math.floor(f * 100); if (pct !== shown) { shown = pct; say?.(checksumWords('checksum.stamping', { pct })); } });
}
