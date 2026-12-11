# Use MCP1825S-3302E with 1N5819 for 3x AA Battery Power

We will power the Sensor Node from the 3x AA holder through its switch, a series `1N5819` Schottky diode for reverse-polarity protection, and the `MCP1825S-3302E` 3.3 V LDO regulator (with >= 1 uF ceramic decoupling).

## Considered Options

- **AMS1117-3.3 / LM7805**: Rejected. `AMS1117-3.3` has ~1.1 V dropout (browns out when 3x AA cells sag below ~4.4 V) and 5–10 mA quiescent current; `LM7805` outputs 5 V with ~2 V dropout.
- **AP7381-33**: Rejected. Rated at 150 mA max with ~1.0 V dropout, whereas ESP32-C3 BLE TX peaks reach 170–340 mA.
- **ME6211C33**: Electrically viable (~100–300 mV dropout, ~40–50 uA quiescent), but SOT-23-5 SMD package slows down breadboard/perfboard assembly under a 48-hour deadline.

## Consequences

- Full 3.3 V regulation holds down to ~3.83 V pack voltage (~1.28 V/cell) and tracks gracefully down to ESP32-C3's 3.0 V minimum (~3.53 V pack).
- USB-C must not be connected simultaneously with battery power on the `3V3` rail unless multimeter checks confirm no back-feed into the external LDO or USB `VBUS`.
