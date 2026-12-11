"""Sensor Node enclosure tub: one open-top print holding the electronics bay and the 3×AA holder.

Inline layout (ADR-0003, issue #14), front (+X) to back:
Front wall with USB-C port -> electronics bay (µEC3, GY-521, Antenna Keep-out, power perfboard)
-> bulkhead -> holder bay (cover and switch facing up) -> open back end over a low sill.
The electronics lid sits in a 2 mm step on the bay's walls.

Printed bottom-down in PLA, 0.4 mm nozzle, 0.2 mm layers.
Check: cad model dfm "$ID" --process printing --technology fdm --material pla
"""

import build123d as bd
from cad import model
from bd_materials import plastics
from bd_materials.processes import fdm

from geometry import span_block, x_slot
from layout import Layout, compute_layout

LAYOUT = compute_layout()

SILL_HEIGHT = 6.0  # back sill above the floor: stops the holder sliding out, clears the cover
ELEPHANT_FOOT = 0.4
TUB_COLOR = "#2b3440"


def tub_shell(layout: Layout):
    """Outer body, both bays, the lid step, the open back end and the USB-C port."""
    r = layout.rules
    env = layout.envelope
    half_inner = layout.inner_width / 2
    above = env.height + 1.0

    body = bd.extrude(bd.RectangleRounded(env.length, env.width, r.corner_radius), env.height)
    body = bd.chamfer(body.edges().group_by(bd.Axis.Z)[0], ELEPHANT_FOOT)

    electronics_bay = span_block(layout.bulkhead_front_x, layout.front_inner_x, -half_inner, half_inner, layout.floor_top, above)
    holder_bay = span_block(layout.back_inner_x, layout.bulkhead_rear_x, -half_inner, half_inner, layout.floor_top, above)
    lid_step = span_block(
        layout.bulkhead_rear_x, layout.front_outer_x + 1.0,
        -env.width, env.width,
        layout.lid_underside, above,
    )
    back_opening = span_block(
        layout.back_outer_x - 1.0, layout.back_inner_x + 0.01,
        -half_inner, half_inner,
        layout.floor_top + SILL_HEIGHT, above,
    )

    usb_y, usb_z = layout.usb_center
    window_w, window_h = r.usb_window
    recess_w, recess_h = r.usb_recess
    usb_window = x_slot(layout.front_inner_x - 0.1, layout.front_outer_x + 0.1, usb_y, usb_z, window_w, window_h, window_h / 2)
    usb_recess = x_slot(
        layout.front_inner_x + r.usb_port_wall, layout.front_outer_x + 0.1,
        usb_y, usb_z, recess_w, recess_h, 2.0,
    )

    return body - [electronics_bay, holder_bay, lid_step, back_opening, usb_window, usb_recess]


def tub_shape(layout: Layout):
    tub = tub_shell(layout)
    tub.label = "tub"
    tub.material = plastics.pla(process=fdm(layer_height_mm=0.2))
    tub.color = TUB_COLOR
    return tub


@model
def tub():
    shape = tub_shape(LAYOUT)
    size = shape.bounding_box().size
    env = LAYOUT.envelope
    assert abs(size.X - env.length) < 1e-3 and abs(size.Y - env.width) < 1e-3 and abs(size.Z - env.height) < 1e-3, size
    return shape


if __name__ == "__main__":
    tub()
