---
title: Control panel checks: getting started
summary: Work out an enclosure's temperature rise, the level a safety function reaches, and a panel's short-circuit current rating. A calculation aid, not an approval.
section: start
order: 1
keywords: control panel, enclosure, temperature rise, IEC TR 60890, IEC 61439, performance level, ISO 13849, SIL, IEC 62061, safety function, SCCR, short-circuit current rating, UL 508A, panel, add-on
---

## What you'll do

1. Switch the add-on on in {{ui:Settings}} › {{ui:Add-ons}}, then open the **Control panel checks** tab. Press **Load the example** to see a worked case.
2. Pick one of the three checks, each in its own folding section.
3. Read the **Result**, then open the list of sources under it.
4. Press **Save the report** for a Markdown page, **Save as CSV** for a table, or **Save to a file** to come back to the check later.

## Enclosure temperature rise

Type the enclosure's height, width and depth in millimeters, how it stands (on its own or in a row, free or against a wall), the number of horizontal partitions, any openings, the ambient temperature and a limit. List the losses: a name, the loss in watts, how many, and, if the device runs below its rating, its rated and actual current (the loss is scaled by the square of the ratio). In CadCraft, **List the schematic's devices** starts the list from the cabinet devices of the open schematic.

The result is the rise at mid-height and at the top, and the temperature there. The factors k, c, d and x come from points a public handbook gives; if you hold the standard, type its values and yours are used. Over 11.5 square meters of surface, or 1.5 meters wide, the method does not apply: split the enclosure.

## Safety function

A safety function is its subsystems in series, for example sensor, logic and actuator. For ISO 13849-1, give each subsystem its category, channels, parts (B10D or MTTFD, diagnostic coverage) and common-cause score, and your duty cycle. For IEC 62061, give each subsystem's figures. The result is the achieved level and, for each subsystem, the figures that decided it. It also says what falls short of the level you ask for.

## Short-circuit current rating

List the parts of the power circuit in the feeder and in each branch with the rating marked on them. A part with no marked rating gets an assumed rating from a table. A current-limiting fuse or breaker ahead of a branch can lift the rating of the parts behind it. The panel is rated by its weakest part. Type the fault current available to see a pass or a fail.

## Sources and limits

Every figure taken from a standard is listed with its clause and the document it was read in, marked **not checked against the standard**. It is an aid, not an approval or a certificate.
