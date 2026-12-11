#pragma once

#include <cstdint>

namespace project_ray::config {

// CPU clock (80 MHz saves ~5-6 mA vs 160 MHz while keeping APB at 80 MHz for I2C/BLE)
inline constexpr uint32_t kCpuFreqMhz = 80;

// Sampling and BLE streaming rates
inline constexpr uint32_t kImuSampleRateHz = 200;
inline constexpr float kImuSamplePeriodS = 1.0f / static_cast<float>(kImuSampleRateHz);
inline constexpr uint32_t kBleNotifyRateHz = 50;
inline constexpr uint32_t kFusionPerBleStep = kImuSampleRateHz / kBleNotifyRateHz;

// Startup Calibration (~1.5 s at 200 Hz = 300 samples)
inline constexpr uint32_t kCalibrationSamples = 300;
inline constexpr float kStationaryAccelMinG = 0.7f;
inline constexpr float kStationaryAccelMaxG = 1.3f;

// Fusion (Madgwick AHRS via xioTechnologies/Fusion)
inline constexpr float kFusionGain = 0.5f;
inline constexpr float kAccelRejectionDeg = 10.0f;
inline constexpr uint32_t kRejectionTimeoutSamples = 5 * kImuSampleRateHz;

// Tilt-alert threshold (degrees)
inline constexpr float kTiltAlertThresholdDeg = 45.0f;

// Body Frame axis mapping (signs & indices into raw sensor axes [0=X, 1=Y, 2=Z])
inline constexpr int kAxisMapIndex[3] = {0, 1, 2};
inline constexpr float kAxisMapSign[3] = {1.0f, 1.0f, 1.0f};

// Hardware pinout (uEDesign uEC3 ESP32-C3; matches docs/hardware/wiring-diagram.md)
inline constexpr uint8_t kStatusLedPin = 6;
inline constexpr uint8_t kCalibrateButtonPin = 10;
inline constexpr uint8_t kI2cSdaPin = 8;
inline constexpr uint8_t kI2cSclPin = 9;
inline constexpr uint8_t kSpareGpioPin = 7;

// BLE GATT UUIDs and timing
inline constexpr const char* kBleDeviceName = "ProjectRay-Node";
inline constexpr const char* kBleServiceUuid = "4fafc201-1fb5-459e-8fcc-c5c9c331914b";
inline constexpr const char* kBleOrientationCharUuid = "beb5483e-36e1-4688-b7f5-ea07361b26a8";
inline constexpr uint16_t kBleConnIntervalMinUnits = 12;  // 12 * 1.25 ms = 15 ms
inline constexpr uint16_t kBleConnIntervalMaxUnits = 16;  // 16 * 1.25 ms = 20 ms

}  // namespace project_ray::config
