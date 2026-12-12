# Project Ray — Motion Sensor Prototype

Battery-powered 6-DOF motion-tracking prototype (**Sensor Node**) designed to stream orientation over BLE at 50 Hz to a 1:1 3D **Live Viewer**. Physical sensor/BLE validation remains pending.

## Repository Layout

- `firmware/` — PlatformIO ESP32-C3 firmware (`Sensor Node`) and native PC unit tests
- `viewer/` — Python `bleak` BLE receiver, CSV logger, metrics analyzer, and Three.js **Live Viewer**
- `cad/` — Parameterized **build123d** enclosure (layout rules, tub, lid, checks) and STEP/STL exports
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

### Live Viewer 3D Frontend (Three.js + Node Tests)

Run the pure math/transform unit tests:

```powershell
node --test viewer/web/transform.test.mjs
```

Serve `viewer/web` over HTTP (required for ES module imports) and open in a browser:

```powershell
py -m http.server 8000 --directory viewer/web
```

- **Offline `?mock=1` mode** (synthetic 30° roll/pitch/yaw test sequence): `http://localhost:8000/?mock=1`
- **Live WebSocket mode** (connects to `ws://localhost:8765`, or override with `?ws=ws://host:port`): `http://localhost:8000/`

### BLE Bridge & CSV Analysis CLI

```powershell
cd viewer
# Stream from Sensor Node (or pass --mock for synthetic 50 Hz packets without hardware)
$env:PYTHONPATH='src'; py -m project_ray_viewer.ble_bridge --mock --out logs/mock_run.csv

# Analyze 5-min rate / 10-min Stationary Drift CSV log
$env:PYTHONPATH='src'; py -m project_ray_viewer.analyze logs/mock_run.csv
```

### CAD Enclosure & Hardware Docs

```powershell
py -m pytest cad/tests
cad run cad/checks/check_assembly.py
cad run cad/src/exports.py
```

See [cad/README.md](cad/README.md), [wiring-diagram.md](docs/hardware/wiring-diagram.md), [power-budget.md](docs/hardware/power-budget.md), and [bench-verification.md](docs/hardware/bench-verification.md).
