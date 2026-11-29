import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Camera, ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import {
  CAMERA_PRESETS,
  CAMERA_PRESET_ORDER,
  CYCLE_ORDER,
  CYCLE_PROFILES,
  computeDrumFloatKinematics,
  computeGarmentOrbit,
  getNextCycleMode,
  stepAngularSpeed,
  stepBubbleParticle,
  stepDampedCoord,
  type CameraPresetId,
  type WasherCycleMode,
} from '../utils/laundry3DPhysics';
import { SmilingLaundryMascot } from './MascotBubble';

const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _ringTargetColor = new THREE.Color();

const GARMENT_COLORS = [0x38bdf8, 0xf472b6, 0xfbbf24, 0x34d399, 0xf8fafc] as const;
const ACCENT_BUBBLE_COUNT = 14;
const PARTICLE_BUBBLE_COUNT = 64;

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

function createPerforatedDrumTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 256);
  grad.addColorStop(0, '#cbd5e1');
  grad.addColorStop(0.5, '#f1f5f9');
  grad.addColorStop(1, '#94a3b8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = '#334155';
  const rows = 8;
  const cols = 16;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = (c + 0.5 + (r % 2 === 0 ? 0.25 : -0.25)) * (512 / cols);
      const y = (r + 0.5) * (256 / rows);
      ctx.beginPath();
      ctx.arc(x, y, 5.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 122);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.42)');
  grad.addColorStop(0.5, 'rgba(14, 165, 233, 0.16)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoapBubbleSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.44;

  // Translucent soapy interior with iridescent rim
  const rimGrad = ctx.createRadialGradient(cx, cy, radius * 0.2, cx, cy, radius);
  rimGrad.addColorStop(0.0, 'rgba(224, 242, 254, 0.04)');
  rimGrad.addColorStop(0.62, 'rgba(186, 230, 253, 0.14)');
  rimGrad.addColorStop(0.84, 'rgba(56, 189, 248, 0.58)');
  rimGrad.addColorStop(0.93, 'rgba(244, 114, 182, 0.72)');
  rimGrad.addColorStop(0.98, 'rgba(255, 255, 255, 0.85)');
  rimGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0)');

  ctx.fillStyle = rimGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  // Crisp top-left specular crescent highlight
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.74, Math.PI * 1.12, Math.PI * 1.48);
  ctx.stroke();

  // Secondary tiny glint dot
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.beginPath();
  ctx.arc(cx + radius * 0.38, cy + radius * 0.36, 4.2, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawCapsuleDisplay(ctx: CanvasRenderingContext2D, mode: WasherCycleMode) {
  const profile = CYCLE_PROFILES[mode];
  ctx.fillStyle = '#071124';
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = profile.accentHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 120);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('HURA DRUM 3D', 24, 40);

  ctx.fillStyle = profile.accentHex;
  ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(profile.label.toUpperCase(), 24, 92);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 38px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(profile.ledTime, 486, 58);

  ctx.fillStyle = '#38bdf8';
  ctx.font = '600 20px "JetBrains Mono", monospace';
  ctx.fillText(profile.ledRpm, 486, 96);
  ctx.textAlign = 'left';
}

function createPortholeDomeGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const r = t * 0.56;
    const y = Math.cos(t * Math.PI * 0.5) * 0.12;
    pts.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(pts, 48);
  geo.rotateX(Math.PI / 2);
  return geo;
}

function StudioEnvironment() {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmremGenerator = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    return () => {
      scene.environment = null;
      envTarget.dispose();
    };
  }, [gl, scene]);

  return null;
}

function SoftwareWebGLPacer({
  active,
  isSoftwareGl,
}: {
  active: boolean;
  isSoftwareGl: boolean;
}) {
  const { gl, invalidate } = useThree();

  useEffect(() => {
    if (!isSoftwareGl || !active) return;

    let timerId = 0;
    let disposed = false;

    const scheduleAfterDraw = () => {
      if (disposed) return;
      const context = gl.getContext() as WebGL2RenderingContext;
      if (typeof context.fenceSync === 'function') {
        const sync = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
        context.flush();
        const poll = () => {
          if (disposed) {
            if (sync) context.deleteSync(sync);
            return;
          }
          const status = sync
            ? context.getSyncParameter(sync, context.SYNC_STATUS)
            : context.SIGNALED;
          if (status === context.UNSIGNALED) {
            timerId = window.setTimeout(poll, 6);
          } else {
            if (sync) context.deleteSync(sync);
            timerId = window.setTimeout(() => {
              if (disposed) return;
              invalidate();
              scheduleAfterDraw();
            }, 80);
          }
        };
        timerId = window.setTimeout(poll, 6);
      } else {
        timerId = window.setTimeout(() => {
          if (disposed) return;
          invalidate();
          scheduleAfterDraw();
        }, 80);
      }
    };

    invalidate();
    scheduleAfterDraw();

    return () => {
      disposed = true;
      window.clearTimeout(timerId);
    };
  }, [active, gl, invalidate, isSoftwareGl]);

  return null;
}

function CameraRig({
  cameraPreset,
  presetTrigger,
  isSoftwareGl,
}: {
  cameraPreset: CameraPresetId;
  presetTrigger: number;
  isSoftwareGl: boolean;
}) {
  const { camera, gl, invalidate } = useThree();
  const controlsRef = useRef<OrbitControls | null>(null);
  const animatingRef = useRef(false);
  const targetPresetRef = useRef<CameraPresetId>(cameraPreset);

  useEffect(() => {
    targetPresetRef.current = cameraPreset;
    animatingRef.current = true;
    invalidate();
  }, [cameraPreset, presetTrigger, invalidate]);

  useEffect(() => {
    const controls = new OrbitControls(camera, gl.domElement);
    controls.target.set(...CAMERA_PRESETS.studio.lookAt);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 1.55;
    controls.maxDistance = 4.2;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.update();

    const onStart = () => {
      animatingRef.current = false;
    };
    const onChange = () => {
      if (isSoftwareGl) invalidate();
    };

    controls.addEventListener('start', onStart);
    controls.addEventListener('change', onChange);
    controlsRef.current = controls;

    return () => {
      controls.removeEventListener('start', onStart);
      controls.removeEventListener('change', onChange);
      controls.dispose();
      controlsRef.current = null;
    };
  }, [camera, gl, invalidate, isSoftwareGl]);

  useFrame((_, rawDelta) => {
    const controls = controlsRef.current;
    if (!controls) return;

    if (animatingRef.current) {
      const dt = Math.min(rawDelta, 0.05);
      const preset = CAMERA_PRESETS[targetPresetRef.current];
      const nextPos = stepDampedCoord(
        [camera.position.x, camera.position.y, camera.position.z],
        preset.position,
        dt,
        6.0
      );
      const nextLook = stepDampedCoord(
        [controls.target.x, controls.target.y, controls.target.z],
        preset.lookAt,
        dt,
        6.0
      );
      camera.position.set(...nextPos.coords);
      controls.target.set(...nextLook.coords);
      if (nextPos.settled && nextLook.settled) {
        animatingRef.current = false;
      }
    }

    controls.update();
  });

  return null;
}

function FloatingGlassLaundryDrum({
  cycleMode,
  darkMode,
  isSoftwareGl,
  onCycleDrum,
}: {
  cycleMode: WasherCycleMode;
  darkMode: boolean;
  isSoftwareGl: boolean;
  onCycleDrum: () => void;
}) {
  const { gl, invalidate } = useThree();
  const floatGroupRef = useRef<THREE.Group | null>(null);
  const spinDrumRef = useRef<THREE.Group | null>(null);
  const waterRingRef = useRef<THREE.Mesh | null>(null);
  const dialKnobRef = useRef<THREE.Mesh | null>(null);
  const ledRingMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const floorRingMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const shadowPlaneRef = useRef<THREE.Mesh | null>(null);
  const shadowMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const garmentRefs = useRef<(THREE.Mesh | null)[]>([]);
  const bubbleInstancedRef = useRef<THREE.InstancedMesh | null>(null);

  const omegaRef = useRef(CYCLE_PROFILES[cycleMode].targetAngularSpeed);
  const drumAngleRef = useRef(0);
  const elapsedRef = useRef(0);
  const bubbleBoostRef = useRef(0);

  const maxAniso = useMemo(() => gl.capabilities.getMaxAnisotropy(), [gl]);

  const drumTex = useMemo(() => {
    const tex = createPerforatedDrumTexture();
    tex.anisotropy = maxAniso;
    return tex;
  }, [maxAniso]);

  const contactShadowTex = useMemo(() => createContactShadowTexture(), []);
  const soapSpriteTex = useMemo(() => createSoapBubbleSpriteTexture(), []);
  const portholeGeo = useMemo(() => createPortholeDomeGeometry(), []);

  const ledDisplay = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    drawCapsuleDisplay(ctx, 'normal');
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    return { ctx, tex };
  }, [maxAniso]);

  const bubbleSeeds = useMemo(
    () =>
      Array.from({ length: ACCENT_BUBBLE_COUNT }, (_, i) => {
        const angle = (i / ACCENT_BUBBLE_COUNT) * Math.PI * 2;
        const radius = 0.74 + (i % 4) * 0.16;
        return {
          x: Math.cos(angle) * radius,
          y: 0.18 + ((i * 0.24) % 1.55),
          z: Math.sin(angle) * radius * 0.82,
          baseScale: 0.65 + (i % 3) * 0.28,
          phase: i * 0.91,
          speedMul: 0.68 + (i % 3) * 0.22,
        };
      }),
    []
  );

  const particleSystem = useMemo(() => {
    const positions = new Float32Array(PARTICLE_BUBBLE_COUNT * 3);
    const colors = new Float32Array(PARTICLE_BUBBLE_COUNT * 3);
    const palette = [
      new THREE.Color(0xe0f2fe),
      new THREE.Color(0xbae6fd),
      new THREE.Color(0xfbcfe8),
      new THREE.Color(0xddd6fe),
    ];
    const seeds = Array.from({ length: PARTICLE_BUBBLE_COUNT }, (_, i) => {
      const baseAngle = (i / PARTICLE_BUBBLE_COUNT) * Math.PI * 2 + (i % 3) * 0.4;
      const radius = 0.72 + ((i * 19) % 100) * 0.0085;
      const y = 0.08 + ((i * 0.14) % 1.85);
      const x = Math.cos(baseAngle) * radius;
      const z = Math.sin(baseAngle) * radius * 0.88;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      const tint = palette[i % palette.length];
      colors[i * 3] = tint.r;
      colors[i * 3 + 1] = tint.g;
      colors[i * 3 + 2] = tint.b;

      return {
        baseAngle,
        radius,
        y,
        phase: i * 0.63,
        orbitSpeed: 0.18 + (i % 5) * 0.045,
        riseSpeedMul: 0.55 + (i % 4) * 0.2,
      };
    });

    const geometry = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', posAttr);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    return { geometry, posAttr, positions, seeds };
  }, []);

  useEffect(() => {
    drawCapsuleDisplay(ledDisplay.ctx, cycleMode);
    ledDisplay.tex.needsUpdate = true;
    bubbleBoostRef.current = 0.65;
    invalidate();
  }, [cycleMode, ledDisplay, invalidate]);

  useEffect(() => {
    invalidate();
  }, [darkMode, invalidate]);

  useEffect(() => {
    return () => {
      drumTex.dispose();
      contactShadowTex.dispose();
      soapSpriteTex.dispose();
      portholeGeo.dispose();
      ledDisplay.tex.dispose();
      particleSystem.geometry.dispose();
    };
  }, [drumTex, contactShadowTex, soapSpriteTex, portholeGeo, ledDisplay, particleSystem]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    elapsedRef.current += dt;
    const elapsed = elapsedRef.current;

    const profile = CYCLE_PROFILES[cycleMode];
    omegaRef.current = stepAngularSpeed(omegaRef.current, profile.targetAngularSpeed, dt);
    drumAngleRef.current += omegaRef.current * dt;
    const drumAngle = drumAngleRef.current;

    // Floating drum kinematics & responsive ground shadow
    const floatKin = computeDrumFloatKinematics(elapsed, 0.86, 0.068);
    if (floatGroupRef.current) {
      floatGroupRef.current.position.y = floatKin.y;
      floatGroupRef.current.rotation.x = floatKin.rotX;
      floatGroupRef.current.rotation.z = floatKin.rotZ;
    }
    if (shadowPlaneRef.current) {
      shadowPlaneRef.current.scale.setScalar(floatKin.shadowScale);
    }
    if (shadowMatRef.current) {
      shadowMatRef.current.opacity = floatKin.shadowOpacity;
    }

    // Inner drum + water ring rotation
    if (spinDrumRef.current) {
      spinDrumRef.current.rotation.z = drumAngle;
    }
    if (waterRingRef.current) {
      waterRingRef.current.rotation.z = -drumAngle * 0.55;
    }
    if (dialKnobRef.current) {
      dialKnobRef.current.rotation.y = THREE.MathUtils.damp(
        dialKnobRef.current.rotation.y,
        CYCLE_ORDER.indexOf(cycleMode) * 0.68,
        6,
        dt
      );
    }

    // LED halo & floor pedestal ring color interpolation
    _ringTargetColor.setHex(profile.ringColorHex);
    if (ledRingMatRef.current) {
      ledRingMatRef.current.color.lerp(_ringTargetColor, Math.min(1, dt * 5));
      ledRingMatRef.current.emissive.lerp(_ringTargetColor, Math.min(1, dt * 5));
    }
    if (floorRingMatRef.current) {
      floorRingMatRef.current.color.lerp(_ringTargetColor, Math.min(1, dt * 4));
      floorRingMatRef.current.emissive.lerp(_ringTargetColor, Math.min(1, dt * 4));
    }

    // Tumbling clothes inside the drum
    for (let i = 0; i < GARMENT_COLORS.length; i++) {
      const g = garmentRefs.current[i];
      if (!g) continue;
      const orbit = computeGarmentOrbit(
        drumAngle,
        i,
        GARMENT_COLORS.length,
        profile.agitationAmp,
        elapsed
      );
      g.position.set(orbit.x * 1.15, orbit.y * 1.15, orbit.z * 0.9);
      g.rotation.set(orbit.rotX, orbit.rotZ * 0.5, orbit.rotZ);
    }

    // Orbiting soap bubbles (InstancedMesh glass bubbles + Three.js Points particle drift)
    bubbleBoostRef.current = THREE.MathUtils.damp(bubbleBoostRef.current, 0, 2.5, dt);
    const speedMul = 1 + bubbleBoostRef.current * 1.4;
    const instanced = bubbleInstancedRef.current;
    if (instanced) {
      for (let i = 0; i < ACCENT_BUBBLE_COUNT; i++) {
        const seed = bubbleSeeds[i];
        const stepped = stepBubbleParticle(
          seed.y,
          profile.bubbleRiseSpeed * seed.speedMul * speedMul,
          dt,
          0.14,
          1.85
        );
        seed.y = stepped.y;

        const orbitSpin = elapsed * 0.22 + seed.phase;
        const swayX = seed.x * Math.cos(orbitSpin * 0.35) + Math.sin(elapsed * 1.2 + seed.phase) * 0.06;
        const swayZ = seed.z + Math.cos(elapsed * 1.0 + seed.phase) * 0.06;
        const pulse =
          seed.baseScale *
          (1 + Math.sin(elapsed * 2.1 + seed.phase) * 0.14 + bubbleBoostRef.current * 0.25);

        _pos.set(swayX, seed.y, swayZ);
        _quat.identity();
        _scale.setScalar(pulse);
        _mat4.compose(_pos, _quat, _scale);
        instanced.setMatrixAt(i, _mat4);
      }
      instanced.instanceMatrix.needsUpdate = true;
    }

    const { positions, posAttr, seeds } = particleSystem;
    for (let i = 0; i < PARTICLE_BUBBLE_COUNT; i++) {
      const p = seeds[i];
      const stepped = stepBubbleParticle(
        p.y,
        profile.bubbleRiseSpeed * 0.65 * p.riseSpeedMul * speedMul,
        dt,
        0.06,
        1.96
      );
      p.y = stepped.y;

      const angle = p.baseAngle + elapsed * p.orbitSpeed;
      const radialDrift = p.radius + Math.sin(elapsed * 1.1 + p.phase) * 0.08;
      positions[i * 3] = Math.cos(angle) * radialDrift;
      positions[i * 3 + 1] = p.y + Math.sin(elapsed * 1.4 + p.phase) * 0.025;
      positions[i * 3 + 2] = Math.sin(angle) * radialDrift * 0.88;
    }
    posAttr.needsUpdate = true;
  });

  return (
    <>
      <StudioEnvironment />
      <hemisphereLight
        args={[darkMode ? 0x38bdf8 : 0xe0f2fe, darkMode ? 0x0f172a : 0x64748b, 0.95]}
      />
      <directionalLight
        position={[3.4, 4.8, 3.6]}
        intensity={2.2}
        color={0xfff7ed}
        castShadow={!isSoftwareGl}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[-3.2, 2.6, -2.5]} intensity={1.35} color={0x60a5fa} />
      <pointLight position={[0, 1.4, 1.5]} intensity={1.1} color={0x38bdf8} distance={5} />

      {/* Grounded contact shadow & luminous pedestal ring to emphasize levitation */}
      <mesh
        ref={shadowPlaneRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.012, 0]}
      >
        <planeGeometry args={[1.9, 1.9]} />
        <meshBasicMaterial
          ref={shadowMatRef}
          map={contactShadowTex}
          transparent
          opacity={0.44}
          depthWrite={false}
        />
      </mesh>

      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <torusGeometry args={[0.76, 0.012, 14, 64]} />
        <meshStandardMaterial
          ref={floorRingMatRef}
          color={CYCLE_PROFILES[cycleMode].ringColorHex}
          emissive={CYCLE_PROFILES[cycleMode].ringColorHex}
          emissiveIntensity={0.9}
          roughness={0.22}
          metalness={0.3}
          transparent
          opacity={0.78}
        />
      </mesh>

      {/* Main Floating Glass-Morphism 3D Laundry Drum Assembly */}
      <group
        ref={floatGroupRef}
        position={[0, 0.86, 0]}
        onClick={(e) => {
          e.stopPropagation();
          bubbleBoostRef.current = 1.0;
          onCycleDrum();
        }}
      >
        {/* Spinning Stainless Inner Perforated Drum + Impeller + Garments */}
        <group ref={spinDrumRef}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.47, 0.47, 0.56, 48, 1, true]} />
            <meshStandardMaterial
              map={drumTex}
              color={0xffffff}
              roughness={0.24}
              metalness={0.86}
              side={THREE.DoubleSide}
            />
          </mesh>

          {/* Back stainless impeller disc & hub */}
          <mesh position={[0, 0, -0.27]}>
            <circleGeometry args={[0.47, 48]} />
            <meshStandardMaterial color={0xcbd5e1} roughness={0.25} metalness={0.88} side={THREE.DoubleSide} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.23]}>
            <cylinderGeometry args={[0.11, 0.13, 0.05, 28]} />
            <meshStandardMaterial color={0xe2e8f0} roughness={0.14} metalness={0.94} />
          </mesh>

          {/* 3 Curved Drum Agitator Paddles */}
          {[0, 1, 2].map((idx) => {
            const angle = (idx / 3) * Math.PI * 2;
            return (
              <mesh
                key={idx}
                position={[Math.cos(angle) * 0.42, Math.sin(angle) * 0.42, 0]}
                rotation={[0, 0, angle + Math.PI / 2]}
              >
                <boxGeometry args={[0.055, 0.075, 0.48]} />
                <meshPhysicalMaterial
                  color={0x38bdf8}
                  roughness={0.22}
                  metalness={0.18}
                  clearcoat={0.85}
                />
              </mesh>
            );
          })}
        </group>

        {/* Swirling Aqua Water Ring Inside Drum */}
        <mesh ref={waterRingRef} position={[0, 0, 0.04]}>
          <torusGeometry args={[0.35, 0.055, 18, 48]} />
          <meshPhysicalMaterial
            color={0x7dd3fc}
            roughness={0.1}
            metalness={0.04}
            clearcoat={1.0}
            transparent
            opacity={0.44}
            depthWrite={false}
          />
        </mesh>

        {/* 5 Soft Tumbling Garments */}
        {GARMENT_COLORS.map((hex, i) => (
          <mesh
            key={hex}
            ref={(el) => {
              garmentRefs.current[i] = el;
            }}
          >
            {i % 2 === 0 ? (
              <capsuleGeometry args={[0.082, 0.13, 10, 18]} />
            ) : (
              <torusGeometry args={[0.09, 0.046, 12, 22]} />
            )}
            <meshStandardMaterial color={hex} roughness={0.86} metalness={0.02} />
          </mesh>
        ))}

        {/* Chrome Beveled Front & Rear Drum Frame Rings */}
        <mesh position={[0, 0, 0.31]}>
          <torusGeometry args={[0.58, 0.05, 24, 64]} />
          <meshStandardMaterial color={0xf1f5f9} roughness={0.14} metalness={0.92} />
        </mesh>
        <mesh position={[0, 0, -0.31]}>
          <torusGeometry args={[0.58, 0.045, 20, 56]} />
          <meshStandardMaterial color={0xe2e8f0} roughness={0.18} metalness={0.9} />
        </mesh>

        {/* Cycle-Reactive LED Halo Ring Around Front Glass Frame */}
        <mesh position={[0, 0, 0.352]}>
          <torusGeometry args={[0.618, 0.014, 16, 64]} />
          <meshStandardMaterial
            ref={ledRingMatRef}
            color={CYCLE_PROFILES[cycleMode].ringColorHex}
            emissive={CYCLE_PROFILES[cycleMode].ringColorHex}
            emissiveIntensity={1.25}
            roughness={0.2}
            metalness={0.25}
          />
        </mesh>

        {/* Frosted Glass-Morphism Outer Drum Shell */}
        <mesh rotation={[Math.PI / 2, 0, 0]} renderOrder={5}>
          <cylinderGeometry args={[0.61, 0.61, 0.64, 48, 1, true]} />
          <meshPhysicalMaterial
            color={darkMode ? 0xbfe7ff : 0xeef8ff}
            roughness={0.16}
            metalness={0.04}
            clearcoat={1.0}
            clearcoatRoughness={0.06}
            ior={1.5}
            iridescence={0.82}
            iridescenceIOR={1.32}
            transmission={isSoftwareGl ? 0 : 0.72}
            thickness={0.45}
            transparent
            opacity={isSoftwareGl ? 0.34 : 0.92}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>

        {/* Frosted Glass Rear End-Cap */}
        <mesh position={[0, 0, -0.32]} renderOrder={4}>
          <circleGeometry args={[0.58, 48]} />
          <meshPhysicalMaterial
            color={darkMode ? 0x93c5fd : 0xe0f2fe}
            roughness={0.2}
            clearcoat={1.0}
            iridescence={0.6}
            transparent
            opacity={isSoftwareGl ? 0.32 : 0.65}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>

        {/* Curved Glass-Morphism Porthole Door Dome */}
        <mesh geometry={portholeGeo} position={[0, 0, 0.32]} renderOrder={6}>
          <meshPhysicalMaterial
            color={0xffffff}
            roughness={0.06}
            metalness={0.02}
            clearcoat={1.0}
            clearcoatRoughness={0.04}
            ior={1.52}
            iridescence={0.9}
            iridescenceIOR={1.3}
            transmission={isSoftwareGl ? 0 : 0.88}
            thickness={0.35}
            transparent
            opacity={isSoftwareGl ? 0.24 : 0.96}
            depthWrite={false}
          />
        </mesh>

        {/* Chrome Porthole Latch Handle */}
        <mesh position={[0.54, 0, 0.36]}>
          <boxGeometry args={[0.045, 0.22, 0.042]} />
          <meshStandardMaterial color={0xf8fafc} roughness={0.15} metalness={0.94} />
        </mesh>

        {/* Sleek Top Glass Control Capsule Crest + Live LED Display + Dial */}
        <group position={[0, 0.65, 0.08]} rotation={[-0.14, 0, 0]}>
          <mesh>
            <boxGeometry args={[0.72, 0.13, 0.22]} />
            <meshPhysicalMaterial
              color={darkMode ? 0x0f172a : 0xf8fafc}
              roughness={0.18}
              metalness={0.12}
              clearcoat={1.0}
            />
          </mesh>
          <mesh position={[0.1, 0, 0.114]}>
            <planeGeometry args={[0.42, 0.105]} />
            <meshBasicMaterial map={ledDisplay.tex} />
          </mesh>
          <mesh ref={dialKnobRef} position={[-0.22, 0, 0.12]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.038, 0.042, 0.036, 28]} />
            <meshStandardMaterial color={0xe2e8f0} roughness={0.18} metalness={0.9} />
          </mesh>
        </group>
      </group>

      {/* Translucent 3D Accent Soap Bubbles */}
      <instancedMesh
        ref={bubbleInstancedRef}
        args={[undefined, undefined, ACCENT_BUBBLE_COUNT]}
        frustumCulled={false}
        renderOrder={8}
      >
        <sphereGeometry args={[0.044, 16, 16]} />
        <meshPhysicalMaterial
          color={0xffffff}
          roughness={0.04}
          metalness={0.02}
          clearcoat={1.0}
          clearcoatRoughness={0.04}
          ior={1.36}
          iridescence={1.0}
          iridescenceIOR={1.34}
          transmission={isSoftwareGl ? 0 : 0.88}
          transparent
          opacity={isSoftwareGl ? 0.28 : 0.92}
          depthWrite={false}
        />
      </instancedMesh>

      {/* Three.js Points Particle System: 64 Shimmering Drifting Soap Bubbles */}
      <points geometry={particleSystem.geometry} frustumCulled={false} renderOrder={9}>
        <pointsMaterial
          map={soapSpriteTex}
          size={0.14}
          sizeAttenuation
          vertexColors
          transparent
          opacity={0.92}
          alphaTest={0.02}
          depthWrite={false}
        />
      </points>
    </>
  );
}

export function HeroLaundryDrumR3F({
  darkMode,
  fallbackImageUrl,
}: {
  darkMode: boolean;
  fallbackImageUrl?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [cycleMode, setCycleMode] = useState<WasherCycleMode>('normal');
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('studio');
  const [presetTrigger, setPresetTrigger] = useState(0);
  const [controlsCollapsed, setControlsCollapsed] = useState(false);
  const [inViewport, setInViewport] = useState(true);
  const [webglStatus, setWebglStatus] = useState<'loading' | 'ready' | 'fallback'>('loading');

  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setInViewport(entry.isIntersecting);
      },
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const handleSelectPreset = (preset: CameraPresetId) => {
    setCameraPreset(preset);
    setPresetTrigger((n) => n + 1);
  };

  const handleResetView = () => {
    handleSelectPreset('studio');
  };

  return (
    <div
      ref={containerRef}
      data-testid="laundry-3d-canvas"
      data-cycle-mode={cycleMode}
      data-camera-preset={cameraPreset}
      data-webgl-ready={webglStatus}
      data-renderer="react-three-fiber"
      className="relative h-full min-h-[450px] w-full overflow-hidden rounded-3xl border border-white/75 bg-gradient-to-br from-white/55 via-sky-50/45 to-indigo-100/45 shadow-xl shadow-sky-900/10 backdrop-blur-xl lg:min-h-[510px] dark:border-white/15 dark:from-slate-900/65 dark:via-slate-900/50 dark:to-indigo-950/55 dark:shadow-sky-950/40"
    >
      {/* Glass-morphism luminous interior glow pools behind transparent R3F canvas */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -right-12 h-64 w-64 rounded-full bg-sky-300/35 blur-3xl dark:bg-sky-600/20"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 -left-10 h-64 w-64 rounded-full bg-pink-300/30 blur-3xl dark:bg-indigo-600/20"
      />

      {webglStatus !== 'fallback' && (
        <div className="absolute inset-0 z-[1] h-full w-full cursor-grab active:cursor-grabbing">
          <Canvas
            shadows={!isSoftwareGl}
            dpr={isSoftwareGl ? 1 : [1, 2]}
            frameloop={isSoftwareGl ? 'demand' : inViewport ? 'always' : 'demand'}
            gl={{
              antialias: !isSoftwareGl,
              powerPreference: 'high-performance',
              alpha: true,
              preserveDrawingBuffer: true,
            }}
            camera={{
              position: CAMERA_PRESETS.studio.position,
              fov: 37,
              near: 0.1,
              far: 40,
            }}
            onCreated={({ gl }) => {
              gl.outputColorSpace = THREE.SRGBColorSpace;
              gl.toneMapping = THREE.ACESFilmicToneMapping;
              gl.toneMappingExposure = 1.12;
              gl.domElement.addEventListener('webglcontextlost', (e) => {
                e.preventDefault();
                setWebglStatus('fallback');
              });
              gl.domElement.addEventListener('webglcontextrestored', () => {
                setWebglStatus('ready');
              });
              setWebglStatus('ready');
            }}
          >
            <SoftwareWebGLPacer active={inViewport} isSoftwareGl={isSoftwareGl} />
            <CameraRig
              cameraPreset={cameraPreset}
              presetTrigger={presetTrigger}
              isSoftwareGl={isSoftwareGl}
            />
            <FloatingGlassLaundryDrum
              cycleMode={cycleMode}
              darkMode={darkMode}
              isSoftwareGl={isSoftwareGl}
              onCycleDrum={() => setCycleMode((prev) => getNextCycleMode(prev))}
            />
          </Canvas>
        </div>
      )}

      {webglStatus === 'fallback' && (
        <div className="relative z-10 flex h-full min-h-[450px] flex-col items-center justify-center bg-gradient-to-br from-sky-100 via-white to-pink-50 p-6 text-center dark:from-slate-900 dark:to-slate-800">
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

      {/* Top Overlay Bar: Flex layout prevents overlap between title badge and camera presets */}
      <div className="pointer-events-none absolute inset-x-3.5 top-3.5 z-10 flex flex-wrap items-start justify-between gap-2">
        <div className="rounded-2xl border border-white/70 bg-white/90 px-3 py-1.5 shadow-xs dark:border-white/15 dark:bg-slate-900/90">
          <p className="font-heading text-xs font-bold text-slate-900 dark:text-white">
            Drum Kaca 3D
          </p>
          <p className="text-[11px] text-slate-600 dark:text-slate-300">
            Seret putar · Klik drum
          </p>
        </div>

        <div className="pointer-events-auto hidden items-center gap-0.5 rounded-2xl border border-white/70 bg-white/90 p-1 shadow-xs sm:flex dark:border-white/15 dark:bg-slate-900/90">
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
          className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-white/70 bg-white/90 px-3 py-1 text-[11px] font-semibold text-slate-600 shadow-xs transition-colors hover:bg-white dark:border-white/15 dark:bg-slate-900/90 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          {controlsCollapsed ? (
            <>
              <ChevronUp className="h-3 w-3" />
              Kontrol 3D
            </>
          ) : (
            <>
              <ChevronDown className="h-3 w-3" />
              Sembunyikan
            </>
          )}
        </button>

        {!controlsCollapsed && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1 rounded-2xl border border-white/70 bg-white/92 p-1.5 shadow-sm dark:border-white/15 dark:bg-slate-900/92">
            {CYCLE_ORDER.map((mode) => {
              const active = cycleMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setCycleMode(mode)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {CYCLE_PROFILES[mode].label}
                </button>
              );
            })}

            <span
              aria-hidden="true"
              className="mx-0.5 hidden h-4 w-px bg-slate-200 sm:inline-block dark:bg-slate-700"
            />

            <button
              type="button"
              onClick={handleResetView}
              aria-label="Reset sudut kamera 3D"
              className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 whitespace-nowrap dark:text-slate-300 dark:hover:bg-slate-800"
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
