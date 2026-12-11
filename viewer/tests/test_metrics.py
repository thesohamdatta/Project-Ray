from pathlib import Path
import pytest

from project_ray_viewer.metrics import (
    CsvPacketRow,
    compute_drift_metrics,
    compute_rate_metrics,
    load_csv_rows,
)


def test_rate_metrics_counts_drops_and_mean_rate() -> None:
    # 50 Hz = 20 ms per packet; simulate 6 packets with 1 dropped seq (seq=2 missing)
    rows = [
        CsvPacketRow(pc_ts_ns=0, seq=0, ts_ms=0, q0=1.0, q1=0.0, q2=0.0, q3=0.0, status=2),
        CsvPacketRow(pc_ts_ns=20_000_000, seq=1, ts_ms=20, q0=1.0, q1=0.0, q2=0.0, q3=0.0, status=2),
        # seq=2 dropped
        CsvPacketRow(pc_ts_ns=60_000_000, seq=3, ts_ms=60, q0=1.0, q1=0.0, q2=0.0, q3=0.0, status=2),
        CsvPacketRow(pc_ts_ns=80_000_000, seq=4, ts_ms=80, q0=1.0, q1=0.0, q2=0.0, q3=0.0, status=2),
        CsvPacketRow(pc_ts_ns=100_000_000, seq=5, ts_ms=100, q0=1.0, q1=0.0, q2=0.0, q3=0.0, status=2),
    ]
    metrics = compute_rate_metrics(rows)
    assert metrics.packet_count == 5
    assert metrics.dropped_count == 1
    assert metrics.duration_s == pytest.approx(0.1)
    assert metrics.mean_rate_hz == pytest.approx(40.0)  # 4 intervals over 0.1 s
    assert metrics.max_delta_ms == pytest.approx(40.0)


def test_rate_metrics_confirms_contiguous_50_hz_capture() -> None:
    rows = [
        CsvPacketRow(
            pc_ts_ns=index * 20_000_000,
            seq=index,
            ts_ms=index * 20,
            q0=1.0,
            q1=0.0,
            q2=0.0,
            q3=0.0,
            status=3,
        )
        for index in range(11)
    ]

    metrics = compute_rate_metrics(rows)

    assert metrics.mean_rate_hz == pytest.approx(50.0)
    assert metrics.dropped_count == 0
    assert metrics.max_delta_ms == pytest.approx(20.0)


def test_drift_metrics_unwraps_yaw_and_measures_stationary_drift() -> None:
    import math

    def q_from_yaw(deg: float) -> tuple[float, float, float, float]:
        half = math.radians(deg) * 0.5
        return (math.cos(half), 0.0, 0.0, math.sin(half))

    # Yaw drifts from +178 deg to -179 deg across +/-180 wrap = +3 deg net drift over 600 s
    yaws = [178.0, 179.5, -179.5, -179.0]
    rows = []
    for idx, yaw in enumerate(yaws):
        q0, q1, q2, q3 = q_from_yaw(yaw)
        rows.append(
            CsvPacketRow(
                pc_ts_ns=idx * 200_000_000_000,  # 0, 200, 400, 600 s
                seq=idx,
                ts_ms=idx * 200_000,
                q0=q0,
                q1=q1,
                q2=q2,
                q3=q3,
                status=2,
            )
        )

    drift = compute_drift_metrics(rows)
    assert drift.duration_s == pytest.approx(600.0)
    assert drift.yaw_drift_deg == pytest.approx(3.0, abs=0.05)
    assert drift.roll_drift_deg == pytest.approx(0.0, abs=0.01)
    assert drift.pitch_drift_deg == pytest.approx(0.0, abs=0.01)


def test_load_csv_rows_roundtrip(tmp_path: Path) -> None:
    csv_path = tmp_path / "log.csv"
    csv_path.write_text(
        "pc_ts_ns,seq,ts_ms,q0,q1,q2,q3,status\n"
        "1000000,1,20,1.0,0.0,0.0,0.0,2\n"
        "21000000,2,40,0.99,0.01,0.0,0.0,2\n",
        encoding="utf-8",
    )
    rows = load_csv_rows(csv_path)
    assert len(rows) == 2
    assert rows[0].seq == 1
    assert rows[1].ts_ms == 40
    assert rows[1].q1 == pytest.approx(0.01)
