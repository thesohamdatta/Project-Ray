#pragma once

#include <cstdint>

namespace project_ray {

enum class StatusLedState {
  CALIBRATING,
  READY,
  BLE_ADVERTISING,
  BLE_STREAMING,
  ERROR,
};

/**
 * Pure time-driven debouncer that emits true once per rising press edge.
 */
class ButtonDebouncer {
 public:
  explicit ButtonDebouncer(uint32_t debounce_ms = 30);

  bool update(bool raw_pressed, uint32_t now_ms);

 private:
  uint32_t debounce_ms_;
  bool stable_pressed_ = false;
  bool last_raw_ = false;
  uint32_t last_change_ms_ = 0;
};

/**
 * Returns whether the status LED should be illuminated at now_ms for state.
 */
bool statusLedShouldBeOn(StatusLedState state, uint32_t now_ms);

}  // namespace project_ray
