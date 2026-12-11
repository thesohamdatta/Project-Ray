#include <unity.h>

#include "status_logic.h"

void setUp(void) {}
void tearDown(void) {}

void test_button_debouncer_ignores_bounce_and_fires_once_per_press(void) {
  project_ray::ButtonDebouncer btn(30);

  // Initial bounce for 15 ms should not trigger
  TEST_ASSERT_FALSE(btn.update(true, 10));
  TEST_ASSERT_FALSE(btn.update(false, 15));
  TEST_ASSERT_FALSE(btn.update(true, 20));
  TEST_ASSERT_FALSE(btn.update(true, 45));  // Only 25 ms since last change at 20 ms

  // At 50 ms (30 ms stable), fires exactly once
  TEST_ASSERT_TRUE(btn.update(true, 50));
  // Holding button down does not fire again
  TEST_ASSERT_FALSE(btn.update(true, 100));
  TEST_ASSERT_FALSE(btn.update(true, 500));

  // Release and debounce release
  TEST_ASSERT_FALSE(btn.update(false, 510));
  TEST_ASSERT_FALSE(btn.update(false, 540));

  // Second press fires again after debounce window
  TEST_ASSERT_FALSE(btn.update(true, 600));
  TEST_ASSERT_TRUE(btn.update(true, 630));
}

void test_led_patterns_distinguish_calibrating_ready_and_error(void) {
  // CALIBRATING: 100 ms ON, 100 ms OFF
  TEST_ASSERT_TRUE(project_ray::statusLedShouldBeOn(
      project_ray::StatusLedState::CALIBRATING, 0));
  TEST_ASSERT_TRUE(project_ray::statusLedShouldBeOn(
      project_ray::StatusLedState::CALIBRATING, 99));
  TEST_ASSERT_FALSE(project_ray::statusLedShouldBeOn(
      project_ray::StatusLedState::CALIBRATING, 100));
  TEST_ASSERT_FALSE(project_ray::statusLedShouldBeOn(
      project_ray::StatusLedState::CALIBRATING, 199));
  TEST_ASSERT_TRUE(project_ray::statusLedShouldBeOn(
      project_ray::StatusLedState::CALIBRATING, 200));

  // READY: solid ON
  TEST_ASSERT_TRUE(project_ray::statusLedShouldBeOn(
      project_ray::StatusLedState::READY, 0));
  TEST_ASSERT_TRUE(project_ray::statusLedShouldBeOn(
      project_ray::StatusLedState::READY, 150));

  // ERROR: 500 ms ON, 500 ms OFF
  TEST_ASSERT_TRUE(project_ray::statusLedShouldBeOn(
      project_ray::StatusLedState::ERROR, 0));
  TEST_ASSERT_TRUE(project_ray::statusLedShouldBeOn(
      project_ray::StatusLedState::ERROR, 499));
  TEST_ASSERT_FALSE(project_ray::statusLedShouldBeOn(
      project_ray::StatusLedState::ERROR, 500));
  TEST_ASSERT_FALSE(project_ray::statusLedShouldBeOn(
      project_ray::StatusLedState::ERROR, 999));
}

void test_led_patterns_distinguish_ble_advertising_from_streaming(void) {
  TEST_ASSERT_TRUE(project_ray::statusLedShouldBeOn(
      project_ray::StatusLedState::BLE_ADVERTISING, 50));
  TEST_ASSERT_FALSE(project_ray::statusLedShouldBeOn(
      project_ray::StatusLedState::BLE_ADVERTISING, 500));
  TEST_ASSERT_TRUE(project_ray::statusLedShouldBeOn(
      project_ray::StatusLedState::BLE_STREAMING, 500));
}

int main(int argc, char** argv) {
  UNITY_BEGIN();
  RUN_TEST(test_button_debouncer_ignores_bounce_and_fires_once_per_press);
  RUN_TEST(test_led_patterns_distinguish_calibrating_ready_and_error);
  RUN_TEST(test_led_patterns_distinguish_ble_advertising_from_streaming);
  return UNITY_END();
}
