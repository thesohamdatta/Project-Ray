#pragma once

#include <cstddef>
#include <cstdint>

namespace project_ray {

class BleLink {
 public:
  void begin();
  bool isConnected() const;
  bool notifyOrientation(const uint8_t* packet, std::size_t length);
};

}  // namespace project_ray
