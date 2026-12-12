export type WorkspaceTab = 'live3d' | 'curriculum' | 'logger' | 'wiring' | 'cad_repo';

export type TelemetrySource = 'simulator' | 'ble';

export type SimMotionMode = 'stationary' | 'figure8' | 'manual';

export interface QuaternionTuple {
  w: number;
  x: number;
  y: number;
  z: number;
}

export interface EulerAnglesDeg {
  roll: number;
  pitch: number;
  yaw: number;
}

export interface TelemetryPacket {
  seq: number;
  deviceTimestampMs: number;
  hostTimestampMs: number;
  deltaMs: number;
  quaternion: QuaternionTuple;
  euler: EulerAnglesDeg;
  calibrated: boolean;
  calibrating: boolean;
  batteryMv: number;
  rawGyroDps?: { x: number; y: number; z: number };
}

export interface BenchmarkStats {
  totalPackets: number;
  durationSec: number;
  meanHz: number;
  minDeltaMs: number;
  maxDeltaMs: number;
  meanDeltaMs: number;
  jitterStdMs: number;
  droppedPackets: number;
  rollDriftDeg: number;
  pitchDriftDeg: number;
  yawDriftDeg: number;
  rollStdDeg: number;
  pitchStdDeg: number;
}

export interface SavedBenchmarkRun {
  id: string;
  label: string;
  kind: 'rate-5m' | 'drift-10m' | 'custom';
  source: TelemetrySource | 'fast-sim';
  createdAt: string;
  stats: BenchmarkStats;
  samplePreview: Array<{
    tSec: number;
    deltaMs: number;
    roll: number;
    pitch: number;
    yaw: number;
  }>;
}

export interface EnclosureParams {
  wallMm: number;
  clearanceMm: number;
  showLid: boolean;
  explodedAmount: number;
  mountStyle: 'snap-screw' | 'clamshell';
}

export interface PowerConfig {
  txPowerDbm: 0 | 9 | 20;
  bleConnIntervalMs: number;
  ledEnabled: boolean;
  cellChemistry: 'alkaline' | 'nimh';
  regulatorType: 'board-ldo' | 'low-iq-ldo';
}

export type NetId = 'BATT_POS' | 'SW_OUT' | 'VIN_PROT' | 'VDD_3V3' | 'I2C_SDA' | 'I2C_SCL' | 'GND';
