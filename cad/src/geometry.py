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
