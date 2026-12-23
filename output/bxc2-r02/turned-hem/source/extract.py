from pathlib import Path

import numpy as np
from OCP.BRep import BRep_Tool
from OCP.BRepCheck import BRepCheck_Analyzer
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.STEPControl import STEPControl_Reader
from OCP.TopAbs import TopAbs_FACE, TopAbs_REVERSED
from OCP.TopExp import TopExp_Explorer
from OCP.TopLoc import TopLoc_Location
from OCP.TopoDS import TopoDS

root = Path.home() / "Documents/ChatGPT/woolen_astra_test"
r = STEPControl_Reader()
r.ReadFile(str(root / "studies/bx0_core_fit/models/BXC2-R02.step"))
r.TransferRoots()
s = r.OneShape()
print("valid", BRepCheck_Analyzer(s).IsValid())
m = BRepMesh_IncrementalMesh(s, 0.018, False, 0.08, True)
e = TopExp_Explorer(s, TopAbs_FACE)
V = []
F = []
while e.More():
    f = TopoDS.Face_s(e.Current())
    loc = TopLoc_Location()
    mesh = BRep_Tool.Triangulation_s(f, loc)
    base = len(V) - 1
    V.extend(
        mesh.Node(i + 1).Transformed(loc.Transformation()).Coord()
        for i in range(mesh.NbNodes())
    )
    faces = (
        np.array([mesh.Triangle(i + 1).Get() for i in range(mesh.NbTriangles())]) + base
    )
    F.extend(faces[:, ::-1] if f.Orientation() == TopAbs_REVERSED else faces)
    e.Next()
v, ids = np.unique(np.array(V).round(5), axis=0, return_inverse=True)
print(len(v), len(F), v.min(0), v.max(0))
np.savez("shell.npz", v=v, f=ids[np.array(F)])
