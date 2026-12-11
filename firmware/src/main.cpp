#include <Arduino.h>

#include <cmath>
#include <cstdint>

#include "ble_link.h"
#include "config.h"
#include "imu_sensor.h"
#include "orientation_engine.h"
#include "orientation_packet.h"
#include "status_io.h"

namespace {

constexpr uint32_t kImuPeriodUs = 1000000UL / project_ray::config::kImuSampleRateHz;
constexpr uint32_t kImuRetryIntervalMs = 2000;
constexpr uint32_t kMaxI2cConsecutiveErrors = 10;

project_ray::ImuSensor g_imu;
project_ray::OrientationEngine g_engine;
project_ray::StatusIo g_status_io;
project_ray::BleLink g_ble;

uint32_t g_last_imu_us = 0;
uint32_t g_last_retry_ms = 0;
uint32_t g_serial_div_count = 0;
uint32_t g_packet_seq = 0;
uint32_t g_i2c_error_count = 0;

void updateLedForRunState() {
  if (!g_imu.isReady()) {
    g_status_io.setState(project_ray::StatusLedState::ERROR);
  } else if (!g_engine.isCalibrated()) {
    g_status_io.setState(project_ray::StatusLedState::CALIBRATING);
  } else if (g_ble.isConnected()) {
    g_status_io.setState(project_ray::StatusLedState::BLE_STREAMING);
  } else {
    g_status_io.setState(project_ray::StatusLedState::BLE_ADVERTISING);
  }
}

void startStartupCalibration() {
  g_engine.startCalibration();
  g_status_io.setState(project_ray::StatusLedState::CALIBRATING);
  g_serial_div_count = 0;
  Serial.println("CAL:START");
}

}  // namespace

void setup() {
  setCpuFrequencyMhz(project_ray::config::kCpuFreqMhz);
  Serial.begin(115200);
  g_status_io.begin();
  g_ble.begin();

  if (g_imu.begin()) {
    startStartupCalibration();
  } else {
    g_status_io.setState(project_ray::StatusLedState::ERROR);
    g_last_retry_ms = millis();
    Serial.println("ERR:IMU_INIT_FAILED");
  }

  g_last_imu_us = micros();
}

void loop() {
  const uint32_t now_ms = millis();
  const uint32_t now_us = micros();

  g_status_io.update(now_ms);

  if (!g_imu.isReady()) {
    if ((now_ms - g_last_retry_ms) >= kImuRetryIntervalMs ||
        g_status_io.consumeButtonPress()) {
      g_last_retry_ms = now_ms;
      if (g_imu.begin()) {
        startStartupCalibration();
        g_last_imu_us = micros();
      } else {
        Serial.println("ERR:IMU_RETRY_FAILED");
      }
    }
    return;
  }

  if (g_status_io.consumeButtonPress()) {
    startStartupCalibration();
  }

  const uint32_t elapsed_us = now_us - g_last_imu_us;
  if (elapsed_us < kImuPeriodUs) {
    return;
  }

  // Advance schedule without accumulating catch-up bursts after long stalls.
  if (elapsed_us >= (2 * kImuPeriodUs)) {
    g_last_imu_us = now_us;
  } else {
    g_last_imu_us += kImuPeriodUs;
  }

  const float dt_s =
      (elapsed_us <= (4 * kImuPeriodUs))
          ? static_cast<float>(elapsed_us) * 1e-6f
          : project_ray::config::kImuSamplePeriodS;

  project_ray::ImuSample sample{};
  if (!g_imu.readSample(sample, dt_s)) {
    ++g_i2c_error_count;
    if (g_i2c_error_count >= kMaxI2cConsecutiveErrors) {
      g_i2c_error_count = 0;
      g_status_io.setState(project_ray::StatusLedState::ERROR);
      Serial.println("ERR:IMU_READ_RETRY");
      g_imu.begin();
    }
    return;
  }
  g_i2c_error_count = 0;

  const bool was_calibrated = g_engine.isCalibrated();
  g_engine.update(sample);

  if (!was_calibrated && g_engine.isCalibrated()) {
    Serial.println("CAL:DONE");
  }
  updateLedForRunState();

  ++g_serial_div_count;
  if (g_serial_div_count >= project_ray::config::kFusionPerBleStep) {
    g_serial_div_count = 0;
    if (g_engine.isCalibrated()) {
      const auto st = g_engine.state();
      const bool tilt_alert =
          (std::abs(st.euler.roll_deg) >= project_ray::config::kTiltAlertThresholdDeg) ||
          (std::abs(st.euler.pitch_deg) >= project_ray::config::kTiltAlertThresholdDeg);
      const uint8_t status_flags =
          static_cast<uint8_t>((st.calibrated ? 0x01u : 0x00u) |
                               (g_ble.isConnected() ? 0x02u : 0x00u) |
                               (tilt_alert ? 0x04u : 0x00u));

      uint8_t packet[project_ray::kOrientationPacketSize]{};
      project_ray::packOrientationPacket(
          g_packet_seq++, now_ms, st.quaternion, status_flags, packet);
      g_ble.notifyOrientation(packet, sizeof(packet));

      Serial.printf("Q:%.4f,%.4f,%.4f,%.4f RPY:%.2f,%.2f,%.2f\n",
                    st.quaternion.w,
                    st.quaternion.x,
                    st.quaternion.y,
                    st.quaternion.z,
                    st.euler.roll_deg,
                    st.euler.pitch_deg,
                    st.euler.yaw_deg);
    }
  }
}
