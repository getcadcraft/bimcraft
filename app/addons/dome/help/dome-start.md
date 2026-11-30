---
title: Dome generator: getting started
summary: Make a thin concrete shell dome from its diameter and height: round, oval, long or several joined domes, with floors inside, a stem wall and ring beam, framed openings, quantities, bars, a spraying sequence, forces and an IFC file. Metric or feet and inches. A drawing aid, not a design.
section: start
order: 1
keywords: dome, oval, long, joined, torus, floors, wind, earthquake, seismic, snow, bending, buckling, load factors, feet, inches, imperial, rebar, bars, concrete shell, thin shell, sprayed concrete, shotcrete, inflated form, foam, ellipsoid, sphere, hemisphere, stem wall, ring beam, membrane forces, ring tension, IFC, quantities, add-on
---

## What you'll do

1. Switch the add-on on in {{ui:Settings}} › {{ui:Add-ons}}, then open the **Dome generator** tab (in SuperCad Studio, the **Dome generator** section under Properties).
2. Under **Shape**, choose the **Curve** (part of a sphere, half an ellipse, or a ring), the **Plan** (round, oval, long) and type the diameter, the height of the curve and, if you want the dome to start above the ground, a stem wall height. Metric, or feet and inches with **Units**.
3. Under **Floors inside**, press **Add a floor** for each upper floor. To join several domes, place each on its own in BimCraft and drag them together (see [the dome in your model](topic:dome-bimcraft)). Under **Openings**, set each door or window.
4. Read the **Result**: the plan and the section, the quantities, the clear inside, the floors, the forces. Open **3D preview** to turn the dome with the mouse.
5. Put the dome where you work (see [the dome in your model, drawing or scene](topic:dome-hosts)), press **Save as an IFC file** for the 3D model, or **Save the report (CSV)** for the figures.

To go through the same boxes one part at a time with the preview always in view, press **Open as steps** ([step by step](topic:dome-steps)). The pages that go deeper: [shapes, plans and joined domes](topic:dome-shapes), [floors inside the dome](topic:dome-floors), [bars and the spraying sequence](topic:dome-bars-spray), [the forces](topic:dome-forces), [the shell analysis](topic:dome-shell-analysis).

## What the dimensions mean

The diameter and the height are those of the **inflated form**, which is the outside of the foam. The foam is sprayed on the inside of the form and the concrete on the inside of the foam, so the room inside is smaller than the form. The result gives the clear diameter, height, floor area and volume.

- **Part of a sphere**: a half sphere or less. A height below half the diameter gives a low dome that pushes outward on its ring. Tick **More than a half sphere** to let the sphere go on past its widest point (the diameter stays the form's diameter at the springline; the result gives the widest diameter).
- **Ring**: half a tube turned round a courtyard (see [shapes](topic:dome-shapes)).
- **Half an ellipse**: flatter than a half sphere, or taller.
- **Stem wall**: a straight wall under the curve, in the same layers.
- The shell is thinnest at the crown. **Extra thickness at the base** makes it grow evenly toward the bottom.

## Where the figures come from

Shell thickness, cover, concrete strength, the steel ratio and the load factors are set by norms. The generator holds **no norm values**. Leave those boxes empty and each one is filled:

- from the **spec** you picked, when a spec add-on is switched on and has a value for it, or
- from a **starting figure**, which is a round number so that something is drawn. A starting figure is not from any standard, and the box says so.

Type your own figure in a box to overrule either. The result then says when your figure breaks the spec.

## Specs are side add-ons

Add **Dome spec: United States**, **Europe**, **United Kingdom**, **Australia** or **India** in {{ui:Settings}} › {{ui:Add-ons}}, then pick it under **Spec**. The table under the picker lists every rule in the spec with its standard, its clause and how we read it: in the standard itself, in a document that quotes the standard, or not at all. Many rules are sentences, not numbers (buckling, how a shell may be analysed, wind and snow on domes, sprayed concrete testing, foam and fire, frost): they are there for you and your engineer to read, and the ones that most need a decision come up as notes under Checks. Check each value against the current edition and your local amendments before you rely on it. Each spec also gives the shell thickness rule, the live-load factor and the lap, bend and hook rules where its code states them. Some packs are thin (the first lines of the pack's own listing say how many rules were read and from what kind of document). The link **Where to read the codes and data sheets** under Spec opens a Library list of regulations by region and where each can be read, and a second list of makers' data sheets for foam, sprayed concrete and bars.

## Reading the drawing

The plan and sections have one short label for each part (Door 1, Floor 1, Headroom, the dome's name), always the same readable size however far you zoom. Labels that would sit on top of each other are moved a line up or down with a thin line to their part; one with no room left is replaced by a small dot. **The measures are not printed**: rest the pointer on a label, a dot or a dimension line (or tap it on a touch screen) and its figures appear beside it.

## Units

Under **Shape**, **Units** switches every box and every result between millimetres and kilonewtons, and feet, inches and pounds. The dome does not change: only how it is shown.

## Openings with frames, and bars

Under **Openings**, a frame width and a frame extra thickness put a band of thicker concrete round every opening: at each side, over the head and under the sill. Under **Concrete shell**, a bar size and a spacing count one mat of bars at that spacing both ways over the shell, and the result says what steel ratio that gives at the crown and at the base.

## Bars and the spraying sequence

Under **Concrete shell**, a bar size and a spacing count one mat of bars both ways. Under **Bars and schedule**, more boxes lay out the bars for any shape (round, oval, long, joined or ring), with bends, hooks and laps side by side, and give a schedule; **Spraying sequence** gives the layers. See [bars and the spraying sequence](topic:dome-bars-spray).

## The forces

Under **Loads for the first forces** you set the snow load, a wind pressure, an earthquake force as a share of the weight, the concrete's stiffness, how the base is held and a steel stress. Under **Load factors**, the factors are 1 until a spec fills them from its code or you type your own. See [the forces](topic:dome-forces) for what each table means and what is not covered.

## What it does not do

It does not design the dome. The forces are linear elastic theory for uncracked concrete (cracked stiffness only where you type a tensile strength) under simple load patterns, and the wind is a textbook pattern, not your code's coefficients. For oval, long and joined shapes there is no closed analysis: two sections are analysed as round domes and printed as bounds, and **Run the shell analysis** solves the whole shape on a mesh (see [the shell analysis](topic:dome-shell-analysis)), still linear and uncracked. Bends and hooks are only as you type them, and no lap, hook or bend rule is built in. Nothing is checked against your site, your soil or your local code. A licensed engineer must design and check the dome.
