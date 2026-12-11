#include "orientation_packet.h"

#include <algorithm>
#include <cmath>

namespace project_ray {

namespace {

void writeU32Le(uint8_t* dst, uint32_t value) {
  dst[0] = static_cast<uint8_t>(value & 0xFFu);
  dst[1] = static_cast<uint8_t>((value >> 8) & 0xFFu);
  dst[2] = static_cast<uint8_t>((value >> 16) & 0xFFu);
  dst[3] = static_cast<uint8_t>((value >> 24) & 0xFFu);
}

void writeI16Le(uint8_t* dst, int16_t value) {
  const uint16_t raw = static_cast<uint16_t>(value);
  dst[0] = static_cast<uint8_t>(raw & 0xFFu);
  dst[1] = static_cast<uint8_t>((raw >> 8) & 0xFFu);
}

int16_t toQ14(float value) {
  const float clamped = std::clamp(value, -2.0f, 2.0f);
  const long scaled = std::lround(clamped * 16384.0f);
  return static_cast<int16_t>(std::clamp<long>(scaled, -32768L, 32767L));
}

}  // namespace

void packOrientationPacket(uint32_t seq, uint32_t ts_ms, const Quaternion& q,
                           uint8_t status, uint8_t* out) {
  writeU32Le(out + 0, seq);
  writeU32Le(out + 4, ts_ms);
  writeI16Le(out + 8, toQ14(q.w));
  writeI16Le(out + 10, toQ14(q.x));
  writeI16Le(out + 12, toQ14(q.y));
  writeI16Le(out + 14, toQ14(q.z));
  out[16] = status;
}

}  // namespace project_ray
