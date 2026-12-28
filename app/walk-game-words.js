/* SPDX-License-Identifier: Apache-2.0 */
/**
 * walk-game-words.js (MW.1684): the words of Walk games. The English stands here until the keys are in lang/en.json (a translator
 * note stands beside each); `gw` takes the language file's string as soon as it has one. DOM-free.
 */
import { t, has, fill } from './i18n.js';

export const GAME_WORDS = {
  // translator: button on the Walk bar; opens the list of games you can play while walking through the building
  'walk.games': 'Games',
  // translator: button that begins the chosen game
  'walk.games.start': 'Start',
  // translator: button that stops the running game
  'walk.games.end': 'End game',
  // translator: shown to people who joined a shared session, under the list of games; "host" is the person who opened the session
  'walk.games.hostonly': 'The host of the session starts games.',
  // translator: shown when a game cannot start because the level has no rooms
  'walk.games.norooms': 'This game needs rooms. Draw closed walls on this level first, then start Walk there.',
  // translator: shown when a game cannot start; "{why}" is an error message
  'walk.games.failed': 'The game could not start: {why}',
  // translator: the name of your own row on a game's score board, when you play alone
  'walk.games.you': 'You',
  // translator: heading over a game's result
  'walk.games.over': 'Game over',
  // translator: the result of a game; "{name}" won with "{n}" points
  'walk.games.wins': '{name} wins with {n}.',
  // translator: the result when several players have the most points; "{names}" is a list of names
  'walk.games.draw': 'A draw between {names}, with {n}.',
  // translator: the result when the host of the session left or stopped walking
  'walk.games.left': 'The host left. The game is over.',
  // translator: the result when the game was stopped before its end
  'walk.games.stopped': 'The game was stopped.',
  // translator: label of the close button (a cross) on the finished score board
  'walk.games.close': 'Close the score board',
  // translator: beside the score board when your walker is held still for some seconds by a game
  'walk.games.frozen': 'Held still: {n} s',
};

export const gw = (key, vars = {}) => (has(key) || !(key in GAME_WORDS) ? t(key, vars) : fill(GAME_WORDS[key], vars));
