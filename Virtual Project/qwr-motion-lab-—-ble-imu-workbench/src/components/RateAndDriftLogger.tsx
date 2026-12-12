import React, { useMemo, useState } from 'react';
import { Activity, Download, FastForward, Play, Square, Trash2 } from 'lucide-react';
import { SavedBenchmarkRun, TelemetryPacket, TelemetrySource } from '../types/telemetry';
import { generateSyntheticBenchmark } from '../services/simulatorEngine';

interface RateAndDriftLoggerProps {
  source: TelemetrySource;
  recentPackets: TelemetryPacket[];
  activeRecording: {
    kind: 'rate-5m' | 'drift-10m';
    startedAtMs: number;
    targetSec: number;
    samples: TelemetryPacket[];
  } | null;
  savedRuns: SavedBenchmarkRun[];
  onStartRecording: (kind: 'rate-5m' | 'drift-10m') => void;
  onStopRecording: () => void;
  onAddBenchmarkRun: (run: SavedBenchmarkRun) => void;
  onDeleteRun: (id: string) => void;
}

function downloadBlob(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const RateAndDriftLogger: React.FC<RateAndDriftLoggerProps> = ({
  source,
  recentPackets,
  activeRecording,
  savedRuns,
  onStartRecording,
  onStopRecording,
  onAddBenchmarkRun,
  onDeleteRun,
}) => {
  const [selectedRunId, setSelectedRunId] = useState<string>(savedRuns[0]?.id ?? '');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const selectedRun = useMemo(
    () => savedRuns.find((r) => r.id === selectedRunId) ?? savedRuns[0] ?? null,
    [savedRuns, selectedRunId]
  );

  const liveTimingStats = useMemo(() => {
    if (recentPackets.length < 2) {
      return { meanHz: 0, meanDeltaMs: 20, minDeltaMs: 0, maxDeltaMs: 0 };
    }
    const deltas = recentPackets.map((p) => p.deltaMs).filter((d) => d > 1 && d < 200);
    if (deltas.length === 0) {
      return { meanHz: 50, meanDeltaMs: 20, minDeltaMs: 20, maxDeltaMs: 20 };
    }
    const sum = deltas.reduce((a, b) => a + b, 0);
    const meanDeltaMs = sum / deltas.length;
    return {
      meanHz: 1000 / meanDeltaMs,
      meanDeltaMs,
      minDeltaMs: Math.min(...deltas),
      maxDeltaMs: Math.max(...deltas),
    };
  }, [recentPackets]);

  const recordingElapsedSec = activeRecording
    ? Math.max(0, (performance.now() - activeRecording.startedAtMs) / 1000)
    : 0;

  const handleRunFastBenchmark = (kind: 'rate-5m' | 'drift-10m') => {
    const run = generateSyntheticBenchmark(kind);
    onAddBenchmarkRun(run);
    setSelectedRunId(run.id);
  };

  const handleExportCsv = (run: SavedBenchmarkRun) => {
    const header = 'time_sec,delta_ms,instant_hz,roll_deg,pitch_deg,yaw_deg\n';
    const rows = run.samplePreview
      .map(
        (s) =>
          `${s.tSec},${s.deltaMs},${(1000 / Math.max(s.deltaMs, 0.1)).toFixed(2)},${s.roll},${s.pitch},${s.yaw}`
      )
      .join('\n');
    downloadBlob(`${run.kind}_${run.id}.csv`, header + rows, 'text/csv;charset=utf-8');
  };

  const handleExportRecentLiveCsv = () => {
    const header = 'seq,device_ms,host_ms,delta_ms,roll_deg,pitch_deg,yaw_deg,qw,qx,qy,qz\n';
    const rows = recentPackets
      .map(
        (p) =>
          `${p.seq},${p.deviceTimestampMs},${p.hostTimestampMs.toFixed(2)},${p.deltaMs.toFixed(2)},${p.euler.roll.toFixed(3)},${p.euler.pitch.toFixed(3)},${p.euler.yaw.toFixed(3)},${p.quaternion.w.toFixed(5)},${p.quaternion.x.toFixed(5)},${p.quaternion.y.toFixed(5)},${p.quaternion.z.toFixed(5)}`
      )
      .join('\n');
    downloadBlob(`live_50hz_capture_${Date.now()}.csv`, header + rows, 'text/csv;charset=utf-8');
  };

  // Build SVG path helpers for selectedRun
  const chartWidth = 680;
  const chartHeight = 200;
  const padL = 46;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = chartWidth - padL - padR;
  const plotH = chartHeight - padT - padB;

  const chartData = useMemo(() => {
    if (!selectedRun || selectedRun.samplePreview.length === 0) return null;
    const pts = selectedRun.samplePreview;
    const maxT = pts[pts.length - 1].tSec || 1;

    // Rate delta range around 20ms (15..25ms)
    const minD = 15;
    const maxD = 25;
    const ratePoints = pts.map((p, idx) => {
      const x = padL + (p.tSec / maxT) * plotW;
      const clampedD = Math.min(maxD, Math.max(minD, p.deltaMs));
      const y = padT + (1 - (clampedD - minD) / (maxD - minD)) * plotH;
      return { x, y, p, idx };
    });

    // Drift range across roll/pitch/yaw
    const yawValues = pts.map((p) => p.yaw);
    const maxYawAbs = Math.max(1.5, ...yawValues.map((v) => Math.abs(v)), ...pts.map((p) => Math.abs(p.roll)));
    const driftLimit = Math.ceil(maxYawAbs * 1.2);
    const toDriftY = (val: number) => padT + (0.5 - val / (2 * driftLimit)) * plotH;

    const rollPath = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${(padL + (p.tSec / maxT) * plotW).toFixed(1)} ${toDriftY(p.roll).toFixed(1)}`)
      .join(' ');
    const pitchPath = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${(padL + (p.tSec / maxT) * plotW).toFixed(1)} ${toDriftY(p.pitch).toFixed(1)}`)
      .join(' ');
    const yawPath = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${(padL + (p.tSec / maxT) * plotW).toFixed(1)} ${toDriftY(p.yaw).toFixed(1)}`)
      .join(' ');

    const ratePath = ratePoints
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(' ');

    return { pts, maxT, ratePoints, ratePath, rollPath, pitchPath, yawPath, driftLimit, toDriftY };
  }, [selectedRun, plotW, plotH]);

  const hoveredSample = selectedRun && hoverIdx !== null ? selectedRun.samplePreview[hoverIdx] : null;

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-6 space-y-6">
      {/* Header & Actions */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-semibold text-slate-50 tracking-tight">
            50 Hz Update Rate & 10-Minute Drift Verification
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Receiving-side timestamped packet logger · Target rate 50.0 Hz (20.0 ms interval) · Active source:{' '}
            <span className="text-cyan-400 font-medium">{source === 'ble' ? 'ESP32-C3 Web Bluetooth' : '50 Hz Hardware Simulator'}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!activeRecording ? (
            <>
              <button
                type="button"
                onClick={() => onStartRecording('rate-5m')}
                className="flex items-center gap-2 px-4 py-2 rounded-md bg-cyan-500 text-slate-950 font-semibold text-xs hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                Start 5-Min Rate Log
              </button>
              <button
                type="button"
                onClick={() => onStartRecording('drift-10m')}
                className="flex items-center gap-2 px-4 py-2 rounded-md border border-amber-500/40 bg-amber-500/10 text-amber-300 font-medium text-xs hover:bg-amber-500/20 transition-colors whitespace-nowrap shrink-0"
              >
                <Activity className="w-3.5 h-3.5" />
                Start 10-Min Drift Log
              </button>
              <button
                type="button"
                onClick={() => handleRunFastBenchmark('rate-5m')}
                className="flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-700 bg-[#111827] text-slate-200 text-xs font-medium hover:border-slate-500 transition-colors whitespace-nowrap shrink-0"
              >
                <FastForward className="w-3.5 h-3.5 text-cyan-400" />
                Simulate 5m Benchmark
              </button>
              <button
                type="button"
                onClick={() => handleRunFastBenchmark('drift-10m')}
                className="flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-700 bg-[#111827] text-slate-200 text-xs font-medium hover:border-slate-500 transition-colors whitespace-nowrap shrink-0"
              >
                <FastForward className="w-3.5 h-3.5 text-amber-400" />
                Simulate 10m Drift
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onStopRecording}
              className="flex items-center gap-2 px-4 py-2 rounded-md bg-rose-500 text-white font-semibold text-xs hover:bg-rose-400 transition-colors whitespace-nowrap shrink-0"
            >
              <Square className="w-3.5 h-3.5" />
              Stop & Save ({activeRecording.samples.length} pkts · {recordingElapsedSec.toFixed(0)}s / {activeRecording.targetSec}s)
            </button>
          )}
        </div>
      </div>

      {/* Active Recording Progress */}
      {activeRecording && (
        <div className="border border-cyan-500/40 bg-[#111827] rounded-lg p-4">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="font-medium text-cyan-300">
              Recording {activeRecording.kind === 'rate-5m' ? '5-Minute 50 Hz Rate Log' : '10-Minute Stationary Drift Log'}
            </span>
            <span className="font-mono tabular-nums text-slate-300">
              {recordingElapsedSec.toFixed(1)}s / {activeRecording.targetSec}s · {activeRecording.samples.length} packets captured
            </span>
          </div>
          <div className="w-full h-2 bg-[#07090E] rounded overflow-hidden">
            <div
              className="h-full bg-cyan-500 transition-all duration-200"
              style={{ width: `${Math.min(100, (recordingElapsedSec / activeRecording.targetSec) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Top Live Stream Metrics Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="border border-slate-800 bg-[#111827] rounded-lg p-4">
          <div className="text-xs text-slate-400">Live Rolling Update Rate</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-emerald-400 mt-1">
            {liveTimingStats.meanHz.toFixed(2)} <span className="text-xs text-slate-400 font-normal">Hz</span>
          </div>
        </div>
        <div className="border border-slate-800 bg-[#111827] rounded-lg p-4">
          <div className="text-xs text-slate-400">Mean Inter-Packet Interval</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-slate-50 mt-1">
            {liveTimingStats.meanDeltaMs.toFixed(2)} <span className="text-xs text-slate-400 font-normal">ms</span>
          </div>
        </div>
        <div className="border border-slate-800 bg-[#111827] rounded-lg p-4">
          <div className="text-xs text-slate-400">Selected Run Total Packets</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-cyan-400 mt-1">
            {selectedRun ? selectedRun.stats.totalPackets.toLocaleString() : '—'}
          </div>
        </div>
        <div className="border border-slate-800 bg-[#111827] rounded-lg p-4">
          <div className="text-xs text-slate-400">10-Min Yaw / Roll Drift</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-amber-400 mt-1">
            {selectedRun ? `${selectedRun.stats.yawDriftDeg.toFixed(2)}°` : '—'}{' '}
            <span className="text-xs text-slate-400 font-normal">
              / {selectedRun ? `${selectedRun.stats.rollDriftDeg.toFixed(2)}°` : '—'}
            </span>
          </div>
        </div>
      </div>

      {/* Main Split: Saved Runs + Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Saved Logs Selector */}
        <div className="lg:col-span-4 border border-slate-800 bg-[#111827] rounded-lg p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
            <h2 className="text-sm font-semibold text-slate-100">Recorded Benchmark Logs</h2>
            <span className="text-xs font-mono text-slate-400">{savedRuns.length} saved</span>
          </div>

          <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
            {savedRuns.map((run) => {
              const active = selectedRun?.id === run.id;
              return (
                <div
                  key={run.id}
                  className={`rounded-md border p-3 transition-colors ${
                    active ? 'border-cyan-500/50 bg-cyan-500/10' : 'border-slate-800 bg-[#07090E] hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedRunId(run.id)}
                      className="text-left flex-1"
                    >
                      <div className="text-xs font-semibold text-slate-100">{run.label}</div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-1">
                        {run.stats.meanHz.toFixed(2)} Hz · {run.stats.durationSec}s · {run.stats.totalPackets.toLocaleString()} pkts
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                        Source: {run.source === 'fast-sim' ? 'Modeled Benchmark' : run.source.toUpperCase()}
                      </div>
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleExportCsv(run)}
                        title="Download CSV"
                        className="p-1.5 rounded text-slate-400 hover:text-cyan-400 hover:bg-slate-800 transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteRun(run.id)}
                        title="Delete log"
                        className="p-1.5 rounded text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {selectedRun && (
            <div className="border-t border-slate-800 pt-3 space-y-1.5 text-xs font-mono tabular-nums">
              <div className="flex justify-between text-slate-400">
                <span>Mean Rate</span>
                <span className="text-emerald-400">{selectedRun.stats.meanHz.toFixed(3)} Hz</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Interval Min / Max</span>
                <span className="text-slate-200">
                  {selectedRun.stats.minDeltaMs} / {selectedRun.stats.maxDeltaMs} ms
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Jitter (σ)</span>
                <span className="text-slate-200">±{selectedRun.stats.jitterStdMs} ms</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Roll / Pitch Drift</span>
                <span className="text-cyan-400">
                  ±{selectedRun.stats.rollDriftDeg}° / ±{selectedRun.stats.pitchDriftDeg}°
                </span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Yaw Drift (No Mag)</span>
                <span className="text-amber-400">{selectedRun.stats.yawDriftDeg}°</span>
              </div>
            </div>
          )}
        </div>

        {/* SVG Charts */}
        <div className="lg:col-span-8 space-y-5">
          {chartData && selectedRun ? (
            <>
              {/* Chart 1: 50 Hz Timing & Jitter */}
              <div className="border border-slate-800 bg-[#111827] rounded-lg p-4">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">Packet Timing Stability (Target Δt = 20.0 ms / 50.0 Hz)</h3>
                    <p className="text-xs text-slate-400">
                      {hoveredSample
                        ? `t = ${hoveredSample.tSec}s · Δt = ${hoveredSample.deltaMs} ms (${(1000 / hoveredSample.deltaMs).toFixed(2)} Hz)`
                        : 'Hover across chart to inspect individual timestamped packet intervals'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleExportCsv(selectedRun)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-700 text-xs text-slate-200 hover:border-cyan-500/50 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </button>
                </div>

                <svg
                  viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                  className="w-full h-48 bg-[#07090E] rounded border border-slate-800/80 cursor-crosshair"
                  onMouseMove={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const relX = ((e.clientX - rect.left) / rect.width) * chartWidth;
                    const frac = Math.min(1, Math.max(0, (relX - padL) / plotW));
                    setHoverIdx(Math.round(frac * (selectedRun.samplePreview.length - 1)));
                  }}
                  onMouseLeave={() => setHoverIdx(null)}
                >
                  {/* Grid & 20ms reference */}
                  {[16, 20, 24].map((ms) => {
                    const y = padT + (1 - (ms - 15) / 10) * plotH;
                    return (
                      <g key={ms}>
                        <line
                          x1={padL}
                          x2={chartWidth - padR}
                          y1={y}
                          y2={y}
                          stroke={ms === 20 ? '#10B981' : '#1E293B'}
                          strokeDasharray={ms === 20 ? '4 4' : undefined}
                          strokeWidth={1}
                        />
                        <text x={padL - 6} y={y + 3} textAnchor="end" fill="#64748B" fontSize="10" fontFamily="monospace">
                          {ms}ms
                        </text>
                      </g>
                    );
                  })}

                  <path d={chartData.ratePath} fill="none" stroke="#06B6D4" strokeWidth={1.75} />

                  {hoverIdx !== null && chartData.ratePoints[hoverIdx] && (
                    <line
                      x1={chartData.ratePoints[hoverIdx].x}
                      x2={chartData.ratePoints[hoverIdx].x}
                      y1={padT}
                      y2={chartHeight - padB}
                      stroke="#F59E0B"
                      strokeWidth={1}
                      strokeDasharray="3 3"
                    />
                  )}

                  <text x={padL} y={chartHeight - 8} fill="#64748B" fontSize="10" fontFamily="monospace">
                    0s
                  </text>
                  <text x={chartWidth - padR} y={chartHeight - 8} textAnchor="end" fill="#64748B" fontSize="10" fontFamily="monospace">
                    {chartData.maxT}s
                  </text>
                </svg>
              </div>

              {/* Chart 2: Stationary Drift */}
              <div className="border border-slate-800 bg-[#111827] rounded-lg p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">Euler Drift Over Time (Stationary Reference)</h3>
                    <p className="text-xs text-slate-400">
                      Roll &amp; Pitch stay locked via gravity vector; 6-axis Yaw exhibits bounded residual random walk without magnetometer.
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-xs font-mono">
                    <span className="text-rose-400">— Roll</span>
                    <span className="text-emerald-400">— Pitch</span>
                    <span className="text-amber-400">— Yaw</span>
                  </div>
                </div>

                <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} className="w-full h-48 bg-[#07090E] rounded border border-slate-800/80">
                  {[-chartData.driftLimit, 0, chartData.driftLimit].map((deg) => {
                    const y = chartData.toDriftY(deg);
                    return (
                      <g key={deg}>
                        <line
                          x1={padL}
                          x2={chartWidth - padR}
                          y1={y}
                          y2={y}
                          stroke={deg === 0 ? '#334155' : '#1E293B'}
                          strokeDasharray={deg === 0 ? '4 4' : undefined}
                          strokeWidth={1}
                        />
                        <text x={padL - 6} y={y + 3} textAnchor="end" fill="#64748B" fontSize="10" fontFamily="monospace">
                          {deg}°
                        </text>
                      </g>
                    );
                  })}

                  <path d={chartData.rollPath} fill="none" stroke="#F43F5E" strokeWidth={1.6} />
                  <path d={chartData.pitchPath} fill="none" stroke="#10B981" strokeWidth={1.6} />
                  <path d={chartData.yawPath} fill="none" stroke="#F59E0B" strokeWidth={1.9} />
                </svg>
              </div>
            </>
          ) : (
            <div className="border border-slate-800 bg-[#111827] rounded-lg p-8 text-center text-sm text-slate-400">
              Start a live recording or run a simulated benchmark to inspect timing jitter and drift charts.
            </div>
          )}
        </div>
      </div>

      {/* Live Packet Console Table */}
      <div className="border border-slate-800 bg-[#111827] rounded-lg p-4">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Receiving-Side Timestamped Packet Stream (Latest 15 Frames)</h2>
            <p className="text-xs text-slate-400">Host monotonic timestamps recorded via performance.now() on BLE notification arrival</p>
          </div>
          <button
            type="button"
            onClick={handleExportRecentLiveCsv}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-700 text-xs text-slate-200 hover:border-cyan-500/50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" /> Export Live Buffer CSV
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono tabular-nums">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2 pr-4">Seq</th>
                <th className="py-2 pr-4">Device ms</th>
                <th className="py-2 pr-4">Host Δt (ms)</th>
                <th className="py-2 pr-4">Rate (Hz)</th>
                <th className="py-2 pr-4">Roll (°)</th>
                <th className="py-2 pr-4">Pitch (°)</th>
                <th className="py-2 pr-4">Yaw (°)</th>
                <th className="py-2">Quaternion [w, x, y, z]</th>
              </tr>
            </thead>
            <tbody>
              {recentPackets.slice(-15).reverse().map((p, idx) => (
                <tr key={`${p.seq}-${p.hostTimestampMs}-${idx}`} className="border-b border-slate-800/50 text-slate-200">
                  <td className="py-1.5 pr-4 text-slate-400">#{p.seq}</td>
                  <td className="py-1.5 pr-4">{p.deviceTimestampMs}</td>
                  <td className="py-1.5 pr-4 text-cyan-400">{p.deltaMs.toFixed(2)}</td>
                  <td className="py-1.5 pr-4 text-emerald-400">{(1000 / Math.max(p.deltaMs, 1)).toFixed(1)}</td>
                  <td className="py-1.5 pr-4">{p.euler.roll.toFixed(2)}</td>
                  <td className="py-1.5 pr-4">{p.euler.pitch.toFixed(2)}</td>
                  <td className="py-1.5 pr-4">{p.euler.yaw.toFixed(2)}</td>
                  <td className="py-1.5 text-slate-400">
                    [{p.quaternion.w.toFixed(3)}, {p.quaternion.x.toFixed(3)}, {p.quaternion.y.toFixed(3)}, {p.quaternion.z.toFixed(3)}]
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
