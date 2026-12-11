#include "status_logic.h"

namespace project_ray {

ButtonDebouncer::ButtonDebouncer(uint32_t debounce_ms)
    : debounce_ms_(debounce_ms) {}

bool ButtonDebouncer::update(bool raw_pressed, uint32_t now_ms) {
  if (raw_pressed != last_raw_) {
    last_raw_ = raw_pressed;
    last_change_ms_ = now_ms;
    return false;
  }

  if (raw_pressed != stable_pressed_ &&
      (now_ms - last_change_ms_) >= debounce_ms_) {
    stable_pressed_ = raw_pressed;
    return stable_pressed_;
  }

  return false;
}

bool statusLedShouldBeOn(StatusLedState state, uint32_t now_ms) {
  switch (state) {
    case StatusLedState::CALIBRATING:
      return (now_ms % 200u) < 100u;
    case StatusLedState::BLE_ADVERTISING:
      return (now_ms % 1000u) < 150u;
    case StatusLedState::BLE_STREAMING:
    case StatusLedState::READY:
      return true;
    case StatusLedState::ERROR:
      return (now_ms % 1000u) < 500u;
  }
  return false;
}

}  // namespace project_ray
