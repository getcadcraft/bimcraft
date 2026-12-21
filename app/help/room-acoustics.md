---
title: Check a room's reverberation and listen to it
summary: Reverberation time by octave band for each room (Sabine and Eyring) from its size and finishes, a target of your own, and a voice, a clap or music played through a computed impulse response of the room.
section: tasks
order: 61
keywords: acoustic panel schedule, mounting, air gap, absorber, baffle, ceiling panel, test report, acoustics, ray tracing, traced, room shape, l-shaped room, c80, d50, edt, reverberation, reverb time, rt60, sabine, eyring, absorption, echo, sound, listen, impulse response, speech, classroom, office, carpet, ceiling tile, noise
---

The {{ui:Room acoustics}} section of the left panel works out how long sound lingers in each room. It reads each room's floor area, height, walls, doors and windows from the open IFC model. Nothing in the model is changed.

## Choose the finishes

Where the model says what is on a surface, the room reads it: the inside layer of each wall's type (gypsum, plaster, brick, concrete and block are known), the floor's kind (wood or concrete) and whether a ceiling is tiled. The label beside each choice says whether it is from the model, a default, or your pick; pick a different finish to override it. Anything the model does not say stays at the default. The coefficients are **typical published values**; replace them with a product's test data when you have it. Type a **target** (the longest mid-frequency reverberation you want) and any room over it is a warning, with the absorption that would bring it down.

## Read the table

Reverberation is given for 125 Hz to 4 kHz. Sabine suits live rooms and Eyring dead ones; the line marked *Used* takes Eyring where the average absorption is over 0.2. The air's absorption is included (it shortens the high bands in big rooms). It is a statistical model: it assumes sound spreads evenly, so long or flat rooms and very small rooms are a rough guide, and furniture, people and open doors are not counted.

## Listen

{{ui:Play it in this room}} plays a voice (made here), a clap, plucked notes or **your own sound file** (it stays on your computer) through an impulse response computed for the room: the direct sound, the first reflections of a box that size, and a tail that dies away at the room's own reverberation time in each band. {{ui:Play it dry}} plays the same sound at the same level without the room. You can save the impulse response or the sound in the room as WAV files. It sounds like a room of that size and finish, not like any real room.

## People and furniture

Type the number of **people in this room** to add their absorption. Furniture the model holds (sofas, beds, chairs, tables, wardrobes, found by name) adds its own. The figures are rough planning values, rounded; replace them with measurements for a room that matters.

## Source and listener

Under {{ui:Source and listener}}, press {{ui:Place the source}} or {{ui:Place the listener}} and click the room's plan. The sound you play is then heard from there: the direct sound arrives after the distance, and the reverberant part is at the level for that distance. Clear both to go back to the distance box.

## Trace the room in its real shape

Under {{ui:Traced in the room's real shape}}, press {{ui:Trace this room}}. BimCraft builds a closed model of the room from its outline on the plan, the finish of each wall it stands along, and its doors and windows where they are, then traces rays from the source to the listener you placed (or two points across the room). An L-shaped or many-sided room keeps its shape here, where the table above treats every room as one even space.

The table gives T30, EDT, C80 and D50 for each octave band, with two rows to compare: Sabine and Eyring on exactly the same surfaces, and the room's own figure with people and furniture. When the floor and ceiling absorb much more than the walls, the traced time is longer than Sabine and Eyring, because sound keeps traveling between the hard walls; Fitzroy and Arau-Puchades below show the same.

{{ui:Leave out corners closer than (mm)}} simplifies the model: a corner closer than that to the line of its neighbors, such as a shallow reveal or a pilaster, is left out, and a note says how much floor that changed. Use 0 to keep every corner. A source or listener placed on or past a wall is moved just inside the room, and a note says so.

Tracing is a design aid; results are predictions, not measurements. It is not valid below the frequency the room-modes line gives, it does not model sound bending round corners, and it assumes 10 % scattering on every surface. People and furniture are not in the traced model.

## Uneven absorption and room modes

Under {{ui:Uneven absorption (box room)}}, type the room as a box and pick its floor, ceiling and wall finishes. The table adds Fitzroy and Arau-Puchades to Sabine and Eyring: they treat the three pairs of opposite surfaces separately, so a carpeted room with a hard ceiling is not read too short. When the pairs differ a lot, a note says which to trust. Below the table, **Room modes** lists the lowest standing waves of the box and the frequency under which the room has separate modes instead of an even sound field. These are predictions for a box room, a design aid and not a measurement.

## Acoustic panels and how they are mounted

An absorption figure holds only for the way the panel was mounted when it was measured: a panel rated over a 200 mm air gap absorbs much less glued straight onto the wall. So each panel here keeps how it was rated and how it will be mounted, side by side.

Open {{ui:Acoustic panels}} under a room's finishes and choose {{ui:Add panel}}. Type a name, say whether it is on a wall, on the ceiling or free-standing or hung, and its area in your display unit. Then give the six absorption figures (octave bands 125 Hz to 4 kHz) from the data sheet or test report, or pick a finish from the list to use its figures. Set the {{ui:Rated mounting}} (straight on the surface, over an air gap, hung, or not stated, with the distance in millimeters or inches for a gap or hung) and the {{ui:Built mounting}} the same way, and write the document or report the figures come from in {{ui:Source of the figures}}. {{ui:Edit}} and {{ui:Remove}} are on each row. A panel with no figures and no finish stays in the list and adds nothing to the room.

A panel adds its absorption (area times the figure, band by band) to the room. It does not take area away from the finish under it, so a large panel on a wall slightly overcounts. The figures are not corrected for another mounting: if the two mountings differ the panel is still counted with the figures you typed, and the check tells you so.

The {{ui:Check}} column reads Same, Differs or Not stated, as a word with a sign and never by color alone. Two gaps or two hanging distances count as the same when they are within 10 % or 5 mm of each other. The check compares what you typed; the app does not read or verify a test report. Each panel that differs is listed in Problems with its room and name, and one line counts the panels whose mounting is not stated.

Below the room table the {{ui:Panel schedule}} lists the panels of the whole building by level and room, with the six figures' mean for 250 Hz to 2 kHz (rounded to 0.05). {{ui:Save schedule (CSV)}} saves it as a file named after the model (`-acoustic-panels.csv`); a cell that would start like a formula is saved with a leading apostrophe. Panels are kept on this computer with the finishes, not in the model file.

## Units

Room areas, heights, volumes and distances are shown in the {{ui:Units}} you chose (square and cubic feet, inches, millimeters, centimeters or meters). The calculation itself stays in SI; only the display changes. Times (seconds), frequencies and levels are unchanged.
