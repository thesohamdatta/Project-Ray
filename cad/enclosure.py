"""Generate 2-piece stacked CadQuery .step enclosure for the Project Ray Sensor Node.

Usage:
    python cad/enclosure.py --out cad/out
"""

import argparse
from pathlib import Path

from dimensions import DEFAULT_DIMENSIONS, EnclosureDimensions


def build_enclosure(dims: EnclosureDimensions = DEFAULT_DIMENSIONS):
    """Build (bottom_bay, top_lid) CadQuery Workplane solids."""
    import cadquery as cq

    ol = dims.outer_length_mm
    ow = dims.outer_width_mm
    il = dims.inner_length_mm
    iw = dims.inner_width_mm

    # Bottom bay: houses the 3x AA battery holder with rear/bottom access & power switch slot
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

    # Side cutout for 3x AA power switch
    switch_cutout = (
        cq.Workplane("YZ")
        .workplane(offset=ol / 2.0 - dims.wall_thickness_mm - 1.0)
        .center(0.0, dims.bottom_thickness_mm + dims.battery_holder_height_mm * 0.5)
        .rect(dims.power_switch_width_mm, dims.power_switch_height_mm)
        .extrude(dims.wall_thickness_mm + 2.0)
    )
    bottom_bay = bottom_bay.cut(switch_cutout)

    # Top bay / lid: houses perfboard with uEC3 + GY-521, USB-C, recalibrate button, and LED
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
