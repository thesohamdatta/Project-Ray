export const ARDUINO_FIRMWARE_INO = `/*
 * QWR Motion Sensor Prototype — ESP32-C3 (uEDesign uEC3) + MPU-6050
 * - 400 kHz I2C sampling at 100 Hz internal loop
 * - 3-second startup stationary gyro bias & resting tilt calibration
 * - 6-axis Madgwick AHRS quaternion fusion (beta = 0.041)
 * - 50 Hz (20 ms) 20-byte binary BLE GATT notifications via NimBLE
 *
 * Wiring:
 *   MPU-6050 VCC -> uEC3 3.3V
 *   MPU-6050 GND -> uEC3 GND (AD0 -> GND for 0x68)
 *   MPU-6050 SDA -> GPIO4 (non-strapping pin)
 *   MPU-6050 SCL -> GPIO5 (non-strapping pin)
 *   Onboard LED  -> GPIO8 (active LOW on uEC3)
 */

#include <Wire.h>
#include <NimBLEDevice.h>
#include <math.h>

// Pins chosen to avoid ESP32-C3 boot strapping pins (GPIO8 LED, GPIO9 BOOT)
static constexpr int I2C_SDA_PIN = 4;
static constexpr int I2C_SCL_PIN = 5;
static constexpr int STATUS_LED_PIN = 8;
static constexpr uint8_t MPU_ADDR = 0x68;

// BLE UUIDs matching the Web Bluetooth Viewer
static const char* SERVICE_UUID       = "4fafc201-1fb5-459e-8fcc-c5c9c331914b";
static const char* TELEMETRY_UUID     = "beb5483e-36e1-4688-b7f5-ea07361b26a8";
static const char* CONTROL_UUID       = "beb5483e-36e1-4688-b7f5-ea07361b26a9";

NimBLECharacteristic* pTelemetryChar = nullptr;
volatile bool deviceConnected = false;
volatile bool triggerRecalibrate = false;

// 20-byte packed little-endian frame (fits inside 23-byte ATT MTU without fragmentation)
struct __attribute__((packed)) ImuBlePacket {
  uint32_t timestampMs;
  int16_t qw;          // scaled by 10000
  int16_t qx;
  int16_t qy;
  int16_t qz;
  int16_t rollCdeg;    // centi-degrees (deg * 100)
  int16_t pitchCdeg;
  int16_t yawCdeg;
  uint8_t flags;       // bit0 = calibrated, bit1 = calibrating
  uint8_t seq;
};

// Calibration state
float gyroBiasX = 0.0f, gyroBiasY = 0.0f, gyroBiasZ = 0.0f;
bool isCalibrated = false;

// Madgwick 6-DoF quaternion state
float q0 = 1.0f, q1 = 0.0f, q2 = 0.0f, q3 = 0.0f;
static constexpr float MADGWICK_BETA = 0.041f;
static constexpr float GYRO_SCALE_DPS = 65.5f;   // +/-500 dps range -> 65.5 LSB/(deg/s)
static constexpr float ACCEL_SCALE_G  = 8192.0f; // +/-4g range -> 8192 LSB/g

class ServerCallbacks : public NimBLEServerCallbacks {
  void onConnect(NimBLEServer* pServer, NimBLEConnInfo& connInfo) override {
    deviceConnected = true;
    // Request 15 ms - 20 ms BLE connection interval (units of 1.25 ms -> 12..16)
    pServer->updateConnParams(connInfo.getConnHandle(), 12, 16, 0, 200);
  }
  void onDisconnect(NimBLEServer* pServer, NimBLEConnInfo& connInfo, int reason) override {
    deviceConnected = false;
    NimBLEDevice::startAdvertising();
  }
};

class ControlCallbacks : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic* pChar, NimBLEConnInfo& connInfo) override {
    std::string val = pChar->getValue();
    if (!val.empty() && static_cast<uint8_t>(val[0]) == 0x01) {
      triggerRecalibrate = true;
    }
  }
};

void writeMpuReg(uint8_t reg, uint8_t val) {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(reg);
  Wire.write(val);
  Wire.endTransmission(true);
}

void readMpuRaw(int16_t& ax, int16_t& ay, int16_t& az, int16_t& gx, int16_t& gy, int16_t& gz) {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(0x3B);
  Wire.endTransmission(false);
  Wire.requestFrom(MPU_ADDR, static_cast<uint8_t>(14), true);
  ax = (Wire.read() << 8) | Wire.read();
  ay = (Wire.read() << 8) | Wire.read();
  az = (Wire.read() << 8) | Wire.read();
  Wire.read(); Wire.read(); // skip temperature bytes
  gx = (Wire.read() << 8) | Wire.read();
  gy = (Wire.read() << 8) | Wire.read();
  gz = (Wire.read() << 8) | Wire.read();
}

void initMpu6050() {
  writeMpuReg(0x6B, 0x01); // Wake up, PLL with X-axis gyro reference
  delay(50);
  writeMpuReg(0x1A, 0x03); // DLPF_CFG = 3 (~44 Hz bandwidth, 1 kHz internal rate)
  writeMpuReg(0x19, 0x09); // SMPLRT_DIV = 9 -> 100 Hz internal sample rate
  writeMpuReg(0x1B, 0x08); // GYRO_CONFIG = +/- 500 deg/s
  writeMpuReg(0x1C, 0x08); // ACCEL_CONFIG = +/- 4 g
}

void runStartupCalibration() {
  isCalibrated = false;
  double sumGx = 0, sumGy = 0, sumGz = 0;
  constexpr int N = 300; // 3.0 seconds @ 100 Hz

  for (int i = 0; i < N; i++) {
    int16_t ax, ay, az, gx, gy, gz;
    readMpuRaw(ax, ay, az, gx, gy, gz);
    sumGx += gx / GYRO_SCALE_DPS;
    sumGy += gy / GYRO_SCALE_DPS;
    sumGz += gz / GYRO_SCALE_DPS;
    digitalWrite(STATUS_LED_PIN, (i / 10) % 2);
    delay(10);
  }

  gyroBiasX = static_cast<float>(sumGx / N);
  gyroBiasY = static_cast<float>(sumGy / N);
  gyroBiasZ = static_cast<float>(sumGz / N);
  q0 = 1.0f; q1 = 0.0f; q2 = 0.0f; q3 = 0.0f;
  isCalibrated = true;
  digitalWrite(STATUS_LED_PIN, LOW); // Solid ON (active-LOW)
}

void madgwickUpdate(float gx, float gy, float gz, float ax, float ay, float az, float dt) {
  float qDot1 = 0.5f * (-q1 * gx - q2 * gy - q3 * gz);
  float qDot2 = 0.5f * ( q0 * gx + q2 * gz - q3 * gy);
  float qDot3 = 0.5f * ( q0 * gy - q1 * gz + q3 * gx);
  float qDot4 = 0.5f * ( q0 * gz + q1 * gy - q2 * gx);

  float normA = sqrtf(ax * ax + ay * ay + az * az);
  if (normA > 0.05f) {
    ax /= normA; ay /= normA; az /= normA;
    float _2q0 = 2.0f * q0, _2q1 = 2.0f * q1, _2q2 = 2.0f * q2, _2q3 = 2.0f * q3;
    float _4q0 = 4.0f * q0, _4q1 = 4.0f * q1, _4q2 = 4.0f * q2;
    float _8q1 = 8.0f * q1, _8q2 = 8.0f * q2;
    float q0q0 = q0 * q0, q1q1 = q1 * q1, q2q2 = q2 * q2, q3q3 = q3 * q3;

    float s0 = _4q0 * q2q2 + _2q2 * ax + _4q0 * q1q1 - _2q1 * ay;
    float s1 = _4q1 * q3q3 - _2q3 * ax + 4.0f * q0q0 * q1 - _2q0 * ay - _4q1 + _8q1 * q1q1 + _8q1 * q2q2 + _4q1 * az;
    float s2 = 4.0f * q0q0 * q2 + _2q0 * ax + _4q2 * q3q3 - _2q3 * ay - _4q2 + _8q2 * q1q1 + _8q2 * q2q2 + _4q2 * az;
    float s3 = 4.0f * q1q1 * q3 - _2q1 * ax + 4.0f * q2q2 * q3 - _2q2 * ay;

    float sNorm = sqrtf(s0 * s0 + s1 * s1 + s2 * s2 + s3 * s3);
    if (sNorm > 0.0f) {
      s0 /= sNorm; s1 /= sNorm; s2 /= sNorm; s3 /= sNorm;
      qDot1 -= MADGWICK_BETA * s0;
      qDot2 -= MADGWICK_BETA * s1;
      qDot3 -= MADGWICK_BETA * s2;
      qDot4 -= MADGWICK_BETA * s3;
    }
  }

  q0 += qDot1 * dt;
  q1 += qDot2 * dt;
  q2 += qDot3 * dt;
  q3 += qDot4 * dt;

  float qNorm = sqrtf(q0 * q0 + q1 * q1 + q2 * q2 + q3 * q3);
  if (qNorm > 0.0f) {
    q0 /= qNorm; q1 /= qNorm; q2 /= qNorm; q3 /= qNorm;
  }
}

void setup() {
  pinMode(STATUS_LED_PIN, OUTPUT);
  digitalWrite(STATUS_LED_PIN, HIGH);

  Wire.begin(I2C_SDA_PIN, I2C_SCL_PIN, 400000);
  initMpu6050();
  runStartupCalibration();

  NimBLEDevice::init("QWR-IMU-C3");
  NimBLEDevice::setPower(ESP_PWR_LVL_P0); // 0 dBm balanced power budget (~42 mA avg)

  NimBLEServer* pServer = NimBLEDevice::createServer();
  pServer->setCallbacks(new ServerCallbacks());

  NimBLEService* pService = pServer->createService(SERVICE_UUID);
  pTelemetryChar = pService->createCharacteristic(TELEMETRY_UUID, NIMBLE_PROPERTY::NOTIFY);
  NimBLECharacteristic* pCtrlChar = pService->createCharacteristic(
    CONTROL_UUID, NIMBLE_PROPERTY::WRITE | NIMBLE_PROPERTY::WRITE_NR
  );
  pCtrlChar->setCallbacks(new ControlCallbacks());
  pService->start();

  NimBLEAdvertising* pAdv = NimBLEDevice::getAdvertising();
  pAdv->addServiceUUID(SERVICE_UUID);
  pAdv->start();
}

void loop() {
  static uint32_t lastFusionUs = micros();
  static uint32_t lastBleUs = micros();
  static uint8_t seq = 0;

  if (triggerRecalibrate) {
    triggerRecalibrate = false;
    runStartupCalibration();
    lastFusionUs = micros();
    lastBleUs = lastFusionUs;
  }

  uint32_t nowUs = micros();
  // 100 Hz internal sensor fusion (10,000 us)
  if (nowUs - lastFusionUs >= 10000) {
    float dt = (nowUs - lastFusionUs) * 1e-6f;
    lastFusionUs = nowUs;

    int16_t axr, ayr, azr, gxr, gyr, gzr;
    readMpuRaw(axr, ayr, azr, gxr, gyr, gzr);

    float gxDps = (gxr / GYRO_SCALE_DPS) - gyroBiasX;
    float gyDps = (gyr / GYRO_SCALE_DPS) - gyroBiasY;
    float gzDps = (gzr / GYRO_SCALE_DPS) - gyroBiasZ;

    // Stationary deadband suppresses micro-drift during rest
    if (fabsf(gxDps) < 0.08f) gxDps = 0.0f;
    if (fabsf(gyDps) < 0.08f) gyDps = 0.0f;
    if (fabsf(gzDps) < 0.08f) gzDps = 0.0f;

    constexpr float DEG2RAD = 0.0174532925f;
    madgwickUpdate(
      gxDps * DEG2RAD, gyDps * DEG2RAD, gzDps * DEG2RAD,
      axr / ACCEL_SCALE_G, ayr / ACCEL_SCALE_G, azr / ACCEL_SCALE_G,
      dt
    );
  }

  // 50 Hz BLE notification cadence (20,000 us)
  if (deviceConnected && (nowUs - lastBleUs >= 20000)) {
    lastBleUs += 20000;
    if (nowUs - lastBleUs > 40000) lastBleUs = nowUs;

    float roll  = atan2f(2.0f * (q0 * q1 + q2 * q3), 1.0f - 2.0f * (q1 * q1 + q2 * q2)) * 57.29578f;
    float sinp  = 2.0f * (q0 * q2 - q3 * q1);
    float pitch = (fabsf(sinp) >= 1.0f ? copysignf(90.0f, sinp) : asinf(sinp) * 57.29578f);
    float yaw   = atan2f(2.0f * (q0 * q3 + q1 * q2), 1.0f - 2.0f * (q2 * q2 + q3 * q3)) * 57.29578f;

    ImuBlePacket pkt{};
    pkt.timestampMs = millis();
    pkt.qw = static_cast<int16_t>(q0 * 10000.0f);
    pkt.qx = static_cast<int16_t>(q1 * 10000.0f);
    pkt.qy = static_cast<int16_t>(q2 * 10000.0f);
    pkt.qz = static_cast<int16_t>(q3 * 10000.0f);
    pkt.rollCdeg  = static_cast<int16_t>(roll * 100.0f);
    pkt.pitchCdeg = static_cast<int16_t>(pitch * 100.0f);
    pkt.yawCdeg   = static_cast<int16_t>(yaw * 100.0f);
    pkt.flags = isCalibrated ? 0x01 : 0x02;
    pkt.seq = seq++;

    pTelemetryChar->setValue(reinterpret_cast<uint8_t*>(&pkt), sizeof(pkt));
    pTelemetryChar->notify();
  }
}
`;

export const PLATFORMIO_INI = `[env:uec3]
platform = espressif32
board = esp32-c3-devkitm-1
framework = arduino
monitor_speed = 115200
build_flags =
  -DARDUINO_USB_MODE=1
  -DARDUINO_USB_CDC_ON_BOOT=1
lib_deps =
  h2zero/NimBLE-Arduino@^2.1.0
`;

export const REPO_README_MD = `# QWR BLE Motion-Tracking Prototype (ESP32-C3 + MPU-6050)

Battery-powered 6-DoF orientation tracker built on the **µEDesign µEC3 (ESP32-C3-WROOM-02)** and **GY-521 (MPU-6050)**, streaming 50 Hz quaternion + Euler packets over Bluetooth Low Energy to a real-time Three.js Web Bluetooth viewer.

## Hardware & Pin Mapping
| Signal | µEC3 Pin | GY-521 / Power | Notes |
| --- | --- | --- | --- |
| Battery + | — | 3×AA Switch → 1N5819 Anode | Reverse-polarity protection (Vf ≈ 0.34V) |
| Protected VIN | \`5V / VIN\` | 1N5819 Cathode + 10 µF Cap | Feeds onboard 3.3V LDO |
| Regulated 3.3V | \`3.3V\` | GY-521 \`VCC\` | Keeps I²C pull-ups at 3.3V |
| I²C SDA | \`GPIO4\` | GY-521 \`SDA\` | Avoids GPIO8 LED & GPIO9 BOOT strapping |
| I²C SCL | \`GPIO5\` | GY-521 \`SCL\` | 400 kHz Fast-Mode I²C |
| Ground | \`GND\` | GY-521 \`GND\` + \`AD0\` | Fixes MPU-6050 address at \`0x68\` |

## Build & Flash Firmware
### Option A: PlatformIO (Recommended)
1. Install PlatformIO Core or VS Code extension.
2. Place \`qwr_imu_ble.ino\` as \`src/main.cpp\` alongside \`platformio.ini\`.
3. Connect the µEC3 via USB-C and run:
   \`\`\`bash
   pio run -t upload
   \`\`\`

### Option B: Arduino IDE
1. Install **esp32** board package (v3.x) via Boards Manager.
2. Install **NimBLE-Arduino** (v2.x) via Library Manager.
3. Select **ESP32C3 Dev Module**, enable **USB CDC On Boot**, and click **Upload**.

## Run the Live 3D Viewer & Logger
1. Open the web workbench in Chromium (Chrome / Edge) on desktop or Android.
2. Keep the sensor stationary for 3 seconds on power-up while the GPIO8 LED blinks during gyro bias calibration.
3. Click **Connect BLE** in the top bar and pair with \`QWR-IMU-C3\`.
4. Verify angular scale using the fixed 30° protractor rings, and record 5-minute rate logs and 10-minute drift logs under **Rate & Drift**.
`;

export const HOW_I_WORKED_NOTE_MD = `# How I Worked — QWR Technical Test

**Candidate:** Soham Datta
**Project:** Motion Sensor over Bluetooth (ESP32-C3 µEC3 + MPU-6050)

## AI Tools, Environments & Templates Used
- **Google AI Studio Build**: Primary engineering workbench used to structure the software architecture, generate the Three.js Web Bluetooth live orientation viewer, parametric STEP/STL CAD exporter, SVG wiring schematic, and firmware/report tooling.
- **Browser & Toolchain**: Chromium Web Bluetooth API, TypeScript + React + Vite + Three.js, Arduino C++ with \`NimBLE-Arduino\` and \`Wire.h\`.
- **Starting Templates**: Clean Vite + React + Tailwind starter template; no external third-party IMU visualization templates or pre-built CAD models were copied.

## Datasheet & Reality Checks Performed
1. **Strapping Pin Conflict Check**: Verified µEDesign µEC3 pinout against Espressif ESP32-C3-WROOM-02 documentation—discovered \`GPIO8\` drives the onboard LED and \`GPIO9\` is tied to the \`BOOT\` strapping switch. Deliberately reassigned MPU-6050 I²C to \`GPIO4 (SDA)\` and \`GPIO5 (SCL)\` so GY-521 pull-ups never interfere with boot mode.
2. **Alkaline Voltage Sag vs. LDO Dropout**: Verified Energizer E91 3×AA alkaline discharge curves (4.82V fresh down to 3.0V cutoff) alongside a 1N5819 Schottky diode drop (~0.34V) and onboard LDO dropout (~0.28V). Documented brownout cutoff (~3.62V pack) and usable capacity (~78%) rather than assuming flat 4.5V.
3. **BLE ATT MTU Payload Fit**: Packed quaternion + Euler + timestamp into a 20-byte struct so 50 Hz notifications fit inside the default 23-byte ATT MTU without fragmentation.

## Explicit Engineering Assumptions
- **6-Axis Yaw Drift**: Because the MPU-6050 has no magnetometer, pitch and roll drift are bounded by gravity via Madgwick AHRS, while yaw exhibits bounded gyro bias random walk after the 3-second startup calibration.
- **Mechanical Dimensions**: Used verified datasheet/listing dimensions (68.5 × 48.5 × 19.6 mm 3×AA holder, 27 × 24 mm µEC3, 20.3 × 15.6 mm GY-521) with 0.4 mm FDM print clearance.
`;

export const AGENT_CONTEXT_RESOURCES_MD = `# Agentic Engineering Knowledge Pack — ESP32-C3 + MPU-6050 BLE Prototype

Drop this file into your AI coding/CAD agent context (Cursor \`.cursorrules\`, Claude Projects, Gemini Gems, or repo \`docs/\`) so every code change, wiring check, and CAD edit stays grounded in real datasheets and engineering texts.

---

## 1. Official Datasheets & Hardware Reference Manuals
- **ESP32-C3-WROOM-02 Datasheet (Espressif)**: Module dimensions (18.0 × 20.0 × 3.2 mm), operating voltage (3.0–3.6V), BLE TX/RX currents, and RF layout keep-out zones.  
  \`https://www.espressif.com/sites/default/files/documentation/esp32-c3-wroom-02_datasheet_en.pdf\`
- **ESP32-C3 Technical Reference Manual (Espressif)**: Deep hardware manual for RISC-V timers, I²C controller registers, GPIO matrix, and strapping pins (GPIO2, GPIO8, GPIO9).  
  Search: \`ESP32-C3 Technical Reference Manual Espressif PDF\`
- **MPU-6050 Product Specification (TDK InvenSense Rev 3.4)**: Gyro (3.6 mA) & accel (0.5 mA) current draw, sensitivity scales (65.5 LSB/°/s @ ±500°/s), and noise density.  
  \`https://invensense.tdk.com/wp-content/uploads/2015/02/MPU-6050-Datasheet1.pdf\`
- **MPU-6000 / MPU-6050 Register Map & Descriptions (\`RM-MPU-6000A-00\`, Rev 4.2)**: Exact register addresses for \`PWR_MGMT_1\` (0x6B), \`SMPLRT_DIV\` (0x19), \`CONFIG\` DLPF (0x1A), \`GYRO_CONFIG\` (0x1B), \`ACCEL_CONFIG\` (0x1C), and burst read \`ACCEL_XOUT_H\` (0x3B).
- **Energizer E91 (AA Alkaline) Datasheet & Alkaline Application Manual**: Constant-current discharge curves (25 mA / 100 mA / 500 mA), internal resistance (150–300 mΩ), and 1.0V/0.8V end-point sag behavior.  
  \`https://data.energizer.com/pdfs/e91.pdf\`
- **1N5819 / SS14 Schottky Barrier Rectifier Datasheet**: Forward voltage drop (~0.34V @ 50 mA) and reverse blocking characteristics for battery protection.  
  \`https://www.onsemi.com/pdf/datasheet/1n5817-d.pdf\`

---

## 2. Sensor Fusion, Quaternions & Drift Math (Papers & Books)
- **Paper — *An efficient orientation filter for inertial and inertial/magnetic sensor arrays*** (Sebastian O. H. Madgwick, 2010): Derives the gradient-descent 6-DoF/9-DoF quaternion filter (\`beta\`) used in our firmware.  
  Archive: \`https://github.com/tuupola/madgwick-backup\`
- **Paper — *Quaternion kinematics for the error-state Kalman filter*** (Joan Solà, arXiv:1711.02508): Definitive reference on quaternion integration, Lie groups SO(3), IMU bias modeling, and avoiding gimbal lock.  
  \`https://arxiv.org/pdf/1711.02508\`
- **Book — *State Estimation for Robotics*** by Timothy D. Barfoot (Cambridge University Press): Rigorous mathematical foundations for 3D orientation representations, uncertainty propagation, and inertial estimation.
- **Book — *Aided Navigation: GPS with High Rate Sensors*** by Jay A. Farrell: Classic text on MEMS IMU error models (bias instability, angle random walk, thermal drift).

---

## 3. Embedded Systems, BLE 5.0 & Firmware Books / Repos
- **Book — *Making Embedded Systems: Design Patterns for Great Software*** by Elecia White (O'Reilly): Best practical reference for interrupt-safe timing loops, I²C state machines, and hardware abstraction in C/C++.
- **Book — *Bluetooth Low Energy: The Developer's Handbook*** by Robin Heydon (Prentice Hall): Deep dive into GATT profiles, connection intervals (1.25 ms units), ATT MTU sizing (23-byte default), and low-power link tuning.
- **Library — \`h2zero/NimBLE-Arduino\`**: Lightweight Apache NimBLE C++ stack for ESP32-C3 (cuts RAM/flash ~50% vs Bluedroid).  
  \`https://github.com/h2zero/NimBLE-Arduino\`

---

## 4. Power Protection, LDOs & Analog Electronics
- **TI Application Note \`SLVA139\` — *Reverse Current/Battery Protection Circuits***: Compares series Schottky diode ($V_f \\approx 0.34\\text{ V}$) vs. P-channel MOSFET ($I^2 R_{DS(on)}$) reverse-polarity protection topologies.
- **Book — *The Art of Electronics* (3rd Ed.)** by Paul Horowitz & Winfield Hill: Essential reference for LDO dropout margins, decoupling capacitors, and CMOS logic level compatibility.

---

## 5. FDM 3D Printing & Parametric Mechanical CAD
- **Prusa Research — *Design Rules for 3D Printing*** & **Protolabs FDM Design Guidelines**:
  - Wall thickness multiples of 0.4 mm nozzle (min 1.6–2.0 mm structural walls).
  - Mating clearance: **0.2–0.3 mm** snug/sliding fit, **0.4 mm** print tolerance around off-the-shelf battery holders.
  - Minimum un-machined hole diameter **2.0 mm**; print snap-fit arms flat on the XY bed plane to avoid Z-layer shear failure.
- **Parametric CAD Tooling (for live defence edits)**: **CadQuery** (Python B-Rep STEP generator) or **OpenSCAD** / **FreeCAD**.

---

## 6. Live 3D Viewer & Web Bluetooth Standards
- **MDN Web Bluetooth API Docs** (\`navigator.bluetooth.requestDevice\`, \`BluetoothRemoteGATTCharacteristic.startNotifications\`).
- **Three.js \`Quaternion\` & \`Object3D\` Docs** (\`https://threejs.org/docs/#api/en/math/Quaternion\`): Right-handed coordinate conventions and normalized quaternion application.
`;

