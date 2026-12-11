---
title: RF and high-speed: what is checked and what is not
summary: How the results were checked, the formulas behind them and the limits of each tool.
section: tasks
order: 2
keywords: RF, accuracy, limits, closed form, Friis, two-ray, microstrip, eye diagram, coverage, grating lobes
---

## How it was checked

The engine was checked against textbook closed forms and hand-worked cases: S parameters of resistors and a matched pad, the Friis cascade, free-space loss, the fourth-power law of the two-ray model, the radar range scaling, the beamwidth and the sidelobes of an array, the pulse response of a single-pole channel, and rays over a mirror floor against the exact two-ray formula. It was not compared with any other program.

## Limits

- Microstrip and stripline formulas are fits for a strip of zero thickness, accurate to about one percent. They have no dispersion and no surface roughness.
- Intercept and compression cascades are small-signal estimates.
- The eye assumes a matched source and load. A file that stops below about 0.7 times the bit rate gives only a rough picture.
- The array tool is one row of equal elements with no mutual coupling.
- Indoor coverage is a 2-D plan with rays up to two reflections and no diffraction.
- Touchstone files are read from the public format description as understood; H and G files are not read.

## In CadCraft

**Read walls from the drawing** reads lines and polylines on layers whose name contains the text you type, converted to meters. **Draw the coverage on the drawing** adds colored cells on RF-COVERAGE layers in one step that Undo takes back; they do not follow later changes.
