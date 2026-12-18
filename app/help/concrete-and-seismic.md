---
title: Check concrete members and make seismic loads
summary: Set up the bars of concrete beams and columns of the open model, check them to ACI 318-19, make equivalent lateral forces to ASCE 7-22 on rigid floors, and see storey drift. An aid for an engineer to check.
section: tasks
order: 61
keywords: concrete, reinforced concrete, ACI 318, ACI 318-19, rebar, beam, column, shear, ties, seismic, earthquake, equivalent lateral force, ELF, ASCE 7-22, drift, storey drift, floors, rigid diaphragm, story weight, utilisation, structural, engineer, analysis, utilization, prestressed, pretensioned, precast, strand, transfer, hollow core, double tee
---

The {{ui:Concrete members}} and {{ui:Seismic loads}} blocks in the {{ui:Analysis}} tab check reinforced concrete beams and columns of the open IFC, and make the sideways forces of an earthquake on the floors of its frame. They are the same blocks as DetailCraft's, run after the {{ui:Analysis}} tab's analysis, and saved in the IFC with the other analysis settings.

:::warning
The results are **for checking by an engineer**: an aid until one has reviewed it. Concrete checks use first-order forces (a column in a frame you call non-sway is designed for its magnified moment), with no sway magnification, no torsion design, no seismic detailing (ACI chapter 18) and no tie detailing. The seismic loads leave out the redundancy factor, the vertical seismic effect, torsional amplification and P-delta effects. **Wind loads are not built**: the standard's wind chapters are not in the project's reference pages.
:::

## What BimCraft reads

The analysis reads the model's beams, columns and braces with their profiles (see [Analyze the structural frame](topic:frame-analysis)). The {{ui:Concrete members}} block lists every section they use. Press {{ui:Set up as concrete…}} on a section that is concrete: BimCraft takes a rectangle from the profile's area and stiffness (the width b and depth h you can then change), so a section that is not close to a rectangle (a rolled steel shape) gives a size you must correct, or is left alone.

A section set up as concrete, and any element whose material is named concrete, is analyzed as concrete: E = 4700 √f′c, 2400 kg/m³, and by default with **cracked sections** (columns 0.70 Ig, beams 0.35 Ig; ACI 318-19 Table 6.6.3.1.1(a)). Choose {{ui:Gross sections}} to turn that off. Without these settings the model is analyzed exactly as before.

## Bars, combinations, check

Give the cover, the top, bottom and side bars (or a column cage) and the ties of each section, set f′c, fy, fyt, K and sway or non-sway. Give the load cases their kind, press {{ui:Make combinations}} (ASCE 7 §5.3.1) and then {{ui:Check concrete}}: each member gets a utilization, colored on the model. Members over capacity, and a storey drift over its limit, are listed in {{ui:Problems}} with their clause; click one to select the element.

## Floors and seismic loads

In the {{ui:Seismic loads}} block {{ui:Find floors}} takes the levels where two or more beams meet; each becomes a rigid diaphragm. {{ui:Take weights from cases}} reads each floor's seismic weight from the cases you give a factor. Fill in SDS, SD1, S1, R, Ie, Cd, TL, the system and the risk category, then {{ui:Make seismic cases}} (ASCE 7-22 12.8: period, base shear, distribution up the floors, 5 % accidental torsion). The storey forces and the drift check (12.12) show after a run. The same period and storey stiffness feed the earthquake in [Play a flood, wind or an earthquake](topic:hazard-playback) when you pick the analysis frame as its source.

Slabs and walls of concrete become plates in the analysis, and the {{ui:Slab reinforcement}} block works out the steel they need per meter. The details of every check are in DetailCraft's topic of the same name.

## A pretensioned beam

The {{ui:Pretensioned beam (ACI 318-19)}} block is in the {{ui:Analysis}} tab, with the concrete blocks. It checks one simply supported, pretensioned (precast) beam under uniform load, from figures you type: it does not read the drawn frame, so you can use it for a beam that is not in the model. It is for members such as precast beams, and rectangular or flanged sections like a hollow core slab or a double tee when you type their properties.

It is in the lab build (0.16). It is an aid: the results are **for checking by an engineer**. The clause numbers and limits are from the SI edition and have not been compared with a printed copy or a published worked example.

### What you type

- **Section**: a {{ui:Rectangle}} (width b, depth h), or {{ui:Typed properties}}: area A, moment of inertia I, centroid above the bottom yb, depth h, width b of the compression face, web width bw and flange thickness hf (0 when there is no flange).
- **Strand**: the area of all strands together, fpu, the kind of steel, the stress at jacking fpi, the eccentricity below the centroid at midspan and at the ends, and the diameter. Until you type them, fpi stays at 0.75 fpu and the eccentricity at the ends stays equal to the one at midspan.
- **Losses**: the percent of the jacking stress lost at transfer and in all. The losses are typed, not calculated. The total is never less than the loss at transfer and at most 50 %.
- **Concrete**: f'ci at transfer, f'c, λ and the unit weight.
- **Span and loads**: the span, the self weight (leave it empty to work it out from the area), the superimposed dead load and the live load, each per meter of length.

A figure outside its range is brought back to the nearest limit. Lengths are typed and shown in the display unit; the strand diameter is shown in mm when a metric display unit would round it. Areas are in mm², the moment of inertia in mm⁴, stresses in MPa, loads in kN/m and moments in kN·m. The figures are saved with the model and each change is one step of Undo. Press {{ui:Check the beam}}; after a change, press it again.

### What each line means

Tension is positive. A line reads {{ui:OK}}, {{ui:Fails}}, {{ui:Look}} (something you must deal with that is not designed here) or {{ui:Not checked}}.

- **Strand stress at jacking**: against the lesser of 0.94 fpy and 0.80 fpu (Table 20.3.2.5.1).
- **Transfer** (24.5.3): the top and bottom stresses at midspan (with the self weight) and at the ends. Compression over its limit fails. Tension over its limit reads Look: bonded reinforcement is needed there, and it is not designed here.
- **Service** (24.5.2.1, 24.5.4): the stresses at midspan under the sustained load (self weight and superimposed dead load) and under the total load, and the class: U (uncracked), T (in transition) or C (cracked). For class C the stress lines read Look.
- **Bending strength**: φMn against Mu, the larger of 1.4 D and 1.2 D + 1.6 L. The strand stress at strength is the approximate one of 20.3.2.3.1, with no other reinforcement counted. When the stress left after losses is under 0.5 fpu the line is not checked. For a flanged section whose compression zone is deeper than the flange the line reads Look.
- **Least strength** (9.6.2.1): φMn against 1.2 Mcr. No waiver is applied.
- **Transfer length** and **development length** (25.4.8.1), for strand: Look when the development length is over half the span.

Failed lines and Look lines are listed in the Problems panel, and the table is part of the analysis report (PDF and CSV), which you can save after the analysis has run.

### Not checked

Shear, torsion, deflection and camber, end zone. Also not built: the losses themselves, harped or debonded strand shapes beyond the two eccentricities, other reinforcement, continuous beams, point loads, and stresses in service at the ends.
