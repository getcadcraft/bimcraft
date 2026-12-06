---
title: Local requirements as regulation packs
summary: A regulation pack can hold more than rules: the approval process, the submission format, the drawings to hand in, drawing conventions and standard notes of a place.
section: tasks
order: 79
keywords: regulation pack, approval process, submission format, drawing conventions, standard notes, general notes, text height, line weight, north point, local requirements, municipality, country, pack format
---

## What you'll do

Find out what your place asks for, and have BimCraft use it: the steps to get a permit, what to hand in and in what format, how drawings are to look, and the standard notes to put on them. One pack holds it, next to the building rules, and you choose it once.

A pack is a guide. The authority and the registered professional decide what is required. Every pack says how far it can be trusted: **unchecked** (nobody confirmed it), **draft** (written from published pages, not yet reviewed by a professional) or **reviewed**. A made-up teaching pack says MADE-UP everywhere.

## Steps

1. Add the Building regulations add-on and open {{ui:Settings}} › {{ui:Building regulations}}.
2. Tick the pack for your place. Open it: {{ui:Also holds}} lists what it carries.
3. In the permit package choose its list: the steps, the format and the drawings to hand in appear. See [The permit package](topic:permit-package).
4. In a sheet, {{ui:Standard notes}} places the pack's notes. See [Sheets](topic:sheets).
5. In {{ui:Annotation sizes}}, {{ui:Use a regulation pack's sizes}} takes the pack's text heights. See [Draw at full size, annotate by scale](topic:annotation-sizes).

## What a pack can hold

- **Approval process:** the steps in order, who does each, what is handed in, the documents. A fee or a time frame appears only with the page it was read from and the date it was read.
- **Submission format:** sheet sizes, orientation, file formats, copies, file names, title block fields, and the drawings (with scales) and papers a submission needs. A missing item is a note in Problems, never a stop.
- **Drawing conventions:** text heights on paper, line weights, a pen table, and marks such as a north point or a scale bar. Some are checked as rules.
- **Standard notes:** notes by discipline, in the pack's own words, each with its clause.

## Good to know

- A city pack builds on its country's pack: its own steps, drawings and notes win, the country's stay.
- Anything not read from an official page is marked as a sample or unverified in the pack and where it is shown.
- You can write a pack for your place and add it in {{ui:Upload a regulations file}}; it is always shown as yours, never as reviewed.

## UK packs

There is one pack for each nation of the United Kingdom, all marked **unchecked** and written from the published documents:

- **England:** Building Regulations (stairs, doors, ramps and escape distance), and a second pack for the planning application's national information requirements.
- **Wales:** Building Regulations (stairs, doors, ramps and escape distance).
- **Scotland:** Building Standards (stairs, doors and ramps, domestic).
- **Northern Ireland:** Building Regulations (stairs, doors, ramps and escape distance).

Tick the nation you build in under {{ui:Building regulations}}. The planning pack lists what an application needs to hold; it has no rules, so nothing is checked against it.

## Write your own pack

A pack is one JSON file: who and where it is for, how far to trust it (`review`), the document it was read from (`source`, with its web address and the day you read it), and a list of rules. Each rule has an `id`, an operator (`<=`, `>=` or `between`), a unit, a value, a label and the clause it comes from. A rule BimCraft knows keeps its own operator and unit, and a pack that writes another is refused with the reason. A pack never holds a standard's text.

1. Write the file, with a clause on every rule.
2. In {{ui:Settings}} › {{ui:Building regulations}}, choose it under {{ui:Upload a regulations file}}. If it is refused, the message lists every reason.
3. It appears as {{ui:Your pack}}; tick it, open a model and read the checks in the Problems panel.

Every field, each rule kind with an example, and how to send a pack to the Library are in [Write a regulation pack and test it](topic:write-a-regulation-pack).
