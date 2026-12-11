# Handoff — Arduino Nano + jarzebski Arduino-MPU6050 bench test

## One-line status

The `jarzebski/Arduino-MPU6050` library is installed and verified on both ESP32-C3 and Arduino Nano builds, but the currently connected GY-521/MPU-6050 module never ACKs on I2C at `0x68` or `0x69`. Wiring, power, orientation, board, upload path, library, and sketch have all been exercised. Leading conclusion: **the MPU-6050 chip/module is dead or its I2C interface is damaged**. A same-module cross-test on ESP32-C3 (or a replacement module) is still the definitive confirmation.

## User goal

- Install `https://github.com/jarzebski/Arduino-MPU6050.git` and verify it.
- Then use an Arduino Nano for bench testing of the MPU-6050 before relying on the ESP32-C3 path.
- User supplied the library's `MPU6050_gyro_simple` example (pasted twice; deduplicated when saved) and asked to test with that exact code.

## Environment and hardware

- OS/workspace: Windows, repo at `C:\Users\SIDDHESHWAR PATIL\Desktop\Soham\Project Ray`.
- PlatformIO is **not on PATH**. Use:
  `& "$env:USERPROFILE\.platformio\penv\Scripts\pio.exe" ...`
- Bench board: Arduino Nano clone, ATmega328P, CH340 USB (`USB VID:PID=1A86:7523`), seen as **COM7** (re-detect before future uploads).
- PlatformIO board setting that uploads successfully: `nanoatmega328new` (new bootloader). Do not switch to old-bootloader `nanoatmega328` unless upload fails.
- Sensor: GY-521-style MPU-6050 module. User photo showed the edge labels `VCC GND SCL SDA` (upside down in photo). Module power LED was reported lit when powered from Nano 5 V.
- Serial monitor must be closed before upload. With VS Code/IDE Serial Monitor open, upload failed with `PermissionError(13, 'Access is denied')` on COM7. After user closed it, upload succeeded.

## Repository changes made

### ESP32-C3 project

- Added the jarzebski library URL to the `esp32c3` environment in `firmware/platformio.ini:28`:
  `https://github.com/jarzebski/Arduino-MPU6050.git`
- `pio pkg install -e esp32c3` installed `Arduino-MPU6050@0.0.0+20261212011712.sha.cf72985` into `firmware/.pio/libdeps/esp32c3/Arduino-MPU6050`.
- ESP32-C3 firmware build succeeded (full build and later incremental build). Flash previously reported 46.3%, RAM 7.7%.

### New standalone Nano bench project

Created `firmware/nano-bench/` as a separate PlatformIO project so Nano testing does not disturb the ESP32-C3 firmware:

- `firmware/nano-bench/platformio.ini` — `board = nanoatmega328new`, Arduino framework, 115200 baud, jarzebski library in `lib_deps` (line 22).
- `firmware/nano-bench/src/main.cpp` — currently the user's gyro example (last sketch uploaded to the Nano). One necessary PlatformIO-only fix was added: a forward declaration `void checkSettings();` before `setup()`, because Arduino IDE auto-generates prototypes but PlatformIO does not. Logic otherwise matches the user's code.
- Diagnostic variants saved beside `src/` (not compiled from there):
  - `gyro_example_user.cpp` — backup/copy of the user's gyro example.
  - `i2c_scanner.cpp` — full 0x08–0x77 scan plus WHO_AM_I reads for ACKing devices.
  - `probe_scanner.cpp` — probe-only address scan (no register reads; safer first test on a replacement module).
  - `pullup_test.cpp` — A4/A5 pull-up presence/analog test.
  - `HANDOFF.md` — this file.

Git state at handoff: `firmware/platformio.ini` modified; `firmware/nano-bench/` untracked. Do not commit `.pio/` build artifacts.

## Library API facts (avoid repeating the initial mistake)

Installed jarzebski library is v1.0.3. Correct API is in `.pio/libdeps/.../Arduino-MPU6050/MPU6050.h`:

- `bool begin(mpu6050_dps_t scale = MPU6050_SCALE_2000DPS, mpu6050_range_t range = MPU6050_RANGE_2G, int mpua = MPU6050_ADDRESS)` — returns false unless WHO_AM_I (`0x75`) reads `0x68`.
- `setScale()`, `setRange()`, `setClockSource()`, `setDLPFMode()`
- `readRawAccel()`, `readNormalizeAccel()` (g), `readRawGyro()`, `readNormalizeGyro()` (deg/s)
- `readTemperature()` already returns degrees C as `float` (do not apply the manual `/340 + 36.53` conversion again).
- Names such as `initialize()`, `testConnection()`, `setFullScaleAccelRange()` are **I2Cdev-style names and do not exist in this library**. An initial smoke sketch using those names failed to compile; it was replaced/fixed.

Harmless library warnings during builds include `#endif;` extra-token warnings in upstream `MPU6050.cpp`.

## Verified commands

From repo root (PowerShell):

```powershell
# Build + upload Nano bench sketch (main.cpp currently = user gyro example)
& "$env:USERPROFILE\.platformio\penv\Scripts\pio.exe" run -d firmware/nano-bench -t upload --upload-port COM7

# Build only
& "$env:USERPROFILE\.platformio\penv\Scripts\pio.exe" run -d firmware/nano-bench

# Detect serial ports if COM number changes
& "$env:USERPROFILE\.platformio\penv\Scripts\pio.exe" device list

# ESP32-C3 build check
& "$env:USERPROFILE\.platformio\penv\Scripts\pio.exe" run -d firmware -e esp32c3
```

Serial capture used during diagnosis: PowerShell `System.IO.Ports.SerialPort` on COM7 at 115200 baud with `DtrEnable = $true`, reading for ~7–20 s (opening the port resets the Nano). Interactive `pio device monitor` works too, but remember to close it before any subsequent upload.

## Diagnostic sequence and evidence

1. **User gyro example uploaded and run.** Serial repeatedly printed:
   `Initialize MPU6050` then `Could not find a valid MPU6050 sensor, check wiring!` every 500 ms. This confirmed upload/code execution and reproduced the failure.
2. **Full I2C scanner (`i2c_scanner.cpp`, 100 kHz):**
   - `SDA(A4) idle = 1`, `SCL(A5) idle = 1` (lines pulled high, not stuck low).
   - `0x68 endTransmission error=2`, `0x69 endTransmission error=2` (NACK / no address acknowledgement).
   - **No device ACKed at any address 0x08–0x77.**
3. **Pull-up presence test (`pullup_test.cpp`):** with Nano internal pull-ups OFF, A4/A5 analog read a stable ~702 on both lines across repeated cycles; with internal pull-ups ON, ~783. Interpretation used at the time: an external pull-up network (module pull-ups to a ~3.3 V rail) is present on A4/A5; lines were not simply floating or shorted to GND.
4. **SDA/SCL swap test (module end only):** after swapping, scans **hung** mid-scan (full scanner hung during its register read; probe-only scanner completed one pass then hung). Interpretation: original orientation was correct; crossed wiring put the module's SDA output onto the Nano SCL line, causing the AVR Wire code to wait indefinitely. User swapped back, and repeated probe scans completed cleanly again — swap-back verified remotely.
5. **After swap-back:** probe scanner repeatedly reported `total ACKs: 0`.
6. **Power checks:** user reported module LED lights up; module VCC was first on Nano `5V`. Later user moved VCC to the Nano `3V3` pin (present near D13/USB end on this clone, as shown in the stock Nano photo user sent) and re-scan still showed 0 ACKs.
7. **Pin mapping:** user confirmed the proposed mapping after being given the wire-trace template (module `VCC -> Nano 5V/3V3` depending on test, `GND -> GND`, `SCL -> A5`, `SDA -> A4`). Module-side photo also showed connectors on the `VCC GND SCL SDA` pins.
8. **Final confirmation:** probe scan still 0 ACKs; copied `gyro_example_user.cpp` back to `src/main.cpp`, uploaded, and captured the same `Could not find a valid MPU6050 sensor` loop.

## Current board/project state

- Last sketch uploaded to the Nano: the user's gyro example from `firmware/nano-bench/src/main.cpp`.
- The Nano is currently looping the “check wiring” message with the suspect module attached (wiring as last set by user: VCC moved to `3V3`; mapping confirmed).
- To run a diagnostic again, copy the desired diagnostic `.cpp` over `src/main.cpp`, upload, capture, then restore `gyro_example_user.cpp` → `src/main.cpp` afterward.

## Conclusion and confidence

**Leading conclusion:** dead/damaged MPU-6050 chip or GY-521 module I2C interface.

Ruled out with good evidence: sketch logic, library installation, PlatformIO/build/upload path, serial port, Nano TWI operation (clean repeated scans; crossed-wire hang signature), SDA/SCL orientation, gross wiring/power (LED on; both 5 V and 3.3 V module supply tried; mapping confirmed).

Not yet done (definitive confirmation):
- Same module cross-tested on another controller (ESP32-C3).
- A second GY-521 module tested on the Nano.
- Another known I2C device tested on the Nano bus.

Note: during the crossed-wire test the module's SDA did electrically drag the Nano SCL line low (hang), so some module circuitry is active; nevertheless its address/WHO_AM_I interface never responds with correct wiring on either supply rail.

## Recommended next steps for the next agent

Do not restart the wiring/code investigation from scratch. Ask the user to choose one:

### Option A — replacement GY-521 module (preferred)

1. User wires replacement module exactly: `VCC -> Nano 5V`, `GND -> GND`, `SCL -> A5`, `SDA -> A4`.
2. Copy `probe_scanner.cpp` to `src/main.cpp`, upload to the detected COM port, capture serial.
3. Expected success: `ACK at 0x68`.
4. Restore `gyro_example_user.cpp` to `src/main.cpp`, upload, capture. Expected: settings print, gyro calibration (module must be still during `calibrateGyro()`), then streaming `Xraw/Yraw/Zraw` and `Xnorm/Ynorm/Znorm`.

### Option B — cross-test suspect module on ESP32-C3

1. Disconnect Nano (avoid two boards fighting over serial ports).
2. Wire module for ESP32-C3 3.3 V logic: `VCC -> ESP32 3V3` (do **not** use 5 V for module VCC in this cross-test), `GND -> GND`, `SDA -> GPIO8`, `SCL -> GPIO9` (from `firmware/include/config.h:36-37`).
3. Detect the ESP32 serial port, create a small temporary probe sketch/env using Arduino `Wire.begin(8, 9)` at 100 kHz, upload, capture.
4. If ACK/WHO_AM_I works on ESP32-C3 → suspect Nano clone A4/A5/TWI path despite earlier evidence. If still no ACK → module confirmed dead.

### Option C — sanity-check Nano bus with another I2C device

If any known-good I2C device (OLED, RTC, EEPROM, another sensor) is available, run `probe_scanner.cpp` on the Nano. An ACK at that device's address would further isolate the fault to the MPU-6050 module.

## Communication notes

- User communicates in very short/simple English (“done”, “1 yes 2 yes”, “now retry”). Give one or two concrete physical actions at a time, with exact pin names and colors where relevant. Short numbered steps work best.
- Previously asked items already answered — do not re-ask unless needed: LED lights up; VCC tried on 5 V and 3V3; wire mapping confirmed; Nano is a classic CH340 Nano clone (stock photo sent); module is the small GY-521-style board (partial pin photo sent).
- Always remind the user to close the Serial Monitor before an upload, or uploads fail with COM “Access is denied.”
