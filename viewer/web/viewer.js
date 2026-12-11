import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

import {
  formatDegrees,
  parseOrientationMessage,
  quaternionToEulerDeg,
  sampleMockOrientation,
  zupToThreeQuaternion,
} from "./transform.js";

const DEFAULT_WS_URL = "ws://localhost:8765";
const DEFAULT_CAMERA_POS = new THREE.Vector3(3.1, 2.3, 3.1);
const MODEL_CENTER_Y = 1.0;

const params = new URLSearchParams(window.location.search);
const isMockMode = params.get("mock") === "1";
const wsUrl = params.get("ws") || DEFAULT_WS_URL;

const rollEl = document.getElementById("roll-value");
const pitchEl = document.getElementById("pitch-value");
const yawEl = document.getElementById("yaw-value");
const quatEl = document.getElementById("quat-readout");
const modeBadgeEl = document.getElementById("mode-badge");
const phaseLabelEl = document.getElementById("phase-label");
const sourceInfoEl = document.getElementById("source-info");
const modeToggleEl = document.getElementById("mode-toggle");
const viewportEl = document.getElementById("viewport");

// Configure mode toggle link
if (isMockMode) {
  modeToggleEl.href = window.location.pathname;
  modeToggleEl.textContent = "Switch to Live WebSocket";
} else {
  modeToggleEl.href = `${window.location.pathname}?mock=1`;
  modeToggleEl.textContent = "Switch to ?mock=1";
}

// Scene, Camera, Renderer
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d1117);

const camera = new THREE.PerspectiveCamera(
  50,
  window.innerWidth / window.innerHeight,
  0.1,
  100,
);
camera.position.copy(DEFAULT_CAMERA_POS);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
viewportEl.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, MODEL_CENTER_Y, 0);
controls.update();

// Lighting
scene.add(new THREE.AmbientLight(0xffffff, 0.55));
const keyLight = new THREE.DirectionalLight(0xffffff, 1.8);
keyLight.position.set(4, 7, 5);
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0x88bbee, 0.6);
fillLight.position.set(-4, 3, -3);
scene.add(fillLight);

// Fixed World Frame: floor grid + RGB World Axes
const floorGrid = new THREE.GridHelper(10, 20, 0x30363d, 0x21262d);
scene.add(floorGrid);

const worldAxes = new THREE.AxesHelper(2.2);
worldAxes.position.set(0, 0.01, 0);
scene.add(worldAxes);

// Asymmetric 3D Sensor Node model (X = Forward, Y = Up, Z = Right)
function createSensorNodeModel() {
  const group = new THREE.Group();
  group.position.set(0, MODEL_CENTER_Y, 0);

  // Main enclosure body (elongated along +X forward)
  const bodyMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 0.52, 1.0),
    new THREE.MeshStandardMaterial({
      color: 0x2b3440,
      roughness: 0.45,
      metalness: 0.2,
    }),
  );
  group.add(bodyMesh);

  // Top plate (+Y) to distinguish Top vs Bottom
  const topPlate = new THREE.Mesh(
    new THREE.BoxGeometry(1.48, 0.08, 0.88),
    new THREE.MeshStandardMaterial({
      color: 0x4b5d73,
      roughness: 0.35,
      metalness: 0.25,
    }),
  );
  topPlate.position.set(0, 0.3, 0);
  group.add(topPlate);

  // Front nose / USB-C bezel (+X) to distinguish Front vs Back
  const frontBezel = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.28, 0.54),
    new THREE.MeshStandardMaterial({
      color: 0xff7b29,
      roughness: 0.3,
      metalness: 0.15,
    }),
  );
  frontBezel.position.set(0.84, 0, 0);
  group.add(frontBezel);

  // Status LED dome (top-front-left)
  const statusLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 16, 12),
    new THREE.MeshStandardMaterial({
      color: 0x3fb950,
      emissive: 0x2ea043,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    }),
  );
  statusLed.position.set(0.55, 0.36, -0.25);
  group.add(statusLed);

  // Body Frame local axes attached to Sensor Node
  const bodyAxes = new THREE.AxesHelper(1.25);
  group.add(bodyAxes);

  return group;
}

const sensorNode = createSensorNodeModel();
scene.add(sensorNode);

function setBadge(state, label, infoText) {
  modeBadgeEl.className = `badge ${state}`;
  modeBadgeEl.textContent = label;
  sourceInfoEl.textContent = infoText;
}

function applyOrientationPacket(pkt) {
  const qThree = zupToThreeQuaternion(pkt);
  sensorNode.quaternion.set(qThree.x, qThree.y, qThree.z, qThree.w);

  const { roll, pitch, yaw } = quaternionToEulerDeg(pkt);
  rollEl.textContent = formatDegrees(roll);
  pitchEl.textContent = formatDegrees(pitch);
  yawEl.textContent = formatDegrees(yaw);

  quatEl.textContent = `q=(${pkt.w.toFixed(3)}, ${pkt.x.toFixed(3)}, ${pkt.y.toFixed(3)}, ${pkt.z.toFixed(3)}) · seq ${pkt.seq}`;
  if (pkt.phase) {
    phaseLabelEl.textContent = pkt.phase;
  }
}

// Live WebSocket connection with auto-reconnect
let ws = null;
let reconnectTimer = null;

function connectWebSocket() {
  setBadge("connecting", "LIVE WS · CONNECTING", wsUrl);
  phaseLabelEl.textContent = "";

  ws = new WebSocket(wsUrl);
  ws.addEventListener("open", () => {
    setBadge("connected", "LIVE WS · CONNECTED", wsUrl);
  });

  ws.addEventListener("message", (event) => {
    const pkt = parseOrientationMessage(event.data);
    if (pkt) {
      applyOrientationPacket(pkt);
    }
  });

  ws.addEventListener("close", () => {
    setBadge("disconnected", "LIVE WS · DISCONNECTED", `${wsUrl} (retrying...)`);
    if (!reconnectTimer) {
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        connectWebSocket();
      }, 1500);
    }
  });

  ws.addEventListener("error", () => {
    ws.close();
  });
}

if (isMockMode) {
  setBadge("mock", "MOCK", "Synthetic 30° R/P/Y sequence");
} else {
  connectWebSocket();
}

// Keyboard shortcut: R resets camera
window.addEventListener("keydown", (event) => {
  if (event.key === "r" || event.key === "R") {
    camera.position.copy(DEFAULT_CAMERA_POS);
    controls.target.set(0, MODEL_CENTER_Y, 0);
    controls.update();
  }
});

// Resize handler
window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Render loop
const timer = new THREE.Timer();
timer.connect(document);

renderer.setAnimationLoop(() => {
  timer.update();
  if (isMockMode) {
    const elapsedSec = timer.getElapsed();
    const pkt = sampleMockOrientation(elapsedSec);
    applyOrientationPacket(pkt);
  }
  controls.update();
  renderer.render(scene, camera);
});
