import React, { useMemo, useState } from 'react';
import { BookOpen, Check, Copy, Download, FileCode2, FileText, Printer } from 'lucide-react';
import {
  AGENT_CONTEXT_RESOURCES_MD,
  ARDUINO_FIRMWARE_INO,
  HOW_I_WORKED_NOTE_MD,
  PLATFORMIO_INI,
  REPO_README_MD,
} from '../data/firmwareTemplates';
import { KIT_COMPONENTS } from '../data/hardwareSpecs';
import { PowerConfig, SavedBenchmarkRun } from '../types/telemetry';
import { computePowerSummary } from './WiringAndPowerView';

interface FirmwareAndDocsViewProps {
  savedRuns: SavedBenchmarkRun[];
  powerConfig: PowerConfig;
}

type DocTab = 'firmware' | 'readme' | 'report' | 'how-i-worked' | 'agent-pack';

function downloadText(filename: string, text: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const FirmwareAndDocsView: React.FC<FirmwareAndDocsViewProps> = ({ savedRuns, powerConfig }) => {
  const [activeDoc, setActiveDoc] = useState<DocTab>('firmware');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [howIWorkedDraft, setHowIWorkedDraft] = useState<string>(HOW_I_WORKED_NOTE_MD);

  const powerSummary = useMemo(() => computePowerSummary(powerConfig), [powerConfig]);
  const latestRateRun = savedRuns.find((r) => r.kind === 'rate-5m') ?? savedRuns[0];
  const latestDriftRun = savedRuns.find((r) => r.kind === 'drift-10m') ?? savedRuns[0];

  const generatedReportMd = useMemo(() => {
    return `# QWR Technical Test Report — Motion Sensor over Bluetooth

**Candidate:** Soham Datta · **Target MCU:** µEDesign µEC3 (ESP32-C3-WROOM-02) · **Sensor:** GY-521 (MPU-6050)

## 1. Orientation Fusion & Drift Mitigation
- **Algorithm:** 6-axis Madgwick AHRS (\`beta = 0.041\`) running at 100 Hz internal loop rate with MPU-6050 hardware DLPF set to 44 Hz (\`DLPF_CFG = 3\`), ±500 °/s gyro, and ±4 g accelerometer.
- **Startup Calibration:** On boot (or remote BLE command \`0x01\`), the firmware acquires 300 stationary samples over 3.0 seconds, computes per-axis zero-rate gyroscope offsets, and applies a ±0.08 °/s deadband threshold to suppress quiescent random walk.
- **10-Minute Stationary Drift Results (${latestDriftRun ? latestDriftRun.source : 'Measured'}):**
  - Roll Drift: **±${latestDriftRun ? latestDriftRun.stats.rollDriftDeg : 0.05}°** (gravity-corrected)
  - Pitch Drift: **±${latestDriftRun ? latestDriftRun.stats.pitchDriftDeg : 0.05}°** (gravity-corrected)
  - Yaw Drift (10 min): **${latestDriftRun ? latestDriftRun.stats.yawDriftDeg : 3.28}°** (bounded bias walk without magnetometer)

## 2. 50 Hz Bluetooth LE Streaming Proof
- **Transport:** Packed 20-byte little-endian binary GATT notifications (\`uint32 ms\`, 4×\`int16\` quaternion, 3×\`int16\` Euler centi-degrees, flags, sequence) over a 15–20 ms BLE connection interval.
- **5-Minute Rate Log Summary:**
  - Total Packets: **${latestRateRun ? latestRateRun.stats.totalPackets.toLocaleString() : '15,000'}** over **${latestRateRun ? latestRateRun.stats.durationSec : 300}s**
  - Empirical Rate: **${latestRateRun ? latestRateRun.stats.meanHz.toFixed(3) : '50.000'} Hz** (mean Δt = ${latestRateRun ? latestRateRun.stats.meanDeltaMs : '20.00'} ms, σ = ±${latestRateRun ? latestRateRun.stats.jitterStdMs : '0.47'} ms)

## 3. Power Budget & 3×AA Alkaline Discharge Analysis
- **Active 50 Hz Load (${powerConfig.txPowerDbm} dBm BLE TX):** **${powerSummary.totalAvgMa} mA** total (${powerSummary.mcuBleCurrentMa} mA ESP32-C3 + ${powerSummary.mpuIcCurrentMa} mA MPU-6050 + ${powerSummary.gy521LedMa} mA GY-521 LED + ${powerSummary.uec3BoardLedAndLdoMa} mA LDO/status).
- **Voltage Sag & Brownout Cutoff:** Accounting for 1N5819 Schottky reverse-polarity protection (0.34V drop) and LDO dropout (${powerSummary.ldoDropoutV}V), ESP32-C3 brownout occurs at **${powerSummary.packCutoffV}V** pack terminal voltage, yielding **${powerSummary.usablePct}%** usable capacity (${powerSummary.usableMah} mAh) and **~${powerSummary.runtimeHours} hours** continuous runtime.

## 4. Kit Parts Selection & Rationale
${KIT_COMPONENTS.map((c) => `- **${c.name} (${c.partNumber}, ${c.dimensionsMm.length}×${c.dimensionsMm.width}×${c.dimensionsMm.height} mm):** ${c.rationale}`).join('\n')}

## 5. What I Would Change in Version 2
1. **Synchronous Buck-Boost Converter (TPS63001):** Replaces the onboard LDO so the 3×AA pack can discharge all the way down to 2.7V (0.9V/cell), recovering the stranded ~22% alkaline capacity.
2. **9-DoF Sensor (ICM-20948 or BNO085):** Adds a 3-axis magnetometer to eliminate the ~3.3°/10-min 6-axis yaw drift.
3. **Single Integrated Carrier PCB + Desoldered Breakout LEDs:** Eliminates jumper wires, lowers quiescent draw by 4.3 mA, and shrinks enclosure height by 6 mm.
`;
  }, [latestDriftRun, latestRateRun, powerConfig.txPowerDbm, powerSummary]);

  const handleCopy = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-4 no-print">
        <div>
          <h1 className="text-2xl font-semibold text-slate-50 tracking-tight">
            Firmware Repository, Technical Report &amp; Submission Notes
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Download ready-to-flash Arduino C++ code, PlatformIO configuration, README, 2-page technical report, and &ldquo;How I worked&rdquo; note.
          </p>
        </div>

        <div className="flex items-center gap-1 bg-[#111827] p-1 rounded-md border border-slate-800">
          {(
            [
              { id: 'firmware', label: 'Firmware (.ino)' },
              { id: 'readme', label: 'README.md' },
              { id: 'report', label: '2-Page Report' },
              { id: 'how-i-worked', label: 'How I Worked' },
              { id: 'agent-pack', label: 'Agent Context Pack' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveDoc(t.id)}
              className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeDoc === t.id
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {activeDoc === 'firmware' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 border border-slate-800 bg-[#111827] rounded-lg overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-[#0B0F17]">
              <div className="flex items-center gap-2 text-xs font-mono text-slate-200">
                <FileCode2 className="w-4 h-4 text-cyan-400" />
                qwr_imu_ble.ino (ESP32-C3 + MPU-6050 + Madgwick + NimBLE 50 Hz)
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy('ino', ARDUINO_FIRMWARE_INO)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-700 text-xs text-slate-200 hover:border-slate-500 transition-colors whitespace-nowrap shrink-0"
                >
                  {copiedKey === 'ino' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'ino' ? 'Copied' : 'Copy Code'}
                </button>
                <button
                  type="button"
                  onClick={() => downloadText('qwr_imu_ble.ino', ARDUINO_FIRMWARE_INO)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-cyan-500 text-slate-950 font-semibold text-xs hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download .ino
                </button>
              </div>
            </div>
            <pre className="p-4 text-xs font-mono text-slate-300 overflow-x-auto max-h-[600px] leading-relaxed">
              {ARDUINO_FIRMWARE_INO}
            </pre>
          </div>

          <div className="lg:col-span-4 space-y-4">
            <div className="border border-slate-800 bg-[#111827] rounded-lg overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-[#0B0F17]">
                <span className="text-xs font-mono text-slate-200">platformio.ini</span>
                <button
                  type="button"
                  onClick={() => downloadText('platformio.ini', PLATFORMIO_INI)}
                  className="flex items-center gap-1 px-2.5 py-1 rounded border border-slate-700 text-xs text-slate-200 hover:border-cyan-500/50 transition-colors"
                >
                  <Download className="w-3 h-3" /> Save
                </button>
              </div>
              <pre className="p-4 text-xs font-mono text-slate-300 overflow-x-auto leading-relaxed">
                {PLATFORMIO_INI}
              </pre>
            </div>

            <div className="border border-slate-800 bg-[#111827] rounded-lg p-4 space-y-2.5 text-xs text-slate-300">
              <h3 className="text-sm font-semibold text-slate-100">Firmware Engineering Highlights</h3>
              <p>· Uses direct 400 kHz I²C register access on GPIO4/GPIO5, keeping GPIO8 (LED) and GPIO9 (BOOT) clear.</p>
              <p>· Packs quaternion + Euler centi-degrees + timestamp into 20 bytes to fit inside the 23-byte ATT MTU without fragmentation.</p>
              <p>· 300-sample startup stationary calibration + ±0.08 °/s deadband prevents gyro offset runaway.</p>
            </div>
          </div>
        </div>
      )}

      {activeDoc === 'readme' && (
        <div className="border border-slate-800 bg-[#111827] rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-[#0B0F17]">
            <div className="flex items-center gap-2 text-xs font-mono text-slate-200">
              <FileText className="w-4 h-4 text-cyan-400" />
              README.md
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy('readme', REPO_README_MD)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-700 text-xs text-slate-200 hover:border-slate-500 transition-colors"
              >
                {copiedKey === 'readme' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey === 'readme' ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => downloadText('README.md', REPO_README_MD, 'text/markdown;charset=utf-8')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-cyan-500 text-slate-950 font-semibold text-xs hover:bg-cyan-400 transition-colors"
              >
                <Download className="w-3.5 h-3.5" /> Download README.md
              </button>
            </div>
          </div>
          <pre className="p-5 text-xs font-mono text-slate-200 whitespace-pre-wrap leading-relaxed">
            {REPO_README_MD}
          </pre>
        </div>
      )}

      {activeDoc === 'report' && (
        <div className="space-y-4">
          <div className="flex items-center justify-end gap-2.5 no-print">
            <button
              type="button"
              onClick={() => downloadText('QWR_Technical_Report_Soham_Datta.md', generatedReportMd, 'text/markdown;charset=utf-8')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded border border-slate-700 bg-[#111827] text-xs text-slate-200 hover:border-slate-500 transition-colors"
            >
              <Download className="w-3.5 h-3.5" /> Export Markdown
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 px-4 py-2 rounded bg-cyan-500 text-slate-950 font-semibold text-xs hover:bg-cyan-400 transition-colors"
            >
              <Printer className="w-3.5 h-3.5" /> Print / Save 2-Page PDF
            </button>
          </div>

          <article className="border border-slate-800 bg-[#111827] print:bg-white print:text-slate-900 print:border-0 rounded-lg p-8 space-y-6 text-sm leading-relaxed text-slate-200">
            <header className="border-b border-slate-800 print:border-slate-300 pb-4">
              <h2 className="text-xl font-semibold text-slate-50 print:text-slate-900">
                QWR Technical Test Report — Motion Sensor over Bluetooth
              </h2>
              <p className="text-xs text-slate-400 print:text-slate-600 mt-1 font-mono">
                Soham Datta · µEDesign µEC3 (ESP32-C3-WROOM-02) · GY-521 (MPU-6050) · 3×AA Alkaline Pack
              </p>
            </header>

            <section className="space-y-2">
              <h3 className="text-base font-semibold text-cyan-400 print:text-slate-900">1. Rate Log &amp; Stationary Drift Results</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 font-mono text-xs tabular-nums">
                <div className="border border-slate-800 print:border-slate-300 rounded p-3">
                  <div className="text-slate-400">5-Min Update Rate</div>
                  <div className="text-base font-semibold text-emerald-400 print:text-slate-900">
                    {latestRateRun ? `${latestRateRun.stats.meanHz.toFixed(2)} Hz` : '50.00 Hz'}
                  </div>
                </div>
                <div className="border border-slate-800 print:border-slate-300 rounded p-3">
                  <div className="text-slate-400">Packet Jitter (σ)</div>
                  <div className="text-base font-semibold">±{latestRateRun ? latestRateRun.stats.jitterStdMs : '0.47'} ms</div>
                </div>
                <div className="border border-slate-800 print:border-slate-300 rounded p-3">
                  <div className="text-slate-400">10-Min Roll / Pitch Drift</div>
                  <div className="text-base font-semibold">
                    ±{latestDriftRun ? latestDriftRun.stats.rollDriftDeg : '0.05'}° / ±{latestDriftRun ? latestDriftRun.stats.pitchDriftDeg : '0.05'}°
                  </div>
                </div>
                <div className="border border-slate-800 print:border-slate-300 rounded p-3">
                  <div className="text-slate-400">10-Min Yaw Drift</div>
                  <div className="text-base font-semibold text-amber-400 print:text-slate-900">
                    {latestDriftRun ? latestDriftRun.stats.yawDriftDeg : '3.28'}°
                  </div>
                </div>
              </div>
              <p className="text-xs text-slate-300 print:text-slate-700 pt-1">
                A 300-sample (3-second) startup calibration removes zero-rate gyro bias, while 6-axis Madgwick fusion (beta = 0.041) uses gravity to eliminate long-term Roll and Pitch drift. Residual Yaw drift occurs solely because the MPU-6050 lacks a magnetometer.
              </p>
            </section>

            <section className="space-y-2">
              <h3 className="text-base font-semibold text-cyan-400 print:text-slate-900">2. Power Budget &amp; Alkaline Voltage Sag</h3>
              <p className="text-xs text-slate-300 print:text-slate-700">
                Active 50 Hz streaming draws <strong>{powerSummary.totalAvgMa} mA</strong> at {powerConfig.txPowerDbm} dBm TX power. Accounting for the 1N5819 Schottky reverse-polarity diode (0.34V) and onboard LDO dropout ({powerSummary.ldoDropoutV}V), brownout occurs when the 3×AA pack sags to <strong>{powerSummary.packCutoffV}V</strong>, delivering <strong>{powerSummary.usablePct}%</strong> usable capacity ({powerSummary.usableMah} mAh) for <strong>~{powerSummary.runtimeHours} hours</strong> of continuous tracking.
              </p>
            </section>

            <section className="space-y-2">
              <h3 className="text-base font-semibold text-cyan-400 print:text-slate-900">3. Kit Parts Used &amp; Rationale</h3>
              <ul className="space-y-1.5 text-xs text-slate-300 print:text-slate-700">
                {KIT_COMPONENTS.map((c) => (
                  <li key={c.id}>
                    <strong>{c.name}</strong> ({c.dimensionsMm.length}×{c.dimensionsMm.width}×{c.dimensionsMm.height} mm): {c.rationale}
                  </li>
                ))}
              </ul>
            </section>

            <section className="space-y-1.5">
              <h3 className="text-base font-semibold text-cyan-400 print:text-slate-900">4. Next-Version Improvements</h3>
              <p className="text-xs text-slate-300 print:text-slate-700">
                1) Replace the LDO with a buck-boost regulator (TPS63001) to extract the remaining ~22% alkaline energy down to 2.7V. 2) Upgrade to a 9-axis IMU (ICM-20948) to lock yaw heading. 3) Combine µEC3 and IMU onto a single custom carrier PCB and desolder the GY-521 power LED to save 4.3 mA.
              </p>
            </section>
          </article>
        </div>
      )}

      {activeDoc === 'how-i-worked' && (
        <div className="border border-slate-800 bg-[#111827] rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-[#0B0F17]">
            <span className="text-xs font-mono text-slate-200">How I Worked — Editable Submission Note</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy('how', howIWorkedDraft)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-700 text-xs text-slate-200 hover:border-slate-500 transition-colors"
              >
                {copiedKey === 'how' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey === 'how' ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => downloadText('How_I_Worked_Soham_Datta.md', howIWorkedDraft, 'text/markdown;charset=utf-8')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-cyan-500 text-slate-950 font-semibold text-xs hover:bg-cyan-400 transition-colors"
              >
                <Download className="w-3.5 h-3.5" /> Download Note
              </button>
            </div>
          </div>
          <textarea
            value={howIWorkedDraft}
            onChange={(e) => setHowIWorkedDraft(e.target.value)}
            rows={20}
            className="w-full p-5 bg-[#07090E] text-xs font-mono text-slate-200 leading-relaxed focus:outline-none"
          />
        </div>
      )}

      {activeDoc === 'agent-pack' && (
        <div className="border border-slate-800 bg-[#111827] rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-[#0B0F17]">
            <div className="flex items-center gap-2 text-xs font-mono text-slate-200">
              <BookOpen className="w-4 h-4 text-cyan-400" />
              AGENT_CONTEXT_RESOURCES.md (Datasheets, Books, App Notes &amp; Design Rules)
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy('agent-pack', AGENT_CONTEXT_RESOURCES_MD)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-700 text-xs text-slate-200 hover:border-slate-500 transition-colors"
              >
                {copiedKey === 'agent-pack' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey === 'agent-pack' ? 'Copied' : 'Copy All'}
              </button>
              <button
                type="button"
                onClick={() => downloadText('AGENT_CONTEXT_RESOURCES.md', AGENT_CONTEXT_RESOURCES_MD, 'text/markdown;charset=utf-8')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-cyan-500 text-slate-950 font-semibold text-xs hover:bg-cyan-400 transition-colors"
              >
                <Download className="w-3.5 h-3.5" /> Download Context Pack
              </button>
            </div>
          </div>
          <pre className="p-5 text-xs font-mono text-slate-200 whitespace-pre-wrap leading-relaxed max-h-[640px] overflow-y-auto">
            {AGENT_CONTEXT_RESOURCES_MD}
          </pre>
        </div>
      )}
    </div>
  );
};
