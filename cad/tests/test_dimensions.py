from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from dimensions import DEFAULT_DIMENSIONS


def test_inner_bay_fits_battery_holder_and_electronics_with_boss_clearance() -> None:
    d = DEFAULT_DIMENSIONS
    usable_l = d.inner_length_mm - 2.0 * d.boss_outer_d_mm
    usable_w = d.inner_width_mm - 2.0 * d.boss_outer_d_mm
    assert usable_l >= d.battery_holder_length_mm + 1.0
    assert usable_w >= d.battery_holder_width_mm + 1.0
    assert usable_l >= d.electronics_length_mm + 1.0
    assert usable_w >= d.electronics_width_mm + 1.0


def test_interlocking_lip_and_cutout_clearances_are_valid() -> None:
    d = DEFAULT_DIMENSIONS
    assert d.wall_thickness_mm > d.lip_thickness_mm >= 1.0
    assert d.lip_clearance_mm > 0.1
    assert d.bottom_bay_height_mm > d.battery_holder_height_mm + d.lip_height_mm * 0.5
    assert d.top_bay_height_mm > d.standoff_height_mm + d.usbc_z_offset_mm + d.usbc_height_mm
    assert d.battery_access_length_mm < d.battery_holder_length_mm
    assert d.battery_access_width_mm < d.battery_holder_width_mm
    assert d.usbc_width_mm > 8.0 and d.usbc_height_mm > 3.5
    assert d.cal_button_diameter_mm > 3.0 and d.status_led_diameter_mm >= 5.0
