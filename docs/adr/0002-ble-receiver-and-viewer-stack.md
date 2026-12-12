# Use Python bleak + WebSocket + Three.js for Live Viewer

We will split the Live Viewer into a Python `bleak` BLE receiver (which logs timestamped Orientation Packets directly to CSV and serves a local WebSocket) and a Three.js browser frontend for 1:1 3D visualization and Roll/Pitch/Yaw readouts.

## Considered Options

- **Pure Web Bluetooth + Three.js**: Simpler single-process architecture, but Windows Chrome Web Bluetooth lacks high-resolution monotonic packet logging and can be finicky with background BLE connection intervals.
- **Pure Python (PyQt / VisPy / Matplotlib)**: Self-contained, but slower to iterate on 3D lighting, reference grids, and smooth quaternion interpolation than Three.js.

## Consequences

- Receiver logging (`time.perf_counter()` + packet timestamps) is decoupled from browser rendering framerate, ensuring accurate 5-minute rate and 10-minute drift CSV proofs.
