---
title: Write a regulation pack and test it
summary: A regulation pack is one JSON file of numbers and clause numbers. Write one for your place, load it in BimCraft to see the checks, and send it to the Library.
section: tasks
order: 177
keywords: regulation pack, write a pack, pack file, json, rules, stair pitch, escape travel distance, door width, threshold, ramp gradient, unchecked, reviewed, submit, library, building regulations, UK, England, Wales, Scotland, Northern Ireland
---

## What you'll do

Write a pack for the building rules of a place and check a model against it. A pack holds numbers, units, clause numbers and short labels in your own words. It never holds the standard's text or any code. BimCraft is a guide only: the registered professional and the local authority decide.

## The file

A pack is one JSON file with these parts.

- **Who and where:** `format` (always `cadcraft-regulation-pack`), `version` (always `1`), `id` (2 to 48 lowercase letters, digits and dashes), `name`, `jurisdiction` (`country` as a two-letter code such as `GB`, `level` as `country`, `state`, `county` or `city`, `region`, `name`), `base` (the id of a pack this one builds on, or `null`), `edition`, `in_force`.
- **How far to trust it:** `review` (`state` is `unchecked`, `draft` or `reviewed`, with a `note`), `authority`, and `source` (`name`, an `https` `url`, the document's `date`, and the day you read it as `checked`).
- **The rules:** a list. Each rule has an `id`, an `op` (`<=`, `>=` or `between`), a `unit` (`mm`, `pct`, `m2`, `count`, `r`, `u`, `ratio` or `deg`), a `value` (or `min` and `max` for `between`), a `label`, a `clause` and a `note`.
- **Optional:** `criteria` (climate values), `tables` (lookup tables), `price` and `maker`, `release` (version and changelog), and sections for the approval process and what to hand in.

A rule BimCraft knows keeps its own operator and unit; a pack that writes another is refused, with the reason.

## Rules for stairs, escape and access

- `stair.pitch.max`: the steepest pitch of a flight, in degrees. A rise of 220 mm with a going of 220 mm is 45 degrees.
- `stair.rise2going.range`: twice the rise plus the going, as a range in millimeters (`between`).
- `stair.headroom.min`: the least clear height over the steps, up to the floors and ceilings above, in millimeters.
- `stair.landing.length.min`: the shortest side of a stair's landing, in millimeters. Write `"applies": "stair"` on this rule and the two below.
- `stair.flight.risers.max` (unit `count`) and `stair.flight.rise.max` (unit `mm`): the most risers, or the greatest height, in one flight.
- `fire.travel.route.max`: from the farthest corner of each room, the distance out through doors and rooms to an exit, in millimeters. `fire.travel.direct.max` is the straight line instead. An exit is an exterior door or the foot of a stair on the same story. BimCraft cannot tell whether a stair is protected or whether escape is in one direction or two, so the pack's one limit applies; furniture and non-convex rooms are not seen.
- `access.door.width.min`: the clear width of every door, estimated as the leaf less 51 mm.
- `access.threshold.max`: a door's threshold height. A sill over 600 mm is read as a door on an upper floor and is not checked.
- `access.ramp.gradient.max`: the steepest ramp gradient in percent. 1 in 12 is 8.33.
- `room.occupant.area.min` (in the lab): the smallest floor area per person, in square meters (`m2`, `>=`, `"applies": "room"`). It is not a finding of the regulations check: the [Occupancy table](topic:people-in-the-building#occupancy) uses it.

In the lab, a click on a door or ramp row in the {{ui:Building regulations}} schedule brings the plan to it.

## Figures a new railing or ramp starts from

A pack that carries these rules also sets where a new Railing or Ramp starts. Nothing placed changes; only the next one you draw.

- `guard.height.min` (mm): a new guard starts at this height. With several packs ticked, the highest wins.
- `guard.opening.max` (mm): the largest sphere that may pass through a guard. A new guard's baluster gap is the built-in gap or this figure, whichever is smaller. The figure is the same number as the gap only for upright balusters; it says nothing about other infills.
- `access.ramp.gradient.max` (percent): a new wheelchair ramp starts at this gradient; the slope field shows it as 1 in 12 for 8.33 percent and 1 in 20 for 5 percent. With several packs ticked, the flattest wins.
- `access.ramp.landing.min` (mm): the least landing length. The longest wins.
- `access.ramp.width.min` (mm): the least ramp width. The widest wins.

A figure the pack does not carry is simply left at the built-in start.

The other rule ids (stairs, guards, rooms, egress, electrical, foundations, framing, energy) are listed with their units in the pack guide on the site and in `lib/regs.js` of the add-on.

## Steps

1. Open Settings, then Add-ons, and switch on {{ui:Building regulations}}.
2. Write your pack. Give every rule a clause and fill in `source` with the document you read and the day you read it.
3. Open Settings, then BimCraft, then {{ui:Building regulations}}. Under {{ui:Upload a regulations file}} choose your `.json` (at most 256 KB). If it is refused, the message lists each reason.
4. The pack is listed as {{ui:Your pack}} under its country and ticked. It stays on this computer.
5. Open a model. In the {{ui:Regulations}} tab tick the pack for the drawing.
6. Look at {{ui:Building regulations}} in Schedules and at the Problems panel: each failed rule names the pack and the clause.
7. Test with a model that should fail each rule (a steep stair, a narrow door) and one that should pass.

## Unchecked, draft and reviewed

- **Unchecked:** entered from the published document and not confirmed by anyone who knows the local rules. Everything you write starts here.
- **Draft:** entered from the published code, waiting for a professional's review.
- **Reviewed:** a professional has checked every number against the document.

Your own pack is always shown as {{ui:Your pack}}, whatever its `review` says, and a pack is only as trusted as the weakest pack it builds on.

## Send it to the Library

Make the pack a Library item (a JSON file with `kind` `regulation`, `category` `regulations/building` and your pack as `regulation`), then upload it as a finished library item on the Library's upload page, with a license and your source link. A person the Library does not yet trust goes to review and staff publish it. There is not yet a rule for who is listed as the reference pack for a country, so a staff member decides each one. The written guide, with every field and each rule kind, is on the site: the page "How to write a regulation pack".

## Common mistakes

- **"a built-in pack already has the id".** Pick an id of your own; built-in and Library pack ids cannot be reused.
- **"this rule uses >=".** A known rule keeps its own operator: a minimum stays a minimum.
- **The stair rule shows "not checked".** The stair has no rise or going worked out yet.
- **An upper room shows "not checked" for escape distance.** There is no exit on its story; the arrival of a stair from below is not read.

## Next

- [Local requirements as regulation packs](topic:local-requirements)
- [The permit package and the authority's supporting documents](topic:permit-package)
