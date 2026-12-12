#include <unity.h>

#include <cmath>

#include "orientation_engine.h"

void setUp(void) {}
void tearDown(void) {}

void test_startup_calibration_removes_gyro_bias_and_aligns_gravity(void) {
  project_ray::OrientationEngine engine;
  const project_ray::ImuSample stationary_with_bias{
      0.0f, 0.0f, 1.0f,    // gravity along +Z
      3.5f, -2.1f, 4.2f,   // constant gyro zero-rate bias (deg/s)
      0.005f               // 200 Hz
  };

  for (int i = 0; i < 299; ++i) {
    engine.update(stationary_with_bias);
  }
  TEST_ASSERT_FALSE(engine.isCalibrated());

  engine.update(stationary_with_bias);
  TEST_ASSERT_TRUE(engine.isCalibrated());

  for (int i = 0; i < 200; ++i) {
    engine.update(stationary_with_bias);
  }

  const auto st = engine.state();
  const float norm = std::sqrt(
      st.quaternion.w * st.quaternion.w + st.quaternion.x * st.quaternion.x +
      st.quaternion.y * st.quaternion.y + st.quaternion.z * st.quaternion.z);
  TEST_ASSERT_FLOAT_WITHIN(1e-4f, 1.0f, norm);
  TEST_ASSERT_FLOAT_WITHIN(0.5f, 0.0f, st.euler.roll_deg);
  TEST_ASSERT_FLOAT_WITHIN(0.5f, 0.0f, st.euler.pitch_deg);
  TEST_ASSERT_FLOAT_WITHIN(0.5f, 0.0f, st.euler.yaw_deg);
}

void test_startup_calibration_initializes_tilted_roll(void) {
  project_ray::OrientationConfig cfg;
  cfg.calibration_samples = 50;
  project_ray::OrientationEngine engine(cfg);

  const float rad = 30.0f * 3.14159265f / 180.0f;
  const project_ray::ImuSample tilted{
      0.0f, std::sin(rad), std::cos(rad),
      0.0f, 0.0f, 0.0f,
      0.005f};

  for (uint32_t i = 0; i < cfg.calibration_samples; ++i) {
    engine.update(tilted);
  }
  TEST_ASSERT_TRUE(engine.isCalibrated());
  TEST_ASSERT_FLOAT_WITHIN(1.0f, 30.0f, engine.euler().roll_deg);
  TEST_ASSERT_FLOAT_WITHIN(1.0f, 0.0f, engine.euler().pitch_deg);
}

void test_yaw_integration_at_90_deg_per_sec(void) {
  project_ray::OrientationConfig cfg;
  cfg.calibration_samples = 50;
  project_ray::OrientationEngine engine(cfg);

  const project_ray::ImuSample still{0.0f, 0.0f, 1.0f, 0.0f, 0.0f, 0.0f, 0.005f};
  for (uint32_t i = 0; i < cfg.calibration_samples; ++i) {
    engine.update(still);
  }

  const project_ray::ImuSample rotating_z{0.0f, 0.0f, 1.0f, 0.0f, 0.0f, 90.0f, 0.005f};
  for (int i = 0; i < 200; ++i) {
    engine.update(rotating_z);
  }
  TEST_ASSERT_FLOAT_WITHIN(1.5f, 90.0f, engine.euler().yaw_deg);
}

void test_calibration_ignores_nonstationary_samples(void) {
  project_ray::OrientationConfig cfg;
  cfg.calibration_samples = 3;
  project_ray::OrientationEngine engine(cfg);

  const project_ray::ImuSample moving{
      2.0f, 0.0f, 0.0f,  // outside the stationary acceleration gate
      0.0f, 0.0f, 0.0f, 0.005f};
  const project_ray::ImuSample still{
      0.0f, 0.0f, 1.0f,
      0.0f, 0.0f, 0.0f, 0.005f};

  engine.update(moving);
  engine.update(moving);
  TEST_ASSERT_FALSE(engine.isCalibrated());

  engine.update(still);
  engine.update(still);
  TEST_ASSERT_FALSE(engine.isCalibrated());

  engine.update(still);
  TEST_ASSERT_TRUE(engine.isCalibrated());
}

int main(int argc, char** argv) {
  UNITY_BEGIN();
  RUN_TEST(test_startup_calibration_removes_gyro_bias_and_aligns_gravity);
  RUN_TEST(test_startup_calibration_initializes_tilted_roll);
  RUN_TEST(test_yaw_integration_at_90_deg_per_sec);
  RUN_TEST(test_calibration_ignores_nonstationary_samples);
  return UNITY_END();
}
