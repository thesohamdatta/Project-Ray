#pragma once

#include <cstdint>

#include "config.h"
#include "orientation_engine.h"

namespace project_ray {

inline constexpr float kMpu6050AccelLsbPerG = 16384.0f;    // ±2 g full-scale
inline constexpr float kMpu6050GyroLsbPerDps = 131.0f;     // ±250 deg/s full-scale

/**
 * Decodes an atomic 14-byte MPU-6050 burst (registers 0x3B..0x48) into a
 * Body-Frame-aligned ImuSample using the given axis index and sign mapping.
 */
ImuSample parseMpu6050Burst(
    const uint8_t raw[14],
    float dt_s,
    const int axis_index[3] = config::kAxisMapIndex,
    const float axis_sign[3] = config::kAxisMapSign);

}  // namespace project_ray
