# QWR BLE Motion Sensor Prototype Workbench

A precision telemetry lab and hardware engineering workbench for the ESP32-C3 (`µEDesign µEC3`) + MPU-6050 Bluetooth LE motion-tracking prototype—combining a live to-scale 3D orientation viewer over Web Bluetooth (with a built-in 50 Hz hardware simulator), timestamped rate/drift loggers, Arduino C++ Madgwick firmware, an exportable wiring schematic, an alkaline power-budget analyzer, a parametric 3D-printable enclosure CAD exporter (STEP & STL), and a 2-page technical report builder.

---

### User Review & Critical Decisions

> [!IMPORTANT]
> The following architectural and aesthetic choices were confirmed during clarification and establish our engineering baseline before implementation:

- **Confirmed Scope — Full Engineering Workbench**: Deliver the live 3D Web Bluetooth orientation viewer & 50 Hz logger alongside integrated workspaces for Arduino C++ firmware, interactive wiring schematic, alkaline power budget, parametric 3D enclosure CAD (STEP/STL export), and technical submission reports.
- **Confirmed Firmware Stack — Arduino C++ + 6-Axis Madgwick AHRS**: Target the ESP32-C3 (`µEDesign µEC3`) using Arduino C++ with `NimBLE` / BLE GATT notifications at 50 Hz, 400 kHz I²C sampling of the MPU-6050, a startup stationary bias calibration routine, and Madgwick 6-DoF quaternion fusion.
- **Confirmed Telemetry Transport — Web Bluetooth API + Built-in 50 Hz Simulator**: Connect directly from Chromium-based browsers to the ESP32-C3 via Web Bluetooth GATT notifications, paired with a physically modeled 50 Hz simulator (including gyro bias, noise, startup calibration, and exact 30° tilt reference presets) for instant testing without hardware attached.
- **Confirmed Visual Aesthetic — Precision Dark Telemetry Lab**: Deep space obsidian (`#07090E`) canvas, crisp 1px slate structural panels (`#111827` / `#1E293B`), laser cyan (`#06B6D4`) and telemetry amber (`#F59E0B`) calibrated accents, high-contrast world reference axes, and tabular monospace numeric readouts.
- **Hardware Pin & Power Protection Default (Recommended)**: Route MPU-6050 I²C to **GPIO4 (SDA)** and **GPIO5 (SCL)** (avoiding `GPIO8` onboard LED and `GPIO9` BOOT strapping pin on the µEC3), and place a low-drop **1N5819 / SS14 Schottky diode** ($V_f \approx 0.35\text{ V}$) after the 3×AA holder's built-in slide switch for reverse-polarity protection before feeding the µEC3 `5V` (`VIN`) rail.

---

### 1. Overview & Core Concept

- **What It Does**: Serves as both the live desktop/mobile receiving GUI required for the 50 Hz Bluetooth orientation test and a complete hardware prototyping workbench. Users can connect their flashed µEC3 over Web Bluetooth (or toggle the 50 Hz simulator), verify exact 1:1 angular tilt fidelity against fixed world axes and degree rings, record timestamped 5-minute rate logs and 10-minute stationary drift logs, inspect and download the complete Arduino C++ firmware + `README.md`, export the wiring schematic (SVG/PDF), analyze 3×AA alkaline battery life across the discharge curve, and inspect/export a 3D-printable enclosure as **STEP** and **STL**.
- **Target Audience / Persona**: Prototype hardware/firmware engineers validating and demonstrating an ESP32-C3 + MPU-6050 BLE IMU build and assembling all technical deliverables for review.
- **Key Value**: Eliminates disconnect between firmware math, live 3D verification, empirical rate/drift logging, power budgeting, and mechanical CAD fit—keeping every datasheet citation, pin mapping, and exported artifact synchronized from one source of truth.

---

### 2. User Experience & Visual Design

- **Key User Flows**:
  1. **Live 3D Telemetry & Orientation Verification**: Lands immediately on the dark telemetry viewport showing the composite 3D hardware prototype (PCB, ESP32-C3 module, MPU-6050 breakout, and enclosure wireframe/shell) centered over a calibrated world grid, fixed XYZ triads, and 15°/30°/45°/90° protractor rings. Clicking **Connect BLE** pairs via Web Bluetooth (or **Simulate 50 Hz** activates synthetic streaming); users run the 3-second **Startup Calibration**, test exact **+30° Roll / Pitch Calibration Check** presets, and inspect live Euler angles (`Roll`, `Pitch`, `Yaw` in degrees) and quaternion components (`w, x, y, z`) updating in sync.
  2. **50 Hz Rate & 10-Minute Drift Logging**: From the collapsible telemetry dock or Logger workspace, users start a **5-Minute Rate Test** or **10-Minute Stationary Drift Test** (plus optional fast-forward simulation benchmark for instant verification), watch real-time packet interval histograms ($\Delta t \approx 20.0\text{ ms}$) and Euler drift curves, and export raw timestamped **CSV** / **JSON** logs.
  3. **Wiring & Power Budget Analysis**: Switches to the **Wiring & Power** view to inspect the interactive pin-to-pin schematic (3×AA pack → switch → Schottky diode → µEC3 VIN/3.3V → MPU-6050 I²C) with hoverable net highlights and SVG/PDF export, alongside an interactive alkaline discharge curve (`4.8V → 3.0V`) and per-state current table with datasheet sources.
  4. **3D Enclosure CAD & STEP/STL Export**: Switches to the **CAD Enclosure** view to toggle assembled vs. exploded 3D views of the FDM-printable housing around the `68.5 × 48.5 × 19.6 mm` 3×AA holder, `27 × 24 mm` µEC3, and `20 × 16 mm` GY-521, verify USB-C, switch, and battery-cover clearances, adjust wall thickness/tolerance parameters, and download valid **STEP (ISO 10303-21 AP214)** and **Binary STL** files.
  5. **Firmware & Technical Report Export**: Switches to **Firmware & Repo** or **Report & Notes** to inspect/copy/download the ready-to-flash Arduino `.ino` sketch, `platformio.ini`, `README.md`, 2-page technical report, and `"How I worked"` summary (auto-populated with measured or simulated rate/drift/power metrics).

- **Visual Identity & Theme**:
  - *Aesthetic Direction*: Precision dark telemetry laboratory—calibrated, clinical, high-contrast instrument aesthetic with zero ornamental clutter.
  - *Color Palette & Mood* (60-30-10 discipline):
    - Dominant Canvas (60%): Deep space obsidian (`#07090E`).
    - Structural Panels & Hairlines (30%): Flat telemetry slate (`#111827`) with crisp 1px borders (`#1E293B`), and muted slate ink (`#94A3B8` secondary, `#F8FAFC` primary text).
    - Precision Accents (10%): Laser cyan (`#06B6D4`) for primary actions and roll/heading telemetry, telemetry amber (`#F59E0B`) for pitch/calibration states, emerald (`#10B981`) for nominal 50 Hz lock, and rose (`#F43F5E`) for X-axis / fault states.
  - *Typography & Hierarchy*:
    - Display / Headings: `Chakra Petch` (600–700 weight, balanced wrapping, no all-caps micro-shouting).
    - Body & Controls: `Plus Jakarta Sans` (400–600 weight, optical letter-spacing compensation on dark surfaces).
    - Telemetry, Coordinates, Code & Tables: `JetBrains Mono` with strict `tabular-nums` so fast 50 Hz updates never cause horizontal layout jitter.
  - *Component Styling & Layout*:
    - Strict 3-zone single-row Top Navigation Bar (`Brand Wordmark` — `5 Workspace Links` — `1 Primary BLE Connect CTA`).
    - Zero static pill enclosures on metadata (clean unboxed text separated by `·`), zero `//` code-comment headings, zero thick left accent borders (`border-l-4`), and zero decorative pulsing dots.
    - 3D viewports mount cleanly inside an isolated `useRef` container with a **collapsible bottom control dock** so the central 3D model remains 100% unobstructed.

- **Interactive Feedback & Motion**:
  - Three.js scenes use frame-rate independent exponential damping for camera preset transitions (`Isometric`, `Top-Down`, `Side 30° Protractor`, `Front`), software-WebGL fallback pacing (`isSoftwareGl`), and instant `1:1` direct quaternion application during live 50 Hz orientation streaming so there is zero artificial lag between board tilt and on-screen rotation.
  - UI interactions settle within 150ms using compositor-only `transform`/`opacity` transitions, with `prefers-reduced-motion` respected.

---

### 3. Key Product Decisions & Trade-Offs

- **Decision 1: Binary 20-Byte BLE Notification Packet vs. ASCII JSON Strings**
  - *Chosen Approach*: Transmit a compact 20-byte packed little-endian binary GATT notification (`uint32_t timestampMs`, `int16_t qw, qx, qy, qz` scaled by $10^4$, `int16_t roll_cdeg, pitch_cdeg, yaw_cdeg` scaled by $10^2$, `uint8_t statusFlags`, `uint8_t seq`) over BLE at 50 Hz (20 ms interval), with automatic ASCII fallback parsing if a serial/UART text line is received.
  - *Why*: Fits inside the default 23-byte BLE 4.2/5.0 ATT MTU without fragmentation, minimizing radio TX airtime and battery draw while guaranteeing deterministic 50 Hz throughput in Web Bluetooth.
  - *Alternatives Considered*: Sending verbose JSON strings over Nordic UART Service (`~95 bytes`), which forces multi-packet fragmentation or higher BLE connection-interval overhead.

- **Decision 2: Parametric Client-Side CAD Geometry + Pure-TypeScript STEP AP214 & Binary STL Exporters**
  - *Chosen Approach*: Define exact millimeter dimensions of the enclosure shell, internal mounting bosses, USB-C cutout, switch slot, and battery compartment cover in a single shared parametric geometry model that drives both the Three.js 3D CAD preview and direct client-side `.step` (ISO-10303-21 B-Rep solid faces) and `.stl` exports.
  - *Why*: Guarantees the visual 3D assembly and downloadable manufacturing `.step` file stay dimensionally identical (`68.5 × 48.5 × 19.6 mm` AA pack + `27 × 24 mm` µEC3 + `20 × 16 mm` GY-521) with zero server dependencies.
  - *Alternatives Considered*: Static pre-baked CAD assets, which would prevent adjusting wall thickness or print clearance tolerances.

- **Decision 3: 6-Axis Madgwick AHRS + Startup Stationary Calibration (Without Magnetometer)**
  - *Chosen Approach*: Sample the MPU-6050 at 100 Hz internal loop rate with a ±500 °/s gyro range and ±4 g accel range, execute a 300-sample (3-second) stationary startup bias calibration stored in RAM, apply a digital low-pass filter (`DLPF_CFG = 3`, ~44 Hz bandwidth), and run a 6-axis Madgwick update (`beta = 0.041`) before downsampling/notifying at 50 Hz.
  - *Why*: Accelerometer gravity reference completely eliminates long-term pitch and roll drift, while startup bias subtraction + zero-velocity deadband thresholding minimizes yaw random walk on a 6-DoF sensor lacking a magnetometer.
  - *Alternatives Considered*: Raw gyro integration (drifts tens of degrees per minute) or MPU-6050 proprietary closed-source DMP blob (opaque binary firmware and harder to tune live during a technical defence).

- **Decision 4: Browser-Local Persistence (`localStorage`) + File Downloads**
  - *Chosen Approach*: Persist recorded rate/drift benchmark sessions, custom calibration offsets, and CAD/power parameters in `localStorage`, with one-click export of `.ino`, `README.md`, `.csv`, `.svg`, `.step`, `.stl`, and `.md`/printable report PDFs.
  - *Why*: Hardware test workbenches run cleanly offline alongside a USB/BLE-connected microcontroller without requiring cloud sign-in walls.

---

### 4. Technical Architecture & Data Strategy *(Technical Reference)*

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                       TOP NAVIGATION BAR (3-Zone Contract)                   │
│  [QWR Motion Lab] ── [Live 3D | Rate & Drift | Wiring & Power | CAD | Docs] ── [Connect BLE]
└──────────────────────────────────────────────────────────────────────────────┘
                                       │
          ┌────────────────────────────┼────────────────────────────┐
          ▼                            ▼                            ▼
┌───────────────────┐      ┌───────────────────────┐     ┌────────────────────┐
│  Telemetry Engine │      │  Engineering Models   │     │  Local Persistence │
│  • Web Bluetooth  │─────▶│  • Power Budget Math  │     │  • Saved Sessions  │
│  • 50Hz Simulator │      │  • Parametric CAD     │     │  • Calibration Off.│
│  • Madgwick /Bias │      │  • Datasheet Constants│     │  • User Notes      │
└───────────────────┘      └───────────────────────┘     └────────────────────┘
          │                            │
          ▼                            ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                         ACTIVE WORKSPACE STAGE                               │
│                                                                              │
│  [1. Live 3D Viewer]  Three.js composite PCB + enclosure + fixed XYZ axes    │
│                       + protractor rings + HUD Euler/Quat + Collapsible Dock │
│                                                                              │
│  [2. Rate & Drift]    5-min 50Hz packet timing log + jitter histogram +      │
│                       10-min stationary drift chart + CSV/JSON export        │
│                                                                              │
│  [3. Wiring & Power]  Interactive pinout SVG schematic (SVG/Print export) +  │
│                       per-state current table + 3xAA discharge curve         │
│                                                                              │
│  [4. 3D CAD Studio]   Three.js exploded/assembled enclosure fit check +      │
│                       wall/clearance sliders + STEP AP214 & Binary STL export│
│                                                                              │
│  [5. Firmware & Docs] ESP32-C3 Arduino .ino + platformio.ini + README.md +   │
│                       2-page Technical Report & "How I worked" printer       │
└──────────────────────────────────────────────────────────────────────────────┘
```

- **Data Model & State**:
  - `TelemetryPacket`: `{ seq: number; deviceTimestampMs: number; hostTimestampMs: number; deltaMs: number; quaternion: [number, number, number, number]; rollDeg: number; pitchDeg: number; yawDeg: number; calibrated: boolean; batteryMv: number }`.
  - `BenchmarkSession`: Stored rolling ring-buffer for live waveform charts plus full timestamped sample array for 5-minute (15,000-sample) rate proof and 10-minute (30,000-sample) drift analysis (`meanHz`, `minDeltaMs`, `maxDeltaMs`, `jitterStdMs`, `rollDriftDeg`, `pitchDriftDeg`, `yawDriftDeg`).
  - `EnclosureParams`: `{ wallMm: number; clearanceMm: number; showLid: boolean; explodedAmount: number; mountStyle: 'snap-screw' | 'clamshell' }`.
  - `PowerProfile`: Datasheet-grounded currents for `µEC3` (`ESP32-C3-WROOM-02`), `GY-521` (`MPU-6050`), onboard `LDO` quiescent, Schottky `SS14` voltage drop, and `3×AA` alkaline capacity derating vs. load.

- **Interactive Component & State Mapping**:
  - **Telemetry Source Toggle (`BLE Hardware` / `50 Hz Simulator`)**: Requests `navigator.bluetooth.requestDevice` with the custom IMU Service UUID (`4fafc201-1fb5-459e-8fcc-c5c9c331914b`), subscribes to `notifications`, decodes 20-byte DataView frames, or runs a deterministic `20.0 ms` precision timer simulator with interactive gesture modes (`Idle / Stationary Drift`, `Manual Sliders / 30° Tilt Check`, `Figure-8 Dynamic Motion`).
  - **Calibration Routine Action**: Triggers BLE write command (`0x01`) or simulator calibration sequence—locks model for 3 seconds, samples gyro offsets, zeros pitch/roll reference tare, and logs calibration vector.
  - **Logger Controls (`Start 5m Rate Log`, `Start 10m Drift Log`, `Fast-Benchmark Preview`, `Export CSV`)**: Captures real-time received packets with `performance.now()` timestamps, computes empirical update rate (`Hz`) and drift (`°/10 min`), and triggers instant file download.
  - **Wiring Schematic & Power Sliders**: Clicking any net (`VIN 4.5V`, `3V3`, `SDA`, `SCL`, `GND`) highlights connections and displays electrical notes; adjusting TX power (`0 dBm` vs `+9 dBm`), advertising/sleep duty cycle, and cell chemistry updates battery life and discharge curve intersections immediately.
  - **CAD Parametric Controls & Exporters**: Adjusting tolerance/wall sliders rebuilds the procedural enclosure geometry in Three.js in real time, toggles exploded vs. assembled fit-check of all three hardware sub-assemblies, and generates standards-compliant `.step` and `.stl` downloads.
  - **Firmware & Report Packager**: Displays syntax-highlighted ESP32-C3 Arduino `.ino`, `README.md`, 2-page technical report (dynamically populated with active rate/drift/power metrics), and `"How I worked"` note with one-click copy, `.md`/`.ino` download, and print-to-PDF view.
