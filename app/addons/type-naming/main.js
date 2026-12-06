/* SPDX-License-Identifier: Apache-2.0 */
/**
 * main.js — Type naming rules (MW.33), a first-party BimCraft add-on: name types from rules, preview old → new, one undo step.
 * Engine in lib/engine.js (no DOM), the model reader and renamer in lib/model.js, the panel in panel.js.
 */
import { start } from './panel.js';

export function activate(api) { return start(api); }
