#pragma once

#include <cstdint>

#include "config.h"
#include "orientation_engine.h"

namespace project_ray {

/**
 * Hardware adapter for the MPU-6050 over 400 kHz I2C.
 * Performs 9-clock SCL bus recovery, configures 200 Hz DLPF sampling,
 * and reads atomic 14-byte sensor bursts aligned to the Body Frame.
 */
class ImuSensor {
 public:
  static constexpr uint8_t kDefaultAddress = 0x68;

  bool begin(uint8_t sda_pin = config::kI2cSdaPin,
             uint8_t scl_pin = config::kI2cSclPin,
             uint8_t i2c_addr = kDefaultAddress);

  bool readSample(ImuSample& out, float dt_s);
  bool isReady() const { return ready_; }

 private:
  void recoverI2cBus(uint8_t sda_pin, uint8_t scl_pin);
  bool writeRegister(uint8_t reg, uint8_t value);
  bool readRegister(uint8_t reg, uint8_t& value);

  uint8_t addr_ = kDefaultAddress;
  bool ready_ = false;
};

}  // namespace project_ray
