from dataclasses import dataclass
import math
import struct

PACKET_SIZE = 17
_PACKET_STRUCT = struct.Struct("<IIhhhhB")
_Q14_SCALE = 16384.0


@dataclass(frozen=True, slots=True)
class OrientationPacket:
    seq: int
    ts_ms: int
    q0: float
    q1: float
    q2: float
    q3: float
    status: int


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


def quaternion_to_euler_deg(q0: float, q1: float, q2: float, q3: float) -> tuple[float, float, float]:
    """Convert unit quaternion (w, x, y, z) to ZYX intrinsic Euler angles (roll, pitch, yaw) in degrees."""
    sinr_cosp = 2.0 * (q0 * q1 + q2 * q3)
    cosr_cosp = 1.0 - 2.0 * (q1 * q1 + q2 * q2)
    roll = math.degrees(math.atan2(sinr_cosp, cosr_cosp))

    sinp = 2.0 * (q0 * q2 - q3 * q1)
    sinp_clamped = max(-1.0, min(1.0, sinp))
    pitch = math.degrees(math.asin(sinp_clamped))

    siny_cosp = 2.0 * (q0 * q3 + q1 * q2)
    cosy_cosp = 1.0 - 2.0 * (q2 * q2 + q3 * q3)
    yaw = math.degrees(math.atan2(siny_cosp, cosy_cosp))

    return roll, pitch, yaw
