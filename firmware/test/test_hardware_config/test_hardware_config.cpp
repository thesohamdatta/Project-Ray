#include <unity.h>

#include "config.h"

void setUp(void) {}
void tearDown(void) {}

void test_breadboard_pinout_matches_wiring_diagram(void) {
  TEST_ASSERT_EQUAL_UINT8(6, project_ray::config::kStatusLedPin);
  TEST_ASSERT_EQUAL_UINT8(8, project_ray::config::kI2cSdaPin);
  TEST_ASSERT_EQUAL_UINT8(9, project_ray::config::kI2cSclPin);
  TEST_ASSERT_EQUAL_UINT8(10, project_ray::config::kCalibrateButtonPin);
  TEST_ASSERT_EQUAL_UINT8(7, project_ray::config::kSpareGpioPin);
}

int main(int argc, char** argv) {
  UNITY_BEGIN();
  RUN_TEST(test_breadboard_pinout_matches_wiring_diagram);
  return UNITY_END();
}
