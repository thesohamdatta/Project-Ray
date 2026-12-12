import test from "node:test";
import assert from "node:assert/strict";

import {
  eulerDegToZupQuaternion,
  formatDegrees,
  parseOrientationPacketJson,
  quaternionToEulerDeg,
  generateMockOrientationPacket,
  zupToThreeQuaternion,
} from "./transform.js";

const DEG_TO_RAD = Math.PI / 180;

function assertClose(actual, expected, tolerance = 1e-6, message = "") {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${message} expected ${expected}, got ${actual} (diff ${Math.abs(actual - expected)})`,
  );
}

function rotateVecByThreeQuat(q, v) {
  // Rotate 3D vector v = [vx, vy, vz] by Three.js quaternion { x, y, z, w }
  const qx = q.x;
  const qy = q.y;
  const qz = q.z;
  const qw = q.w;

  const ix = qw * v[0] + qy * v[2] - qz * v[1];
  const iy = qw * v[1] + qz * v[0] - qx * v[2];
  const iz = qw * v[2] + qx * v[1] - qy * v[0];
  const iw = -qx * v[0] - qy * v[1] - qz * v[2];

  return [
    ix * qw + iw * -qx + iy * -qz - iz * -qy,
    iy * qw + iw * -qy + iz * -qx - ix * -qz,
    iz * qw + iw * -qz + ix * -qy - iy * -qx,
  ];
}

test("zupToThreeQuaternion maps identity Z-up quaternion to Three.js identity", () => {
  const qThree = zupToThreeQuaternion({ w: 1, x: 0, y: 0, z: 0 });
  assertClose(qThree.x, 0);
  assertClose(qThree.y, 0);
  assertClose(qThree.z, 0);
  assertClose(qThree.w, 1);
});

test("30 deg physical roll in Z-up Body Frame tilts Three.js up vector by 30 deg around +X", () => {
  const half = (30 * DEG_TO_RAD) / 2;
  const qZup = { w: Math.cos(half), x: Math.sin(half), y: 0, z: 0 };
  const qThree = zupToThreeQuaternion(qZup);

  // Body +Z (Up) in Three.js is +Y [0, 1, 0]. Rotating +30 deg around +X tilts it toward +Z.
  const rotatedUp = rotateVecByThreeQuat(qThree, [0, 1, 0]);
  assertClose(rotatedUp[0], 0);
  assertClose(rotatedUp[1], Math.cos(30 * DEG_TO_RAD));
  assertClose(rotatedUp[2], Math.sin(30 * DEG_TO_RAD));
});

test("30 deg physical pitch in Z-up Body Frame tilts Three.js forward (+X) down by 30 deg", () => {
  const half = (30 * DEG_TO_RAD) / 2;
  const qZup = { w: Math.cos(half), x: 0, y: Math.sin(half), z: 0 };
  const qThree = zupToThreeQuaternion(qZup);

  // Body +X (Forward) in Three.js is +X [1, 0, 0]. Positive pitch around Body +Y (-Z_three) pitches nose down (-Y_three).
  const rotatedFwd = rotateVecByThreeQuat(qThree, [1, 0, 0]);
  assertClose(rotatedFwd[0], Math.cos(30 * DEG_TO_RAD));
  assertClose(rotatedFwd[1], -Math.sin(30 * DEG_TO_RAD));
  assertClose(rotatedFwd[2], 0);
});

test("30 deg physical yaw in Z-up Body Frame rotates Three.js forward (+X) 30 deg toward -Z (left)", () => {
  const half = (30 * DEG_TO_RAD) / 2;
  const qZup = { w: Math.cos(half), x: 0, y: 0, z: Math.sin(half) };
  const qThree = zupToThreeQuaternion(qZup);

  const rotatedFwd = rotateVecByThreeQuat(qThree, [1, 0, 0]);
  assertClose(rotatedFwd[0], Math.cos(30 * DEG_TO_RAD));
  assertClose(rotatedFwd[1], 0);
  assertClose(rotatedFwd[2], -Math.sin(30 * DEG_TO_RAD));
});

test("zupToThreeQuaternion normalizes unnormalized Q14-like input", () => {
  const qThree = zupToThreeQuaternion({ w: 2, x: 0, y: 0, z: 0 });
  assertClose(qThree.w, 1);
  assertClose(qThree.x, 0);
  assertClose(qThree.y, 0);
  assertClose(qThree.z, 0);
});

test("quaternionToEulerDeg and eulerDegToZupQuaternion round-trip 30 deg roll, pitch, yaw", () => {
  for (const [r, p, y] of [
    [30, 0, 0],
    [0, 30, 0],
    [0, 0, 30],
    [-25, 15, 45],
  ]) {
    const q = eulerDegToZupQuaternion(r, p, y);
    const euler = quaternionToEulerDeg(q);
    assertClose(euler.roll, r, 1e-5, `roll for (${r},${p},${y})`);
    assertClose(euler.pitch, p, 1e-5, `pitch for (${r},${p},${y})`);
    assertClose(euler.yaw, y, 1e-5, `yaw for (${r},${p},${y})`);
  }
});

test("generateMockOrientationPacket reaches 30 deg roll, pitch, and yaw peaks and stays unit length", () => {
  const rollPeak = generateMockOrientationPacket(1.0);
  const pitchPeak = generateMockOrientationPacket(3.0);
  const yawPeak = generateMockOrientationPacket(5.0);

  const rollEuler = quaternionToEulerDeg(rollPeak);
  const pitchEuler = quaternionToEulerDeg(pitchPeak);
  const yawEuler = quaternionToEulerDeg(yawPeak);

  assertClose(rollEuler.roll, 30, 1e-4);
  assertClose(rollEuler.pitch, 0, 1e-4);
  assertClose(rollEuler.yaw, 0, 1e-4);

  assertClose(pitchEuler.roll, 0, 1e-4);
  assertClose(pitchEuler.pitch, 30, 1e-4);
  assertClose(pitchEuler.yaw, 0, 1e-4);

  assertClose(yawEuler.roll, 0, 1e-4);
  assertClose(yawEuler.pitch, 0, 1e-4);
  assertClose(yawEuler.yaw, 30, 1e-4);

  for (const s of [rollPeak, pitchPeak, yawPeak]) {
    const norm = Math.hypot(s.w, s.x, s.y, s.z);
    assertClose(norm, 1, 1e-6);
  }
});

test("formatDegrees formats positive, negative, and near-zero values cleanly", () => {
  assert.equal(formatDegrees(30), "+30.0°");
  assert.equal(formatDegrees(-12.34), "-12.3°");
  assert.equal(formatDegrees(-0.001), "+0.0°");
});

test("parseOrientationPacketJson accepts both w/x/y/z and q0/q1/q2/q3 JSON payloads", () => {
  const fromWxyz = parseOrientationPacketJson(
    JSON.stringify({ seq: 10, ts_ms: 200, w: 1, x: 0, y: 0, z: 0, status: 1 }),
  );
  assert.equal(fromWxyz.seq, 10);
  assert.equal(fromWxyz.ts_ms, 200);
  assert.equal(fromWxyz.w, 1);

  const fromQ03 = parseOrientationPacketJson(
    JSON.stringify({ seq: 11, ts_ms: 220, q0: 0.7071, q1: 0.7071, q2: 0, q3: 0, status: 2 }),
  );
  assert.equal(fromQ03.seq, 11);
  assertClose(fromQ03.w, 0.7071);
  assertClose(fromQ03.x, 0.7071);
  assert.equal(fromQ03.status, 2);

  assert.equal(parseOrientationPacketJson("not-json"), null);
  assert.equal(parseOrientationPacketJson(JSON.stringify({ seq: 1 })), null);
});
