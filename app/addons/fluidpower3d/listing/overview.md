Fluid power 3D takes a hydraulic or pneumatic circuit into the 3D model in BimCraft. You choose a circuit file (the example circuit loads with one button), place a generic body for each part with its ports, and make hoses between the ports. Each hose is a real object in the model with a swept body, two ports joined to the parts' ports, a minimum bend radius check, an overall and a cut length, and a row in the hose schedule. Bent tube comes with a bend list in two spellings (feed, rotation, bend angle), and manifold blocks are written as a block with drilled passages, with checks that every net is joined, that no drill crosses into another net, and that the walls are thick enough.

The circuit is kept in the model, so it travels with the IFC file. The app's own Clash check sees hoses, tubes and blocks as ordinary elements and leaves out the ends that are joined at a port.

It is a drafting aid, not an engineering approval: have the design reviewed by an engineer.
