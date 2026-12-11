#include "orientation_engine.h"

#include <cmath>

namespace project_ray {

namespace {

FusionQuaternion quaternionFromRollPitch(float roll_rad, float pitch_rad) {
  const float cr = std::cos(roll_rad * 0.5f);
  const float sr = std::sin(roll_rad * 0.5f);
  const float cp = std::cos(pitch_rad * 0.5f);
  const float sp = std::sin(pitch_rad * 0.5f);

  FusionQuaternion q;
  q.element.w = cr * cp;
  q.element.x = sr * cp;
  q.element.y = cr * sp;
  q.element.z = -sr * sp;
  return q;
}

}  // namespace

OrientationEngine::OrientationEngine(const OrientationConfig& config)
    : config_(config) {
  startCalibration();
}

void OrientationEngine::startCalibration() {
  calibrated_ = false;
  cal_count_ = 0;
  for (int i = 0; i < 3; ++i) {
    gyro_sum_[i] = 0.0;
    accel_sum_[i] = 0.0;
    gyro_bias_[i] = 0.0f;
  }

  FusionAhrsInitialise(&ahrs_);
  const FusionAhrsSettings ahrs_settings{
      config_.sample_rate_hz,
      FusionConventionEnu,
      config_.gain,
      0.0f,  // gyroscopeRange (0 = disabled)
      config_.accel_rejection_deg,
      0.0f,  // magneticRejection (disabled for 6-DOF)
      config_.rejection_timeout_s,
  };
  FusionAhrsSetSettings(&ahrs_, &ahrs_settings);

  FusionBiasInitialise(&bias_);
  const FusionBiasSettings bias_settings{
      config_.sample_rate_hz,
      0.5f,   // stationaryThreshold (deg/s)
      1.0f,   // stationaryPeriod (seconds)
  };
  FusionBiasSetSettings(&bias_, &bias_settings);
}

void OrientationEngine::finishCalibration() {
  const double inv_n = 1.0 / static_cast<double>(config_.calibration_samples);
  for (int i = 0; i < 3; ++i) {
    gyro_bias_[i] = static_cast<float>(gyro_sum_[i] * inv_n);
  }

  const float ax = static_cast<float>(accel_sum_[0] * inv_n);
  const float ay = static_cast<float>(accel_sum_[1] * inv_n);
  const float az = static_cast<float>(accel_sum_[2] * inv_n);

  const float roll_rad = std::atan2(ay, az);
  const float pitch_rad = std::atan2(-ax, std::sqrt(ay * ay + az * az));

  FusionAhrsSetQuaternion(&ahrs_, quaternionFromRollPitch(roll_rad, pitch_rad));
  FusionAhrsSkipStartup(&ahrs_);
  calibrated_ = true;
}

void OrientationEngine::update(const ImuSample& sample) {
  if (!calibrated_) {
    const float accel_mag = std::sqrt(
        sample.ax_g * sample.ax_g +
        sample.ay_g * sample.ay_g +
        sample.az_g * sample.az_g);
    const float gyro_mag = std::sqrt(
        sample.gx_dps * sample.gx_dps +
        sample.gy_dps * sample.gy_dps +
        sample.gz_dps * sample.gz_dps);
    if (accel_mag >= config_.stationary_accel_min_g &&
        accel_mag <= config_.stationary_accel_max_g &&
        gyro_mag <= config_.stationary_gyro_max_dps) {
      gyro_sum_[0] += sample.gx_dps;
      gyro_sum_[1] += sample.gy_dps;
      gyro_sum_[2] += sample.gz_dps;
      accel_sum_[0] += sample.ax_g;
      accel_sum_[1] += sample.ay_g;
      accel_sum_[2] += sample.az_g;
      ++cal_count_;
      if (cal_count_ >= config_.calibration_samples) {
        finishCalibration();
      }
    }
    return;
  }

  if (sample.dt_s > 0.0f) {
    FusionAhrsSetSamplePeriod(&ahrs_, sample.dt_s);
  }

  const FusionVector raw_gyro{{
      sample.gx_dps - gyro_bias_[0],
      sample.gy_dps - gyro_bias_[1],
      sample.gz_dps - gyro_bias_[2],
  }};
  const FusionVector gyro = FusionBiasUpdate(&bias_, raw_gyro);
  const FusionVector accel{{sample.ax_g, sample.ay_g, sample.az_g}};
  FusionAhrsUpdateNoMagnetometer(&ahrs_, gyro, accel);
}

Quaternion OrientationEngine::quaternion() const {
  const FusionQuaternion q = FusionAhrsGetQuaternion(&ahrs_);
  const float norm = std::sqrt(
      q.element.w * q.element.w + q.element.x * q.element.x +
      q.element.y * q.element.y + q.element.z * q.element.z);
  if (norm <= 0.0f) {
    return Quaternion{1.0f, 0.0f, 0.0f, 0.0f};
  }
  const float inv = 1.0f / norm;
  return Quaternion{q.element.w * inv, q.element.x * inv,
                    q.element.y * inv, q.element.z * inv};
}

EulerAngles OrientationEngine::euler() const {
  const FusionEuler e = FusionQuaternionToEuler(FusionAhrsGetQuaternion(&ahrs_));
  return EulerAngles{e.angle.roll, e.angle.pitch, e.angle.yaw};
}

bool OrientationEngine::isCalibrated() const { return calibrated_; }

OrientationState OrientationEngine::state() const {
  return OrientationState{
      quaternion(),
      euler(),
      calibrated_,
      cal_count_,
  };
}

}  // namespace project_ray
