#pragma once

#include <cstddef>
#include <cstdint>

namespace project_ray {

inline constexpr std::size_t kOrientationPacketSize = 17;

struct Quaternion {
  float w;
  float x;
  float y;
  float z;
};

/// Pack an Orientation Packet (17 bytes, little-endian) into `out`.
/// Layout: uint32 seq, uint32 ts_ms, int16 q0..q3 (Q14 fixed-point), uint8 status.
void packOrientationPacket(uint32_t seq, uint32_t ts_ms, const Quaternion& q,
                           uint8_t status, uint8_t* out);

}  // namespace project_ray
