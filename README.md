# Project Ray — Motion Sensor Prototype

Battery-powered 6-DOF motion-tracking prototype (**Sensor Node**) streaming live orientation over BLE at 50 Hz to a 1:1 3D **Live Viewer**.

## Repository Layout

- `firmware/` — PlatformIO ESP32-C3 firmware (`Sensor Node`) and native PC unit tests
- `viewer/` — Python `bleak` BLE receiver, CSV logger, metrics analyzer, and Three.js **Live Viewer**
- `cad/` — Parameterized **CadQuery** enclosure scripts and `.step` exports
- `docs/` — Architecture Decision Records (`adr/`), technical research (`research/`), and hardware/wiring/power docs (`hardware/`)

## Build & Test Commands

### Firmware (Native PC Unit Tests)

```powershell
cd firmware
py -m platformio test -e native
```

### Firmware (ESP32-C3 Build & Flash)

```powershell
cd firmware
py -m platformio run -e esp32c3
py -m platformio run -e esp32c3 -t upload
```

### Live Viewer & Analysis (Python)

```powershell
cd viewer
py -m pytest
```
