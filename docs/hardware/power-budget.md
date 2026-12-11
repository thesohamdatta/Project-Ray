# Power Budget & AA Discharge Analysis (ADR-0001)

## 1. Regulator & Protection Drop Math

- **3x AA Alkaline Pack:** `4.5 V` fresh (`1.5 V/cell`) down to `3.6 V` (`1.2 V/cell`) and `3.0 V` (`1.0 V/cell` end-of-life).
- **`1N5819` Schottky Drop:** `~0.33 V` at `100–340 mA`.
- **`MCP1825S-3302E` Dropout:** `~210 mV` typical at `500 mA` (`500 mA` max rated).
- **Regulation Floor:** `3.30 V + 0.21 V + 0.33 V = 3.84 V` pack (`~1.28 V/cell`). Below `3.84 V`, `MCP1825S-3302E` tracks `Vin - Vdrop` down to the ESP32-C3 minimum `3.0 V` (`~3.54 V` pack, `~1.18 V/cell`).

## 2. 3-State Current & Power Budget

| Operating State | Datasheet Baseline (3.3 V) | `INA219` Measured (mA) | `INA219` Bus Voltage (V) | Power (mW) | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Startup Calibration** (~1.5 s) | ~27–32 mA (CPU 160 MHz + MPU-6050 `3.6 mA`) | `[Measure on bench]` | `[Measure]` | `[Calc]` | Radio idle during calibration |
| **BLE Advertising** | ~25–35 mA avg (peaks ~170 mA @ 0 dBm) | `[Measure on bench]` | `[Measure]` | `[Calc]` | `BLE_ADVERTISING` 1 Hz LED blink |
| **50 Hz BLE Streaming** | ~30–45 mA avg (peaks ~170 mA @ 0 dBm) | `[Measure on bench]` | `[Measure]` | `[Calc]` | 200 Hz IMU + 50 Hz Notify |

## 3. Estimated AA Battery Life

Assuming `~2000–2500 mAh` usable AA alkaline capacity down to `~1.18 V/cell` (`~3.54 V` pack) and `~38 mA` average streaming current:

- **Estimated Continuous Streaming Runtime:** `2000 mAh / 38 mA ≈ 52.6 hours` (baseline estimate; update with measured `INA219` average current).
