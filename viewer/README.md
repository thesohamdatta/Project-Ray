# Live Viewer modules

The Python side of the Live Viewer has one deep module for Orientation Packet capture. Start here when changing how packets enter, move through, or leave the viewer.

```text
src/project_ray_viewer/
├── capture.py       queue, delivery order, draining, and cleanup
├── ble_bridge.py    CLI, BLE/mock source adapters, WebSocket adapter
├── packet.py        Orientation Packet decoding and quaternion math
├── csv_logger.py    CSV persistence adapter
├── metrics.py       capture analysis calculations
└── analyze.py       analysis CLI and report formatting
```

## Orientation Packet capture

`capture.run_capture(source, sinks)` is the central interface. A source puts `CapturedPacket` values into the supplied queue. Sinks receive those values in order. The capture module owns queue lifecycle and drains queued packets before a normal shutdown.

The current adapters are composed in `ble_bridge.py`:

- BLE notifications and mock packets are sources.
- `CsvPacketLogger` and WebSocket broadcast are sinks.
- `packet_to_ws_json` keeps the WebSocket payload compatible with the web viewer.

## Where to change what

- Change binary packet layout or quaternion math in `packet.py`.
- Change acquisition or device selection in `ble_bridge.py`.
- Change queueing, delivery, or shutdown behavior in `capture.py`.
- Change CSV columns in `csv_logger.py`.
- Change rate or Stationary Drift calculations in `metrics.py`.
- Change command-line analysis output in `analyze.py`.
