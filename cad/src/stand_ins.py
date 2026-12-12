"""Simplified stand-ins for the Sensor Node's bought parts, placed by the layout.

They are not printed. They exist so exact-geometry checks can prove fit and the
Antenna Keep-out before anything is printed (ADR-0003). Sizes are LISTING values until
caliper-verified (cad/README.md).
"""

import build123d as bd
from cad import model
from cad.build123d import materials

from geometry import block, z_cylinder
from layout import PITCH, Box, Layout, compute_layout

LAYOUT = compute_layout()

SOLDERMASK_GREEN = "#1f7a3a"
SOLDERMASK_BLUE = "#1d3f8f"
METAL = "#b8bcc2"
HOLDER_GREY = "#d9dcdf"


def uec3_shape(layout: Layout):
    """µEC3 as photographed: PCB, WROOM-02 (module PCB, shield can, bare antenna area) underneath,
    off-centre USB-C, RST/BOOT buttons, onboard LEDs, LDO and small parts on top, header pins down."""
    u = layout.parts.uec3
    board = layout.uec3_pcb
    centre_y = layout.uec3_center_y
    top = board.z1

    def on_top(from_front: float, lateral: float, size_x: float, size_y: float, height: float, label: str, color: str):
        x = board.x1 - from_front
        y = centre_y + lateral
        return block(Box(x - size_x / 2, x + size_x / 2, y - size_y / 2, y + size_y / 2, top, top + height), label, color)

    pcb = block(board, "uec3_pcb")
    pcb.material = materials.soldermask("green")
    pcb.color = SOLDERMASK_GREEN

    module = layout.uec3_module
    module_pcb = block(
        Box(layout.antenna.x1, module.x1, module.y0, module.y1, board.z0 - u.module_pcb, board.z0), "uec3_module_pcb", "#1a1a1a"
    )
    shield = block(layout.uec3_shield, "uec3_module_shield", METAL)
    antenna = block(layout.antenna, "uec3_antenna", "#222222")
    usb = block(layout.usb_receptacle, "uec3_usb_c", "#c9a227")

    parts = [
        on_top(from_front, lateral, u.button_size, u.button_size, u.button_height, f"uec3_button_{name}", "#8a8f96")
        for name, (from_front, lateral) in zip(("rst", "boot"), u.buttons)
    ]
    parts += [on_top(from_front, lateral, 1.0, 1.6, 0.6, "uec3_led", "#f2e9c9") for from_front, lateral in u.leds]
    parts.append(on_top(21.9, 5.1, 3.0, 3.2, u.small_parts, "uec3_ldo", "#202020"))
    parts.append(on_top(10.6, 0.6, 2.4, 10.5, u.small_parts, "uec3_small_parts", "#3a3a3a"))
    parts.append(on_top(14.8, 5.0, 1.8, 3.6, u.small_parts, "uec3_diode", "#202020"))

    pins = []
    pin_top = top + 1.5
    pin_bottom = board.z0 - u.pins_below_pcb
    for row_y in layout.header_pin_rows_y:
        strip = Box(
            min(layout.header_pins_x) - PITCH / 2, max(layout.header_pins_x) + PITCH / 2,
            row_y - PITCH / 2, row_y + PITCH / 2,
            board.z0 - 2.5, board.z0,
        )
        pins.append(block(strip, "uec3_header_plastic", "#111111"))
        for pin_x in layout.header_pins_x:
            pins.append(block(Box(pin_x - 0.32, pin_x + 0.32, row_y - 0.32, row_y + 0.32, pin_bottom, pin_top), "uec3_pin", METAL))
    pegs = [z_cylinder(x, y, board.z0 - 0.6, board.z0, 1.0) for x, y in layout.usb_pegs]
    for peg in pegs:
        peg.label, peg.color = "uec3_usb_peg", METAL
    return bd.Compound(children=[pcb, module_pcb, shield, antenna, usb, *parts, *pins, *pegs], label="uec3")


def holder_shape(layout: Layout):
    """3×AA holder: cells, springs and cover as one block (treated as metal by the checks)."""
    holder = block(layout.holder, "aa_holder", HOLDER_GREY)
    return bd.Compound(children=[holder], label="aa_holder")


def gy521_shape(layout: Layout):
    """GY-521: PCB with Ø3 holes, MPU-6050 + parts on top, 8-pin header pointing down (LISTING)."""
    g = layout.parts.gy521
    pcb_box = layout.gy521_pcb
    holes = [z_cylinder(x, y, pcb_box.z0 - 0.1, pcb_box.z1 + 0.1, g.hole_diameter) for x, y in layout.gy521_holes]
    pcb = block(pcb_box, "gy521_pcb") - holes
    pcb.label = "gy521_pcb"
    pcb.material = materials.soldermask("blue")
    pcb.color = SOLDERMASK_BLUE

    hole_x = [x for x, _ in layout.gy521_holes]
    parts_box = Box(
        min(hole_x) + 3.0, max(hole_x) - 3.0,
        pcb_box.y0 + 3.0, pcb_box.y1 - 1.0,
        pcb_box.z1, pcb_box.z1 + g.parts,
    )
    parts = block(parts_box, "gy521_parts", "#202020")

    pin_xs = [pcb_box.center[0] + (i - 3.5) * PITCH for i in range(8)]
    pins_y = layout.gy521_pins_y
    plastic = block(
        Box(min(pin_xs) - PITCH / 2, max(pin_xs) + PITCH / 2, pins_y - PITCH / 2, pins_y + PITCH / 2, pcb_box.z0 - 2.5, pcb_box.z0),
        "gy521_header_plastic",
        "#111111",
    )
    pins = [
        block(Box(x - 0.32, x + 0.32, pins_y - 0.32, pins_y + 0.32, pcb_box.z0 - g.pins_length, pcb_box.z1 + 1.5), "gy521_pin", METAL)
        for x in pin_xs
    ]
    return bd.Compound(children=[pcb, parts, plastic, *pins], label="gy521")


def gy521_screws_shape(layout: Layout):
    """Two M3 self-tapping screws (core Ø2.4, pan head Ø5.5 × 2) through the GY-521 into its posts."""
    r = layout.rules
    top = layout.gy521_pcb.z1
    screws = []
    for x, y in layout.gy521_holes:
        shank = z_cylinder(x, y, layout.gy521_post_top - 7.0, top, r.screw_core)
        head = z_cylinder(x, y, top, top + 2.0, 5.5)
        screw = shank + head
        screw.label = "m3_screw"
        screw.color = METAL
        screws.append(screw)
    return bd.Compound(children=screws, label="gy521_screws")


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


def switch_shape(layout: Layout):
    """6x6 tactile switch in the lid socket: body, round actuator, four legs."""
    sw = layout.parts.switch
    body_box = layout.switch_body
    x, y = layout.button_xy
    body = block(body_box, "switch_body", "#222222")
    actuator = z_cylinder(x, y, body_box.z1, body_box.z1 + sw.actuator_height, sw.actuator_diameter)
    actuator.label, actuator.color = "switch_actuator", "#111111"
    legs = [
        block(Box(x + dx - 0.35, x + dx + 0.35, y + dy - 0.15, y + dy + 0.15, body_box.z0 - sw.legs, body_box.z0), "switch_leg", METAL)
        for dx in (-3.25, 3.25)
        for dy in (-2.25, 2.25)
    ]
    return bd.Compound(children=[body, actuator, *legs], label="switch")


def lid_screws_shape(layout: Layout):
    """Two M3 self-tapping screws through the lid's pads into the rear bosses, heads flush in counterbores."""
    r = layout.rules
    seat = layout.envelope.height - r.screw_head_height
    screws = []
    for x, y in layout.lid_bosses:
        screw = z_cylinder(x, y, layout.boss_top - 8.0, seat, r.screw_core) + z_cylinder(x, y, seat, seat + r.screw_head_height, 5.5)
        screw.label, screw.color = "m3_screw", METAL
        screws.append(screw)
    return bd.Compound(children=screws, label="lid_screws")


@model
def uec3():
    return uec3_shape(LAYOUT)


@model
def aa_holder():
    return holder_shape(LAYOUT)


@model
def perfboard():
    return perfboard_shape(LAYOUT)


@model
def gy521():
    return gy521_shape(LAYOUT)


@model
def gy521_screws():
    return gy521_screws_shape(LAYOUT)


@model
def switch():
    return switch_shape(LAYOUT)


@model
def lid_screws():
    return lid_screws_shape(LAYOUT)


if __name__ == "__main__":
    uec3()
    aa_holder()
    perfboard()
    gy521()
    gy521_screws()
    switch()
    lid_screws()
