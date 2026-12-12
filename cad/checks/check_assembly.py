# /// script
# dependencies = ["cad[build123d]"]
# ///
"""Exact-geometry fit and Antenna Keep-out checks for the Sensor Node assembly.

    cad run cad/checks/check_assembly.py                # the real assembly: must pass
    cad run cad/checks/check_assembly.py --plant NAME   # a planted fault: must fail

Checks (spec #14, testing seam 2):
1. no interference between parts of different components (beyond declared allowances);
2. no metal stand-in overlaps the Antenna Keep-out (ADR-0003, Espressif HW guidelines);
3. every printed part is >= keepout_plastic from the antenna region;
4. the tub's bounds equal the layout envelope.
"""

from itertools import combinations
from pathlib import Path
import sys

import build123d as bd
from cad.build123d import closest_points, leaves, overlap_volume

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from assembly import assembly  # noqa: E402
from geometry import block  # noqa: E402
from layout import compute_layout  # noqa: E402

PRINTED = {"tub", "lid", "plunger"}
NOT_METAL_PREFIXES = ("uec3_",)  # the µEC3 carries the antenna; its own copper is Espressif's base board
ALLOWED_OVERLAP_MM3 = {
    # crush ribs are sized to bite 0.2 mm into the holder's side
    frozenset({"tub", "aa_holder"}): 12.0,
}
VOLUME_TOLERANCE = 1e-3


def component_of(path: tuple[str, ...]) -> str:
    """The assembly child a leaf belongs to (its first label below the root)."""
    return path[1] if len(path) > 1 else path[0]


def boxes_touch(a, b, margin: float = 0.0) -> bool:
    ba, bb = a.bounding_box(), b.bounding_box()
    return not (
        ba.max.X + margin < bb.min.X or bb.max.X + margin < ba.min.X
        or ba.max.Y + margin < bb.min.Y or bb.max.Y + margin < ba.min.Y
        or ba.max.Z + margin < bb.min.Z or bb.max.Z + margin < ba.min.Z
    )


def run_checks(placed, layout) -> list[str]:
    """placed: list of (component, label, shape). Returns failure messages (empty = pass)."""
    failures = []

    for (comp_a, label_a, a), (comp_b, label_b, b) in combinations(placed, 2):
        if comp_a == comp_b or not boxes_touch(a, b):
            continue
        volume = overlap_volume(a, b)
        allowed = ALLOWED_OVERLAP_MM3.get(frozenset({comp_a, comp_b}), 0.0)
        if volume > allowed + VOLUME_TOLERANCE:
            failures.append(f"interference: {label_a} ∩ {label_b} = {volume:.3f} mm³ (allowed {allowed})")

    keepout = block(layout.keepout, "antenna_keepout")
    for component, label, shape in placed:
        if component in PRINTED or label.startswith(NOT_METAL_PREFIXES):
            continue
        if boxes_touch(shape, keepout):
            volume = overlap_volume(shape, keepout)
            if volume > VOLUME_TOLERANCE:
                failures.append(f"Antenna Keep-out: metal {label} overlaps it by {volume:.3f} mm³")

    antenna = next(shape for _, label, shape in placed if label == "uec3_antenna")
    minimum = layout.rules.keepout_plastic - 1e-6
    for component, label, shape in placed:
        if component not in PRINTED:
            continue
        distance = closest_points(shape, antenna).distance
        if distance < minimum:
            failures.append(f"antenna plastic clearance: {label} is {distance:.2f} mm from the antenna (< {layout.rules.keepout_plastic})")

    tub_shape = next(shape for component, _, shape in placed if component == "tub")
    size = tub_shape.bounding_box().size
    env = layout.envelope
    if max(abs(size.X - env.length), abs(size.Y - env.width), abs(size.Z - env.height)) > 1e-3:
        failures.append(f"envelope: tub is {size.X:.2f} × {size.Y:.2f} × {size.Z:.2f}, layout says {env}")
    return failures


def plant(placed, name: str, layout):
    """Return a copy of the placed parts with one deliberate fault."""
    moved = []
    for component, label, shape in placed:
        if name == "holder-in-keepout" and component == "aa_holder":
            # slide the holder forward until its front end is 5 mm inside the keep-out
            shape = bd.Pos(layout.keepout.x0 + 5.0 - layout.holder.x1, 0, 0) * shape
        if name == "uec3-into-wall" and component == "uec3":
            shape = bd.Pos(1.0, 0, 0) * shape
        if name == "lid-forward" and component == "lid":
            # hooks overrun their 0.2 mm slot clearance
            shape = bd.Pos(0.5, 0, 0) * shape
        moved.append((component, label, shape))
    if name == "wall-near-antenna":
        a = layout.antenna
        bump = bd.Pos(a.x0 - 3.0 - 1.0, (a.y0 + a.y1) / 2, (a.z0 + a.z1) / 2) * bd.Box(2.0, 2.0, 2.0)
        moved = [
            (c, l, (s + bump) if c == "tub" else s) for c, l, s in moved
        ]
    return moved


def main(argv: list[str]) -> int:
    layout = compute_layout()
    tree = assembly().shape
    placed = [(component_of(path), leaf.label, leaf) for path, leaf in leaves(tree, paths=True)]
    label = "real assembly"
    if "--plant" in argv:
        fault = argv[argv.index("--plant") + 1]
        placed = plant(placed, fault, layout)
        label = f"planted fault '{fault}'"
    failures = run_checks(placed, layout)
    print(f"{label}: {len(placed)} solids checked")
    for failure in failures:
        print("  FAIL", failure)
    print("RESULT:", "FAIL" if failures else "PASS")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
