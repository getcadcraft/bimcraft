---
title: Walk games
summary: Play Find the keys or Tag inside your building while you walk through it, with computer-run characters, a score board and, in a shared session, the other people. Write your own game in about 30 lines.
section: tasks
order: 32
keywords: game, games, play, walk games, find the keys, tag, capture the flag, characters, npc, score, score board, clock, multiplayer, add-on, script, api.walk
---

## What you'll do

Set up a game inside a building model and play it on foot, alone or with the others in a [shared session](topic:work-live). Computer-run characters walk the rooms, go through the doors and play too.

## Play

1. Add the add-on: in {{ui:Settings}} › {{ui:Add-ons}}, turn on **Walk games**. It is off until you add it.
2. Open a model that has rooms (closed walls with doors) and click {{ui:Walk}}. Click the floor to stand there.
3. Click {{ui:Games}} on the Walk bar and {{ui:Start}} a game. The score board and clock are at the top right of the view; on a phone they are one line.
4. {{ui:Games}} › {{ui:End game}} stops it. Ending Walk or closing the model ends it too.

**Find the keys.** Keys lie in the rooms. Walk onto a key to take it. Two or three characters collect too. After three minutes, or when the last key is gone, the most keys win.

**Tag.** The red character is "it" and chases. Caught, you stand still for five seconds and lose a point. Touch one of the characters who run away for a point. Two minutes.

## Playing together

In a session the **host** starts and ends games, and the host's window runs the characters and the scoring. Everyone sees the same characters, keys, score board and clock. A person who joins while a game runs sees it as soon as they start {{ui:Walk}}, and can join in. When two people reach the same key, the host decides who was first. If the host leaves or stops walking, the game ends for everyone with the score board as it stood.

Everyone needs the add-on turned on, in the same version.

## Write your own

A game is a few lines of an add-on. This whole third game, **Reach the flag**, puts a flag in the room farthest from you; a character walks a round in the way; the first person on the flag wins.

```js
// SPDX-License-Identifier: Apache-2.0
export function activate(api) {
  api.walk.game({
    id: 'reach-the-flag',
    name: 'Reach the flag',
    howToPlay: 'First to the flag in the farthest room wins.',
    setup(walk) {
      const me = walk.walkers()[0];
      const rooms = walk.places.rooms().filter((r) => r.point);
      const far = (r) => walk.places.way(me.at, r.point).length;
      rooms.sort((a, b) => far(b) - far(a));
      walk.things.put({ shape: 'flag', color: '#e11d48', at: rooms[0].point });
      const round = [rooms[1] || rooms[0], rooms[2] || rooms[0]].map((r) => r.point);
      walk.characters.add({ name: 'Guard', speed: 800, at: round[0], behavior: 'round', settings: { points: round } });
      walk.clock.up();
    },
    onEvent(event, walk) {
      if (event.type !== 'near' || !event.thing || event.who.kind !== 'walker') return;
      walk.board.add(event.who.id, 1);
      walk.end(event.who.name + ' reached the flag!');
    },
  });
}
```

The add-on is that file, saved as `main.js`, and this `addon.json`:

```json
{ "id": "reach-the-flag", "name": "Reach the flag", "version": "0.1.0", "apps": ["bimcraft"], "api": "1.9",
  "license": "Apache-2.0", "entry": "./main.js", "permissions": ["walk", "live"] }
```

To try it, use [developer mode](topic:addon-api#developer-mode-try-an-add-on-cadcraft-has-not-signed):

1. In {{ui:Settings}} › {{ui:Add-ons}}, under **Developer mode**, tick **Also load add-ons that CadCraft has not signed**, and reload BimCraft.
2. Open the browser's console on BimCraft's page. Put the two files in between the marks below and run it.

```js
const manifest = { /* the addon.json above */ };
const main = `
  // main.js above
`;
await ccAddons.installPackage({ manifest, files: { 'addon.json': JSON.stringify(manifest), 'main.js': main } });
```

3. Reload BimCraft, then turn on **Reach the flag** in {{ui:Settings}} › {{ui:Add-ons}}. It is listed with the word "unsigned".
4. Start {{ui:Walk}}, click {{ui:Games}} and {{ui:Start}} **Reach the flag**.

An unsigned add-on has the page's full access to your models and files. Run only code you wrote or trust, and untick developer mode when you are done. The permission `live` shares the game in a session; without it each person plays their own. All the calls are listed in [Write an add-on for BimCraft](topic:addon-api#walk-games).

## Limits

- One level. Characters stay on the level where the game started; walking to another level for a few seconds ends the game.
- At most 8 characters and 40 things. A character is about as wide as a person, goes round furniture and stops in front of people.
- Characters open the doors they come to; a locked door does not stop them.
- The games are for fun. Each person's window says what its own walker reached, so someone who alters their copy of the app can change a score.
