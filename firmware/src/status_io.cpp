#include "status_io.h"

#include <Arduino.h>

namespace project_ray {

void StatusIo::begin(uint8_t led_pin, uint8_t button_pin, uint8_t spare_pin) {
  led_pin_ = led_pin;
  button_pin_ = button_pin;
  spare_pin_ = spare_pin;

  pinMode(led_pin_, OUTPUT);
  digitalWrite(led_pin_, LOW);

  pinMode(button_pin_, INPUT_PULLUP);

  pinMode(spare_pin_, OUTPUT);
  digitalWrite(spare_pin_, LOW);
}

void StatusIo::setState(StatusLedState state) {
  state_ = state;
}

void StatusIo::update(uint32_t now_ms) {
  const bool raw_pressed = (digitalRead(button_pin_) == LOW);
  if (debouncer_.update(raw_pressed, now_ms)) {
    button_pressed_event_ = true;
  }

  const bool led_on = statusLedShouldBeOn(state_, now_ms);
  digitalWrite(led_pin_, led_on ? HIGH : LOW);
}

bool StatusIo::consumeButtonPress() {
  const bool pressed = button_pressed_event_;
  button_pressed_event_ = false;
  return pressed;
}

}  // namespace project_ray
