import { useCallback, useEffect, useRef, useState } from 'react';
import { Bluetooth, BluetoothConnected } from 'lucide-react';
import { CadEnclosureStudio } from './components/CadEnclosureStudio';
import { FirmwareAndDocsView } from './components/FirmwareAndDocsView';
import { LiveOrientationViewport } from './components/LiveOrientationViewport';
import { RateAndDriftLogger } from './components/RateAndDriftLogger';
import { TeachCurriculumView } from './components/TeachCurriculumView';
import { WiringAndPowerView } from './components/WiringAndPowerView';
import { QwrBleClient } from './services/bleClient';
import { generateSyntheticBenchmark, Imu50HzSimulator } from './services/simulatorEngine';
import {
  EnclosureParams,
  EulerAnglesDeg,
  PowerConfig,
  SavedBenchmarkRun,
  SimMotionMode,
  TelemetryPacket,
  TelemetrySource,
  WorkspaceTab,
} from './types/telemetry';

const STORAGE_RUNS_KEY = 'qwr_motion_lab_runs_v1';

const INITIAL_PACKET: TelemetryPacket = {
  seq: 0,
  deviceTimestampMs: 0,
  hostTimestampMs: 0,
  deltaMs: 20.0,
  quaternion: { w: 1, x: 0, y: 0, z: 0 },
  euler: { roll: 0, pitch: 0, yaw: 0 },
  calibrated: true,
  calibrating: false,
  batteryMv: 4210,
};

function loadInitialRuns(): SavedBenchmarkRun[] {
  try {
    const raw = localStorage.getItem(STORAGE_RUNS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SavedBenchmarkRun[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Ignore storage read failure
  }
  return [generateSyntheticBenchmark('rate-5m'), generateSyntheticBenchmark('drift-10m')];
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('live3d');
  const [cadRepoMode, setCadRepoMode] = useState<'cad' | 'docs'>('cad');
  const [source, setSource] = useState<TelemetrySource>('simulator');
  const [simMode, setSimMode] = useState<SimMotionMode>('figure8');
  const [manualEuler, setManualEuler] = useState<EulerAnglesDeg>({ roll: 0, pitch: 0, yaw: 0 });
  const [bleError, setBleError] = useState<string | null>(null);
  const [bleStatus, setBleStatus] = useState<string>('');

  const packetRef = useRef<TelemetryPacket>(INITIAL_PACKET);
  const [livePacket, setLivePacket] = useState<TelemetryPacket>(INITIAL_PACKET);
  const [recentPackets, setRecentPackets] = useState<TelemetryPacket[]>([]);
  const [rateHz, setRateHz] = useState<number>(50.0);

  const [savedRuns, setSavedRuns] = useState<SavedBenchmarkRun[]>(loadInitialRuns);
  const [activeRecording, setActiveRecording] = useState<{
    kind: 'rate-5m' | 'drift-10m';
    startedAtMs: number;
    targetSec: number;
    samples: TelemetryPacket[];
  } | null>(null);

  const activeRecordingRef = useRef(activeRecording);
  activeRecordingRef.current = activeRecording;

  const [enclosureParams, setEnclosureParams] = useState<EnclosureParams>({
    wallMm: 2.2,
    clearanceMm: 0.4,
    showLid: true,
    explodedAmount: 0.25,
    mountStyle: 'snap-screw',
  });

  const [powerConfig, setPowerConfig] = useState<PowerConfig>({
    txPowerDbm: 0,
    bleConnIntervalMs: 20,
    ledEnabled: true,
    cellChemistry: 'alkaline',
    regulatorType: 'board-ldo',
  });

  const simRef = useRef<Imu50HzSimulator | null>(null);
  const bleRef = useRef<QwrBleClient | null>(null);
  const packetCounterRef = useRef(0);
  const rateWindowRef = useRef<number[]>([]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_RUNS_KEY, JSON.stringify(savedRuns));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedRuns]);

  const finalizeRecording = useCallback(
    (rec: NonNullable<typeof activeRecording>) => {
      const samples = rec.samples;
      if (samples.length < 2) {
        setActiveRecording(null);
        return;
      }

      const deltas = samples.slice(1).map((s) => s.deltaMs);
      const meanDeltaMs = deltas.reduce((a, b) => a + b, 0) / deltas.length;
      const variance = deltas.reduce((acc, d) => acc + (d - meanDeltaMs) ** 2, 0) / deltas.length;
      const durationSec = Number(((samples[samples.length - 1].hostTimestampMs - samples[0].hostTimestampMs) / 1000).toFixed(1));

      const baseRoll = samples[0].euler.roll;
      const basePitch = samples[0].euler.pitch;
      const baseYaw = samples[0].euler.yaw;

      const rollDeltas = samples.map((s) => s.euler.roll - baseRoll);
      const pitchDeltas = samples.map((s) => s.euler.pitch - basePitch);
      const yawDeltas = samples.map((s) => s.euler.yaw - baseYaw);

      const stride = Math.max(1, Math.floor(samples.length / 240));
      const preview = samples
        .filter((_, idx) => idx % stride === 0 || idx === samples.length - 1)
        .map((s) => ({
          tSec: Number(((s.hostTimestampMs - samples[0].hostTimestampMs) / 1000).toFixed(2)),
          deltaMs: Number(s.deltaMs.toFixed(2)),
          roll: Number(s.euler.roll.toFixed(3)),
          pitch: Number(s.euler.pitch.toFixed(3)),
          yaw: Number(s.euler.yaw.toFixed(3)),
        }));

      const newRun: SavedBenchmarkRun = {
        id: `${rec.kind}-${Date.now()}`,
        label: rec.kind === 'rate-5m' ? 'Live 5-Min Rate Capture' : 'Live 10-Min Drift Capture',
        kind: rec.kind,
        source,
        createdAt: new Date().toISOString(),
        stats: {
          totalPackets: samples.length,
          durationSec,
          meanHz: Number((1000 / meanDeltaMs).toFixed(2)),
          minDeltaMs: Number(Math.min(...deltas).toFixed(2)),
          maxDeltaMs: Number(Math.max(...deltas).toFixed(2)),
          meanDeltaMs: Number(meanDeltaMs.toFixed(2)),
          jitterStdMs: Number(Math.sqrt(variance).toFixed(2)),
          droppedPackets: 0,
          rollDriftDeg: Number(Math.max(...rollDeltas.map(Math.abs)).toFixed(3)),
          pitchDriftDeg: Number(Math.max(...pitchDeltas.map(Math.abs)).toFixed(3)),
          yawDriftDeg: Number(yawDeltas[yawDeltas.length - 1].toFixed(2)),
          rollStdDeg: Number(Math.sqrt(rollDeltas.reduce((a, b) => a + b * b, 0) / rollDeltas.length).toFixed(3)),
          pitchStdDeg: Number(Math.sqrt(pitchDeltas.reduce((a, b) => a + b * b, 0) / pitchDeltas.length).toFixed(3)),
        },
        samplePreview: preview,
      };

      setSavedRuns((prev) => [newRun, ...prev]);
      setActiveRecording(null);
    },
    [source]
  );

  const handleIncomingPacket = useCallback(
    (pkt: TelemetryPacket) => {
      packetRef.current = pkt;
      packetCounterRef.current += 1;

      rateWindowRef.current.push(pkt.hostTimestampMs);
      if (rateWindowRef.current.length > 50) {
        rateWindowRef.current.shift();
      }
      if (rateWindowRef.current.length >= 10) {
        const spanMs = rateWindowRef.current[rateWindowRef.current.length - 1] - rateWindowRef.current[0];
        if (spanMs > 0) {
          setRateHz(((rateWindowRef.current.length - 1) * 1000) / spanMs);
        }
      }

      // Throttle React HUD state updates to ~25 Hz while 3D viewport reads packetRef at full 60fps
      if (packetCounterRef.current % 2 === 0) {
        setLivePacket(pkt);
        setRecentPackets((prev) => {
          const next = [...prev, pkt];
          return next.length > 100 ? next.slice(next.length - 100) : next;
        });
      }

      if (activeRecordingRef.current) {
        const rec = activeRecordingRef.current;
        rec.samples.push(pkt);
        const elapsed = (pkt.hostTimestampMs - rec.startedAtMs) / 1000;
        if (elapsed >= rec.targetSec) {
          finalizeRecording(rec);
        }
      }
    },
    [finalizeRecording]
  );

  // Start / manage 50 Hz simulator when active source is 'simulator'
  useEffect(() => {
    if (source !== 'simulator') {
      simRef.current?.stop();
      return;
    }
    const sim = new Imu50HzSimulator(handleIncomingPacket);
    sim.setMode(simMode);
    sim.setManualTarget(manualEuler);
    sim.start();
    simRef.current = sim;

    return () => {
      sim.stop();
      simRef.current = null;
    };
    // Only re-create simulator when switching source
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, handleIncomingPacket]);

  useEffect(() => {
    simRef.current?.setMode(simMode);
  }, [simMode]);

  useEffect(() => {
    simRef.current?.setManualTarget(manualEuler);
  }, [manualEuler]);

  const handleToggleBle = async () => {
    setBleError(null);
    if (source === 'ble') {
      bleRef.current?.disconnect();
      bleRef.current = null;
      setSource('simulator');
      setBleStatus('');
      return;
    }

    const client = new QwrBleClient({
      onPacket: handleIncomingPacket,
      onStatusChange: (status) => setBleStatus(status),
      onDisconnected: () => {
        setSource('simulator');
        setBleStatus('');
      },
    });
    bleRef.current = client;

    try {
      await client.connect();
      simRef.current?.stop();
      setSource('ble');
    } catch (err) {
      bleRef.current = null;
      const msg = err instanceof Error ? err.message : 'Unable to connect via Web Bluetooth';
      setBleError(msg);
      setSource('simulator');
    }
  };

  const handleCalibrate = () => {
    if (source === 'ble') {
      void bleRef.current?.sendCalibrateCommand();
    } else {
      simRef.current?.triggerCalibration();
    }
  };

  const handleZeroYaw = () => {
    if (source === 'simulator') {
      simRef.current?.zeroYaw();
      if (simMode === 'manual') {
        setManualEuler((prev) => ({ ...prev, yaw: 0 }));
      }
    }
  };

  const navItems: Array<{ id: WorkspaceTab; label: string }> = [
    { id: 'live3d', label: 'Live 3D' },
    { id: 'curriculum', label: 'Curriculum' },
    { id: 'logger', label: 'Rate & Drift' },
    { id: 'wiring', label: 'Wiring & Power' },
    { id: 'cad_repo', label: 'CAD & Repo' },
  ];

  return (
    <div className="min-h-screen bg-[#07090E] text-[#F8FAFC] flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="h-[68px] px-6 border-b border-slate-800 bg-[#07090E] flex items-center justify-between gap-8 no-print">
        {/* Zone 1: Single-line Brand Title */}
        <button
          type="button"
          onClick={() => setActiveTab('live3d')}
          className="font-display text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 hover:text-cyan-400 transition-colors"
        >
          QWR Motion Lab
        </button>

        {/* Zone 2: 5 Concise Single-Line Nav Links */}
        <nav className="flex items-center gap-6 overflow-x-auto">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`text-sm font-medium pb-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-cyan-400 border-cyan-400'
                    : 'text-slate-400 border-transparent hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary Action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={handleToggleBle}
            className={`flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              source === 'ble'
                ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
            }`}
          >
            {source === 'ble' ? (
              <>
                <BluetoothConnected className="w-3.5 h-3.5" />
                Disconnect BLE
              </>
            ) : (
              <>
                <Bluetooth className="w-3.5 h-3.5" />
                Connect BLE
              </>
            )}
          </button>
        </div>
      </header>

      {/* Non-intrusive BLE error or status notice */}
      {(bleError || bleStatus) && (
        <div className="px-6 py-2 border-b border-slate-800 bg-[#111827] flex items-center justify-between text-xs no-print">
          <span className={bleError ? 'text-amber-400' : 'text-cyan-300'}>
            {bleError || bleStatus}
          </span>
          <button
            type="button"
            onClick={() => {
              setBleError(null);
              setBleStatus('');
            }}
            className="text-slate-400 hover:text-slate-200 ml-4 whitespace-nowrap shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Workspace Stage */}
      <main className="flex-1">
        {activeTab === 'live3d' && (
          <LiveOrientationViewport
            packetRef={packetRef}
            livePacket={livePacket}
            source={source}
            simMode={simMode}
            manualEuler={manualEuler}
            rateHz={rateHz}
            onSimModeChange={setSimMode}
            onManualEulerChange={setManualEuler}
            onCalibrate={handleCalibrate}
            onZeroYaw={handleZeroYaw}
          />
        )}

        {activeTab === 'curriculum' && <TeachCurriculumView />}

        {activeTab === 'logger' && (
          <RateAndDriftLogger
            source={source}
            recentPackets={recentPackets}
            activeRecording={activeRecording}
            savedRuns={savedRuns}
            onStartRecording={(kind) =>
              setActiveRecording({
                kind,
                startedAtMs: performance.now(),
                targetSec: kind === 'rate-5m' ? 300 : 600,
                samples: [],
              })
            }
            onStopRecording={() => {
              if (activeRecording) finalizeRecording(activeRecording);
            }}
            onAddBenchmarkRun={(run) => setSavedRuns((prev) => [run, ...prev])}
            onDeleteRun={(id) => setSavedRuns((prev) => prev.filter((r) => r.id !== id))}
          />
        )}

        {activeTab === 'wiring' && (
          <WiringAndPowerView powerConfig={powerConfig} onPowerConfigChange={setPowerConfig} />
        )}

        {activeTab === 'cad_repo' && (
          <div className="flex flex-col">
            <div className="px-6 py-2.5 border-b border-slate-800 bg-[#0B0F17] flex items-center justify-between gap-4 no-print">
              <div className="text-xs text-slate-400">
                Mechanical CAD &amp; Submission Repository
              </div>
              <div className="flex items-center gap-1 bg-[#07090E] p-1 rounded-md border border-slate-800">
                <button
                  type="button"
                  onClick={() => setCadRepoMode('cad')}
                  className={`px-3 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    cadRepoMode === 'cad'
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  3D CAD Enclosure (STEP/STL)
                </button>
                <button
                  type="button"
                  onClick={() => setCadRepoMode('docs')}
                  className={`px-3 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    cadRepoMode === 'docs'
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  Firmware, README &amp; Report
                </button>
              </div>
            </div>
            {cadRepoMode === 'cad' ? (
              <CadEnclosureStudio params={enclosureParams} onParamsChange={setEnclosureParams} />
            ) : (
              <FirmwareAndDocsView savedRuns={savedRuns} powerConfig={powerConfig} />
            )}
          </div>
        )}
      </main>
    </div>
  );
}
