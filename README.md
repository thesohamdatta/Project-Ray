# Project Ray

Battery-powered 6-DOF motion sensor that streams orientation from an ESP32-C3 over BLE to a Python bridge and 3D Live Viewer.

<p align="center">
  <img src="./cad/renders/sensor_node_iso.png" width="700" alt="Isometric render of the Project Ray Sensor Node enclosure">
</p>

<p align="center"><em>Parametric Sensor Node enclosure: electronics bay, battery bay, USB-C opening, and calibration plunger.</em></p>
Audit the submission below before I send it. Check every claim strictly against my verified facts and attached files.

1. Factuality & Scope: Flag any invented numbers, inflated claims, unverified hardware/backend claims, or stale dates/status.
2. Clarity & Tone: Flag vague phrasing, filler, or awkward formatting.
3. Completeness: Check if anything requested or implied is missing, unclear, or ambiguous.
4. Actionable Fixes: Give exact line-by-line corrections for any issues found, then give a clear GO / HOLD verdict.

Submission to audit:
[PASTE YOUR PROMPT OR SUBMISSION TEXT HERE]
> [!NOTE]
> The firmware, schematic, and 3D CAD enclosure are complete. A physical hardware demo video is being added shortly; live sensor, BLE, and power measurements remain hardware validation items.

## Architecture & hardware

The Sensor Node reads an MPU-6050 over 400 kHz I²C, performs startup calibration and orientation fusion, then sends fixed-size Orientation Packets at 50 Hz over BLE. The Python bridge receives packets for CSV logging and the Three.js Live Viewer.

| Component | Power | ESP32-C3 pin / interface | Firmware module |
| --- | --- | --- | --- |
| MPU-6050 / GY-521 | 3.3 V, GND | GPIO8 SDA, GPIO9 SCL; I²C address `0x68` | `imu_sensor.*`, `mpu6050_parser.*` |
| Calibration button | 3.3 V pull-up; switch to GND | GPIO10 | `status_io.*`, `status_logic.*` |
| Onboard status LED | 3.3 V | GPIO6 | `status_io.*` |
| Spare header | — | GPIO7 | Reserved |
| BLE link | ESP32-C3 radio | NimBLE GATT notify | `ble_link.*` |
| Power rail | 3× AA → 1N5819 → MCP1825S-3302E → 3.3 V | — | `docs/hardware/wiring-diagram.md` |

![Project Ray Sensor Node wiring schematic](./docs/hardware/wiring-diagram.svg)

See the [wiring notes](./docs/hardware/wiring-diagram.md) for power protection, USB-C back-feed checks, and bench verification status.

## Virtual Live 3D demo

<p align="center">
  <a href="https://ai.studio/apps/eb8364f2-4519-43a2-b8a6-870d8aa4a235"><img src="./viewer/renders/qwr-motion-lab-live-3d.png" width="900" alt="QWR Motion Lab virtual Live 3D viewer showing simulated roll, pitch, and yaw with 30° ring ticks"></a>
</p>

<p align="center"><a href="https://ai.studio/apps/eb8364f2-4519-43a2-b8a6-870d8aa4a235"><strong>Try the virtual demo — click here to open it</strong></a></p>

<p align="center"><em>Virtual/simulated demo (not live hardware): the Three.js Live Viewer in its 50 Hz hardware-sim mode, showing roll/pitch/yaw readouts, the orientation quaternion, and 30° ring ticks around the Sensor Node model. Click the screenshot or the link above to open the demo (a Google/AI Studio sign-in may be required).</em></p>

## Repository structure

```text
firmware/
├── src/                  ESP32-C3 hardware adapters and main loop
├── lib/project_ray/      packet, parser, fusion, and status modules
├── include/config.h      rates, pins, BLE identifiers
└── test/                 native C++ tests
viewer/
├── src/project_ray_viewer/  BLE/mock bridge, CSV logger, metrics
├── web/                     Three.js Live Viewer
└── renders/                 virtual Live 3D demo screenshot
cad/
├── src/                  build123d parametric enclosure
├── checks/               assembly and clearance checks
├── renders/              enclosure renders
└── out/                  STEP/STL exports
docs/
├── hardware/             wiring, power, and bench verification
├── adr/                  engineering decisions
└── submission/           reports, checklist, and working notes
```

## Quick start

1. Install PlatformIO and connect the ESP32-C3 over USB-C. Keep the battery switch **OFF** while flashing.
2. Build and flash the firmware:

   ```powershell
   cd firmware
   py -m platformio run -e esp32c3
   py -m platformio run -e esp32c3 -t upload
   ```

3. Run the firmware unit tests:

   ```powershell
   py -m platformio test -e native
   ```

4. Check or export the enclosure from the repository root:

   ```powershell
   py -m pytest cad/tests
   cad run cad/checks/check_assembly.py
   cad run cad/src/exports.py
   ```

   Open the generated files in `cad/out/` or the source assembly at `cad/src/assembly.py`.

## Trade-offs & roadmap

- The 48-hour build prioritized a testable firmware core, a fixed 17-byte Orientation Packet, and a parametric enclosure over physical measurement completion.
- Power regulation, reverse-polarity protection, antenna keep-out, and printability were designed into the enclosure and wiring documentation.
- Next: assemble the physical Sensor Node, capture a real 5-minute 50 Hz BLE run, and record the hardware walkthrough video.

## Process documentation

- [How I worked](./docs/submission/how-i-work.md)
- [Evidence checklist](./docs/submission/evidence-checklist.md) — includes the required session-log submission item; session logs are not currently present in this repository.

