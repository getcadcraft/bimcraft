/* SPDX-License-Identifier: Apache-2.0 */
/**
 * embed-edit-words.js (MW.1673): the words of the editing frame. The English stands here until the keys are in lang/en.json (a translation
 * run holds the language files; a translator note stands beside each); `tw` takes the language file's string as soon as it has one. DOM-free.
 */
import { t, has, fill } from './i18n.js';

export const EMBED_EDIT_WORDS = {
  // translator: the line in the editing frame when the person tries to open a file of their own and the web page around it has not allowed that
  'embed.edit.no_open': 'This page does not allow opening another file here.',
  // translator: the line when a question (a length unit, unsaved changes) was answered with Cancel, so the model was not opened
  'embed.err.refused': 'The model was not opened.',
  // translator: the answer when the web page asks for editing but the frame was set up to look only
  'embed.err.look_only': 'This frame is for looking only.',
  // translator: the answer when the web page confirms a save that was never sent; {n} is the number of the save
  'embed.err.no_save': 'There is no save number {n} waiting.',
  // translator: shown after Save when the web page around the frame did not take the file; the model keeps its unsaved changes
  'embed.save.not_taken': 'The page did not take the file. It is still not saved.',
  // translator: shown when the model was changed again while the web page was still taking the saved copy
  'embed.save.edited': 'The page has the model as it was when you pressed Save. Later changes are not saved yet.',
};

/** The string for `key`: the language file's once it has one, else the English above. */
export function tw(key, vars) {
  if (has(key)) return t(key, vars);
  const s = EMBED_EDIT_WORDS[key];
  return s === undefined ? t(key, vars) : fill(s, vars);
}
