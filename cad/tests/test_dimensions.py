from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from dimensions import DEFAULT_DIMENSIONS


def test_inner_bay_fits_battery_holder_and_electronics() -> None:
    d = DEFAULT_DIMENSIONS
    assert d.inner_length_mm >= d.battery_holder_length_mm + 1.0
    assert d.inner_width_mm >= d.battery_holder_width_mm + 1.0
    assert d.inner_length_mm >= d.electronics_length_mm + 1.0
    assert d.inner_width_mm >= d.electronics_width_mm + 1.0


def test_outer_shell_and_cutouts_are_positive() -> None:
    d = DEFAULT_DIMENSIONS
    assert d.outer_length_mm > d.inner_length_mm
    assert d.outer_width_mm > d.inner_width_mm
    assert d.bottom_bay_height_mm > d.battery_holder_height_mm
    assert d.top_bay_height_mm > d.electronics_clearance_z_mm
    assert d.usbc_width_mm > 8.0 and d.usbc_height_mm > 3.5
    assert d.cal_button_diameter_mm > 3.0 and d.status_led_diameter_mm >= 5.0
