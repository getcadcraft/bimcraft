# Clash check on a plant room

app: bimcraft
version: 0.15
status: ready
license: Apache-2.0

## What it does

Opens a small plant room model with its pipes and ducts and checks them against the structure with the **Clash check**. The result is a count and a list: one clash, which pipe runs into which wall, and how deep.

The file `bimcraft-mep-plant-room.ifc` is a public CadCraft sample model, free to use.

## Run it

1. Open BimCraft (in the browser at https://getcadcraft.com/use/bimcraft, or in CadCraft Studio). Click **Choose a file** and choose `bimcraft-mep-plant-room.ifc` from this folder.
2. Click the **Model** tab in the left panel and open **Clash check**.
3. In **Check** choose **Pipes and ducts (31)**. In **Against** choose **Structure: walls, slabs, beams, columns (5)**.
4. Leave the other settings as they are and click **Run**.

## What you should see

The check finishes in a few seconds. Under the Run button:

```
1 clash. Against the last run: 1 new, 0 still active, 0 resolved, 0 approved.
Pipe 1-1/2" Chilled water #100050 × Exterior 2×6 #100001   1 7/8"   New
```

The depth, 1 7/8 in (about 48 mm), is how far the pipe goes into the wall. The row has **Make an issue of it** and **Approve this clash** buttons, and the run is saved with the file so the next run is compared with it.

![Clash check in BimCraft 0.15](screenshot.png)
