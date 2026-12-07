# Fit check on a furnished loft

app: bimcraft
version: 0.13
status: ready
license: Apache-2.0

## What it does

Opens a furnished loft apartment, runs the **Fit check** (new in 0.13) on its first room, and reads the numbers: every clearance measured around each piece of furniture, one check that fails, and the answer to **Will it fit?** for a wardrobe you type in. Nothing in the model changes.

The file `bimcraft-loft-apartment.ifc` is a public CadCraft sample model, free to use.

## Run it

1. Open BimCraft (in the browser at https://getcadcraft.com/use/bimcraft, or in CadCraft Studio). Click **Choose a file** and choose `bimcraft-loft-apartment.ifc` from this folder.
2. In the Project Browser, double-click **Apartment** under Floor plans. Under Properties, set **Entry units** to Millimeters.
3. Click the **Model** tab in the left panel, open **Fit check**, leave the Room on Room 1 and click **Check the room**.
4. Under **Will it fit?** type Width `2000`, Depth `600` and Height `2200`, choose Kind **Wardrobe** and click **Will it fit?**. The answer takes about half a minute.

## What you should see

The list of checks for Room 1 reads "1 of 20 checks do not pass." Each row has a tick or a cross and its numbers, for example:

```
✓ Shelf unit: Way from the door: needs 800 mm, measured 1010 mm
✓ Table: Inside the room: 0 mm in the way
✗ Table: Door swing: door 1, 150 mm in the way
```

The plan shows the zones that were checked, green where a check passes. Under the button the answer reads:

```
Yes. It fits against the wall 3800 mm long. Clear in front: 2950 mm (needs 700 mm).
```

A dashed outline on the plan shows where the wardrobe would stand. It is only a drawing: it is not in the model.

![Fit check in BimCraft 0.13](screenshot.png)
