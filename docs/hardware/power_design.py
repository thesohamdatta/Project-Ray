"""Bench-facing calculations and INA219 evidence validation for issue #6.

The numeric defaults are design values from ADR-0001, not measurements.  This
module deliberately keeps blank INA219 fields valid as an incomplete evidence
state so the repository cannot accidentally turn placeholders into claims.
"""

from __future__ import annotations

import csv
from dataclasses import dataclass
from pathlib import Path


MEASUREMENT_STATES = (
    "Startup Calibration",
    "BLE Advertising",
    "50 Hz Streaming",
)


@dataclass(frozen=True)
class PowerRailSpec:
    """Design inputs and derived thresholds for the 3x AA power rail."""

    cell_count: int = 3
    fresh_cell_voltage_v: float = 1.5
    end_of_life_cell_voltage_v: float = 1.0
    ldo_output_voltage_v: float = 3.30
    schottky_drop_voltage_v: float = 0.33
    ldo_dropout_voltage_v: float = 0.21
    esp32_minimum_voltage_v: float = 3.00
    usable_capacity_mAh: float = 2000.0
    estimated_streaming_current_mA: float = 38.0

    @property
    def fresh_pack_voltage_v(self) -> float:
        return self.cell_count * self.fresh_cell_voltage_v

    @property
    def end_of_life_pack_voltage_v(self) -> float:
        return self.cell_count * self.end_of_life_cell_voltage_v

    @property
    def regulation_floor_voltage_v(self) -> float:
        return (
            self.ldo_output_voltage_v
            + self.ldo_dropout_voltage_v
            + self.schottky_drop_voltage_v
        )

    @property
    def minimum_operating_pack_voltage_v(self) -> float:
        return (
            self.esp32_minimum_voltage_v
            + self.ldo_dropout_voltage_v
            + self.schottky_drop_voltage_v
        )

    @property
    def estimated_streaming_runtime_hours(self) -> float:
        return self.usable_capacity_mAh / self.estimated_streaming_current_mA


@dataclass(frozen=True)
class MeasurementRecord:
    """One INA219 operating-state record.

    ``current_mA`` and ``bus_voltage_V`` are the required observations.  The
    optional ``power_mW`` field is checked when supplied; otherwise it is
    calculated as ``current_mA * bus_voltage_V`` by the report script.
    """

    state: str
    current_mA: float | None = None
    bus_voltage_V: float | None = None
    power_mW: float | None = None


@dataclass(frozen=True)
class MeasurementValidation:
    complete: bool
    missing_states: tuple[str, ...]
    missing_values: tuple[str, ...]
    errors: tuple[str, ...]


def validate_measurements(
    records: list[MeasurementRecord],
) -> MeasurementValidation:
    """Validate the required INA219 states without treating blanks as data."""

    by_state = {record.state: record for record in records}
    missing_states = tuple(state for state in MEASUREMENT_STATES if state not in by_state)
    unexpected_states = tuple(
        record.state for record in records if record.state not in MEASUREMENT_STATES
    )
    missing_values: list[str] = []
    errors: list[str] = []

    for state in MEASUREMENT_STATES:
        record = by_state.get(state)
        if record is None:
            continue
        if record.current_mA is None:
            missing_values.append(f"{state}.current_mA")
        if record.bus_voltage_V is None:
            missing_values.append(f"{state}.bus_voltage_V")
        if record.current_mA is not None and record.bus_voltage_V is not None:
            expected_power_mW = record.current_mA * record.bus_voltage_V
            if record.power_mW is not None and abs(record.power_mW - expected_power_mW) > 0.05:
                errors.append(f"inconsistent power for {state}")

    errors.extend(f"missing required state: {state}" for state in missing_states)
    errors.extend(f"unexpected state: {state}" for state in unexpected_states)
    complete = not missing_states and not missing_values and not errors
    return MeasurementValidation(
        complete=complete,
        missing_states=missing_states,
        missing_values=tuple(missing_values),
        errors=tuple(errors),
    )


def _optional_float(value: str) -> float | None:
    value = value.strip()
    return None if not value else float(value)


def load_measurements(path: Path) -> list[MeasurementRecord]:
    """Load the repository's CSV evidence format."""

    with path.open(newline="", encoding="utf-8") as handle:
        reader = csv.DictReader(handle)
        return [
            MeasurementRecord(
                state=row["state"].strip(),
                current_mA=_optional_float(row["current_mA"]),
                bus_voltage_V=_optional_float(row["bus_voltage_V"]),
                power_mW=_optional_float(row["power_mW"]),
            )
            for row in reader
        ]
