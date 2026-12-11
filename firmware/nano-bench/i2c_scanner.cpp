// Temporary I2C bus scanner (diagnostic for "Could not find a valid MPU6050").
// Scans 0x08..0x77, reports any ACKs, endTransmission() error codes, and
// tries to read WHO_AM_I (register 0x75) at 0x68 and 0x69.

#include <Arduino.h>
#include <Wire.h>

namespace {

void printHex(uint8_t value) {
  if (value < 0x10) Serial.print('0');
  Serial.print(value, HEX);
}

uint8_t readRegister(uint8_t addr, uint8_t reg, uint8_t &out_status) {
  Wire.beginTransmission(addr);
  Wire.write(reg);
  out_status = Wire.endTransmission(false);
  uint8_t value = 0;
  if (out_status == 0 && Wire.requestFrom(addr, (uint8_t)1) == 1) {
    value = Wire.read();
  }
  return value;
}

void scanOnce() {
  Serial.println(F("--- I2C scan ---"));
  Serial.print(F("SDA(A4) idle level: "));
  Serial.print(digitalRead(A4));
  Serial.print(F("  SCL(A5) idle level: "));
  Serial.println(digitalRead(A5));

  bool found_any = false;
  for (uint8_t addr = 8; addr < 120; ++addr) {
    Wire.beginTransmission(addr);
    const uint8_t error = Wire.endTransmission();
    if (error == 0) {
      found_any = true;
      uint8_t status = 0;
      const uint8_t who_am_i = readRegister(addr, 0x75, status);
      Serial.print(F("Device ACK at 0x"));
      printHex(addr);
      Serial.print(F("  WHO_AM_I(0x75)=0x"));
      printHex(who_am_i);
      Serial.print(F("  reg-read status="));
      Serial.println(status);
    } else if (addr == 0x68 || addr == 0x69) {
      Serial.print(F("0x"));
      printHex(addr);
      Serial.print(F(" endTransmission error="));
      Serial.println(error);
    }
  }
  if (!found_any) {
    Serial.println(F("No I2C device ACKed anywhere on the bus."));
  }
}

}  // namespace

void setup() {
  Serial.begin(115200);
  Wire.begin();
  Wire.setClock(100000);
  Serial.println(F("I2C scanner ready"));
}

void loop() {
  scanOnce();
  delay(3000);
}
