/* SPDX-License-Identifier: Apache-2.0 */
/**
 * walk-drive-words.js (MW.1600): the words of driving a vehicle in Walk. The English stands here until the keys are in
 * lang/en.json (a translator note stands beside each); `tw` takes the language file's string as soon as it has one. DOM-free.
 */
import { t, has, fill } from './i18n.js';

export const DRIVE_WORDS = {
  // translator: a hint over the 3D view in Walk; F is the key on the keyboard, "drive" is what it does with the vehicle in front
  'drive.hint': 'F: drive',
  // translator: the hint while sitting in a stopped vehicle; F is the key on the keyboard
  'drive.hint.out': 'F: get out',
  // translator: status line when a vehicle brakes because a person stands in its path
  'drive.someone': 'Someone is in the way',
  // translator: status line when you cannot get out of a vehicle because both sides are blocked
  'drive.noroom': 'There is no room to get out. Move the vehicle and try again.',
  // translator: status line when another person in the session is driving that vehicle; {name} is their name
  'drive.driven': 'Driven by {name}',
  // translator: question in a bar after Walk ends, when a vehicle was driven to another place
  'drive.ask': 'You moved a vehicle. Keep it where you left it?',
  // translator: button: the vehicle goes back to where it was in the model, nothing is changed
  'drive.putback': 'Put it back',
  // translator: button: the vehicle is moved in the model to where you left it (can be undone)
  'drive.keep': 'Keep it here',
  // translator: name of the undo step made by "Keep it here"
  'drive.kept': 'Move vehicle',
  // translator: status line when "Keep it here" cannot move an element of this kind or model
  'drive.cannotkeep': 'This vehicle cannot be moved in the model, so it was put back.',
};

export const tw = (key, vars = {}) => (has(key) || !(key in DRIVE_WORDS) ? t(key, vars) : fill(DRIVE_WORDS[key], vars));
