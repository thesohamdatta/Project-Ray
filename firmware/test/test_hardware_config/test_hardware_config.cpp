#include <unity.h>

#include "config.h"
#include "orientation_packet.h"

void setUp(void) {}
void tearDown(void) {}

void test_breadboard_pinout_matches_wiring_diagram(void) {
  TEST_ASSERT_EQUAL_UINT8(6, project_ray::config::kStatusLedPin);
  TEST_ASSERT_EQUAL_UINT8(8, project_ray::config::kI2cSdaPin);
  TEST_ASSERT_EQUAL_UINT8(9, project_ray::config::kI2cSclPin);
  TEST_ASSERT_EQUAL_UINT8(10, project_ray::config::kCalibrateButtonPin);
  TEST_ASSERT_EQUAL_UINT8(7, project_ray::config::kSpareGpioPin);
}

void test_ble_stream_contract_is_50_hz_with_17_byte_packets(void) {
  TEST_ASSERT_EQUAL_UINT32(50, project_ray::config::kBleNotifyRateHz);
  TEST_ASSERT_EQUAL_UINT32(4, project_ray::config::kImuSampleRateHz /
                                   project_ray::config::kBleNotifyRateHz);
  TEST_ASSERT_EQUAL_UINT32(17, project_ray::kOrientationPacketSize);
  TEST_ASSERT_EQUAL_UINT16(12, project_ray::config::kBleConnIntervalMinUnits);
  TEST_ASSERT_EQUAL_UINT16(16, project_ray::config::kBleConnIntervalMaxUnits);
}

int main(int argc, char** argv) {
  UNITY_BEGIN();
  RUN_TEST(test_breadboard_pinout_matches_wiring_diagram);
  RUN_TEST(test_ble_stream_contract_is_50_hz_with_17_byte_packets);
  return UNITY_END();
}
