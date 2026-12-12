"""Sensor Node enclosure tub: one open-top print holding the electronics bay and the 3×AA holder.

Inline layout (ADR-0003, issue #14), front (+X) to back:
Front wall with the USB-C opening -> electronics bay (µEC3, GY-521, Antenna Keep-out, power perfboard)
-> bulkhead -> holder bay (cover and switch facing up) -> open back end over a low sill.
The electronics lid sits in a 2 mm step on the bay's walls.

Printed bottom-down in PLA, 0.4 mm nozzle, 0.2 mm layers.
Check: cad model dfm "$ID" --process printing --technology fdm --material pla
"""

import build123d as bd
from cad import model
from bd_materials import plastics
from bd_materials.processes import fdm

from geometry import block, span_block, top_edges, x_prism, y_prism, z_cylinder
from layout import Layout, compute_layout

LAYOUT = compute_layout()

ELEPHANT_FOOT = 0.4
TUB_COLOR = "#2b3440"
USB_RECESS_CHAMFER = 2.0
PEG_RELIEF = (3.0, 1.5)  # diameter, depth: USB-C receptacle pegs poke through the PCB
GY521_PILOT_DEPTH = 8.0
LID_PILOT_DEPTH = 12.0
FIN_FREE_EDGE_Z = 7.0  # above the floor: wires run along the channel floor under the fins
TIE_TUNNEL = (3.0, 2.5)  # zip-tie tunnel (along X, height)


def outer_body(layout: Layout):
    """Stepped silhouette: a 24 mm electronics head and a battery section 0.5 mm above the holder
    cover, joined by a 45° ramp; R4 plan corners, chamfered top edges and a V-groove at the lid line."""
    r = layout.rules
    env = layout.envelope
    body = bd.extrude(bd.RectangleRounded(env.length, env.width, r.corner_radius), env.height)
    body = bd.chamfer(body.edges().group_by(bd.Axis.Z)[0], ELEPHANT_FOOT)

    ramp = env.height - layout.holder_wall_top
    step = y_prism(-env.width, env.width, [
        (layout.back_outer_x - 1.0, layout.holder_wall_top),
        (layout.bulkhead_rear_x - ramp, layout.holder_wall_top),
        (layout.bulkhead_rear_x, env.height),
        (layout.bulkhead_rear_x, env.height + 1.0),
        (layout.back_outer_x - 1.0, env.height + 1.0),
    ])
    lid_seat = span_block(layout.bulkhead_rear_x, layout.front_outer_x + 1.0, -env.width, env.width, layout.lid_underside, env.height + 1.0)
    body = body - [step, lid_seat]

    lid_line = [e for e in top_edges(body, layout.lid_underside - 1e-3, skip_x=layout.bulkhead_rear_x) if e.bounding_box().max.Z < layout.lid_underside + 1e-3]
    body = bd.chamfer(lid_line, r.reveal_chamfer)
    battery_top = [e for e in top_edges(body, layout.holder_wall_top - 1e-3, skip_x=layout.bulkhead_rear_x) if e.bounding_box().min.X < layout.bulkhead_rear_x - 1e-3]
    return bd.chamfer(battery_top, r.top_chamfer)


def tub_shell(layout: Layout):
    """Outer body, both bays, the open back end and the USB-C port."""
    r = layout.rules
    env = layout.envelope
    half_inner = layout.inner_width / 2
    above = env.height + 1.0

    electronics_bay = span_block(layout.bulkhead_front_x, layout.front_inner_x, -half_inner, half_inner, layout.floor_top, above)
    holder_bay = span_block(layout.back_inner_x, layout.bulkhead_rear_x, -half_inner, half_inner, layout.floor_top, above)
    back_opening = span_block(
        layout.back_outer_x - 1.0, layout.back_inner_x + 0.01,
        -half_inner, half_inner,
        layout.floor_top + r.sill_height, above,
    )

    # the plug's overmold passes through the wall to reach the receptacle, which sits behind the PCB edge
    usb_y, usb_z = layout.usb_center
    opening_w, opening_h = r.usb_recess
    usb_opening = x_prism(
        layout.front_inner_x - 0.1, layout.front_outer_x + 0.1,
        chamfered_rectangle(usb_y, usb_z, opening_w, opening_h, USB_RECESS_CHAMFER),
    )

    return outer_body(layout) - [electronics_bay, holder_bay, back_opening, usb_opening]


def chamfered_rectangle(center_y: float, center_z: float, width: float, height: float, chamfer: float):
    """(y, z) outline of a rectangle with 45° corners: its roof corners print without support."""
    y0, y1 = center_y - width / 2, center_y + width / 2
    z0, z1 = center_z - height / 2, center_z + height / 2
    return [
        (y0 + chamfer, z0), (y1 - chamfer, z0), (y1, z0 + chamfer), (y1, z1 - chamfer),
        (y1 - chamfer, z1), (y0 + chamfer, z1), (y0, z1 - chamfer), (y0, z0 + chamfer),
    ]


def retention_features(layout: Layout):
    """Solids added to the shell: µEC3 pocket, GY-521 posts, perfboard locators, bosses, ribs, fins, tie anchor."""
    r = layout.rules
    z0 = layout.floor_top
    sink = 0.01  # overlap into the floor/walls so every feature fuses

    pad = layout.uec3_front_pad
    peg_reliefs = [z_cylinder(x, y, pad.z1 - PEG_RELIEF[1], pad.z1 + 1.0, PEG_RELIEF[0]) for x, y in layout.usb_pegs]
    features = [block(pad, "uec3_front_pad") - peg_reliefs, block(layout.uec3_module_pad, "uec3_module_pad")]
    features += [block(rail, "uec3_side_rail") for rail in layout.uec3_side_rails]

    features += [z_cylinder(x, y, z0 - sink, layout.gy521_post_top, r.post_diameter) for x, y in layout.gy521_holes]
    features.append(block(layout.gy521_rest_pad, "gy521_rest_pad"))

    features += [z_cylinder(x, y, z0 - sink, layout.boss_top, 2 * r.boss_radius) for x, y in layout.lid_bosses]

    pocket = layout.perfboard
    board_cut = span_block(pocket.x0 - r.fit, pocket.x1 + r.fit, pocket.y0 - r.fit, pocket.y1 + r.fit, pocket.z0, layout.envelope.height)
    features += [block(locator, "perfboard_locator") - board_cut for locator in layout.perfboard_locators]

    rib_y = -layout.inner_width / 2 + r.fit + r.crush_rib_bite - r.crush_rib_radius
    rib_top = z0 + layout.parts.holder.height - 3.0
    features += [z_cylinder(x, rib_y, z0 - sink, rib_top, 2 * r.crush_rib_radius) for x in layout.holder_rib_xs]

    y_wall = layout.inner_width / 2 + sink
    y_free = layout.holder.y1 + 0.1
    fin_depth = y_wall - y_free
    free_bottom = z0 + FIN_FREE_EDGE_Z
    fin_top = layout.holder_wall_top - r.top_chamfer
    fin_profile = [(y_free, free_bottom), (y_wall, free_bottom - fin_depth), (y_wall, fin_top), (y_free, fin_top)]
    features += [x_prism(x - r.fin_length / 2, x + r.fin_length / 2, fin_profile) for x in layout.holder_fin_xs]

    anchor = layout.tie_anchor
    tunnel_x = anchor.center[0]
    tunnel = span_block(tunnel_x - TIE_TUNNEL[0] / 2, tunnel_x + TIE_TUNNEL[0] / 2, anchor.y0 - 1, anchor.y1 + 1, z0 - 1, z0 + TIE_TUNNEL[1])
    features.append(block(anchor, "tie_anchor") - tunnel)
    return features


def retention_cuts(layout: Layout):
    """Pilot holes for the M3 self-tapping screws, the bulkhead wire notch and the lid hook slots."""
    r = layout.rules
    cuts = [
        z_cylinder(x, y, layout.gy521_post_top - GY521_PILOT_DEPTH, layout.gy521_post_top + 1.0, r.pilot_diameter)
        for x, y in layout.gy521_holes
    ]
    cuts += [
        z_cylinder(x, y, layout.boss_top - LID_PILOT_DEPTH, layout.boss_top + 1.0, r.pilot_diameter)
        for x, y in layout.lid_bosses
    ]
    # room for the lid's screw pads (also lowers the bulkhead locally)
    # a round-fronted slot running straight out through the bulkhead: no sliver, no knife edge
    pocket_radius = r.lid_pad_diameter / 2 + r.fit
    for x, y in layout.lid_bosses:
        run = x - (layout.bulkhead_rear_x - 0.5)
        outline = bd.Pos(x, y) * bd.Circle(pocket_radius) + bd.Pos(x - run / 2, y) * bd.Rectangle(run, 2 * pocket_radius)
        cuts.append(bd.Pos(0, 0, layout.boss_top) * bd.extrude(outline, layout.envelope.height + 1.0 - layout.boss_top))
    cuts.append(block(layout.wire_notch, "wire_notch"))
    cuts += [block(slot, "hook_slot") for slot in layout.hook_slots]
    return cuts


def tub_shape(layout: Layout):
    tub = bd.Part() + [tub_shell(layout), *retention_features(layout)]
    tub = tub - retention_cuts(layout)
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
