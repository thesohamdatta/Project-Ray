"""Standing deliverables: STEP for the submission, STL for slicing.

    cad run cad/src/exports.py
"""

from pathlib import Path

from cad import model

from assembly import assembly
from tub import tub

OUT = Path(__file__).resolve().parent.parent / "out"

if __name__ == "__main__":
    model.export(tub(), OUT / "tub.step")
    model.export(tub, OUT / "tub.stl", tolerance=0.02)
    model.export(assembly(), OUT / "sensor_node_assembly.step")
