"""Parameterized dimensions (in mm) for the 2-piece stacked Project Ray enclosure.

Dimensions marked [Needs physical measurement / caliper verify] are typical
datasheet/vendor baselines and should be verified with calipers before final print.
"""

from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class EnclosureDimensions:
    # 3x AA battery holder with switch & cover [Needs physical measurement / caliper verify]
    battery_holder_length_mm: float = 68.0
    battery_holder_width_mm: float = 48.0
    battery_holder_height_mm: float = 18.5

    # Perfboard / electronics bay (uEC3 ~27x24 mm + GY-521 ~21x16 mm + LDO/passives)
    electronics_length_mm: float = 66.0
    electronics_width_mm: float = 46.0
    electronics_clearance_z_mm: float = 18.0
    standoff_height_mm: float = 4.0
    standoff_outer_d_mm: float = 5.0
    standoff_hole_d_mm: float = 2.2

    # Enclosure shell & interlocking lip parameters
    wall_thickness_mm: float = 2.4
    bottom_thickness_mm: float = 2.0
    top_thickness_mm: float = 2.0
    fit_clearance_mm: float = 0.6
    lip_height_mm: float = 3.0
    lip_thickness_mm: float = 1.2
    lip_clearance_mm: float = 0.25
    corner_radius_mm: float = 3.0

    # Corner M2.5 fastener bosses (self-tapping)
    boss_outer_d_mm: float = 5.4
    boss_hole_d_mm: float = 2.2
    boss_inset_mm: float = 4.5

    # Cutouts & apertures [Needs physical measurement / caliper verify]
    usbc_width_mm: float = 11.0
    usbc_height_mm: float = 5.5
    usbc_z_offset_mm: float = 6.0

    power_switch_width_mm: float = 10.0
    power_switch_height_mm: float = 6.0

    battery_access_length_mm: float = 54.0
    battery_access_width_mm: float = 36.0

    cal_button_diameter_mm: float = 5.0
    status_led_diameter_mm: float = 5.4

    @property
    def inner_length_mm(self) -> float:
        return (
            max(self.battery_holder_length_mm, self.electronics_length_mm)
            + 2.0 * self.fit_clearance_mm
            + 2.0 * self.boss_outer_d_mm
        )

    @property
    def inner_width_mm(self) -> float:
        return (
            max(self.battery_holder_width_mm, self.electronics_width_mm)
            + 2.0 * self.fit_clearance_mm
            + 2.0 * self.boss_outer_d_mm
        )

    @property
    def outer_length_mm(self) -> float:
        return self.inner_length_mm + 2.0 * self.wall_thickness_mm

    @property
    def outer_width_mm(self) -> float:
        return self.inner_width_mm + 2.0 * self.wall_thickness_mm

    @property
    def bottom_bay_height_mm(self) -> float:
        return self.bottom_thickness_mm + self.battery_holder_height_mm + 2.0

    @property
    def top_bay_height_mm(self) -> float:
        return self.top_thickness_mm + self.standoff_height_mm + self.electronics_clearance_z_mm


DEFAULT_DIMENSIONS = EnclosureDimensions()
