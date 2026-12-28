---
title: Check a room's reverberation and listen to it
summary: Reverberation time by octave band for each room (Sabine and Eyring) from its size and finishes, a target of your own, and a voice, a clap or music played through a computed impulse response of the room.
section: tasks
order: 61
keywords: acoustic panel schedule, type readings, measured times, sound level meter, t30, mounting, air gap, absorber, baffle, ceiling panel, test report, acoustics, ray tracing, traced, room shape, l-shaped room, c80, d50, edt, reverberation, reverb time, rt60, sabine, eyring, absorption, echo, sound, listen, impulse response, speech, classroom, office, carpet, ceiling tile, noise
---

The {{ui:Room acoustics}} section of the left panel works out how long sound lingers in each room. It reads each room's floor area, height, walls, doors and windows from the open IFC model. The only thing it writes into the model is the readings you type yourself (see below).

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

## Readings typed by hand

If your sound meter gives reverberation times and not a recording, type them. Select the room, press {{ui:Compute the measures}}, and under {{ui:Type readings}} (below the box for a measured WAV file) give the time in seconds for each octave band, the date and a short note such as *before panels*, then press {{ui:Add}}. A band your meter did not give can stay empty. Each time must be a number above 0 and at most 30 seconds.

The table then has the row {{ui:T30 measured (typed)}} and a difference row (computed minus typed). A typed time is compared with the computed **T30**, the measure closest to the "RT60" most meters report. A difference of more than 5 % of the typed time (one just-noticeable difference) is marked with ⚠, as for a WAV file. A band you left empty shows a dash and no mark. With a WAV file loaded as well, both comparisons show.

A room can keep up to 30 sets, for example before and after adding panels. Choose the one to compare under {{ui:Readings compared}}; {{ui:Remove these readings}} takes the chosen one out. Adding and removing are each one step of {{ui:Undo}}. The readings are saved in the model when you save it as IFC, for that room only; to other programs they are an ordinary property of the project.

Only reverberation times are typed. Clarity, definition and early decay are not, and there are no readings for separate seats or positions: average your positions first.

## Between two rooms

How loud is speech from one room in the room next to it? Open {{ui:Between two rooms}} at the end of Room acoustics. Pick the room under {{ui:Talking in}} and the one under {{ui:Listening in}}; only rooms that share a wall are offered. The shared wall area comes from the model.

Say what the wall is made of under {{ui:Wall}}. With {{ui:Typed values}} you give the sound reduction R in dB for each octave band from 125 Hz to 4 kHz, from a test report or a supplier; you can also paste sixteen third-octave values, which are turned into the six bands (4 kHz from the 3150 Hz value alone). Or pick a material and a thickness: that estimates one solid panel by the mass law, up to half its critical frequency. Above that nothing is estimated, so type the missing bands; until every band has a value there is no overall figure. A wall of one layer of a listed material starts with that material; a wall built in layers, such as a stud partition, starts with typed values, because the mass law does not describe it. Walls of the same type and thickness share their values.

The listening room's absorption is the one from its finishes, panels, furniture and people above, so softer finishes there lower the level. If the shared wall has a door, tick {{ui:Count the door in this wall}}. The door has its own sound reduction, 20 dB to start with for a plain door; type 0 for an open door. The panel says when the door is the weak part. A window in the shared wall is not counted.

The voice is a standard male speech spectrum (IEC 60268-16) at 60 dB(A) for a normal voice and 66 dB(A) for a raised voice at 1 m (the vocal effort grades of ISO 9921), taken as the level in the talking room. Type the {{ui:Background level in the listening room (dB(A))}}. The words compare the speech with that level: more than 15 dB under it, hardly heard; more than 5 dB under it, heard but not understood; from there to 5 dB over it, understood in part; above that, heard and understood. These are rules of thumb and not a rating of any standard.

{{ui:All pairs}} lists every two rooms that share a wall, in the louder direction, the loudest first, and {{ui:Save CSV}} saves the list.

Limits: this is an estimate of the direct path through the wall. Sound also goes round a wall (through the floor, ceiling, facade, ducts and gaps), and none of that is estimated, so a built room is usually worse. Floors between levels are not covered. Whether a building meets a requirement is for an acoustic specialist to decide.

## Units

Room areas, heights, volumes and distances are shown in the {{ui:Units}} you chose (square and cubic feet, inches, millimeters, centimeters or meters). The calculation itself stays in SI; only the display changes. Times (seconds), frequencies and levels are unchanged.
