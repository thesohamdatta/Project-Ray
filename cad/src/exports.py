"""Standing deliverables: STEP for the submission, STL (print orientation) for slicing.

    cad run cad/src/exports.py
"""

from pathlib import Path

from cad import model

from assembly import assembly
from lid import lid, lid_print, plunger
from tub import tub

OUT = Path(__file__).resolve().parent.parent / "out"
MESH_TOLERANCE = 0.02

if __name__ == "__main__":
    model.export(tub(), OUT / "tub.step")
    model.export(lid(), OUT / "lid.step")
    model.export(plunger(), OUT / "plunger.step")
    model.export(assembly(), OUT / "sensor_node_assembly.step")
    model.export(tub, OUT / "tub.stl", tolerance=MESH_TOLERANCE)
    model.export(lid_print, OUT / "lid.stl", tolerance=MESH_TOLERANCE)
    model.export(plunger, OUT / "plunger.stl", tolerance=MESH_TOLERANCE)
