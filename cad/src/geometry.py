"""Small build123d helpers shared by the enclosure models (called inside model bodies only)."""

import build123d as bd

from layout import Box


def block(box: Box, label: str, color: str | None = None):
    """A solid filling a layout Box, labelled (and coloured) for references and checks."""
    solid = bd.Pos(*box.center) * bd.Box(*box.size)
    solid.label = label
    if color:
        solid.color = color
    return solid


def span_block(x0, x1, y0, y1, z0, z1):
    """An unlabelled solid from two corners, for cutting and fusing."""
    return block(Box(min(x0, x1), max(x0, x1), min(y0, y1), max(y0, y1), min(z0, z1), max(z0, z1)), "tool")


def x_slot(x0: float, x1: float, center_y: float, center_z: float, width: float, height: float, radius: float):
    """A rounded-rectangle prism running along X (for openings in the Front wall)."""
    length = x1 - x0
    slot = bd.Box(length, width, height)
    corner = min(radius, width / 2 - 0.01, height / 2 - 0.01)
    slot = bd.fillet(slot.edges().filter_by(bd.Axis.X), corner)
    return bd.Pos((x0 + x1) / 2, center_y, center_z) * slot


def z_cylinder(x: float, y: float, z0: float, z1: float, diameter: float):
    """A vertical cylinder from z0 to z1 (posts, bosses, pilot holes, ribs)."""
    return bd.Pos(x, y, z0) * bd.Cylinder(diameter / 2, z1 - z0, align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN))


def x_prism(x0: float, x1: float, profile_yz: list[tuple[float, float]]):
    """A prism along X from a (y, z) outline, for chamfered fins and hooks."""
    face = bd.Plane.YZ.offset(x0) * bd.make_face(bd.Polyline(*profile_yz, close=True))
    return bd.extrude(face, x1 - x0, dir=(1, 0, 0))


def y_prism(y0: float, y1: float, profile_xz: list[tuple[float, float]]):
    """A prism along Y from an (x, z) outline, for side-profile cuts such as the stepped silhouette."""
    face = bd.Pos(0, y0, 0) * (bd.Plane.XZ * bd.make_face(bd.Polyline(*profile_xz, close=True)))
    return bd.extrude(face, y1 - y0, dir=(0, 1, 0))


def top_edges(shape, min_z: float, skip_x: float | None = None):
    """Non-vertical edges above min_z, optionally skipping those lying at x = skip_x."""
    selected = []
    for edge in shape.edges():
        box = edge.bounding_box()
        if box.min.Z < min_z:
            continue
        if box.size.X < 1e-3 and box.size.Y < 1e-3:
            continue  # vertical
        if skip_x is not None and abs(box.min.X - skip_x) < 1e-3 and abs(box.max.X - skip_x) < 1e-3:
            continue
        selected.append(edge)
    return selected
