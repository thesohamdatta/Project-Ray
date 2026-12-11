# Evaluator evidence checklist

## Required package

- [ ] GitHub repository link with root README and viewer README.
- [ ] `docs/hardware/wiring-diagram.svg` and `docs/hardware/wiring-diagram.md`.
- [ ] `cad/out/sensor_node_assembly.step` plus the individual STEP/STL exports.
- [ ] Photos of the assembled prototype, if available; otherwise state that physical assembly was not completed.
- [ ] `software-engineering-report.md` exported or submitted as the two-page report.
- [ ] `video-script.md` used to record a video of at most three minutes.
- [ ] Complete Gemini and OpenAI Codex session logs exported or screen-recorded unchanged.
- [ ] `how-i-work.md` completed with the exact tools actually used.

## Truth labels to say aloud

- `Verified`: tests, source modules, and CAD exports.
- `Software-only`: mock bridge and synthetic viewer motion.
- `Designed`: wiring and power-budget design.
- `Blocked`: physical gyro, live BLE, physical rate/drift, INA219 measurements.

## Final checks

- [ ] Run viewer Python tests.
- [ ] Run viewer web transform tests.
- [ ] Run firmware native tests if PlatformIO is available.
- [ ] Open the mock viewer before recording.
- [ ] Confirm the recording does not imply mock data came from the board.
- [ ] Attach the diagnosis and email draft.
