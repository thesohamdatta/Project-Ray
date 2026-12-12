# Project Ray MPU-6050 bring-up and orientation improvement plan

Date: 2026-12-12
Scope: MPU-6050 I²C bring-up, raw-data decoding, orientation initialization/fusion, tests, and the Nano bench diagnostics. No firmware code was changed for this note.

## Evidence boundary

This note separates:

- **Source-backed facts** — claims from the local InvenSense PDFs or official Arduino/PlatformIO documentation.
- **Project observations** — behavior and implementation found in this repository, including native-test results and the existing bench handoff.
- **Hypotheses** — plausible explanations or improvements that still require measurement or a hardware cross-test.

The local primary references are [MPU-6000/6050 Product Specification](../../assets/MPU-6000-6050Datasheet1.pdf) and [MPU-6000/6050 Register Map and Descriptions](../../assets/RM-MPU-6000A,6050%20map.pdf). TDK/InvenSense also publishes the [Product Specification](https://invensense.tdk.com/wp-www.invensense.com/wp-content/uploads/2015/02/MPU-6000-Datasheet1.pdf) and [register-map search result](https://www.invensense.tdk.com/en-us/search-result?query=6050). The practical secondary reference supplied by the user is [MPU 6050 Tutorial on Instructables](https://www.instructables.com/MPU-6050-Tutorial-How-to-Program-MPU-6050-With-Ard/); it was reachable, but its page exposed no readable text to the research tool, so it is not used to support any decisive claim.

## Source-backed facts

### Electrical and register contract

- The raw IC's VDD operating range is 2.375–3.46 V. The MPU-6050's VLOGIC may be 1.8 V or VDD. Its I²C interface supports standard mode and Fast-mode up to 400 kHz. AD0 selects the 7-bit address `0x68` (low) or `0x69` (high). ([Product Specification, electrical specifications](../../assets/MPU-6000-6050Datasheet1.pdf); [official copy](https://invensense.tdk.com/wp-www.invensense.com/wp-content/uploads/2015/02/MPU-6000-Datasheet1.pdf))
- `WHO_AM_I` is register `0x75` (decimal 117), reset value `0x68`. The register reports the device's address bits; AD0 changes the bus address, not the `WHO_AM_I` value. (Local [register map](../../assets/RM-MPU-6000A,6050%20map.pdf), section 4.34.)
- After power-up the device comes up in sleep mode. `PWR_MGMT_1` is `0x6B`; `CLKSEL=1` selects the PLL referenced to the X gyro. The register-map document recommends a gyro-based clock reference for improved stability. (Local [register map](../../assets/RM-MPU-6000A,6050%20map.pdf), sections 3 and 4.30.)
- With `DLPF_CFG=0`, gyro sampling is 8 kHz. With `DLPF_CFG=1..6`, the gyro sampling rate is 1 kHz. The sample-rate divider is `Sample Rate = Gyro Output Rate / (1 + SMPLRT_DIV)`. Therefore `DLPF_CFG=3` plus `SMPLRT_DIV=4` yields a nominal 200 Hz output rate from the 1 kHz gyro rate. The local product specification lists the corresponding `DLPF_CFG=3` bandwidths as approximately 42 Hz gyro and 44 Hz accelerometer. (Local [product specification](../../assets/MPU-6000-6050Datasheet1.pdf), timing/filter tables; local [register map](../../assets/RM-MPU-6000A,6050%20map.pdf), registers 25–26.)
- At `FS_SEL=0`, the gyro full-scale range is ±250 °/s with 131 LSB/(°/s). At `AFS_SEL=0`, the accelerometer range is ±2 g with 16,384 LSB/g. Both outputs are 16-bit two's-complement values. (Local [product specification](../../assets/MPU-6000-6050Datasheet1.pdf), sections 6.1 and 6.2.)
- The contiguous output registers begin at `ACCEL_XOUT_H` `0x3B` and contain six accelerometer bytes, two temperature bytes, and six gyro bytes through `GYRO_ZOUT_L` `0x48`: 14 bytes total. (Local [register map](../../assets/RM-MPU-6000A,6050%20map.pdf), sections 4.18–4.21.)

### Official bus/API behavior

- Arduino `Wire.beginTransmission()` queues a controller-to-peripheral transaction; `endTransmission()` returns a status; `requestFrom()` requests bytes and returns the number received. Arduino documents the repeated-start form `requestFrom(address, quantity, false)` as retaining the bus, while `true` sends a stop. ([Arduino I²C/Wire overview](https://docs.arduino.cc/learn/communication/wire), [requestFrom reference](https://docs.arduino.cc/language-reference/en/functions/communication/wire/requestFrom), [API table](https://docs.arduino.cc/learn/programming/reference))
- PlatformIO distinguishes native tests, which are suitable for hardware-independent components and mocks, from embedded tests, which require a target device. ([PlatformIO test types](https://docs.platformio.org/en/latest/advanced/unit-testing/runner.html), [native platform](https://docs.platformio.org/en/stable/platforms/native.html))

## Project observations

### `firmware/src/imu_sensor.cpp`

The adapter is closely aligned with the source contract:

- It uses ESP32-C3 GPIO8/GPIO9, initializes `Wire` at 400 kHz, and performs a nine-clock SCL recovery attempt plus an explicit STOP before `Wire.begin()`.
- It probes the requested address (normally `0x68`), then falls back to `0x69` if the first register read fails. It accepts `WHO_AM_I` `0x68` and also `0x75`.
- It writes `PWR_MGMT_1=0x01`, waits 10 ms, then writes `CONFIG=0x03`, `SMPLRT_DIV=0x04`, `GYRO_CONFIG=0x00`, and `ACCEL_CONFIG=0x00`.
- It reads one 14-byte burst beginning at `0x3B`, preserving the accel/temperature/gyro register ordering. The caller supplies `dt_s`; the sensor adapter does not derive timing from sensor data or an interrupt.

Important discrepancies or risks:

1. **`WHO_AM_I=0x75` is not supported by the local MPU-6050 register map.** It may be intended as a compatibility allowance for a clone or different part, but it weakens identity checking and should be justified by a known module. This is a hypothesis about compatibility, not evidence that the connected board is a different device.
2. **The fallback is not a complete address scan.** If `0x68` ACKs but returns an unexpected identity, the function returns failure rather than trying `0x69`; if the caller supplies another starting address, the fallback still hard-codes `0x69`.
3. **Configuration is write-only.** The adapter does not read back `PWR_MGMT_1`, `CONFIG`, `SMPLRT_DIV`, `GYRO_CONFIG`, or `ACCEL_CONFIG`, so a bus that ACKs but corrupts data is not distinguished from a correctly configured sensor.
4. **Read errors are bounded only at the application level.** `main.cpp` retries after ten failed reads, but the adapter does not configure or inspect an Arduino Wire timeout. The official Wire API exposes timeout configuration and a timeout flag in the API table; using it should be considered before relying on recovery from a held bus.
5. **The recovery waveform assumes the GPIO can safely drive SCL high.** On an I²C bus, high is normally released to the pull-up. The current behavior may work on the board but should be checked against the ESP32 Arduino GPIO/I²C implementation and with a logic analyzer before treating it as a general recovery primitive.

### `firmware/lib/project_ray/mpu6050_parser.cpp` and orientation path

- `mpu6050_parser.cpp` decodes big-endian signed 16-bit values, skips temperature bytes 6–7, divides accel by 16,384 and gyro by 131, then applies the configured axis index/sign mapping. The current configuration is identity mapping, so the installed sensor axes are assumed to already match the Project Ray Body Frame.
- `orientation_engine.cpp` accepts stationary samples whose accel magnitude is 0.7–1.3 g and gyro magnitude is at most 35 °/s, averages 300 accepted samples, subtracts the averaged gyro bias, and initializes roll/pitch from averaged gravity. At the configured 200 Hz, 300 accepted samples represent about 1.5 s, but motion or invalid magnitude extends wall-clock calibration time.
- Fusion is configured for 200 Hz, ENU convention, gain 0.5, acceleration rejection 10°, and no magnetometer. `main.cpp` reads at 200 Hz and emits every fourth fused state as a 50 Hz Orientation Packet.
- The orientation design has an expected limitation: with only gyro plus accelerometer, gravity can correct tilt but cannot provide absolute yaw. Any stationary yaw-drift acceptance test must therefore measure residual gyro bias, temperature effects, and filter behavior rather than expect a fixed world heading.

### Tests and diagnostics

- `py -m platformio test -e native` was run during this research: **12 test cases passed** across hardware config, MPU parser, orientation engine, packet packing, and status logic. This validates software fixtures, not a live sensor or I²C electrical path.
- Existing parser tests cover gravity scaling, signed gyro decoding, `dt_s` propagation, and one explicit axis remap/sign convention. Existing orientation tests cover stationary gyro-bias removal, gravity-based roll initialization, quaternion normalization, and a 90°/s synthetic yaw integration.
- There are no native tests for `ImuSensor::begin()` or `readSample()` because they depend on Arduino and Wire. There are also no tests for NACK handling, short reads, configuration read-back, timeout recovery, address selection, or malformed/partial bursts.
- `firmware/nano-bench/i2c_scanner.cpp` scans `0x08..0x77` at 100 kHz and reads `WHO_AM_I` from ACKing devices. `probe_scanner.cpp` performs address-only scans. `pullup_test.cpp` compares line levels with internal pull-ups off/on. These are useful isolation tools, but they use Nano pins A4/A5 and are not a direct proof of the ESP32-C3 GPIO8/GPIO9 path.
- `firmware/nano-bench/HANDOFF.md` records repeated zero-ACK results at `0x68`/`0x69` with the suspect GY-521, clean idle-high bus lines, and successful upload/library execution. It records the leading conclusion as a dead/damaged module or I²C interface, while explicitly noting that a same-module ESP32 cross-test, replacement module, and known-good I²C-device test were still outstanding. Treat those as project history, not a new measurement from this research pass.
- The working tree already contains an unrelated whitespace-only modification in `firmware/nano-bench/src/main.cpp`; it was preserved and not edited.

## Hypotheses to verify

1. The leading hardware hypothesis remains a failed GY-521/MPU-6050 module or damaged I²C interface, because the bench handoff reports no ACK at either legal address despite an apparently active bus. A replacement-module test is the shortest discriminating experiment.
2. If a replacement module ACKs but orientation is wrong, the likely cause is physical board orientation versus the identity axis mapping, not the raw endian/scaling math. Verify one face-up gravity pose and one known 90° rotation before changing signs.
3. If the sensor ACKs but initialization is intermittent, configuration read-back and Wire timeout telemetry should distinguish electrical integrity, clone behavior, and software scheduling.
4. The 42/44 Hz filter bandwidth is reasonable for a 200 Hz output stream, but it is an engineering choice rather than proof of best motion quality. A later comparison against `DLPF_CFG=2` or `4` should use the same repeatable motion and drift measurements.

## Prioritized safe improvement plan

### P0 — prove the physical path without changing orientation code

1. Use a known-good MPU-6050/GY-521 module. With power off, verify common ground, 3.3 V logic compatibility, SDA→GPIO8, SCL→GPIO9, and the module's AD0 level. Do not infer a module schematic from the LED or silkscreen.
2. Run a minimal ESP32-C3 probe at 100 kHz: address scan, `WHO_AM_I` read at `0x68` and `0x69`, and line-idle reporting. Only after a stable ACK/identity should the main firmware be used.
3. Capture one raw stationary burst and one known rotation. Record raw bytes, decoded values, supply voltage, and board pose. This turns the axis mapping from an assumption into evidence.

### P1 — make initialization observable and bounded

1. Add a testable Wire/transport seam (or a small fake transport) around register reads/writes so native tests can exercise ACK, NACK, short-read, and timeout paths without a sensor.
2. Read back every configuration register after writing it and log the actual address, identity, and register values at bring-up.
3. Replace the permissive `0x75` identity allowance with an explicit compatibility policy: either require the datasheet value `0x68`, or name and test the clone/device that justifies the alternate value.
4. Configure and report Wire timeouts where supported by the ESP32 Arduino core; retain the existing application retry, but make the recovery state and error reason visible.
5. Revisit bus recovery so SCL/SDA are released high rather than actively driven high, and validate it with a logic analyzer or documented core behavior.

### P2 — strengthen orientation correctness

1. Add fixture tests for all six gravity directions and for each permitted axis permutation/sign mapping. Assert the expected roll/pitch signs in the Project Ray Body Frame.
2. Add calibration rejection tests: out-of-range acceleration, excessive gyro magnitude, too few accepted samples, and a stationary sample with a non-default `dt_s`.
3. Add a deterministic synthetic sequence with changing `dt_s` and verify that integration follows elapsed time rather than the nominal 200 Hz.
4. Log temperature from the existing two temperature bytes during bench runs. Use it to explain bias/Stationary Drift changes; do not claim thermal compensation until measured.
5. Keep yaw explicitly labeled as relative heading. If absolute heading is later required, specify a magnetometer or another external reference and its frame calibration.

### P3 — validate with hardware acceptance evidence

After P0–P2, run: stationary raw-data stability; six-pose gravity sign check; controlled 90° rotations about each body axis; 5-minute packet-rate capture; and 10-minute stationary-drift capture. Store raw evidence separately from native fixtures and mock BLE data.

## Sensor-free concrete test cases

These can run on Windows with PlatformIO native tests or a pure fake transport; none requires a working MPU-6050:

1. **Burst decode:** feed the known 14-byte fixture already used by `test_mpu6050_parser`; assert `0x4000 → +1 g`, `0xFF7D → -1 °/s`, `0x0106 → +2 °/s`, and `dt_s` preservation.
2. **Signed extremes:** feed `0x8000`, `0x7FFF`, `0x0000`, and assert two's-complement conversion and no unsigned wrap.
3. **Axis contract:** run all six single-axis permutations and sign combinations; assert that each maps raw gravity to the documented Body Frame direction.
4. **Atomic-read contract:** fake `endTransmission(false)` success followed by exactly 14 bytes; assert the parser is called once with bytes 0–13 in order. Return 13 bytes and assert `readSample()` fails without publishing a partially decoded sample.
5. **Address/identity matrix:** fake ACK/NACK combinations for `0x68` and `0x69`, `WHO_AM_I=0x68`, unexpected identity, and no device; assert the selected address and failure reason.
6. **Configuration read-back:** fake successful writes and matching/mismatching reads for registers `0x6B`, `0x1A`, `0x19`, `0x1B`, and `0x1C`; assert that mismatches prevent `ready_` from becoming true.
7. **Calibration gate:** feed 299 valid stationary samples, then one valid sample; assert calibration occurs only on the 300th accepted sample. Interleave invalid-motion samples and assert they do not increment the accepted count.
8. **Gravity poses:** feed synthetic ±X, ±Y, ±Z gravity vectors and assert finite, expected roll/pitch initialization and a normalized quaternion.
9. **Time-step integration:** feed the same gyro rate with 5 ms and 10 ms steps; assert approximately 2:1 accumulated angle over equal sample counts.
10. **Retry/recovery state machine:** inject ten consecutive read failures followed by success; assert the application reports the error/reinitializes and then returns to the ready path without emitting a packet from failed samples.
11. **NaN/invalid-input policy:** feed non-finite or zero-magnitude accel fixtures and define an explicit expected behavior (reject, hold, or fail-safe) before adding the corresponding guard.

## References

- Local primary PDFs: [MPU-6000/6050 Product Specification](../../assets/MPU-6000-6050Datasheet1.pdf) and [MPU-6000/6050 Register Map](../../assets/RM-MPU-6000A,6050%20map.pdf).
- TDK/InvenSense: [Product Specification PDF](https://invensense.tdk.com/wp-www.invensense.com/wp-content/uploads/2015/02/MPU-6000-Datasheet1.pdf), [official 6050 search page](https://www.invensense.tdk.com/en-us/search-result?query=6050).
- Arduino: [Wire/I²C overview](https://docs.arduino.cc/learn/communication/wire), [`requestFrom()`](https://docs.arduino.cc/language-reference/en/functions/communication/wire/requestFrom), [API reference](https://docs.arduino.cc/learn/programming/reference).
- PlatformIO: [unit-testing test types](https://docs.platformio.org/en/latest/advanced/unit-testing/runner.html), [`pio test`](https://docs.platformio.org/en/latest/core/userguide/cmd_test.html), [native platform](https://docs.platformio.org/en/stable/platforms/native.html).
- Secondary practical reference supplied by the user: [Instructables MPU-6050 tutorial](https://www.instructables.com/MPU-6050-Tutorial-How-to-Program-MPU-6050-With-Ard/) (accessible URL, but no readable page text was available to this research pass).

## Iteration 1 — implemented and verified

The first safe iteration implemented the highest-value sensor-free changes from P1/P2:

- Added `mpu6050_identity.h` with the datasheet-backed `WHO_AM_I=0x68` contract.
- Changed `ImuSensor::begin()` to probe both legal addresses (`0x68` and `0x69`) and reject the previously permissive `0x75` value.
- Added native identity tests, signed 16-bit extreme-value parser coverage, and a calibration test proving nonstationary samples do not advance the calibration counter.
- Preserved the physical limitation: these tests validate software behavior only and do not prove that the connected GY-521 produces an I²C ACK.

Verification after the iteration:

- Native firmware tests: **15 test cases passed**.
- ESP32-C3 firmware build: **successful**.
- Viewer Python tests: **12 passed**.
- Three.js tests: **9 passed**.
- CAD tests: **21 passed**.

The next iteration should introduce a fake Wire/transport seam for configuration read-back, NACK/short-read behavior, and timeout recovery. That seam should be added before changing bus-recovery timing or claiming hardware robustness.
