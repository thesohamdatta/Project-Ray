import pytest

from project_ray_viewer.packet import PACKET_SIZE, unpack_orientation_packet


def test_unpack_valid_17_byte_packet() -> None:
    payload = bytes([
        0x04, 0x03, 0x02, 0x01,  # seq = 0x01020304
        0x44, 0x33, 0x22, 0x11,  # ts_ms = 0x11223344
        0x00, 0x40,              # q0 = 1.0 (16384)
        0x00, 0xE0,              # q1 = -0.5 (-8192)
        0x00, 0x20,              # q2 = 0.5 (8192)
        0x00, 0x00,              # q3 = 0.0
        0x02,                    # status = 2
    ])
    assert len(payload) == PACKET_SIZE

    pkt = unpack_orientation_packet(payload)
    assert pkt.seq == 0x01020304
    assert pkt.ts_ms == 0x11223344
    assert pkt.q0 == pytest.approx(1.0)
    assert pkt.q1 == pytest.approx(-0.5)
    assert pkt.q2 == pytest.approx(0.5)
    assert pkt.q3 == pytest.approx(0.0)
    assert pkt.status == 2


def test_unpack_rejects_wrong_length() -> None:
    with pytest.raises(ValueError, match="17"):
        unpack_orientation_packet(b"\x00" * 16)
