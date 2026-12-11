"""Queue-based capture of timestamped Orientation Packets."""

import asyncio
from collections.abc import Awaitable, Callable, Sequence
from dataclasses import dataclass
import inspect
import time
from typing import TypeAlias
from typing import Any

from project_ray_viewer.packet import OrientationPacket, unpack_orientation_packet


@dataclass(frozen=True, slots=True)
class CapturedPacket:
    """An Orientation Packet paired with its PC arrival timestamp."""

    pc_ts_ns: int
    packet: OrientationPacket


PacketSource: TypeAlias = Callable[[asyncio.Queue[CapturedPacket]], Awaitable[None]]
PacketSink: TypeAlias = Callable[[CapturedPacket], Awaitable[None] | None]


def make_notification_handler(
    queue: asyncio.Queue[CapturedPacket],
    *,
    clock_ns: Callable[[], int] = time.perf_counter_ns,
) -> Callable[[Any, bytearray], None]:
    """Adapt a bleak notification callback to the capture queue.

    Bleak invokes notification callbacks outside the consumer coroutine. The
    callback does only timestamping and decoding, then schedules the queue
    insertion on the owning event loop so logging remains asynchronous.
    """
    loop = asyncio.get_running_loop()

    def on_notification(_sender: Any, data: bytearray) -> None:
        pc_ts_ns = clock_ns()
        try:
            packet = unpack_orientation_packet(bytes(data))
        except ValueError:
            return
        captured = CapturedPacket(pc_ts_ns=pc_ts_ns, packet=packet)
        if not loop.is_closed():
            loop.call_soon_threadsafe(queue.put_nowait, captured)

    return on_notification


async def _deliver(captured: CapturedPacket, sinks: Sequence[PacketSink]) -> None:
    for sink in sinks:
        result = sink(captured)
        if inspect.isawaitable(result):
            await result


async def _consume(
    queue: asyncio.Queue[CapturedPacket],
    sinks: Sequence[PacketSink],
) -> None:
    while True:
        captured = await queue.get()
        try:
            await _deliver(captured, sinks)
        finally:
            queue.task_done()


async def run_capture(source: PacketSource, sinks: Sequence[PacketSink]) -> None:
    """Run one packet source through ordered capture sinks.

    The source owns acquisition details. This module owns the queue boundary,
    ordered delivery, draining after normal completion, and consumer cleanup.
    """
    queue: asyncio.Queue[CapturedPacket] = asyncio.Queue()
    consumer = asyncio.create_task(_consume(queue, sinks))
    try:
        await source(queue)
        await queue.join()
    finally:
        consumer.cancel()
        await asyncio.gather(consumer, return_exceptions=True)
