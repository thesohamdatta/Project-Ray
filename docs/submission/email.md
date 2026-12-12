# Email draft

Subject: Project Ray submission — software/CAD prototype and hardware validation note

Hi Subhajit,

I’m sharing my Project Ray submission. Repository: https://github.com/thesohamdatta/Project-Ray

The software architecture, firmware-side logic, viewer code, tests, wiring documentation, and parametric enclosure/CAD exports are included. The Live 3D Viewer can be demonstrated in mock mode — virtual demo: https://ai.studio/apps/eb8364f2-4519-43a2-b8a6-870d8aa4a235 — and the repository includes the packet, capture, CSV, metrics, and analysis workflow.

One limitation remains: the supplied gyro/MPU-6050 did not provide a reliable acknowledged data signal during repeated bring-up attempts. I also retried the integration path with an Arduino Nano, but I could not obtain trustworthy motion data. The ESP32-C3 board/library combination added another compatibility constraint. Because of that, I am not claiming live physical BLE, rate-log, Stationary Drift, or INA219 measurement results.

I have separated the evidence using the labels `Verified` (code, tests, CAD exports), `Software-only` (mock bridge and synthetic viewer motion), `Designed` (wiring and power-budget documentation), and `Blocked` (physical gyro signal, live BLE, physical rate/drift, INA219). The attached report covers the engineering workflow, kit-part rationale, and next-version plan; the separate diagnosis note (`hardware-diagnosis.md`) records the sensor-path finding, and the power assumptions are in `docs/hardware/power-budget.md`. I have also included the AI session logs and my how-I-worked note. The physical prototype was not assembled, so there are no assembly photos.

I would appreciate evaluation of the software-engineering and CAD work, with hardware validation pending resolution of the sensor path. With a known-good IMU and a confirmed ESP32-C3 library target, the implemented, mock-tested capture software is ready to be exercised against hardware for the planned 5-minute rate log and 10-minute stationary-drift capture.

Thank you for your time and consideration.

Best regards,
Soham
