/* SPDX-License-Identifier: Apache-2.0 */
/**
 * share-words.js (MW.1680): the words of the link that holds the model. The English stands here until the keys are in lang/en.json (a
 * translation run holds the language files); importing this module lays it into the page's catalog for every key the catalog lacks.
 */
import { has, lazyStrings } from './i18n.js';

export const SHARE_WORDS = {
  // translator: command and button that makes a web address holding the whole model
  'share.command': 'Copy a link with the model',
  'input.cmd.file.share-link': 'Copy a link with the model',
  // translator: tooltip of that button
  'share.command.title': 'A link that holds the model itself and opens it to look at. Nothing is uploaded.',
  // translator: title of the window that shows the link
  'share.title': 'Copy a link with the model',
  'share.lede': 'The model is packed into the link itself. Nothing is uploaded: what follows # in an address is never sent to a server. Anyone who has the link can see the model.',
  // translator: tick box, on by default
  'share.strip': 'Leave out what a viewer does not need',
  'share.strip.title': 'Tool steps and earlier copies kept in the file, private notes, types and materials nothing uses, and large pictures. The model on screen is not changed.',
  'share.strip.off': 'Nothing is left out: the link holds the file as Save writes it, private notes and kept copies included.',
  // translator: the line that lists what was left out; {list} is a list of counted things
  'share.left': 'Left out: {list}.',
  'share.left.none': 'Nothing needed leaving out.',
  // translator: parts of that list; {n} is a count
  'share.left.steps': 'tool steps: {n}',
  'share.left.copies': 'earlier model copies: {n}',
  'share.left.notes': 'private notes: {n}',
  'share.left.types': 'unused types: {n}',
  'share.left.materials': 'unused materials: {n}',
  'share.left.pictures': 'large pictures: {n}',
  'share.packing': 'Packing the model…',
  // translator: {n} is a number of characters, already formatted
  'share.length': 'The link is {n} characters long.',
  'share.class.everywhere': 'Up to {max} characters: works everywhere.',
  'share.class.browsers': 'Up to {max} characters: works in browsers; some chat and mail programs cut it.',
  'share.class.paste': 'Over {max} characters: for browsers only, pasted by hand.',
  // translator: refusal; {n} and {max} are numbers of characters
  'share.over': 'No link was made: it would be {n} characters, over the limit of {max}. Put the model file on a server and use a frame that points at the file instead (Help: Show a model in a web page).',
  // translator: refusal; {mb} and {max} are sizes in megabytes
  'share.too_big': 'No link was made: the model is {mb} MB, over the limit of {max} MB for a link. Put the model file on a server and use a frame that points at the file instead (Help: Show a model in a web page).',
  'share.copy_link': 'Copy link',
  'share.copy_snippet': 'Copy snippet',
  'share.link': 'Link',
  'share.copied.link': 'Link copied.',
  'share.copied.snippet': 'Snippet copied.',
  'share.copy_failed': 'The browser did not let the page copy. The text is selected: press Ctrl+C.',
  'share.close': 'Close',
  'share.failed': 'The link could not be made: {error}',
  // translator: button in the look-only view of a model that came in a link
  'share.save_copy': 'Save a copy',
  'share.saved': 'Saved {file}.',
  // translator: the link was cut off; {have} and {need} are numbers of characters
  'share.err.cut': 'This link is incomplete: {have} of {need} characters.',
  'share.err.cut_start': 'This link is incomplete.',
  'share.err.version': 'This link was made by a newer BimCraft and cannot be read here.',
  'share.err.toobig': 'This link holds a model that is too large to open.',
  'share.err.bad': 'This link is damaged and cannot be read.',
  // translator: button under that message
  'share.empty': 'Show the empty view',
};

export function seedShareWords() {
  const s = lazyStrings();
  for (const k of Object.keys(SHARE_WORDS)) if (!has(k)) s[k] = SHARE_WORDS[k];
}
seedShareWords();
