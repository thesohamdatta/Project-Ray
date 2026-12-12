export type LessonVisualKind =
  | 'power-flow'
  | 'i2c-timing'
  | 'quaternion-3d'
  | 'ble-mtu'
  | 'fdm-cutaway';

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[]; // Option 0 is canonical correct; UI shuffles at render time (#335 fix)
  correctIndex: number;
  explanation: string;
}

export interface TeachLesson {
  id: string;
  number: string;
  title: string;
  zpdLevel: string;
  durationMin: number;
  tangibleWin: string;
  visualKind: LessonVisualKind;
  prerequisites: string[];
  summary: string;
  keyConcepts: Array<{ heading: string; body: string; citationLabel: string; citationUrl: string }>;
  primarySource: { title: string; whyRead: string; url: string };
  quiz: QuizQuestion[];
}

export interface LearningRecordEntry {
  lessonId: string;
  lessonTitle: string;
  completedAt: string;
  score: number;
  total: number;
  adrNote: string;
}

export const TEACH_MISSION_MD = `# MISSION.md — QWR Motion Sensor Prototype Mastery

## Why I Am Learning This
Pass the **QWR 48-hour technical test** and **30-minute live engineering defence** by building, measuring, documenting, and being able to modify live on call a battery-powered ESP32-C3 + MPU-6050 50 Hz Bluetooth LE motion-tracking prototype.

## Concrete Exit Criteria
1. Explain every electrical decision (3×AA alkaline voltage sag, 1N5819 Schottky drop, LDO dropout, non-strapping GPIO4/GPIO5 I²C) without guessing.
2. Modify firmware filters (Madgwick \`beta\`, startup bias calibration, BLE connection interval) live under time pressure.
3. Explain quaternion orientation vs. Euler gimbal lock and why 6-axis yaw drifts (~3.3°/10 min) without a magnetometer.
4. Adjust parametric enclosure wall thicknesses and FDM clearances for real-world 3D printing.
`;

export const TEACH_NOTES_MD = `# NOTES.md — Teaching Preferences & Prior Baseline

- **Learning Style**: Visual-first with live interactive animations, 3D spatial models, and real hardware timing diagrams before formulas.
- **Anti-Pattern Guardrails**: Always shuffle quiz options at render time (never lock correct answers to slot A). Never skip primary-source citations.
- **Difficulty Mode**: Start with physical intuition, then drill with edge-case failure scenarios likely to appear in the 30-minute live defence.
`;

export const TEACH_RESOURCES_MD = `# RESOURCES.md — Vetted Knowledge & Wisdom Sources

## Knowledge (Primary Specs, Papers & Textbooks)
1. **Espressif ESP32-C3-WROOM-02 Datasheet** — Exact module footprint (18×20×3.2 mm), RF TX/RX currents, and 3.0–3.6V supply limits.  
   https://www.espressif.com/sites/default/files/documentation/esp32-c3-wroom-02_datasheet_en.pdf
2. **TDK InvenSense MPU-6050 Product Specification (Rev 3.4) & Register Map (RM-MPU-6000A-00)** — Register addresses, DLPF bandwidths, and gyro/accel current draw.  
   https://invensense.tdk.com/wp-content/uploads/2015/02/MPU-6050-Datasheet1.pdf
3. **Energizer E91 (AA Alkaline) Datasheet** — Sloped discharge curve from 1.6V down to 0.8V/cell and internal resistance derating.  
   https://data.energizer.com/pdfs/e91.pdf
4. **Texas Instruments Application Note SLVA139** — *Reverse Current/Battery Protection Circuits* (Schottky vs. P-MOSFET drop trade-offs).  
   https://www.ti.com/lit/an/slva139/slva139.pdf
5. **Sebastian O. H. Madgwick (2010)** — *An efficient orientation filter for inertial and inertial/magnetic sensor arrays*.  
   https://github.com/tuupola/madgwick-backup
6. **Joan Solà (arXiv:1711.02508)** — *Quaternion kinematics for the error-state Kalman filter*.  
   https://arxiv.org/pdf/1711.02508
7. **Prusa Research & Protolabs FDM Design Guides** — Nozzle-multiple wall thickness, 0.3–0.4 mm sliding clearances, and XY snap-fit orientation.  
   https://help.prusa3d.com/article/design-rules-for-3d-printing_171261

## Wisdom (Practitioner Communities & Peer Judgment)
- **Espressif ESP32 Forum (esp32.com)** & **r/esp32** — Real-world strapping pin gotchas on ESP32-C3 SuperMini / µEC3 boards and BLE coexistence edge cases.
- **NimBLE-Arduino GitHub Discussions (\`h2zero/NimBLE-Arduino\`)** — Tuning connection intervals for deterministic 50 Hz notifications on iOS/Android/Chromium.
- **Prusa / Voron / r/3Dprinting Engineering Threads** — Practical tolerances for press-fit M2.5 bosses, PLA creep vs. PETG resilience, and bridged cutouts.
`;

export const TEACH_LESSONS: TeachLesson[] = [
  {
    id: 'lesson-01',
    number: '01',
    title: 'Power Path, Voltage Sag & ESP32-C3 Strapping Pins',
    zpdLevel: 'Foundation · Hardware Safety',
    durationMin: 12,
    tangibleWin: 'Trace safe battery protection, calculate brownout voltage under load, and avoid ESP32-C3 boot-lockup pins.',
    visualKind: 'power-flow',
    prerequisites: [],
    summary:
      'Alkaline AA cells do not hold a flat 4.5V. As they discharge from 4.82V toward 3.0V, every millivolt lost across your protection diode and LDO directly determines whether the ESP32-C3 keeps streaming or browns out prematurely.',
    keyConcepts: [
      {
        heading: 'Reverse-Polarity Protection Trade-Off',
        body: 'A series 1N5819 Schottky diode blocks reverse current if AA cells are inserted backwards, sacrificing ~0.34V forward drop at 50 mA (compared to ~0.75V for a standard 1N4007 silicon diode).',
        citationLabel: 'TI SLVA139 App Note',
        citationUrl: 'https://www.ti.com/lit/an/slva139/slva139.pdf',
      },
      {
        heading: 'Alkaline Sag vs. LDO Dropout Cutoff',
        body: 'With ESP32-C3 needing ≥3.00V, a 0.28V LDO dropout plus 0.34V Schottky drop puts pack brownout at 3.62V (~78% of alkaline capacity usable). Using a 1.0V-dropout AMS1117 would cut runtime to ~10%!',
        citationLabel: 'Energizer E91 Datasheet',
        citationUrl: 'https://data.energizer.com/pdfs/e91.pdf',
      },
      {
        heading: 'Strapping Pin Trap (GPIO8 & GPIO9)',
        body: 'On the µEC3, GPIO8 drives the onboard LED and GPIO9 is tied to the BOOT button. Putting external I²C pull-ups on GPIO9 can hold it LOW or disturb boot strapping; routing SDA/SCL to GPIO4 and GPIO5 eliminates this failure mode.',
        citationLabel: 'ESP32-C3 Datasheet',
        citationUrl: 'https://www.espressif.com/sites/default/files/documentation/esp32-c3-wroom-02_datasheet_en.pdf',
      },
    ],
    primarySource: {
      title: 'TI SLVA139 — Reverse Current/Battery Protection Circuits',
      whyRead: 'Read Sections 1–3 to compare Schottky diode drop vs. P-channel MOSFET reverse protection if asked to lower power loss during the live defence.',
      url: 'https://www.ti.com/lit/an/slva139/slva139.pdf',
    },
    quiz: [
      {
        id: 'q1-1',
        prompt: 'Why is a 1N5819 Schottky diode preferred over a 1N4007 diode on a 3×AA alkaline pack?',
        options: [
          'Lower 0.34V forward drop preserves usable battery voltage margin',
          'Higher 0.85V forward drop filters out switching regulator noise',
          'Built-in current limiting restricts BLE transmit spikes to 20 mA',
          'Bidirectional breakdown prevents overcharging alkaline cells via USB',
        ],
        correctIndex: 0,
        explanation: 'Schottky diodes have roughly half the forward voltage drop (~0.34V vs ~0.75V), saving ~0.4V of alkaline headroom before LDO dropout.',
      },
      {
        id: 'q1-2',
        prompt: 'What happens if you wire the GY-521 I²C lines to GPIO9 on the µEC3 without accounting for strapping?',
        options: [
          'Pulling GPIO9 LOW during reset forces Serial Download mode',
          'Internal pull-downs double the 400 kHz I²C clock frequency',
          'Hardware USB-C enumeration disables the 3.3V onboard regulator',
          'ESP32-C3 swaps the SPI flash pins to UART0 automatically',
        ],
        correctIndex: 0,
        explanation: 'GPIO9 is the ESP32-C3 BOOT strapping pin; pulling it LOW at reset prevents normal firmware execution.',
      },
      {
        id: 'q1-3',
        prompt: 'If the pack cutoff rises from 3.62V to 4.34V (due to a high-dropout AMS1117 LDO), what happens to battery life?',
        options: [
          'Most alkaline capacity remains stranded below cutoff voltage',
          'Alkaline cells recharge their internal impedance between BLE bursts',
          'MPU-6050 doubles its sampling frequency to compensate for sag',
          'Schottky forward drop reverses polarity to boost rail voltage',
        ],
        correctIndex: 0,
        explanation: 'Alkaline cells spend most of their discharge curve between 4.1V and 3.3V; a 4.34V brownout wastes ~85–90% of the energy in the cells.',
      },
    ],
  },
  {
    id: 'lesson-02',
    number: '02',
    title: 'MPU-6050 I²C Registers, DLPF & 100 Hz Burst Sampling',
    zpdLevel: 'Core Sensor · Bus Timing',
    durationMin: 12,
    tangibleWin: 'Configure MPU-6050 registers for clean 100 Hz sampling without vibration aliasing or I²C bus stalls.',
    visualKind: 'i2c-timing',
    prerequisites: ['lesson-01'],
    summary:
      'Reading an IMU reliably at 50–100 Hz means reading all 14 accelerometer + temp + gyroscope bytes in a single atomic I²C burst while enabling the hardware Digital Low-Pass Filter (DLPF) to prevent high-frequency vibration from aliasing into orientation drift.',
    keyConcepts: [
      {
        heading: 'Clock Source & DLPF_CFG = 3 (44 Hz)',
        body: 'Setting PWR_MGMT_1 (0x6B) = 0x01 switches the clock to the X-axis gyro PLL for stability. Setting CONFIG (0x1A) = 0x03 drops internal gyro rate from 8 kHz to 1 kHz with a 44 Hz low-pass filter, then SMPLRT_DIV = 9 yields exact 100 Hz.',
        citationLabel: 'MPU-6050 Register Map',
        citationUrl: 'https://invensense.tdk.com/wp-content/uploads/2015/02/MPU-6050-Datasheet1.pdf',
      },
      {
        heading: '400 kHz Atomic 14-Byte Burst Read',
        body: 'Starting at ACCEL_XOUT_H (0x3B) and requesting 14 consecutive bytes ensures accel and gyro come from the exact same internal sample snapshot, taking only ~0.35 ms on a 400 kHz I²C bus.',
        citationLabel: 'MPU-6050 Product Spec',
        citationUrl: 'https://invensense.tdk.com/wp-content/uploads/2015/02/MPU-6050-Datasheet1.pdf',
      },
      {
        heading: 'Why 100 Hz Internal Fusion for 50 Hz BLE?',
        body: 'Integrating gyro rates at 100 Hz (10 ms Δt) halves numerical integration discretization error during snappy wrist twists before downsampling to 50 Hz for Bluetooth transmission.',
        citationLabel: 'Madgwick 2010 Paper',
        citationUrl: 'https://github.com/tuupola/madgwick-backup',
      },
    ],
    primarySource: {
      title: 'MPU-6000 / MPU-6050 Register Map (RM-MPU-6000A-00, Registers 0x19–0x1C & 0x6B)',
      whyRead: 'Verify exact bit masks for DLPF_CFG, FS_SEL (±500 °/s), and AFS_SEL (±4g) so you can alter ranges live on call.',
      url: 'https://invensense.tdk.com/wp-content/uploads/2015/02/MPU-6050-Datasheet1.pdf',
    },
    quiz: [
      {
        id: 'q2-1',
        prompt: 'Why should all 14 sensor bytes (0x3B–0x48) be read in one continuous I²C burst?',
        options: [
          'Guarantees accel and gyro values belong to the same sample instant',
          'Doubles the I²C pull-up resistor strength during clock stretching',
          'Automatically zeros gyroscope thermal bias inside the ADC buffer',
          'Bypasses the onboard 3.3V LDO quiescent current draw completely',
        ],
        correctIndex: 0,
        explanation: 'A single burst read latches the sensor output registers together so accelerometer and gyroscope vectors are time-synchronized.',
      },
      {
        id: 'q2-2',
        prompt: 'With DLPF_CFG = 3 (1 kHz base rate) and SMPLRT_DIV = 9, what is the MPU-6050 sample rate?',
        options: [
          '100 Hz because 1000 Hz divided by (1 + 9) equals 100 Hz',
          '111 Hz because 1000 Hz divided by 9 rounds up internally',
          '800 Hz because DLPF multiplies the internal PLL by eight',
          '50 Hz because two bytes are clocked per rising I²C edge',
        ],
        correctIndex: 0,
        explanation: 'Sample Rate = Gyroscope Output Rate / (1 + SMPLRT_DIV) = 1000 / (1 + 9) = 100 Hz.',
      },
      {
        id: 'q2-3',
        prompt: 'Why enable the 44 Hz hardware DLPF before sampling at 100 Hz?',
        options: [
          'Attenuates high-frequency motor or hand jitter above Nyquist before sampling',
          'Eliminates the need for any startup zero-rate gyroscope calibration',
          'Converts 6-axis raw measurements directly into magnetic north heading',
          'Increases BLE packet MTU size from 23 bytes to 128 bytes',
        ],
        correctIndex: 0,
        explanation: 'Per Nyquist sampling at 100 Hz, signals above 50 Hz would alias back into low frequencies without the 44 Hz DLPF.',
      },
    ],
  },
  {
    id: 'lesson-03',
    number: '03',
    title: 'Quaternions, Gimbal Lock & Madgwick 6-Axis Drift',
    zpdLevel: 'Sensor Fusion · 3D Math',
    durationMin: 15,
    tangibleWin: 'Visualize why Euler angles lock up at 90° pitch, how Madgwick beta fuses gravity, and why 6-axis yaw still walks.',
    visualKind: 'quaternion-3d',
    prerequisites: ['lesson-02'],
    summary:
      'Integrating raw gyroscope velocities drifts continuously; relying solely on accelerometers fails during linear acceleration. Quaternions eliminate 90° Euler gimbal lock while Madgwick gradient descent continuously pulls Pitch and Roll back to Earth gravity.',
    keyConcepts: [
      {
        heading: 'Gimbal Lock vs. Unit Quaternions',
        body: 'At ±90° pitch, Euler roll and yaw axes align and lose a degree of freedom. A normalized 4D quaternion q = [w, x, y, z] represents any 3D orientation smoothly with zero singularities.',
        citationLabel: 'Joan Solà arXiv:1711.02508',
        citationUrl: 'https://arxiv.org/pdf/1711.02508',
      },
      {
        heading: 'How Madgwick Deals with Drift',
        body: 'Gyro integration tracks fast rotations cleanly. In parallel, one gradient-descent step rotates q toward the measured gravity vector weighted by gain beta (0.041)—completely eliminating long-term Roll and Pitch drift.',
        citationLabel: 'Madgwick 2010 Section 3',
        citationUrl: 'https://github.com/tuupola/madgwick-backup',
      },
      {
        heading: 'Why Yaw Still Drifts Without a Magnetometer',
        body: 'Gravity points straight down (parallel to world Z), so rotating around Z leaves the gravity vector unchanged. Without a magnetometer, startup calibration + deadband minimizes yaw walk (~3.3° over 10 min) but cannot eliminate it.',
        citationLabel: 'Three.js Quaternion Docs',
        citationUrl: 'https://threejs.org/docs/#api/en/math/Quaternion',
      },
    ],
    primarySource: {
      title: 'Sebastian Madgwick — An efficient orientation filter (Sections 1–3)',
      whyRead: 'Understand how the beta parameter trades accelerometer dynamic-motion noise against gyro drift correction speed.',
      url: 'https://github.com/tuupola/madgwick-backup',
    },
    quiz: [
      {
        id: 'q3-1',
        prompt: 'Why can Madgwick 6-axis fusion eliminate Roll and Pitch drift completely, yet still accumulate Yaw drift?',
        options: [
          'Gravity is invariant under yaw rotation around the vertical world axis',
          'MPU-6050 Z-axis gyro uses an 8-bit ADC instead of 16-bit resolution',
          'Quaternions only store 3 spatial axes and discard vertical heading',
          'I²C clock stretching slows down yaw register reads during turns',
        ],
        correctIndex: 0,
        explanation: 'Rotating flat on a table (yaw) does not change the gravity vector seen by the accelerometer, so only a magnetometer or external reference can observe yaw.',
      },
      {
        id: 'q3-2',
        prompt: 'What happens if you increase Madgwick beta from 0.041 to 0.80 during rapid shaking?',
        options: [
          'Linear motion acceleration corrupts tilt estimation much more strongly',
          'Gyroscope integration stops completely and BLE rate drops to 10 Hz',
          'Yaw drift reverses direction and locks accurately to true magnetic north',
          'Startup stationary calibration time shortens from 3 seconds to 0.1s',
        ],
        correctIndex: 0,
        explanation: 'Large beta trusts the accelerometer heavily, so dynamic linear accelerations falsely pull the estimated horizon.',
      },
      {
        id: 'q3-3',
        prompt: 'In our 3D viewer, why do we apply the quaternion directly to boardGroup.quaternion instead of Euler angles?',
        options: [
          'Avoids 90-degree gimbal lock and order-dependent Euler angle discontinuities',
          'Reduces WebGL shader compilation time by half on mobile browsers',
          'Automatically converts degrees into millimeter CAD enclosure dimensions',
          'Allows the browser to skip normalizing incoming BLE quaternion bytes',
        ],
        correctIndex: 0,
        explanation: 'Direct quaternion assignment avoids Euler gimbal singularities and matches the firmware’s native state.',
      },
    ],
  },
  {
    id: 'lesson-04',
    number: '04',
    title: 'BLE 5.0 50 Hz Transport & 23-Byte ATT MTU Packing',
    zpdLevel: 'Wireless Protocol · Real-Time',
    durationMin: 11,
    tangibleWin: 'Guarantee jitter-free 50 Hz notifications by fitting every frame inside a single unfragmented BLE packet.',
    visualKind: 'ble-mtu',
    prerequisites: ['lesson-03'],
    summary:
      'Bluetooth Low Energy defaults to a 23-byte ATT payload limit (20 bytes of user data after the 3-byte ATT header). Packing quaternion, Euler, flags, and timestamp into 20 binary bytes guarantees single-packet delivery every 20 ms.',
    keyConcepts: [
      {
        heading: '20-Byte Packed Struct vs. 95-Byte JSON',
        body: 'Sending ASCII JSON takes ~95 bytes, forcing 5 fragmented Link Layer packets or MTU negotiation delays. Scaling int16 quaternions by 10,000 packs 4 quaternion components, 3 Euler angles, flags, seq, and uint32 millis() into exactly 20 bytes.',
        citationLabel: 'Heydon BLE Handbook Ch. 11',
        citationUrl: 'https://github.com/h2zero/NimBLE-Arduino',
      },
      {
        heading: 'Connection Interval (15–20 ms) & Notify',
        body: 'In NimBLE ServerCallbacks, requesting min/max connection intervals of 12–16 (15–20 ms in 1.25 ms units) aligns radio wake events with our 50 Hz (20 ms) sensor loop and uses unacknowledged GATT Notify for minimal airtime.',
        citationLabel: 'NimBLE-Arduino Docs',
        citationUrl: 'https://github.com/h2zero/NimBLE-Arduino',
      },
      {
        heading: 'Receiving-Side Timestamp Proof',
        body: 'Proof of 50 Hz requires recording monotonic host timestamps (performance.now()) as notifications arrive in the browser, measuring mean Δt ≈ 20.0 ms and standard deviation σ across 15,000 samples (5 minutes).',
        citationLabel: 'MDN Web Bluetooth API',
        citationUrl: 'https://developer.mozilla.org/en-US/docs/Web/API/Web_Bluetooth_API',
      },
    ],
    primarySource: {
      title: 'MDN Web Bluetooth API — BluetoothRemoteGATTCharacteristic.startNotifications()',
      whyRead: 'Review the characteristicvaluechanged event lifecycle and how Chromium delivers binary DataView buffers.',
      url: 'https://developer.mozilla.org/en-US/docs/Web/API/BluetoothRemoteGATTCharacteristic/startNotifications',
    },
    quiz: [
      {
        id: 'q4-1',
        prompt: 'Why does our 20-byte binary packet avoid fragmentation even before ATT MTU exchange?',
        options: [
          'Default BLE 23-byte ATT MTU leaves exactly 20 bytes for user payload',
          'ESP32-C3 hardware automatically zips ASCII JSON strings into 20 bytes',
          'Web Bluetooth buffers all packets for 1 second before firing events',
          'NimBLE forces every connected browser into 2M PHY high-speed mode',
        ],
        correctIndex: 0,
        explanation: 'ATT Notify adds a 3-byte header (1-byte opcode + 2-byte handle), leaving 20 bytes of usable payload in the 23-byte default MTU.',
      },
      {
        id: 'q4-2',
        prompt: 'What does updateConnParams(handle, 12, 16, 0, 200) configure in BLE units?',
        options: [
          '15 ms to 20 ms connection interval because each step equals 1.25 ms',
          '12 Hz to 16 Hz sample rate because BLE halves timer ticks internally',
          '120 ms to 160 ms interval because GATT intervals use 10 ms steps',
          '12 dBm to 16 dBm RF output power during continuous sensor bursts',
        ],
        correctIndex: 0,
        explanation: 'BLE connection interval units are 1.25 ms: 12 × 1.25 ms = 15 ms and 16 × 1.25 ms = 20 ms.',
      },
      {
        id: 'q4-3',
        prompt: 'Why measure packet rate on the receiving browser with performance.now() instead of trusting device millis()?',
        options: [
          'Proves true end-to-end wireless delivery rate including radio jitter',
          'Browser performance.now() synchronizes the ESP32-C3 crystal oscillator',
          'Device millis() stops counting whenever NimBLE enters modem-sleep',
          'Web Bluetooth drops sequence numbers larger than 100 automatically',
        ],
        correctIndex: 0,
        explanation: 'The test requires a timestamped log from the receiving side to prove real wireless throughput rather than just MCU loop speed.',
      },
    ],
  },
  {
    id: 'lesson-05',
    number: '05',
    title: 'Parametric 3D Enclosure & FDM Printability Rules',
    zpdLevel: 'Mechanical CAD · Manufacturing',
    durationMin: 12,
    tangibleWin: 'Size FDM walls, 0.4 mm holder clearances, cutouts, and print orientation so the real kit snaps in on the first print.',
    visualKind: 'fdm-cutaway',
    prerequisites: ['lesson-01'],
    summary:
      'A CAD box that looks perfect on screen often fails on a real FDM 3D printer due to nozzle-line quantization, filament swell, and weak Z-axis layer adhesion. Designing around real 0.4 mm nozzle geometry and measured kit dimensions guarantees first-print fit.',
    keyConcepts: [
      {
        heading: 'Nozzle-Multiple Walls & Clearances',
        body: 'With a standard 0.4 mm nozzle, 2.0–2.4 mm walls print as 5–6 solid perimeters with zero air gaps. Adding 0.4 mm clearance per side around the 68.5 × 48.5 × 19.6 mm battery holder prevents interference crushing.',
        citationLabel: 'Prusa FDM Design Rules',
        citationUrl: 'https://help.prusa3d.com/article/design-rules-for-3d-printing_171261',
      },
      {
        heading: 'Service Access Cutouts & Axis Alignment',
        body: 'Keeping the bottom bay open with a perimeter retention lip gives direct access to the battery holder’s sliding cover & screw; the side slot exposes the slide switch, the front window clears the USB-C plug, and the GY-521 sits flat to align sensor axes with the walls.',
        citationLabel: 'Protolabs 3D Guidelines',
        citationUrl: 'https://www.protolabs.com/resources/design-tips/designing-for-3d-printing/',
      },
      {
        heading: 'Anisotropy & Support-Free Orientation',
        body: 'FDM prints are weakest between horizontal Z layers. Cantilever snap arms must print flat in XY (or use M2.5 vertical bosses printed straight up), and printing the split top lid flat avoids overhang supports.',
        citationLabel: 'Protolabs FDM Guide',
        citationUrl: 'https://www.protolabs.com/resources/design-tips/designing-for-3d-printing/',
      },
    ],
    primarySource: {
      title: 'Prusa Research — Design Rules for 3D Printing (Clearances & Tolerances)',
      whyRead: 'Review exact empirical clearances (0.1 mm press, 0.3 mm sliding, 0.4 mm loose) before printing your STEP/STL export.',
      url: 'https://help.prusa3d.com/article/design-rules-for-3d-printing_171261',
    },
    quiz: [
      {
        id: 'q5-1',
        prompt: 'Why should an FDM snap-fit cantilever clip be printed flat on the XY bed rather than standing vertically in Z?',
        options: [
          'Bending stress runs along continuous filament strands rather than Z seams',
          'Vertical Z walls shrink by 25 percent more than horizontal XY layers',
          'Nozzles extrude double wall thickness when moving vertically upward',
          'PLA turns into flexible PETG when cooled against a heated bed',
        ],
        correctIndex: 0,
        explanation: 'Vertical Z-layer boundaries delaminate easily under bending tension; laying clips in XY places stress along continuous extruded lines.',
      },
      {
        id: 'q5-2',
        prompt: 'With a 0.4 mm nozzle, why is a 2.0 mm wall thickness cleaner than 1.75 mm?',
        options: [
          'Divides evenly into 5 solid perimeter lines without thin gap-fill',
          'Reduces overall plastic weight by eliminating bottom infill layers',
          'Allows M2.5 screws to self-tap without needing a corner boss',
          'Prevents the 2.4 GHz BLE PCB antenna from detuning near plastic',
        ],
        correctIndex: 0,
        explanation: 'Walls that are exact multiples of the extrusion width (5 × 0.4 mm = 2.0 mm) slice cleanly into solid perimeters without jittery gap-fill.',
      },
      {
        id: 'q5-3',
        prompt: 'Why mount the GY-521 MPU-6050 flat on an internal horizontal shelf parallel to the case walls?',
        options: [
          'Aligns physical IMU axes with the enclosure so 30° case tilts match 30°',
          'Lets the onboard green LED illuminate the USB-C connector port',
          'Doubles the battery holder clearance without increasing outer height',
          'Shields the accelerometer from Earth gravity during calibration',
        ],
        correctIndex: 0,
        explanation: 'Mechanical alignment between the sensor PCB and enclosure faces ensures physical 30° tilts correspond 1:1 to 30° on-screen rotations.',
      },
    ],
  },
];

export interface ReferenceCheatSheet {
  id: string;
  filename: string;
  title: string;
  subtitle: string;
  rows: Array<{ col1: string; col2: string; col3: string }>;
  headers: [string, string, string];
}

export const TEACH_REFERENCES: ReferenceCheatSheet[] = [
  {
    id: 'mpu-regs',
    filename: 'reference/mpu6050-registers.html',
    title: 'MPU-6050 Register Quick Reference',
    subtitle: 'I²C Address 0x68 (AD0 = GND) · 400 kHz Fast Mode',
    headers: ['Register', 'Value Written', 'Effect'],
    rows: [
      { col1: 'PWR_MGMT_1 (0x6B)', col2: '0x01', col3: 'Wake sensor; use X-gyro PLL clock reference' },
      { col1: 'CONFIG (0x1A)', col2: '0x03', col3: 'DLPF_CFG=3 -> 44 Hz bandwidth, 1 kHz gyro base' },
      { col1: 'SMPLRT_DIV (0x19)', col2: '0x09', col3: '1000 / (1 + 9) = 100 Hz internal sample rate' },
      { col1: 'GYRO_CONFIG (0x1B)', col2: '0x08', col3: 'FS_SEL=1 -> ±500 °/s (65.5 LSB/°/s)' },
      { col1: 'ACCEL_CONFIG (0x1C)', col2: '0x08', col3: 'AFS_SEL=1 -> ±4 g (8192 LSB/g)' },
      { col1: 'ACCEL_XOUT_H (0x3B)', col2: 'Read 14B', col3: 'Burst: Ax, Ay, Az, Temp, Gx, Gy, Gz (big-endian)' },
    ],
  },
  {
    id: 'uec3-pins',
    filename: 'reference/uec3-pinout.html',
    title: 'µEDesign µEC3 Pin & Strapping Map',
    subtitle: 'ESP32-C3-WROOM-02-N4 · 27 × 24 mm · Native USB-C',
    headers: ['Pin', 'Assignment', 'Hardware Note'],
    rows: [
      { col1: '5V / VIN', col2: 'VIN_PROT', col3: 'Fed by 1N5819 cathode (3×AA pack minus 0.34V)' },
      { col1: '3.3V', col2: 'GY-521 VCC', col3: 'Regulated 3.3V rail; keeps I²C pull-ups safe' },
      { col1: 'GPIO4', col2: 'I²C SDA', col3: 'Clean non-strapping GPIO (400 kHz)' },
      { col1: 'GPIO5', col2: 'I²C SCL', col3: 'Clean non-strapping GPIO (400 kHz)' },
      { col1: 'GPIO8', col2: 'Status LED', col3: 'Strapping pin + onboard active-LOW LED' },
      { col1: 'GPIO9', col2: 'BOOT Switch', col3: 'Strapping pin (LOW at reset = USB flash mode)' },
    ],
  },
  {
    id: 'ble-frame',
    filename: 'reference/ble-20byte-frame.html',
    title: '20-Byte BLE Binary Telemetry Frame',
    subtitle: 'Little-Endian Packed Struct · Fits 23-Byte ATT MTU @ 50 Hz',
    headers: ['Byte Offset', 'Type & Scale', 'Field'],
    rows: [
      { col1: '0..3 (4B)', col2: 'uint32_t', col3: 'deviceTimestampMs (millis())' },
      { col1: '4..11 (8B)', col2: 'int16_t × 4 (×10⁴)', col3: 'Quaternion qw, qx, qy, qz' },
      { col1: '12..17 (6B)', col2: 'int16_t × 3 (×10²)', col3: 'Euler roll, pitch, yaw (centi-degrees)' },
      { col1: '18 (1B)', col2: 'uint8_t bitmask', col3: 'bit0 = calibrated, bit1 = calibrating' },
      { col1: '19 (1B)', col2: 'uint8_t', col3: 'Rolling packet sequence counter (0..255)' },
    ],
  },
  {
    id: 'fdm-rules',
    filename: 'reference/fdm-design-rules.html',
    title: 'FDM Enclosure Tolerance Sheet',
    subtitle: '0.4 mm Brass Nozzle · 0.2 mm Layer Height · PLA / PETG',
    headers: ['Feature', 'Dimension', 'Engineering Rule'],
    rows: [
      { col1: 'Structural Walls', col2: '2.0 – 2.4 mm', col3: 'Exact multiple of 0.4 mm extrusion width' },
      { col1: 'Holder Cavity Clearance', col2: '+0.40 mm / side', col3: 'Accommodates 68.5 × 48.5 mm AA holder swell' },
      { col1: 'Sliding Lid Fit', col2: '0.25 – 0.30 mm', col3: 'Hand-removable without scraping' },
      { col1: 'Un-machined Holes', col2: '≥ 2.0 mm Ø', col3: 'Model M2.5 clearance holes +0.2 mm oversized' },
      { col1: 'USB-C Window', col2: '12.0 × 6.0 mm', col3: 'Clears standard overmolded USB-C plug boot' },
    ],
  },
];

// Generate a true self-contained /teach HTML lesson linking shared concepts & shuffled quiz
export function generateStandaloneLessonHtml(lesson: TeachLesson): string {
  const quizJson = JSON.stringify(lesson.quiz);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Lesson ${lesson.number}: ${lesson.title} — QWR Motion Lab</title>
  <style>
    :root { --bg:#07090e; --panel:#111827; --border:#1e293b; --text:#f8fafc; --muted:#94a3b8; --cyan:#06b6d4; --amber:#f59e0b; --green:#10b981; }
    body { margin:0; font-family: system-ui, -apple-system, sans-serif; background:var(--bg); color:var(--text); line-height:1.6; }
    main { max-width:860px; margin:0 auto; padding:32px 20px 64px; }
    .meta { font-size:13px; color:var(--muted); margin-bottom:8px; font-family:monospace; }
    h1 { font-size:28px; margin:0 0 12px; }
    .card { background:var(--panel); border:1px solid var(--border); border-radius:8px; padding:20px; margin:18px 0; }
    a { color:var(--cyan); text-decoration:none; }
    a:hover { text-decoration:underline; }
    .quiz-opt { display:block; width:100%; text-align:left; margin:8px 0; padding:10px 14px; background:#0b0f17; color:var(--text); border:1px solid var(--border); border-radius:6px; cursor:pointer; }
    .quiz-opt:hover { border-color:var(--cyan); }
    .correct { border-color:var(--green) !important; background:rgba(16,185,129,0.12) !important; }
    .wrong { border-color:#f43f5e !important; background:rgba(244,63,94,0.12) !important; }
  </style>
</head>
<body>
  <main>
    <div class="meta">Lesson ${lesson.number} · ${lesson.zpdLevel} · ${lesson.durationMin} min sitting</div>
    <h1>${lesson.title}</h1>
    <p><strong>Tangible Win:</strong> ${lesson.tangibleWin}</p>
    <p style="color:var(--muted)">${lesson.summary}</p>
    ${lesson.keyConcepts
      .map(
        (c) => `<section class="card">
      <h2 style="margin-top:0;font-size:18px">${c.heading}</h2>
      <p>${c.body}</p>
      <div style="font-size:12px;font-family:monospace">Source: <a href="${c.citationUrl}" target="_blank" rel="noreferrer">${c.citationLabel}</a></div>
    </section>`
      )
      .join('\n')}
    <section class="card" style="border-color:rgba(245,158,11,0.4)">
      <div style="font-size:12px;font-family:monospace;color:var(--amber)">PRIMARY SOURCE TO READ YOURSELF</div>
      <h3 style="margin:6px 0">${lesson.primarySource.title}</h3>
      <p style="margin:4px 0 8px;color:var(--muted)">${lesson.primarySource.whyRead}</p>
      <a href="${lesson.primarySource.url}" target="_blank" rel="noreferrer">Open Primary Source ↗</a>
    </section>
    <section class="card">
      <h2 style="margin-top:0;font-size:18px">Mastery Drill (Shuffled Options)</h2>
      <div id="quiz-root"></div>
    </section>
  </main>
  <script>
    const quiz = ${quizJson};
    const root = document.getElementById('quiz-root');
    quiz.forEach((q, qi) => {
      const box = document.createElement('div');
      box.style.marginBottom = '20px';
      box.innerHTML = '<p><strong>' + (qi + 1) + '. ' + q.prompt + '</strong></p>';
      const indexed = q.options.map((text, idx) => ({ text, isCorrect: idx === q.correctIndex }));
      for (let i = indexed.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [indexed[i], indexed[j]] = [indexed[j], indexed[i]];
      }
      const feedback = document.createElement('div');
      feedback.style.fontSize = '13px';
      feedback.style.color = '#94a3b8';
      indexed.forEach((opt) => {
        const btn = document.createElement('button');
        btn.className = 'quiz-opt';
        btn.textContent = opt.text;
        btn.onclick = () => {
          btn.classList.add(opt.isCorrect ? 'correct' : 'wrong');
          feedback.textContent = (opt.isCorrect ? 'Correct — ' : 'Check again — ') + q.explanation;
        };
        box.appendChild(btn);
      });
      box.appendChild(feedback);
      root.appendChild(box);
    });
  </script>
</body>
</html>`;
}
