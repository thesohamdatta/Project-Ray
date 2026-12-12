"""Sensor Node enclosure layout: measured parts + design rules -> placements + rule violations.

Kernel-free (no build123d import) so the rules are testable with plain pytest.
Every CAD model reads its numbers from `compute_layout(...)`; nothing else holds a dimension.

Frame (= Body Frame, GLOSSARY.md): +X out of the Front (USB-C wall), +Y to the left, +Z up.
Origin: centre of the tub's footprint, Z = 0 on the print bed. Units: millimetres.

Values tagged LISTING come from datasheets/vendor listings and must be caliper-verified
before printing (see cad/README.md). The rules were validated with the throwaway
prototype on branch `prototype/enclosure-layout` (issue #15).
"""

from __future__ import annotations

from dataclasses import dataclass, field, replace
import math
from typing import Literal

PITCH = 2.54  # 0.1" perfboard / header pitch


# --------------------------------------------------------------------------- parts


@dataclass(frozen=True, slots=True)
class HolderSpec:
    """3x AA holder with switch and slide-off cover (LISTING: Robu.in 68 x 48 x 18)."""

    length: float = 68.0
    width: float = 48.0
    height: float = 18.0
    leads_exit: Literal["back", "front"] = "back"


@dataclass(frozen=True, slots=True)
class Uec3Spec:
    """µEDesign µEC3 (ESP32-C3-WROOM-02).

    PHOTO = measured from the vendor's front/back photos, scaled by the 2.54 mm header pitch
    (docs/research/enclosure-refs/uec3_measured.md). DATASHEET = ESP32-C3-WROOM-02 datasheet v1.7,
    Figure 10-1. "Lateral" offsets are along +Y (toward the 3v3/G/4/5/7/5V/G/9/8 pin column) from
    the board centreline; "from front" is back from the USB-C edge. Caliper-verify before printing.
    """

    width: float = 27.9  # PHOTO, across the header rows (vendor rounds to 27)
    depth: float = 24.6  # PHOTO, USB-C edge to antenna edge (vendor rounds to 24)
    pcb: float = 1.6
    antenna_overhang: float = 5.0  # PHOTO, module antenna past the PCB rear edge
    module_length: float = 20.0  # DATASHEET
    module_width: float = 18.0  # DATASHEET
    module_thickness: float = 3.2  # DATASHEET, module PCB + shield can
    module_pcb: float = 0.8  # DATASHEET: the antenna area is this bare PCB only
    shield_size: tuple[float, float] = (12.37, 15.7)  # DATASHEET (along the module, across it)
    shield_from_module_front: float = 0.71  # DATASHEET
    antenna_region: float = 6.0  # DATASHEET
    usb_width: float = 9.3  # PHOTO, receptacle shell
    usb_height: float = 3.26  # typical top-mount USB-C receptacle
    usb_length: float = 7.9  # PHOTO
    usb_inset: float = 0.3  # PHOTO, receptacle mouth behind the PCB front edge
    usb_lateral_offset: float = 1.05  # PHOTO, port is off the board centreline
    usb_pegs_from_front: float = 7.1  # PHOTO (back), receptacle locating pegs through the PCB
    usb_peg_spacing: float = 5.9
    button_size: float = 4.9  # PHOTO, RST and BOOT tactile switch bodies
    button_height: float = 6.0  # ASSUMED worst case for a tall-actuator 4.5 mm SMD switch
    buttons: tuple[tuple[float, float], ...] = ((22.2, -2.6), (16.5, -2.6))  # PHOTO: RST, BOOT (from front, lateral)
    leds: tuple[tuple[float, float], ...] = ((16.6, 2.8), (16.7, 5.1))  # PHOTO: the two onboard LEDs
    small_parts: float = 1.2  # tallest part other than the buttons and the receptacle
    pins_below_pcb: float = 8.5  # header plastic 2.5 + long pin 6.0, pointing down (PHOTO: pins down)
    header_row_spacing: float = 23.7  # PHOTO, off the 2.54 mm grid
    header_pins: int = 9
    first_pin_from_rear: float = 1.66  # PHOTO, first pin centre from the antenna edge

    @property
    def top_parts(self) -> float:
        return self.button_height


@dataclass(frozen=True, slots=True)
class Gy521Spec:
    """GY-521 MPU-6050 breakout (LISTING ~21 x 16, Ø3 holes on the edge opposite the header)."""

    length: float = 21.0  # along the header row (X)
    width: float = 16.0  # header edge -> hole edge (Y)
    pcb: float = 1.6
    parts: float = 1.2
    pins_direction: Literal["down", "up"] = "down"
    pins_length: float = 8.5  # plastic + long pin
    hole_diameter: float = 3.0
    hole_spacing: float = 15.24
    hole_edge_offset: float = 2.5  # hole centre from the hole-side edge
    header_edge_offset: float = 1.27  # pin-row centre from the header-side edge


@dataclass(frozen=True, slots=True)
class PerfboardSpec:
    """Power perfboard cut from the kit's 12 x 18 cm board: MCP1825S flat, 1N5819, caps."""

    holes_x: int = 6
    holes_y: int = 12
    thickness: float = 1.6
    parts_height: float = 6.5  # tallest part above the board (TO-220 flat / lying electrolytic)

    @property
    def depth(self) -> float:
        return self.holes_x * PITCH

    @property
    def width(self) -> float:
        return self.holes_y * PITCH


@dataclass(frozen=True, slots=True)
class SwitchSpec:
    """6 x 6 x 5 mm THT tactile switch (kit)."""

    body: float = 6.0
    body_height: float = 3.5
    actuator_diameter: float = 3.5
    actuator_height: float = 1.5
    legs: float = 3.5


@dataclass(frozen=True, slots=True)
class Parts:
    holder: HolderSpec = field(default_factory=HolderSpec)
    uec3: Uec3Spec = field(default_factory=Uec3Spec)
    gy521: Gy521Spec = field(default_factory=Gy521Spec)
    perfboard: PerfboardSpec = field(default_factory=PerfboardSpec)
    switch: SwitchSpec = field(default_factory=SwitchSpec)


# --------------------------------------------------------------------------- rules


@dataclass(frozen=True, slots=True)
class Rules:
    wall: float = 2.0
    floor: float = 2.0
    lid: float = 2.0
    fit: float = 0.3  # per-side FDM clearance
    corner_radius: float = 4.0  # plan corners; keeps >= 1.1 mm wall at the square inner corners
    design_height: float = 24.0
    keepout_metal: float = 15.0  # Espressif HW guidelines: antenna clearance in the housing
    keepout_plastic: float = 5.0  # ADR-0003 engineering judgement
    wire_solder: float = 1.5  # room under pin tips for soldered wires
    headroom: float = 1.0  # tallest part -> lid underside
    usb_gap_to_wall: float = 0.1
    # the receptacle mouth sits 0.3 mm behind the PCB edge, so the opening passes the plug's
    # overmold through the wall: plugs up to 13 x 7.5 mm seat fully
    usb_recess: tuple[float, float] = (13.0, 7.5)
    front_wall_above_recess: float = 0.8
    wire_channel: float = 3.0
    lead_bend_gap: float = 3.0
    perf_standoff: float = 3.0
    perf_gap: float = 1.0
    bulkhead: float = 2.4
    boss_radius: float = 3.25
    boss_inset: float = 1.8  # boss centre ahead of the bulkhead: counterbores clear the lid's rear edge
    boss_gap: float = 0.8  # perfboard edge -> lid boss: an FDM-printable gap
    pilot_diameter: float = 2.5  # M3 self-tapping into PLA
    screw_clearance: float = 3.4
    screw_core: float = 2.4
    rail: float = 1.2
    foam_tape: float = 1.0
    bed_length: float = 150.0
    post_diameter: float = 6.0  # GY-521 posts
    locator_lip: float = 1.5  # perfboard corner locators: lip beyond the board
    locator_shelf: float = 1.8  # ... and shelf under the board corner (keep the corner holes unsoldered)
    crush_rib_radius: float = 0.6
    crush_rib_bite: float = 0.2  # interference with the holder side
    fin_length: float = 6.0
    wire_notch_depth: float = 8.0
    sill_height: float = 6.0
    # lid
    light_port: tuple[float, float] = (4.4, 2.2)  # slot over the two onboard LEDs (along Y, along X)
    light_port_wall: float = 0.8
    light_port_above_pcb: float = 2.0  # shroud stops this far above the PCB (clears 1.2 mm parts)
    plunger_hole: float = 6.0
    plunger_shaft: float = 5.6
    plunger_flange: float = 7.0
    plunger_flange_thickness: float = 1.0
    plunger_cavity: float = 7.4
    plunger_proud: float = 0.5
    socket_wall: float = 0.9
    socket_fit: float = 0.1  # tactile switch press-fit in its square pocket
    hook_width: float = 3.2
    hook_leg: float = 1.2
    hook_slot_depth: float = 1.2
    hook_slot_height: float = 1.8
    hook_clearance: float = 0.2
    backer_rib: float = 1.5
    backer_gap: float = 0.5  # receptacle length is photo-measured: leave room
    skirt: float = 1.2
    skirt_height: float = 2.0
    # industrial-design details
    holder_reveal: float = 0.5  # battery-section walls stand this far above the holder cover
    top_chamfer: float = 0.8  # outer top edges
    reveal_chamfer: float = 0.5  # V-groove shadow line at the lid parting line
    lid_pad: float = 1.5  # screw pads under the lid so the heads sit flush
    lid_pad_diameter: float = 7.4
    counterbore_diameter: float = 6.2  # M3 pan head 5.5 x 2.0
    screw_head_height: float = 2.0
    light_well_margin: float = 1.2  # shallow well around the light port
    light_well_depth: float = 0.6
    button_well: tuple[float, float] = (11.0, 0.8)
    plunger_travel_above_well: float = 1.0


DEFAULT_RULES = Rules()
LISTING_PARTS = Parts()


# --------------------------------------------------------------------------- geometry values


@dataclass(frozen=True, slots=True)
class Box:
    x0: float
    x1: float
    y0: float
    y1: float
    z0: float
    z1: float

    @property
    def size(self) -> tuple[float, float, float]:
        return (self.x1 - self.x0, self.y1 - self.y0, self.z1 - self.z0)

    @property
    def center(self) -> tuple[float, float, float]:
        return ((self.x0 + self.x1) / 2, (self.y0 + self.y1) / 2, (self.z0 + self.z1) / 2)

    def intersects(self, other: Box) -> bool:
        return (
            self.x0 < other.x1 and self.x1 > other.x0
            and self.y0 < other.y1 and self.y1 > other.y0
            and self.z0 < other.z1 and self.z1 > other.z0
        )

    def distance_to(self, other: Box) -> float:
        def gap(lo1: float, hi1: float, lo2: float, hi2: float) -> float:
            return max(0.0, lo2 - hi1, lo1 - hi2)

        return math.hypot(
            gap(self.x0, self.x1, other.x0, other.x1),
            gap(self.y0, self.y1, other.y0, other.y1),
            gap(self.z0, self.z1, other.z0, other.z1),
        )


@dataclass(frozen=True, slots=True)
class Envelope:
    length: float
    width: float
    height: float


@dataclass(frozen=True, slots=True)
class Violation:
    rule: str
    detail: str


@dataclass(frozen=True, slots=True)
class Layout:
    parts: Parts
    rules: Rules
    envelope: Envelope
    min_height: float
    # tub skeleton (X values)
    front_outer_x: float
    front_inner_x: float
    bulkhead_front_x: float
    bulkhead_rear_x: float
    back_inner_x: float
    back_outer_x: float
    inner_width: float
    channel_width: float
    floor_top: float
    lid_underside: float
    holder_wall_top: float  # battery-section wall height (stepped silhouette)
    boss_top: float  # lid bosses stop under the lid's screw pads
    plunger_top: float
    # components
    uec3_center_y: float
    uec3_pcb: Box
    uec3_module: Box
    uec3_shield: Box
    antenna: Box
    usb_receptacle: Box
    usb_center: tuple[float, float]  # (y, z)
    header_pin_rows_y: tuple[float, float]
    header_pins_x: tuple[float, ...]
    keepout: Box
    gy521_pcb: Box
    gy521_holes: tuple[tuple[float, float], ...]
    gy521_pins_y: float
    gy521_post_top: float
    perfboard: Box  # board only
    perfboard_parts: Box  # board + parts envelope (metal for the keep-out)
    perfboard_locators: tuple[Box, ...]
    holder: Box
    lid_bosses: tuple[tuple[float, float], ...]
    # tub retention features
    uec3_front_pad: Box
    usb_pegs: tuple[tuple[float, float], ...]
    uec3_module_pad: Box
    uec3_side_rails: tuple[Box, ...]
    gy521_rest_pad: Box
    holder_rib_xs: tuple[float, ...]
    holder_fin_xs: tuple[float, ...]
    wire_notch: Box
    tie_anchor: Box
    # lid features
    button_xy: tuple[float, float]
    button_socket: Box
    switch_body: Box  # tactile switch body as fitted
    light_port_xy: tuple[float, float]
    light_shroud: Box
    usb_backer_rib: Box
    hook_ys: tuple[float, ...]
    hook_slots: tuple[Box, ...]
    axis_mark_xy: tuple[float, float]
    violations: list[Violation]

    @property
    def uec3_supports(self) -> tuple[Box, ...]:
        return (self.uec3_front_pad, self.uec3_module_pad, *self.uec3_side_rails)


# --------------------------------------------------------------------------- the rules engine


def compute_layout(parts: Parts = LISTING_PARTS, rules: Rules = DEFAULT_RULES) -> Layout:
    """Place every part from the measured sizes and report each broken design rule."""
    r, h, u, g, p = rules, parts.holder, parts.uec3, parts.gy521, parts.perfboard

    channel = r.wire_channel if h.leads_exit == "back" else 0.0
    inner_width = h.width + 2 * r.fit + channel
    y_right, y_left = -inner_width / 2, inner_width / 2
    z0 = r.floor

    # --- distances measured back from the Front wall's inner face ("d")
    uec3_y = y_right + max(r.fit + u.width / 2, r.keepout_plastic + u.module_width / 2)
    pcb_front_d = r.usb_gap_to_wall
    pcb_rear_d = pcb_front_d + u.depth
    antenna_root_d = pcb_rear_d - (u.antenna_region - u.antenna_overhang)
    antenna_tip_d = pcb_rear_d + u.antenna_overhang
    module_front_d = antenna_tip_d - u.module_length

    perf_front_d = antenna_tip_d + r.keepout_metal + r.perf_gap
    perf_rear_d = perf_front_d + p.depth
    bulkhead_front_d = perf_rear_d + r.perf_gap
    bulkhead_rear_d = bulkhead_front_d + r.bulkhead
    holder_front_d = bulkhead_rear_d + r.fit
    holder_rear_d = holder_front_d + h.length
    back_inner_d = holder_rear_d + (r.lead_bend_gap if h.leads_exit == "back" else r.fit)

    length = r.wall + back_inner_d + r.wall
    width = inner_width + 2 * r.wall
    height = r.design_height
    front_inner_x = length / 2 - r.wall

    def x_of(d: float) -> float:
        return front_inner_x - d

    def x_span(d_front: float, d_rear: float) -> tuple[float, float]:
        return (x_of(d_rear), x_of(d_front))

    # --- heights
    pcb_bottom = z0 + max(
        u.pins_below_pcb + r.wire_solder,  # header pins + soldered wires
        r.keepout_plastic + u.module_pcb,  # antenna (bare module PCB) clear of the floor
        u.module_thickness + 1.0,  # shield can clear of the floor
    )
    pcb_top = pcb_bottom + u.pcb
    usb_z = pcb_top + u.usb_height / 2

    gy_post_top = z0 + (g.pins_length + r.wire_solder if g.pins_direction == "down" else r.perf_standoff)
    gy_top = gy_post_top + g.pcb + (g.parts if g.pins_direction == "down" else g.pins_length + r.wire_solder)
    gy_bottom = gy_post_top - (g.pins_length if g.pins_direction == "down" else 0.0)

    perf_bottom = z0 + r.perf_standoff
    perf_parts_top = perf_bottom + p.thickness + p.parts_height

    tallest = max(pcb_top + u.usb_height, pcb_top + u.top_parts, gy_top, perf_parts_top)
    usb_recess_top = usb_z + r.usb_recess[1] / 2
    min_height = max(
        tallest + r.headroom + r.lid,
        usb_recess_top + r.front_wall_above_recess + r.lid,
        z0 + h.height,
    )
    lid_underside = height - r.lid

    # --- boxes (world frame)
    uec3_pcb = Box(*x_span(pcb_front_d, pcb_rear_d), uec3_y - u.width / 2, uec3_y + u.width / 2, pcb_bottom, pcb_top)
    uec3_module = Box(
        *x_span(module_front_d, antenna_tip_d),
        uec3_y - u.module_width / 2, uec3_y + u.module_width / 2,
        pcb_bottom - u.module_thickness, pcb_bottom,
    )
    antenna = replace(uec3_module, x0=x_of(antenna_tip_d), x1=x_of(antenna_root_d), z0=pcb_bottom - u.module_pcb)
    shield_front_d = module_front_d + u.shield_from_module_front
    uec3_shield = Box(
        *x_span(shield_front_d, shield_front_d + u.shield_size[0]),
        uec3_y - u.shield_size[1] / 2, uec3_y + u.shield_size[1] / 2,
        pcb_bottom - u.module_thickness, pcb_bottom - u.module_pcb,
    )
    usb_y = uec3_y + u.usb_lateral_offset
    usb_receptacle = Box(
        *x_span(pcb_front_d + u.usb_inset, pcb_front_d + u.usb_inset + u.usb_length),
        usb_y - u.usb_width / 2, usb_y + u.usb_width / 2,
        pcb_top, pcb_top + u.usb_height,
    )
    keepout = Box(
        antenna.x0 - r.keepout_metal, antenna.x1,
        antenna.y0 - r.keepout_metal, antenna.y1 + r.keepout_metal,
        antenna.z0 - r.keepout_metal, antenna.z1 + r.keepout_metal,
    )
    half_row = u.header_row_spacing / 2
    header_pins_x = tuple(
        x_of(pcb_rear_d - u.first_pin_from_rear - i * PITCH) for i in range(u.header_pins)
    )

    gy_y0 = uec3_pcb.y1 + r.fit + r.rail + r.fit
    gy_d0 = pcb_front_d + 1.0
    gy521_pcb = Box(*x_span(gy_d0, gy_d0 + g.length), gy_y0, gy_y0 + g.width, gy_post_top, gy_post_top + g.pcb)
    gy_cx = gy521_pcb.center[0]
    hole_y = gy521_pcb.y1 - g.hole_edge_offset
    gy521_holes = ((gy_cx + g.hole_spacing / 2, hole_y), (gy_cx - g.hole_spacing / 2, hole_y))
    gy521_metal = replace(gy521_pcb, z0=gy_bottom, z1=gy_top)

    perfboard = Box(*x_span(perf_front_d, perf_rear_d), -p.width / 2, p.width / 2, perf_bottom, perf_bottom + p.thickness)
    perfboard_parts = replace(perfboard, z0=z0, z1=perf_parts_top)

    holder = Box(*x_span(holder_front_d, holder_rear_d), y_right + r.fit, y_right + r.fit + h.width, z0, z0 + h.height)

    boss_y = p.width / 2 + r.boss_gap + r.boss_radius
    boss_x = x_of(bulkhead_front_d - r.boss_inset)
    lid_bosses = ((boss_x, boss_y), (boss_x, -boss_y))

    # --- tub retention features
    pad_clear_of_antenna_x = antenna.x1 + r.keepout_plastic + 0.5
    uec3_front_pad = Box(
        uec3_module.x1 + 0.5, front_inner_x,
        uec3_y - 7.5, uec3_y + 7.5,
        z0, pcb_bottom - r.foam_tape,
    )
    uec3_module_pad = Box(
        max(pad_clear_of_antenna_x, uec3_shield.x0 + 1.0), uec3_shield.x1 - 1.0,
        uec3_y - 6.0, uec3_y + 6.0,
        z0, uec3_shield.z0 - 0.2,
    )
    peg_x = uec3_pcb.x1 - u.usb_pegs_from_front
    usb_pegs = tuple((peg_x, usb_y + side * u.usb_peg_spacing / 2) for side in (1, -1))
    rail_y0 = uec3_pcb.y1 + r.fit
    rail_segments_d = ((1.0, 6.0), (11.0, antenna_root_d - r.keepout_plastic - 0.5))
    uec3_side_rails = tuple(
        Box(*x_span(d_front, d_rear), rail_y0, rail_y0 + r.rail, z0, pcb_top + 1.0) for d_front, d_rear in rail_segments_d
    )
    gy521_rest_pad = Box(
        gy_cx - 6.0, gy_cx + 6.0,
        gy521_pcb.y0 + 3.2, gy521_pcb.y0 + 7.0,
        z0, gy_post_top,
    )

    half_perf = p.width / 2
    perfboard_locators = []
    for side in (1, -1):
        inner_y, outer_y = side * (half_perf - r.locator_shelf), side * (half_perf + r.locator_lip)
        perfboard_locators.append(
            Box(perfboard.x1 - r.locator_shelf, perfboard.x1 + r.locator_lip, min(inner_y, outer_y), max(inner_y, outer_y), z0, perfboard.z1 + 1.0)
        )
        # rear locators: shelf + lip toward the bulkhead only; the lid bosses sit beside them
        rear_inner_y = side * (half_perf - r.locator_shelf)
        rear_outer_y = side * half_perf
        perfboard_locators.append(
            Box(x_of(bulkhead_front_d), perfboard.x0 + r.locator_shelf, min(rear_inner_y, rear_outer_y), max(rear_inner_y, rear_outer_y), z0, perfboard.z1 + 1.0)
        )

    holder_cx = holder.center[0]
    holder_rib_xs = (holder_cx - h.length / 3, holder_cx, holder_cx + h.length / 3)
    holder_fin_xs = (holder_cx - h.length / 4, holder_cx + h.length / 4)

    # the notch bites 0.5 mm into the left lid boss so no sliver of bulkhead is left between them
    wire_notch = Box(
        x_of(bulkhead_rear_d) - 0.5, x_of(bulkhead_front_d) + 0.5,
        boss_y + r.boss_radius - 0.5, y_left,
        lid_underside - r.wire_notch_depth, lid_underside + 0.5,
    )
    anchor_x0 = x_of(bulkhead_front_d) + r.boss_radius + r.boss_inset + 1.5
    tie_anchor = Box(anchor_x0, anchor_x0 + 6.0, y_left - 6.8, y_left - 2.8, z0, z0 + 4.0)

    # --- lid features
    sw = parts.switch
    socket_half = r.plunger_cavity / 2 + r.socket_wall
    boss_max_x = boss_x + r.boss_radius
    feature_x_min = boss_max_x + r.boss_gap + socket_half
    feature_x_max = keepout.x0 - socket_half
    feature_x = (feature_x_min + feature_x_max) / 2
    button_y = -(p.width / 2 + r.boss_gap + socket_half)
    switch_top = lid_underside - (r.plunger_flange_thickness + sw.actuator_height)  # flange rests on the actuator
    switch_body = Box(
        feature_x - sw.body / 2, feature_x + sw.body / 2, button_y - sw.body / 2, button_y + sw.body / 2,
        switch_top - sw.body_height, switch_top,
    )
    button_socket = Box(
        feature_x - socket_half, feature_x + socket_half, button_y - socket_half, button_y + socket_half,
        switch_body.z0, lid_underside,
    )
    # GPIO6 is not on a header pin: show the onboard LEDs through a shrouded port instead
    led_from_front = sum(pos[0] for pos in u.leds) / len(u.leds)
    led_lateral = sum(pos[1] for pos in u.leds) / len(u.leds)
    light_port_xy = (uec3_pcb.x1 - led_from_front, uec3_y + led_lateral)
    port_half_y = r.light_port[0] / 2 + r.light_port_wall
    port_half_x = r.light_port[1] / 2 + r.light_port_wall
    light_shroud = Box(
        light_port_xy[0] - port_half_x, light_port_xy[0] + port_half_x,
        light_port_xy[1] - port_half_y, light_port_xy[1] + port_half_y,
        pcb_top + r.light_port_above_pcb, lid_underside,
    )
    usb_backer_rib = Box(
        usb_receptacle.x0 - r.backer_gap - r.backer_rib, usb_receptacle.x0 - r.backer_gap,
        usb_y - 4.0, usb_y + 4.0,
        pcb_top + u.small_parts + 0.3, lid_underside,
    )
    # slots stay on the straight part of the Front wall (clear of the plan-corner arc) and clear of the USB-C recess
    hook_y = width / 2 - r.corner_radius - 0.7 - (r.hook_width / 2 + 2 * r.hook_clearance)
    hook_ys = (hook_y, -hook_y)
    slot_z1 = lid_underside - 0.8
    hook_slots = tuple(
        Box(
            front_inner_x - 0.01, front_inner_x + r.hook_slot_depth,
            y - r.hook_width / 2 - 2 * r.hook_clearance, y + r.hook_width / 2 + 2 * r.hook_clearance,
            slot_z1 - r.hook_slot_height, slot_z1,
        )
        for y in hook_ys
    )

    # --- rule checks
    violations: list[Violation] = []
    screws = {
        f"lid screw at y={y:+.1f}": Box(x - 1.5, x + 1.5, y - 1.5, y + 1.5, z0, height) for x, y in lid_bosses
    } | {
        f"GY-521 screw at x={x:+.1f}": Box(x - 1.5, x + 1.5, y - 1.5, y + 1.5, z0, gy_top) for x, y in gy521_holes
    }
    metal = {"GY-521": gy521_metal, "power perfboard": perfboard_parts, "3×AA holder": holder} | screws
    for name, box in metal.items():
        if box.intersects(keepout):
            violations.append(Violation("Antenna Keep-out (metal)", f"{name} enters the Antenna Keep-out"))

    plastic_gaps = {
        "floor": antenna.z0 - z0,
        "right wall": antenna.y0 - y_right,
        "lid": lid_underside - antenna.z1,
    }
    for name, gap in plastic_gaps.items():
        if gap < r.keepout_plastic - 1e-9:
            violations.append(
                Violation("Antenna plastic clearance", f"{name} is {gap:.2f} mm from the antenna (< {r.keepout_plastic})")
            )

    if min_height > height + 1e-9:
        violations.append(Violation("Design height", f"rules need {min_height:.2f} mm, design is {height:.2f} mm"))
    if z0 + h.height > height + 1e-9:
        violations.append(Violation("Holder below the top", f"holder top {z0 + h.height:.2f} > tub top {height:.2f}"))
    if tallest + r.headroom > lid_underside + 1e-9:
        violations.append(
            Violation("Height stack", f"tallest part {tallest:.2f} + headroom > lid underside {lid_underside:.2f}")
        )
    wire_strip = channel if channel > 0 else 1.0
    if gy521_pcb.y1 > y_left - wire_strip + 1e-9:
        violations.append(Violation("GY-521 beside µEC3", f"GY-521 reaches y={gy521_pcb.y1:.2f}"))
    if gy521_pcb.x0 < antenna.x1 - 1e-9:
        violations.append(Violation("GY-521 ahead of antenna root", f"GY-521 rear x={gy521_pcb.x0:.2f}"))
    if boss_y + r.boss_radius > y_left - channel + 1e-9:
        violations.append(
            Violation("Lid bosses clear of wire channel", f"boss edge {boss_y + r.boss_radius:.2f} > {y_left - channel:.2f}")
        )
    if feature_x_min > feature_x_max + 1e-9:
        violations.append(Violation("Lid button/LED placement", "no room between the lid bosses and the Antenna Keep-out"))
    if length > r.bed_length:
        violations.append(Violation("Fits the print bed", f"{length:.1f} mm > {r.bed_length:.1f} mm"))

    return Layout(
        parts=parts,
        rules=rules,
        envelope=Envelope(length, width, height),
        min_height=min_height,
        front_outer_x=length / 2,
        front_inner_x=front_inner_x,
        bulkhead_front_x=x_of(bulkhead_front_d),
        bulkhead_rear_x=x_of(bulkhead_rear_d),
        back_inner_x=x_of(back_inner_d),
        back_outer_x=-length / 2,
        inner_width=inner_width,
        channel_width=channel,
        floor_top=z0,
        lid_underside=lid_underside,
        holder_wall_top=min(z0 + h.height + r.holder_reveal, height),
        boss_top=lid_underside - r.lid_pad,
        plunger_top=height - r.button_well[1] + r.plunger_travel_above_well,
        uec3_center_y=uec3_y,
        uec3_pcb=uec3_pcb,
        uec3_module=uec3_module,
        uec3_shield=uec3_shield,
        antenna=antenna,
        usb_receptacle=usb_receptacle,
        usb_center=(usb_y, usb_z),
        header_pin_rows_y=(uec3_y - half_row, uec3_y + half_row),
        header_pins_x=header_pins_x,
        keepout=keepout,
        gy521_pcb=gy521_pcb,
        gy521_holes=gy521_holes,
        gy521_pins_y=gy521_pcb.y0 + g.header_edge_offset,
        gy521_post_top=gy_post_top,
        perfboard=perfboard,
        perfboard_parts=perfboard_parts,
        perfboard_locators=tuple(perfboard_locators),
        holder=holder,
        lid_bosses=lid_bosses,
        uec3_front_pad=uec3_front_pad,
        usb_pegs=usb_pegs,
        uec3_module_pad=uec3_module_pad,
        uec3_side_rails=uec3_side_rails,
        gy521_rest_pad=gy521_rest_pad,
        holder_rib_xs=holder_rib_xs,
        holder_fin_xs=holder_fin_xs,
        wire_notch=wire_notch,
        tie_anchor=tie_anchor,
        button_xy=(feature_x, button_y),
        button_socket=button_socket,
        switch_body=switch_body,
        light_port_xy=light_port_xy,
        light_shroud=light_shroud,
        usb_backer_rib=usb_backer_rib,
        hook_ys=hook_ys,
        hook_slots=hook_slots,
        axis_mark_xy=gy521_pcb.center[:2],
        violations=violations,
    )
