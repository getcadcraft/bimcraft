---
title: Dome generator: spec packs, your own spec and the review file
summary: Pick a country's spec add-on to fill the cover, strength, steel and load factors (each value with its source), type the rules of a standard you hold as a spec of your own, read what Sweden's thin pack does and does not give, and save the review file an engineer can check line by line.
section: tasks
order: 11
keywords: dome, spec, spec pack, standard, code, your own spec, own spec, review file, engineer review, Sweden, EKS, Eurocode, United States, ACI, United Kingdom, Australia, India, load factor, temperature factor, shrinkage factor, wind table, cover, clause, source
---

## What you'll do

Let a spec fill the dome's governed figures (shell thickness, cover, strength, steel ratio and the load factors), or type the rules of a standard you hold yourself, then save the review file so an engineer can check the method behind every figure.

## Steps

1. Open the **Spec in force** list in the Dome tab. It offers **No spec** and one entry for each spec add-on that is switched on (United States, Europe, United Kingdom, Australia, India, Sweden). With no spec every governed figure is a starting figure of ours and says so.
2. Pick one. Each governed figure then reads from the pack and names where it came from: **from the spec**, **from your own entry** or **starting figure**. A figure you type over a minimum is kept and reported; one above it is kept without a word.
3. The pack's load factors fill **Factor on own weight**, **on snow**, **on wind**, **on earthquake**, **on a floor's typed load** and, new in 0.12.1, **Factor on temperature** and **Factor on shrinkage** for the shell analysis (Europe and the United Kingdom read 1.5 for temperature, the United States 1.2; where a pack says none, the factor stays 1).
4. Rules a pack could not turn into one number (laps, bends, hooks, the wind pattern) are shown as sentences with their clause; the bar layout reads a multiple of the bar diameter only where the code gives one.
5. To type your own, open **Your own spec**: name it, then give each rule its value, the standard, the clause and a note. Use **Save this spec as a file** to keep it or hand it on, and **Load a spec file** on another machine; a pack file loads as a starting point and its lines keep their own sources until you change one. Nothing is sent anywhere. Every line you typed is labeled "from your own spec: not read or checked by CadCraft".
6. Press **Save the review file (Markdown)**. It holds the add-on's own description of each calculation (method, source, assumptions, what it leaves out, the test that proves it) plus this dome's figures, with an empty sign-off table at the end.

## What you should see

- The spec's rule rows in words, with "not read: no value" where the pack has none.
- A check on **Problems** when a figure of yours breaks a spec minimum.
- A review file with a section for each calculation: quantities, membrane forces, bending, wind and earthquake, the shell analysis, buckling, cracking and creep, temperature, openings, bars, floors and ramps, and the design checks.

## Sweden's spec is thin

Sweden has no thin-shell rule and no minimum shell thickness. The Sweden pack reads 15 of the 35 rules and 2 of 6 more, all in Boverket's own free text of the national application rules to the Eurocodes (EKS, to BFS 2022:4): the safety-class factor (0.83, 0.91 or 1.0 for class 1, 2 or 3), the load combinations of Eurocode 0 as Sweden applies them, the cover by exposure class and design life, and limits for snow on curved roofs. The factors depend on the safety class, so they are sentences: type the one your engineer picks. Shell thickness, concrete grade, the steel ratio as a number, the earthquake factor, sprayed concrete, foam and fire and frost depth are not read.

## Common mistakes

- Treating a pack as a certificate. Every value names its clause and how it was read, some from older editions; none was checked by an engineer.
- Expecting a factor that depends on a choice (a safety class) to fill a box by itself: it shows as a sentence.
- Forgetting that the temperature and shrinkage factors only act when a temperature or shrinkage is typed in the Loads section.

A licensed engineer must design and check the dome.

## Next

- [The forces](topic:dome-forces)
- [The shell analysis](topic:dome-shell-analysis)
