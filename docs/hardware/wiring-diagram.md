# Wiring Diagram & Back-Feed Safety Verification

Vector schematic: [wiring-diagram.svg](file:///C:/Users/SIDDHESHWAR%20PATIL/Desktop/Soham/Project%20Ray/docs/hardware/wiring-diagram.svg)

## Pin-by-Pin Connections

| From | Signal | To | Notes |
| :--- | :--- | :--- | :--- |
| `3x AA Holder (+)` | `VBAT_SW` | `1N5819` Anode | Built-in slide switch in series |
| `1N5819` Cathode | `VIN` | `MCP1825S-3302E` Pin 1 | Reverse-polarity protection (~0.33 V drop) |
| `3x AA Holder (-)` | `GND` | Common `GND` bus | Star ground for LDO, uEC3, GY-521, button |
| `MCP1825S-3302E` Pin 3 | `3V3` | `uEC3 3V3` & `GY-521 VCC` | `>= 1 uF` ceramic `Cin` and `Cout` near LDO |
| `uEC3 GPIO8` | `I2C SDA` | `GY-521 SDA` | 400 kHz Fast-Mode I2C; strapping pin (GY-521 pull-up keeps it high at boot) |
| `uEC3 GPIO9` | `I2C SCL` | `GY-521 SCL` | 9-clock SCL recovery at boot; also the onboard BOOT button — the enclosure keeps BOOT covered |
| `uEC3 GPIO6` | `LED` | onboard µEC3 LED only | **GPIO6 is not broken out to a header pin.** The external 5 mm lid LED (`330 Ω` -> LED -> `GND`) needs an exposed GPIO, e.g. `GPIO4`, and `kStatusLedPin` changed to match |
| `uEC3 GPIO10` | `BTN` | Tactile button (lid plunger) -> `GND` | Internal `INPUT_PULLUP`; triggers Startup Calibration |
| `uEC3 GPIO7` | `SPARE` | Spare 2.54 mm header pin | Reserved for live-defence requirement change |

## Multimeter Back-Feed Check (Before Connecting Battery + USB-C)

Perform these checks with the board unpowered and battery switch **OFF**:

1. **Continuity (`3V3` to `GND`):** Verify no dead short (`> 100 Ω`).
2. **Diode Drop (`VBUS` / `5V` to `3V3`):** Measure forward/reverse diode drop across the uEC3 onboard regulator. Confirm whether feeding `3.3 V` into `uEC3 3V3` back-feeds `5V`/`VBUS`.
3. **Rule:** Never connect USB-C and the 3x AA battery pack simultaneously unless multimeter checks confirm `VBUS` isolation; keep the battery switch **OFF** during USB-C flashing.

> Pins match `firmware/include/config.h` (SDA 8, SCL 9, button 10, onboard LED 6). The external lid LED is not assigned to a broken-out GPIO in this revision; add one only after updating the firmware configuration and wiring.
