# Project Ray — Sensor Node enclosure (build123d)

Three printed parts, all driven by one kernel-free layout module (`src/layout.py`):

| Part | File | Print |
| --- | --- | --- |
| Tub (electronics bay + 3×AA holder bay) | `out/tub.step`, `out/tub.stl` | bottom down, no supports |
| Electronics lid | `out/lid.step`, `out/lid.stl` (already flipped) | top face down, no supports |
| Button plunger | `out/plunger.step`, `out/plunger.stl` | flange down |
| Assembly with stand-ins | `out/sensor_node_assembly.step` | reference only |

Envelope 139.6 × 55.6 × 24 mm: a 24 mm electronics section and a 20.5 mm battery section. The µEC3 is modelled
from the vendor photos (27.9 × 24.6 mm, off-centre USB-C; see `docs/research/enclosure-refs/uec3_measured.md`). Frame = **Body Frame**: +X out of the **Front** (USB-C), +Y left, +Z up.
Decisions: ADR-0001 (power), ADR-0003 (µEC3 pocket, **Antenna Keep-out**); spec #14, tickets #15–#18.

## Design language (v2.1)

- **Two zones, one form:** the electronics head stays 24 mm; the battery section steps down to 0.5 mm above the
  holder cover through a 45° ramp, so the cover and switch sit almost flush and the bulk drops.
- **Edges:** R4 plan corners, 0.8 mm chamfers on outer top edges, a 0.5 mm V-groove shadow line at the lid
  parting line to hide FDM tolerance, 0.4 mm elephant-foot chamfer at the bed.
- **Flush fasteners:** M3 pan heads sit in counterbores on pads under the lid — nothing proud of the top.
- **Controls:** the calibrate plunger sits in an 11 mm finger well (1 mm above the well floor, flush with the lid)
  so it is hard to press by accident. A shrouded light port sits over the µEC3's two onboard LEDs, so the
  GPIO6 status LED shows with no extra wiring (fill the port with clear hot glue for a diffuser).
- **USB-C:** the opening passes the plug's overmold (up to 13 × 7.5 mm) through the wall, because the
  receptacle mouth sits 0.3 mm behind the PCB edge; a lid rib backs the receptacle.
- **CMF:** charcoal tub, slate lid, orange plunger (matches the Live Viewer's Front marker).

![Sensor Node](renders/sensor_node_iso.png)

## Build, check, export

```powershell
py -m pytest cad/tests                      # layout rules (no CAD kernel needed)
cad server start
cad run cad/src/assembly.py                 # build + live view link
cad run cad/checks/check_assembly.py        # interference, keep-out, plastic clearance, envelope
cad run cad/checks/check_assembly.py --plant holder-in-keepout   # must FAIL (proves the check works)
cad model dfm <id> --process printing --technology fdm --material pla --build-volume 150x150x150
cad run cad/src/exports.py                  # writes cad/out/*.step|stl
```

Last results: 24 layout tests pass; assembly check PASS (62 solids); FDM check OK for tub, lid (printed
orientation) and plunger, minimum wall 0.8 mm. Remaining warnings: the 9 mm bridge over the USB-C opening
(2 mm deep) and the 1.3 mm hook-tab undercuts; both print without support.

## Before printing: caliper checklist

Edit `src/layout.py` (`HolderSpec`, `Uec3Spec`, `Gy521Spec`, `PerfboardSpec`), rerun the tests and the check.

1. 3×AA holder: length, width, height, which end the leads leave (`leads_exit`), switch protrusion.
2. µEC3: outline (27.9 × 24.6), antenna overhang (5.0), header pins below the PCB (8.5), USB-C offset (1.05) and
   length (7.9), RST/BOOT button height (6.0 assumed), onboard LED positions.
3. GY-521: outline, hole spacing (15.24) and edge offset, header direction (`pins_direction`), silkscreen axes.
4. Perfboard: cut to 12 × 6 holes (30.5 × 15.2 mm); keep the outer corner holes unsoldered (locator shelves).

## Print settings

PLA, 0.4 mm nozzle, 0.2 mm layers, 3 walls, 20 % gyroid. All fits are 0.3 mm per side; walls are 2 mm.

## Assembly order

1. Solder the power perfboard (MCP1825S laid flat, 1N5819, caps). Solder wires straight to the header pins (no Dupont housings).
2. Holder in its bay, cover and switch facing up, on two strips of foam tape. If the leads leave the back, run them along the left channel under the fins and through the bulkhead notch. Then zip-tie them to the anchor.
3. Perfboard onto its corner locators (foam tape underneath).
4. µEC3 into its pocket on a 1 mm foam-tape pad, USB-C against the Front wall.
5. GY-521 onto its posts with 2 × M3 self-tapping screws, silkscreen +X toward the Front, components up.
6. Lid: put the plunger in, then press the switch into its socket (a dab of glue). Optionally fill the light port with clear hot glue. Hook the lid into the Front wall and screw the rear with 2 × M3.

**Rule (ADR-0001):** switch the battery **OFF** before plugging in USB-C.

## Known limitations

- Every size is a listing or datasheet value until measured. The checks prove the design is consistent, not that it fits your parts.
- GPIO6 (status LED) is not broken out on the µEC3, so the lid shows the onboard LEDs through a light port instead of carrying a 5 mm LED.
- RF performance will be accepted only after a physical 5-minute 50 Hz rate log; these checks prove geometry only.
