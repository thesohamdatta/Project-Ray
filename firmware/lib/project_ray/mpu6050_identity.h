#pragma once

#include <cstdint>

namespace project_ray {

// The MPU-6050 WHO_AM_I register reports 0x68 for both legal AD0 addresses.
inline constexpr uint8_t kMpu6050WhoAmI = 0x68;

constexpr bool isMpu6050WhoAmI(uint8_t value) {
  return value == kMpu6050WhoAmI;
}

}  // namespace project_ray
