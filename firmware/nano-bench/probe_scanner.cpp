// Temporary probe-only I2C scanner: address ACKs only, no register reads.

#include <Arduino.h>
#include <Wire.h>

void setup() {
  Serial.begin(115200);
  Wire.begin();
  Wire.setClock(100000);
  Serial.println(F("Probe-only scan ready"));
}

void loop() {
  Serial.println(F("--- probe scan ---"));
  uint8_t found = 0;
  for (uint8_t addr = 8; addr < 120; ++addr) {
    Wire.beginTransmission(addr);
    if (Wire.endTransmission() == 0) {
      ++found;
      Serial.print(F("ACK at 0x"));
      if (addr < 0x10) Serial.print('0');
      Serial.println(addr, HEX);
    }
  }
  Serial.print(F("total ACKs: "));
  Serial.println(found);
  delay(3000);
}
