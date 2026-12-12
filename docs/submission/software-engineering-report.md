# Project Ray — software-engineering report

## 1. Objective and architecture

Project Ray is a motion-tracking prototype designed around a clear boundary between hardware acquisition and software interpretation. The Sensor Node is intended to read an MPU-6050, perform startup calibration and orientation estimation, encode a fixed 17-byte Orientation Packet, and notify it over BLE at 50 Hz. On the computer, the viewer bridge decodes packets, records dual timestamps to CSV, computes rate and Stationary Drift metrics, and forwards JSON to a Three.js Live Viewer.

This separation allowed the packet, capture, analysis, and visualization work to be developed and tested even when the physical gyro integration failed.

## 2. Software-engineering approach

The implementation uses small modules with explicit interfaces:

- Firmware libraries isolate packet serialization, sensor parsing, orientation state, and status logic.
- Native firmware tests use controlled samples to test byte layout, body-frame mapping, calibration, quaternion normalization, yaw integration, debounce behavior, and LED states.
- The Python viewer separates packet decoding, capture lifecycle, sinks, CSV persistence, and metrics.
- The web viewer consumes a stable JSON orientation shape and tests coordinate transforms independently.
- The CAD model is parameterized so enclosure geometry can be regenerated and checked rather than edited as a one-off mesh.

The workflow was: define the packet and domain vocabulary, research the board and power constraints, implement the smallest pure logic units, add tests around failure-prone math and boundaries, connect the adapters, then expose a mock mode for repeatable demonstration.

## 3. Evidence and results

Verified software evidence includes packet serialization/parsing, MPU-6050 sample parsing, calibration/orientation behavior, capture ordering and cleanup, CSV persistence, rate/drop calculations, drift-angle unwrapping, WebSocket payload formatting, and Three.js quaternion transforms. The Live Viewer can be demonstrated in mock mode, and the parametric enclosure has exported STEP/STL artifacts.

The mock bridge produces synthetic 50 Hz Orientation Packets. It is useful for demonstrating the software capture path and viewer, but it is not a physical rate or drift result.

For a short local mock capture used during preparation, the analyzer reported 379 packets, 0 sequence drops, 10.53 seconds, and 35.89 Hz observed host arrival rate. The configured source cadence is 50 Hz; the lower observed rate is host scheduling behavior in this run and must not be presented as a hardware measurement.

## 4. Hardware limitation

The supplied gyro did not provide a reliable acknowledged signal after repeated bring-up attempts, and the Arduino Nano retry did not produce trustworthy data. The ESP32-C3 WROOM target also exposed board/library compatibility constraints. Therefore, the physical BLE link, 5-minute rate log, 10-minute Stationary Drift result, and INA219 current measurements remain unverified. The diagnosis and recovery plan are in `hardware-diagnosis.md`.

## 5. Kit-part rationale and power

The intended design uses the ESP32-C3 as the Sensor Node, MPU-6050 as the 6-DOF IMU, 3×AA holder as the source, 1N5819 for reverse-polarity protection, MCP1825S-3302E as the 3.3 V regulator, INA219 for current measurement, tactile button for recalibration, LEDs for status, and a vibration motor as an optional feedback output. The power document contains the regulator/dropout calculation and an estimated streaming runtime; measured INA219 values are intentionally marked as pending.

## 6. Next version

The next iteration should begin with a known-good IMU and a confirmed PlatformIO board/library combination. Then the existing software path can be exercised end-to-end, real logs can replace mock evidence, current consumption can replace estimates, and the wiring SVG can be reconciled with the final GPIO table.

## Evidence classification

`Verified` means supported by code, tests, or exported artifacts. `Software-only` means demonstrated using controlled or synthetic inputs. `Designed` means documented but not fully bench-proven. `Blocked` means dependent on the failed physical sensor path.
