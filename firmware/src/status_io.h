#pragma once

#include <cstdint>

#include "config.h"
#include "status_logic.h"

namespace project_ray {

/**
 * Hardware adapter for the GPIO6 status LED, debounced tactile calibration
 * button, and spare broken-out GPIO header pin.
 */
class StatusIo {
 public:
  void begin(uint8_t led_pin = config::kStatusLedPin,
             uint8_t button_pin = config::kCalibrateButtonPin,
             uint8_t spare_pin = config::kSpareGpioPin);

  void setState(StatusLedState state);
  void update(uint32_t now_ms);
  bool consumeButtonPress();

 private:
  uint8_t led_pin_ = config::kStatusLedPin;
  uint8_t button_pin_ = config::kCalibrateButtonPin;
  uint8_t spare_pin_ = config::kSpareGpioPin;
  StatusLedState state_ = StatusLedState::CALIBRATING;
  ButtonDebouncer debouncer_{30};
  bool button_pressed_event_ = false;
};

}  // namespace project_ray
