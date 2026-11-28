import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RotateCw } from 'lucide-react';
import {
  SERVICE_STAGES,
  SERVICE_STAGE_ORDER,
  computeStageFloatOffset,
  getNextServiceStage,
  stepTurntableAngle,
  type ServiceStageId,
} from '../utils/laundry3DPhysics';

const _ringColor = new THREE.Color();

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
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.16)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFabricWeaveTexture(baseHex: string, stripeHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = stripeHex;
  for (let y = 0; y < 256; y += 8) {
    ctx.fillRect(0, y, 256, 2);
  }
  for (let x = 0; x < 256; x += 8) {
    ctx.fillRect(x, 0, 2, 256);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function createBeveledBoxGeometry(
  width: number,
  height: number,
  depth: number,
  radius: number
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const hw = width / 2;
  const hd = depth / 2;

  shape.moveTo(-hw + radius, -hd);
  shape.lineTo(hw - radius, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + radius);
  shape.lineTo(hw, hd - radius);
  shape.quadraticCurveTo(hw, hd, hw - radius, hd);
  shape.lineTo(-hw + radius, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - radius);
  shape.lineTo(-hw, -hd + radius);
  shape.quadraticCurveTo(-hw, -hd, -hw + radius, -hd);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.018,
    bevelThickness: 0.018,
    curveSegments: 16,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

export function LaundryServiceStage3D({ darkMode }: { darkMode: boolean }) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [stage, setStage] = useState<ServiceStageId>('kiloan');
  const [autoSpin, setAutoSpin] = useState(true);
  const [webglReady, setWebglReady] = useState<'loading' | 'ready' | 'fallback'>('loading');

  const stageRef = useRef<ServiceStageId>(stage);
  const autoSpinRef = useRef<boolean>(autoSpin);
  const darkModeRef = useRef<boolean>(darkMode);
  const updateStageRef = useRef<((next: ServiceStageId) => void) | null>(null);
  const updateThemeRef = useRef<((isDark: boolean) => void) | null>(null);

  useEffect(() => {
    stageRef.current = stage;
    updateStageRef.current?.(stage);
  }, [stage]);

  useEffect(() => {
    autoSpinRef.current = autoSpin;
  }, [autoSpin]);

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
      setWebglReady('fallback');
      return;
    }

    const width = Math.max(container.clientWidth, 300);
    const height = Math.max(container.clientHeight, 300);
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
    const initialBg = darkModeRef.current ? 0x070e1c : 0xe3effd;
    scene.background = new THREE.Color(initialBg);
    scene.fog = new THREE.FogExp2(initialBg, 0.09);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();
    disposables.push(envTarget);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 30);
    camera.position.set(1.75, 1.32, 2.25);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.45, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 1.5;
    controls.maxDistance = 4.2;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI / 2 - 0.08;
    controls.update();

    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x475569, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.2);
    keyLight.position.set(3.2, 4.6, 3.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 1.15);
    rimLight.position.set(-3.0, 2.4, -2.8);
    scene.add(rimLight);

    // Studio floor & rotating turntable
    const floorMat = track(
      new THREE.MeshStandardMaterial({
        color: darkModeRef.current ? 0x0a1324 : 0xd2e6fc,
        roughness: 0.78,
        metalness: 0.04,
      })
    );
    const floorMesh = new THREE.Mesh(track(new THREE.CircleGeometry(12, 48)), floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -0.09;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const turntableGroup = new THREE.Group();
    scene.add(turntableGroup);

    const plinthMat = track(
      new THREE.MeshStandardMaterial({
        color: darkModeRef.current ? 0x17233a : 0xf8fbff,
        roughness: 0.38,
        metalness: 0.12,
      })
    );
    const plinth = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.95, 1.02, 0.09, 48)),
      plinthMat
    );
    plinth.position.y = -0.045;
    plinth.receiveShadow = true;
    turntableGroup.add(plinth);

    const ringMat = track(
      new THREE.MeshStandardMaterial({
        color: SERVICE_STAGES[stageRef.current].ringColorHex,
        emissive: SERVICE_STAGES[stageRef.current].ringColorHex,
        emissiveIntensity: 0.85,
        roughness: 0.25,
        metalness: 0.2,
      })
    );
    const ringMesh = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.93, 0.014, 12, 56)),
      ringMat
    );
    ringMesh.rotation.x = Math.PI / 2;
    ringMesh.position.y = 0.004;
    turntableGroup.add(ringMesh);

    const contactTex = track(createContactShadowTexture());
    const contactMat = track(
      new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      })
    );
    const contactDisc = new THREE.Mesh(track(new THREE.PlaneGeometry(1.3, 1.3)), contactMat);
    contactDisc.rotation.x = -Math.PI / 2;
    contactDisc.position.y = 0.008;
    turntableGroup.add(contactDisc);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const fabricSkyTex = track(createFabricWeaveTexture('#7dd3fc', '#38bdf8'));
    fabricSkyTex.anisotropy = maxAniso;
    const fabricPinkTex = track(createFabricWeaveTexture('#f9a8d4', '#f472b6'));
    fabricPinkTex.anisotropy = maxAniso;

    const chromeMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.15,
        metalness: 0.92,
      })
    );
    const woodMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xc28a52,
        roughness: 0.68,
        metalness: 0.04,
      })
    );

    // =========================================================================
    // STAGE 1: KILOAN & SETRIKA UAP (Folded Garments Stack + Steam Iron)
    // =========================================================================
    const kiloanGroup = new THREE.Group();
    turntableGroup.add(kiloanGroup);

    const stackColors = [0x0ea5e9, 0xf472b6, 0xf8fafc, 0x38bdf8];
    const foldGeo = track(createBeveledBoxGeometry(0.62, 0.09, 0.48, 0.04));
    stackColors.forEach((col, i) => {
      const m = track(
        new THREE.MeshStandardMaterial({
          color: col,
          roughness: 0.88,
          metalness: 0.02,
        })
      );
      const mesh = new THREE.Mesh(foldGeo, m);
      mesh.position.set(-0.08, 0.06 + i * 0.105, 0);
      mesh.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.05;
      mesh.castShadow = true;
      kiloanGroup.add(mesh);
    });

    // Steam Iron resting beside/above stack
    const ironGroup = new THREE.Group();
    ironGroup.position.set(0.32, 0.14, 0.18);
    ironGroup.rotation.y = -0.5;
    kiloanGroup.add(ironGroup);

    const ironSoleGeo = track(createBeveledBoxGeometry(0.24, 0.025, 0.42, 0.06));
    const ironSole = new THREE.Mesh(ironSoleGeo, chromeMat);
    ironSole.castShadow = true;
    ironGroup.add(ironSole);

    const ironBodyMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x0284c7,
        roughness: 0.22,
        metalness: 0.12,
        clearcoat: 0.85,
      })
    );
    const ironBody = new THREE.Mesh(
      track(createBeveledBoxGeometry(0.21, 0.11, 0.34, 0.05)),
      ironBodyMat
    );
    ironBody.position.set(0, 0.07, -0.02);
    ironBody.castShadow = true;
    ironGroup.add(ironBody);

    const ironHandleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.11, 0.08),
      new THREE.Vector3(0, 0.23, 0.02),
      new THREE.Vector3(0, 0.22, -0.14),
      new THREE.Vector3(0, 0.11, -0.16),
    ]);
    const ironHandle = new THREE.Mesh(
      track(new THREE.TubeGeometry(ironHandleCurve, 20, 0.022, 12, false)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          roughness: 0.45,
          metalness: 0.1,
        })
      )
    );
    ironGroup.add(ironHandle);

    // =========================================================================
    // STAGE 2: DRY CLEAN & JAS (Structured Hanger + Tailored Suit + Collar)
    // =========================================================================
    const drycleanGroup = new THREE.Group();
    drycleanGroup.visible = false;
    turntableGroup.add(drycleanGroup);

    // Stand pole + base so hanger isn't floating ungrounded
    const standBase = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.24, 0.26, 0.04, 28)),
      chromeMat
    );
    standBase.position.y = 0.02;
    standBase.castShadow = true;
    drycleanGroup.add(standBase);

    const standPole = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.02, 0.02, 1.05, 16)),
      chromeMat
    );
    standPole.position.set(0, 0.54, -0.12);
    drycleanGroup.add(standPole);

    const standArm = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.015, 0.015, 0.18, 12)),
      chromeMat
    );
    standArm.rotation.x = Math.PI / 2;
    standArm.position.set(0, 1.05, -0.04);
    drycleanGroup.add(standArm);

    const suitGroup = new THREE.Group();
    suitGroup.position.set(0, 0.54, 0.04);
    drycleanGroup.add(suitGroup);

    const hangerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.34, 0.34, 0),
      new THREE.Vector3(-0.16, 0.42, 0),
      new THREE.Vector3(0, 0.44, 0),
      new THREE.Vector3(0.16, 0.42, 0),
      new THREE.Vector3(0.34, 0.34, 0),
    ]);
    const hangerMesh = new THREE.Mesh(
      track(new THREE.TubeGeometry(hangerCurve, 24, 0.022, 12, false)),
      woodMat
    );
    suitGroup.add(hangerMesh);

    const hookMesh = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.036, 0.008, 10, 24, Math.PI * 1.45)),
      chromeMat
    );
    hookMesh.position.set(0, 0.49, 0);
    suitGroup.add(hookMesh);

    const suitJacketMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.78,
        metalness: 0.05,
      })
    );
    const suitTorso = new THREE.Mesh(
      track(createBeveledBoxGeometry(0.52, 0.62, 0.18, 0.06)),
      suitJacketMat
    );
    suitTorso.position.set(0, 0.06, 0);
    suitTorso.castShadow = true;
    suitGroup.add(suitTorso);

    const shirtFront = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.16, 0.45, 0.2)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0xf8fafc,
          roughness: 0.85,
          metalness: 0.02,
        })
      )
    );
    shirtFront.position.set(0, 0.14, 0.01);
    suitGroup.add(shirtFront);

    const tieMesh = new THREE.Mesh(
      track(new THREE.ConeGeometry(0.038, 0.28, 4)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0x6366f1,
          roughness: 0.45,
          metalness: 0.12,
        })
      )
    );
    tieMesh.rotation.z = Math.PI;
    tieMesh.position.set(0, 0.18, 0.12);
    suitGroup.add(tieMesh);

    // =========================================================================
    // STAGE 3: BEDCOVER & KARPET (Rolled Carpet + Plump Pillow & Quilt)
    // =========================================================================
    const bedcoverGroup = new THREE.Group();
    bedcoverGroup.visible = false;
    turntableGroup.add(bedcoverGroup);

    const quiltMesh = new THREE.Mesh(
      track(createBeveledBoxGeometry(0.76, 0.22, 0.58, 0.08)),
      track(
        new THREE.MeshStandardMaterial({
          map: fabricSkyTex,
          color: 0xffffff,
          roughness: 0.88,
          metalness: 0.02,
        })
      )
    );
    quiltMesh.position.set(0, 0.13, -0.05);
    quiltMesh.castShadow = true;
    bedcoverGroup.add(quiltMesh);

    const pillowMesh = new THREE.Mesh(
      track(createBeveledBoxGeometry(0.46, 0.12, 0.34, 0.07)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.9,
          metalness: 0.01,
        })
      )
    );
    pillowMesh.position.set(-0.08, 0.32, -0.08);
    pillowMesh.rotation.x = 0.12;
    pillowMesh.castShadow = true;
    bedcoverGroup.add(pillowMesh);

    // Rolled woven rug in front
    const rugOuter = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.13, 0.13, 0.74, 28)),
      track(
        new THREE.MeshStandardMaterial({
          map: fabricPinkTex,
          color: 0xffffff,
          roughness: 0.9,
          metalness: 0.02,
        })
      )
    );
    rugOuter.rotation.z = Math.PI / 2;
    rugOuter.rotation.y = 0.2;
    rugOuter.position.set(0.05, 0.13, 0.34);
    rugOuter.castShadow = true;
    bedcoverGroup.add(rugOuter);

    const rugCore = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.07, 0.07, 0.76, 20)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0xfef3c7,
          roughness: 0.86,
        })
      )
    );
    rugCore.rotation.z = Math.PI / 2;
    rugCore.rotation.y = 0.2;
    rugCore.position.set(0.05, 0.13, 0.34);
    bedcoverGroup.add(rugCore);

    // =========================================================================
    // STAGE 4: DEEP CLEAN SEPATU (Multi-Part Sculpted Sneaker + Brush)
    // =========================================================================
    const sneakerGroup = new THREE.Group();
    sneakerGroup.visible = false;
    turntableGroup.add(sneakerGroup);

    const shoeAssembly = new THREE.Group();
    shoeAssembly.position.set(-0.06, 0.04, 0);
    shoeAssembly.rotation.y = 0.28;
    sneakerGroup.add(shoeAssembly);

    const soleMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.55,
        metalness: 0.04,
      })
    );
    const outsole = new THREE.Mesh(
      track(createBeveledBoxGeometry(0.3, 0.07, 0.68, 0.09)),
      soleMat
    );
    outsole.position.y = 0.035;
    outsole.castShadow = true;
    shoeAssembly.add(outsole);

    const upperMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x0ea5e9,
        roughness: 0.62,
        metalness: 0.04,
        sheen: 0.6,
        sheenColor: new THREE.Color(0xbae6fd),
      })
    );
    const shoeUpper = new THREE.Mesh(
      track(createBeveledBoxGeometry(0.25, 0.16, 0.46, 0.08)),
      upperMat
    );
    shoeUpper.position.set(0, 0.14, 0.04);
    shoeUpper.castShadow = true;
    shoeAssembly.add(shoeUpper);

    const heelCollar = new THREE.Mesh(
      track(createBeveledBoxGeometry(0.24, 0.22, 0.24, 0.08)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          roughness: 0.72,
        })
      )
    );
    heelCollar.position.set(0, 0.18, -0.17);
    heelCollar.castShadow = true;
    shoeAssembly.add(heelCollar);

    const toeCap = new THREE.Mesh(
      track(createBeveledBoxGeometry(0.23, 0.09, 0.22, 0.08)),
      soleMat
    );
    toeCap.position.set(0, 0.11, 0.21);
    shoeAssembly.add(toeCap);

    // 3 Lace bars
    const laceGeo = track(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 10));
    for (let i = 0; i < 3; i++) {
      const lace = new THREE.Mesh(laceGeo, soleMat);
      lace.rotation.z = Math.PI / 2;
      lace.position.set(0, 0.235 - i * 0.025, -0.02 + i * 0.065);
      shoeAssembly.add(lace);
    }

    // Wooden Shoe Brush resting beside sneaker
    const brushWood = new THREE.Mesh(
      track(createBeveledBoxGeometry(0.11, 0.04, 0.28, 0.025)),
      woodMat
    );
    brushWood.position.set(0.34, 0.055, 0.14);
    brushWood.rotation.y = -0.35;
    brushWood.castShadow = true;
    sneakerGroup.add(brushWood);

    const brushBristles = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.095, 0.035, 0.25)),
      track(new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.95 }))
    );
    brushBristles.position.set(0.34, 0.02, 0.14);
    brushBristles.rotation.y = -0.35;
    sneakerGroup.add(brushBristles);

    const stageGroups: Record<ServiceStageId, THREE.Group> = {
      kiloan: kiloanGroup,
      dryclean: drycleanGroup,
      bedcover: bedcoverGroup,
      sneaker: sneakerGroup,
    };

    updateStageRef.current = (nextStage: ServiceStageId) => {
      (Object.keys(stageGroups) as ServiceStageId[]).forEach((key) => {
        stageGroups[key].visible = key === nextStage;
      });
      const spec = SERVICE_STAGES[nextStage];
      ringMat.color.setHex(spec.ringColorHex);
      ringMat.emissive.setHex(spec.ringColorHex);
      renderer.render(scene, camera);
    };
    updateStageRef.current(stageRef.current);

    updateThemeRef.current = (isDark: boolean) => {
      const bgHex = isDark ? 0x070e1c : 0xe3effd;
      (scene.background as THREE.Color).setHex(bgHex);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.setHex(bgHex);
      }
      floorMat.color.setHex(isDark ? 0x0a1324 : 0xd2e6fc);
      plinthMat.color.setHex(isDark ? 0x17233a : 0xf8fbff);
      renderer.render(scene, camera);
    };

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
      setWebglReady('fallback');
    };
    const onContextRestored = () => {
      setWebglReady('ready');
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    setWebglReady('ready');

    const startMs = performance.now();
    let lastMs = startMs;
    let frameId = 0;
    let disposed = false;
    let inViewport = false;
    let loopRunning = false;
    let turntableAngle = 0;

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
      const spec = SERVICE_STAGES[stageRef.current];
      _ringColor.setHex(spec.ringColorHex);
      ringMat.color.lerp(_ringColor, Math.min(1, delta * 5));
      ringMat.emissive.lerp(_ringColor, Math.min(1, delta * 5));

      if (autoSpinRef.current) {
        turntableAngle = stepTurntableAngle(turntableAngle, 0.45, delta);
        turntableGroup.rotation.y = turntableAngle;
      }

      // Gentle float on iron / suit / shoe assembly
      ironGroup.position.y = 0.14 + computeStageFloatOffset(elapsed, 0.025, 2.1);
      suitGroup.rotation.y = Math.sin(elapsed * 1.1) * 0.08;
      shoeAssembly.position.y = 0.04 + computeStageFloatOffset(elapsed, 0.02, 1.7);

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

    // Draw initial crisp frame immediately even before scroll into view
    updateScene(0.016, 0);
    renderer.render(scene, camera);

    return () => {
      disposed = true;
      loopRunning = false;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      intersectionObserver.disconnect();
      resizeObserver.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      for (const d of disposables) {
        d.dispose();
      }
      renderer.dispose();
    };
  }, []);

  const currentSpec = SERVICE_STAGES[stage];

  return (
    <div
      data-testid="laundry-service-stage-3d"
      data-active-stage={stage}
      data-webgl-ready={webglReady}
      className="surface-card grid grid-cols-1 overflow-hidden rounded-3xl border border-slate-200/80 lg:grid-cols-12 dark:border-slate-800/80"
    >
      {/* Left Interactive 3D Turntable Stage */}
      <div className="relative min-h-[340px] bg-sky-50 lg:col-span-7 lg:min-h-[400px] dark:bg-slate-950">
        <div
          ref={mountRef}
          className="absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing"
        />

        <div className="pointer-events-none absolute top-4 left-4 z-10 rounded-2xl border border-slate-200/90 bg-white/95 px-3.5 py-2 shadow-xs dark:border-slate-700/80 dark:bg-slate-900/95">
          <p className="font-heading text-xs font-bold text-slate-900 dark:text-white">
            Eksplorasi Layanan 3D
          </p>
          <p className="text-[11px] text-slate-600 dark:text-slate-300">
            Seret untuk putar 360° · {currentSpec.durationLabel}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setAutoSpin((s) => !s)}
          aria-pressed={autoSpin}
          className="absolute top-4 right-4 z-10 inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/95 px-3 py-1.5 text-[11px] font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-50 dark:border-slate-700/80 dark:bg-slate-900/95 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RotateCw className={`h-3.5 w-3.5 ${autoSpin ? 'text-sky-600 dark:text-sky-400' : ''}`} />
          {autoSpin ? 'Putar Otomatis' : 'Dijeda'}
        </button>
      </div>

      {/* Right Stage Switcher & Specification */}
      <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
            Etalase Perawatan 3D
          </p>
          <h3 className="font-heading mt-1.5 text-2xl font-bold text-slate-900 dark:text-white">
            {currentSpec.label}
          </h3>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {currentSpec.subtitle}
          </p>

          <div className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
            {SERVICE_STAGE_ORDER.map((stageId, idx) => {
              const item = SERVICE_STAGES[stageId];
              const active = stage === stageId;
              return (
                <button
                  key={stageId}
                  type="button"
                  onClick={() => setStage(stageId)}
                  className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-left text-sm font-semibold transition-all ${
                    active
                      ? 'border-sky-500 bg-gradient-to-r from-sky-600 to-indigo-600 text-white shadow-sm'
                      : 'border-slate-200/90 bg-white/80 text-slate-700 hover:border-sky-300 hover:bg-sky-50/70 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:border-sky-700 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <span>
                    <span
                      className={`font-mono-num mr-2 text-xs ${
                        active ? 'text-sky-100' : 'text-slate-400'
                      }`}
                    >
                      0{idx + 1}.
                    </span>
                    {item.label}
                  </span>
                  <span
                    className={`font-mono-num text-xs ${
                      active ? 'text-sky-100' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {item.durationLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between border-t border-slate-200/80 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <span>Model 3D interaktif per kategori layanan</span>
          <button
            type="button"
            onClick={() => setStage((s) => getNextServiceStage(s))}
            className="font-semibold text-sky-600 transition-colors hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300"
          >
            Berikutnya &rarr;
          </button>
        </div>
      </div>
    </div>
  );
}
