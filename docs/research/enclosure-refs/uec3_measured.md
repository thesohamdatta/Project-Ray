# µEC3 measurements from the vendor photos

Source: the two product photos of the µEDesign µEC3 the user confirmed as their exact board
(front with USB-C/buttons, back with the WROOM-02), plus the ESP32-C3-WROOM-02 datasheet v1.7.
Scale: the 2.54 mm header pitch on the front photo (9 pins → 29.45 px/mm). These are **photo
measurements, ±0.3 mm**: caliper-verify before printing. They feed `Uec3Spec` in `cad/src/layout.py`.

![front photo with a 2 mm grid](uec3_front_measured.png)

Grid: horizontal lines are mm back from the USB-C edge; vertical lines are mm from the board
centreline (right = +Y in the Body Frame, the 3v3/G/4/5/7/5V/G/9/8 pin column).

| Feature | Value | Note |
| --- | --- | --- |
| PCB outline | 27.9 × 24.6 mm | vendor text rounds to 27 × 24 |
| Header rows | 23.7 mm apart, 9 pins each, first pin 1.66 mm from the antenna edge | off the 2.54 mm grid; pins point down |
| USB-C receptacle | shell 9.3 wide × ~7.9 long, mouth 0.3 mm behind the PCB edge | centre **1.05 mm off the centreline toward +Y** |
| USB-C locating pegs | ~5.9 mm apart, ~7.1 mm from the USB-C edge | poke through the PCB underside (back photo) |
| WROOM-02 antenna | overhangs the rear PCB edge by 5.0 mm, centred | datasheet: antenna area 6 mm of bare 0.8 mm module PCB |
| WROOM-02 shield | 15.7 × 12.37 × 2.4 mm, 0.71 mm from the module's front edge | datasheet Figure 10-1 |
| RST button | centre 22.2 mm from the USB-C edge, 2.6 mm toward −Y, body 4.9 mm | height unknown: 6.0 mm assumed |
| BOOT button | centre 16.5 mm from the USB-C edge, 2.6 mm toward −Y | BOOT = GPIO9 = I2C SCL: stays covered |
| Onboard LEDs | 16.6 mm and 16.7 mm from the USB-C edge, 2.8 and 5.1 mm toward +Y | power LED + GPIO6 user LED (which is which: check on the bench) |
| LDO (SOT-23-5) | ~21.9 mm from the USB-C edge, 5.1 mm toward +Y | |

## Not the µEC3

`esp32-c3-wroom02-development-board-main.zip` (KiCad project "esp32-c3-mini", MIT, Srushti D) is a
different ESP32-C3-WROOM-02 board: 30.58 × 35.83 mm outline, 2 × 8-pin headers 25.0 mm apart, module on
the top side, side-actuated B3U buttons, a USB-UART IC and a crystal. None of its dimensions are used here.
