---
title: Dome generator: the forces
summary: What each table of forces means: membrane forces, bending, wind and earthquake, uneven snow, temperature and shrinkage, creep and cracked stiffness, buckling, the ring-shaped dome, hung floors, and what the generator does not cover. A first look for an engineer, not a design.
section: tasks
order: 6
keywords: dome, forces, membrane, bending, wind, earthquake, seismic, snow, uneven snow, temperature, shrinkage, creep, cracking, tensile, buckling, ring, torus, live load, pattern, wind table, ring tension, hoop, moment, overturning, load factors, base
---

## What you'll do

Type the loads you have from your standards and your engineer, and read the tables.

## Steps

1. Open **Loads for the first forces**. Type **Snow load on plan (your figure)**, **Wind pressure (your figure)** and **Earthquake, share of the weight sideways (your figure)**. A box left at 0 leaves that case out. Choose **How the base is held**: **Fixed to the ring beam**, **Held, free to turn** or **Free to spread against the ring beam**.
2. Open **Uneven snow, creep and cracking** and, if you want them, type **Snow moved to one side (0 to 1)** (your own pattern, not a code's), **Creep coefficient**, **Tensile strength of the concrete** and the **Steel stiffness**. With a spec picked and a pattern in it that this analysis can use, **Use the spec's pattern** fills the snow box from the spec's own sentence (it is an assumption: the pattern is written for a cylindrical roof and its own magnitudes are not used; your snow load stays yours), and the **wind pressure table** box takes your own table of angle and coefficient lines, fitted by a mean part and a cosine part (a table the two do not fit within the miss you allow is refused and the simple pattern stays). A box left empty runs nothing and shows nothing.
3. Open **Temperature and shrinkage** and type a **Temperature change, all through**, a **Temperature difference, inside minus outside** or a **Shrinkage strain (shortening is plus)**, for example 0.0003. Leave the expansion coefficient empty for a textbook starting figure (not from any standard; said so). One more bending case is solved: the strain the shell would take if it were free, held in by its base.
4. Under **Load factors**, leave the factors at 1 (unfactored) or let a spec fill them; type your own to overrule it. **Factor on a floor's typed load** is the live-load factor: a floor's typed load takes it and the slab's own weight takes the dead-load factor. The result always says whether the forces are factored.
5. Read the tables under **Result**.

## What you should see

- **Membrane forces** for own weight, own weight with snow: the force along the curve and round the dome at nine heights, the largest compression, where tension round the dome begins, the outward push and ring tension at the springline, the pressure under the ring beam.
- **Wind and earthquake** (round domes): bending of the whole shell by its first sideways harmonic, in nine heights: forces along, round, shear and moments, the base shear and overturning moment, a check that the reactions carry the load, and whether one side of the base lifts. The wind pattern is a textbook pattern, not your code's coefficients.
- **Uneven snow**: the table for the share you typed.
- **Temperature and shrinkage** (round domes and rings): the moments and forces of the case alone, uncracked concrete at full stiffness, no creep and no load factor, with the strain if free and the free curvature printed. They are upper bounds: real concrete cracks and creeps.
- **Creep**: with one stiffness all through, creep does not change forces; the movements grow by one plus the coefficient. It matters for forces only through cracking.
- **Cracked stiffness**: with a tensile strength and bars, bands that crack lose stiffness and the table says how many cracked and whether the pass settled.
- **Bending** for loads that are the same all the way round: moment at the ring beam and at the top of a stem wall, where the thickness changes, tension in the ring beam, the largest stresses and how far the crown drops.
- **Buckling**: the classical pressure of a perfect shell against the load on it. Real shells buckle far below it; type your engineer's reduction to see the margin that is left.
- **A ring-shaped dome** under wind, earthquake and uneven snow: both footings held, the stress resultants from the shell solution only (statics alone cannot divide a sideways load between two footings, and the page says so). The wind is the textbook pattern with nothing sheltering the inner half, which is suction on the lee side. A buckling figure for a ring is a local one for a perfect shell at the point on the outer half where the two radii of curvature are both positive and the hoop radius is within four times the meridian radius (our limit, not from any book: nearer the crown circle the formula falls to nothing); the inner half is saddle shaped and has none.
- **Floors hung on the shell** (**The shell (ring load)** in Floors inside): each floor is a ring load in the wind, earthquake and long-term cases too, not just the dead load. Where own weight is taken at its smaller factor, the typed floor load is left out (a live load cannot hold the shell down). A ring dome's floors stand on their own.
- **Forces the openings interrupt**, with each opening's frame.
- With a spec, the code's own wind pattern and uneven snow sentences come up as notes under Checks, and the spec's own factors fill the factor boxes. They are notes to read, not analysis.

## What is and is not covered

- Linear elastic theory, uncracked concrete except where you typed a tensile strength. Temperature and shrinkage are alone, never combined with other loads. The wind is a simple pattern (or your own table), not your code's coefficients, and the earthquake is a static sideways force. Anything your site or code adds is yours.
- Oval, long and joined shapes: two sections are analysed as round domes and labelled as bounds; for the whole shape press **Run the shell analysis** (see [the shell analysis](topic:dome-shell-analysis)). The full analysis has no buckling and no cracking.
- Every result sits under the notice: a licensed engineer must design and check the dome.

## Next

- [The shell analysis](topic:dome-shell-analysis)
- [Shapes, plans and joined domes](topic:dome-shapes)
- [Getting started](topic:dome-start)
