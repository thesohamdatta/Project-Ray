# Open-Source, Books & Engineering Reference — Project Ray

Targeted primary-source reference for building the **ESP32-C3 + MPU-6050 + BLE (50 Hz) + Three.js + CadQuery** prototype.

---

## 1. Open-Source AHRS & MPU-6050 Implementations

### 1.1 `x-io Technologies / Fusion` vs. `arduino-libraries/MadgwickAHRS`

| Feature | `xioTechnologies/Fusion` (Modern C) | `arduino-libraries/MadgwickAHRS` |
| :--- | :--- | :--- |
| **Primary Source** | [github.com/xioTechnologies/Fusion](https://github.com/xioTechnologies/Fusion) | [github.com/arduino-libraries/MadgwickAHRS](https://github.com/arduino-libraries/MadgwickAHRS) |
| **Core 6-DOF API** | `FusionAhrsInitialise(&ahrs)`<br>`FusionAhrsSetSettings(&ahrs, &settings)`<br>`FusionAhrsUpdateNoMagnetometer(&ahrs, gyro, accel)`<br>`FusionAhrsGetQuaternion(&ahrs)` | `Madgwick::begin(sampleFrequency)`<br>`Madgwick::updateIMU(gx, gy, gz, ax, ay, az)`<br>`getRoll()`, `getPitch()`, `getYaw()` |
| **Gyro Bias / Drift** | Built-in `FusionOffsetUpdate(&offset, gyro)` low-pass stationary bias tracker | None built-in (must subtract static calibration offsets manually) |
| **Gain & Rejection** | `FusionAhrsSettings.gain` (default `0.5f`), `accelerationRejection` (e.g. `10.0f` deg), `rejectionTimeout` | Hardcoded `betaDef = 0.1f` (`2 * proportional gain`); higher `beta` trusts accel more, lower `beta` trusts gyro more |
| **Sample Rate** | Configured via `FusionAhrsSettings.sampleRate` (Hz) or explicit `deltaTime` in `FusionAhrsUpdate` | `begin(float sampleFrequency)` sets `invSampleFreq = 1.0f / sampleFrequency` (default `512.0f` Hz) |
| **Axes Convention** | Explicit `FusionConventionNwu` (X-North, Y-West, Z-Up), `FusionConventionEnu`, `FusionConventionNed` + `FusionAxesSwap()` | Implicit right-handed frame; no built-in axis remapping helper |
| **Units Expected** | Gyro: `deg/s`, Accel: `g` | Gyro: `deg/s` (converted internally to rad/s), Accel: `g` (normalized internally) |

**Recommendation for 50 Hz prototype:** Prefer `xioTechnologies/Fusion` if integrating C sources directly, as `FusionOffsetUpdate` and `accelerationRejection` prevent linear motion from corrupting tilt. If using `MadgwickAHRS` for speed in Arduino, call `filter.begin(50.0f)` and subtract stationary gyro bias at boot.

---

### 1.2 Common MPU-6050 Firmware Pitfalls

Per the **InvenSense MPU-6000 and MPU-6050 Register Map and Descriptions** (`RM-MPU-6000A-00`) and ESP32 I2C hardware behavior:

1. **I2C Bus Lockup Recovery on Mid-Transaction Reset:**
   - **Cause:** If the ESP32 resets or browns out while the MPU-6050 is transmitting a `0` bit, the MPU-6050 holds **SDA LOW** waiting for the next SCL clock edge, causing `Wire.begin()` to hang or fail.
   - **Fix (9-Clock Pulse Recovery):** Before calling `Wire.begin(SDA, SCL)`, configure SDA/SCL as `INPUT_PULLUP`. If `digitalRead(SDA) == LOW`, pulse SCL as `OUTPUT` up to **9 times** (8 data bits + 1 ACK) until SDA goes `HIGH`, then bit-bang a manual **STOP** condition (`SDA` LOW $\rightarrow$ HIGH while `SCL` is HIGH).
   - **Sources:** TI I2C Bus Lockup App Note ([ti.com](https://www.ti.com)), Espressif ESP32 I2C recovery patterns.

2. **Clock Source (`CLKSEL=1`):**
   - **Register:** `0x6B` (`PWR_MGMT_1`), bits `[2:0]`.
   - **Pitfall:** Leaving `CLKSEL = 0` uses the internal 8 MHz RC oscillator, which drifts significantly with temperature.
   - **Fix:** Set `CLKSEL = 1` (PLL with X-axis gyroscope reference) for stable sample timing.

3. **Digital Low-Pass Filter (`DLPF_CFG`):**
   - **Register:** `0x1A` (`CONFIG`), bits `[2:0]`.
   - **Pitfall:** Leaving `DLPF_CFG = 0` runs the gyro at 8 kHz with 256 Hz bandwidth, causing aliasing when polled at 50 Hz.
   - **Fix:** Set `DLPF_CFG = 3` (44 Hz accel / 42 Hz gyro bandwidth, 4.9 ms / 4.8 ms delay, 1 kHz internal gyro rate) or `DLPF_CFG = 4` (21 Hz accel / 20 Hz gyro bandwidth) to satisfy Nyquist at a 50 Hz sample rate.

4. **Atomic 14-Byte Burst Read (`0x3B..0x48`):**
   - **Registers:** `0x3B` (`ACCEL_XOUT_H`) through `0x48` (`GYRO_ZOUT_L`), spanning accel (6 bytes), temp (`0x41..0x42`, 2 bytes), and gyro (6 bytes).
   - **Pitfall:** Reading accelerometer and gyroscope registers in separate I2C transactions allows internal sensor registers to update between reads, desynchronizing accel and gyro samples.
   - **Fix:** Always perform a single 14-byte burst read starting at `0x3B` (`Wire.beginTransmission(0x68); Wire.write(0x3B); Wire.endTransmission(false); Wire.requestFrom(0x68, 14, true);`).

---

## 2. ESP32-C3 `NimBLE-Arduino` 50 Hz Streaming & Windows `bleak`

### 2.1 `NimBLE-Arduino` Connection Parameter Updates
- **Primary Source:** [github.com/h2zero/NimBLE-Arduino](https://github.com/h2zero/NimBLE-Arduino)
- **Server-side API (called in `onConnect` or after connection):**
  ```cpp
  // connHandle: connection handle from NimBLEConnInfo
  // minInterval, maxInterval: in 1.25 ms units (range 6..3200 -> 7.5 ms..4.0 s)
  // latency: peripheral latency (connection events allowed to skip)
  // timeout: supervision timeout in 10 ms units (must exceed maxInterval * (1 + latency))
  pServer->updateConnParams(connHandle, minInterval, maxInterval, latency, timeout);
  ```
- **Unit conversions:**
  - `6` = 7.5 ms
  - `12` = 15.0 ms
  - `16` = 20.0 ms (matches 50 Hz period)
  - `24` = 30.0 ms
  - Example for 50 Hz target: `pServer->updateConnParams(connHandle, 6, 12, 0, 100);` (requests 7.5–15 ms interval, 0 latency, 1000 ms supervision timeout).

### 2.2 Windows 10/11 BLE Connection Interval Behavior
- **Primary Source:** Microsoft Learn — Bluetooth Low Energy Accessory Guidelines ([learn.microsoft.com](https://learn.microsoft.com)) & `bleak` WinRT backend.
- **OS Policy:** Windows 10/11 restricts the **7.5 ms** minimum interval strictly to low-latency HID accessories (e.g., high-precision gaming mice); **15 ms** is standard for keyboards, and **30 ms+** is typical for general peripherals to preserve radio coexistence.
- **Implication for 50 Hz (20 ms):** `bleak` uses Windows WinRT APIs and cannot directly force connection intervals from Python. Windows may reject a 7.5 ms PPCP request from a custom GATT peripheral and negotiate **15 ms** (comfortable for 1 packet per 20 ms) or **30 ms** (which batches 1–2 notifications per connection event). Firmware should include a monotonic sequence/timestamp in each BLE packet so host-side plotting/logging handles batched arrivals cleanly.

### 2.3 `bleak` `start_notify` Best Practices
- **Primary Source:** [bleak.readthedocs.io](https://bleak.readthedocs.io) & `hbldh/bleak` `examples/async_callback_with_queue.py`.
- **Rule:** Never perform blocking disk I/O (CSV writes, `flush()`) or heavy parsing inside the `start_notify` callback, as it runs on the `asyncio` event loop thread and will stall BLE packet reception.
- **Pattern:** Use an `async def` callback that pushes `(timestamp, data)` into an `asyncio.Queue`, and consume/write CSV rows in a separate `asyncio.create_task()` consumer (or offload blocking file writes to a worker thread).

---

## 3. Three.js Quaternion vs. MPU-6050 Coordinate Frame Mapping

- **Primary Source:** Three.js Documentation — [`THREE.Quaternion`](https://threejs.org/docs/#api/en/math/Quaternion) & [`THREE.Euler`](https://threejs.org/docs/#api/en/math/Euler).
- **Frame Mismatch:**
  - **IMU / Fusion (`NWU` / `ENU`):** Right-handed **Z-up**.
  - **Three.js:** Right-handed **Y-up** ($+X$ Right, $+Y$ Up, $+Z$ Out of screen).
  - **Component Order:** Fusion outputs `(w, x, y, z)`; `new THREE.Quaternion(x, y, z, w)` takes `(x, y, z, w)`.

### Basis Conversion (Z-up $\rightarrow$ Y-up)
Map $X_{\text{three}} = X_{\text{imu}}$, $Y_{\text{three}} = Z_{\text{imu}}$, $Z_{\text{three}} = -Y_{\text{imu}}$ via a **$-90^\circ$ ($-\pi/2$ rad) rotation around the X-axis**:

$$Q_{\text{three}} = Q_{\text{adjust}} \times Q_{\text{imu}} \times Q_{\text{adjust}}^{-1}$$

```javascript
const qAdjust = new THREE.Quaternion().setFromAxisAngle(
  new THREE.Vector3(1, 0, 0),
  -Math.PI / 2
);
const qAdjustInv = qAdjust.clone().invert();

// Per-sample update:
const qImu = new THREE.Quaternion(x, y, z, w);
const qThree = new THREE.Quaternion()
  .copy(qAdjust)
  .multiply(qImu)
  .multiply(qAdjustInv);

mesh.quaternion.copy(qThree);
```

### Intrinsic `ZYX` Euler Readouts
```javascript
const euler = new THREE.Euler(0, 0, 0, 'ZYX');
euler.setFromQuaternion(qThree, 'ZYX');
```
*(Verify axis signs against physical board orientation during initial bench calibration.)*

---

## 4. Embedded Prototyping Books & Principles (Applied to 48-Hour Prototype)

1. **Elecia White — *Making Embedded Systems* (O'Reilly Media):**
   - **HAL / Driver Decoupling:** Separate raw I2C/BLE transport from AHRS math and application state so sensor/radio code can be swapped or tested independently.
   - **Deterministic Loop & State Machines:** Avoid blocking `delay()` calls in the main 50 Hz loop; use non-blocking `micros()`/`millis()` scheduling or FreeRTOS timers.
2. **Jack Ganssle — *The Ganssle Group* Articles ([ganssle.com](https://www.ganssle.com)):**
   - ***A Guide to Debouncing*:** Never attach raw mechanical switches to edge-triggered interrupts; sample inputs periodically on a timer (e.g., every 10–20 ms) and require consecutive stable reads.
   - ***A Designer's Guide to Watchdog Timers*:** If enabling a watchdog, only pet it in the main loop after verifying all critical subsystems (I2C read + BLE notify) are alive—never inside an ISR or unconditional loop.
3. **Paul Horowitz & Winfield Hill — *The Art of Electronics* (Cambridge University Press):**
   - **Power & Decoupling Rules:** Place **0.1 µF ceramic** decoupling capacitors as close as physically possible to IC `VCC` and `GND` pins to shunt high-frequency switching transients, paired with bulk capacitance (e.g., 1–10 µF) on regulator input/output rails and short, low-inductance ground return paths. (Also check MCP1825S datasheet: requires $\ge 1.0\,\mu\text{F}$ ceramic output capacitor for LDO stability.)

---

## 5. Exact Mechanical Dimensions (Primary Sources & Listings)

| Component | Key Dimensions | Mounting / Pinout Notes | Source / Status |
| :--- | :--- | :--- | :--- |
| **`MCP1825S-3302E/AB`** (TO-220-3) | Body width: **~10.16 mm**<br>Body height (excl. leads): **~14.4–15.2 mm**<br>Pin pitch: **2.54 mm** (3 pins)<br>Mounting hole: **~3.5–3.7 mm** (M3) | Pin 1: $V_{IN}$, Pin 2: GND (connected to metal tab), Pin 3: $V_{OUT}$.<br>Overall height with leads & tab thickness: `[Needs physical measurement]` (verify against Microchip **C04-034**). | Microchip Datasheet **DS22056** / **DS20002056** ([microchip.com](https://www.microchip.com)) |
| **Standard `3xAA` Switched Battery Holder w/ Cover** | Length: **~70 mm**<br>Width: **~49 mm**<br>Height: **~19 mm** (slide switch adds ~2 mm)<br>Leads: **~150 mm** | Exact switch protrusion offset, corner radii, and internal mounting hole spacing: `[Needs physical measurement]` | Pololu / Core Electronics / standard 3xAA enclosed holder listings |
| **`GY-521` (MPU-6050 Breakout)** | Length: **~20–21 mm**<br>Width: **~15–16 mm**<br>PCB thickness: **~1.6 mm** (~3.2 mm w/ components)<br>Header pitch: **2.54 mm** | Mounting holes: **3.0 mm** (M3).<br>Exact hole center-to-center pitch varies across clone batches: `[Needs physical measurement]` | Vendor mechanical listings (Bastelgarage / Robodo / Arduino community) |
| **`µEDesign µEC3`** (ESP32-C3-WROOM-02) | PCB footprint: **27 mm × 24 mm** | Exact PCB thickness, component Z-height, USB connector overhang, and pin header coordinates: `[Needs physical measurement]` | IndiaMART / µEDesign product listing |
