#!/usr/bin/env python3
# Test-file generator only (OpenCascade through OCP, installed separately on ws11a). Writes STEP files and a JSON of the
# kernel's own volume/area for each, as an independent measure. Nothing of this ships.
import sys, os, json, math
from OCP.gp import gp_Pnt, gp_Dir, gp_Ax1, gp_Ax2, gp_Vec, gp_Circ, gp_Trsf, gp_Pln, gp_Ax3
from OCP.BRepBuilderAPI import (BRepBuilderAPI_MakeEdge, BRepBuilderAPI_MakeWire, BRepBuilderAPI_MakeFace,
                                BRepBuilderAPI_Transform)
from OCP.BRepPrimAPI import (BRepPrimAPI_MakeBox, BRepPrimAPI_MakeCylinder, BRepPrimAPI_MakeCone, BRepPrimAPI_MakeSphere,
                             BRepPrimAPI_MakeTorus, BRepPrimAPI_MakePrism, BRepPrimAPI_MakeRevol)
from OCP.BRepOffsetAPI import BRepOffsetAPI_MakePipe, BRepOffsetAPI_ThruSections
from OCP.BRepFilletAPI import BRepFilletAPI_MakeFillet, BRepFilletAPI_MakeChamfer
from OCP.BRepAlgoAPI import BRepAlgoAPI_Cut, BRepAlgoAPI_Fuse, BRepAlgoAPI_Common
from OCP.GC import GC_MakeArcOfCircle, GC_MakeSegment
from OCP.GeomAPI import GeomAPI_PointsToBSpline, GeomAPI_Interpolate
from OCP.OCP.collections import HArray1_gp_Pnt as TColgp_HArray1OfPnt
from OCP.STEPControl import STEPControl_Writer, STEPControl_AsIs
from OCP.Interface import Interface_Static
from OCP.GProp import GProp_GProps
from OCP.BRepGProp import BRepGProp
from OCP.TopExp import TopExp_Explorer
from OCP.TopAbs import TopAbs_EDGE, TopAbs_FACE
from OCP.TopoDS import TopoDS
from OCP.TopLoc import TopLoc_Location
from OCP.TDocStd import TDocStd_Document
from OCP.TCollection import TCollection_ExtendedString
from OCP.XCAFDoc import XCAFDoc_DocumentTool
from OCP.STEPCAFControl import STEPCAFControl_Writer
from OCP.BRep import BRep_Builder
from OCP.TopoDS import TopoDS_Compound

out = sys.argv[1]
os.makedirs(out, exist_ok=True)
facts = {}

def props(shape):
    g = GProp_GProps(); BRepGProp.VolumeProperties_s(shape, g, 1e-10, False)
    a = GProp_GProps(); BRepGProp.SurfaceProperties_s(shape, a, 1e-10)
    n = 0
    ex = TopExp_Explorer(shape, TopAbs_FACE)
    while ex.More(): n += 1; ex.Next()
    return g.Mass(), a.Mass(), n

def write(name, shape, unit='MM', closed=None, note=''):
    Interface_Static.SetCVal_s('write.step.unit', unit)
    Interface_Static.SetCVal_s('write.step.schema', 'AP214IS')
    w = STEPControl_Writer(); w.Transfer(shape, STEPControl_AsIs); w.Write(os.path.join(out, name + '.step'))
    v, a, n = props(shape)
    facts[name] = {'volume': v, 'area': a, 'faces': n, 'unit': unit, 'note': note}
    if closed: facts[name]['closed'] = closed
    print(name, v, a, n)

def edges_of(shape):
    ex = TopExp_Explorer(shape, TopAbs_EDGE); r = []
    while ex.More():
        e = TopoDS.Edge(ex.Current())
        if not any(e.IsSame(x) for x in r): r.append(e)
        ex.Next()
    return r

def circle_face(c, n, r):
    e = BRepBuilderAPI_MakeEdge(gp_Circ(gp_Ax2(c, n), r)).Edge()
    return BRepBuilderAPI_MakeFace(BRepBuilderAPI_MakeWire(e).Wire()).Face()

def spline_edge(pts, closed=False):
    h = TColgp_HArray1OfPnt(1, len(pts))
    for i, p in enumerate(pts): h.SetValue(i + 1, gp_Pnt(*p))
    it = GeomAPI_Interpolate(h, closed, 1e-9); it.Perform()
    return BRepBuilderAPI_MakeEdge(it.Curve()).Edge()

# --- primitives
write('occ_box', BRepPrimAPI_MakeBox(gp_Pnt(1, 2, 3), 10, 20, 30).Shape(), closed=6000.0)
write('occ_cylinder', BRepPrimAPI_MakeCylinder(gp_Ax2(gp_Pnt(0, 0, 0), gp_Dir(0, 0, 1)), 5, 20).Shape(), closed=math.pi * 25 * 20)
write('occ_cone_frustum', BRepPrimAPI_MakeCone(gp_Ax2(gp_Pnt(0, 0, 0), gp_Dir(0, 0, 1)), 5, 2, 20).Shape(), closed=math.pi * 20 / 3 * (25 + 10 + 4))
write('occ_cone_apex', BRepPrimAPI_MakeCone(gp_Ax2(gp_Pnt(0, 0, 0), gp_Dir(0, 0, 1)), 5, 0, 20).Shape(), closed=math.pi * 25 * 20 / 3)
write('occ_cone_apex_down', BRepPrimAPI_MakeCone(gp_Ax2(gp_Pnt(3, 4, 5), gp_Dir(1, 1, 0)), 0, 6, 15).Shape(), closed=math.pi * 36 * 15 / 3)
write('occ_sphere', BRepPrimAPI_MakeSphere(gp_Pnt(1, 1, 1), 7).Shape(), closed=4 / 3 * math.pi * 343)
write('occ_torus', BRepPrimAPI_MakeTorus(gp_Ax2(gp_Pnt(0, 0, 0), gp_Dir(0, 0, 1)), 10, 3).Shape(), closed=2 * math.pi ** 2 * 10 * 9)
write('occ_cylinder_inch', BRepPrimAPI_MakeCylinder(gp_Ax2(gp_Pnt(0, 0, 0), gp_Dir(0, 1, 0)), 25.4, 50.8).Shape(), unit='IN', closed=math.pi * 25.4 ** 2 * 50.8)
write('occ_cyl_part', BRepPrimAPI_MakeCylinder(gp_Ax2(gp_Pnt(0, 0, 0), gp_Dir(0, 0, 1)), 5, 20, math.radians(100)).Shape(), closed=25 * math.radians(100) / 2 * 20)
write('occ_sphere_part', BRepPrimAPI_MakeSphere(gp_Ax2(gp_Pnt(0, 0, 0), gp_Dir(0, 0, 1)), 7, -0.5, 0.9).Shape())
write('occ_torus_part', BRepPrimAPI_MakeTorus(gp_Ax2(gp_Pnt(0, 0, 0), gp_Dir(0, 0, 1)), 10, 3, math.radians(90)).Shape(), closed=math.pi * 9 * 10 * math.pi / 2)

# --- 1. swept solid: a circle along line, quarter arc, line (two cylinders, a torus, two planes)
def pipe(r, L1, R, L2, ang=90.0):
    a = math.radians(ang)
    p0, p1 = gp_Pnt(0, 0, 0), gp_Pnt(L1, 0, 0)
    c = gp_Pnt(L1, R, 0)
    p2 = gp_Pnt(L1 + R * math.sin(a), R - R * math.cos(a), 0)
    d2 = gp_Vec(math.cos(a), math.sin(a), 0)
    p3 = gp_Pnt(p2.X() + d2.X() * L2, p2.Y() + d2.Y() * L2, 0)
    mid = gp_Pnt(L1 + R * math.sin(a / 2), R - R * math.cos(a / 2), 0)
    w = BRepBuilderAPI_MakeWire()
    w.Add(BRepBuilderAPI_MakeEdge(p0, p1).Edge())
    w.Add(BRepBuilderAPI_MakeEdge(GC_MakeArcOfCircle(p1, mid, p2).Value()).Edge())
    w.Add(BRepBuilderAPI_MakeEdge(p2, p3).Edge())
    prof = circle_face(p0, gp_Dir(1, 0, 0), r)
    return BRepOffsetAPI_MakePipe(w.Wire(), prof).Shape(), math.pi * r * r * (L1 + R * a + L2)
s, v = pipe(4, 30, 15, 25); write('occ_sweep_bend', s, closed=v, note='item 1')
s, v = pipe(2.5, 10, 8, 40, 60); write('occ_sweep_bend60', s, closed=v, note='item 1')
s, v = pipe(3, 20, 12, 20, 180); write('occ_sweep_u', s, closed=v, note='item 1')
# an S: two bends
def pipe_s(r):
    pts = [gp_Pnt(0, 0, 0), gp_Pnt(20, 0, 0)]
    w = BRepBuilderAPI_MakeWire()
    w.Add(BRepBuilderAPI_MakeEdge(gp_Pnt(0, 0, 0), gp_Pnt(20, 0, 0)).Edge())
    q = math.sqrt(0.5)
    w.Add(BRepBuilderAPI_MakeEdge(GC_MakeArcOfCircle(gp_Pnt(20, 0, 0), gp_Pnt(20 + 10 * q, 10 - 10 * q, 0), gp_Pnt(30, 10, 0)).Value()).Edge())
    w.Add(BRepBuilderAPI_MakeEdge(GC_MakeArcOfCircle(gp_Pnt(30, 10, 0), gp_Pnt(40 - 10 * q, 10 + 10 * q, 0), gp_Pnt(40, 20, 0)).Value()).Edge())
    w.Add(BRepBuilderAPI_MakeEdge(gp_Pnt(40, 20, 0), gp_Pnt(60, 20, 0)).Edge())
    return BRepOffsetAPI_MakePipe(w.Wire(), circle_face(gp_Pnt(0, 0, 0), gp_Dir(1, 0, 0), r)).Shape(), math.pi * r * r * (40 + 10 * math.pi)
s, v = pipe_s(3); write('occ_sweep_s', s, closed=v, note='item 1')

# --- 2. B-spline revolve
def revolve_spline(angle=360.0):
    e = spline_edge([(8, 0, 0), (12, 0, 6), (6, 0, 14), (10, 0, 22), (7, 0, 30)])
    w = BRepBuilderAPI_MakeWire()
    w.Add(BRepBuilderAPI_MakeEdge(gp_Pnt(0, 0, 0), gp_Pnt(8, 0, 0)).Edge()); w.Add(e)
    w.Add(BRepBuilderAPI_MakeEdge(gp_Pnt(7, 0, 30), gp_Pnt(0, 0, 30)).Edge()); w.Add(BRepBuilderAPI_MakeEdge(gp_Pnt(0, 0, 30), gp_Pnt(0, 0, 0)).Edge())
    f = BRepBuilderAPI_MakeFace(w.Wire()).Face()
    return BRepPrimAPI_MakeRevol(f, gp_Ax1(gp_Pnt(0, 0, 0), gp_Dir(0, 0, 1)), math.radians(angle)).Shape()
write('occ_revolve_spline', revolve_spline(), note='item 2')
write('occ_revolve_spline_200', revolve_spline(200), note='item 2')
# a vase with a wall (spline inside and outside), off the axis
def vase():
    e1 = spline_edge([(8, 0, 0), (12, 0, 6), (6, 0, 14), (10, 0, 22)])
    e2 = spline_edge([(9, 0, 22), (5, 0, 14), (11, 0, 6), (7, 0, 1)])
    w = BRepBuilderAPI_MakeWire()
    w.Add(e1); w.Add(BRepBuilderAPI_MakeEdge(gp_Pnt(10, 0, 22), gp_Pnt(9, 0, 22)).Edge()); w.Add(e2)
    w.Add(BRepBuilderAPI_MakeEdge(gp_Pnt(7, 0, 1), gp_Pnt(0, 0, 1)).Edge()); w.Add(BRepBuilderAPI_MakeEdge(gp_Pnt(0, 0, 1), gp_Pnt(0, 0, 0)).Edge())
    w.Add(BRepBuilderAPI_MakeEdge(gp_Pnt(0, 0, 0), gp_Pnt(8, 0, 0)).Edge())
    return BRepPrimAPI_MakeRevol(BRepBuilderAPI_MakeFace(w.Wire()).Face(), gp_Ax1(gp_Pnt(0, 0, 0), gp_Dir(0, 0, 1))).Shape()
write('occ_revolve_vase', vase(), note='item 2')

# --- 3. spline-outlined extrusion
def extrude_spline(closed_spline=True, h=12, d=(0, 0, 1)):
    if closed_spline:
        e = spline_edge([(10, 0, 0), (14, 9, 0), (3, 12, 0), (-9, 8, 0), (-12, -2, 0), (-2, -10, 0), (8, -8, 0)], True)
        w = BRepBuilderAPI_MakeWire(e).Wire()
    else:
        e = spline_edge([(0, 0, 0), (6, 9, 0), (14, 4, 0), (20, 10, 0)])
        mw = BRepBuilderAPI_MakeWire(); mw.Add(e)
        mw.Add(BRepBuilderAPI_MakeEdge(gp_Pnt(20, 10, 0), gp_Pnt(20, -5, 0)).Edge()); mw.Add(BRepBuilderAPI_MakeEdge(gp_Pnt(20, -5, 0), gp_Pnt(0, -5, 0)).Edge()); mw.Add(BRepBuilderAPI_MakeEdge(gp_Pnt(0, -5, 0), gp_Pnt(0, 0, 0)).Edge())
        w = mw.Wire()
    f = BRepBuilderAPI_MakeFace(w).Face()
    return BRepPrimAPI_MakePrism(f, gp_Vec(d[0] * h, d[1] * h, d[2] * h)).Shape()
write('occ_extrude_spline', extrude_spline(True), note='item 3')
write('occ_extrude_spline_mixed', extrude_spline(False), note='item 3')
write('occ_extrude_spline_skew', extrude_spline(False, 12, (0.3, 0.2, 1)), note='item 3')

# --- 4. assembly: one part placed three times (and a second part once)
def assembly(name, nested=False):
    doc = TDocStd_Document(TCollection_ExtendedString('XmlOcaf'))
    st = XCAFDoc_DocumentTool.ShapeTool_s(doc.Main())
    part = BRepPrimAPI_MakeBox(10, 20, 30).Shape()
    cyl = BRepPrimAPI_MakeCylinder(4, 25).Shape()
    comp = TopoDS_Compound(); bb = BRep_Builder(); bb.MakeCompound(comp)
    def at(dx, dy, dz, ang=0.0, axis=(0, 0, 1)):
        t = gp_Trsf(); t.SetRotation(gp_Ax1(gp_Pnt(0, 0, 0), gp_Dir(*axis)), math.radians(ang))
        t2 = gp_Trsf(); t2.SetTranslation(gp_Vec(dx, dy, dz))
        return TopLoc_Location(t2.Multiplied(t))
    places = [at(0, 0, 0), at(40, 0, 0, 30), at(0, 50, 10, 90, (1, 0, 0))]
    for L in places: bb.Add(comp, part.Moved(L))
    bb.Add(comp, cyl.Moved(at(-30, -30, 0)))
    if nested:
        outer = TopoDS_Compound(); bb.MakeCompound(outer)
        bb.Add(outer, comp.Moved(at(0, 0, 0))); bb.Add(outer, comp.Moved(at(200, 0, 0, 45)))
        comp = outer
    st.AddShape(comp, True)
    w = STEPCAFControl_Writer(); w.Transfer(doc, STEPControl_AsIs); w.Write(os.path.join(out, name + '.step'))
    k = 2 if nested else 1
    facts[name] = {'volume': k * (3 * 6000 + math.pi * 16 * 25), 'area': k * (3 * 2200 + 2 * math.pi * 16 + 2 * math.pi * 4 * 25), 'faces': k * (18 + 3), 'solids': k * 4, 'unit': 'MM', 'note': 'item 4', 'closed': k * (3 * 6000 + math.pi * 16 * 25)}
    print(name)
assembly('occ_assembly3'); assembly('occ_assembly_nested', True)

# --- 5. plates with holes
def plate(nx, ny, name):
    pitch, r, t = 10.0, 3.0, 5.0
    s = BRepPrimAPI_MakeBox(nx * pitch, ny * pitch, t).Shape()
    comp = TopoDS_Compound(); bb = BRep_Builder(); bb.MakeCompound(comp)
    for i in range(nx):
        for j in range(ny):
            bb.Add(comp, BRepPrimAPI_MakeCylinder(gp_Ax2(gp_Pnt((i + .5) * pitch, (j + .5) * pitch, -1), gp_Dir(0, 0, 1)), r, t + 2).Shape())
    cut = BRepAlgoAPI_Cut(s, comp).Shape()
    write(name, cut, closed=nx * pitch * ny * pitch * t - nx * ny * math.pi * r * r * t, note='item 5')
plate(20, 20, 'occ_plate_406')
plate(82, 82, 'occ_plate_6730')
plate(4, 3, 'occ_plate_18')

# --- more kinds for the round trip
box = BRepPrimAPI_MakeBox(40, 30, 20).Shape()
f = BRepFilletAPI_MakeFillet(box)
for e in edges_of(box): f.Add(3.0, e)
write('occ_box_fillet_all', f.Shape())
f = BRepFilletAPI_MakeFillet(box); f.Add(4.0, edges_of(box)[0]); write('occ_box_fillet_one', f.Shape())
c = BRepFilletAPI_MakeChamfer(box)
for e in edges_of(box): c.Add(2.0, e)
write('occ_box_chamfer', c.Shape())
cy = BRepPrimAPI_MakeCylinder(gp_Ax2(gp_Pnt(20, 15, -5), gp_Dir(0, 0, 1)), 6, 30).Shape()
write('occ_box_hole', BRepAlgoAPI_Cut(box, cy).Shape(), closed=24000 - math.pi * 36 * 20)
cx = BRepPrimAPI_MakeCylinder(gp_Ax2(gp_Pnt(-5, 15, 10), gp_Dir(1, 0, 0)), 5, 50).Shape()
write('occ_box_cross_holes', BRepAlgoAPI_Cut(BRepAlgoAPI_Cut(box, cy).Shape(), cx).Shape())
sp = BRepPrimAPI_MakeSphere(gp_Pnt(40, 30, 20), 12).Shape()
write('occ_box_minus_sphere', BRepAlgoAPI_Cut(box, sp).Shape(), closed=24000 - 4 / 3 * math.pi * 12 ** 3 / 8)
write('occ_box_plus_sphere', BRepAlgoAPI_Fuse(box, sp).Shape())
write('occ_cyl_common_cyl', BRepAlgoAPI_Common(BRepPrimAPI_MakeCylinder(gp_Ax2(gp_Pnt(0, 0, -20), gp_Dir(0, 0, 1)), 8, 40).Shape(), BRepPrimAPI_MakeCylinder(gp_Ax2(gp_Pnt(-20, 0, 0), gp_Dir(1, 0, 0)), 8, 40).Shape()).Shape(), closed=16 / 3 * 512)
# hollow box (a void)
from OCP.BRepBuilderAPI import BRepBuilderAPI_MakeSolid
from OCP.TopAbs import TopAbs_SHELL
inner = BRepPrimAPI_MakeBox(gp_Pnt(5, 5, 5), 30, 20, 10).Shape()
ms = BRepBuilderAPI_MakeSolid()
for sh, rev in ((box, False), (inner, True)):
    ex = TopExp_Explorer(sh, TopAbs_SHELL)
    shell = TopoDS.Shell(ex.Current())
    ms.Add(TopoDS.Shell(shell.Reversed()) if rev else shell)
write('occ_box_void', ms.Solid(), closed=24000 - 6000)
# loft (B-spline surfaces)
def loft():
    ts = BRepOffsetAPI_ThruSections(True, False)
    for z, r in ((0, 10), (10, 6), (22, 9)):
        ts.AddWire(BRepBuilderAPI_MakeWire(BRepBuilderAPI_MakeEdge(gp_Circ(gp_Ax2(gp_Pnt(0, 0, z), gp_Dir(0, 0, 1)), r)).Edge()).Wire())
    ts.Build(); return ts.Shape()
write('occ_loft', loft())
# extruded polygon with an arc, a line-revolve (cone + cylinder + planes), ellipse edges (a cylinder cut by a tilted plane)
from OCP.BRepPrimAPI import BRepPrimAPI_MakeHalfSpace
tilt = BRepBuilderAPI_MakeFace(gp_Pln(gp_Ax3(gp_Pnt(0, 0, 12), gp_Dir(0.3, 0, 1)))).Face()
hs = BRepPrimAPI_MakeHalfSpace(tilt, gp_Pnt(0, 0, 100)).Solid()
write('occ_cyl_tilt_cut', BRepAlgoAPI_Cut(BRepPrimAPI_MakeCylinder(5, 20).Shape(), hs).Shape(), closed=math.pi * 25 * 12)
write('occ_cone_tilt_cut', BRepAlgoAPI_Cut(BRepPrimAPI_MakeCone(8, 3, 20).Shape(), hs).Shape())
# moved and scaled-unit box, metres
t = gp_Trsf(); t.SetRotation(gp_Ax1(gp_Pnt(0, 0, 0), gp_Dir(1, 2, 3)), 0.7)
write('occ_box_rot_m', BRepBuilderAPI_Transform(box, t, True).Shape(), unit='M', closed=24000.0)
# a spline extrusion with a hole and a spline revolve partial + fillet on a cylinder edge (torus face)
cyl = BRepPrimAPI_MakeCylinder(10, 20).Shape()
f = BRepFilletAPI_MakeFillet(cyl)
for e in edges_of(cyl):
    try: f.Add(2.0, e)
    except Exception: pass
try: write('occ_cyl_fillet', f.Shape())
except Exception as ex: print('skip cyl fillet', ex)

json.dump(facts, open(os.path.join(out, 'facts.json'), 'w'), indent=1)
print('done', len(facts))
