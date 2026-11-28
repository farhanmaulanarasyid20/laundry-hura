import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import {
  CYCLE_ORDER,
  CYCLE_PROFILES,
  computeGarmentOrbit,
  getNextCycleMode,
  stepAngularSpeed,
  stepBubbleParticle,
  type WasherCycleMode,
} from '../utils/laundry3DPhysics';
import { SmilingLaundryMascot } from './MascotBubble';

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _targetCamPos = new THREE.Vector3(2.15, 1.48, 2.85);
const _targetLookAt = new THREE.Vector3(0, 0.72, 0);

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
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.42)');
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

  // Subtle brushed metal streaks
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 1;
  for (let y = 0; y < 256; y += 4) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Perforated drum dimples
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

function drawConsoleDisplay(
  ctx: CanvasRenderingContext2D,
  mode: WasherCycleMode
): void {
  const profile = CYCLE_PROFILES[mode];
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 128);

  // Inner glass bezel glow line
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, 496, 112);

  // Brand mark left side
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('HURA HURA', 28, 52);

  ctx.fillStyle = profile.accentHex;
  ctx.font = '600 18px sans-serif';
  ctx.fillText(profile.label.toUpperCase(), 28, 86);

  // Digital timer & RPM right side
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
  const [controlsCollapsed, setControlsCollapsed] = useState(false);
  const [webglStatus, setWebglStatus] = useState<'loading' | 'ready' | 'fallback'>('loading');

  const cycleModeRef = useRef<WasherCycleMode>(cycleMode);
  const darkModeRef = useRef<boolean>(darkMode);
  const resetCameraRef = useRef<boolean>(false);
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
    renderer.toneMappingExposure = 1.08;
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
    const initialBg = darkModeRef.current ? 0x0b1220 : 0xeaf6ff;
    scene.background = new THREE.Color(initialBg);
    scene.fog = new THREE.FogExp2(initialBg, 0.085);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();
    disposables.push(envTarget);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 40);
    camera.position.copy(_targetCamPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(_targetLookAt);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.minDistance = 2.1;
    controls.maxDistance = 5.2;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI / 2 - 0.08;
    controls.update();

    const onControlStart = () => {
      resetCameraRef.current = false;
    };
    controls.addEventListener('start', onControlStart);

    // 3-Point Warm/Cool Studio Lighting
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x64748b, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e8, 2.2);
    keyLight.position.set(3.6, 5.2, 3.8);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.camera.left = -2.5;
    keyLight.shadow.camera.right = 2.5;
    keyLight.shadow.camera.top = 2.5;
    keyLight.shadow.camera.bottom = -2.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.15);
    rimLight.position.set(-3.2, 2.8, -3.4);
    scene.add(rimLight);

    // Studio Pedestal & Ground
    const floorMat = track(
      new THREE.MeshStandardMaterial({
        color: darkModeRef.current ? 0x0f172a : 0xdceeff,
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
        color: darkModeRef.current ? 0x1e293b : 0xf8fafc,
        roughness: 0.48,
        metalness: 0.08,
      })
    );
    const plinthGeo = track(new THREE.CylinderGeometry(1.18, 1.24, 0.08, 48));
    const plinthMesh = new THREE.Mesh(plinthGeo, plinthMat);
    plinthMesh.position.y = -0.04;
    plinthMesh.receiveShadow = true;
    scene.add(plinthMesh);

    // Soft radial contact shadow right on pedestal top
    const contactTex = track(createContactShadowTexture());
    const contactMat = track(
      new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      })
    );
    const contactGeo = track(new THREE.PlaneGeometry(1.75, 1.75));
    const contactMesh = new THREE.Mesh(contactGeo, contactMat);
    contactMesh.rotation.x = -Math.PI / 2;
    contactMesh.position.y = 0.006;
    scene.add(contactMesh);

    // =========================================================================
    // COMPOSITE 11-PART COMMERCIAL WASHING MACHINE GROUP (Bottom-center y = 0)
    // =========================================================================
    const washerGroup = new THREE.Group();
    scene.add(washerGroup);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Shared PBR materials with calibrated roughness/metalness contrast
    const cabinetMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xf4f9ff,
        roughness: 0.24,
        metalness: 0.06,
        clearcoat: 0.6,
        clearcoatRoughness: 0.18,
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

    // Part 1: 4 Rubber anti-vibration feet (sit at y = 0..0.04)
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

    // Part 2: Base kickplate plinth (y = 0.04..0.14)
    const kickGeo = track(new THREE.BoxGeometry(0.94, 0.1, 0.84));
    const kickMesh = new THREE.Mesh(kickGeo, plinthBaseMat);
    kickMesh.position.set(0, 0.09, 0);
    kickMesh.castShadow = true;
    kickMesh.receiveShadow = true;
    washerGroup.add(kickMesh);

    // Part 3: Split cabinet into solid rear housing + hollow-porthole front fascia
    // so the interior stainless drum and tumbling clothes are 100% visible!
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

    // Part 4: Subtle sky-blue shoulder accent stripe
    const stripeGeo = track(new THREE.BoxGeometry(0.985, 0.022, 0.845));
    const stripeMesh = new THREE.Mesh(stripeGeo, accentTrimMat);
    stripeMesh.position.set(0, 1.15, 0);
    washerGroup.add(stripeMesh);

    // Part 5: Glossy Top Control Console + Dynamic CanvasTexture LED Screen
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

    const ledMat = track(
      new THREE.MeshBasicMaterial({
        map: ledTex,
      })
    );
    const ledPlaneGeo = track(new THREE.PlaneGeometry(0.46, 0.135));
    const ledMesh = new THREE.Mesh(ledPlaneGeo, ledMat);
    ledMesh.position.set(0.18, 1.283, 0.448);
    ledMesh.rotation.x = -0.08;
    washerGroup.add(ledMesh);

    updateLedRef.current = (nextMode: WasherCycleMode) => {
      drawConsoleDisplay(ledCtx, nextMode);
      ledTex.needsUpdate = true;
    };

    // Part 6: Detergent drawer & metallic pull handle (top-left of console)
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

    // Part 7: Rotary Program Selector Dial + Chrome Bezel (cleanly spaced left of LED)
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

    // Part 8: Recessed Drum Cavity + Rotating Stainless Inner Drum + 3 Lifter Paddles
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

    // 3 Drum Lifter Paddles mounted inside the rotating drum
    const paddleGeo = track(new THREE.BoxGeometry(0.05, 0.07, 0.28));
    for (let i = 0; i < 3; i++) {
      const angle = (i / 3) * Math.PI * 2;
      const paddle = new THREE.Mesh(paddleGeo, accentTrimMat);
      paddle.position.set(Math.cos(angle) * 0.31, Math.sin(angle) * 0.31, 0);
      paddle.rotation.z = angle + Math.PI / 2;
      drumGroup.add(paddle);
    }

    // Water swirl ring inside drum
    const waterSwirlGeo = track(new THREE.TorusGeometry(0.27, 0.042, 16, 36));
    const waterSwirlMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x7dd3fc,
        roughness: 0.15,
        metalness: 0.05,
        transparent: true,
        opacity: 0.56,
        clearcoat: 0.9,
      })
    );
    const waterSwirl = new THREE.Mesh(waterSwirlGeo, waterSwirlMat);
    waterSwirl.position.set(0, -0.04, 0.05);
    drumGroup.add(waterSwirl);

    // Part 9: Tumbling Colorful Laundry Garments inside the drum
    const garmentColors = [0x38bdf8, 0xf472b6, 0xfbbf24, 0xf8fafc, 0x0ea5e9];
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

    // Part 10: Door Rubber Gasket + Chrome Bezel Ring + Hinge + Latch Handle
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

    // Part 11: Optical Glass Porthole Dome (click target for Raycaster!)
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

    // Interactive raycast proxy on the washer door
    const clickTargets: THREE.Object3D[] = [glassDome, doorBezel];

    // =========================================================================
    // INSTANCED 3D IRIDESCENT SOAP BUBBLES (28 instances)
    // =========================================================================
    const BUBBLE_COUNT = 28;
    const bubbleGeo = track(new THREE.SphereGeometry(0.045, 18, 14));
    const bubbleMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x7dd3fc,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.14,
        roughness: 0.05,
        metalness: 0.05,
        clearcoat: 1.0,
        iridescence: 1.0,
        iridescenceIOR: 1.33,
        transparent: true,
        opacity: 0.52,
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
      const dist = 0.65 + (i % 5) * 0.14;
      bubbleSeeds.push({
        x: Math.cos(angle) * dist,
        y: 0.15 + ((i * 0.19) % 1.85),
        z: Math.sin(angle) * dist,
        baseScale: 0.55 + (i % 4) * 0.32,
        phase: i * 0.73,
        speedMul: 0.75 + (i % 3) * 0.28,
      });
    }

    // Theme reactivity (Light / Dark mode)
    updateThemeRef.current = (isDark: boolean) => {
      const bgHex = isDark ? 0x0b1220 : 0xeaf6ff;
      (scene.background as THREE.Color).setHex(bgHex);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.setHex(bgHex);
      }
      floorMat.color.setHex(isDark ? 0x0f172a : 0xdceeff);
      plinthMat.color.setHex(isDark ? 0x1e293b : 0xf8fafc);
    };

    // Raycaster pointer interaction (click washer door to cycle mode & burst bubbles)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      const moveDist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moveDist > 6) return; // Dragged OrbitControls, not a click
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

    // ResizeObserver for crisp responsive viewport
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(entry.contentRect.width, 200);
      const h = Math.max(entry.contentRect.height, 200);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // WebGL context loss safety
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

    // Animation loop with software-WebGL afterDraw pacing using performance.now()
    const startMs = performance.now();
    let lastMs = startMs;
    let frameId = 0;
    let disposed = false;
    let currentOmega = CYCLE_PROFILES[cycleModeRef.current].targetAngularSpeed;
    let drumAngle = 0;

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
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

      // Rotate inner drum & program dial
      drumGroup.rotation.z = drumAngle;
      waterSwirl.rotation.z = -drumAngle * 0.45;
      dialKnob.rotation.y = THREE.MathUtils.damp(
        dialKnob.rotation.y,
        CYCLE_ORDER.indexOf(profile.id) * 0.65,
        6,
        delta
      );

      // Subtle authentic cabinet micro-vibration proportional to spin speed
      const vibAmp = currentOmega > 0.5 ? Math.min(0.0045, currentOmega * 0.00045) : 0;
      washerGroup.position.x = Math.sin(elapsed * 32) * vibAmp;
      washerGroup.rotation.z = Math.cos(elapsed * 26) * vibAmp * 0.6;

      // Tumble colorful garments inside drum cavity (centered at y = 0.65, z = 0.24)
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

      // Decay bubble boost & advance 28 instanced soap bubbles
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
        const pulse = seed.baseScale * (1 + Math.sin(elapsed * 2.2 + seed.phase) * 0.12 + bubbleBoostRef.current * 0.25);

        _pos.set(swayX, seed.y, swayZ);
        _quat.identity();
        _scale.setScalar(pulse);
        _mat4.compose(_pos, _quat, _scale);
        bubbleInstanced.setMatrixAt(i, _mat4);
      }
      bubbleInstanced.instanceMatrix.needsUpdate = true;

      // Smooth camera reset transition when requested
      if (resetCameraRef.current) {
        const dampAlpha = 1 - Math.exp(-5.5 * delta);
        camera.position.lerp(_targetCamPos, dampAlpha);
        controls.target.lerp(_targetLookAt, dampAlpha);
        if (camera.position.distanceTo(_targetCamPos) < 0.015) {
          camera.position.copy(_targetCamPos);
          controls.target.copy(_targetLookAt);
          resetCameraRef.current = false;
        }
      }

      controls.update();
    }

    function tick() {
      if (disposed) return;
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

    // Initial synchronous draw then kick off paced loop
    updateScene(0.016, 0);
    renderer.render(scene, camera);
    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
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

  const handleResetView = () => {
    resetCameraRef.current = true;
    bubbleBoostRef.current = 0.6;
  };

  return (
    <div
      data-testid="laundry-3d-canvas"
      data-cycle-mode={cycleMode}
      data-webgl-ready={webglStatus}
      className="relative h-full min-h-[420px] w-full overflow-hidden rounded-3xl border border-slate-200 bg-sky-50 shadow-sm lg:min-h-[470px] dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Isolated WebGL canvas mount point */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing" />

      {/* Graceful styled fallback if WebGL is unavailable */}
      {webglStatus === 'fallback' && (
        <div className="relative z-10 flex h-full min-h-[420px] flex-col items-center justify-center bg-gradient-to-br from-sky-100 via-white to-pink-50 p-6 text-center dark:from-slate-900 dark:to-slate-800">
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

      {/* Minimal Top-Left Corner Caption (Unobtrusive, No Pulsating Dots, No Backdrop-Blur) */}
      <div className="pointer-events-none absolute top-4 left-4 z-10 rounded-2xl border border-slate-200/80 bg-white/90 px-3.5 py-2 shadow-xs dark:border-slate-700/80 dark:bg-slate-900/90">
        <p className="font-display text-xs font-bold text-slate-900 dark:text-white">
          Simulasi Mesin Cuci 3D
        </p>
        <p className="text-[11px] text-slate-600 dark:text-slate-300">
          Seret untuk memutar · Klik pintu drum
        </p>
      </div>

      {/* Unified Collapsible Bottom Control Dock (Zero Viewport Occlusion, Solid rgba without backdrop-filter) */}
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
