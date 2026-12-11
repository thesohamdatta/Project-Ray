"""Simplified stand-ins for the Sensor Node's bought parts, placed by the layout.

They are not printed. They exist so exact-geometry checks can prove fit and the
Antenna Keep-out before anything is printed (ADR-0003). Sizes are LISTING values until
caliper-verified (cad/README.md).
"""

import build123d as bd
from cad import model
from cad.build123d import materials

from geometry import block
from layout import PITCH, Box, Layout, compute_layout

LAYOUT = compute_layout()

SOLDERMASK_GREEN = "#1f7a3a"
SOLDERMASK_BLUE = "#1d3f8f"
METAL = "#b8bcc2"
HOLDER_GREY = "#d9dcdf"


def uec3_shape(layout: Layout):
    """µEC3: PCB, WROOM-02 module (shield + antenna region) underneath, USB-C, header pins."""
    u = layout.parts.uec3
    pcb = block(layout.uec3_pcb, "uec3_pcb")
    pcb.material = materials.soldermask("green")
    pcb.color = SOLDERMASK_GREEN

    shield_box = Box(
        layout.antenna.x1, layout.uec3_module.x1,
        layout.uec3_module.y0, layout.uec3_module.y1,
        layout.uec3_module.z0, layout.uec3_module.z1,
    )
    shield = block(shield_box, "uec3_module_shield", METAL)
    antenna = block(layout.antenna, "uec3_antenna", "#222222")

    usb = block(layout.usb_receptacle, "uec3_usb_c", METAL)

    top_parts = block(
        Box(
            layout.uec3_pcb.x0 + 1.0, layout.usb_receptacle.x0 - 1.0,
            layout.uec3_pcb.y0 + 2.5, layout.uec3_pcb.y1 - 2.5,
            layout.uec3_pcb.z1, layout.uec3_pcb.z1 + u.top_parts,
        ),
        "uec3_top_parts",
        "#3a3a3a",
    )

    pins = []
    pin_top = layout.uec3_pcb.z1 + 1.5
    pin_bottom = layout.uec3_pcb.z0 - u.pins_below_pcb
    for row_y in layout.header_pin_rows_y:
        strip = Box(
            min(layout.header_pins_x) - PITCH / 2, max(layout.header_pins_x) + PITCH / 2,
            row_y - PITCH / 2, row_y + PITCH / 2,
            layout.uec3_pcb.z0 - 2.5, layout.uec3_pcb.z0,
        )
        pins.append(block(strip, "uec3_header_plastic", "#111111"))
        for pin_x in layout.header_pins_x:
            pins.append(block(Box(pin_x - 0.32, pin_x + 0.32, row_y - 0.32, row_y + 0.32, pin_bottom, pin_top), "uec3_pin", METAL))
    return bd.Compound(children=[pcb, shield, antenna, usb, top_parts, *pins], label="uec3")


def holder_shape(layout: Layout):
    """3×AA holder: cells, springs and cover as one block (treated as metal by the checks)."""
    holder = block(layout.holder, "aa_holder", HOLDER_GREY)
    return bd.Compound(children=[holder], label="aa_holder")


def perfboard_shape(layout: Layout):
    """Power perfboard: board plus an inset envelope for MCP1825S (flat), 1N5819 and caps."""
    board = block(layout.perfboard, "perfboard_board")
    board.material = materials.fr4()
    parts_box = Box(
        layout.perfboard.x0 + 2.0, layout.perfboard.x1 - 2.0,
        layout.perfboard.y0 + 2.0, layout.perfboard.y1 - 2.0,
        layout.perfboard.z1, layout.perfboard_parts.z1,
    )
    parts = block(parts_box, "perfboard_parts", "#4a4a4a")
    solder_side = block(
        Box(parts_box.x0, parts_box.x1, parts_box.y0, parts_box.y1, layout.perfboard.z0 - 1.5, layout.perfboard.z0),
        "perfboard_solder_side",
        METAL,
    )
    return bd.Compound(children=[board, parts, solder_side], label="perfboard")


@model
def uec3():
    return uec3_shape(LAYOUT)


@model
def aa_holder():
    return holder_shape(LAYOUT)


@model
def perfboard():
    return perfboard_shape(LAYOUT)


if __name__ == "__main__":
    uec3()
    aa_holder()
    perfboard()
