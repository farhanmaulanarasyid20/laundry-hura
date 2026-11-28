import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Camera, ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import {
  CAMERA_PRESETS,
  CAMERA_PRESET_ORDER,
  CYCLE_ORDER,
  CYCLE_PROFILES,
  computeGarmentOrbit,
  getNextCycleMode,
  stepAngularSpeed,
  stepBubbleParticle,
  stepDampedCoord,
  type CameraPresetId,
  type WasherCycleMode,
} from '../utils/laundry3DPhysics';
import { SmilingLaundryMascot } from './MascotBubble';

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _ringTargetColor = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') ?? probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 14, 128, 128, 124);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.44)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.18)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPerforatedDrumTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 1;
  for (let y = 0; y < 256; y += 4) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  for (let row = 0; row < 10; row++) {
    for (let col = 0; col < 20; col++) {
      const cx = (col + (row % 2) * 0.5) * 25.6;
      const cy = row * 25.6 + 12;
      ctx.beginPath();
      ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = '#64748b';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx - 0.8, cy - 0.8, 3.8, 0, Math.PI * 2);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

function createWovenBasketTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e2c799';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 16) {
    for (let x = 0; x < 256; x += 32) {
      const offset = (y / 16) % 2 === 0 ? 0 : 16;
      ctx.fillStyle = '#d4b079';
      ctx.fillRect((x + offset) % 256, y, 28, 12);
      ctx.fillStyle = '#f3dfc1';
      ctx.fillRect((x + offset + 2) % 256, y + 2, 24, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

function createFlaconLabelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#0ea5e9';
  ctx.fillRect(0, 0, 256, 24);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SAKURA', 128, 68);
  ctx.fillStyle = '#ec4899';
  ctx.font = '600 18px sans-serif';
  ctx.fillText('SOFT CARE', 128, 96);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawConsoleDisplay(ctx: CanvasRenderingContext2D, mode: WasherCycleMode): void {
  const profile = CYCLE_PROFILES[mode];
  ctx.fillStyle = '#090f1d';
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = profile.accentHex;
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = '#f1f5f9';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('HURA HURA', 28, 52);

  ctx.fillStyle = profile.accentHex;
  ctx.font = '600 18px sans-serif';
  ctx.fillText(profile.label.toUpperCase(), 28, 86);

  ctx.fillStyle = profile.accentHex;
  ctx.font = 'bold 42px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(profile.ledTime, 484, 60);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 18px monospace';
  ctx.fillText(profile.ledRpm, 484, 94);
}

function createRoundedCabinetGeometry(
  width: number,
  height: number,
  depth: number,
  radius: number,
  holeRadius?: number,
  holeOffsetY = 0
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const hw = width / 2;
  const hh = height / 2;

  shape.moveTo(-hw + radius, -hh);
  shape.lineTo(hw - radius, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + radius);
  shape.lineTo(hw, hh - radius);
  shape.quadraticCurveTo(hw, hh, hw - radius, hh);
  shape.lineTo(-hw + radius, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - radius);
  shape.lineTo(-hw, -hh + radius);
  shape.quadraticCurveTo(-hw, -hh, -hw + radius, -hh);

  if (holeRadius && holeRadius > 0) {
    const hole = new THREE.Path();
    hole.absarc(0, holeOffsetY, holeRadius, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.022,
    bevelThickness: 0.022,
    curveSegments: 24,
  });
  geo.center();
  return geo;
}

interface BubbleSeed {
  x: number;
  y: number;
  z: number;
  baseScale: number;
  phase: number;
  speedMul: number;
}

export function Laundry3DShowcase({
  darkMode,
  fallbackImageUrl,
}: {
  darkMode: boolean;
  fallbackImageUrl?: string;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [cycleMode, setCycleMode] = useState<WasherCycleMode>(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return 'pause';
    }
    return 'normal';
  });
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('studio');
  const [controlsCollapsed, setControlsCollapsed] = useState(false);
  const [webglStatus, setWebglStatus] = useState<'loading' | 'ready' | 'fallback'>('loading');

  const cycleModeRef = useRef<WasherCycleMode>(cycleMode);
  const darkModeRef = useRef<boolean>(darkMode);
  const cameraAnimatingRef = useRef<boolean>(false);
  const cameraPresetRef = useRef<CameraPresetId>('studio');
  const bubbleBoostRef = useRef<number>(0);
  const updateLedRef = useRef<((mode: WasherCycleMode) => void) | null>(null);
  const updateThemeRef = useRef<((isDark: boolean) => void) | null>(null);

  useEffect(() => {
    cycleModeRef.current = cycleMode;
    updateLedRef.current?.(cycleMode);
  }, [cycleMode]);

  useEffect(() => {
    darkModeRef.current = darkMode;
    updateThemeRef.current?.(darkMode);
  }, [darkMode]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
        preserveDrawingBuffer: true,
      });
    } catch {
      setWebglStatus('fallback');
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const disposables: { dispose: () => void }[] = [];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    const scene = new THREE.Scene();
    const initialBg = darkModeRef.current ? 0x070e1c : 0xe8f4ff;
    scene.background = new THREE.Color(initialBg);
    scene.fog = new THREE.FogExp2(initialBg, 0.08);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();
    disposables.push(envTarget);

    const initialCam = CAMERA_PRESETS.studio;
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 40);
    camera.position.set(...initialCam.position);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...initialCam.lookAt);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.minDistance = 1.5;
    controls.maxDistance = 5.4;
    controls.minPolarAngle = 0.28;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.update();

    const onControlStart = () => {
      cameraAnimatingRef.current = false;
    };
    controls.addEventListener('start', onControlStart);

    // 3-Point Warm/Cool Studio Lighting + subtle magenta/indigo bounce
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x475569, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff6eb, 2.25);
    keyLight.position.set(3.8, 5.4, 3.8);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.camera.left = -2.8;
    keyLight.shadow.camera.right = 2.8;
    keyLight.shadow.camera.top = 2.8;
    keyLight.shadow.camera.bottom = -2.8;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.25);
    rimLight.position.set(-3.4, 2.9, -3.5);
    scene.add(rimLight);

    const accentFill = new THREE.DirectionalLight(0xf472b6, 0.45);
    accentFill.position.set(2.8, 1.8, -2.5);
    scene.add(accentFill);

    // Wide Studio Floor + Tiered Plinth + Cycle-Reactive Glow Ring
    const floorMat = track(
      new THREE.MeshStandardMaterial({
        color: darkModeRef.current ? 0x0b1324 : 0xdbeeff,
        roughness: 0.78,
        metalness: 0.04,
      })
    );
    const floorGeo = track(new THREE.CircleGeometry(14, 48));
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -0.08;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const plinthMat = track(
      new THREE.MeshStandardMaterial({
        color: darkModeRef.current ? 0x162238 : 0xf8fbff,
        roughness: 0.42,
        metalness: 0.1,
      })
    );
    const plinthGeo = track(new THREE.CylinderGeometry(1.48, 1.56, 0.08, 56));
    const plinthMesh = new THREE.Mesh(plinthGeo, plinthMat);
    plinthMesh.position.y = -0.04;
    plinthMesh.receiveShadow = true;
    scene.add(plinthMesh);

    const plinthRingGeo = track(new THREE.TorusGeometry(1.46, 0.015, 12, 64));
    const plinthRingMat = track(
      new THREE.MeshStandardMaterial({
        color: CYCLE_PROFILES[cycleModeRef.current].ringColorHex,
        emissive: CYCLE_PROFILES[cycleModeRef.current].ringColorHex,
        emissiveIntensity: 0.9,
        roughness: 0.25,
        metalness: 0.2,
      })
    );
    const plinthRing = new THREE.Mesh(plinthRingGeo, plinthRingMat);
    plinthRing.rotation.x = Math.PI / 2;
    plinthRing.position.y = 0.002;
    scene.add(plinthRing);

    const contactTex = track(createContactShadowTexture());
    const contactMat = track(
      new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      })
    );

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Shared PBR materials
    const cabinetMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xf4f9ff,
        roughness: 0.22,
        metalness: 0.06,
        clearcoat: 0.65,
        clearcoatRoughness: 0.16,
      })
    );
    const accentTrimMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        roughness: 0.35,
        metalness: 0.25,
      })
    );
    const plinthBaseMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.58,
        metalness: 0.3,
      })
    );
    const rubberMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.88,
        metalness: 0.04,
      })
    );
    const chromeMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.14,
        metalness: 0.92,
      })
    );
    const brushedSteelMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.26,
        metalness: 0.85,
      })
    );

    // =========================================================================
    // HERO SUBJECT 1: 11-PART COMMERCIAL WASHING MACHINE (Positioned x = -0.22)
    // =========================================================================
    const washerAnchor = new THREE.Group();
    washerAnchor.position.set(-0.22, 0, 0);
    scene.add(washerAnchor);

    const washerContact = new THREE.Mesh(track(new THREE.PlaneGeometry(1.55, 1.55)), contactMat);
    washerContact.rotation.x = -Math.PI / 2;
    washerContact.position.set(-0.22, 0.006, 0);
    scene.add(washerContact);

    const washerGroup = new THREE.Group();
    washerAnchor.add(washerGroup);

    const footGeo = track(new THREE.CylinderGeometry(0.055, 0.065, 0.04, 18));
    const footCoords: [number, number][] = [
      [-0.38, -0.34],
      [0.38, -0.34],
      [-0.38, 0.34],
      [0.38, 0.34],
    ];
    for (const [fx, fz] of footCoords) {
      const foot = new THREE.Mesh(footGeo, rubberMat);
      foot.position.set(fx, 0.02, fz);
      foot.castShadow = true;
      washerGroup.add(foot);
    }

    const kickGeo = track(new THREE.BoxGeometry(0.94, 0.1, 0.84));
    const kickMesh = new THREE.Mesh(kickGeo, plinthBaseMat);
    kickMesh.position.set(0, 0.09, 0);
    kickMesh.castShadow = true;
    kickMesh.receiveShadow = true;
    washerGroup.add(kickMesh);

    const cabinetRearGeo = track(createRoundedCabinetGeometry(0.96, 1.24, 0.44, 0.06));
    const cabinetRearMesh = new THREE.Mesh(cabinetRearGeo, cabinetMat);
    cabinetRearMesh.position.set(0, 0.76, -0.2);
    cabinetRearMesh.castShadow = true;
    cabinetRearMesh.receiveShadow = true;
    washerGroup.add(cabinetRearMesh);

    const cabinetFrontGeo = track(
      createRoundedCabinetGeometry(0.96, 1.24, 0.34, 0.06, 0.365, -0.11)
    );
    const cabinetFrontMesh = new THREE.Mesh(cabinetFrontGeo, cabinetMat);
    cabinetFrontMesh.position.set(0, 0.76, 0.23);
    cabinetFrontMesh.castShadow = true;
    cabinetFrontMesh.receiveShadow = true;
    washerGroup.add(cabinetFrontMesh);

    const stripeGeo = track(new THREE.BoxGeometry(0.985, 0.022, 0.845));
    const stripeMesh = new THREE.Mesh(stripeGeo, accentTrimMat);
    stripeMesh.position.set(0, 1.15, 0);
    washerGroup.add(stripeMesh);

    const consoleMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.18,
        metalness: 0.25,
      })
    );
    const consoleGeo = track(new THREE.BoxGeometry(0.92, 0.21, 0.04));
    const consoleMesh = new THREE.Mesh(consoleGeo, consoleMat);
    consoleMesh.position.set(0, 1.28, 0.425);
    consoleMesh.rotation.x = -0.08;
    washerGroup.add(consoleMesh);

    const ledCanvas = document.createElement('canvas');
    ledCanvas.width = 512;
    ledCanvas.height = 128;
    const ledCtx = ledCanvas.getContext('2d')!;
    drawConsoleDisplay(ledCtx, cycleModeRef.current);
    const ledTex = track(new THREE.CanvasTexture(ledCanvas));
    ledTex.colorSpace = THREE.SRGBColorSpace;
    ledTex.anisotropy = maxAniso;

    const ledMat = track(new THREE.MeshBasicMaterial({ map: ledTex }));
    const ledPlaneGeo = track(new THREE.PlaneGeometry(0.46, 0.135));
    const ledMesh = new THREE.Mesh(ledPlaneGeo, ledMat);
    ledMesh.position.set(0.18, 1.283, 0.448);
    ledMesh.rotation.x = -0.08;
    washerGroup.add(ledMesh);

    updateLedRef.current = (nextMode: WasherCycleMode) => {
      drawConsoleDisplay(ledCtx, nextMode);
      ledTex.needsUpdate = true;
      if (!inViewport) renderer.render(scene, camera);
    };

    const drawerGeo = track(new THREE.BoxGeometry(0.2, 0.14, 0.03));
    const drawerMesh = new THREE.Mesh(drawerGeo, cabinetMat);
    drawerMesh.position.set(-0.33, 1.28, 0.438);
    drawerMesh.rotation.x = -0.08;
    washerGroup.add(drawerMesh);

    const drawerHandleGeo = track(new THREE.BoxGeometry(0.12, 0.018, 0.018));
    const drawerHandle = new THREE.Mesh(drawerHandleGeo, chromeMat);
    drawerHandle.position.set(-0.33, 1.245, 0.456);
    drawerHandle.rotation.x = -0.08;
    washerGroup.add(drawerHandle);

    const dialBezelGeo = track(new THREE.CylinderGeometry(0.056, 0.06, 0.022, 32));
    const dialBezel = new THREE.Mesh(dialBezelGeo, chromeMat);
    dialBezel.rotation.x = Math.PI / 2 - 0.08;
    dialBezel.position.set(-0.145, 1.28, 0.446);
    washerGroup.add(dialBezel);

    const dialKnobGeo = track(new THREE.CylinderGeometry(0.044, 0.048, 0.036, 32));
    const dialKnob = new THREE.Mesh(dialKnobGeo, brushedSteelMat);
    dialKnob.rotation.x = Math.PI / 2 - 0.08;
    dialKnob.position.set(-0.145, 1.28, 0.46);
    washerGroup.add(dialKnob);

    const drumGroup = new THREE.Group();
    drumGroup.position.set(0, 0.65, 0.24);
    washerGroup.add(drumGroup);

    const drumBackGeo = track(new THREE.CylinderGeometry(0.355, 0.355, 0.34, 36, 1, true));
    const drumTex = track(createPerforatedDrumTexture());
    drumTex.anisotropy = maxAniso;
    const drumWallMat = track(
      new THREE.MeshStandardMaterial({
        map: drumTex,
        color: 0xffffff,
        roughness: 0.28,
        metalness: 0.82,
        side: THREE.BackSide,
      })
    );
    const drumWall = new THREE.Mesh(drumBackGeo, drumWallMat);
    drumWall.rotation.x = Math.PI / 2;
    drumGroup.add(drumWall);

    const drumCapGeo = track(new THREE.CircleGeometry(0.355, 36));
    const drumCap = new THREE.Mesh(drumCapGeo, brushedSteelMat);
    drumCap.position.z = -0.16;
    drumGroup.add(drumCap);

    const paddleGeo = track(new THREE.BoxGeometry(0.05, 0.07, 0.28));
    for (let i = 0; i < 3; i++) {
      const angle = (i / 3) * Math.PI * 2;
      const paddle = new THREE.Mesh(paddleGeo, accentTrimMat);
      paddle.position.set(Math.cos(angle) * 0.31, Math.sin(angle) * 0.31, 0);
      paddle.rotation.z = angle + Math.PI / 2;
      drumGroup.add(paddle);
    }

    const waterSwirlGeo = track(new THREE.TorusGeometry(0.27, 0.044, 16, 36));
    const waterSwirlMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x7dd3fc,
        roughness: 0.14,
        metalness: 0.05,
        transparent: true,
        opacity: 0.58,
        clearcoat: 0.9,
      })
    );
    const waterSwirl = new THREE.Mesh(waterSwirlGeo, waterSwirlMat);
    waterSwirl.position.set(0, -0.04, 0.05);
    drumGroup.add(waterSwirl);

    const garmentColors = [0x38bdf8, 0xf472b6, 0xfbbf24, 0xf8fafc, 0x6366f1];
    const garmentGeo = track(new THREE.TorusKnotGeometry(0.072, 0.03, 28, 8, 2, 3));
    const garmentMeshes: THREE.Mesh[] = [];
    for (let i = 0; i < garmentColors.length; i++) {
      const gMat = track(
        new THREE.MeshStandardMaterial({
          color: garmentColors[i],
          roughness: 0.85,
          metalness: 0.02,
        })
      );
      const garment = new THREE.Mesh(garmentGeo, gMat);
      garment.position.set(0, 0.65, 0.24);
      washerGroup.add(garment);
      garmentMeshes.push(garment);
    }

    const gasketGeo = track(new THREE.TorusGeometry(0.365, 0.035, 18, 48));
    const gasketMesh = new THREE.Mesh(gasketGeo, rubberMat);
    gasketMesh.position.set(0, 0.65, 0.435);
    washerGroup.add(gasketMesh);

    const doorBezelGeo = track(new THREE.TorusGeometry(0.385, 0.042, 22, 54));
    const doorBezel = new THREE.Mesh(doorBezelGeo, chromeMat);
    doorBezel.position.set(0, 0.65, 0.455);
    doorBezel.castShadow = true;
    washerGroup.add(doorBezel);

    const hingeGeo = track(new THREE.BoxGeometry(0.045, 0.16, 0.035));
    const hingeMesh = new THREE.Mesh(hingeGeo, brushedSteelMat);
    hingeMesh.position.set(-0.4, 0.65, 0.445);
    washerGroup.add(hingeMesh);

    const latchGeo = track(new THREE.BoxGeometry(0.045, 0.18, 0.045));
    const latchMesh = new THREE.Mesh(latchGeo, accentTrimMat);
    latchMesh.position.set(0.39, 0.65, 0.465);
    washerGroup.add(latchMesh);

    const glassDomeGeo = track(
      new THREE.SphereGeometry(0.355, 36, 24, 0, Math.PI * 2, 0, Math.PI * 0.42)
    );
    const glassMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xe0f2fe,
        roughness: 0.06,
        metalness: 0,
        transmission: isSoftwareGl ? 0 : 0.86,
        transparent: true,
        opacity: isSoftwareGl ? 0.28 : 1,
        ior: 1.5,
        thickness: 0.25,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        depthWrite: false,
      })
    );
    const glassDome = new THREE.Mesh(glassDomeGeo, glassMat);
    glassDome.rotation.x = Math.PI / 2;
    glassDome.position.set(0, 0.65, 0.36);
    glassDome.renderOrder = 5;
    washerGroup.add(glassDome);

    // =========================================================================
    // HERO SUBJECT 2: COMPOSITE WOVEN LAUNDRY BASKET + FOLDED TOWELS (x = 0.72)
    // =========================================================================
    const basketGroup = new THREE.Group();
    basketGroup.position.set(0.72, 0, -0.14);
    scene.add(basketGroup);

    const basketContact = new THREE.Mesh(track(new THREE.PlaneGeometry(0.86, 0.86)), contactMat);
    basketContact.rotation.x = -Math.PI / 2;
    basketContact.position.set(0.72, 0.006, -0.14);
    scene.add(basketContact);

    const wovenTex = track(createWovenBasketTexture());
    wovenTex.anisotropy = maxAniso;
    const basketMat = track(
      new THREE.MeshStandardMaterial({
        map: wovenTex,
        color: 0xffffff,
        roughness: 0.82,
        metalness: 0.02,
        side: THREE.DoubleSide,
      })
    );
    const basketBodyGeo = track(new THREE.CylinderGeometry(0.28, 0.21, 0.42, 28, 1, false));
    const basketBody = new THREE.Mesh(basketBodyGeo, basketMat);
    basketBody.position.y = 0.21;
    basketBody.castShadow = true;
    basketBody.receiveShadow = true;
    basketGroup.add(basketBody);

    const basketRimGeo = track(new THREE.TorusGeometry(0.28, 0.024, 14, 32));
    const basketRimMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xc29860,
        roughness: 0.6,
        metalness: 0.06,
      })
    );
    const basketRim = new THREE.Mesh(basketRimGeo, basketRimMat);
    basketRim.rotation.x = Math.PI / 2;
    basketRim.position.y = 0.42;
    basketGroup.add(basketRim);

    // Folded towels nestled in the basket (with staggered colors)
    const towelSpecs = [
      { y: 0.44, rotY: 0.2, color: 0x7dd3fc },
      { y: 0.49, rotY: -0.35, color: 0xf9a8d4 },
      { y: 0.54, rotY: 0.12, color: 0xfef3c7 },
    ];
    const towelGeo = track(createRoundedCabinetGeometry(0.32, 0.055, 0.22, 0.015));
    towelSpecs.forEach((spec) => {
      const tMat = track(
        new THREE.MeshStandardMaterial({
          color: spec.color,
          roughness: 0.9,
          metalness: 0.01,
        })
      );
      const towel = new THREE.Mesh(towelGeo, tMat);
      towel.position.y = spec.y;
      towel.rotation.y = spec.rotY;
      towel.castShadow = true;
      basketGroup.add(towel);
    });

    // =========================================================================
    // HERO SUBJECT 3: ARTISAN PERFUME & DETERGENT FLACON (x = 0.64, z = 0.36)
    // =========================================================================
    const flaconGroup = new THREE.Group();
    flaconGroup.position.set(0.64, 0, 0.36);
    scene.add(flaconGroup);

    const flaconContact = new THREE.Mesh(track(new THREE.PlaneGeometry(0.42, 0.42)), contactMat);
    flaconContact.rotation.x = -Math.PI / 2;
    flaconContact.position.set(0.64, 0.006, 0.36);
    scene.add(flaconContact);

    const flaconProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.11, 0.0),
      new THREE.Vector2(0.125, 0.04),
      new THREE.Vector2(0.125, 0.25),
      new THREE.Vector2(0.085, 0.33),
      new THREE.Vector2(0.045, 0.36),
      new THREE.Vector2(0.045, 0.41),
      new THREE.Vector2(0.0, 0.41),
    ];
    const flaconBodyGeo = track(new THREE.LatheGeometry(flaconProfile, 28));
    const flaconBodyMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        roughness: 0.14,
        metalness: 0.06,
        clearcoat: 0.9,
        clearcoatRoughness: 0.08,
      })
    );
    const flaconBody = new THREE.Mesh(flaconBodyGeo, flaconBodyMat);
    flaconBody.castShadow = true;
    flaconGroup.add(flaconBody);

    const flaconCollarGeo = track(new THREE.CylinderGeometry(0.05, 0.05, 0.045, 24));
    const flaconCollar = new THREE.Mesh(flaconCollarGeo, chromeMat);
    flaconCollar.position.y = 0.42;
    flaconGroup.add(flaconCollar);

    const flaconNozzleGeo = track(new THREE.BoxGeometry(0.09, 0.025, 0.032));
    const flaconNozzle = new THREE.Mesh(flaconNozzleGeo, chromeMat);
    flaconNozzle.position.set(-0.025, 0.455, 0);
    flaconGroup.add(flaconNozzle);

    const labelTex = track(createFlaconLabelTexture());
    labelTex.anisotropy = maxAniso;
    const labelGeo = track(new THREE.CylinderGeometry(0.127, 0.127, 0.14, 24, 1, true, -0.75, 1.5));
    const labelMat = track(
      new THREE.MeshStandardMaterial({
        map: labelTex,
        color: 0xffffff,
        roughness: 0.45,
        metalness: 0.05,
      })
    );
    const labelMesh = new THREE.Mesh(labelGeo, labelMat);
    labelMesh.position.y = 0.15;
    labelMesh.rotation.y = 0.35;
    flaconGroup.add(labelMesh);

    const clickTargets: THREE.Object3D[] = [glassDome, doorBezel, flaconBody];

    // =========================================================================
    // INSTANCED 3D IRIDESCENT SOAP BUBBLES (32 instances)
    // =========================================================================
    const BUBBLE_COUNT = 32;
    const bubbleGeo = track(new THREE.SphereGeometry(0.042, 16, 12));
    const bubbleMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x7dd3fc,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.16,
        roughness: 0.05,
        metalness: 0.05,
        clearcoat: 1.0,
        iridescence: 1.0,
        iridescenceIOR: 1.33,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      })
    );
    const bubbleInstanced = new THREE.InstancedMesh(bubbleGeo, bubbleMat, BUBBLE_COUNT);
    bubbleInstanced.frustumCulled = false;
    bubbleInstanced.renderOrder = 6;
    scene.add(bubbleInstanced);

    const bubbleSeeds: BubbleSeed[] = [];
    for (let i = 0; i < BUBBLE_COUNT; i++) {
      const angle = (i / BUBBLE_COUNT) * Math.PI * 2 + (i % 3) * 0.4;
      const dist = 0.72 + (i % 5) * 0.16;
      bubbleSeeds.push({
        x: Math.cos(angle) * dist,
        y: 0.14 + ((i * 0.18) % 1.9),
        z: Math.sin(angle) * dist,
        baseScale: 0.52 + (i % 4) * 0.3,
        phase: i * 0.73,
        speedMul: 0.72 + (i % 3) * 0.28,
      });
    }

    updateThemeRef.current = (isDark: boolean) => {
      const bgHex = isDark ? 0x070e1c : 0xe8f4ff;
      (scene.background as THREE.Color).setHex(bgHex);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.setHex(bgHex);
      }
      floorMat.color.setHex(isDark ? 0x0b1324 : 0xdbeeff);
      plinthMat.color.setHex(isDark ? 0x162238 : 0xf8fbff);
      renderer.render(scene, camera);
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      const moveDist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moveDist > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickTargets, false);
      if (hits.length > 0) {
        bubbleBoostRef.current = 1.0;
        setCycleMode((prev) => getNextCycleMode(prev));
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(entry.contentRect.width, 200);
      const h = Math.max(entry.contentRect.height, 200);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.render(scene, camera);
    });
    resizeObserver.observe(container);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglStatus('fallback');
    };
    const onContextRestored = () => {
      setWebglStatus('ready');
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    setWebglStatus('ready');

    const startMs = performance.now();
    let lastMs = startMs;
    let frameId = 0;
    let disposed = false;
    let inViewport = true;
    let loopRunning = false;
    let currentOmega = CYCLE_PROFILES[cycleModeRef.current].targetAngularSpeed;
    let drumAngle = 0;

    function afterDraw(cb: () => void) {
      if (disposed || !inViewport) {
        loopRunning = false;
        return;
      }
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed || !inViewport) {
            loopRunning = false;
            return;
          }
          const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    }

    function updateScene(delta: number, elapsed: number) {
      const profile = CYCLE_PROFILES[cycleModeRef.current];
      currentOmega = stepAngularSpeed(currentOmega, profile.targetAngularSpeed, delta);
      drumAngle += currentOmega * delta;

      drumGroup.rotation.z = drumAngle;
      waterSwirl.rotation.z = -drumAngle * 0.45;
      dialKnob.rotation.y = THREE.MathUtils.damp(
        dialKnob.rotation.y,
        CYCLE_ORDER.indexOf(profile.id) * 0.65,
        6,
        delta
      );

      // Smoothly color-grade the plinth LED ring toward active wash cycle color
      _ringTargetColor.setHex(profile.ringColorHex);
      plinthRingMat.color.lerp(_ringTargetColor, Math.min(1, delta * 5));
      plinthRingMat.emissive.lerp(_ringTargetColor, Math.min(1, delta * 5));

      const vibAmp = currentOmega > 0.5 ? Math.min(0.0045, currentOmega * 0.00045) : 0;
      washerGroup.position.x = Math.sin(elapsed * 32) * vibAmp;
      washerGroup.rotation.z = Math.cos(elapsed * 26) * vibAmp * 0.6;

      // Subtle floating reaction on flacon when bubbles burst
      flaconGroup.position.y = bubbleBoostRef.current * 0.025 * Math.sin(elapsed * 12);

      for (let i = 0; i < garmentMeshes.length; i++) {
        const g = garmentMeshes[i];
        const orbit = computeGarmentOrbit(
          drumAngle,
          i,
          garmentMeshes.length,
          profile.agitationAmp,
          elapsed
        );
        g.position.set(orbit.x, 0.65 + orbit.y, 0.24 + orbit.z * 0.65);
        g.rotation.set(orbit.rotX, orbit.rotZ * 0.5, orbit.rotZ);
      }

      bubbleBoostRef.current = THREE.MathUtils.damp(bubbleBoostRef.current, 0, 2.5, delta);
      const speedMul = 1 + bubbleBoostRef.current * 1.4;

      for (let i = 0; i < BUBBLE_COUNT; i++) {
        const seed = bubbleSeeds[i];
        const stepped = stepBubbleParticle(
          seed.y,
          profile.bubbleRiseSpeed * seed.speedMul * speedMul,
          delta,
          0.12,
          2.05
        );
        seed.y = stepped.y;

        const swayX = seed.x + Math.sin(elapsed * 1.2 + seed.phase) * 0.09;
        const swayZ = seed.z + Math.cos(elapsed * 1.0 + seed.phase) * 0.09;
        const pulse =
          seed.baseScale *
          (1 + Math.sin(elapsed * 2.2 + seed.phase) * 0.12 + bubbleBoostRef.current * 0.25);

        _pos.set(swayX, seed.y, swayZ);
        _quat.identity();
        _scale.setScalar(pulse);
        _mat4.compose(_pos, _quat, _scale);
        bubbleInstanced.setMatrixAt(i, _mat4);
      }
      bubbleInstanced.instanceMatrix.needsUpdate = true;

      if (cameraAnimatingRef.current) {
        const preset = CAMERA_PRESETS[cameraPresetRef.current];
        const nextPos = stepDampedCoord(
          [camera.position.x, camera.position.y, camera.position.z],
          preset.position,
          delta,
          5.8
        );
        const nextLook = stepDampedCoord(
          [controls.target.x, controls.target.y, controls.target.z],
          preset.lookAt,
          delta,
          5.8
        );
        camera.position.set(...nextPos.coords);
        controls.target.set(...nextLook.coords);
        if (nextPos.settled && nextLook.settled) {
          cameraAnimatingRef.current = false;
        }
      }

      controls.update();
    }

    function tick() {
      if (disposed || !inViewport) {
        loopRunning = false;
        return;
      }
      const now = performance.now();
      const rawDelta = (now - lastMs) / 1000;
      lastMs = now;
      const delta = Math.min(rawDelta, 0.05);
      const elapsed = (now - startMs) / 1000;

      updateScene(delta, elapsed);
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    function startLoop() {
      if (disposed || loopRunning || !inViewport) return;
      loopRunning = true;
      lastMs = performance.now();
      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    // Pause WebGL render loop cleanly when scrolled out of viewport
    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        inViewport = entry.isIntersecting;
        if (inViewport) {
          startLoop();
        } else {
          cancelAnimationFrame(frameId);
          clearTimeout(frameId);
          loopRunning = false;
        }
      },
      { threshold: 0.05 }
    );
    intersectionObserver.observe(container);

    updateScene(0.016, 0);
    renderer.render(scene, camera);
    startLoop();

    return () => {
      disposed = true;
      loopRunning = false;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      intersectionObserver.disconnect();
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      for (const d of disposables) {
        d.dispose();
      }
      renderer.dispose();
    };
  }, []);

  const handleSelectPreset = (preset: CameraPresetId) => {
    setCameraPreset(preset);
    cameraPresetRef.current = preset;
    cameraAnimatingRef.current = true;
    bubbleBoostRef.current = 0.4;
  };

  const handleResetView = () => {
    handleSelectPreset('studio');
    bubbleBoostRef.current = 0.6;
  };

  return (
    <div
      data-testid="laundry-3d-canvas"
      data-cycle-mode={cycleMode}
      data-camera-preset={cameraPreset}
      data-webgl-ready={webglStatus}
      className="relative h-full min-h-[440px] w-full overflow-hidden rounded-3xl border border-slate-200/90 bg-sky-50 shadow-lg shadow-sky-900/5 lg:min-h-[500px] dark:border-slate-700/70 dark:bg-slate-950 dark:shadow-sky-950/30"
    >
      <div
        ref={mountRef}
        className="absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing"
      />

      {webglStatus === 'fallback' && (
        <div className="relative z-10 flex h-full min-h-[440px] flex-col items-center justify-center bg-gradient-to-br from-sky-100 via-white to-pink-50 p-6 text-center dark:from-slate-900 dark:to-slate-800">
          {fallbackImageUrl ? (
            <img
              src={fallbackImageUrl}
              alt="Interior studio Hura Hura Laundry"
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <SmilingLaundryMascot className="h-24 w-24" />
          )}
        </div>
      )}

      {/* Top Overlay Bar: Flex layout prevents any overlap between caption and camera controls */}
      <div className="pointer-events-none absolute inset-x-3.5 top-3.5 z-10 flex flex-wrap items-start justify-between gap-2">
        <div className="rounded-2xl border border-slate-200/90 bg-white/95 px-3 py-1.5 shadow-xs dark:border-slate-700/80 dark:bg-slate-900/95">
          <p className="font-heading text-xs font-bold text-slate-900 dark:text-white">
            Studio Laundry 3D
          </p>
          <p className="text-[11px] text-slate-600 dark:text-slate-300">
            Seret putar · Klik mesin
          </p>
        </div>

        <div className="pointer-events-auto hidden items-center gap-0.5 rounded-2xl border border-slate-200/90 bg-white/95 p-1 shadow-xs sm:flex dark:border-slate-700/80 dark:bg-slate-900/95">
          <Camera className="ml-1.5 mr-1 h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
          {CAMERA_PRESET_ORDER.map((presetId) => {
            const active = cameraPreset === presetId;
            return (
              <button
                key={presetId}
                type="button"
                onClick={() => handleSelectPreset(presetId)}
                className={`rounded-xl px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {CAMERA_PRESETS[presetId].label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Collapsible Bottom Control Dock */}
      <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={() => setControlsCollapsed((c) => !c)}
          aria-expanded={!controlsCollapsed}
          aria-label={controlsCollapsed ? 'Tampilkan kontrol 3D' : 'Sembunyikan kontrol 3D'}
          className="pointer-events-auto inline-flex items-center gap-1 rounded-xl border border-slate-200/90 bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          {controlsCollapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              Kontrol 3D
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              Sembunyikan
            </>
          )}
        </button>

        {!controlsCollapsed && (
          <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-sm dark:border-slate-700 dark:bg-slate-900/95">
            {CYCLE_ORDER.map((mode) => {
              const profile = CYCLE_PROFILES[mode];
              const active = cycleMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setCycleMode(mode);
                    if (mode !== 'pause') bubbleBoostRef.current = 0.75;
                  }}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  {profile.label}
                </button>
              );
            })}

            <div className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />

            <button
              type="button"
              onClick={handleResetView}
              aria-label="Reset sudut kamera 3D"
              className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
