// Temporary bus-level diagnostic #2 (pull-up presence test).
// Reads A4(SDA)/A5(SCL) with the Nano's internal pull-ups OFF: if the GY-521
// module is connected and powered, its onboard pull-ups hold the lines HIGH
// (analog ~1023 on a 5 V rail, ~675 on a 3.3 V rail). Floating lines wander.

#include <Arduino.h>
#include <Wire.h>

namespace {

void report(const __FlashStringHelper* label) {
  Serial.print(label);
  Serial.print(F(" SDA(analog)="));
  Serial.print(analogRead(A4));
  Serial.print(F(" SCL(analog)="));
  Serial.print(analogRead(A5));
  Serial.print(F(" SDA="));
  Serial.print(digitalRead(A4));
  Serial.print(F(" SCL="));
  Serial.println(digitalRead(A5));
}

}  // namespace

void setup() {
  Serial.begin(115200);
  Serial.println(F("Pull-up presence test"));
}

void loop() {
  // Internal pull-ups OFF: INPUT with digitalWrite LOW.
  pinMode(A4, INPUT);
  digitalWrite(A4, LOW);
  pinMode(A5, INPUT);
  digitalWrite(A5, LOW);
  delay(50);
  report(F("[pullups OFF]"));

  // Internal pull-ups ON for comparison.
  pinMode(A4, INPUT_PULLUP);
  pinMode(A5, INPUT_PULLUP);
  delay(50);
  report(F("[pullups ON ]"));

  // Back to I2C and re-scan the two MPU addresses.
  Wire.begin();
  Wire.setClock(100000);
  for (uint8_t addr = 0x68; addr <= 0x69; ++addr) {
    Wire.beginTransmission(addr);
    Serial.print(F("endTransmission 0x"));
    Serial.print(addr, HEX);
    Serial.print(F(" error="));
    Serial.println(Wire.endTransmission());
  }

  delay(3000);
}
