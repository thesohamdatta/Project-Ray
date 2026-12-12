from pathlib import Path

import pytest

from docs.hardware.power_design import (
    MEASUREMENT_STATES,
    MeasurementRecord,
    PowerRailSpec,
    validate_measurements,
)


def test_adr_0001_power_rail_floors_and_runtime_are_explicit():
    spec = PowerRailSpec()

    assert spec.fresh_pack_voltage_v == pytest.approx(4.5)
    assert spec.regulation_floor_voltage_v == pytest.approx(3.84)
    assert spec.minimum_operating_pack_voltage_v == pytest.approx(3.54)
    assert spec.estimated_streaming_runtime_hours == pytest.approx(2000 / 38)


def test_ina219_template_is_incomplete_until_all_three_states_are_measured():
    records = [MeasurementRecord(state=state) for state in MEASUREMENT_STATES]

    result = validate_measurements(records)

    assert result.complete is False
    assert result.missing_states == ()
    assert result.missing_values == (
        "Startup Calibration.current_mA",
        "Startup Calibration.bus_voltage_V",
        "BLE Advertising.current_mA",
        "BLE Advertising.bus_voltage_V",
        "50 Hz Streaming.current_mA",
        "50 Hz Streaming.bus_voltage_V",
    )


def test_complete_ina219_records_use_independent_power_values():
    records = [
        MeasurementRecord("Startup Calibration", 31.0, 3.31, 102.61),
        MeasurementRecord("BLE Advertising", 29.0, 3.30, 95.70),
        MeasurementRecord("50 Hz Streaming", 41.0, 3.29, 134.89),
    ]

    result = validate_measurements(records)

    assert result.complete is True
    assert result.errors == ()


def test_measurement_validation_rejects_missing_state_and_inconsistent_power():
    records = [
        MeasurementRecord("Startup Calibration", 31.0, 3.31, 102.61),
        MeasurementRecord("BLE Advertising", 29.0, 3.30, 95.70),
        MeasurementRecord("50 Hz Streaming", 41.0, 3.29, 140.00),
    ]

    result = validate_measurements(records[:-1] + [MeasurementRecord("Other")])

    assert result.complete is False
    assert "missing required state: 50 Hz Streaming" in result.errors
    assert "unexpected state: Other" in result.errors


def test_measurement_validation_rejects_inconsistent_power_value():
    records = [
        MeasurementRecord("Startup Calibration", 31.0, 3.31, 102.61),
        MeasurementRecord("BLE Advertising", 29.0, 3.30, 95.70),
        MeasurementRecord("50 Hz Streaming", 41.0, 3.29, 140.00),
    ]

    result = validate_measurements(records)

    assert result.complete is False
    assert "inconsistent power for 50 Hz Streaming" in result.errors


def test_wiring_artifacts_name_ticket_components_and_current_firmware_pins():
    hardware_dir = Path(__file__).parent
    wiring_doc = (hardware_dir / "wiring-diagram.md").read_text(encoding="utf-8")
    wiring_svg = (hardware_dir / "wiring-diagram.svg").read_text(encoding="utf-8")

    required_terms = (
        "3x AA",
        "1N5819",
        "MCP1825S-3302E",
        "INA219",
        "uEC3",
        "MPU-6050",
        "GPIO8",
        "GPIO9",
        "GPIO10",
        "Tactile button",
        "3V3",
        "5V",
        "VBUS",
    )

    for term in required_terms:
        assert term in wiring_doc
        assert term in wiring_svg
