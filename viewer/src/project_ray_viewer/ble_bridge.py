import argparse
import asyncio
from datetime import datetime, timezone
import json
import math
from pathlib import Path
import time
from typing import Any

from project_ray_viewer.capture import (
    CapturedPacket,
    PacketSink,
    PacketSource,
    make_notification_handler,
    run_capture,
)
from project_ray_viewer.csv_logger import CsvPacketLogger
from project_ray_viewer.packet import OrientationPacket, quaternion_to_euler_deg

DEFAULT_DEVICE_NAME = "ProjectRay-Node"
SERVICE_UUID = "4fafc201-1fb5-459e-8fcc-c5c9c331914b"
CHAR_UUID = "beb5483e-36e1-4688-b7f5-ea07361b26a8"
BLE_SCAN_TIMEOUT_S = 10.0
BLE_RECONNECT_DELAY_S = 1.0


def packet_to_ws_json(packet: OrientationPacket) -> str:
    """Serialize an OrientationPacket to the payload expected by the viewer."""
    roll_deg, pitch_deg, yaw_deg = quaternion_to_euler_deg(packet.quaternion)
    return json.dumps({
        "seq": packet.seq,
        "ts_ms": packet.ts_ms,
        "w": packet.q0,
        "x": packet.q1,
        "y": packet.q2,
        "z": packet.q3,
        "status": packet.status,
        "roll_deg": round(roll_deg, 2),
        "pitch_deg": round(pitch_deg, 2),
        "yaw_deg": round(yaw_deg, 2),
    })


async def _produce_mock_packets(
    queue: asyncio.Queue[CapturedPacket],
    rate_hz: float = 50.0,
) -> None:
    seq = 0
    t0 = time.perf_counter()
    period = 1.0 / rate_hz
    while True:
        elapsed = time.perf_counter() - t0
        roll = math.radians(30.0 * math.sin(elapsed * 1.2))
        cr, sr = math.cos(roll * 0.5), math.sin(roll * 0.5)
        packet = OrientationPacket(
            seq=seq,
            ts_ms=int(elapsed * 1000.0),
            q0=cr,
            q1=sr,
            q2=0.0,
            q3=0.0,
            status=0x03,
        )
        await queue.put(CapturedPacket(time.perf_counter_ns(), packet))
        seq += 1
        await asyncio.sleep(period)


async def _produce_ble_packets(
    queue: asyncio.Queue[CapturedPacket],
    device_name: str,
) -> None:
    """Reconnect to the Sensor Node and enqueue each BLE notification."""
    from bleak import BleakClient, BleakScanner

    while True:
        try:
            device = await BleakScanner.find_device_by_name(
                device_name,
                timeout=BLE_SCAN_TIMEOUT_S,
            )
            if device is None:
                print(f"BLE device {device_name!r} not found; retrying...")
                await asyncio.sleep(BLE_RECONNECT_DELAY_S)
                continue

            async with BleakClient(device) as client:
                handler = make_notification_handler(queue)
                await client.start_notify(CHAR_UUID, handler)
                print(f"Connected to {device_name}; streaming 50 Hz notifications...")
                while client.is_connected:
                    await asyncio.sleep(0.5)
                print(f"BLE device {device_name!r} disconnected; reconnecting...")
        except asyncio.CancelledError:
            raise
        except Exception as error:
            print(f"BLE connection error ({error}); retrying...")

        await asyncio.sleep(BLE_RECONNECT_DELAY_S)


def _ble_source(device_name: str) -> PacketSource:
    async def produce(queue: asyncio.Queue[CapturedPacket]) -> None:
        await _produce_ble_packets(queue, device_name)

    return produce


def _logger_sink(logger: CsvPacketLogger) -> PacketSink:
    def write(captured: CapturedPacket) -> None:
        logger.write(captured.pc_ts_ns, captured.packet)

    return write


def _websocket_sink(ws_clients: set[Any]) -> PacketSink:
    async def broadcast(captured: CapturedPacket) -> None:
        if not ws_clients:
            return
        payload = packet_to_ws_json(captured.packet)
        stale: list[Any] = []
        for client in list(ws_clients):
            try:
                await client.send(payload)
            except Exception:
                stale.append(client)
        for client in stale:
            ws_clients.discard(client)

    return broadcast


async def run_bridge(
    csv_path: Path,
    ws_host: str = "127.0.0.1",
    ws_port: int = 8765,
    device_name: str = DEFAULT_DEVICE_NAME,
    mock: bool = False,
) -> None:
    import websockets

    ws_clients: set[Any] = set()

    async def ws_handler(websocket: Any) -> None:
        ws_clients.add(websocket)
        try:
            await websocket.wait_closed()
        finally:
            ws_clients.discard(websocket)

    with CsvPacketLogger(csv_path) as logger:
        async with websockets.serve(ws_handler, ws_host, ws_port):
            print(f"WebSocket listening on ws://{ws_host}:{ws_port}; logging to {csv_path}")
            source = _produce_mock_packets if mock else _ble_source(device_name)
            await run_capture(
                source,
                (_logger_sink(logger), _websocket_sink(ws_clients)),
            )


def main() -> None:
    parser = argparse.ArgumentParser(description="Project Ray BLE-to-WebSocket & CSV bridge")
    parser.add_argument("--device", default=DEFAULT_DEVICE_NAME, help="BLE device name")
    parser.add_argument("--host", default="127.0.0.1", help="WebSocket bind host")
    parser.add_argument("--port", type=int, default=8765, help="WebSocket bind port")
    parser.add_argument("--out", type=Path, default=None, help="Output CSV path")
    parser.add_argument("--mock", action="store_true", help="Stream synthetic 50 Hz packets")
    args = parser.parse_args()

    out_path = args.out
    if out_path is None:
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        out_path = Path("logs") / f"capture_{stamp}.csv"

    try:
        asyncio.run(run_bridge(out_path, args.host, args.port, args.device, args.mock))
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
