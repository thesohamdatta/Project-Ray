import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { LessonVisualKind } from '../data/teachCurriculum';

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas').getContext('webgl2');
    if (!probe) return true;
    const ext = probe.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
    const gpu = String(probe.getParameter(param));
    probe.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/* -------------------------------------------------------------------------- */
/* 1. Lesson 01: Animated Power Path, Reverse-Polarity & Strapping Pins       */
/* -------------------------------------------------------------------------- */
const PowerFlowAnimator: React.FC = () => {
  const [packVolts, setPackVolts] = useState(4.2);
  const [reversed, setReversed] = useState(false);
  const [pinMode, setPinMode] = useState<'safe' | 'strap'>('safe');
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    let id = 0;
    const tick = () => {
      setPhase((p) => (p + 1.5) % 100);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, []);

  const vinProt = reversed ? 0 : Math.max(0, packVolts - 0.34);
  const ldoOut = reversed ? 0 : vinProt >= 3.28 ? 3.3 : Math.max(0, vinProt - 0.28);
  const brownout = !reversed && ldoOut < 3.0;
  const bootHalted = pinMode === 'strap';
  const running = !reversed && !brownout && !bootHalted;

  return (
    <div className="border border-slate-800 bg-[#0B0F17] rounded-lg p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs font-mono text-cyan-400">Interactive Power &amp; Strapping Simulation</div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setReversed((v) => !v)}
            className={`px-3 py-1.5 rounded border text-xs font-medium transition-colors ${
              reversed
                ? 'border-rose-500 bg-rose-500/20 text-rose-300'
                : 'border-slate-700 bg-[#111827] text-slate-300 hover:border-slate-500'
            }`}
          >
            {reversed ? 'Fault: Cells Reversed!' : 'Test Reverse Polarity'}
          </button>
          <button
            type="button"
            onClick={() => setPinMode((m) => (m === 'safe' ? 'strap' : 'safe'))}
            className={`px-3 py-1.5 rounded border text-xs font-medium transition-colors ${
              pinMode === 'strap'
                ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                : 'border-slate-700 bg-[#111827] text-slate-300 hover:border-slate-500'
            }`}
          >
            {pinMode === 'strap' ? 'I²C on GPIO9 (Boot Trap!)' : 'I²C on GPIO4/5 (Safe)'}
          </button>
        </div>
      </div>

      <label className="flex items-center gap-3 text-xs text-slate-300">
        <span className="w-40 font-mono text-slate-400">3×AA Pack Voltage</span>
        <input
          type="range"
          min={2.9}
          max={4.82}
          step={0.02}
          value={packVolts}
          onChange={(e) => setPackVolts(Number(e.target.value))}
          className="flex-1 accent-cyan-500"
        />
        <span className="w-16 text-right font-mono tabular-nums text-amber-400">{packVolts.toFixed(2)}V</span>
      </label>

      <svg viewBox="0 0 780 180" className="w-full h-44 bg-[#07090E] rounded border border-slate-800">
        {/* Blocks */}
        <rect x="20" y="42" width="120" height="90" rx="6" fill="#111827" stroke={reversed ? '#F43F5E' : '#F59E0B'} strokeWidth="1.5" />
        <text x="80" y="72" textAnchor="middle" fill="#F8FAFC" fontSize="11" fontWeight="bold" fontFamily="monospace">3×AA PACK</text>
        <text x="80" y="92" textAnchor="middle" fill={reversed ? '#F43F5E' : '#F59E0B'} fontSize="12" fontFamily="monospace">
          {reversed ? `-${packVolts.toFixed(2)}V` : `+${packVolts.toFixed(2)}V`}
        </text>
        <text x="80" y="114" textAnchor="middle" fill="#94A3B8" fontSize="9" fontFamily="monospace">
          {reversed ? 'REVERSED!' : 'Alkaline Discharge'}
        </text>

        <rect x="200" y="54" width="130" height="66" rx="6" fill="#111827" stroke={reversed ? '#10B981' : '#06B6D4'} strokeWidth="1.5" />
        <text x="265" y="78" textAnchor="middle" fill="#06B6D4" fontSize="11" fontWeight="bold" fontFamily="monospace">1N5819 SCHOTTKY</text>
        <text x="265" y="96" textAnchor="middle" fill="#CBD5E1" fontSize="10" fontFamily="monospace">
          {reversed ? 'BLOCKING (0 mA)' : 'Vf = -0.34V drop'}
        </text>

        <rect x="390" y="54" width="135" height="66" rx="6" fill="#111827" stroke={brownout ? '#F43F5E' : '#10B981'} strokeWidth="1.5" />
        <text x="457" y="78" textAnchor="middle" fill="#F8FAFC" fontSize="11" fontWeight="bold" fontFamily="monospace">µEC3 3.3V LDO</text>
        <text x="457" y="96" textAnchor="middle" fill={brownout ? '#F43F5E' : '#10B981'} fontSize="11" fontFamily="monospace">
          Out: {ldoOut.toFixed(2)}V
        </text>

        <rect x="585" y="42" width="175" height="90" rx="6" fill="#0F2936" stroke={running ? '#10B981' : '#F43F5E'} strokeWidth="1.5" />
        <text x="672" y="70" textAnchor="middle" fill="#F8FAFC" fontSize="11" fontWeight="bold" fontFamily="monospace">ESP32-C3 + IMU</text>
        <text x="672" y="92" textAnchor="middle" fill={running ? '#10B981' : '#F43F5E'} fontSize="11" fontFamily="monospace">
          {reversed ? 'SAFE (Protected)' : brownout ? 'BROWNOUT (<3.0V)' : bootHalted ? 'STUCK IN BOOTLOADER' : 'STREAMING 50 Hz'}
        </text>
        <text x="672" y="114" textAnchor="middle" fill="#94A3B8" fontSize="9" fontFamily="monospace">
          {pinMode === 'safe' ? 'SDA=GPIO4 · SCL=GPIO5' : 'GPIO9 LOW -> Flash Mode'}
        </text>

        {/* Wires */}
        <line x1="140" y1="87" x2="200" y2="87" stroke="#334155" strokeWidth="2.5" />
        <line x1="330" y1="87" x2="390" y2="87" stroke="#334155" strokeWidth="2.5" />
        <line x1="525" y1="87" x2="585" y2="87" stroke="#334155" strokeWidth="2.5" />

        {/* Animated Electron Pulses when conducting */}
        {!reversed && [0, 25, 50, 75].map((off) => {
          const t = (phase + off) % 100;
          const x = 140 + (t / 100) * 445;
          // Skip inside boxes slightly via simple continuous stream look
          const inGap = (x > 140 && x < 200) || (x > 330 && x < 390) || (x > 525 && x < 585);
          return inGap ? (
            <circle key={off} cx={x} cy={87} r={4} fill={brownout ? '#F59E0B' : '#06B6D4'} />
          ) : null;
        })}
      </svg>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. Lesson 02: Animated I²C Burst Frame & DLPF Aliasing Wave                */
/* -------------------------------------------------------------------------- */
const I2cTimingAnimator: React.FC = () => {
  const [dlpfEnabled, setDlpfEnabled] = useState(true);
  const [tickPhase, setTickPhase] = useState(0);

  useEffect(() => {
    let id = 0;
    const loop = () => {
      setTickPhase((p) => (p + 0.06) % (Math.PI * 2));
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []);

  // Build waveform showing true 1.5 Hz motion + 75 Hz jitter noise
  const wavePath = Array.from({ length: 120 }, (_, i) => {
    const x = 20 + i * 6;
    const t = i * 0.08 + tickPhase;
    const baseMotion = Math.sin(t * 0.9) * 26;
    const hfVibration = dlpfEnabled ? Math.sin(t * 14) * 2.2 : Math.sin(t * 14) * 18;
    const y = 70 - (baseMotion + hfVibration);
    return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ');

  return (
    <div className="border border-slate-800 bg-[#0B0F17] rounded-lg p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs font-mono text-cyan-400">I²C 400 kHz Burst Read &amp; Hardware DLPF Visualizer</div>
        <button
          type="button"
          onClick={() => setDlpfEnabled((v) => !v)}
          className={`px-3 py-1.5 rounded border text-xs font-medium transition-colors ${
            dlpfEnabled
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
              : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
          }`}
        >
          {dlpfEnabled ? 'DLPF_CFG = 3 (44 Hz LPF Active)' : 'DLPF OFF (Vibration Aliasing!)'}
        </button>
      </div>

      {/* I2C Frame Pipeline */}
      <div className="grid grid-cols-5 gap-1.5 text-[11px] font-mono text-center">
        {[
          { label: 'START + 0x68 W', sub: 'Select slave', color: 'border-cyan-500/40 text-cyan-300' },
          { label: 'REG 0x3B', sub: 'ACCEL_XOUT_H', color: 'border-amber-500/40 text-amber-300' },
          { label: 'RESTART + 0x68 R', sub: 'Read mode', color: 'border-cyan-500/40 text-cyan-300' },
          { label: '6B Acc + 2B Temp', sub: 'Bytes 0..7', color: 'border-slate-700 text-slate-200' },
          { label: '6B Gyro + STOP', sub: 'Bytes 8..13 (0.35ms)', color: 'border-emerald-500/40 text-emerald-300' },
        ].map((b) => (
          <div key={b.label} className={`border rounded p-2 bg-[#07090E] ${b.color}`}>
            <div className="font-semibold truncate">{b.label}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">{b.sub}</div>
          </div>
        ))}
      </div>

      {/* Animated Signal Waveform */}
      <svg viewBox="0 0 760 140" className="w-full h-36 bg-[#07090E] rounded border border-slate-800">
        <line x1="20" y1="70" x2="740" y2="70" stroke="#1E293B" strokeDasharray="4 4" />
        <path d={wavePath} fill="none" stroke={dlpfEnabled ? '#10B981' : '#F43F5E'} strokeWidth="2.2" />
        <text x="28" y="22" fill="#94A3B8" fontSize="11" fontFamily="monospace">
          {dlpfEnabled
            ? 'Filtered Gyro Signal @ 100 Hz (44 Hz DLPF cleanly rejects 75 Hz vibration)'
            : 'Unfiltered Gyro Signal (75 Hz motor/hand vibration folds into false drift!)'}
        </text>
      </svg>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. Lesson 03: Real Three.js 3D Gimbal Lock vs. Madgwick Quaternion Lab     */
/* -------------------------------------------------------------------------- */
const Quaternion3dVisualizer: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<'quaternion' | 'euler'>('quaternion');
  const [pitchDeg, setPitchDeg] = useState(30);
  const [yawSpin, setYawSpin] = useState(0);
  const [rollSpin, setRollSpin] = useState(0);
  const stateRef = useRef({ mode, pitchDeg, yawSpin, rollSpin });
  stateRef.current = { mode, pitchDeg, yawSpin, rollSpin };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    const isSoftwareGl = detectSoftwareGl();
    const w = container.clientWidth || 640;
    const h = container.clientHeight || 290;

    const renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x07090e);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 100);
    camera.position.set(4.8, 3.6, 5.4);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;

    scene.add(new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.7));
    const dir = new THREE.DirectionalLight(0xfff7ed, 2.0);
    dir.position.set(5, 8, 6);
    scene.add(dir);

    scene.add(new THREE.GridHelper(10, 10, 0x334155, 0x1e293b));

    // Outer Yaw Gimbal Ring (Cyan)
    const yawGroup = new THREE.Group();
    const yawRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.1, 0.055, 16, 48),
      new THREE.MeshStandardMaterial({ color: 0x06b6d4, metalness: 0.7, roughness: 0.25 })
    );
    yawRing.rotation.x = Math.PI / 2;
    yawGroup.add(yawRing);
    scene.add(yawGroup);

    // Middle Pitch Gimbal Ring (Amber)
    const pitchGroup = new THREE.Group();
    const pitchRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.72, 0.055, 16, 48),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.7, roughness: 0.25 })
    );
    pitchRing.rotation.y = Math.PI / 2;
    pitchGroup.add(pitchRing);
    yawGroup.add(pitchGroup);

    // Inner Roll Gimbal Ring (Rose) + PCB block
    const rollGroup = new THREE.Group();
    const rollRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.34, 0.055, 16, 48),
      new THREE.MeshStandardMaterial({ color: 0xf43f5e, metalness: 0.7, roughness: 0.25 })
    );
    const pcb = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.14, 1.0),
      new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.45, metalness: 0.2 })
    );
    const shield = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.18, 0.7),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.2, metalness: 0.9 })
    );
    shield.position.set(-0.2, 0.14, 0);
    rollGroup.add(rollRing, pcb, shield);
    pitchGroup.add(rollGroup);

    // Quaternion free-flying sibling board (used when mode === 'quaternion')
    const quatBoard = new THREE.Group();
    const qPcb = pcb.clone();
    const qShield = shield.clone();
    const qRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.6, 0.05, 16, 48),
      new THREE.MeshStandardMaterial({ color: 0x10b981, metalness: 0.6, roughness: 0.3 })
    );
    qRing.rotation.x = Math.PI / 2;
    quatBoard.add(qPcb, qShield, qRing);
    quatBoard.add(new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 0), 1.9, 0xf43f5e, 0.25, 0.12));
    quatBoard.add(new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 0), 1.6, 0x10b981, 0.25, 0.12));
    quatBoard.add(new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, 0), 1.9, 0x06b6d4, 0.25, 0.12));
    scene.add(quatBoard);

    const _e = new THREE.Euler();
    const _q = new THREE.Quaternion();
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) frameId = window.setTimeout(poll, 5);
        else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const s = stateRef.current;
      const showEuler = s.mode === 'euler';
      yawGroup.visible = showEuler;
      quatBoard.visible = !showEuler;

      if (showEuler) {
        yawGroup.rotation.y = THREE.MathUtils.degToRad(s.yawSpin);
        pitchGroup.rotation.x = THREE.MathUtils.degToRad(s.pitchDeg);
        rollGroup.rotation.z = THREE.MathUtils.degToRad(s.rollSpin);
      } else {
        _e.set(
          THREE.MathUtils.degToRad(s.pitchDeg),
          THREE.MathUtils.degToRad(s.yawSpin),
          THREE.MathUtils.degToRad(s.rollSpin),
          'YXZ'
        );
        _q.setFromEuler(_e);
        quatBoard.quaternion.copy(_q);
      }

      controls.update();
      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };
    tick();

    const ro = new ResizeObserver(() => {
      if (!container || disposed) return;
      const nw = container.clientWidth || 640;
      const nh = container.clientHeight || 290;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
    };
  }, []);

  const isLocked = mode === 'euler' && Math.abs(pitchDeg) >= 88;

  return (
    <div className="border border-slate-800 bg-[#0B0F17] rounded-lg p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-mono text-cyan-400">
          3D Gimbal Lock vs. Unit Quaternion Interactive Lab
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMode('euler')}
            className={`px-3 py-1 rounded text-xs font-medium border transition-colors ${
              mode === 'euler'
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                : 'border-slate-700 bg-[#111827] text-slate-300'
            }`}
          >
            Euler Gimbals (Try 90° Pitch!)
          </button>
          <button
            type="button"
            onClick={() => setMode('quaternion')}
            className={`px-3 py-1 rounded text-xs font-medium border transition-colors ${
              mode === 'quaternion'
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                : 'border-slate-700 bg-[#111827] text-slate-300'
            }`}
          >
            Madgwick Quaternion
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('euler');
              setPitchDeg(90);
            }}
            className="px-2.5 py-1 rounded border border-rose-500/40 bg-rose-500/10 text-rose-300 text-xs font-mono"
          >
            Trigger 90° Lock
          </button>
        </div>
      </div>

      <div ref={mountRef} className="w-full h-[290px] rounded border border-slate-800 overflow-hidden cursor-grab" />

      {isLocked && (
        <div className="text-xs font-mono text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded px-3 py-2">
          GIMBAL LOCK AT 90° PITCH: Notice Cyan (Yaw) and Rose (Roll) rings collapsed onto the exact same plane—changing Yaw and Roll now spins the board on the same axis! Switch to Madgwick Quaternion to recover 3 independent DoF.
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <label className="flex items-center gap-2 text-slate-300">
          <span className="w-16 font-mono text-amber-400">Pitch</span>
          <input type="range" min={-90} max={90} value={pitchDeg} onChange={(e) => setPitchDeg(Number(e.target.value))} className="flex-1 accent-amber-500" />
          <span className="w-10 text-right font-mono tabular-nums">{pitchDeg}°</span>
        </label>
        <label className="flex items-center gap-2 text-slate-300">
          <span className="w-16 font-mono text-cyan-400">Yaw</span>
          <input type="range" min={-180} max={180} value={yawSpin} onChange={(e) => setYawSpin(Number(e.target.value))} className="flex-1 accent-cyan-500" />
          <span className="w-10 text-right font-mono tabular-nums">{yawSpin}°</span>
        </label>
        <label className="flex items-center gap-2 text-slate-300">
          <span className="w-16 font-mono text-rose-400">Roll</span>
          <input type="range" min={-180} max={180} value={rollSpin} onChange={(e) => setRollSpin(Number(e.target.value))} className="flex-1 accent-rose-500" />
          <span className="w-10 text-right font-mono tabular-nums">{rollSpin}°</span>
        </label>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. Lesson 04: Animated BLE 20-Byte Packet vs. 95-Byte Fragmentation        */
/* -------------------------------------------------------------------------- */
const BleMtuAnimator: React.FC = () => {
  const [format, setFormat] = useState<'binary20' | 'json95'>('binary20');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let id = 0;
    const loop = () => {
      setTick((t) => (t + 0.8) % 100);
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <div className="border border-slate-800 bg-[#0B0F17] rounded-lg p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-mono text-cyan-400">20 ms BLE Connection Interval Simulator (50 Hz Target)</div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFormat('binary20')}
            className={`px-3 py-1.5 rounded border text-xs font-medium transition-colors ${
              format === 'binary20'
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                : 'border-slate-700 bg-[#111827] text-slate-300'
            }`}
          >
            20-Byte Binary Struct (Optimal)
          </button>
          <button
            type="button"
            onClick={() => setFormat('json95')}
            className={`px-3 py-1.5 rounded border text-xs font-medium transition-colors ${
              format === 'json95'
                ? 'border-rose-500/50 bg-rose-500/15 text-rose-300'
                : 'border-slate-700 bg-[#111827] text-slate-300'
            }`}
          >
            95-Byte JSON String (Fragmented)
          </button>
        </div>
      </div>

      <svg viewBox="0 0 760 155" className="w-full h-40 bg-[#07090E] rounded border border-slate-800">
        {/* Interval tick markers every 20 ms */}
        {[80, 250, 420, 590].map((x, i) => (
          <g key={x}>
            <line x1={x} y1="22" x2={x} y2="128" stroke="#1E293B" strokeDasharray="4 4" />
            <text x={x} y="144" textAnchor="middle" fill="#64748B" fontSize="10" fontFamily="monospace">
              t = {i * 20}ms
            </text>
          </g>
        ))}

        <text x="20" y="22" fill="#94A3B8" fontSize="11" fontFamily="monospace">
          {format === 'binary20'
            ? '1 ATT Notify Packet (20B payload <= 23B MTU) -> Clean 50.0 Hz delivery'
            : '5 Fragmented Chunks (~95B JSON) -> Spills across 20ms slots causing jitter & dropped frames'}
        </text>

        {format === 'binary20' ? (
          [0, 1, 2, 3].map((slot) => {
            const x = 85 + slot * 170 + (tick / 100) * 35;
            return (
              <g key={slot}>
                <rect x={x} y="54" width="68" height="34" rx="4" fill="#06B6D4" fillOpacity="0.2" stroke="#06B6D4" />
                <text x={x + 34} y="75" textAnchor="middle" fill="#F8FAFC" fontSize="10" fontFamily="monospace">
                  20B #{slot + 1}
                </text>
              </g>
            );
          })
        ) : (
          [0, 1, 2, 3, 4].map((frag) => {
            const x = 85 + frag * 52 + (tick / 100) * 90;
            return (
              <g key={frag}>
                <rect x={x} y="54" width="44" height="34" rx="4" fill="#F43F5E" fillOpacity="0.2" stroke="#F43F5E" />
                <text x={x + 22} y="75" textAnchor="middle" fill="#FDA4AF" fontSize="10" fontFamily="monospace">
                  P1.{frag + 1}
                </text>
              </g>
            );
          })
        )}
      </svg>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. Lesson 05: Real Three.js 3D FDM Snap-Fit Anisotropy & Clearance Demo    */
/* -------------------------------------------------------------------------- */
const Fdm3dCutawayVisualizer: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [orientation, setOrientation] = useState<'xy-flat' | 'z-vertical'>('xy-flat');
  const [clearanceMm, setClearanceMm] = useState(0.4);
  const stateRef = useRef({ orientation, clearanceMm });
  stateRef.current = { orientation, clearanceMm };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    const isSoftwareGl = detectSoftwareGl();
    const w = container.clientWidth || 640;
    const h = container.clientHeight || 280;

    const renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x07090e);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 100);
    camera.position.set(4.5, 3.4, 5.2);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;

    scene.add(new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.7));
    const dir = new THREE.DirectionalLight(0xfff7ed, 2.0);
    dir.position.set(5, 8, 6);
    scene.add(dir);
    scene.add(new THREE.GridHelper(10, 10, 0x334155, 0x1e293b));

    // Left: Battery Holder Wall (Dark Charcoal) + Enclosure Wall showing gap
    const holderBlock = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 1.4, 2.2),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 })
    );
    holderBlock.position.set(-1.3, 0.7, 0);
    scene.add(holderBlock);

    const wallMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 1.8, 2.4),
      new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.4, transparent: true, opacity: 0.85 })
    );
    wallMesh.position.set(-0.2, 0.9, 0);
    scene.add(wallMesh);

    // Right: Animated Snap-Fit Cantilever Arm demonstrating layer stress
    const armPivot = new THREE.Group();
    armPivot.position.set(1.2, 0.25, 0);
    const armMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.4 });
    const armBar = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.8, 0.8), armMat);
    armBar.position.set(0, 0.9, 0);
    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.8), armMat);
    hook.position.set(-0.1, 1.75, 0);
    // Layer seam plane indicator
    const seamRing = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.04, 0.86),
      new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xf43f5e, emissiveIntensity: 0.8 })
    );
    seamRing.position.set(0, 0.35, 0);
    armPivot.add(armBar, hook, seamRing);
    scene.add(armPivot);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) frameId = window.setTimeout(poll, 5);
        else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const t = clock.getElapsedTime();
      const s = stateRef.current;

      // Update visible clearance gap between holderBlock right edge (-0.5) and wallMesh left edge
      wallMesh.position.x = -0.5 + s.clearanceMm * 0.65 + 0.2;

      // Oscillate snap-fit deflection
      const flex = Math.sin(t * 2.5) * 0.14;
      armPivot.rotation.z = flex;

      if (s.orientation === 'z-vertical') {
        armMat.color.setHex(0xf59e0b);
        seamRing.visible = true;
      } else {
        armMat.color.setHex(0x10b981);
        seamRing.visible = false;
      }

      controls.update();
      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };
    tick();

    const ro = new ResizeObserver(() => {
      if (!container || disposed) return;
      const nw = container.clientWidth || 640;
      const nh = container.clientHeight || 280;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
    };
  }, []);

  return (
    <div className="border border-slate-800 bg-[#0B0F17] rounded-lg p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-mono text-cyan-400">
          3D FDM Clearance &amp; Snap-Fit Layer Anisotropy Visualizer
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setOrientation('xy-flat')}
            className={`px-3 py-1 rounded text-xs font-medium border transition-colors ${
              orientation === 'xy-flat'
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                : 'border-slate-700 bg-[#111827] text-slate-300'
            }`}
          >
            XY-Flat Print (Strong Continuous Strands)
          </button>
          <button
            type="button"
            onClick={() => setOrientation('z-vertical')}
            className={`px-3 py-1 rounded text-xs font-medium border transition-colors ${
              orientation === 'z-vertical'
                ? 'border-rose-500/50 bg-rose-500/15 text-rose-300'
                : 'border-slate-700 bg-[#111827] text-slate-300'
            }`}
          >
            Vertical Z Print (Shear Break Risk)
          </button>
        </div>
      </div>

      <div ref={mountRef} className="w-full h-[280px] rounded border border-slate-800 overflow-hidden cursor-grab" />

      <label className="flex items-center gap-3 text-xs text-slate-300">
        <span className="w-44 font-mono text-slate-400">Wall-to-Holder Clearance</span>
        <input
          type="range"
          min={0.05}
          max={0.8}
          step={0.05}
          value={clearanceMm}
          onChange={(e) => setClearanceMm(Number(e.target.value))}
          className="flex-1 accent-cyan-500"
        />
        <span className="w-28 text-right font-mono tabular-nums text-cyan-300">
          {clearanceMm.toFixed(2)} mm ({clearanceMm < 0.2 ? 'Tight/Crush' : clearanceMm <= 0.45 ? 'Snug Fit' : 'Loose'})
        </span>
      </label>
    </div>
  );
};

export const LessonVisualizerStage: React.FC<{ kind: LessonVisualKind }> = ({ kind }) => {
  switch (kind) {
    case 'power-flow':
      return <PowerFlowAnimator />;
    case 'i2c-timing':
      return <I2cTimingAnimator />;
    case 'quaternion-3d':
      return <Quaternion3dVisualizer />;
    case 'ble-mtu':
      return <BleMtuAnimator />;
    case 'fdm-cutaway':
      return <Fdm3dCutawayVisualizer />;
  }
};
