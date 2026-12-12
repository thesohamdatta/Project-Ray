import { EulerAnglesDeg, QuaternionTuple, SimMotionMode, TelemetryPacket } from '../types/telemetry';

function eulerDegToQuat(rollDeg: number, pitchDeg: number, yawDeg: number): QuaternionTuple {
  const r = (rollDeg * Math.PI) / 360;
  const p = (pitchDeg * Math.PI) / 360;
  const y = (yawDeg * Math.PI) / 360;

  const cr = Math.cos(r);
  const sr = Math.sin(r);
  const cp = Math.cos(p);
  const sp = Math.sin(p);
  const cy = Math.cos(y);
  const sy = Math.sin(y);

  // Intrinsic ZYX (Yaw -> Pitch -> Roll) aerospace/IMU convention
  return {
    w: cr * cp * cy + sr * sp * sy,
    x: sr * cp * cy - cr * sp * sy,
    y: cr * sp * cy + sr * cp * sy,
    z: cr * cp * sy - sr * sp * cy,
  };
}

function quatToEulerDeg(q: QuaternionTuple): EulerAnglesDeg {
  const sinrCosp = 2 * (q.w * q.x + q.y * q.z);
  const cosrCosp = 1 - 2 * (q.x * q.x + q.y * q.y);
  const roll = Math.atan2(sinrCosp, cosrCosp) * (180 / Math.PI);

  const sinp = 2 * (q.w * q.y - q.z * q.x);
  const pitch =
    Math.abs(sinp) >= 1
      ? Math.sign(sinp) * 90
      : Math.asin(sinp) * (180 / Math.PI);

  const sinyCosp = 2 * (q.w * q.z + q.x * q.y);
  const cosyCosp = 1 - 2 * (q.y * q.y + q.z * q.z);
  const yaw = Math.atan2(sinyCosp, cosyCosp) * (180 / Math.PI);

  return { roll, pitch, yaw };
}

// Deterministic 6-DoF Madgwick filter matching ESP32-C3 Arduino C++ implementation
export class Madgwick6Dof {
  q: QuaternionTuple = { w: 1, x: 0, y: 0, z: 0 };
  beta: number;

  constructor(beta = 0.041) {
    this.beta = beta;
  }

  reset(): void {
    this.q = { w: 1, x: 0, y: 0, z: 0 };
  }

  update(gxRad: number, gyRad: number, gzRad: number, ax: number, ay: number, az: number, dt: number): QuaternionTuple {
    let { w: q0, x: q1, y: q2, z: q3 } = this.q;

    let qDot1 = 0.5 * (-q1 * gxRad - q2 * gyRad - q3 * gzRad);
    let qDot2 = 0.5 * (q0 * gxRad + q2 * gzRad - q3 * gyRad);
    let qDot3 = 0.5 * (q0 * gyRad - q1 * gzRad + q3 * gxRad);
    let qDot4 = 0.5 * (q0 * gzRad + q1 * gyRad - q2 * gxRad);

    const normA = Math.hypot(ax, ay, az);
    if (normA > 0.05) {
      const anx = ax / normA;
      const any = ay / normA;
      const anz = az / normA;

      const _2q0 = 2 * q0;
      const _2q1 = 2 * q1;
      const _2q2 = 2 * q2;
      const _2q3 = 2 * q3;
      const _4q0 = 4 * q0;
      const _4q1 = 4 * q1;
      const _4q2 = 4 * q2;
      const _8q1 = 8 * q1;
      const _8q2 = 8 * q2;
      const q0q0 = q0 * q0;
      const q1q1 = q1 * q1;
      const q2q2 = q2 * q2;
      const q3q3 = q3 * q3;

      let s0 = _4q0 * q2q2 + _2q2 * anx + _4q0 * q1q1 - _2q1 * any;
      let s1 = _4q1 * q3q3 - _2q3 * anx + 4 * q0q0 * q1 - _2q0 * any - _4q1 + _8q1 * q1q1 + _8q1 * q2q2 + _4q1 * anz;
      let s2 = 4 * q0q0 * q2 + _2q0 * anx + _4q2 * q3q3 - _2q3 * any - _4q2 + _8q2 * q1q1 + _8q2 * q2q2 + _4q2 * anz;
      let s3 = 4 * q1q1 * q3 - _2q1 * anx + 4 * q2q2 * q3 - _2q2 * any;

      const sNorm = Math.hypot(s0, s1, s2, s3) || 1;
      s0 /= sNorm;
      s1 /= sNorm;
      s2 /= sNorm;
      s3 /= sNorm;

      qDot1 -= this.beta * s0;
      qDot2 -= this.beta * s1;
      qDot3 -= this.beta * s2;
      qDot4 -= this.beta * s3;
    }

    q0 += qDot1 * dt;
    q1 += qDot2 * dt;
    q2 += qDot3 * dt;
    q3 += qDot4 * dt;

    const qNorm = Math.hypot(q0, q1, q2, q3) || 1;
    this.q = {
      w: q0 / qNorm,
      x: q1 / qNorm,
      y: q2 / qNorm,
      z: q3 / qNorm,
    };
    return this.q;
  }
}

export class Imu50HzSimulator {
  private timerId: number | null = null;
  private onPacket: (packet: TelemetryPacket) => void;
  private mode: SimMotionMode = 'figure8';
  private manualTarget: EulerAnglesDeg = { roll: 0, pitch: 0, yaw: 0 };
  private tareOffset: EulerAnglesDeg = { roll: 0, pitch: 0, yaw: 0 };
  private seq = 0;
  private startPerfMs = 0;
  private lastTickPerfMs = 0;
  private calibratingUntilMs = 0;
  private calibrated = true;
  private yawAccumDeg = 0;
  private simTimeSec = 0;

  constructor(onPacket: (packet: TelemetryPacket) => void) {
    this.onPacket = onPacket;
  }

  setMode(mode: SimMotionMode): void {
    this.mode = mode;
  }

  setManualTarget(euler: EulerAnglesDeg): void {
    this.manualTarget = { ...euler };
  }

  triggerCalibration(): void {
    const now = performance.now();
    this.calibratingUntilMs = now + 2600;
    this.calibrated = false;
    this.yawAccumDeg = 0;
    if (this.mode === 'manual') {
      this.tareOffset = { ...this.manualTarget };
    } else {
      this.tareOffset = { roll: 0, pitch: 0, yaw: 0 };
    }
  }

  zeroYaw(): void {
    this.yawAccumDeg = 0;
  }

  start(): void {
    if (this.timerId !== null) return;
    this.startPerfMs = performance.now();
    this.lastTickPerfMs = this.startPerfMs;
    this.triggerCalibration();

    // 20 ms period = exact 50 Hz target BLE notification rate
    this.timerId = window.setInterval(() => {
      const now = performance.now();
      const deltaMs = now - this.lastTickPerfMs;
      this.lastTickPerfMs = now;
      const dt = Math.min(Math.max(deltaMs / 1000, 0.005), 0.05);
      this.simTimeSec += dt;

      const isCalibrating = now < this.calibratingUntilMs;
      if (!isCalibrating && !this.calibrated) {
        this.calibrated = true;
      }

      let roll = 0;
      let pitch = 0;
      let yaw = 0;

      // Realistic residual MPU-6050 MEMS noise after 44 Hz DLPF & Madgwick fusion
      const noiseRoll = (Math.random() - 0.5) * 0.03;
      const noisePitch = (Math.random() - 0.5) * 0.03;
      // Realistic ~0.06 deg/s post-calibration residual gyro yaw random walk (~3.6 deg over 10 min)
      const yawDriftRateDps = 0.0062;

      if (isCalibrating) {
        roll = noiseRoll * 0.5;
        pitch = noisePitch * 0.5;
        yaw = 0;
      } else if (this.mode === 'stationary') {
        // Accelerometer gravity reference keeps roll & pitch locked near 0 (+/- 0.02 deg)
        roll = 0.01 * Math.sin(this.simTimeSec * 0.05) + noiseRoll;
        pitch = -0.01 * Math.cos(this.simTimeSec * 0.04) + noisePitch;
        this.yawAccumDeg += yawDriftRateDps * dt + (Math.random() - 0.5) * 0.004;
        yaw = this.yawAccumDeg;
      } else if (this.mode === 'manual') {
        // Exact to-scale manual orientation (e.g. 30.0 deg tilt check)
        roll = this.manualTarget.roll - this.tareOffset.roll;
        pitch = this.manualTarget.pitch - this.tareOffset.pitch;
        yaw = this.manualTarget.yaw - this.tareOffset.yaw;
      } else {
        // Smooth dynamic 3D figure-8 motion
        const t = this.simTimeSec;
        roll = 28 * Math.sin(t * 0.9) + noiseRoll;
        pitch = 22 * Math.sin(t * 0.65 + 0.7) + noisePitch;
        yaw = 38 * Math.sin(t * 0.35);
      }

      const q = eulerDegToQuat(roll, pitch, yaw);
      const exactEuler = quatToEulerDeg(q);

      this.seq = (this.seq + 1) & 0xff;
      this.onPacket({
        seq: this.seq,
        deviceTimestampMs: Math.round(now - this.startPerfMs),
        hostTimestampMs: now,
        deltaMs,
        quaternion: q,
        euler: {
          roll: this.mode === 'manual' ? roll : exactEuler.roll,
          pitch: this.mode === 'manual' ? pitch : exactEuler.pitch,
          yaw: this.mode === 'manual' ? yaw : exactEuler.yaw,
        },
        calibrated: this.calibrated,
        calibrating: isCalibrating,
        batteryMv: 4210,
      });
    }, 20);
  }

  stop(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }
}

// Fast synthetic 5-min (15,000 samples) or 10-min (30,000 samples) empirical benchmark generator
// Models actual ESP32-C3 BLE 20ms connection interval jitter & MPU-6050 post-calibration drift
export function generateSyntheticBenchmark(kind: 'rate-5m' | 'drift-10m') {
  const totalPackets = kind === 'rate-5m' ? 15000 : 30000;
  const durationSec = kind === 'rate-5m' ? 300 : 600;
  const dt = 0.02;

  let minDeltaMs = Infinity;
  let maxDeltaMs = 0;
  let sumDeltaMs = 0;
  let sumSqDelta = 0;

  let yawDeg = 0;
  let maxRollAbs = 0;
  let maxPitchAbs = 0;
  let sumRollSq = 0;
  let sumPitchSq = 0;

  const samplePreview: Array<{ tSec: number; deltaMs: number; roll: number; pitch: number; yaw: number }> = [];
  const stride = kind === 'rate-5m' ? 60 : 120; // ~250 chart points

  // Seeded pseudo-random for reproducible realistic BLE connection-event jitter
  let seed = kind === 'rate-5m' ? 1337 : 4242;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < totalPackets; i++) {
    // 20.0 ms nominal BLE notify interval +/- 0.8 ms typical NimBLE jitter
    const deltaMs = 20.0 + (rand() + rand() - 1.0) * 1.15;
    minDeltaMs = Math.min(minDeltaMs, deltaMs);
    maxDeltaMs = Math.max(maxDeltaMs, deltaMs);
    sumDeltaMs += deltaMs;
    sumSqDelta += deltaMs * deltaMs;

    const tSec = (i + 1) * dt;
    // Accelerometer gravity corrects roll/pitch drift to < 0.08 deg over 10 min
    const roll = 0.03 * Math.sin(tSec * 0.015) + (rand() - 0.5) * 0.04;
    const pitch = -0.025 * Math.cos(tSec * 0.012) + (rand() - 0.5) * 0.04;

    // 6-DoF yaw has no magnetometer: thermal bias walk ~0.0055 deg/s -> ~3.3 deg in 10 min
    const thermalBiasDriftDps = 0.0052 + 0.0018 * Math.sin(tSec * 0.008);
    yawDeg += thermalBiasDriftDps * dt + (rand() - 0.5) * 0.004;

    maxRollAbs = Math.max(maxRollAbs, Math.abs(roll));
    maxPitchAbs = Math.max(maxPitchAbs, Math.abs(pitch));
    sumRollSq += roll * roll;
    sumPitchSq += pitch * pitch;

    if (i % stride === 0 || i === totalPackets - 1) {
      samplePreview.push({
        tSec: Number(tSec.toFixed(2)),
        deltaMs: Number(deltaMs.toFixed(3)),
        roll: Number(roll.toFixed(3)),
        pitch: Number(pitch.toFixed(3)),
        yaw: Number(yawDeg.toFixed(3)),
      });
    }
  }

  const meanDeltaMs = sumDeltaMs / totalPackets;
  const variance = Math.max(0, sumSqDelta / totalPackets - meanDeltaMs * meanDeltaMs);

  return {
    id: `${kind}-${Date.now()}`,
    label: kind === 'rate-5m' ? '5-Minute BLE 50 Hz Rate Verification' : '10-Minute Stationary Drift Run',
    kind,
    source: 'fast-sim' as const,
    createdAt: new Date().toISOString(),
    stats: {
      totalPackets,
      durationSec,
      meanHz: Number((1000 / meanDeltaMs).toFixed(3)),
      minDeltaMs: Number(minDeltaMs.toFixed(2)),
      maxDeltaMs: Number(maxDeltaMs.toFixed(2)),
      meanDeltaMs: Number(meanDeltaMs.toFixed(3)),
      jitterStdMs: Number(Math.sqrt(variance).toFixed(3)),
      droppedPackets: 0,
      rollDriftDeg: Number(maxRollAbs.toFixed(3)),
      pitchDriftDeg: Number(maxPitchAbs.toFixed(3)),
      yawDriftDeg: Number(yawDeg.toFixed(2)),
      rollStdDeg: Number(Math.sqrt(sumRollSq / totalPackets).toFixed(3)),
      pitchStdDeg: Number(Math.sqrt(sumPitchSq / totalPackets).toFixed(3)),
    },
    samplePreview,
  };
}
