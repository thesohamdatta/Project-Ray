# QWR Technical Test — Motion Sensor over Bluetooth: Primary-Source Technical Research

**Context:** Research synthesis for the QWR Interactive Solutions Pvt. Ltd. prototype engineering test ([`test.md`](file:///C:/Users/SIDDHESHWAR%20PATIL/Desktop/Soham/Project%20Ray/test.md)) using the provided 22-item hardware kit ([`kit.md`](file:///C:/Users/SIDDHESHWAR%20PATIL/Desktop/Soham/Project%20Ray/kit.md)).

> **Verification Policy:** Every technical claim below is anchored to primary manufacturer datasheets, official documentation, or peer-reviewed/foundational papers. Where a local vendor module or generic kit item lacks an official schematic or mechanical drawing, it is explicitly marked **`[Needs physical measurement / unverified]`** and must be measured with calipers/multimeter before finalizing PCB/perfboard wiring or CAD.

---

## 1. Microcontroller: µEDesign µEC3 (ESP32-C3-WROOM-02)

### 1.1 Module Specifications (`ESP32-C3-WROOM-02`)
From the official Espressif datasheet ([ESP32-C3-WROOM-02 & WROOM-02U Datasheet](https://www.espressif.com/documentation/esp32-c3-wroom-02_datasheet_en.pdf)):

- **CPU & Architecture:** 32-bit RISC-V single-core microprocessor, operating up to **160 MHz**; **384 KB ROM**, **400 KB SRAM** (16 KB for cache), **8 KB RTC SRAM**.
- **Flash:** Integrated **4 MB** SPI flash (`ESP32-C3-WROOM-02-N4`).
- **Wireless:** 2.4 GHz Wi-Fi (802.11 b/g/n) and **Bluetooth 5 (LE)** with PCB trace antenna.
- **Operating Voltage:** **3.0 V to 3.6 V** (module `VDD` input).
- **Peripherals:**
  - **I2C:** Hardware I2C controller assignable to any available GPIO via the ESP32-C3 GPIO matrix (verify exact exposed GPIOs on the µEC3 header).
  - **ADC:** Two 12-bit SAR ADCs (up to 6 channels across `GPIO0–GPIO5` depending on chip/module pinout; note ADC2 has limitations/calibration caveats in ESP-IDF).
  - **Native USB:** **GPIO18 (USB D−)** and **GPIO19 (USB D+)** are multiplexed with the built-in **USB Serial/JTAG Controller** ([ESP32-C3 Series Datasheet](https://www.espressif.com/sites/default/files/documentation/esp32-c3_datasheet_en.pdf)), enabling flashing and serial console over USB-C without an external USB-to-UART bridge. *Caution:* Do not reassign `GPIO18`/`GPIO19` to I2C or general I/O if USB-CDC logging/flashing is needed.

### 1.2 µEDesign µEC3 Development Board Specifics
From vendor listings for the µEDesign µEC3 (e.g., [Robu.in / IndiaMART µEC3 listings](https://robu.in/)):
- **Reported Form Factor:** Compact ~**2.7 cm × 2.4 cm** (`27 × 24 mm`) with **14 exposed GPIO pins**, USB Type-C port, tactile **BOOT** and **RESET** buttons, power LED, and user LED on **GPIO6**.
- **Power Path (Reported):** 5 V input pin (with Schottky diode on USB-C `VBUS`) and onboard 3.3 V LDO output pin.
- **Items Requiring Physical Verification:**
  - Exact PCB outer dimensions, mounting hole presence/positions, and header pitch/row spacing: **`[Needs physical measurement / unverified]`**
  - Exact pinout silkscreen mapping (which GPIOs are broken out, especially strapping pins `GPIO2`, `GPIO8`, `GPIO9` and I2C candidates): **`[Needs physical measurement / unverified]`**
  - Onboard 3.3 V LDO part number, dropout voltage, and quiescent current ($I_Q$), plus whether feeding 3.3 V directly into the `3V3` pin back-feeds or damages the onboard LDO or USB power-path diode: **`[Needs physical measurement / unverified]`** (Measure `VBUS`, `5V`, and `3V3` continuity/diode drops with a multimeter before wiring the external regulator).

### 1.3 Current Consumption (ESP32-C3-WROOM-02 Datasheet)
From the Espressif ESP32-C3-WROOM-02 / ESP32-C3 Datasheet (3.3 V, 25 °C):

| Operating State | Typical Current | Notes / Source |
| :--- | :--- | :--- |
| **BLE TX @ 20.0 dBm** | **~340 mA** (peak) | Highest RF transmit power ([ESP32-C3-WROOM-02 Datasheet](https://www.espressif.com/documentation/esp32-c3-wroom-02_datasheet_en.pdf)) |
| **BLE TX @ 9.0 dBm** | **~190 mA** (peak) | Default/moderate BLE TX power |
| **BLE TX @ 0 dBm** | **~170 mA** (peak) | Short-range desktop/room BLE TX (ample for PC-to-sensor demo) |
| **BLE TX @ −15.0 dBm** | **~100 mA** (peak) | Minimum TX power |
| **BLE RX Mode** | **~86 mA** | Active radio receive |
| **Active CPU @ 160 MHz (Modem-sleep)** | **~23–28 mA** (running) / **~16–21 mA** (idle) | Radio clock-gated; +~10 mA during active SPI flash access |
| **Active CPU @ 80 MHz (Modem-sleep)** | **~17–22 mA** (running) / **~13–18 mA** (idle) | Lowering CPU clock to 80 MHz saves ~5–6 mA baseline |
| **Light-sleep** | **~130 µA** | CPU paused, `VDD_SPI` & RF powered down |
| **Deep-sleep** | **~5 µA** | RTC memory retained |

**Engineering Takeaway:** Even though average BLE 50 Hz streaming current is much lower (~20–35 mA average depending on connection interval and TX power), **instantaneous BLE TX peaks reach 170–340 mA**. The power regulator and bulk decoupling capacitors must handle **≥ 300–350 mA** peak pulses without browning out the 3.3 V rail.

---

## 2. Sensor: MPU-6050 (GY-521 Module)

### 2.1 Primary Datasheet Specifications
From the TDK InvenSense Product Specification ([PS-MPU-6000A](https://invensense.tdk.com/wp-content/uploads/2015/02/MPU-6000-Datasheet1.pdf)) and Register Map ([RM-MPU-6000A](https://invensense.tdk.com/wp-content/uploads/2015/02/MPU-6000-Register-Map1.pdf)):

- **Supply Voltage (`VDD`):** **2.375 V – 3.46 V** (raw IC).
- **GY-521 Breakout Module Power Path:** Common GY-521 breakouts include an onboard 3.3 V LDO (often marked `662K` / XC6206) on `VCC` plus I2C pull-up resistors (commonly `2.2 kΩ` or `10 kΩ`) to the module's 3.3 V rail.
  - *Important:* If powering a GY-521 from a **3.3 V regulated rail**, feeding 3.3 V into the GY-521 `VCC` pin passes through the onboard LDO (`~100–200 mV` dropout → ~3.1–3.2 V at the MPU-6050 `VDD`), which is still well within the `2.375–3.46 V` spec, *provided* the onboard LDO is indeed a low-dropout 3.3 V part. Exact module schematic, LDO part marking, pull-up values, and PCB dimensions (~21 mm × 16 mm typical): **`[Needs physical measurement / unverified]`**.
- **I2C Interface:**
  - **Max Clock:** **400 kHz** (Fast-Mode I2C).
  - **7-bit Address:** **`0x68`** when `AD0 = LOW` (default on GY-521 via pull-down), **`0x69`** when `AD0 = HIGH`.
  - **Clock Source (`PWR_MGMT_1`, `CLKSEL[2:0]`):** Set `CLKSEL = 1` (PLL with X-axis gyroscope reference) instead of `0` (internal 8 MHz oscillator) for improved frequency stability.
- **Current Consumption (`VDD = 2.5–3.0 V`):**
  - **Gyro + Accel active (DMP off):** **~3.6–3.8 mA** (~3.9 mA with DMP on).
  - **Sleep mode:** **~5 µA**.
- **Digital Low-Pass Filter (`CONFIG`, `DLPF_CFG[2:0]`):**
  - `DLPF_CFG = 0`: Gyro BW 256 Hz, Accel BW 260 Hz, internal `Fs = 8 kHz`.
  - `DLPF_CFG = 1` to `6`: Internal `Fs = 1 kHz`. Setting **`DLPF_CFG = 2`** (98 Hz gyro / 94 Hz accel BW, ~2.8–3.0 ms delay) or **`DLPF_CFG = 3`** (42 Hz gyro / 44 Hz accel BW, ~4.8–4.9 ms delay) pairs cleanly with a **100–200 Hz** sample rate (`SMPLRT_DIV = 1000 / rate - 1`, e.g., `SMPLRT_DIV = 4` for 200 Hz or `9` for 100 Hz) to prevent aliasing.
- **Noise & Bias Characteristics (`PS-MPU-6000A`, Section 6.1 & 6.2, `FS_SEL = 0` ±250 °/s):**
  - **Gyro Total RMS Noise:** **0.05 °/s-rms** (at `DLPF_CFG = 2`, ~100 Hz BW); **0.033 °/s-rms** (1–10 Hz).
  - **Gyro Rate Noise Spectral Density:** **0.005 °/s/√Hz** at 10 Hz (governs Angular Random Walk when integrating gyro rates).
  - **Gyro Initial Zero-Rate Output (ZRO) Tolerance:** **±20 °/s** max at 25 °C before calibration.
  - **Accel Initial Zero-g Tolerance:** **±50 mg** (X/Y), **±80 mg** (Z) typical.

### 2.2 Startup Calibration Best Practices
1. **Stationary Gyro Bias Averaging:** At boot, hold the device stationary for ~1–2 seconds (e.g., 200–500 samples at 200 Hz) and average raw `(gx, gy, gz)` to compute zero-rate offsets. Subtract these offsets from all subsequent readings.
2. **Gravity Reference Check (Roll/Pitch Initialization):** Use the stationary accelerometer average `(ax, ay, az)` to initialize the orientation quaternion (aligning body-frame gravity to world `[0, 0, 1]`) so the filter starts converged rather than ramping over the first few seconds.
3. **Thermal Warm-Up & Drift:** MEMS gyro bias shifts with temperature (ZRO variation over temperature in `PS-MPU-6000A`). Allowing ~30–60 s warm-up before the 10-minute drift test—or logging temperature from `TEMP_OUT_H/L`—helps explain residual yaw drift in the report.

---

## 3. Sensor Fusion & Drift Handling

### 3.1 Why 6-DOF Cannot Observe Absolute Yaw
- A 6-DOF IMU measures **3-axis specific force (gravity + linear acceleration)** and **3-axis angular velocity**.
- Gravity defines the **vertical (world Z) axis**, which provides an absolute reference for **roll** and **pitch** (tilt).
- Rotating around the vertical axis (**yaw / heading**) does not change the gravity vector in the sensor frame. Without a 3-axis magnetometer (9-DOF MARG) or external optical/UWB reference, **yaw is unobservable** by the accelerometer.
- **Result:** Roll and pitch remain bounded (corrected by gravity), whereas **yaw integrates gyro residual bias + thermal drift + white noise (ARW)** and drifts monotonically over 10 minutes. Quantifying this 10-minute stationary yaw drift (while showing roll/pitch remain near ~0° ± noise) directly satisfies the drift requirement in `test.md`.

### 3.2 Filter Selection & Primary References
| Algorithm | Primary Source | Math & Characteristics | Suitability for ESP32-C3 |
| :--- | :--- | :--- | :--- |
| **Complementary Filter** | Classical frequency-domain fusion (high-pass gyro + low-pass accel) | Simplest; typically operates on Euler angles (vulnerable to gimbal lock near ±90° pitch) | Good baseline, but inferior at arbitrary 3D orientations |
| **Madgwick AHRS (2010)** | S. O. H. Madgwick, *"An efficient orientation filter for inertial and inertial/magnetic sensor arrays"*, Univ. of Bristol Internal Report, April 2010 ([PDF](https://x-io.co.uk/downloads/madgwick_internal_report.pdf)) | Quaternion gradient-descent; ~109 scalar ops/step (6-DOF IMU mode); single gain $\beta$ | **Recommended** (or Mahony); lightweight, gimbal-lock free |
| **Mahony AHRS (2008)** | R. Mahony, T. Hamel, J.-M. Pflimlin, *"Nonlinear Complementary Filters on the Special Orthogonal Group"*, IEEE TAC, Vol. 53, No. 5, pp. 1203–1218, June 2008 | Nonlinear PI observer on $SO(3)$ (quaternion form); explicit $K_p$ and $K_i$ (integral term estimates gyro bias online) | **Equally strong alternative**; $K_i$ helps track slow thermal bias drift |

- **Recommended Rates & Representation:**
  - Run the internal IMU read + Madgwick/Mahony update at **100 Hz or 200 Hz** (`Δt = 10 ms` or `5 ms`) for accurate gyro integration, and decimate/sample the resulting **unit quaternion** `(q0, q1, q2, q3)` at **50 Hz** (`20 ms`) for BLE transmission.
  - **Quaternion over Euler:** Quaternions avoid **gimbal lock** at $\pm 90^\circ$ pitch and interpolate smoothly in Three.js (`THREE.Quaternion`). Convert quaternion to Roll/Pitch/Yaw (intrinsic ZYX or matching world convention) on the receiver/firmware for the required degree readouts.

---

## 4. Power Regulation, Battery Discharge & Reverse-Polarity Protection

### 4.1 Comparison of All 5 Kit Regulators (`kit.md`)
From official manufacturer datasheets ([Microchip MCP1825S](https://www.microchip.com/en-us/product/MCP1825), Microne ME6211, [Diodes Inc. AP7381](https://www.diodes.com/), AMS1117, TI LM7805):

| Regulator (from `kit.md`) | Package | $V_{OUT}$ | Max $I_{OUT}$ | Dropout Voltage ($V_{DO}$) | Quiescent Current ($I_Q$) | Required Caps | Verdict for 3×AA + ESP32-C3 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`MCP1825S-3302E`** | TO-220 (3-pin) | 3.3 V | **500 mA** | **~210 mV typ** @ 500 mA (~100–150 mV @ 200–300 mA) | **~120 µA** typ (220 µA max) | $\ge 1\text{ µF}$ ceramic IN & OUT | **Best choice:** Easy to solder on perfboard/breadboard, 500 mA headroom for BLE TX peaks, ultra-low dropout, low $I_Q$, great thermal mass in TO-220. |
| **`ME6211C33`** | SOT-23-5 | 3.3 V | **500 mA** | **~100–120 mV** @ 100 mA; **~200–300 mV** @ 300 mA | **~40–50 µA** typ | $\ge 1\text{ µF}$ ceramic IN; $1\text{–}10\text{ µF}$ ceramic OUT | **Good electrical backup**, but tiny SOT-23-5 SMD package requires adapter/careful hand-soldering on perfboard. |
| **`AP7381-33`** | TO-92 | 3.3 V | **150 mA** | **~1000 mV (1.0 V) typ** @ 100 mA | **~2.5 µA** typ | $\ge 0.1\text{–}1\text{ µF}$ IN; $1\text{–}10\text{ µF}$ OUT | **Unsuitable:** 150 mA max is below ESP32-C3 BLE TX peaks (170–340 mA), and 1.0 V dropout cuts off early (~4.3 V!). |
| **`AMS1117-3.3`** | Module (SOT-223) | 3.3 V | 800 mA–1 A | **~1.1–1.2 V typ** (1.3 V max) @ 1 A; **~1.0 V** @ 100 mA | **~5–10 mA** | Typically 10–22 µF tantalum/ceramic | **Poor for 3×AA:** ~1.0–1.2 V dropout means $V_{IN}$ must stay $> 4.3\text{–}4.5\text{ V}$; dies almost immediately as 3×AA cells sag, plus wastes 5–10 mA in $I_Q$. |
| **`LM7805`** | TO-220 | **5.0 V** | 1.0–1.5 A | **~2.0 V typ** | **~4.2–8.0 mA** | 0.33 µF IN, 0.1 µF OUT | **Unsuitable:** Outputs 5 V (not 3.3 V) and needs $V_{IN} \ge 7.0\text{ V}$ due to ~2.0 V dropout; cannot regulate from 3×AA (4.5 V max). |

### 4.2 `3 × AA` Alkaline Discharge Curve & Dropout Budget
From the **Energizer E91** datasheet ([Energizer E91 Datasheet](https://data.energizer.com/pdfs/e91.pdf)) and Duracell MN1500 alkaline characteristics:
- **Single AA Cell:**
  - Fresh open-circuit: **1.50–1.65 V**; initial closed-circuit under load: **~1.40–1.45 V**.
  - Mid-life plateau/slope (25–250 mA continuous): **~1.20 V down to 1.00 V**.
  - Standard capacity cutoff: **0.80–0.90 V/cell** (effective usable end-of-life for 3.3 V systems is ~1.10–1.20 V/cell).
  - Internal DC resistance: **150–300 mΩ** per fresh cell (rises as cell depletes), causing extra sag during 200 mA BLE TX pulses (`3 × 0.25 Ω × 0.2 A ≈ 0.15 V` sag).
- **3 × AA Series Pack Voltage:**
  - Fresh: **4.5 V – 4.8 V**
  - Nominal mid-life: **3.6 V – 3.9 V**
  - Late-life / End-of-life: **3.3 V → 3.0 V → 2.7 V**

**Combined Dropout Math (`Battery -> Switch -> 1N5819 -> MCP1825S-3302E -> 3.3 V Rail`):**
- `1N5819` Schottky forward drop $V_F$ (Vishay/ST datasheet I-V curve): **~0.32–0.35 V** @ 100 mA, **~0.38–0.42 V** @ 300 mA.
- `MCP1825S-3302E` dropout $V_{DO}$: **~0.15–0.21 V** @ 200–500 mA.
- **Minimum Battery Pack Voltage to hold 3.3 V regulation:**
  $$V_{BATT,min} \approx 3.30\text{ V} + 0.35\text{ V} + 0.18\text{ V} = \mathbf{3.83\text{ V}}\text{ (~1.28 V/cell)}$$
  *(Note: ESP32-C3 operates down to **3.0 V** and MPU-6050 down to **2.375 V**, so below ~3.83 V the MCP1825S enters dropout/pass-through and the rail sags gracefully from 3.3 V down to 3.0 V until $V_{BATT} \approx 3.53\text{ V}$, i.e., **~1.18 V/cell**).*

### 4.3 Reverse-Polarity Protection Options
1. **Series `1N5819` Schottky Diode (Included in `kit.md`):**
   - *Pros:* Zero extra parts needed (2 pcs in kit), simple, foolproof reverse-current blocking.
   - *Cons:* Drops **~0.32–0.42 V** and dissipates $P = V_F \cdot I$, reducing usable 3×AA runtime by cutting off earlier on the discharge curve.
2. **P-Channel MOSFET High-Side Protection (Not in `kit.md`):**
   - *Pros:* Near-zero voltage drop ($I \cdot R_{DS(on)} \approx 10\text{–}30\text{ mV}$), extending usable battery voltage down to ~3.2–3.5 V.
   - *Cons:* Not included in `kit.md`; would require sourcing an external logic-level P-MOSFET.
   - **Recommendation:** Use the kit's **`1N5819`** in series with the battery positive lead (after the switch) for compliance with kit parts, and explicitly document the **0.35 V** headroom penalty and P-MOSFET upgrade path in the "Next Version" section of the report.

### 4.4 `INA219` Current & Power Monitor (for Power Budget Measurements)
From the Texas Instruments **INA219** datasheet ([TI SBOS448](https://www.ti.com/lit/ds/symlink/ina219.pdf)):
- **Default 7-bit I2C Address:** **`0x40`** (with `A0 = GND`, `A1 = GND`; configurable across 16 addresses `0x40–0x4F`). *Does not conflict with MPU-6050 (`0x68` / `0x69`).*
- **Breakout Shunt Resistor:** Standard modules ship with **$R_{SHUNT} = 0.1\ \Omega$ (1%)**. At the default $\pm 320\text{ mV}$ PGA range, max measurable current is **$\pm 3.2\text{ A}$** with **~0.8 mA** 12-bit resolution (higher resolution—down to 0.1 mA—is possible by selecting the $\pm 40\text{ mV}$ PGA gain for currents $< 400\text{ mA}$).
- **Power Budget Measurement Use:** Insert the INA219 high-side between the battery/regulator output and the ESP32-C3 + MPU-6050 load during bench testing to measure actual average current in each state (boot/calibration, BLE advertising, BLE 50 Hz connected streaming, idle/sleep), then remove or keep it documented in the test rig. Exact INA219 breakout PCB dimensions and onboard pull-up values: **`[Needs physical measurement / unverified]`**.

---

## 5. BLE 50 Hz Streaming & Receiver / 3D GUI

### 5.1 BLE GATT Notify & Connection Interval Math
- **Target Rate:** **50 Hz** = **1 packet every 20 ms**.
- **GATT Notifications vs. Indications:** Must use **GATT Notifications** (unacknowledged, 1-way), *not* Indications (which wait for an application-level ACK and halve/throttle throughput).
- **Connection Interval:** Each BLE connection event occurs every $N \times 1.25\text{ ms}$. To sustain 50 Hz without packet batching, set the peripheral's preferred connection interval to **15 ms – 20 ms** (`min = 12` [15 ms], `max = 16` [20 ms], **`slave_latency = 0`**, supervision timeout e.g. `400` [4 s]).
  - *Windows Caveat:* On Windows (WinRT BLE stack used by both Chrome Web Bluetooth and Python `bleak`), the OS central controls the actual interval and may reject or clamp updates if drivers/power-saving heuristics intervene. Requesting `15–20 ms` from the ESP32-C3 NimBLE stack immediately after `GAP_CONNECT` is essential, and **verifying the real received rate over ≥ 5 minutes** with receiver-side timestamps is mandatory per `test.md`.
- **MTU & Compact Binary Payload:** Default ATT MTU is 23 bytes (20-byte max notification payload). A compact **16–20 byte binary struct** (no ASCII/JSON overhead!) fits in a single notification even at default MTU:
  - Example 20-byte little-endian payload: `uint32_t timestamp_ms` (4 B) + `int16_t q[4]` scaled by `10000` or `float q[4]` (8 B or 16 B; with `int16_t` scaled quaternions: `4 + 8 = 12 bytes`, leaving room for sequence counter `uint16_t seq` and flags/battery mV). Using `uint16_t seq` lets the receiver detect any dropped packets.

### 5.2 Receiver & 3D GUI Stack Comparison (Windows)
| Stack Option | Primary APIs / Libraries | Pros on Windows | Cons / Risks |
| :--- | :--- | :--- | :--- |
| **Web Bluetooth + Three.js** | Chrome `navigator.bluetooth`, `characteristicvaluechanged`, `THREE.Quaternion` | Zero install; cross-platform (PC/Android Chrome); native `THREE.Quaternion` + `GridHelper` + `AxesHelper` for exact 1:1 30° scale visualization; easy CSV download | Runs on Chrome WinRT backend (cannot force connection interval from central); must keep callback lean (no DOM/console spam at 50 Hz) to avoid UI jitter; requires HTTPS or `localhost` |
| **Python `bleak` + Web/Three.js (via WebSocket) or PyQt/VisPy** | `bleak` (WinRT `asyncio`), `websockets` / `pyqtgraph` / `VisPy` | Clean file logging (`csv` buffered writes) independent of browser tab; easy automated 5-min / 10-min rate & drift analysis scripts in Python | Same Windows WinRT BLE driver constraints under the hood; `stdout` printing at 50 Hz stalls `asyncio` loop; PyQt/VisPy 3D setup is heavier than Three.js |

**Engineering Recommendation:** Either **Python `bleak` → local WebSocket → Three.js browser GUI** (best of both worlds: rock-solid Python timestamped CSV logging + crisp Three.js 3D viewer) or **pure Web Bluetooth + Three.js** (simplest single-file/static deployment).

---

## 6. 3D-Printable Enclosure & Mechanical / DFM Principles

- **FDM Dimensional Clearances:** Standard desktop FDM printers hold roughly **±0.2 mm** dimensional accuracy.
  - **Snug / interlocking shell lips:** **0.2 mm** clearance per side.
  - **Sliding fits / PCB & battery holder pockets:** **0.3–0.4 mm** clearance per side to absorb print tolerances and slight warping.
  - **Printed holes:** Undersize by ~0.1–0.3 mm due to inward cooling; model screw clearance/pilot holes **+0.2–0.3 mm** larger than nominal.
- **Fastening & Serviceability:**
  - **Screw bosses:** Outer boss diameter $\ge 3\text{–}4\times$ hole diameter (or gusseted to wall). Prefer **M2/M3 self-tapping pilot holes** or **brass heat-set inserts** over vertical FDM snap-fits (vertical Z-axis snap arms delaminate easily along layer lines).
  - **Snap-fits (if used):** Must be printed flat in X-Y plane, 1.5–2.0 mm thick, PETG/ABS preferred over brittle PLA.
- **Required Access & Axis Alignment (`test.md`):**
  - **USB-C cutout:** Clear rectangular/stadium slot aligned to the µEC3 USB-C port with plug-hood clearance (~12 × 7 mm external recess).
  - **Battery cover & switch access:** Removable/sliding battery lid or external screw-fastened cover + cutout for the 3×AA holder's slide switch.
  - **MPU-6050 Rigid Mounting:** Bolt/clamp the GY-521 rigidly to the enclosure floor/bosses (using its two mounting holes) so the sensor's **X/Y/Z silkscreen axes are parallel to the enclosure's walls**; loose jumper-wire suspension causes vibration noise and false tilt angles.
- **Critical Unverified Dimensions:** Exact physical calipers measurement of the **µEDesign µEC3**, **GY-521**, and **3×AA battery holder with switch & cover** are required before exporting the final `.STEP` file: **`[Needs physical measurement / unverified]`**.

---

## 7. Embedded Prototyping & AI-Assisted Engineering Principles

1. **Tracer-Bullet Bring-Up (*The Pragmatic Programmer*, Hunt & Thomas, 1999):** Build a thin, end-to-end vertical slice first (e.g., Blink/Serial → I2C `WHO_AM_I` `0x68` read → raw IMU print → Madgwick quaternion → BLE 50 Hz dummy packet → Three.js box rotation) before polishing features. Each slice proves the toolchain, wiring, and protocol end-to-end.
2. **Datasheet-First Pin & Power Verification (*Making Embedded Systems*, Elecia White, 2011):** Never trust AI-generated pinouts or regulator assumptions without checking the physical board and datasheet. Verify strapping pins, USB D+/D− pins (`GPIO18/19`), I2C pull-ups, and LDO dropout/pinout with a multimeter before applying battery power.
3. **Measure Before Assuming (Hardware-in-the-Loop):**
   - Measure actual current draw with the kit's **INA219** rather than relying solely on datasheet estimates.
   - Verify the actual **50 Hz** rate using receiver-side timestamps over ≥ 5 minutes (not firmware `delay(20)` assumptions).
   - Measure actual **10-minute stationary drift** after startup calibration.
4. **AI Verification Discipline (`test.md`):** Treat AI outputs as hypotheses to be checked against primary datasheets and bench measurements, and log all assumptions, tools, and prompts transparently for the *"How I worked"* note and live defence.
