export interface ComponentSpec {
  id: string;
  name: string;
  partNumber: string;
  sourceName: string;
  sourceUrl: string;
  dimensionsMm: { length: number; width: number; height: number };
  weightG: number;
  voltageRange: string;
  currentsMa: Array<{ mode: string; typicalMa: number; peakMa?: number; notes: string }>;
  rationale: string;
}

export const KIT_COMPONENTS: ComponentSpec[] = [
  {
    id: 'uec3',
    name: 'µEDesign µEC3 Development Board',
    partNumber: 'ESP32-C3-WROOM-02-N4',
    sourceName: 'Espressif ESP32-C3-WROOM-02 Datasheet & µEDesign µEC3 Spec',
    sourceUrl: 'https://www.espressif.com/sites/default/files/documentation/esp32-c3-wroom-02_datasheet_en.pdf',
    dimensionsMm: { length: 27.0, width: 24.0, height: 4.8 },
    weightG: 3.4,
    voltageRange: '3.0V – 3.6V core (5V USB-C / VIN via onboard LDO + Schottky)',
    currentsMa: [
      { mode: 'BLE 5.0 Active TX (0 dBm, 50 Hz notify)', typicalMa: 42.0, peakMa: 88.0, notes: 'Averaged over 20 ms BLE connection interval' },
      { mode: 'BLE 5.0 Active TX (+9 dBm)', typicalMa: 54.0, peakMa: 115.0, notes: 'Extended range transmit bursts' },
      { mode: 'BLE 5.0 Active TX (+20 dBm max)', typicalMa: 72.0, peakMa: 145.0, notes: 'Maximum RF PA output' },
      { mode: 'Modem-sleep (160 MHz CPU, BLE idle)', typicalMa: 18.0, peakMa: 28.0, notes: 'Radio off between 20 ms connection events' },
      { mode: 'Light-sleep (retained RAM)', typicalMa: 0.13, notes: '130 µA typical' },
      { mode: 'Deep-sleep (RTC timer)', typicalMa: 0.005, notes: '5 µA typical' },
    ],
    rationale: 'Provided in the test kit; integrates a 160 MHz RISC-V MCU, native USB-C CDC flashing (eliminating external UART bridge current), and Bluetooth 5.0 LE radio in an ultra-compact 27 × 24 mm footprint.',
  },
  {
    id: 'mpu6050',
    name: 'GY-521 6-DoF IMU Breakout',
    partNumber: 'InvenSense MPU-6050',
    sourceName: 'TDK InvenSense MPU-6050 Product Specification Rev 3.4',
    sourceUrl: 'https://invensense.tdk.com/wp-content/uploads/2015/02/MPU-6050-Datasheet1.pdf',
    dimensionsMm: { length: 20.3, width: 15.6, height: 3.2 },
    weightG: 1.8,
    voltageRange: '3.0V – 5.0V module (2.375V – 3.46V IC)',
    currentsMa: [
      { mode: '6-Axis Normal Mode (Gyro + Accel, IC only)', typicalMa: 3.9, peakMa: 4.1, notes: '3.6 mA gyro + 0.5 mA accel' },
      { mode: 'GY-521 Module Total (with LDO + Power LED)', typicalMa: 8.2, peakMa: 9.0, notes: 'Includes ~4.3 mA through onboard green LED + LDO Iq' },
      { mode: 'GY-521 Module (Power LED resistor removed)', typicalMa: 4.1, peakMa: 4.4, notes: 'Recommended low-power mod' },
      { mode: 'Low-Power Accel Only (40 Hz)', typicalMa: 0.11, notes: '110 µA' },
      { mode: 'Sleep Mode', typicalMa: 0.005, notes: '5 µA standby' },
    ],
    rationale: 'Provided in the kit; 16-bit simultaneous ADC sampling across 3-axis gyroscope and 3-axis accelerometer over 400 kHz Fast-Mode I²C with hardware DLPF for low-noise 100 Hz Madgwick sensor fusion.',
  },
  {
    id: 'aa-holder',
    name: '3 × AA Switched Battery Holder',
    partNumber: '3×AA Enclosed Holder w/ Slide Cover & Switch',
    sourceName: 'Standard 3×AA Enclosed Holder Mechanical Listing & Energizer E91 Datasheet',
    sourceUrl: 'https://data.energizer.com/pdfs/e91.pdf',
    dimensionsMm: { length: 68.5, width: 48.5, height: 19.6 },
    weightG: 26.0,
    voltageRange: '4.8V fresh (3 × 1.6V) → 3.75V nominal → 3.0V cutoff (3 × 1.0V)',
    currentsMa: [
      { mode: 'Energizer E91 Alkaline @ 50 mA continuous', typicalMa: 50.0, notes: '~2,650 mAh effective capacity to 1.0V/cell cutoff' },
      { mode: 'Energizer E91 Alkaline @ 100 mA continuous', typicalMa: 100.0, notes: '~2,350 mAh effective capacity due to internal Ri polarization' },
    ],
    rationale: 'Provided in the kit; features an integrated SPST slide power switch and screw-retained sliding cover. Houses 3 alkaline AA cells in series (4.5V nominal) to stay above the LDO dropout across ~88% of discharge.',
  },
  {
    id: 'protection',
    name: 'Schottky Reverse-Polarity Diode',
    partNumber: '1N5819 / SS14 (40V 1A Schottky)',
    sourceName: 'Vishay / ON Semi 1N5819 Datasheet',
    sourceUrl: 'https://www.onsemi.com/pdf/datasheet/1n5817-d.pdf',
    dimensionsMm: { length: 5.2, width: 2.7, height: 2.7 },
    weightG: 0.3,
    voltageRange: 'Vf ≈ 0.34V @ 50 mA (DO-41 axial or SMA)',
    currentsMa: [
      { mode: 'Forward Conduction (50 mA load)', typicalMa: 0.0, notes: '0.34V forward drop (~17 mW dissipation); blocks reverse battery insertion' },
    ],
    rationale: 'Added in series on the positive battery rail after the switch to prevent catastrophic reverse-polarity damage if AA cells are installed backwards, with less than half the voltage drop of a standard 1N4007 silicon diode.',
  },
];

// Empirical 3x AA Alkaline series pack terminal voltage under ~50 mA pulsed BLE load
// Derived from Energizer E91 50 mA / 100 mA constant-current discharge curves (multiplied by 3 cells)
export const ALKALINE_3X_CURVE_POINTS: Array<{ capacityPct: number; packVolts: number }> = [
  { capacityPct: 0, packVolts: 4.82 },
  { capacityPct: 5, packVolts: 4.46 },
  { capacityPct: 12, packVolts: 4.26 },
  { capacityPct: 25, packVolts: 4.05 },
  { capacityPct: 40, packVolts: 3.87 },
  { capacityPct: 55, packVolts: 3.72 },
  { capacityPct: 70, packVolts: 3.56 },
  { capacityPct: 82, packVolts: 3.40 },
  { capacityPct: 90, packVolts: 3.22 },
  { capacityPct: 95, packVolts: 3.00 },
  { capacityPct: 100, packVolts: 2.65 },
];

export const NIMH_3X_CURVE_POINTS: Array<{ capacityPct: number; packVolts: number }> = [
  { capacityPct: 0, packVolts: 4.15 },
  { capacityPct: 10, packVolts: 3.84 },
  { capacityPct: 25, packVolts: 3.75 },
  { capacityPct: 50, packVolts: 3.68 },
  { capacityPct: 75, packVolts: 3.60 },
  { capacityPct: 88, packVolts: 3.48 },
  { capacityPct: 95, packVolts: 3.24 },
  { capacityPct: 100, packVolts: 2.85 },
];
