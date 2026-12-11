# Hardware diagnosis and limitation report

## Finding

The supplied gyro/MPU-6050 path did not produce a reliable, acknowledged data signal during repeated bring-up attempts. Repeating the integration attempt with an Arduino Nano did not produce trustworthy motion data either. The ESP32-C3 WROOM target also introduced board/library compatibility constraints during the available test window.

Because the sensor signal was not trustworthy, live orientation, BLE capture, CSV rate logging from the physical node, and physical Stationary Drift measurement cannot be claimed as complete.

## What was isolated

The software and CAD work can be evaluated independently of the failed sensor path:

- Orientation Packet layout and parsing are represented in firmware and viewer code.
- Calibration/orientation behavior has native unit tests using controlled sensor samples.
- The viewer has an offline mock mode that exercises the same packet-to-orientation path.
- The enclosure, wiring diagram, power budget, and antenna/layout decisions are documented.

## Hardware status labels

| Area | Status | Evidence |
| --- | --- | --- |
| Enclosure geometry | Verified | `cad/out/*.step`, `cad/out/*.stl`, CAD tests/checks |
| Wiring design | Designed, not fully bench-verified | `docs/hardware/wiring-diagram.md` and SVG |
| Firmware algorithms | Software-tested | `firmware/test/` |
| Viewer transforms | Software-tested | `viewer/web/transform.test.mjs` |
| BLE bridge | Implemented; physical link unverified | `viewer/src/project_ray_viewer/ble_bridge.py` |
| CSV/rate/drift analysis | Implemented and unit-tested; physical log unavailable | `viewer/src/project_ray_viewer/metrics.py`, tests |
| Physical gyro signal | Blocked | repeated bring-up attempts |
| Physical rate/drift result | Not measured | depends on known-good sensor |

## Next version

1. Replace the sensor with a known-good MPU-6050/compatible IMU.
2. Confirm the exact ESP32-C3 board definition and library support before wiring.
3. Run the bench checklist, then capture a 5-minute rate log and 10-minute stationary log.
4. Measure current with the INA219 and replace the estimated power values.
5. Reconcile the SVG pin labels with the pin table before final assembly.

This report is an engineering limitation record, not a claim of successful physical validation.
