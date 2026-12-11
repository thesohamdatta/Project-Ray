"""Generate 2-piece stacked CadQuery .step enclosure for the Project Ray Sensor Node.

Usage:
    python cad/enclosure.py --out cad/out
"""

import argparse
from pathlib import Path

from dimensions import DEFAULT_DIMENSIONS, EnclosureDimensions


def _corner_points(length: float, width: float, inset: float) -> list[tuple[float, float]]:
    hx = length / 2.0 - inset
    hy = width / 2.0 - inset
    return [(-hx, -hy), (hx, -hy), (-hx, hy), (hx, hy)]


def build_enclosure(dims: EnclosureDimensions = DEFAULT_DIMENSIONS):
    """Build (bottom_bay, top_lid) CadQuery Workplane solids."""
    import cadquery as cq

    ol = dims.outer_length_mm
    ow = dims.outer_width_mm
    il = dims.inner_length_mm
    iw = dims.inner_width_mm

    # Bottom bay: houses the 3x AA battery holder with bottom battery-cover access & switch slot
    bottom_outer = (
        cq.Workplane("XY")
        .box(ol, ow, dims.bottom_bay_height_mm, centered=(True, True, False))
        .edges("|Z")
        .fillet(dims.corner_radius_mm)
    )
    bottom_cavity = (
        cq.Workplane("XY")
        .workplane(offset=dims.bottom_thickness_mm)
        .box(il, iw, dims.bottom_bay_height_mm, centered=(True, True, False))
    )
    bottom_bay = bottom_outer.cut(bottom_cavity)

    # Bottom battery-cover access window (leaves perimeter flange to retain holder)
    battery_window = (
        cq.Workplane("XY")
        .box(
            dims.battery_access_length_mm,
            dims.battery_access_width_mm,
            dims.bottom_thickness_mm + 1.0,
            centered=(True, True, False),
        )
    )
    bottom_bay = bottom_bay.cut(battery_window)

    # Stepped outer lip on top rim of bottom_bay for positive lid alignment
    lip_outer_l = ol - 2.0 * (dims.wall_thickness_mm - dims.lip_thickness_mm)
    lip_outer_w = ow - 2.0 * (dims.wall_thickness_mm - dims.lip_thickness_mm)
    lip_cut = (
        cq.Workplane("XY")
        .workplane(offset=dims.bottom_bay_height_mm - dims.lip_height_mm)
        .box(ol + 1.0, ow + 1.0, dims.lip_height_mm + 0.5, centered=(True, True, False))
    )
    lip_keep = (
        cq.Workplane("XY")
        .workplane(offset=dims.bottom_bay_height_mm - dims.lip_height_mm)
        .box(lip_outer_l, lip_outer_w, dims.lip_height_mm + 0.5, centered=(True, True, False))
    )
    bottom_bay = bottom_bay.cut(lip_cut.cut(lip_keep))

    # Corner M2.5 screw bosses in bottom_bay
    boss_pts = _corner_points(ol, ow, dims.wall_thickness_mm + dims.boss_inset_mm)
    bottom_bay = (
        bottom_bay.faces(">Z[-2]")
        .workplane()
        .pushPoints(boss_pts)
        .circle(dims.boss_outer_d_mm / 2.0)
        .extrude(dims.bottom_bay_height_mm - dims.bottom_thickness_mm - dims.lip_height_mm)
    )
    bottom_bay = (
        bottom_bay.faces(">Z")
        .workplane()
        .pushPoints(boss_pts)
        .hole(dims.boss_hole_d_mm, dims.bottom_bay_height_mm - dims.bottom_thickness_mm)
    )

    # Side cutout for 3x AA power switch (clears bottom floor and top lip)
    switch_cutout = (
        cq.Workplane("YZ")
        .workplane(offset=ol / 2.0 - dims.wall_thickness_mm - 1.0)
        .center(0.0, dims.bottom_thickness_mm + dims.battery_holder_height_mm * 0.45)
        .rect(dims.power_switch_width_mm, dims.power_switch_height_mm)
        .extrude(dims.wall_thickness_mm + 2.0)
    )
    bottom_bay = bottom_bay.cut(switch_cutout)

    # Top bay / lid: houses perfboard with rigid MPU-6050 standoffs, USB-C, button, and LED
    top_outer = (
        cq.Workplane("XY")
        .box(ol, ow, dims.top_bay_height_mm, centered=(True, True, False))
        .edges("|Z")
        .fillet(dims.corner_radius_mm)
    )
    top_cavity = (
        cq.Workplane("XY")
        .workplane(offset=dims.top_thickness_mm)
        .box(il, iw, dims.top_bay_height_mm, centered=(True, True, False))
    )
    top_lid = top_outer.cut(top_cavity)

    # Mating inner recess on top_lid rim to engage bottom_bay's stepped lip
    mate_l = lip_outer_l + 2.0 * dims.lip_clearance_mm
    mate_w = lip_outer_w + 2.0 * dims.lip_clearance_mm
    mate_cut = (
        cq.Workplane("XY")
        .workplane(offset=dims.top_bay_height_mm - dims.lip_height_mm)
        .box(mate_l, mate_w, dims.lip_height_mm + 0.5, centered=(True, True, False))
    )
    top_lid = top_lid.cut(mate_cut)

    # Rigid perfboard standoffs inside top_lid (keeps MPU-6050 Body Frame aligned)
    standoff_pts = _corner_points(
        dims.electronics_length_mm, dims.electronics_width_mm, 4.0
    )
    top_lid = (
        top_lid.faces("<Z[1]")
        .workplane()
        .pushPoints(standoff_pts)
        .circle(dims.standoff_outer_d_mm / 2.0)
        .extrude(dims.standoff_height_mm)
    )

    # USB-C port cutout on -X wall
    usbc_cutout = (
        cq.Workplane("YZ")
        .workplane(offset=-ol / 2.0 - 1.0)
        .center(0.0, dims.top_thickness_mm + dims.standoff_height_mm + dims.usbc_z_offset_mm)
        .rect(dims.usbc_width_mm, dims.usbc_height_mm)
        .extrude(dims.wall_thickness_mm + 2.0)
    )
    top_lid = top_lid.cut(usbc_cutout)

    # Top-face apertures for recalibrate button and 5 mm status LED
    top_lid = (
        top_lid.faces("<Z")
        .workplane()
        .pushPoints([(12.0, -8.0)])
        .hole(dims.cal_button_diameter_mm, dims.top_thickness_mm + 1.0)
        .pushPoints([(12.0, 8.0)])
        .hole(dims.status_led_diameter_mm, dims.top_thickness_mm + 1.0)
    )

    return bottom_bay, top_lid


def export_step(out_dir: Path, dims: EnclosureDimensions = DEFAULT_DIMENSIONS) -> tuple[Path, Path]:
    import cadquery as cq

    out_dir.mkdir(parents=True, exist_ok=True)
    bottom_bay, top_lid = build_enclosure(dims)
    bottom_path = out_dir / "bottom_bay.step"
    top_path = out_dir / "top_lid.step"
    cq.exporters.export(bottom_bay, str(bottom_path))
    cq.exporters.export(top_lid, str(top_path))
    return bottom_path, top_path


def main() -> None:
    parser = argparse.ArgumentParser(description="Export Project Ray CadQuery .step enclosure files")
    parser.add_argument("--out", type=Path, default=Path("cad/out"), help="Output directory for .step files")
    args = parser.parse_args()
    bottom_path, top_path = export_step(args.out)
    print(f"Exported {bottom_path} and {top_path}")


if __name__ == "__main__":
    main()
