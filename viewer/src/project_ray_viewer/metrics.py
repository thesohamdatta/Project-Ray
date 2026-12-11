import csv
from dataclasses import dataclass
from pathlib import Path
from typing import Sequence

from project_ray_viewer.packet import Quaternion, quaternion_to_euler_deg


@dataclass(frozen=True, slots=True)
class CsvPacketRow:
    pc_ts_ns: int
    seq: int
    ts_ms: int
    q0: float
    q1: float
    q2: float
    q3: float
    status: int


@dataclass(frozen=True, slots=True)
class RateMetrics:
    packet_count: int
    dropped_count: int
    duration_s: float
    mean_rate_hz: float
    mean_delta_ms: float
    p95_delta_ms: float
    max_delta_ms: float


@dataclass(frozen=True, slots=True)
class DriftMetrics:
    duration_s: float
    roll_drift_deg: float
    pitch_drift_deg: float
    yaw_drift_deg: float
    roll_peak_to_peak_deg: float
    pitch_peak_to_peak_deg: float
    yaw_peak_to_peak_deg: float


def load_csv_rows(path: str | Path) -> list[CsvPacketRow]:
    """Load dual-timestamped Orientation Packet rows from a CSV file."""
    rows: list[CsvPacketRow] = []
    with Path(path).open("r", encoding="utf-8", newline="") as handle:
        reader = csv.DictReader(handle)
        for raw in reader:
            rows.append(
                CsvPacketRow(
                    pc_ts_ns=int(raw["pc_ts_ns"]),
                    seq=int(raw["seq"]),
                    ts_ms=int(raw["ts_ms"]),
                    q0=float(raw["q0"]),
                    q1=float(raw["q1"]),
                    q2=float(raw["q2"]),
                    q3=float(raw["q3"]),
                    status=int(raw["status"]),
                )
            )
    return rows


def compute_rate_metrics(rows: Sequence[CsvPacketRow]) -> RateMetrics:
    """Compute packet rate, drop count, and inter-packet delta statistics."""
    if len(rows) < 2:
        raise ValueError("Need at least 2 packet rows to compute rate metrics")

    deltas_ms: list[float] = []
    dropped = 0
    for prev, curr in zip(rows, rows[1:]):
        deltas_ms.append((curr.pc_ts_ns - prev.pc_ts_ns) / 1_000_000.0)
        seq_diff = (curr.seq - prev.seq) & 0xFFFFFFFF
        if seq_diff > 1:
            dropped += seq_diff - 1

    duration_s = (rows[-1].pc_ts_ns - rows[0].pc_ts_ns) / 1_000_000_000.0
    if duration_s <= 0.0:
        raise ValueError("Total duration must be positive")

    sorted_deltas = sorted(deltas_ms)
    p95_idx = min(len(sorted_deltas) - 1, int(0.95 * (len(sorted_deltas) - 1)))
    mean_delta_ms = sum(deltas_ms) / len(deltas_ms)
    mean_rate_hz = (len(rows) - 1) / duration_s

    return RateMetrics(
        packet_count=len(rows),
        dropped_count=dropped,
        duration_s=duration_s,
        mean_rate_hz=mean_rate_hz,
        mean_delta_ms=mean_delta_ms,
        p95_delta_ms=sorted_deltas[p95_idx],
        max_delta_ms=sorted_deltas[-1],
    )


def _unwrap_degrees(angles: Sequence[float]) -> list[float]:
    if not angles:
        return []
    unwrapped = [angles[0]]
    for angle in angles[1:]:
        delta = (angle - unwrapped[-1] + 180.0) % 360.0 - 180.0
        unwrapped.append(unwrapped[-1] + delta)
    return unwrapped


def compute_drift_metrics(rows: Sequence[CsvPacketRow]) -> DriftMetrics:
    """Compute net and peak-to-peak Stationary Drift in Roll, Pitch, and Yaw."""
    if len(rows) < 2:
        raise ValueError("Need at least 2 packet rows to compute drift metrics")

    eulers = [quaternion_to_euler_deg(Quaternion(r.q0, r.q1, r.q2, r.q3)) for r in rows]
    rolls = _unwrap_degrees([e[0] for e in eulers])
    pitches = _unwrap_degrees([e[1] for e in eulers])
    yaws = _unwrap_degrees([e[2] for e in eulers])

    duration_s = (rows[-1].pc_ts_ns - rows[0].pc_ts_ns) / 1_000_000_000.0
    return DriftMetrics(
        duration_s=duration_s,
        roll_drift_deg=rolls[-1] - rolls[0],
        pitch_drift_deg=pitches[-1] - pitches[0],
        yaw_drift_deg=yaws[-1] - yaws[0],
        roll_peak_to_peak_deg=max(rolls) - min(rolls),
        pitch_peak_to_peak_deg=max(pitches) - min(pitches),
        yaw_peak_to_peak_deg=max(yaws) - min(yaws),
    )
