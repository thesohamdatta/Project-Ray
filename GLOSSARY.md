# Project Ray — Motion Sensor Prototype

A battery-powered 6-DOF motion-tracking prototype streaming live orientation over BLE at 50 Hz to a 1:1 3D viewer.

## Language

**Sensor Node**:
The physical hardware assembly (**µEDesign µEC3** ESP32-C3, **MPU-6050**, **MCP1825S-3302E**, **1N5819**, and **3× AA** battery pack) that reads motion and broadcasts **Orientation Packets**.
_Avoid_: Device, board, tracker, peripheral

**Orientation Packet**:
A fixed-size binary BLE GATT notification emitted by the **Sensor Node** at 50 Hz containing sequence number, device timestamp, and a unit quaternion.
_Avoid_: Frame, sample, message, telemetry

**Orientation Packet capture**:
The process of receiving **Orientation Packets**, recording their PC arrival timestamps, and delivering them to the CSV log and **Live Viewer**.
_Avoid_: pipeline, stream, feed

**Startup Calibration**:
The stationary 1–2 second routine at boot that averages raw gyroscope readings to remove zero-rate bias and aligns the initial quaternion to measured gravity.
_Avoid_: Zeroing, homing, tare

**Stationary Drift**:
The change in reported orientation (primarily yaw) over 10 minutes while the **Sensor Node** is held completely still.
_Avoid_: Error, creep, bias

**Live Viewer**:
The PC web application (**Three.js** frontend fed by a **Python `bleak`** WebSocket bridge) that renders the 3D model to scale and logs **Orientation Packets** to CSV.
_Avoid_: GUI, dashboard, client, app

**World Frame**:
The fixed right-handed reference coordinate system (Z-up or Y-up, aligned with gravity) shown by the axes/grid in the **Live Viewer**.
_Avoid_: Global frame, earth frame

**Body Frame**:
The local coordinate system rigidly attached to the **MPU-6050** and enclosure: +X points out of the **Front**, +Z points out of the top, and +Y completes the right-handed frame (toward the left side when viewed from above).
_Avoid_: Sensor frame, local frame

**Front**:
The face of the **Sensor Node** that carries the USB-C opening; the **Body Frame** +X axis points out of it.
_Avoid_: Nose, head, USB end

**Antenna Keep-out**:
The metal-free space around the µEC3's PCB antenna that the enclosure layout must preserve so BLE range is not degraded.
_Avoid_: RF zone, clearance area, antenna area
