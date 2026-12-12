#include <unity.h>

#include <cstdint>

#include "mpu6050_parser.h"

void setUp(void) {}
void tearDown(void) {}

void test_parse_burst_gravity_z_and_negative_gyro(void) {
  // Accel: (0, 0, +16384) -> (0, 0, +1.0 g)
  // Temp: 0x0000
  // Gyro: (-131, +262, 0) -> (-1.0, +2.0, 0.0 deg/s)
  const uint8_t raw[14] = {
      0x00, 0x00,  // AX = 0
      0x00, 0x00,  // AY = 0
      0x40, 0x00,  // AZ = +16384
      0x00, 0x00,  // TEMP = 0
      0xFF, 0x7D,  // GX = -131 (0xFF7D)
      0x01, 0x06,  // GY = +262 (0x0106)
      0x00, 0x00,  // GZ = 0
  };

  const int identity_idx[3] = {0, 1, 2};
  const float identity_sign[3] = {1.0f, 1.0f, 1.0f};
  const project_ray::ImuSample sample =
      project_ray::parseMpu6050Burst(raw, 0.005f, identity_idx, identity_sign);

  TEST_ASSERT_FLOAT_WITHIN(1e-5f, 0.0f, sample.ax_g);
  TEST_ASSERT_FLOAT_WITHIN(1e-5f, 0.0f, sample.ay_g);
  TEST_ASSERT_FLOAT_WITHIN(1e-5f, 1.0f, sample.az_g);
  TEST_ASSERT_FLOAT_WITHIN(1e-4f, -1.0f, sample.gx_dps);
  TEST_ASSERT_FLOAT_WITHIN(1e-4f, 2.0f, sample.gy_dps);
  TEST_ASSERT_FLOAT_WITHIN(1e-4f, 0.0f, sample.gz_dps);
  TEST_ASSERT_FLOAT_WITHIN(1e-6f, 0.005f, sample.dt_s);
}

void test_parse_burst_applies_body_frame_axis_mapping(void) {
  // Raw: AX = +8192 (+0.5 g), AY = -16384 (-1.0 g), AZ = +4096 (+0.25 g)
  // Raw: GX = +131 (+1.0 dps), GY = +262 (+2.0 dps), GZ = -393 (-3.0 dps)
  const uint8_t raw[14] = {
      0x20, 0x00,  // AX = +8192
      0xC0, 0x00,  // AY = -16384
      0x10, 0x00,  // AZ = +4096
      0x00, 0x00,  // TEMP
      0x00, 0x83,  // GX = +131
      0x01, 0x06,  // GY = +262
      0xFE, 0x77,  // GZ = -393
  };

  // Remap: Body X = -Raw Y, Body Y = +Raw Z, Body Z = -Raw X
  const int map_idx[3] = {1, 2, 0};
  const float map_sign[3] = {-1.0f, 1.0f, -1.0f};
  const project_ray::ImuSample sample =
      project_ray::parseMpu6050Burst(raw, 0.005f, map_idx, map_sign);

  TEST_ASSERT_FLOAT_WITHIN(1e-5f, 1.0f, sample.ax_g);
  TEST_ASSERT_FLOAT_WITHIN(1e-5f, 0.25f, sample.ay_g);
  TEST_ASSERT_FLOAT_WITHIN(1e-5f, -0.5f, sample.az_g);
  TEST_ASSERT_FLOAT_WITHIN(1e-4f, -2.0f, sample.gx_dps);
  TEST_ASSERT_FLOAT_WITHIN(1e-4f, -3.0f, sample.gy_dps);
  TEST_ASSERT_FLOAT_WITHIN(1e-4f, -1.0f, sample.gz_dps);
}

void test_parse_burst_preserves_signed_extreme_values(void) {
  const uint8_t raw[14] = {
      0x80, 0x00,  // AX = INT16_MIN
      0x7F, 0xFF,  // AY = INT16_MAX
      0x00, 0x00,  // AZ = 0
      0x00, 0x00,  // TEMP
      0x80, 0x00,  // GX = INT16_MIN
      0x7F, 0xFF,  // GY = INT16_MAX
      0x00, 0x00,  // GZ = 0
  };

  const project_ray::ImuSample sample =
      project_ray::parseMpu6050Burst(raw, 0.01f);

  TEST_ASSERT_FLOAT_WITHIN(1e-5f, -2.0f, sample.ax_g);
  TEST_ASSERT_FLOAT_WITHIN(1e-5f, 32767.0f / 16384.0f, sample.ay_g);
  TEST_ASSERT_FLOAT_WITHIN(1e-4f, -32768.0f / 131.0f, sample.gx_dps);
  TEST_ASSERT_FLOAT_WITHIN(1e-4f, 32767.0f / 131.0f, sample.gy_dps);
  TEST_ASSERT_FLOAT_WITHIN(1e-6f, 0.01f, sample.dt_s);
}

int main(int argc, char** argv) {
  UNITY_BEGIN();
  RUN_TEST(test_parse_burst_gravity_z_and_negative_gyro);
  RUN_TEST(test_parse_burst_applies_body_frame_axis_mapping);
  RUN_TEST(test_parse_burst_preserves_signed_extreme_values);
  return UNITY_END();
}
