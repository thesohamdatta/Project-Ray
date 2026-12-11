# Project Ray — 3D-Printable Enclosure (CadQuery)

Parameterized 2-piece stacked enclosure for the **Sensor Node**:
- **Bottom Bay (`bottom_bay.step`):** Houses the 3× AA battery holder with slide-switch cutout.
- **Top Lid (`top_lid.step`):** Houses the perfboard (`µEC3`, `MPU-6050`, `MCP1825S-3302E`, `1N5819`) with cutouts for USB-C, tactile calibration button, and 5 mm status LED.

## Verify Dimensions & Export `.step`

```powershell
py -m pytest cad/tests/test_dimensions.py
```

With `cadquery` installed (e.g. `pip install cadquery`):

```powershell
py cad/enclosure.py --out cad/out
```

## Recommended FDM Print Settings

- **Material:** PLA or PETG
- **Layer height:** 0.20 mm
- **Infill:** 20% gyroid or grid
- **Orientation:** Print both pieces open-side up (flat face on build plate) for minimal/no supports.
- **Before printing:** Measure your physical 3× AA holder, perfboard, and USB-C offset with calipers and update `cad/dimensions.py`.
