from dataclasses import dataclass
import math
import struct

PACKET_SIZE = 17
_PACKET_STRUCT = struct.Struct("<IIhhhhB")
_Q14_SCALE = 16384.0


@dataclass(frozen=True, slots=True)
class Quaternion:
    w: float
    x: float
    y: float
    z: float


@dataclass(frozen=True, slots=True)
class OrientationPacket:
    seq: int
    ts_ms: int
    q0: float
    q1: float
    q2: float
    q3: float
    status: int

    @property
    def quaternion(self) -> Quaternion:
        return Quaternion(self.q0, self.q1, self.q2, self.q3)


def unpack_orientation_packet(payload: bytes | bytearray | memoryview) -> OrientationPacket:
    """Unpack a 17-byte little-endian Orientation Packet."""
    if len(payload) != PACKET_SIZE:
        raise ValueError(f"Expected {PACKET_SIZE}-byte Orientation Packet, got {len(payload)} bytes")
    seq, ts_ms, raw_q0, raw_q1, raw_q2, raw_q3, status = _PACKET_STRUCT.unpack(payload)
    return OrientationPacket(
        seq=seq,
        ts_ms=ts_ms,
        q0=raw_q0 / _Q14_SCALE,
        q1=raw_q1 / _Q14_SCALE,
        q2=raw_q2 / _Q14_SCALE,
        q3=raw_q3 / _Q14_SCALE,
        status=status,
    )


def quaternion_to_euler_deg(q: Quaternion) -> tuple[float, float, float]:
    """Convert unit quaternion (w, x, y, z) to ZYX intrinsic Euler angles (roll, pitch, yaw) in degrees."""
    sinr_cosp = 2.0 * (q.w * q.x + q.y * q.z)
    cosr_cosp = 1.0 - 2.0 * (q.x * q.x + q.y * q.y)
    roll = math.degrees(math.atan2(sinr_cosp, cosr_cosp))

    sinp = 2.0 * (q.w * q.y - q.z * q.x)
    sinp_clamped = max(-1.0, min(1.0, sinp))
    pitch = math.degrees(math.asin(sinp_clamped))

    siny_cosp = 2.0 * (q.w * q.z + q.x * q.y)
    cosy_cosp = 1.0 - 2.0 * (q.y * q.y + q.z * q.z)
    yaw = math.degrees(math.atan2(siny_cosp, cosy_cosp))

    return roll, pitch, yaw
