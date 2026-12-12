const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;

/**
 * Normalize a Z-up Body Frame quaternion { w, x, y, z }.
 * Falls back to identity if norm is near zero.
 */
export function normalizeQuaternion(q) {
  const norm = Math.hypot(q.w, q.x, q.y, q.z);
  if (!Number.isFinite(norm) || norm < 1e-9) {
    return { w: 1, x: 0, y: 0, z: 0 };
  }
  return {
    w: q.w / norm,
    x: q.x / norm,
    y: q.y / norm,
    z: q.z / norm,
  };
}

/**
 * Map a Z-up Body Frame unit quaternion (w, x, y, z) to a Three.js Y-up
 * World Frame quaternion (x, y, z, w).
 *
 * Coordinate mapping (right-handed, det = +1):
 *   Body +X (Forward) -> Three.js +X
 *   Body +Y (Left)    -> Three.js -Z
 *   Body +Z (Up)      -> Three.js +Y
 */
export function zupToThreeQuaternion(q) {
  const unit = normalizeQuaternion(q);
  return {
    x: unit.x,
    y: unit.z,
    z: -unit.y,
    w: unit.w,
  };
}

/**
 * Convert a Z-up Body Frame quaternion (w, x, y, z) to ZYX intrinsic Euler
 * angles { roll, pitch, yaw } in degrees, matching packet.py.
 */
export function quaternionToEulerDeg(q) {
  const unit = normalizeQuaternion(q);

  const sinrCosp = 2 * (unit.w * unit.x + unit.y * unit.z);
  const cosrCosp = 1 - 2 * (unit.x * unit.x + unit.y * unit.y);
  const roll = Math.atan2(sinrCosp, cosrCosp) * RAD_TO_DEG;

  const sinp = 2 * (unit.w * unit.y - unit.z * unit.x);
  const sinpClamped = Math.max(-1, Math.min(1, sinp));
  const pitch = Math.asin(sinpClamped) * RAD_TO_DEG;

  const sinyCosp = 2 * (unit.w * unit.z + unit.x * unit.y);
  const cosyCosp = 1 - 2 * (unit.y * unit.y + unit.z * unit.z);
  const yaw = Math.atan2(sinyCosp, cosyCosp) * RAD_TO_DEG;

  return { roll, pitch, yaw };
}

/**
 * Convert ZYX intrinsic Euler angles (rollDeg, pitchDeg, yawDeg) to a Z-up
 * Body Frame unit quaternion { w, x, y, z }.
 */
export function eulerDegToZupQuaternion(rollDeg, pitchDeg, yawDeg) {
  const halfR = (rollDeg * DEG_TO_RAD) / 2;
  const halfP = (pitchDeg * DEG_TO_RAD) / 2;
  const halfY = (yawDeg * DEG_TO_RAD) / 2;

  const cr = Math.cos(halfR);
  const sr = Math.sin(halfR);
  const cp = Math.cos(halfP);
  const sp = Math.sin(halfP);
  const cy = Math.cos(halfY);
  const sy = Math.sin(halfY);

  return normalizeQuaternion({
    w: cr * cp * cy + sr * sp * sy,
    x: sr * cp * cy - cr * sp * sy,
    y: cr * sp * cy + sr * cp * sy,
    z: cr * cp * sy - sr * sp * cy,
  });
}

/**
 * Generate a synthetic Orientation Packet payload for ?mock=1 verification.
 * Cycles every 8 seconds through 30 deg Roll, 30 deg Pitch, 30 deg Yaw,
 * and a combined multi-axis sweep.
 */
export function generateMockOrientationPacket(elapsedSec) {
  const cycleSec = 8.0;
  const t = ((elapsedSec % cycleSec) + cycleSec) % cycleSec;

  let rollDeg = 0;
  let pitchDeg = 0;
  let yawDeg = 0;
  let phase = "IDLE";

  if (t < 2.0) {
    rollDeg = 30.0 * Math.sin((Math.PI * t) / 2.0);
    phase = "ROLL 30°";
  } else if (t < 4.0) {
    pitchDeg = 30.0 * Math.sin((Math.PI * (t - 2.0)) / 2.0);
    phase = "PITCH 30°";
  } else if (t < 6.0) {
    yawDeg = 30.0 * Math.sin((Math.PI * (t - 4.0)) / 2.0);
    phase = "YAW 30°";
  } else {
    const s = Math.sin((Math.PI * (t - 6.0)) / 2.0);
    rollDeg = -20.0 * s;
    pitchDeg = 20.0 * s;
    yawDeg = -30.0 * s;
    phase = "COMBINED";
  }

  const q = eulerDegToZupQuaternion(rollDeg, pitchDeg, yawDeg);
  return {
    seq: Math.floor(elapsedSec * 50),
    ts_ms: Math.floor(elapsedSec * 1000),
    w: q.w,
    x: q.x,
    y: q.y,
    z: q.z,
    status: 1,
    phase,
  };
}

/**
 * Format an angle in degrees with explicit sign and 1 decimal place.
 */
export function formatDegrees(deg) {
  const rounded = Math.abs(deg) < 0.05 ? 0 : deg;
  const sign = rounded >= 0 ? "+" : "-";
  return `${sign}${Math.abs(rounded).toFixed(1)}°`;
}

/**
 * Parse a WebSocket JSON Orientation Packet payload.
 * Accepts either { w, x, y, z } or { q0, q1, q2, q3 } quaternion fields.
 * Returns null if the payload is malformed or missing finite quaternion components.
 */
export function parseOrientationPacketJson(rawData) {
  let data;
  try {
    data = typeof rawData === "string" ? JSON.parse(rawData) : rawData;
  } catch {
    return null;
  }
  if (!data || typeof data !== "object") {
    return null;
  }

  const w = data.w ?? data.q0;
  const x = data.x ?? data.q1;
  const y = data.y ?? data.q2;
  const z = data.z ?? data.q3;

  if (![w, x, y, z].every((v) => typeof v === "number" && Number.isFinite(v))) {
    return null;
  }

  return {
    seq: typeof data.seq === "number" ? data.seq : 0,
    ts_ms: typeof data.ts_ms === "number" ? data.ts_ms : 0,
    w,
    x,
    y,
    z,
    status: typeof data.status === "number" ? data.status : 0,
  };
}
