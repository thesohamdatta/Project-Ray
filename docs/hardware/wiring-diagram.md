# Sensor Node Wiring & Back-Feed Safety Verification

Vector schematic: [wiring-diagram.svg](wiring-diagram.svg)

The SVG is the exported image for the complete issue #6 topology. The wiring
is a design record; the continuity, diode, and powered bring-up checks below
remain **Not run** in this workspace because physical hardware is unavailable.

## Power rail

| From | Signal | To | Notes |
| --- | --- | --- | --- |
| `3x AA holder (+)` | `VBAT_SW` | Built-in holder switch | Switch must be in series with the positive lead |
| Switch output | `SW_OUT` | INA219 `VIN+` | High-side bench-current insertion point |
| INA219 `VIN-` | `VBAT_SENSE` | `1N5819` anode | Remove/bypass INA219 only after the bench run |
| `1N5819` cathode | `VIN_PROTECTED` | MCP1825S-3302E pin 1 `VIN` | Series reverse-polarity protection |
| MCP1825S-3302E pin 3 | `3V3` | uEC3 `3V3`, MPU-6050 `VCC` | `Cout >= 1 uF` ceramic to GND near the pin |
| `3x AA holder (-)` | `GND` | Common ground bus | LDO pin 2, INA219, uEC3, MPU-6050, and button return |
| MCP1825S-3302E pin 1 | `VIN` | `Cin >= 1 uF` ceramic to GND | Place close to the LDO |

The `1N5819` cathode stripe faces the MCP1825S-3302E `VIN` side. The INA219
is a temporary high-side series meter for the procedure in
[power-budget.md](power-budget.md), not a second power source.

## Sensor Node signal wiring

| uEC3 pin | Signal | Peripheral | Notes |
| --- | --- | --- | --- |
| `3V3` | `3V3` | MPU-6050 `VCC` | Regulated rail from MCP1825S-3302E |
| `GND` | `GND` | MPU-6050 `GND` | Common ground bus |
| `GPIO8` | I2C `SDA` | MPU-6050 `SDA` | Firmware `kI2cSdaPin`; 400 kHz |
| `GPIO9` | I2C `SCL` | MPU-6050 `SCL` | Firmware `kI2cSclPin`; SCL recovery at boot |
| `GPIO10` | `BTN` | Tactile button to `GND` | Firmware `kCalibrateButtonPin`; internal pull-up; triggers Startup Calibration |
| `GPIO6` | Status LED | uEC3 onboard LED | Firmware `kStatusLedPin`; not an external LED connection |
| `GPIO7` | Spare | 2.54 mm header | Reserved, not part of the power rail |

The MPU-6050/GY-521's onboard I2C pull-ups are tied to its supply. Do not add
a second pull-up rail without checking the resulting voltage and resistance.

## USB-C and back-feed checks

Perform these checks with the board unpowered, the battery switch **OFF**, and
USB-C disconnected. Record the meter, range, and observed value in the bench
notes. The status is intentionally left open until a person performs them.

| Check | Procedure | Pass condition | Status |
| --- | --- | --- | --- |
| Continuity: `3V3` to `GND` | Resistance/continuity mode across the uEC3 rails | No dead short; record the observed resistance | Not run |
| `3V3` to `5V` | Diode/ohms check in both polarities | No unexpected low-resistance path; record both directions | Not run |
| `3V3` to `VBUS` | Diode/ohms check in both polarities | No unexpected low-resistance path; record both directions | Not run |
| Powered isolation | With battery rail active, USB-C absent, check `5V`/`VBUS`; then power USB-C with battery OFF | No battery-to-USB back-feed; record the observed voltages | Not run |

Do not connect USB-C and the 3x AA pack simultaneously until these checks have
been completed and show isolation. Keep the battery switch OFF while flashing
over USB-C. A continuity or diode symbol in the SVG is not evidence that the
physical check passed.
