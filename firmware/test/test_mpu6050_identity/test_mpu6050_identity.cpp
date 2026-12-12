#include <unity.h>

#include <cstdint>

#include "mpu6050_identity.h"

void setUp(void) {}
void tearDown(void) {}

void test_mpu6050_identity_accepts_only_datasheet_value(void) {
  TEST_ASSERT_TRUE(project_ray::isMpu6050WhoAmI(0x68));
  TEST_ASSERT_FALSE(project_ray::isMpu6050WhoAmI(0x69));
  TEST_ASSERT_FALSE(project_ray::isMpu6050WhoAmI(0x75));
  TEST_ASSERT_FALSE(project_ray::isMpu6050WhoAmI(0x00));
}

int main(int argc, char** argv) {
  UNITY_BEGIN();
  RUN_TEST(test_mpu6050_identity_accepts_only_datasheet_value);
  return UNITY_END();
}
