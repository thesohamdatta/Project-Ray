from pathlib import Path

from project_ray_viewer.csv_logger import CsvPacketLogger
from project_ray_viewer.metrics import load_csv_rows
from project_ray_viewer.packet import OrientationPacket


def test_csv_logger_writes_and_loads_roundtrip(tmp_path: Path) -> None:
    csv_path = tmp_path / "capture.csv"
    with CsvPacketLogger(csv_path, flush_every=1) as logger:
        logger.write(1_000_000, OrientationPacket(seq=0, ts_ms=10, q0=1.0, q1=0.0, q2=0.0, q3=0.0, status=3))
        logger.write(21_000_000, OrientationPacket(seq=1, ts_ms=30, q0=0.99, q1=0.01, q2=0.0, q3=0.0, status=3))

    rows = load_csv_rows(csv_path)
    assert len(rows) == 2
    assert rows[0].pc_ts_ns == 1_000_000
    assert rows[1].seq == 1
    assert rows[1].ts_ms == 30
    assert rows[1].status == 3
