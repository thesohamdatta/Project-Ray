"""Electronics lid and button plunger for the Sensor Node enclosure.

The lid closes the electronics bay only: two hooks engage slots in the Front wall, two M3
self-tapping screws go into the tub's rear bosses. It carries a shrouded light port over the
µEC3's own LEDs (GPIO6 is not on a header pin), the 6x6 calibrate switch in a socket under a captured printed
plunger, a rib that backs the USB-C receptacle against plug insertion force, and debossed
Body Frame X/Y arrows above the GY-521.

Printed top face down (lid_print), PLA, 0.4 mm nozzle; the plunger prints flange down.
Check: cad model dfm "$ID" --process printing --technology fdm --material pla
"""

import math

import build123d as bd
from cad import model
from bd_materials import plastics
from bd_materials.processes import fdm

from geometry import block, span_block, top_edges, z_cylinder
from layout import Box, Layout, compute_layout

LAYOUT = compute_layout()

LID_COLOR = "#3a4656"
PLUNGER_COLOR = "#ff7b29"  # matches the Live Viewer's accent
MARK_DEPTH = 0.6
GLYPH_STROKE = 1.4  # bar-glyph letters: font text fails FDM's 0.8 mm minimum at this size
GLYPH_SIZE = 5.0


def lid_plate(layout: Layout):
    """The 2 mm plate over the bay: flush with the outer walls, rounded at the Front corners."""
    r = layout.rules
    env = layout.envelope
    x0 = layout.bulkhead_rear_x + r.fit
    plate = span_block(x0, layout.front_outer_x, -env.width / 2, env.width / 2, layout.lid_underside, env.height)
    front_edges = plate.edges().filter_by(bd.Axis.Z).filter_by_position(bd.Axis.X, layout.front_outer_x - 0.01, layout.front_outer_x + 0.01)
    plate = bd.fillet(front_edges, r.corner_radius)
    plate = bd.chamfer(top_edges(plate, env.height - 1e-3), r.top_chamfer)
    # outer bottom edges (not the rear one, which sits over the bulkhead): the lid half of the V-groove
    underside = [
        e for e in plate.edges()
        if e.bounding_box().max.Z < layout.lid_underside + 1e-3 and not (e.bounding_box().max.X < x0 + 1e-3)
    ]
    return bd.chamfer(underside, r.reveal_chamfer)


def lid_skirts(layout: Layout):
    """Locating skirts inside the left and right walls, ahead of the LED tube and button socket."""
    r = layout.rules
    outer = layout.inner_width / 2 - r.fit
    inner = outer - r.skirt
    x0 = layout.button_socket.x1 + 1.0
    x1 = layout.front_inner_x - r.fit
    z0 = layout.lid_underside - r.skirt_height
    return [span_block(x0, x1, side * inner, side * outer, z0, layout.lid_underside + 0.01) for side in (1, -1)]


def lid_hooks(layout: Layout):
    """L-shaped hooks: a leg inside the Front wall and a tab that enters the wall slot."""
    r = layout.rules
    hooks = []
    for y, slot in zip(layout.hook_ys, layout.hook_slots):
        leg = span_block(
            layout.front_inner_x - r.fit - r.hook_leg, layout.front_inner_x - r.fit,
            y - r.hook_width / 2, y + r.hook_width / 2,
            slot.z0, layout.lid_underside + 0.01,
        )
        tab = span_block(
            layout.front_inner_x - r.fit - 0.01, slot.x1 - r.hook_clearance,
            y - r.hook_width / 2, y + r.hook_width / 2,
            slot.z0 + r.hook_clearance, slot.z1 - r.hook_clearance,
        )
        hooks += [leg, tab]
    return hooks


def button_socket(layout: Layout):
    """Square pocket for the tactile switch with a round cavity above it for the plunger flange."""
    r = layout.rules
    socket = block(layout.button_socket, "button_socket")
    x, y = layout.button_xy
    sw = layout.switch_body
    pocket_half = layout.parts.switch.body / 2 + r.socket_fit
    pocket = span_block(x - pocket_half, x + pocket_half, y - pocket_half, y + pocket_half, sw.z0 - 1.0, sw.z1 + 0.01)
    cavity = z_cylinder(x, y, sw.z1, layout.lid_underside + 0.01, r.plunger_cavity)
    return socket - [pocket, cavity]


def y_stadium(x: float, y: float, size_x: float, size_y: float, z0: float, z1: float):
    """A vertical slot with round ends, long along Y (the light port and its well)."""
    slot = bd.Rot(0, 0, 90) * bd.SlotOverall(size_y, size_x)
    return bd.Pos(x, y, z0) * bd.extrude(slot, z1 - z0)


def arrow(x0: float, y0: float, length: float, direction: str, shaft: float = 1.4, head: float = 3.6):
    """A flat arrow polygon from (x0, y0) along +X or +Y, as a face on the XY plane."""
    head_length = head * 0.9
    along = [(0, -shaft / 2), (length - head_length, -shaft / 2), (length - head_length, -head / 2), (length, 0),
             (length - head_length, head / 2), (length - head_length, shaft / 2), (0, shaft / 2)]
    if direction == "x":
        points = [(x0 + a, y0 + b) for a, b in along]
    else:
        points = [(x0 - b, y0 + a) for a, b in along]
    return bd.make_face(bd.Polyline(*points, close=True))


def stroke_between(p0: tuple[float, float], p1: tuple[float, float], stroke: float = GLYPH_STROKE):
    """A stroke from p0 to p1 with flat ends (joints get a round node), as a face on the XY plane."""
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    length = math.hypot(dx, dy)
    center = ((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)
    return bd.Pos(*center) * bd.Rot(0, 0, math.degrees(math.atan2(dy, dx))) * bd.Rectangle(length, stroke)


def glyph(letter: str, cx: float, cy: float, size: float = GLYPH_SIZE):
    """X or Y drawn as strokes joined by round nodes, so no sliver or knife edge is left to print."""
    half = size / 2
    node = bd.Pos(cx, cy) * bd.Circle(GLYPH_STROKE / 2)
    if letter == "X":
        return [
            stroke_between((cx - half, cy - half), (cx + half, cy + half)),
            stroke_between((cx - half, cy + half), (cx + half, cy - half)),
        ]
    if letter == "Y":
        return [
            stroke_between((cx, cy), (cx - half, cy + half)),
            stroke_between((cx, cy), (cx + half, cy + half)),
            stroke_between((cx, cy), (cx, cy - half)),
            node,
        ]
    raise ValueError(letter)


def debossed_marks(layout: Layout):
    """Body Frame X/Y arrows and letters over the GY-521, cut into the top face."""
    top = layout.envelope.height
    x, y = layout.axis_mark_xy
    faces = [arrow(x - 4.0, y, 12.0, "x"), arrow(x - 4.0, y, 9.0, "y")]
    cutters = [bd.Pos(0, 0, top - MARK_DEPTH) * bd.extrude(face, MARK_DEPTH + 0.1) for face in faces]
    letters = [("X", x + 6.0, y - 6.0), ("Y", x - 9.0, y + 6.5)]  # X under its arrow tip, inside the Front edge
    for char, lx, ly in letters:
        for stroke in glyph(char, lx, ly):
            cutters.append(bd.Pos(0, 0, top - MARK_DEPTH) * bd.extrude(stroke, MARK_DEPTH + 0.1))
    return cutters


def lid_shape(layout: Layout):
    r = layout.rules
    env = layout.envelope
    port_x, port_y = layout.light_port_xy
    button_x, button_y = layout.button_xy
    lid = bd.Part() + [
        lid_plate(layout),
        *lid_skirts(layout),
        *lid_hooks(layout),
        block(layout.light_shroud, "light_shroud"),
        button_socket(layout),
        block(layout.usb_backer_rib, "usb_backer_rib"),
        *[z_cylinder(x, y, layout.boss_top, layout.lid_underside + 0.01, r.lid_pad_diameter) for x, y in layout.lid_bosses],
    ]
    holes = [z_cylinder(x, y, layout.boss_top - 1.0, env.height + 1.0, r.screw_clearance) for x, y in layout.lid_bosses]
    holes += [
        z_cylinder(x, y, env.height - r.screw_head_height, env.height + 1.0, r.counterbore_diameter)
        for x, y in layout.lid_bosses
    ]
    button_well_d, button_well_depth = r.button_well
    port_y_size, port_x_size = r.light_port
    holes.append(y_stadium(port_x, port_y, port_x_size, port_y_size, layout.light_shroud.z0 - 1.0, env.height + 1.0))
    well = r.light_well_margin
    holes.append(
        y_stadium(port_x, port_y, port_x_size + 2 * well, port_y_size + 2 * well, env.height - r.light_well_depth, env.height + 1.0)
    )
    holes.append(z_cylinder(button_x, button_y, env.height - button_well_depth, env.height + 1.0, button_well_d))
    holes.append(z_cylinder(button_x, button_y, layout.lid_underside - 0.5, env.height + 1.0, r.plunger_hole))
    lid = lid - [*holes, *debossed_marks(layout)]
    lid.label = "lid"
    lid.material = plastics.pla(process=fdm(layer_height_mm=0.2))
    lid.color = LID_COLOR
    return lid


def plunger_shape(layout: Layout):
    """Captured button cap: flange under the lid, shaft 1 mm proud of its finger well (flush with the lid)."""
    r = layout.rules
    x, y = layout.button_xy
    flange_bottom = layout.lid_underside - r.plunger_flange_thickness
    flange = z_cylinder(x, y, flange_bottom, layout.lid_underside, r.plunger_flange)
    shaft = z_cylinder(x, y, layout.lid_underside - 0.01, layout.plunger_top, r.plunger_shaft)
    plunger = flange + shaft
    plunger.label = "plunger"
    plunger.material = plastics.pla(process=fdm(layer_height_mm=0.2))
    plunger.color = PLUNGER_COLOR
    return plunger


def lid_print_shape(layout: Layout):
    """The lid turned top-face-down on the bed, as it prints."""
    lid = lid_shape(layout)
    flipped = bd.Rot(180, 0, 0) * lid
    flipped = bd.Pos(0, 0, -flipped.bounding_box().min.Z) * flipped
    flipped.label = "lid"
    return flipped


@model
def lid():
    return lid_shape(LAYOUT)


@model
def plunger():
    return plunger_shape(LAYOUT)


@model
def lid_print():
    return lid_print_shape(LAYOUT)


if __name__ == "__main__":
    lid()
    plunger()
    lid_print()
