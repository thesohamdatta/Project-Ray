"""Behaviour of the enclosure layout rules (kernel-free seam).

Expected values come from independent sources: the listing/datasheet sizes, hand-worked
height stacks, and the envelope the throwaway JS prototype produced
(branch prototype/enclosure-layout, issue #15).
"""

from dataclasses import replace
from pathlib import Path
import sys

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from layout import LISTING_PARTS, DEFAULT_RULES, compute_layout  # noqa: E402


def rule_names(layout):
    return {violation.rule for violation in layout.violations}


def test_listing_parts_pass_every_layout_rule():
    layout = compute_layout(LISTING_PARTS, DEFAULT_RULES)
    assert layout.violations == []


def test_listing_envelope():
    # wall 2 + gap 0.1 + µEC3 24.6 (photo-measured) + antenna 5 + keep-out 15 + 1 + perfboard 15.24
    # + 1 + bulkhead 2.4 + 0.3 + holder 68 + lead gap 3 + wall 2
    layout = compute_layout(LISTING_PARTS, DEFAULT_RULES)
    assert layout.envelope.length == pytest.approx(139.64, abs=0.01)
    assert layout.envelope.width == pytest.approx(55.6, abs=0.01)
    assert layout.envelope.height == pytest.approx(24.0)


def test_a_holder_taller_than_the_tub_is_reported_not_absorbed():
    tall = replace(LISTING_PARTS, holder=replace(LISTING_PARTS.holder, height=22.5))
    layout = compute_layout(tall, DEFAULT_RULES)
    assert layout.envelope.height == pytest.approx(24.0)
    assert {"Holder below the top", "Design height"} <= rule_names(layout)


def test_a_perfboard_too_wide_for_the_lid_bosses_is_reported():
    wide = replace(LISTING_PARTS, perfboard=replace(LISTING_PARTS.perfboard, holes_y=16))
    assert "Lid bosses clear of wire channel" in rule_names(compute_layout(wide, DEFAULT_RULES))


def test_front_exit_leads_drop_the_wire_channel_and_lead_gap():
    front = replace(LISTING_PARTS, holder=replace(LISTING_PARTS.holder, leads_exit="front"))
    layout = compute_layout(front, DEFAULT_RULES)
    assert layout.violations == []
    assert layout.envelope.width == pytest.approx(52.6, abs=0.01)
    assert layout.envelope.length == pytest.approx(136.94, abs=0.01)


def test_a_gy521_reaching_past_the_antenna_root_is_metal_in_the_keepout():
    long_board = replace(LISTING_PARTS, gy521=replace(LISTING_PARTS.gy521, length=25.0))
    names = rule_names(compute_layout(long_board, DEFAULT_RULES))
    assert {"Antenna Keep-out (metal)", "GY-521 ahead of antenna root"} <= names


def test_aa_cells_are_at_least_15_mm_from_the_antenna():
    layout = compute_layout(LISTING_PARTS, DEFAULT_RULES)
    assert layout.holder.distance_to(layout.antenna) >= 15.0
    assert layout.perfboard_parts.distance_to(layout.antenna) >= 15.0


def test_usb_c_port_height_follows_the_header_pin_stack():
    # floor 2.0 + pins 8.5 + solder room 1.5 + PCB 1.6 + half the 3.26 mm receptacle
    layout = compute_layout(LISTING_PARTS, DEFAULT_RULES)
    assert layout.usb_center[1] == pytest.approx(15.23, abs=0.01)
    # trimmed pins: floor 2.0 + max(5.5 + 1.5 pins, 5.0 + 0.8 antenna PCB, 3.2 + 1.0 shield) + 1.6 + 1.63
    # (the datasheet's antenna area is the bare 0.8 mm module PCB, not the 3.2 mm shield height)
    trimmed = replace(LISTING_PARTS, uec3=replace(LISTING_PARTS.uec3, pins_below_pcb=5.5))
    assert compute_layout(trimmed, DEFAULT_RULES).usb_center[1] == pytest.approx(12.23, abs=0.01)


@pytest.mark.parametrize(("direction", "post_top"), [("down", 12.0), ("up", 5.0)])
def test_gy521_posts_follow_its_header_direction(direction, post_top):
    parts = replace(LISTING_PARTS, gy521=replace(LISTING_PARTS.gy521, pins_direction=direction))
    layout = compute_layout(parts, DEFAULT_RULES)
    assert layout.gy521_post_top == pytest.approx(post_top)
    assert layout.violations == []


def test_uec3_supports_keep_plastic_5_mm_from_the_antenna():
    layout = compute_layout(LISTING_PARTS, DEFAULT_RULES)
    supports = layout.uec3_supports
    assert len(supports) >= 3
    for support in supports:
        assert support.distance_to(layout.antenna) >= 5.0


def test_front_pad_stops_the_uec3_being_pulled_out_by_a_usb_cable():
    layout = compute_layout(LISTING_PARTS, DEFAULT_RULES)
    pad, module = layout.uec3_front_pad, layout.uec3_module
    assert 0.0 < pad.x0 - module.x1 <= 1.0  # pad sits just in front of the module's front face
    assert pad.z1 > module.z0  # and overlaps it in height, so the module hits it
    assert pad.z1 == pytest.approx(layout.uec3_pcb.z0 - DEFAULT_RULES.foam_tape)


def test_gy521_posts_sit_under_its_holes_and_hold_it_square_to_the_walls():
    layout = compute_layout(LISTING_PARTS, DEFAULT_RULES)
    (x_a, y_a), (x_b, y_b) = layout.gy521_holes
    assert y_a == pytest.approx(y_b)  # hole line parallel to the X (Front) axis
    assert abs(x_a - x_b) == pytest.approx(15.24)
    assert layout.gy521_pcb.x0 > layout.antenna.x1  # whole board ahead of the antenna root


def test_perfboard_locators_leave_a_printable_gap_to_the_lid_bosses():
    # Xometry FDM guideline: gaps under 0.762 mm fuse or close up
    layout = compute_layout(LISTING_PARTS, DEFAULT_RULES)
    boss_radius = DEFAULT_RULES.boss_radius
    for locator in layout.perfboard_locators:
        for x, y in layout.lid_bosses:
            boss = type(locator)(x - boss_radius, x + boss_radius, y - boss_radius, y + boss_radius, locator.z0, locator.z1)
            assert locator.distance_to(boss) >= 0.762


def test_wire_notch_leaves_a_printable_boss_wall_around_the_pilot():
    layout = compute_layout(LISTING_PARTS, DEFAULT_RULES)
    _, boss_y = max(layout.lid_bosses, key=lambda xy: xy[1])
    assert layout.wire_notch.y0 - (boss_y + DEFAULT_RULES.pilot_diameter / 2) >= 0.8


def test_lid_button_keeps_its_metal_out_of_the_antenna_keepout():
    layout = compute_layout(LISTING_PARTS, DEFAULT_RULES)
    assert not layout.button_socket.intersects(layout.keepout)
    assert layout.button_socket.y0 >= -layout.inner_width / 2 + DEFAULT_RULES.fit  # lid drops in past the wall


def test_usb_backer_rib_takes_plug_force_off_the_receptacle_solder_joints():
    layout = compute_layout(LISTING_PARTS, DEFAULT_RULES)
    rib, receptacle = layout.usb_backer_rib, layout.usb_receptacle
    assert 0.0 < receptacle.x0 - rib.x1 <= 0.5  # just behind the receptacle's rear face
    assert rib.z0 < receptacle.z1  # overlaps its height, so the plug pushes into the rib
    assert rib.z0 >= layout.uec3_pcb.z1 + 1.0  # clears the small parts behind the receptacle


def test_lid_hook_slots_leave_a_printable_front_wall():
    layout = compute_layout(LISTING_PARTS, DEFAULT_RULES)
    rules = DEFAULT_RULES
    usb_y = layout.usb_center[0]
    for slot in layout.hook_slots:
        assert rules.wall - (slot.x1 - layout.front_inner_x) >= 0.8 - 1e-9
        assert min(abs(slot.y0 - usb_y), abs(slot.y1 - usb_y)) - rules.usb_recess[0] / 2 >= 0.8
        assert max(abs(slot.y0), abs(slot.y1)) <= layout.envelope.width / 2 - rules.corner_radius  # off the corner arc


def test_battery_section_steps_down_to_just_above_the_holder_cover():
    layout = compute_layout(LISTING_PARTS, DEFAULT_RULES)
    # floor 2.0 + holder 18.0 + 0.5 reveal: the cover and switch sit just below the walls
    assert layout.holder_wall_top == pytest.approx(20.5)
    assert layout.holder.z1 < layout.holder_wall_top < layout.envelope.height


def test_lid_screw_heads_sit_flush_with_a_printable_pad_under_them():
    layout = compute_layout(LISTING_PARTS, DEFAULT_RULES)
    rules = DEFAULT_RULES
    counterbore_floor = layout.envelope.height - rules.screw_head_height
    assert counterbore_floor - layout.boss_top >= 0.8 + rules.lid - rules.screw_head_height  # pad + plate under the head
    assert layout.boss_top == pytest.approx(layout.lid_underside - rules.lid_pad)


def test_recessed_button_is_proud_of_its_well_but_not_of_the_lid():
    layout = compute_layout(LISTING_PARTS, DEFAULT_RULES)
    well_floor = layout.envelope.height - DEFAULT_RULES.button_well[1]
    assert layout.plunger_top - well_floor == pytest.approx(1.0)
    assert layout.plunger_top - layout.envelope.height <= 0.25  # hard to press by accident


def test_usb_c_opening_follows_the_receptacle_which_is_off_the_board_centreline():
    # vendor photo: the port sits 1.05 mm toward the 3v3 pin column (+Y)
    layout = compute_layout(LISTING_PARTS, DEFAULT_RULES)
    assert layout.usb_center[0] == pytest.approx(layout.uec3_center_y + 1.05)
    assert layout.usb_receptacle.center[1] == pytest.approx(layout.usb_center[0])


def test_status_light_port_sits_over_the_onboard_leds():
    # GPIO6 is not on a header pin, so the lid shows the µEC3's own LEDs:
    # photo-measured 16.6-16.7 mm back from the USB-C edge, 2.8 and 5.1 mm toward +Y
    layout = compute_layout(LISTING_PARTS, DEFAULT_RULES)
    port_x, port_y = layout.light_port_xy
    assert port_x == pytest.approx(layout.uec3_pcb.x1 - 16.65, abs=0.01)
    assert port_y == pytest.approx(layout.uec3_center_y + 3.95, abs=0.01)
    assert layout.light_shroud.z0 >= layout.uec3_pcb.z1 + 1.5  # above the 1.2 mm parts around the LEDs
    assert layout.light_shroud.distance_to(layout.antenna) >= 5.0


def test_tall_onboard_buttons_fit_under_the_lid():
    layout = compute_layout(LISTING_PARTS, DEFAULT_RULES)
    button_top = layout.uec3_pcb.z1 + 6.0  # assumed worst-case tall SMD tactile switch
    assert layout.lid_underside - button_top >= 1.0
