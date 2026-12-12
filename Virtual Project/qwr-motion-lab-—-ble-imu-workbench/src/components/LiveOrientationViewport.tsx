import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Compass, Crosshair, Eye, RotateCcw, Sliders } from 'lucide-react';
import { EulerAnglesDeg, SimMotionMode, TelemetryPacket, TelemetrySource } from '../types/telemetry';

interface LiveOrientationViewportProps {
  packetRef: React.MutableRefObject<TelemetryPacket>;
  livePacket: TelemetryPacket;
  source: TelemetrySource;
  simMode: SimMotionMode;
  manualEuler: EulerAnglesDeg;
  rateHz: number;
  onSimModeChange: (mode: SimMotionMode) => void;
  onManualEulerChange: (next: EulerAnglesDeg) => void;
  onCalibrate: () => void;
  onZeroYaw: () => void;
}

type CameraPreset = 'iso' | 'front-roll' | 'side-pitch' | 'top-yaw';

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number]; label: string }> = {
  iso: { pos: [8.8, 6.2, 9.6], target: [0, 0.3, 0], label: '3D Isometric' },
  'front-roll': { pos: [0, 0.4, 12.2], target: [0, 0.3, 0], label: 'Front (Roll 30°)' },
  'side-pitch': { pos: [12.2, 0.4, 0], target: [0, 0.3, 0], label: 'Side (Pitch 30°)' },
  'top-yaw': { pos: [0, 12.8, 0.01], target: [0, 0, 0], label: 'Top (Yaw)' },
};

// Reusable math objects outside animation loop (zero GC)
const _targetQuat = new THREE.Quaternion();
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();

function createLabelTexture(title: string, subtitle: string, bg: string, fg: string, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 492, 236);

  ctx.fillStyle = fg;
  ctx.font = 'bold 40px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 112);

  ctx.fillStyle = accent;
  ctx.font = 'bold 26px monospace';
  ctx.fillText(subtitle, 256, 168);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createProtractorRingTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  const rOuter = 470;

  ctx.clearRect(0, 0, size, size);

  // Outer calibrated ring
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, rOuter, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(6, 182, 212, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, rOuter - 28, 0, Math.PI * 2);
  ctx.stroke();

  // Degree tick marks every 5 deg, major labels every 30 deg
  for (let deg = 0; deg < 360; deg += 5) {
    const rad = (deg * Math.PI) / 180;
    const isMajor30 = deg % 30 === 0;
    const isMid15 = deg % 15 === 0;
    const inner = isMajor30 ? rOuter - 30 : isMid15 ? rOuter - 20 : rOuter - 10;

    ctx.strokeStyle = isMajor30 ? '#06B6D4' : isMid15 ? '#94A3B8' : 'rgba(148, 163, 184, 0.4)';
    ctx.lineWidth = isMajor30 ? 3.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * inner, cy + Math.sin(rad) * inner);
    ctx.lineTo(cx + Math.cos(rad) * rOuter, cy + Math.sin(rad) * rOuter);
    ctx.stroke();

    if (isMajor30) {
      const labelDeg = deg <= 180 ? deg : deg - 360;
      const lr = rOuter - 54;
      ctx.save();
      ctx.translate(cx + Math.cos(rad) * lr, cy + Math.sin(rad) * lr);
      ctx.fillStyle = Math.abs(labelDeg) === 30 ? '#F59E0B' : '#CBD5E1';
      ctx.font = 'bold 24px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${labelDeg}°`, 0, 0);
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildPrototypeAssembly(maxAnisotropy: number, showShell: boolean): { root: THREE.Group; shellGroup: THREE.Group; ledMat: THREE.MeshStandardMaterial } {
  // Scale: 1 Three.js unit = 10 mm
  // 3xAA holder = 68.5 x 48.5 x 19.6 mm -> 6.85 x 4.85 x 1.96 units
  const root = new THREE.Group();

  const shellGroup = new THREE.Group();
  const shellMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e293b,
    roughness: 0.38,
    metalness: 0.12,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const shellBody = new THREE.Mesh(new THREE.BoxGeometry(7.45, 3.05, 5.45), shellMat);
  shellBody.position.set(0, 0.25, 0);
  const shellWire = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(7.45, 3.05, 5.45)),
    new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42 })
  );
  shellWire.position.copy(shellBody.position);
  shellGroup.add(shellBody, shellWire);
  shellGroup.visible = showShell;
  root.add(shellGroup);

  // 1. 3xAA Battery Holder (bottom layer)
  const holderMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.68, metalness: 0.08 });
  const holderMesh = new THREE.Mesh(new THREE.BoxGeometry(6.85, 1.92, 4.85), holderMat);
  holderMesh.position.set(0, -0.35, 0);
  holderMesh.castShadow = true;
  holderMesh.receiveShadow = true;
  root.add(holderMesh);

  // 3 AA Alkaline Cells seated visibly on holder recess
  const cellBodyMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.32, metalness: 0.72 });
  const cellCapMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.92 });
  for (let i = -1; i <= 1; i++) {
    const cellGroup = new THREE.Group();
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 4.95, 24), cellBodyMat);
    cyl.rotation.z = Math.PI / 2;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.2, 16), cellCapMat);
    cap.rotation.z = Math.PI / 2;
    cap.position.x = 2.55;
    cellGroup.add(cyl, cap);
    cellGroup.position.set(0, -0.15, i * 1.48);
    root.add(cellGroup);
  }

  // Slide Power Switch on side of battery holder
  const switchMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.15 });
  const slideSwitch = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.32, 0.28), switchMat);
  slideSwitch.position.set(2.1, -0.35, 2.5);
  root.add(slideSwitch);

  // 2. µEDesign µEC3 Development Board (27 x 24 mm -> 2.7 x 2.4 units, mounted on top deck)
  const uec3Group = new THREE.Group();
  uec3Group.position.set(-1.3, 1.05, 0);

  const uec3PcbTex = createLabelTexture('uEDesign uEC3', 'ESP32-C3-WROOM-02', '#0f2936', '#f8fafc', '#06b6d4');
  uec3PcbTex.anisotropy = maxAnisotropy;
  const uec3PcbMat = new THREE.MeshStandardMaterial({
    color: 0x0f2d3a,
    roughness: 0.5,
    metalness: 0.15,
    map: uec3PcbTex,
  });
  const uec3Pcb = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.16, 2.4), uec3PcbMat);
  uec3Pcb.castShadow = true;
  uec3Group.add(uec3Pcb);

  // Brushed aluminum RF Shield Can (ESP32-C3-WROOM-02 module 18x20mm -> 1.8x2.0 units)
  const shieldMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.9 });
  const rfCan = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.32, 1.8), shieldMat);
  rfCan.position.set(-0.2, 0.24, 0);
  rfCan.castShadow = true;
  uec3Group.add(rfCan);

  // USB-C Receptacle protruding toward +Z front edge
  const usbcMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.88 });
  const usbcPort = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.32, 0.72), usbcMat);
  usbcPort.position.set(0, 0.22, 1.12);
  uec3Group.add(usbcPort);

  // Gold 2.54mm Pin Headers (InstancedMesh)
  const pinGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.45, 8);
  const pinMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.92 });
  const pinMesh = new THREE.InstancedMesh(pinGeo, pinMat, 14);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 7; i++) {
    dummy.position.set(-1.15, -0.1, -0.78 + i * 0.26);
    dummy.updateMatrix();
    pinMesh.setMatrixAt(i, dummy.matrix);

    dummy.position.set(1.15, -0.1, -0.78 + i * 0.26);
    dummy.updateMatrix();
    pinMesh.setMatrixAt(i + 7, dummy.matrix);
  }
  pinMesh.instanceMatrix.needsUpdate = true;
  pinMesh.computeBoundingSphere();
  uec3Group.add(pinMesh);

  // Status LED on GPIO8
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const ledMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.12), ledMat);
  ledMesh.position.set(0.85, 0.14, 0.75);
  uec3Group.add(ledMesh);

  root.add(uec3Group);

  // 3. GY-521 MPU-6050 IMU Breakout (20.3 x 15.6 mm -> 2.03 x 1.56 units)
  const imuGroup = new THREE.Group();
  imuGroup.position.set(1.75, 1.05, 0);

  const imuTex = createLabelTexture('MPU-6050', 'GY-521 6-DoF', '#1e3a8a', '#f8fafc', '#60a5fa');
  imuTex.anisotropy = maxAnisotropy;
  const imuPcbMat = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    roughness: 0.45,
    metalness: 0.12,
    map: imuTex,
  });
  const imuPcb = new THREE.Mesh(new THREE.BoxGeometry(2.03, 0.16, 1.56), imuPcbMat);
  imuPcb.castShadow = true;
  imuGroup.add(imuPcb);

  // QFN-24 MPU-6050 MEMS IC in center
  const icMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.2 });
  const icChip = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 0.45), icMat);
  icChip.position.set(0, 0.14, 0);
  imuGroup.add(icChip);

  root.add(imuGroup);

  // 4. Body-fixed orientation reference arrows attached to the prototype
  const bodyArrowLength = 4.4;
  const bodyAxes = new THREE.Group();
  bodyAxes.add(new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0.25, 0), bodyArrowLength, 0xf43f5e, 0.45, 0.22));
  bodyAxes.add(new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0.25, 0), 3.4, 0x10b981, 0.45, 0.22));
  bodyAxes.add(new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0.25, 0), bodyArrowLength, 0x06b6d4, 0.45, 0.22));
  root.add(bodyAxes);

  return { root, shellGroup, ledMat };
}

export const LiveOrientationViewport: React.FC<LiveOrientationViewportProps> = ({
  packetRef,
  livePacket,
  source,
  simMode,
  manualEuler,
  rateHz,
  onSimModeChange,
  onManualEulerChange,
  onCalibrate,
  onZeroYaw,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const cameraPresetRef = useRef<{ pos: [number, number, number]; target: [number, number, number]; active: boolean }>({
    pos: CAMERA_PRESETS.iso.pos,
    target: CAMERA_PRESETS.iso.target,
    active: false,
  });
  const shellGroupRef = useRef<THREE.Group | null>(null);
  const ringsGroupRef = useRef<THREE.Group | null>(null);

  const [dockOpen, setDockOpen] = useState(true);
  const [showShell, setShowShell] = useState(true);
  const [showProtractor, setShowProtractor] = useState(true);
  const [activePreset, setActivePreset] = useState<CameraPreset>('iso');
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    if (shellGroupRef.current) {
      shellGroupRef.current.visible = showShell;
    }
  }, [showShell]);

  useEffect(() => {
    if (ringsGroupRef.current) {
      ringsGroupRef.current.visible = showProtractor;
    }
  }, [showProtractor]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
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
    })();

    const width = container.clientWidth || 900;
    const height = container.clientHeight || 560;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x07090e);
    scene.fog = new THREE.FogExp2(0x07090e, 0.024);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(...CAMERA_PRESETS.iso.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 5;
    controls.maxDistance = 24;
    controls.target.set(...CAMERA_PRESETS.iso.target);
    controls.addEventListener('start', () => {
      cameraPresetRef.current.active = false;
    });

    // 3-Point Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.65);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.2);
    keyLight.position.set(7, 11, 8);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -7;
    keyLight.shadow.camera.right = 7;
    keyLight.shadow.camera.top = 7;
    keyLight.shadow.camera.bottom = -7;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x06b6d4, 1.15);
    rimLight.position.set(-8, 4, -7);
    scene.add(rimLight);

    // Fixed World Reference Plane & High-Contrast Coordinate Axes
    const gridHelper = new THREE.GridHelper(22, 22, 0x334155, 0x1e293b);
    gridHelper.position.y = -3.6;
    scene.add(gridHelper);

    const shadowFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(22, 22),
      new THREE.ShadowMaterial({ opacity: 0.45 })
    );
    shadowFloor.rotation.x = -Math.PI / 2;
    shadowFloor.position.y = -3.59;
    shadowFloor.receiveShadow = true;
    scene.add(shadowFloor);

    // Fixed World Axes Triad (+X Rose, +Y Emerald, +Z Cyan)
    const worldAxes = new THREE.Group();
    worldAxes.position.set(-5.8, -3.55, -5.8);
    worldAxes.add(new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 0), 2.4, 0xf43f5e, 0.35, 0.16));
    worldAxes.add(new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 0), 2.4, 0x10b981, 0.35, 0.16));
    worldAxes.add(new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, 0), 2.4, 0x06b6d4, 0.35, 0.16));
    scene.add(worldAxes);

    // Fixed Calibrated Protractor Degree Rings (XY Roll ring + YZ Pitch ring + XZ Yaw ring)
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const ringTex = createProtractorRingTexture();
    ringTex.anisotropy = maxAniso;

    const ringsGroup = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({
      map: ringTex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // Roll ring (XY plane)
    const rollRing = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 9.6), ringMat);
    rollRing.position.set(0, 0.25, 0);
    // Pitch ring (YZ plane)
    const pitchRing = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 9.6), ringMat);
    pitchRing.rotation.y = Math.PI / 2;
    pitchRing.position.set(0, 0.25, 0);
    // Yaw ring (XZ plane)
    const yawRing = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 10.6), ringMat);
    yawRing.rotation.x = -Math.PI / 2;
    yawRing.position.set(0, -3.56, 0);

    ringsGroup.add(rollRing, pitchRing, yawRing);
    ringsGroup.visible = showProtractor;
    ringsGroupRef.current = ringsGroup;
    scene.add(ringsGroup);

    // Assemble hardware prototype
    const { root: boardGroup, shellGroup, ledMat } = buildPrototypeAssembly(maxAniso, showShell);
    boardGroup.position.set(0, 0.25, 0);
    shellGroupRef.current = shellGroup;
    scene.add(boardGroup);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.1);
      const pkt = packetRef.current;

      // Exact 1:1 right-handed IMU-to-Three.js quaternion mapping:
      // (X_imu -> Z_three, Y_imu -> X_three, Z_imu -> Y_three)
      _targetQuat.set(pkt.quaternion.y, pkt.quaternion.z, pkt.quaternion.x, pkt.quaternion.w).normalize();
      boardGroup.quaternion.copy(_targetQuat);

      // LED feedback reflects calibration vs active streaming
      if (pkt.calibrating) {
        ledMat.color.setHex(0xf59e0b);
        ledMat.emissive.setHex(0xf59e0b);
        ledMat.emissiveIntensity = 2.0;
      } else {
        ledMat.color.setHex(0x06b6d4);
        ledMat.emissive.setHex(0x06b6d4);
        ledMat.emissiveIntensity = 1.4;
      }

      if (cameraPresetRef.current.active) {
        _camGoalPos.set(...cameraPresetRef.current.pos);
        _camGoalTarget.set(...cameraPresetRef.current.target);
        const alpha = 1 - Math.exp(-7 * delta);
        camera.position.lerp(_camGoalPos, alpha);
        controls.target.lerp(_camGoalTarget, alpha);
        if (camera.position.distanceTo(_camGoalPos) < 0.03) {
          camera.position.copy(_camGoalPos);
          controls.target.copy(_camGoalTarget);
          cameraPresetRef.current.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 900;
      const h = container.clientHeight || 560;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [packetRef]);

  const selectPreset = (preset: CameraPreset) => {
    setActivePreset(preset);
    cameraPresetRef.current = {
      pos: CAMERA_PRESETS[preset].pos,
      target: CAMERA_PRESETS[preset].target,
      active: true,
    };
  };

  const applyTiltCheck = (axis: 'roll' | 'pitch' | 'level', deg: number) => {
    onSimModeChange('manual');
    if (axis === 'level') {
      onManualEulerChange({ roll: 0, pitch: 0, yaw: 0 });
      selectPreset('iso');
    } else if (axis === 'roll') {
      onManualEulerChange({ roll: deg, pitch: 0, yaw: 0 });
      selectPreset('front-roll');
    } else {
      onManualEulerChange({ roll: 0, pitch: deg, yaw: 0 });
      selectPreset('side-pitch');
    }
  };

  return (
    <div className="relative w-full h-[calc(100vh-4.25rem)] min-h-[600px] bg-[#07090E] overflow-hidden">
      {/* Isolated WebGL Mount Container */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {contextLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#07090E] text-slate-200">
          <div className="border border-slate-800 bg-[#111827] px-6 py-4 rounded-lg text-sm">
            WebGL context paused. Restoring hardware orientation renderer...
          </div>
        </div>
      )}

      {/* Top-Left Live Numeric Orientation HUD (No backdrop-blur over WebGL) */}
      <div className="absolute top-4 left-4 z-10 pointer-events-auto border border-slate-800 bg-[#111827]/95 rounded-lg p-4 w-[310px]">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2.5 mb-3">
          <div className="text-xs font-medium text-slate-400">
            {source === 'ble' ? 'Live BLE Stream' : '50 Hz Hardware Sim'} ·{' '}
            <span className="font-mono tabular-nums text-emerald-400">{rateHz.toFixed(1)} Hz</span>
          </div>
          <span
            className={`text-xs font-mono ${
              livePacket.calibrating
                ? 'text-amber-400'
                : livePacket.calibrated
                ? 'text-cyan-400'
                : 'text-slate-400'
            }`}
          >
            {livePacket.calibrating ? 'Calibrating' : 'Locked'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-3 mb-3">
          <div>
            <div className="text-[11px] text-rose-400 font-medium">Roll (X)</div>
            <div className="text-xl font-mono font-semibold tabular-nums text-slate-50">
              {livePacket.euler.roll >= 0 ? '+' : ''}
              {livePacket.euler.roll.toFixed(1)}°
            </div>
          </div>
          <div>
            <div className="text-[11px] text-amber-400 font-medium">Pitch (Y)</div>
            <div className="text-xl font-mono font-semibold tabular-nums text-slate-50">
              {livePacket.euler.pitch >= 0 ? '+' : ''}
              {livePacket.euler.pitch.toFixed(1)}°
            </div>
          </div>
          <div>
            <div className="text-[11px] text-cyan-400 font-medium">Yaw (Z)</div>
            <div className="text-xl font-mono font-semibold tabular-nums text-slate-50">
              {livePacket.euler.yaw >= 0 ? '+' : ''}
              {livePacket.euler.yaw.toFixed(1)}°
            </div>
          </div>
        </div>

        <div className="border-t border-slate-800 pt-2.5 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400">
          <span>
            q [{livePacket.quaternion.w.toFixed(2)}, {livePacket.quaternion.x.toFixed(2)},{' '}
            {livePacket.quaternion.y.toFixed(2)}, {livePacket.quaternion.z.toFixed(2)}]
          </span>
          <span>Δ{livePacket.deltaMs.toFixed(1)}ms</span>
        </div>
      </div>

      {/* Top-Right Axis Legend (Compact, Unobtrusive) */}
      <div className="hidden md:flex absolute top-4 right-4 z-10 pointer-events-none border border-slate-800 bg-[#111827]/90 rounded-lg px-3.5 py-2 items-center gap-4 text-xs text-slate-300">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-0.5 bg-rose-500 inline-block" /> X Axis
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-0.5 bg-emerald-500 inline-block" /> Y Up
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-0.5 bg-cyan-400 inline-block" /> Z Front
        </span>
        <span className="text-slate-500">·</span>
        <span className="text-amber-400 font-mono">30° Ring Ticks</span>
      </div>

      {/* Unified Collapsible Bottom Control Dock */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(920px,95vw)] flex flex-col items-center pointer-events-none">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="pointer-events-auto mb-1.5 flex items-center gap-1.5 px-3 py-1 rounded-md border border-slate-800 bg-[#111827] text-xs font-medium text-slate-300 hover:text-white hover:border-slate-700 transition-colors whitespace-nowrap shrink-0"
        >
          {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          {dockOpen ? 'Hide Controls' : 'Show Controls'}
        </button>

        {dockOpen && (
          <div className="pointer-events-auto w-full border border-slate-800 bg-[#111827]/95 rounded-lg p-3.5 flex flex-col gap-3">
            {/* Row 1: Camera Presets, Calibration, Visibility */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 bg-[#07090E] p-1 rounded-md border border-slate-800">
                {(Object.keys(CAMERA_PRESETS) as CameraPreset[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => selectPreset(key)}
                    className={`px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      activePreset === key
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    {CAMERA_PRESETS[key].label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowProtractor((v) => !v)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    showProtractor
                      ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                      : 'border-slate-800 bg-[#07090E] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5" />
                  30° Rings
                </button>
                <button
                  type="button"
                  onClick={() => setShowShell((v) => !v)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    showShell
                      ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300'
                      : 'border-slate-800 bg-[#07090E] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  Enclosure
                </button>
                <button
                  type="button"
                  onClick={onZeroYaw}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 bg-[#07090E] text-xs font-medium text-slate-200 hover:border-slate-500 transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Zero Yaw
                </button>
                <button
                  type="button"
                  onClick={onCalibrate}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-cyan-500 text-slate-950 font-semibold text-xs hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  Calibrate Startup
                </button>
              </div>
            </div>

            {/* Row 2: Simulator Mode & Exact 30° Scale Verification */}
            {source === 'simulator' && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-slate-400 mr-1 flex items-center gap-1">
                    <Sliders className="w-3.5 h-3.5" /> Motion:
                  </span>
                  {(['figure8', 'stationary', 'manual'] as SimMotionMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onSimModeChange(m)}
                      className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        simMode === m
                          ? 'bg-slate-800 text-white border border-slate-600'
                          : 'text-slate-400 hover:text-slate-200 border border-transparent'
                      }`}
                    >
                      {m === 'figure8' ? 'Dynamic 3D' : m === 'stationary' ? 'Still (Drift Test)' : 'Manual / 30° Check'}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyTiltCheck('roll', 30)}
                    className="px-2.5 py-1 rounded border border-amber-500/40 bg-amber-500/10 text-amber-300 text-xs font-mono hover:bg-amber-500/20 transition-colors whitespace-nowrap shrink-0"
                  >
                    +30° Roll Test
                  </button>
                  <button
                    type="button"
                    onClick={() => applyTiltCheck('pitch', 30)}
                    className="px-2.5 py-1 rounded border border-amber-500/40 bg-amber-500/10 text-amber-300 text-xs font-mono hover:bg-amber-500/20 transition-colors whitespace-nowrap shrink-0"
                  >
                    +30° Pitch Test
                  </button>
                  <button
                    type="button"
                    onClick={() => applyTiltCheck('level', 0)}
                    className="px-2.5 py-1 rounded border border-slate-700 text-slate-300 text-xs font-mono hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                  >
                    0° Level
                  </button>
                </div>

                {simMode === 'manual' && (
                  <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    <label className="flex items-center gap-2 text-xs text-slate-300">
                      <span className="w-14 font-mono text-rose-400">Roll</span>
                      <input
                        type="range"
                        min={-90}
                        max={90}
                        step={1}
                        value={manualEuler.roll}
                        onChange={(e) => onManualEulerChange({ ...manualEuler, roll: Number(e.target.value) })}
                        className="flex-1 accent-rose-500"
                      />
                      <span className="w-11 text-right font-mono tabular-nums">{manualEuler.roll}°</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs text-slate-300">
                      <span className="w-14 font-mono text-amber-400">Pitch</span>
                      <input
                        type="range"
                        min={-85}
                        max={85}
                        step={1}
                        value={manualEuler.pitch}
                        onChange={(e) => onManualEulerChange({ ...manualEuler, pitch: Number(e.target.value) })}
                        className="flex-1 accent-amber-500"
                      />
                      <span className="w-11 text-right font-mono tabular-nums">{manualEuler.pitch}°</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs text-slate-300">
                      <span className="w-14 font-mono text-cyan-400">Yaw</span>
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        step={1}
                        value={manualEuler.yaw}
                        onChange={(e) => onManualEulerChange({ ...manualEuler, yaw: Number(e.target.value) })}
                        className="flex-1 accent-cyan-500"
                      />
                      <span className="w-11 text-right font-mono tabular-nums">{manualEuler.yaw}°</span>
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
