import argparse
from pathlib import Path
import sys

from project_ray_viewer.metrics import (
    compute_drift_metrics,
    compute_rate_metrics,
    load_csv_rows,
)


def format_analysis_report(csv_path: str | Path) -> str:
    """Compute and format rate and Stationary Drift metrics for a CSV capture."""
    rows = load_csv_rows(csv_path)
    rate = compute_rate_metrics(rows)
    drift = compute_drift_metrics(rows)
    return "\n".join([
        f"File: {csv_path}",
        f"Packets: {rate.packet_count} (dropped: {rate.dropped_count})",
        f"Duration: {rate.duration_s:.2f} s",
        f"Mean Rate: {rate.mean_rate_hz:.2f} Hz",
        f"Delta (mean / p95 / max): {rate.mean_delta_ms:.2f} / {rate.p95_delta_ms:.2f} / {rate.max_delta_ms:.2f} ms",
        (
            "Net Drift (R / P / Y): "
            f"{drift.roll_drift_deg:+.3f} / {drift.pitch_drift_deg:+.3f} / {drift.yaw_drift_deg:+.3f} deg"
        ),
        (
            "Peak-to-Peak (R / P / Y): "
            f"{drift.roll_peak_to_peak_deg:.3f} / {drift.pitch_peak_to_peak_deg:.3f} / {drift.yaw_peak_to_peak_deg:.3f} deg"
        ),
    ])


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Analyze Project Ray dual-timestamped CSV logs")
    parser.add_argument("csv_path", type=Path, help="Path to captured CSV log")
    args = parser.parse_args(argv)
    print(format_analysis_report(args.csv_path))
    return 0


if __name__ == "__main__":
    sys.exit(main())
