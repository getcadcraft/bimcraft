/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tabs-words.js (MW.1683): the words of project tabs and Side by side. The English stands here until the keys are in lang/en.json (a
 * translation run holds the language files); importing this module lays it into the page's catalog for every key the catalog lacks.
 */
import { has, lazyStrings } from './i18n.js';

export const TABS_WORDS = {
  // translator: menu commands for project tabs (several models open, each in a tab of its own)
  'input.cmd.file.new-tab': 'New tab',
  'input.cmd.file.open-tab': 'Open in a new tab',
  'input.cmd.file.duplicate-tab': 'Duplicate into a new tab',
  'input.cmd.view.side-by-side': 'Side by side',
  // translator: the accessible name of the strip of project tabs
  'tabs.strip': 'Project tabs',
  // translator: added to the name of a duplicate: "House copy", "House copy 2"
  'tabs.copy': 'copy',
  'tabs.close': 'Close {name}',
  'tabs.rename.hint': 'Double-click to rename, drag to reorder',
  'tabs.rename': 'Name of this tab',
  // translator: said by screen readers beside the dot of a tab
  'tabs.unsaved': 'not saved',
  'tabs.full': 'No new tab: {max} tabs are open, and each one holds a whole model in memory. Close a tab first.',
  'tabs.nomodel': 'Open or make a model first.',
  'tabs.dup.working': 'Copying {name} into a new tab…',
  'tabs.dup.done': '{name} is a copy of its own, not saved yet. Its undo list starts empty.',
  'tabs.shown': 'Tab {name}.',
  'tabs.session': 'This shared session belongs to the tab it was started in. Leave the session before changing tabs.',
  'tabs.askname': 'Name this copy',
  'tabs.askname.text': 'Save this tab to a file of its own.',
  'tabs.askname.label': 'File name',
  'tabs.askname.ok': 'Save',
  'tabs.already': '{name} is already open: this is its tab.',

  // Side by side
  'side.title': 'Side by side',
  'side.need': 'Side by side needs two tabs. Use Duplicate into a new tab, or Open in a new tab.',
  'side.pick': 'Show which two tabs side by side?',
  'side.left': 'Left',
  'side.right': 'Right',
  'side.ok': 'Show',
  'side.same': 'Choose two different tabs.',
  'side.3d': '3D',
  'side.plan': 'Plan',
  'side.level': 'Level',
  'side.link': 'Move both together',
  'side.diff': 'Show differences',
  'side.close': 'End side by side',
  'side.switch.title': 'Switch tabs?',
  'side.switch.text': 'The right side is only for looking. Switch to the tab {name}?',
  'side.switch.ok': 'Switch to this tab',
  'side.loading': 'Drawing both models…',
  // translator: {a} is the older tab, {b} the newer
  'side.summary': 'From {a} to {b}: {added} added, {removed} removed, {changed} changed, {same} the same.',
  'side.none': 'No differences.',
  'side.added': 'Added',
  'side.removed': 'Removed',
  'side.changed': 'Changed',
  'side.more': '…and {n} more',
  'side.words': 'Changes with no shape',
  'side.level.moved': 'Level {name}: height {before} → {after}',
  'side.level.renamed': 'Level {before} is now called {after}',
  'side.level.added': 'Level added: {name}',
  'side.level.removed': 'Level removed: {name}',
  'side.view.renamed': 'View renamed: {before} → {after}',
  'side.view.changed': 'View changed: {name}',
  'side.view.added': 'View added: {name}',
  'side.view.removed': 'View removed: {name}',
  'side.empty.level': 'This model has no such level.',
};

export function seedTabsWords() {
  const s = lazyStrings();
  for (const k of Object.keys(TABS_WORDS)) if (!has(k)) s[k] = TABS_WORDS[k];
}
seedTabsWords();
