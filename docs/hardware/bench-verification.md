# Hardware Bench Verification Checklist

This checklist separates designed topology from physical evidence. Do not
mark a step complete from a software test, SVG, or mock capture.

## 1. Power rail and back-feed safety (#6)

1. With the battery switch **OFF** and USB-C disconnected, complete every
   continuity/diode check in [wiring-diagram.md](wiring-diagram.md).
2. Build the positive path as `3x AA -> switch -> INA219 VIN+ -> INA219 VIN-
   -> 1N5819 -> MCP1825S-3302E VIN`. Fit `Cin >= 1 uF` and `Cout >= 1 uF`
   ceramic capacitors close to the LDO. Connect the LDO output to the uEC3
   `3V3` rail and the MPU-6050 `VCC`; connect all returns to common `GND`.
3. Record the three INA219 states using [power-budget.md](power-budget.md):
   Startup Calibration, BLE Advertising, and 50 Hz Streaming. Fill
   `ina219-measurements.csv` only with readings observed on the bench.
4. Run the design validator:

   ```powershell
   py docs/hardware/validate_power_design.py
   py docs/hardware/validate_power_design.py --require-measurements
   ```

   The second command is expected to remain blocked until the physical CSV is
   filled. It must not be made green by entering ADR estimates.

## 2. Breadboard bring-up (#3)

1. Flash firmware over USB-C only while the battery switch is OFF:

   ```powershell
   cd firmware
   py -m platformio run -e esp32c3 -t upload
   py -m platformio device monitor -b 115200
   ```

2. Hold the **Sensor Node** still at boot; confirm `CAL:START`, approximately
   1.5 s of `GPIO6` onboard-LED activity, `CAL:DONE`, and 50 Hz `Q:...`
   `RPY:...` serial output.
3. Press the tactile button on `GPIO10` and confirm recalibration triggers.

## 3. Five-minute BLE rate proof (#4 and #7)

1. Start the **Live Viewer** bridge:

   ```powershell
   cd viewer
   py -m project_ray_viewer.ble_bridge --out logs/rate_5min.csv
   ```

2. Record for at least 300 seconds, then run
   `py -m project_ray_viewer.analyze logs/rate_5min.csv`.
3. Record `Packets`, `dropped`, `Mean Rate (Hz)`, and `Delta (mean / p95 /
   max)`. Label the result as physical only when the capture came from the
   Sensor Node rather than `--mock`.

## 4. Ten-minute Stationary Drift proof (#7)

1. Place the **Sensor Node** flat and untouched on the bench; record at least
   600 seconds to `logs/drift_10min.csv`.
2. Run `py -m project_ray_viewer.analyze logs/drift_10min.csv` and record
   `Net Drift (R / P / Y)` and `Peak-to-Peak (R / P / Y)`.
