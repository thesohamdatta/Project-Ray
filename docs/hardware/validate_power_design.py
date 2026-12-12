"""Validate issue #6 power design and report the current physical evidence state."""

from __future__ import annotations

import argparse
from pathlib import Path

from power_design import PowerRailSpec, load_measurements, validate_measurements


DEFAULT_MEASUREMENTS = Path(__file__).with_name("ina219-measurements.csv")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--measurements",
        type=Path,
        default=DEFAULT_MEASUREMENTS,
        help="INA219 CSV evidence file (defaults to the repository template)",
    )
    parser.add_argument(
        "--require-measurements",
        action="store_true",
        help="fail when any required physical measurement is blank or invalid",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    spec = PowerRailSpec()
    validation = validate_measurements(load_measurements(args.measurements))

    print("Power design: PASS (ADR-0001 calculations)")
    print(f"  fresh pack: {spec.fresh_pack_voltage_v:.2f} V")
    print(f"  regulated floor: {spec.regulation_floor_voltage_v:.2f} V")
    print(f"  minimum operating pack: {spec.minimum_operating_pack_voltage_v:.2f} V")
    print(
        "  estimated streaming runtime: "
        f"{spec.estimated_streaming_runtime_hours:.1f} h "
        "(design estimate, not a bench result)"
    )

    if validation.complete:
        print("INA219 evidence: COMPLETE")
    else:
        print("INA219 evidence: BLOCKED — required physical readings are not recorded")
        for value in validation.missing_values:
            print(f"  missing: {value}")
        for error in validation.errors:
            print(f"  error: {error}")

    if args.require_measurements and not validation.complete:
        return 2
    return 0 if not validation.errors else 1


if __name__ == "__main__":
    raise SystemExit(main())
