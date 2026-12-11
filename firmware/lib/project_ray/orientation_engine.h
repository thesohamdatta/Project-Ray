#pragma once

#include <cstdint>

extern "C" {
#include "Fusion.h"
}

#include "config.h"
#include "orientation_packet.h"

namespace project_ray {

struct ImuSample {
  float ax_g;
  float ay_g;
  float az_g;
  float gx_dps;
  float gy_dps;
  float gz_dps;
  float dt_s;
};

struct EulerAngles {
  float roll_deg;
  float pitch_deg;
  float yaw_deg;
};

struct OrientationConfig {
  uint32_t calibration_samples = config::kCalibrationSamples;
  float sample_rate_hz = static_cast<float>(config::kImuSampleRateHz);
  float gain = config::kFusionGain;
  float accel_rejection_deg = config::kAccelRejectionDeg;
  float rejection_timeout_s =
      static_cast<float>(config::kRejectionTimeoutSamples) /
      static_cast<float>(config::kImuSampleRateHz);
  float stationary_accel_min_g = config::kStationaryAccelMinG;
  float stationary_accel_max_g = config::kStationaryAccelMaxG;
  float stationary_gyro_max_dps = 35.0f;
};

struct OrientationState {
  Quaternion quaternion;
  EulerAngles euler;
  bool calibrated;
  uint32_t calibration_samples_collected;
};

class OrientationEngine {
 public:
  explicit OrientationEngine(const OrientationConfig& config = OrientationConfig{});

  void startCalibration();
  void update(const ImuSample& sample);

  OrientationState state() const;
  Quaternion quaternion() const;
  EulerAngles euler() const;
  bool isCalibrated() const;

 private:
  void finishCalibration();

  OrientationConfig config_;
  FusionAhrs ahrs_;
  FusionBias bias_;

  bool calibrated_ = false;
  uint32_t cal_count_ = 0;
  double gyro_sum_[3] = {0.0, 0.0, 0.0};
  double accel_sum_[3] = {0.0, 0.0, 0.0};
  float gyro_bias_[3] = {0.0f, 0.0f, 0.0f};
};

}  // namespace project_ray
