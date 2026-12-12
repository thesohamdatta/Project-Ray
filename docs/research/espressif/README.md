# Espressif reference pages — enclosure-relevant learnings

Offline copies of Espressif documentation, saved 2026-12-12 to inform the **Sensor Node** enclosure.
The ESP32-C3-DevKitC-02 is *not* our board (we use the µEDesign µEC3), but both carry the same
ESP32-C3-WROOM-02 module, so its drawings show how Espressif itself places that module.

## Files

| File | Source |
| --- | --- |
| `esp32-c3-devkitc-02-user-guide.md` | https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32c3/esp32-c3-devkitc-02/user_guide.html |
| `DevKitC-02_dimensions.pdf`, `DevKitC-02_dimensions.dxf`, `DevKitC-02_dxf_render.png` | https://dl.espressif.com/dl/schematics/DXF_ESP32-C3-DevKitC-02_V1_1_20210121AA.pdf / `.dxf` |
| `DevKitC-02_schematic.pdf` | https://dl.espressif.com/dl/schematics/SCH_ESP32-C3-DEVKITC-02_V1_1_20210126A.pdf |
| `DevKitC-02_pcb_layout.pdf` | https://dl.espressif.com/dl/schematics/PCB_ESP32-C3-DevKitC-02_V1_1_20210121AA.pdf |
| `esp32-c3-devkitc-02-v1-*.png` | DevKitC-02 user-guide images |
| `esp32-c3-hw-guidelines-pcb-layout.md`, `esp32c3-module-*.png` | https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32c3/pcb-layout-design.html |

## Learnings that drive the enclosure

1. **Antenna clearance inside the housing — at least 15 mm in all directions** (ESP32-C3 HW Design
   Guidelines, *General Principles of PCB Layout for Modules*). The clearance figure shows ≥ 15 mm beyond the
   antenna tip and ≥ 15 mm either side of the 6 mm-deep antenna area, free of base-board material.
   The WROOM-02 datasheet §11.2 defers to this guideline.
2. **Antenna outside the base board, feed point at the board edge.** Recommended placements are at a board
   corner/edge with the antenna overhanging. Hollowing out a clearance on all four sides with the module in
   the middle is explicitly *not* recommended. Implication: on our perfboard, the µEC3's antenna must hang
   past the perfboard edge with no perfboard (copper pads) under or beside it.
3. **Espressif's own WROOM-02 board uses the same pattern as the µEC3:** USB connector on one short edge,
   module antenna overhanging the opposite short edge (DevKitC-02: 25.40 × 38.91 mm, header rows 22.86 mm
   apart). So for both boards, *USB access and antenna clearance are on opposite ends* — the enclosure must
   satisfy both at once.
4. **Power inputs are mutually exclusive** (DevKitC-02: USB, 5V pin, or 3V3 pin — one at a time). Consistent
   with ADR-0001 and `docs/hardware/wiring-diagram.md`: the battery switch must be OFF whenever USB-C is
   plugged in. The enclosure should make the switch easy to see/reach next to the USB-C port.
5. **Strapping pins GPIO2, GPIO8, GPIO9** are sampled at power-up/reset (DevKitC-02 header notes). The µEC3
   also has a 10 kΩ pull-up on GPIO9 (BOOT). Relevant to the open pin mismatch between
   `docs/hardware/wiring-diagram.md` and `firmware/include/config.h`.

## µEC3-specific measurements from vendor images (estimates — caliper-verify)

Source: `../enclosure-refs/uec3_hubtronics.pdf` (µEDesign).

- Board 27 × 24 mm (vendor spec); **no mounting holes**; USB-C centred on one 27 mm edge; BOOT/RST
  buttons and the GPIO6 user LED on the USB-C side; WROOM-02 on the underside.
- Antenna overhang past the PCB edge ≈ 4–5 mm (from photo).
- Header rows ≈ **23.6 mm** apart (measured from the vendor render using the 2.54 mm pad pitch). That is
  **not a multiple of 2.54 mm** (9 pitches = 22.86, 9.5 pitches = 24.13), so the µEC3 may not drop straight
  into perfboard without bending pins or using flying leads.
- The WROOM-02 module is 3.2 mm thick (datasheet), thicker than a standard 2.5 mm header spacer.
