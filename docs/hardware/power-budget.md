# Sensor Node Power Rail & INA219 Budget

Status: the rail calculations and bench procedure are implemented. The
continuity/diode checks and INA219 readings are **not measured in this
workspace**. Blank values in `ina219-measurements.csv` are deliberate and must
not be replaced with estimates.

## Rail topology

The battery-side high-side current path is:

```text
3x AA holder (+)
  -> built-in switch (SW_OUT)
  -> INA219 VIN+ (bench meter, optional during normal operation)
  -> INA219 VIN-
  -> 1N5819 anode
  -> 1N5819 cathode
  -> MCP1825S-3302E pin 1 VIN
  -> pin 3 VOUT = 3V3
```

The `3x AA` holder negative terminal, MCP1825S-3302E pin 2, INA219 ground,
uEC3 GND, MPU-6050 GND, and button return share the common `GND` bus. Place a
ceramic `Cin >= 1 uF` from LDO VIN to GND and `Cout >= 1 uF` from 3V3 to GND,
close to the MCP1825S pins. Remove the INA219 from the series path after the
bench run, or leave its low-resistance shunt installed only if its ratings and
connections have been checked.

## Design calculations from ADR-0001

These are design values, not observations from the Sensor Node:

| Quantity | Calculation | Design value |
| --- | --- | ---: |
| Fresh pack | `3 x 1.50 V` | `4.50 V` |
| Regulation floor | `3.30 + 0.21 dropout + 0.33 diode` | `3.84 V` |
| Minimum operating pack | `3.00 ESP32 minimum + 0.21 + 0.33` | `3.54 V` |
| End-of-life cell assumption | `3 x 1.00 V` | `3.00 V` |
| Streaming runtime estimate | `2000 mAh / 38 mA` | `52.6 h` |

At a loaded pack voltage below `3.84 V`, the LDO is expected to leave strict
3.3 V regulation. The `3.54 V` value is only the design threshold for reaching
the ESP32-C3 minimum after the diode and typical dropout; actual runtime is
affected by cell chemistry, temperature, pulse load, regulator tolerance, and
the current-dependent dropout. A battery-life claim must therefore use the
measured current and loaded pack-voltage trend from the bench run.

The calculation and evidence state can be checked with:

```powershell
py docs/hardware/validate_power_design.py
```

The default command passes the design check while reporting the missing
physical evidence. Use `--require-measurements` as the acceptance gate after
the CSV has been filled with real readings:

```powershell
py docs/hardware/validate_power_design.py --require-measurements
```

## INA219 bench procedure

1. Keep USB-C disconnected and switch the battery holder OFF. Complete the
   continuity/diode checklist in [wiring-diagram.md](wiring-diagram.md).
2. Insert the INA219 high-side path between `SW_OUT` and the `1N5819` anode;
   connect `VIN+` toward the switch and `VIN-` toward the diode. Connect the
   INA219 ground to the common `GND` bus. Do not feed the Sensor Node from the
   INA219's auxiliary connector.
3. Record the loaded 3x AA pack voltage before each state and confirm the LDO
   output is within the expected range before recording current. Use the same
   meter configuration and wiring for all three states.
4. Record the INA219 average current and bus voltage in
   `ina219-measurements.csv`. The three required states are:

   - **Startup Calibration:** capture the stationary 1–2 second boot routine.
   - **BLE Advertising:** wait for advertising with no connected Live Viewer.
   - **50 Hz Streaming:** maintain a connected 50 Hz Orientation Packet capture
     for at least 60 seconds.

5. Calculate `power_mW = current_mA * bus_voltage_V`. If the value is entered
   in the CSV, the validator checks it against the two observations. Keep
   current readings, loaded pack voltage, and runtime notes together so AA
   discharge sag is not hidden by the nominal `4.5 V` label.

The repository currently contains the required rows with blank observations.
That is an explicit **Blocked: physical measurement unavailable** status, not a
measurement result.
