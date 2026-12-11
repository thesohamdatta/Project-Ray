import csv
from pathlib import Path

from project_ray_viewer.packet import OrientationPacket

CSV_HEADER = ("pc_ts_ns", "seq", "ts_ms", "q0", "q1", "q2", "q3", "status")


class CsvPacketLogger:
    """Writes dual-timestamped Orientation Packets to CSV."""

    def __init__(self, path: str | Path, flush_every: int = 50) -> None:
        self._path = Path(path)
        self._path.parent.mkdir(parents=True, exist_ok=True)
        self._flush_every = max(1, flush_every)
        self._file = self._path.open("w", encoding="utf-8", newline="")
        self._writer = csv.writer(self._file)
        self._writer.writerow(CSV_HEADER)
        self._count = 0

    def write(self, pc_ts_ns: int, packet: OrientationPacket) -> None:
        self._writer.writerow((
            pc_ts_ns,
            packet.seq,
            packet.ts_ms,
            f"{packet.q0:.6f}",
            f"{packet.q1:.6f}",
            f"{packet.q2:.6f}",
            f"{packet.q3:.6f}",
            packet.status,
        ))
        self._count += 1
        if self._count % self._flush_every == 0:
            self._file.flush()

    def close(self) -> None:
        if not self._file.closed:
            self._file.flush()
            self._file.close()

    def __enter__(self) -> "CsvPacketLogger":
        return self

    def __exit__(self, *_: object) -> None:
        self.close()
