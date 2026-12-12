# Codebase polish before submission

Verdict: **do not restructure before submitting.** The codebase is already
mostly deep — a small Interface in front of a large Implementation, with
tests crossing that Interface. The changes below are ranked by Leverage and
Locality. Only item 1 was applied now; the rest are recorded so the
restructure happens after submission, not during it.

## 1. Applied before submission (verified)

| Change | Why |
| --- | --- |
| `viewer/src/project_ray_viewer/ble_bridge.py` — BLE notification handler now uses `capture.make_notification_handler` instead of a second inline decode-and-queue copy | One tested Seam, not two. The inline copy duplicated timestamping, decoding, and `call_soon_threadsafe` delivery already owned by `viewer/src/project_ray_viewer/capture.py:26`. Deletion test: deleting the inline copy removed ~8 lines and no behaviour. |
| `firmware/nano-bench/HANDOFF.md:15` and `docs/research/qwr-prototype-research.md:3` — absolute Windows workspace paths replaced with relative links | Leak fix only; no behaviour. See the leak check in section 3. |

Verified after the change: `viewer` pytest 12 passed, `node --test
web/transform.test.mjs` 9 passed.

## 2. Already deep — leave alone

| Module | Interface a caller must learn | Why it earns its keep (deletion test) |
| --- | --- | --- |
| `firmware/lib/project_ray/orientation_engine.*` | `startCalibration()`, `update(sample)`, `state()` | Fusion bias, gravity alignment, and calibration gating sit behind 3 calls. Deleting it puts Fusion setup into `firmware/src/main.cpp` and every test. |
| `firmware/lib/project_ray/orientation_packet.*`, `mpu6050_parser.*`, `status_logic.*` | `packOrientationPacket(...)`, `parseMpu6050Burst(...)`, `ButtonDebouncer` | Pure, hardware-free; native tests cross only this Interface. This is the test surface working as intended. |
| `viewer/src/project_ray_viewer/capture.py` | `run_capture(source, sinks)`, `PacketSource`, `PacketSink` | Queue ordering, draining, and consumer cleanup behind one call. Two Adapters already exist at each side (mock/BLE sources; CSV/WebSocket sinks), so the Seam is real, not hypothetical. |
| `viewer/src/project_ray_viewer/packet.py` | `unpack_orientation_packet(...)`, `quaternion_to_euler_deg(...)` | 17-byte layout and Q14 scaling in one place on the Python side. |
| `viewer/src/project_ray_viewer/metrics.py` | `load_csv_rows(...)`, `compute_rate_metrics(...)`, `compute_drift_metrics(...)` | Rate/drop statistics and yaw unwrapping behind 3 calls; `analyze.py` is then a legitimately thin CLI Adapter (formatting only) — do not merge it into `metrics.py`. |
| `viewer/web/transform.js` | `zupToThreeQuaternion(...)`, `quaternionToEulerDeg(...)`, `parseOrientationPacketJson(...)` | Pure functions, tested without a DOM. `viewer.js` stays a rendering Adapter over them. |
| `cad/src/layout.py` | `compute_layout(parts, rules)` → `Layout` with `violations` | 17 layout rules behind one call (`cad/tests/test_layout.py`, 17 tests). Large Implementation, small Interface: deep by the deletion test, even though the file is 643 lines. |
| `cad/src/assembly.py` | `sensor_node_parts()`, `assembly()` | Shallow but justified: it is a composition root. A pass-through Adapter here is correct; deepening it would add Interface without behaviour. |
| `firmware/src/` (`ble_link`, `imu_sensor`, `status_io`, `main.cpp`) | Hardware Adapters over the pure `firmware/lib/project_ray` Modules | Correct placement: everything that touches a pin is an Adapter; everything testable is behind it. |

## 3. Personal-information leak check (pre-submission)

Scanned: all 137 tracked files (text, STEP headers, PDF metadata, PNG text
chunks) plus full git history (`git log --all -p`), for email addresses,
phone numbers, URLs, secrets/tokens, and absolute local paths.

**Fixed now**

- `firmware/nano-bench/HANDOFF.md:15` — contained an absolute Windows path
  under the user's profile folder (full name + folder layout). Replaced.
- `docs/research/qwr-prototype-research.md:3` — two absolute file-URI links
  with the same path. Replaced with relative links.

**Not found in tracked files**

- No phone numbers (Indian-format and spaced variants scanned; the only
  10-digit-looking strings are float coordinates inside `cad/out/*.step`).
- No passwords, tokens, or keys. No personal website, portfolio, or social
  links. IPs are only `127.0.0.1` (`viewer/src/project_ray_viewer/ble_bridge.py:125`).
- URLs are vendor/official documentation and library references only
  (Espressif, TDK InvenSense, Arduino, PlatformIO, Three.js CDN), plus
  `localhost:8000` / `ws://localhost:8765`.
- `cad/out/*.step` headers say `Author` / `Open CASCADE` — no personal
  author. PNG metadata names software only (Matplotlib, Inkscape). PDF
  authors named are third-party document authors (vendor datasheets), not
  the submitter.

**Remaining exposure — git metadata, not files**

- Commit authors are a personal Gmail address (from the global git config,
  under a `…07396` handle) on most commits, and a GitHub noreply address
  (`…+thesohamdatta@users.noreply.github.com`) on older ones — that one is
  safe by design. The GitHub repo
  `thesohamdatta/Project-Ray` is currently **private**, so this email is
  visible only to people given repo access. It becomes public information
  if the repo is made public or if `.git/` is included in a zip.
- One address in current files is public vendor mail, not personal:
  `sales@espressif.com` in the copied Espressif guide
  (`docs/research/espressif/esp32-c3-devkitc-02-user-guide.md:497`).
  History also contained `business@uizze.com` (a removed skill file) —
  third-party, removed at HEAD.
- Names that remain are submission-intended: first name in
  `docs/submission/email-draft.md:20` and `test.md:1` ("Hi Soham"), and the
  GitHub handle `thesohamdatta` in `docs/submission/how-i-work.md:25`.

**Submission hygiene (do this, do not rewrite history now)**

- Submit the private repo link, or a `git archive` of tracked files.
  Do **not** zip the whole folder: that would include `.git/` (the email
  above), `.scratch/`, `firmware/.pio/` (1,153 build files), and
  `viewer/logs/`. All are git-ignored and were separately scanned —
  no email/phone/path in `.scratch` or `viewer/logs` text.
- Rewriting commit authors with a history filter is possible but churns
  every hash before submission; only do it if the repo will be made public.

## 4. Post-submission deepening candidates (ranked)

Do these after submitting, one at a time, tests crossing the same Interface:

1. **CSV Seam duplication — medium Leverage, low risk.**
   `viewer/src/project_ray_viewer/csv_logger.py:6` owns `CSV_HEADER`, but
   `metrics.load_csv_rows` re-derives columns by name and
   `CsvPacketRow` (`metrics.py:10`) re-declares the same `q0..q3` fields as
   `OrientationPacket`. Locality suffers: renaming a column means editing
   two Modules. Post-submission: one Module owning write + load behind
   `write(...)` / `load(...)`, returning `OrientationPacket` rows.
2. **Euler convention in three Implementations — Medium Leverage.**
   `packet.py:49`, `viewer/web/transform.js:44`, and the firmware
   `OrientationEngine` all implement quaternion→Euler. Cross-language
   duplication cannot be deleted, but Locality can improve with one shared
   set of golden test vectors (known quaternions → known degrees) consumed
   by both the Python and JS tests, so a convention change fails in one
   place per language instead of drifting silently.
3. **Two mock Adapters diverge — low Leverage, document or converge later.**
   `ble_bridge._produce_mock_packets` (sine roll only, `status=0x03`) and
   `transform.js:91` `generateMockOrientationPacket` (8 s roll/pitch/yaw
   cycle, `status=1`) sit at the same Seam with different behaviour. Both
   are used (`--mock` bridge vs browser `?mock=1`), so keep both, but label
   them clearly; converging them is optional polish, not a fix.
4. **`cad/src/layout.py` internal split — low Leverage, safe later.**
   Specs (`Parts`, `Rules`, …), rule checks, and `compute_layout` share one
   643-line file. Tests already cross only `compute_layout`, so splitting
   the Implementation into internal spec/rule Modules behind the same
   Interface is safe post-submission — and purely cosmetic before it.
5. **`viewer/web/viewer.js` transport + rendering in one file — only if a
   third transport appears.** `applyOrientationPacket` (`viewer.js:158`) is
   already a natural Seam: WebSocket (`viewer.js:177`) and the mock loop
   (`viewer.js:238`) are its two Adapters. That is enough to justify the
   Seam as-is. Extracting it now would be a hypothetical Seam with no new
   Leverage; revisit only if another source (e.g. Web Bluetooth) is added.

## 5. Explicitly not doing before submission

- No history rewrite, no module moves, no file renames. Every restructure
  above changes diffs that an evaluator reads as churn; the current layout
  already presents the deep Modules first (`firmware/lib/project_ray`,
  `capture.py`, `packet.py`, `metrics.py`, `transform.js`, `layout.py`)
  and the Adapters second (`firmware/src`, `ble_bridge.py`, `viewer.js`,
  `assembly.py`). That ordering is the design story of the submission.
