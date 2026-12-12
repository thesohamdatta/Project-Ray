import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Box, ChevronDown, ChevronUp, Download, Layers } from 'lucide-react';
import { EnclosureParams } from '../types/telemetry';
import { buildBinaryStlFromMeshes, computeEnclosureDimensions, generateEnclosureStepFile } from '../services/cadExporter';

interface CadEnclosureStudioProps {
  params: EnclosureParams;
  onParamsChange: (next: EnclosureParams) => void;
}

function buildEnclosureMeshGroups(params: EnclosureParams) {
  const dim = computeEnclosureDimensions(params);
  // 1 Three.js unit = 10 mm
  const s = 0.1;
  const L = dim.outerL * s;
  const W = dim.outerW * s;
  const H = dim.outerH * s;
  const w = dim.wall * s;

  const shellMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.45,
    metalness: 0.15,
  });
  const lidMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    roughness: 0.35,
    metalness: 0.2,
    transparent: true,
    opacity: 0.72,
  });

  const lowerShell = new THREE.Group();
  const printableMeshes: THREE.Mesh[] = [];

  const addPart = (group: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, printable = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    if (printable) printableMeshes.push(m);
    return m;
  };

  // Lower housing walls (open bottom bay for sliding AA battery cover + retaining screw)
  const wallH = H - w;
  // Back wall (-Z)
  addPart(lowerShell, new THREE.BoxGeometry(L, wallH, w), shellMat, 0, wallH / 2, -W / 2 + w / 2);
  // Front wall (+Z) split around USB-C port opening (1.2 units = 12mm wide)
  const sideSpan = (L - 1.2) / 2;
  addPart(lowerShell, new THREE.BoxGeometry(sideSpan, wallH, w), shellMat, -L / 2 + sideSpan / 2, wallH / 2, W / 2 - w / 2);
  addPart(lowerShell, new THREE.BoxGeometry(sideSpan, wallH, w), shellMat, L / 2 - sideSpan / 2, wallH / 2, W / 2 - w / 2);
  // Front USB-C lower sill
  addPart(lowerShell, new THREE.BoxGeometry(1.2, 2.0, w), shellMat, 0, 1.0, W / 2 - w / 2);
  // Left wall (-X)
  addPart(lowerShell, new THREE.BoxGeometry(w, wallH, W - w * 2), shellMat, -L / 2 + w / 2, wallH / 2, 0);
  // Right wall (+X) split around battery slide switch cutout (1.4 units = 14mm wide)
  const rightWing = (W - w * 2 - 1.4) / 2;
  addPart(lowerShell, new THREE.BoxGeometry(w, wallH, rightWing), shellMat, L / 2 - w / 2, wallH / 2, -(W / 2 - w - rightWing / 2));
  addPart(lowerShell, new THREE.BoxGeometry(w, wallH, rightWing), shellMat, L / 2 - w / 2, wallH / 2, W / 2 - w - rightWing / 2);
  addPart(lowerShell, new THREE.BoxGeometry(w, wallH - 0.9, 1.4), shellMat, L / 2 - w / 2, (wallH + 0.9) / 2, 0);

  // Bottom perimeter retention lip (holds 3xAA holder flush while keeping battery cover fully accessible)
  addPart(lowerShell, new THREE.BoxGeometry(L, 0.25, 0.35), shellMat, 0, 0.125, -W / 2 + 0.175);
  addPart(lowerShell, new THREE.BoxGeometry(L, 0.25, 0.35), shellMat, 0, 0.125, W / 2 - 0.175);

  // Internal shelf separating 3xAA compartment from µEC3 + MPU-6050 bay
  addPart(lowerShell, new THREE.BoxGeometry(L - w * 2, 0.22, W - w * 2), shellMat, 0, 2.08, 0);

  // M2.5 corner screw bosses
  const bossGeo = new THREE.CylinderGeometry(0.24, 0.24, wallH, 16);
  const bx = L / 2 - w - 0.22;
  const bz = W / 2 - w - 0.22;
  addPart(lowerShell, bossGeo, shellMat, -bx, wallH / 2, -bz);
  addPart(lowerShell, bossGeo, shellMat, bx, wallH / 2, -bz);
  addPart(lowerShell, bossGeo, shellMat, -bx, wallH / 2, bz);
  addPart(lowerShell, bossGeo, shellMat, bx, wallH / 2, bz);

  // Top Lid
  const lidGroup = new THREE.Group();
  addPart(lidGroup, new THREE.BoxGeometry(L, w, W), lidMat, 0, H - w / 2, 0, params.showLid);

  // Internal Reference Hardware (Non-printable fit check)
  const hardwareGroup = new THREE.Group();
  const battMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
  const battMesh = new THREE.Mesh(new THREE.BoxGeometry(6.85, 1.96, 4.85), battMat);
  battMesh.position.set(0, 0.98, 0);

  const switchMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.25, 0.4, 0.9),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3 })
  );
  switchMesh.position.set(3.48, 0.45, 0);

  const uec3Mat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.4, metalness: 0.2 });
  const uec3Mesh = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.48, 2.7), uec3Mat);
  uec3Mesh.position.set(-1.35, 2.45, 0.75);

  const usbcPlug = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.34, 0.7),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.9, roughness: 0.2 })
  );
  usbcPlug.position.set(0, 2.38, W / 2 - 0.25);

  const imuMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.4, metalness: 0.15 });
  const imuMesh = new THREE.Mesh(new THREE.BoxGeometry(2.03, 0.32, 1.56), imuMat);
  imuMesh.position.set(1.85, 2.38, -0.3);

  hardwareGroup.add(battMesh, switchMesh, uec3Mesh, usbcPlug, imuMesh);

  return { lowerShell, lidGroup, hardwareGroup, printableMeshes, dim };
}

export const CadEnclosureStudio: React.FC<CadEnclosureStudioProps> = ({ params, onParamsChange }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const lidGroupRef = useRef<THREE.Group | null>(null);
  const hardwareGroupRef = useRef<THREE.Group | null>(null);
  const lowerShellRef = useRef<THREE.Group | null>(null);
  const printableMeshesRef = useRef<THREE.Mesh[]>([]);
  const sceneRootRef = useRef<THREE.Group | null>(null);
  const paramsRef = useRef<EnclosureParams>(params);
  paramsRef.current = params;

  const [dockOpen, setDockOpen] = useState(true);
  const dim = useMemo(() => computeEnclosureDimensions(params), [params]);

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
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x07090e);
    scene.fog = new THREE.FogExp2(0x07090e, 0.02);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(9.5, 6.8, 10.5);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.target.set(0, 1.5, 0);

    scene.add(new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.7));
    const key = new THREE.DirectionalLight(0xfff7ed, 2.0);
    key.position.set(8, 12, 8);
    key.castShadow = !isSoftwareGl;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x06b6d4, 1.0);
    rim.position.set(-8, 5, -8);
    scene.add(rim);

    const grid = new THREE.GridHelper(20, 20, 0x334155, 0x1e293b);
    scene.add(grid);

    const root = new THREE.Group();
    sceneRootRef.current = root;
    scene.add(root);

    const rebuild = (p: EnclosureParams) => {
      while (root.children.length > 0) {
        root.remove(root.children[0]);
      }
      const built = buildEnclosureMeshGroups(p);
      lowerShellRef.current = built.lowerShell;
      lidGroupRef.current = built.lidGroup;
      hardwareGroupRef.current = built.hardwareGroup;
      printableMeshesRef.current = built.printableMeshes;
      built.lidGroup.visible = p.showLid;
      root.add(built.lowerShell, built.hardwareGroup, built.lidGroup);
    };

    rebuild(paramsRef.current);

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
      const p = paramsRef.current;
      if (lidGroupRef.current && hardwareGroupRef.current) {
        lidGroupRef.current.visible = p.showLid;
        lidGroupRef.current.position.y = p.explodedAmount * 2.8;
        hardwareGroupRef.current.position.y = p.explodedAmount * 1.1;
      }
      controls.update();
      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };
    tick();

    const resizeObserver = new ResizeObserver(() => {
      if (!container || disposed) return;
      const w = container.clientWidth || 900;
      const h = container.clientHeight || 560;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Rebuild geometry when wall thickness or clearance changes
  useEffect(() => {
    const root = sceneRootRef.current;
    if (!root) return;
    while (root.children.length > 0) {
      root.remove(root.children[0]);
    }
    const built = buildEnclosureMeshGroups(params);
    lowerShellRef.current = built.lowerShell;
    lidGroupRef.current = built.lidGroup;
    hardwareGroupRef.current = built.hardwareGroup;
    printableMeshesRef.current = built.printableMeshes;
    built.lidGroup.visible = params.showLid;
    root.add(built.lowerShell, built.hardwareGroup, built.lidGroup);
  }, [params.wallMm, params.clearanceMm, params.showLid]);

  const handleDownloadStep = () => {
    const stepText = generateEnclosureStepFile(params);
    const blob = new Blob([stepText], { type: 'application/step' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qwr_motion_enclosure_${dim.outerL}x${dim.outerW}x${dim.outerH}mm.step`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadStl = () => {
    const buffer = buildBinaryStlFromMeshes(printableMeshesRef.current, 10);
    const blob = new Blob([buffer], { type: 'model/stl' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qwr_motion_enclosure_${dim.outerL}x${dim.outerW}x${dim.outerH}mm.stl`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="relative w-full h-[calc(100vh-7.25rem)] min-h-[540px] bg-[#07090E] overflow-hidden">
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Top-Left Dimension Spec HUD */}
      <div className="absolute top-4 left-4 z-10 border border-slate-800 bg-[#111827]/95 rounded-lg p-4 w-[315px] space-y-2.5">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
            <Box className="w-4 h-4 text-cyan-400" />
            Parametric FDM Enclosure
          </div>
          <span className="text-[11px] font-mono text-emerald-400">1:1 mm Scale</span>
        </div>

        <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
          <div>
            <div className="text-[11px] text-slate-400">Outer L</div>
            <div className="text-sm text-slate-100 font-semibold">{dim.outerL} mm</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Outer W</div>
            <div className="text-sm text-slate-100 font-semibold">{dim.outerW} mm</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Outer H</div>
            <div className="text-sm text-slate-100 font-semibold">{dim.outerH} mm</div>
          </div>
        </div>

        <div className="text-[11px] text-slate-400 space-y-1 border-t border-slate-800 pt-2">
          <div>· Front USB-C flash/power cutout (12 × 6 mm)</div>
          <div>· Right side slide-switch access slot (14 × 9 mm)</div>
          <div>· Open bottom bay for 3×AA screw-retained cover</div>
          <div>· 0.2 mm FDM layer height · Zero supports needed</div>
        </div>
      </div>

      {/* Collapsible Bottom CAD Dock */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(920px,95vw)] flex flex-col items-center pointer-events-none">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="pointer-events-auto mb-1.5 flex items-center gap-1.5 px-3 py-1 rounded-md border border-slate-800 bg-[#111827] text-xs font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
        >
          {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          {dockOpen ? 'Hide CAD Controls' : 'Show CAD Controls'}
        </button>

        {dockOpen && (
          <div className="pointer-events-auto w-full border border-slate-800 bg-[#111827]/95 rounded-lg p-3.5 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <span className="w-24 text-slate-400">Exploded View</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={params.explodedAmount}
                  onChange={(e) => onParamsChange({ ...params, explodedAmount: Number(e.target.value) })}
                  className="flex-1 accent-cyan-500"
                />
                <span className="w-10 text-right font-mono tabular-nums">{Math.round(params.explodedAmount * 100)}%</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-300">
                <span className="w-24 text-slate-400">Wall (mm)</span>
                <input
                  type="range"
                  min={1.6}
                  max={3.2}
                  step={0.2}
                  value={params.wallMm}
                  onChange={(e) => onParamsChange({ ...params, wallMm: Number(e.target.value) })}
                  className="flex-1 accent-cyan-500"
                />
                <span className="w-12 text-right font-mono tabular-nums">{params.wallMm.toFixed(1)}</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-300">
                <span className="w-24 text-slate-400">Clearance</span>
                <input
                  type="range"
                  min={0.2}
                  max={0.8}
                  step={0.1}
                  value={params.clearanceMm}
                  onChange={(e) => onParamsChange({ ...params, clearanceMm: Number(e.target.value) })}
                  className="flex-1 accent-amber-500"
                />
                <span className="w-12 text-right font-mono tabular-nums">{params.clearanceMm.toFixed(1)}</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => onParamsChange({ ...params, showLid: !params.showLid })}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  params.showLid
                    ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300'
                    : 'border-slate-700 bg-[#07090E] text-slate-300'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                {params.showLid ? 'Top Lid: Visible' : 'Top Lid: Hidden'}
              </button>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleDownloadStl}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded border border-slate-700 bg-[#07090E] text-slate-200 text-xs font-medium hover:border-slate-500 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-amber-400" />
                  Export Binary STL
                </button>
                <button
                  type="button"
                  onClick={handleDownloadStep}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded bg-cyan-500 text-slate-950 font-semibold text-xs hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export STEP (AP214)
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
