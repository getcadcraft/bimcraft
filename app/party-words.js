/* SPDX-License-Identifier: Apache-2.0 */
/**
 * party-words.js (MW.1639): the words of private notes and the copy for a party. The English stands here until the keys are in
 * lang/en.json (a translator note stands beside each); `tw` takes the language file's string as soon as it has one. DOM-free.
 */
import { t, has, fill } from './i18n.js';

export const PARTY_WORDS = {
  // translator: label of a choice in the Responsibilities window: which party of the list the person at this computer works for
  'party.mine': 'This computer works for',
  // translator: the choice when no party has been picked
  'party.mine.none': '(not set)',
  // translator: tooltip of "This computer works for"
  'party.mine.title': 'Kept on this computer for this project, never in the file. A note you mark private is private to this party.',
  // translator: line in Project information; {name} is a party such as Architect
  'party.mine.line': 'This computer works for: {name}',
  // translator: label of a tick on a note: only the person's own party is meant to read it
  'party.private': 'Private to my firm',
  // translator: beside a lock icon on a private note; {name} is a party
  'party.lock': 'Private to {name}',
  // translator: why a private note of another party cannot be edited; {name} is that party
  'party.readonly': 'This note is private to {name}. It is in the file you hold, shown read only.',
  // translator: title of the small window that asks which party this computer works for
  'party.ask.title': 'Which party do you work for?',
  'party.ask.ok': 'Use this party',
  // translator: said when a note cannot be marked private because the project has no parties yet
  'party.ask.none': 'Add the parties first: File › Responsibilities.',
  // translator: tick beside the plan: private notes are not drawn on the screen
  'party.hide': 'Hide private notes',
  // translator: tick beside the plan: the person's own private notes go on printed sheets and PDF
  'party.print': 'Print my private notes',
  'party.print.title': 'Off: private notes are left off every print and PDF. Another party’s private notes are never printed.',
  // translator: File menu entry: save a new file that holds only what another party may see
  'party.copy.open': 'Save a copy for a party…',
  'party.copy.open.title': 'Save a new file without the private notes and date schedules that are not for that party. The open model is not changed.',
  'party.copy.title': 'Save a copy for a party',
  // translator: label of the choice of who receives a file
  'party.copy.for': 'For party',
  // translator: the choice that leaves nothing out
  'party.copy.everything': '(everything, as today)',
  'party.copy.nothing': 'Nothing is left out: this party may see everything in the file.',
  'party.copy.left': 'Left out of the copy:',
  // translator: {n} is a number of notes
  'party.copy.notes': 'Notes private to another party: {n}',
  'party.copy.sets': 'Sheet note sets private to another party: {n}',
  'party.copy.dates': 'Date schedules not made for this party: {n}',
  'party.copy.kept': 'Earlier model copies kept with issues, emptied: {n}',
  'party.copy.warn': 'This is a rule for what is handed over, not a lock: your own file still holds everything. Deliverables and responsibilities stay whole.',
  // translator: label of the choice between file forms
  'party.copy.form': 'Form',
  'party.copy.save': 'Save the copy',
  // translator: {file} is a file name, {name} a party
  'party.copy.done': 'Saved {file}, the copy for {name}.',
  'party.copy.noparty': 'Add the parties first: File › Responsibilities.',
  // translator: said after issue files are saved without what another party may not see; {issues} and {comments} are numbers
  'party.bcf.left': 'Left out: private issues {issues}, private comments {comments}.',
  // translator: added to the message when a live session starts
  'party.live.note': 'Private notes stay on this computer.',
  // translator: tick in the date schedules view, used when this computer hosts a live session
  'party.live.guestdates': 'In a live session, guests see only the date schedules made for all parties',
  // translator: tick on an issue's comment
  'party.comment': 'Private comment',
  'party.issue': 'Private issue',
};

export const tw = (key, vars = {}) => (has(key) || !(key in PARTY_WORDS) ? t(key, vars) : fill(PARTY_WORDS[key], vars));
