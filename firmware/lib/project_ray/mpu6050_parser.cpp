#include "mpu6050_parser.h"

namespace project_ray {

namespace {

int16_t readBigEndianInt16(const uint8_t* bytes) {
  return static_cast<int16_t>((static_cast<uint16_t>(bytes[0]) << 8) |
                              static_cast<uint16_t>(bytes[1]));
}

}  // namespace

ImuSample parseMpu6050Burst(const uint8_t raw[14],
                            float dt_s,
                            const int axis_index[3],
                            const float axis_sign[3]) {
  const float raw_accel[3] = {
      static_cast<float>(readBigEndianInt16(&raw[0])) / kMpu6050AccelLsbPerG,
      static_cast<float>(readBigEndianInt16(&raw[2])) / kMpu6050AccelLsbPerG,
      static_cast<float>(readBigEndianInt16(&raw[4])) / kMpu6050AccelLsbPerG,
  };
  // Bytes 6..7 are TEMP_OUT_H/L (skipped for orientation fusion).
  const float raw_gyro[3] = {
      static_cast<float>(readBigEndianInt16(&raw[8])) / kMpu6050GyroLsbPerDps,
      static_cast<float>(readBigEndianInt16(&raw[10])) / kMpu6050GyroLsbPerDps,
      static_cast<float>(readBigEndianInt16(&raw[12])) / kMpu6050GyroLsbPerDps,
  };

  ImuSample sample{};
  sample.ax_g = axis_sign[0] * raw_accel[axis_index[0]];
  sample.ay_g = axis_sign[1] * raw_accel[axis_index[1]];
  sample.az_g = axis_sign[2] * raw_accel[axis_index[2]];
  sample.gx_dps = axis_sign[0] * raw_gyro[axis_index[0]];
  sample.gy_dps = axis_sign[1] * raw_gyro[axis_index[1]];
  sample.gz_dps = axis_sign[2] * raw_gyro[axis_index[2]];
  sample.dt_s = dt_s;
  return sample;
}

}  // namespace project_ray
