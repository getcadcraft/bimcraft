---
title: Fluid power 3D: bent tube and manifold blocks
summary: Make bent tube with a bend list, and a manifold block with drilled passages and checks.
section: tasks
order: 2
keywords: tube, bend list, YBC, manifold, drill, plug, gallery, wall
---

## Bent tube

Choose a connection, a tube size, a bend radius and a material, then **Make tube**. You can type corner points as x,y,z separated by semicolons. The bend list shows feed, rotation and bend angle (and the same as L, R, A) with the developed and cut length. Springback is only a number you enter; without one the column says "not computed". Tube stretch and wall thinning are not computed.

## Manifold block

Pick a part and press **New manifold**: one port drill is made for each port. Add gallery drills, change faces, positions, diameters and depths, and read the checks as you go: every net joined, no drill reaching another net, walls thick enough, and the plugs the galleries need. **Write the block into the model** makes the block with its drills; the 118 degree drill tips are in the checks but not in the body. Hoses can end on the block's ports.

There is no automatic gallery routing. A drafting aid, not an engineering approval.
