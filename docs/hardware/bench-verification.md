# Hardware Bench Verification Checklist

## 1. Breadboard Bring-Up (#3)
1. Run multimeter continuity and `3V3`/`5V`/`VBUS` checks from [wiring-diagram.md](file:///C:/Users/SIDDHESHWAR%20PATIL/Desktop/Soham/Project%20Ray/docs/hardware/wiring-diagram.md).
2. Flash firmware over USB-C:
   ```powershell
   cd firmware
   py -m platformio run -e esp32c3 -t upload
   py -m platformio device monitor -b 115200
   ```
3. Hold the **Sensor Node** still at boot; confirm `CAL:START`, ~1.5 s `GPIO6` fast blink, `CAL:DONE`, and 50 Hz `Q:... RPY:...` serial output.
4. Press the tactile button (`GPIO9`) and confirm recalibration triggers.

## 2. 5-Minute BLE Rate Proof (#4 & #7)
1. Start the **Live Viewer** bridge (`viewer/`):
   ```powershell
   cd viewer
   py -m project_ray_viewer.ble_bridge --out logs/rate_5min.csv
   ```
2. Record for `>= 300 s` (5 minutes), then run:
   ```powershell
   py -m project_ray_viewer.analyze logs/rate_5min.csv
   ```
3. Record `Packets`, `dropped`, `Mean Rate (Hz)`, and `Delta (mean / p95 / max)`.

## 3. 10-Minute Stationary Drift Proof (#7)
1. Place the **Sensor Node** flat and untouched on the bench; record for `>= 600 s` (10 minutes) to `logs/drift_10min.csv`.
2. Run `py -m project_ray_viewer.analyze logs/drift_10min.csv` and record `Net Drift (R / P / Y)` and `Peak-to-Peak (R / P / Y)`.
