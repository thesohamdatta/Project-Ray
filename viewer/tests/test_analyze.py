from pathlib import Path

from project_ray_viewer.analyze import format_analysis_report, main
from project_ray_viewer.ble_bridge import packet_to_ws_json
from project_ray_viewer.csv_logger import CsvPacketLogger
from project_ray_viewer.packet import OrientationPacket


def test_analyze_report_summarizes_rate_and_drift(tmp_path: Path) -> None:
    csv_path = tmp_path / "run.csv"
    with CsvPacketLogger(csv_path) as logger:
        for i in range(10):
            logger.write(
                i * 20_000_000,
                OrientationPacket(seq=i, ts_ms=i * 20, q0=1.0, q1=0.0, q2=0.0, q3=0.0, status=3),
            )

    report = format_analysis_report(csv_path)
    assert "Packets: 10 (dropped: 0)" in report
    assert "Mean Rate: 50.00 Hz" in report
    assert "Net Drift (R / P / Y):" in report
    assert main([str(csv_path)]) == 0


def test_packet_to_ws_json_contains_quaternion_and_euler() -> None:
    payload = packet_to_ws_json(
        OrientationPacket(seq=7, ts_ms=140, q0=1.0, q1=0.0, q2=0.0, q3=0.0, status=3)
    )
    assert '"seq": 7' in payload
    assert '"w": 1.0' in payload
    assert '"roll_deg": 0.0' in payload
