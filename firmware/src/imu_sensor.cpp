#include "imu_sensor.h"

#include <Arduino.h>
#include <Wire.h>

#include "mpu6050_parser.h"
#include "mpu6050_identity.h"

namespace project_ray {

namespace {

constexpr uint32_t kI2cClockHz = 400000;

constexpr uint8_t kRegSmplrtDiv = 0x19;
constexpr uint8_t kRegConfig = 0x1A;
constexpr uint8_t kRegGyroConfig = 0x1B;
constexpr uint8_t kRegAccelConfig = 0x1C;
constexpr uint8_t kRegAccelXoutH = 0x3B;
constexpr uint8_t kRegPwrMgmt1 = 0x6B;
constexpr uint8_t kRegWhoAmI = 0x75;

constexpr uint8_t kPwrMgmt1ClkSelPllX = 0x01;
constexpr uint8_t kConfigDlpfCfg3 = 0x03;        // 42 Hz gyro / 44 Hz accel BW, Fs=1 kHz
constexpr uint8_t kSmplrtDiv200Hz = 0x04;        // 1000 Hz / (1 + 4) = 200 Hz
constexpr uint8_t kGyroConfig250Dps = 0x00;      // ±250 deg/s
constexpr uint8_t kAccelConfig2G = 0x00;         // ±2 g

}  // namespace

void ImuSensor::recoverI2cBus(uint8_t sda_pin, uint8_t scl_pin) {
  pinMode(sda_pin, INPUT_PULLUP);
  pinMode(scl_pin, OUTPUT);
  digitalWrite(scl_pin, HIGH);
  delayMicroseconds(5);

  // Clock SCL up to 9 times to release any slave holding SDA low.
  for (int i = 0; i < 9; ++i) {
    if (digitalRead(sda_pin) == HIGH) {
      break;
    }
    digitalWrite(scl_pin, LOW);
    delayMicroseconds(5);
    digitalWrite(scl_pin, HIGH);
    delayMicroseconds(5);
  }

  // Generate an explicit I2C STOP condition (SDA rising while SCL is HIGH).
  pinMode(sda_pin, OUTPUT);
  digitalWrite(sda_pin, LOW);
  delayMicroseconds(5);
  digitalWrite(scl_pin, HIGH);
  delayMicroseconds(5);
  digitalWrite(sda_pin, HIGH);
  delayMicroseconds(5);
  pinMode(sda_pin, INPUT_PULLUP);
}

bool ImuSensor::writeRegister(uint8_t reg, uint8_t value) {
  Wire.beginTransmission(addr_);
  Wire.write(reg);
  Wire.write(value);
  return Wire.endTransmission(true) == 0;
}

bool ImuSensor::readRegister(uint8_t reg, uint8_t& value) {
  Wire.beginTransmission(addr_);
  Wire.write(reg);
  if (Wire.endTransmission(false) != 0) {
    return false;
  }
  if (Wire.requestFrom(addr_, static_cast<uint8_t>(1), static_cast<uint8_t>(true)) != 1) {
    return false;
  }
  value = static_cast<uint8_t>(Wire.read());
  return true;
}

bool ImuSensor::begin(uint8_t sda_pin, uint8_t scl_pin, uint8_t i2c_addr) {
  ready_ = false;
  addr_ = i2c_addr;

  recoverI2cBus(sda_pin, scl_pin);
  if (!Wire.begin(sda_pin, scl_pin, kI2cClockHz)) {
    return false;
  }

  const uint8_t alternate_addr = (i2c_addr == 0x68) ? 0x69 : 0x68;
  const uint8_t candidate_addrs[2] = {i2c_addr, alternate_addr};
  bool identified = false;
  for (const uint8_t candidate : candidate_addrs) {
    addr_ = candidate;
    uint8_t who_am_i = 0;
    if (!readRegister(kRegWhoAmI, who_am_i)) {
      continue;
    }
    if (!isMpu6050WhoAmI(who_am_i)) {
      Serial.printf("I2C: unexpected WHO_AM_I=0x%02X at 0x%02X\n",
                    who_am_i, addr_);
      continue;
    }
    Serial.printf("I2C: found MPU-6050 at 0x%02X (WHO_AM_I=0x%02X)\n",
                  addr_, who_am_i);
    identified = true;
    break;
  }
  if (!identified) {
    Serial.printf("I2C: no valid MPU-6050 at 0x%02X or 0x%02X (SDA=%u, SCL=%u)\n",
                  candidate_addrs[0], candidate_addrs[1], sda_pin, scl_pin);
    return false;
  }

  if (!writeRegister(kRegPwrMgmt1, kPwrMgmt1ClkSelPllX)) {
    return false;
  }
  delay(10);

  if (!writeRegister(kRegConfig, kConfigDlpfCfg3) ||
      !writeRegister(kRegSmplrtDiv, kSmplrtDiv200Hz) ||
      !writeRegister(kRegGyroConfig, kGyroConfig250Dps) ||
      !writeRegister(kRegAccelConfig, kAccelConfig2G)) {
    return false;
  }

  ready_ = true;
  return true;
}

bool ImuSensor::readSample(ImuSample& out, float dt_s) {
  if (!ready_) {
    return false;
  }

  Wire.beginTransmission(addr_);
  Wire.write(kRegAccelXoutH);
  if (Wire.endTransmission(false) != 0) {
    return false;
  }

  constexpr uint8_t kBurstBytes = 14;
  if (Wire.requestFrom(addr_, kBurstBytes, static_cast<uint8_t>(true)) != kBurstBytes) {
    return false;
  }

  uint8_t raw[kBurstBytes] = {};
  for (uint8_t i = 0; i < kBurstBytes; ++i) {
    raw[i] = static_cast<uint8_t>(Wire.read());
  }

  out = parseMpu6050Burst(raw, dt_s);
  return true;
}

}  // namespace project_ray
