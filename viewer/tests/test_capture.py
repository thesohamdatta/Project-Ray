import asyncio
import struct

from project_ray_viewer.capture import CapturedPacket, make_notification_handler, run_capture
from project_ray_viewer.packet import OrientationPacket


def test_capture_delivers_queued_packets_to_each_sink_in_order() -> None:
    packet = OrientationPacket(
        seq=7,
        ts_ms=140,
        q0=1.0,
        q1=0.0,
        q2=0.0,
        q3=0.0,
        status=3,
    )
    logged: list[CapturedPacket] = []
    broadcast: list[CapturedPacket] = []

    async def source(queue: asyncio.Queue[CapturedPacket]) -> None:
        await queue.put(CapturedPacket(pc_ts_ns=100, packet=packet))
        await queue.put(CapturedPacket(pc_ts_ns=200, packet=packet))

    def log_sink(captured: CapturedPacket) -> None:
        logged.append(captured)

    async def websocket_sink(captured: CapturedPacket) -> None:
        broadcast.append(captured)

    asyncio.run(run_capture(source, (log_sink, websocket_sink)))

    assert [item.pc_ts_ns for item in logged] == [100, 200]
    assert [item.pc_ts_ns for item in broadcast] == [100, 200]


def test_ble_notification_handler_queues_dual_timestamped_packet() -> None:
    async def exercise() -> CapturedPacket:
        queue: asyncio.Queue[CapturedPacket] = asyncio.Queue()
        handler = make_notification_handler(queue, clock_ns=lambda: 123_456_789)
        payload = struct.pack("<IIhhhhB", 9, 180, 16384, 0, 0, 0, 3)

        handler(object(), bytearray(payload))

        return await asyncio.wait_for(queue.get(), timeout=0.1)

    captured = asyncio.run(exercise())

    assert captured.pc_ts_ns == 123_456_789
    assert captured.packet.seq == 9
    assert captured.packet.ts_ms == 180
    assert captured.packet.status == 3


def test_ble_notification_handler_drops_malformed_payload() -> None:
    async def exercise() -> int:
        queue: asyncio.Queue[CapturedPacket] = asyncio.Queue()
        handler = make_notification_handler(queue, clock_ns=lambda: 1)
        handler(object(), bytearray(16))
        await asyncio.sleep(0)
        return queue.qsize()

    assert asyncio.run(exercise()) == 0
