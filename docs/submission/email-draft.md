# Email draft

Subject: Project Ray submission — software/CAD prototype and hardware validation note

Hi Subhajit,

I’m sharing my Project Ray submission and the supporting repository materials.

The software architecture, firmware-side logic, viewer code, tests, wiring documentation, and parametric enclosure/CAD exports are included. The Live 3D Viewer can be demonstrated in mock mode, and the repository includes the packet, capture, CSV, metrics, and analysis workflow.

I want to be transparent about the remaining limitation: the supplied gyro/MPU-6050 did not provide a reliable acknowledged data signal during repeated bring-up attempts. I also retried the integration path with an Arduino Nano, but I could not obtain trustworthy motion data. The ESP32-C3 board/library combination added another compatibility constraint. Because of that, I am not claiming live physical BLE, rate-log, Stationary Drift, or INA219 measurement results.

I have separated the submission into verified software/CAD evidence, software-only mock validation, designed hardware documentation, and hardware-blocked items. The attached short report explains the engineering workflow, kit-part rationale, power-budget assumptions, diagnosis, and next-version plan. I have also included the complete AI session logs and a one-page note describing how I worked and which tools were used.

I would appreciate evaluation of the software-engineering and prototype work, with the hardware validation treated as pending replacement of the defective/unknown sensor path. With a known-good IMU and confirmed ESP32-C3 library target, the existing software capture path is ready for the final bench capture.

Thank you for your time and consideration.

Best regards,
Soham
