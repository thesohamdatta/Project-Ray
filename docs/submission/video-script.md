# Three-minute demo script

## 0:00–0:20 — Scope

“This is Project Ray, a battery-powered motion-tracking prototype. I built the software architecture and parametric enclosure. The supplied gyro did not provide a reliable signal, so I will distinguish software validation from physical validation.”

## 0:20–0:55 — System and wiring

Show `docs/hardware/wiring-diagram.svg` and briefly point to the ESP32-C3, MPU-6050, regulator/protection path, button, and BLE boundary. Say that the wiring is the intended design and that the physical sensor signal remains blocked.

## 0:55–1:35 — Software workflow

Show the repository tree. Open the packet model, firmware tests, viewer capture modules, CSV logger, and metrics analyzer. Explain the flow: packet → decode → capture → CSV/WebSocket sinks → viewer and analysis.

## 1:35–2:20 — Live Viewer mock demonstration

Run the existing mock bridge and open the viewer at `http://localhost:8000/?mock=1` or the documented WebSocket mode. Rotate the synthetic board and show the orientation readout. Keep the `MOCK / SOFTWARE VALIDATION` label visible or say it clearly in the recording.

## 2:20–2:45 — CAD

Show the enclosure in the CAD viewer and the exported STEP file. Mention that the model is parameterized and includes antenna keep-out/layout considerations.

## 2:45–3:00 — Limitation and next step

“The software, tests, viewer, and CAD are complete enough for independent evaluation. I could not claim live rate or drift results because the supplied gyro did not produce trustworthy data. With a known-good IMU and confirmed ESP32-C3 library target, the existing capture path is ready for the final bench capture.”
