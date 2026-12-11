#include <unity.h>

#include <array>
#include <cstdint>

#include "orientation_packet.h"

void setUp(void) {}
void tearDown(void) {}

void test_pack_identity_quaternion_layout(void) {
  std::array<uint8_t, 17> out{};
  const project_ray::Quaternion q{1.0f, 0.0f, 0.0f, 0.0f};
  project_ray::packOrientationPacket(0x01020304u, 0x11223344u, q, 0x02u, out.data());

  const std::array<uint8_t, 17> expected{
      0x04, 0x03, 0x02, 0x01,  // seq LE
      0x44, 0x33, 0x22, 0x11,  // ts_ms LE
      0x00, 0x40,              // q0 = 16384 (1.0 in Q14)
      0x00, 0x00,              // q1 = 0
      0x00, 0x00,              // q2 = 0
      0x00, 0x00,              // q3 = 0
      0x02                     // status
  };

  TEST_ASSERT_EQUAL_UINT8_ARRAY(expected.data(), out.data(), 17);
}

void test_pack_negative_and_clamped_q14_values(void) {
  std::array<uint8_t, 17> out{};
  const project_ray::Quaternion q{-1.0f, 0.5f, -0.5f, 2.5f};
  project_ray::packOrientationPacket(42u, 1000u, q, 0x01u, out.data());

  // q0 = -16384 (0xC000 -> 0x00, 0xC0)
  TEST_ASSERT_EQUAL_UINT8(0x00, out[8]);
  TEST_ASSERT_EQUAL_UINT8(0xC0, out[9]);
  // q1 = 8192 (0x2000 -> 0x00, 0x20)
  TEST_ASSERT_EQUAL_UINT8(0x00, out[10]);
  TEST_ASSERT_EQUAL_UINT8(0x20, out[11]);
  // q2 = -8192 (0xE000 -> 0x00, 0xE0)
  TEST_ASSERT_EQUAL_UINT8(0x00, out[12]);
  TEST_ASSERT_EQUAL_UINT8(0xE0, out[13]);
  // q3 = clamped to +32767 (0x7FFF -> 0xFF, 0x7F)
  TEST_ASSERT_EQUAL_UINT8(0xFF, out[14]);
  TEST_ASSERT_EQUAL_UINT8(0x7F, out[15]);
  TEST_ASSERT_EQUAL_UINT8(0x01, out[16]);
}

int main(int argc, char** argv) {
  UNITY_BEGIN();
  RUN_TEST(test_pack_identity_quaternion_layout);
  RUN_TEST(test_pack_negative_and_clamped_q14_values);
  return UNITY_END();
}
