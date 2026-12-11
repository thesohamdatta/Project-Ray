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


def test_listing_envelope_matches_the_prototype():
    layout = compute_layout(LISTING_PARTS, DEFAULT_RULES)
    assert layout.envelope.length == pytest.approx(139.14, abs=0.01)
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
    assert layout.envelope.length == pytest.approx(136.44, abs=0.01)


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
    # trimmed pins: the antenna's 5 mm floor clearance now sets the PCB height,
    # floor 2.0 + max(5.5 + 1.5, 5.0 + 3.2 module) + 1.6 + 1.63
    trimmed = replace(LISTING_PARTS, uec3=replace(LISTING_PARTS.uec3, pins_below_pcb=5.5))
    assert compute_layout(trimmed, DEFAULT_RULES).usb_center[1] == pytest.approx(13.43, abs=0.01)


@pytest.mark.parametrize(("direction", "post_top"), [("down", 12.0), ("up", 5.0)])
def test_gy521_posts_follow_its_header_direction(direction, post_top):
    parts = replace(LISTING_PARTS, gy521=replace(LISTING_PARTS.gy521, pins_direction=direction))
    layout = compute_layout(parts, DEFAULT_RULES)
    assert layout.gy521_post_top == pytest.approx(post_top)
    assert layout.violations == []
