export type WasherCycleMode = 'normal' | 'express' | 'spin' | 'pause';

export type CameraPresetId = 'studio' | 'drum' | 'console' | 'top';

export type ServiceStageId = 'kiloan' | 'dryclean' | 'bedcover' | 'sneaker';

export interface CycleProfile {
  id: WasherCycleMode;
  label: string;
  targetAngularSpeed: number;
  agitationAmp: number;
  bubbleRiseSpeed: number;
  ledTime: string;
  ledRpm: string;
  accentHex: string;
  ringColorHex: number;
}

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: readonly [number, number, number];
  lookAt: readonly [number, number, number];
}

export interface ServiceStageSpec {
  id: ServiceStageId;
  label: string;
  subtitle: string;
  durationLabel: string;
  accentHex: string;
  ringColorHex: number;
}

export const CYCLE_PROFILES: Record<WasherCycleMode, CycleProfile> = {
  normal: {
    id: 'normal',
    label: 'Cuci Normal',
    targetAngularSpeed: 2.6,
    agitationAmp: 0.14,
    bubbleRiseSpeed: 0.36,
    ledTime: '00:42',
    ledRpm: '600 RPM',
    accentHex: '#38bdf8',
    ringColorHex: 0x38bdf8,
  },
  express: {
    id: 'express',
    label: 'Express 6 Jam',
    targetAngularSpeed: 4.8,
    agitationAmp: 0.22,
    bubbleRiseSpeed: 0.65,
    ledTime: '00:18',
    ledRpm: '900 RPM',
    accentHex: '#f59e0b',
    ringColorHex: 0xf59e0b,
  },
  spin: {
    id: 'spin',
    label: 'Peras Cepat',
    targetAngularSpeed: 10.5,
    agitationAmp: 0.06,
    bubbleRiseSpeed: 0.92,
    ledTime: '00:08',
    ledRpm: '1400 RPM',
    accentHex: '#ec4899',
    ringColorHex: 0xec4899,
  },
  pause: {
    id: 'pause',
    label: 'Jeda',
    targetAngularSpeed: 0,
    agitationAmp: 0,
    bubbleRiseSpeed: 0.14,
    ledTime: 'JEDA',
    ledRpm: '0 RPM',
    accentHex: '#94a3b8',
    ringColorHex: 0x94a3b8,
  },
};

export const CYCLE_ORDER: WasherCycleMode[] = ['normal', 'express', 'spin', 'pause'];

export const CAMERA_PRESETS: Record<CameraPresetId, CameraPreset> = {
  studio: {
    id: 'studio',
    label: 'Studio',
    position: [1.95, 1.24, 2.68],
    lookAt: [0, 0.84, 0],
  },
  drum: {
    id: 'drum',
    label: 'Drum',
    position: [0.16, 0.86, 1.88],
    lookAt: [0, 0.84, 0.14],
  },
  console: {
    id: 'console',
    label: 'Samping',
    position: [-1.72, 1.08, 1.98],
    lookAt: [0, 0.84, 0],
  },
  top: {
    id: 'top',
    label: 'Atas',
    position: [0.85, 2.34, 1.72],
    lookAt: [0, 0.78, 0],
  },
};

export const CAMERA_PRESET_ORDER: CameraPresetId[] = ['studio', 'drum', 'console', 'top'];

export const SERVICE_STAGES: Record<ServiceStageId, ServiceStageSpec> = {
  kiloan: {
    id: 'kiloan',
    label: 'Kiloan & Setrika Uap',
    subtitle: 'Lipatan presisi, parfum lembut sakura, siap lemari tanpa kusut.',
    durationLabel: '6–36 Jam',
    accentHex: '#0ea5e9',
    ringColorHex: 0x38bdf8,
  },
  dryclean: {
    id: 'dryclean',
    label: 'Dry Clean & Jas',
    subtitle: 'Perawatan khusus bahan halus, jas, kebaya, dan gaun dengan gantungan terstruktur.',
    durationLabel: '48 Jam',
    accentHex: '#6366f1',
    ringColorHex: 0x818cf8,
  },
  bedcover: {
    id: 'bedcover',
    label: 'Bedcover & Karpet',
    subtitle: 'Ekstra bilas bebas tungau, serat tetap empuk, dan pengeringan terkontrol.',
    durationLabel: '48–72 Jam',
    accentHex: '#ec4899',
    ringColorHex: 0xf472b6,
  },
  sneaker: {
    id: 'sneaker',
    label: 'Deep Clean Sepatu',
    subtitle: 'Pembersihan midsole, upper kanvas/suede, dan sterilisasi anti-jamur.',
    durationLabel: '48 Jam',
    accentHex: '#f59e0b',
    ringColorHex: 0xfbbf24,
  },
};

export const SERVICE_STAGE_ORDER: ServiceStageId[] = ['kiloan', 'dryclean', 'bedcover', 'sneaker'];

export function getNextCycleMode(current: WasherCycleMode): WasherCycleMode {
  const idx = CYCLE_ORDER.indexOf(current);
  return CYCLE_ORDER[(idx + 1) % CYCLE_ORDER.length];
}

export function getNextServiceStage(current: ServiceStageId): ServiceStageId {
  const idx = SERVICE_STAGE_ORDER.indexOf(current);
  return SERVICE_STAGE_ORDER[(idx + 1) % SERVICE_STAGE_ORDER.length];
}

export function stepAngularSpeed(
  currentOmega: number,
  targetOmega: number,
  deltaSeconds: number,
  lambda = 3.6
): number {
  const dt = Math.max(0, Math.min(deltaSeconds, 0.1));
  const alpha = 1 - Math.exp(-lambda * dt);
  const next = currentOmega + (targetOmega - currentOmega) * alpha;
  return Math.abs(next - targetOmega) < 0.002 ? targetOmega : next;
}

export function stepDampedCoord(
  current: readonly [number, number, number],
  target: readonly [number, number, number],
  deltaSeconds: number,
  lambda = 5.5
): { coords: [number, number, number]; settled: boolean } {
  const dt = Math.max(0, Math.min(deltaSeconds, 0.1));
  const alpha = 1 - Math.exp(-lambda * dt);
  const nx = current[0] + (target[0] - current[0]) * alpha;
  const ny = current[1] + (target[1] - current[1]) * alpha;
  const nz = current[2] + (target[2] - current[2]) * alpha;
  const dist = Math.hypot(target[0] - nx, target[1] - ny, target[2] - nz);
  if (dist < 0.012) {
    return { coords: [target[0], target[1], target[2]], settled: true };
  }
  return { coords: [nx, ny, nz], settled: false };
}

export function computeGarmentOrbit(
  drumAngle: number,
  index: number,
  total: number,
  agitationAmp: number,
  elapsedSeconds: number
): { x: number; y: number; z: number; rotZ: number; rotX: number } {
  const phase = (index / Math.max(1, total)) * Math.PI * 2;
  const angle = drumAngle + phase;
  const radius = 0.22 + (index % 2) * 0.055;
  const gravityDrop = agitationAmp * Math.sin(angle * 2 + elapsedSeconds * 1.6);
  const x = Math.cos(angle) * radius;
  const y =
    Math.sin(angle) * radius -
    Math.max(0, Math.sin(angle)) * agitationAmp * 0.45 +
    gravityDrop * 0.2;
  const z =
    (index - (total - 1) / 2) * 0.085 +
    Math.sin(elapsedSeconds * 1.4 + phase) * 0.02;

  return {
    x,
    y,
    z,
    rotZ: angle * 1.35 + phase,
    rotX: Math.cos(angle + phase) * 0.45,
  };
}

export function stepBubbleParticle(
  y: number,
  speed: number,
  deltaSeconds: number,
  minY: number,
  maxY: number
): { y: number; wrapped: boolean } {
  const dt = Math.max(0, Math.min(deltaSeconds, 0.1));
  const nextY = y + speed * dt;
  if (nextY > maxY) {
    return {
      y: minY + ((nextY - maxY) % Math.max(0.01, maxY - minY)),
      wrapped: true,
    };
  }
  return { y: nextY, wrapped: false };
}

export function stepTurntableAngle(
  currentAngle: number,
  angularSpeed: number,
  deltaSeconds: number
): number {
  const dt = Math.max(0, Math.min(deltaSeconds, 0.1));
  return (currentAngle + angularSpeed * dt) % (Math.PI * 2);
}

export function computeStageFloatOffset(
  elapsedSeconds: number,
  amplitude = 0.045,
  frequency = 1.6
): number {
  return Math.sin(elapsedSeconds * frequency) * amplitude;
}

export function computeDrumFloatKinematics(
  elapsedSeconds: number,
  baseY = 0.86,
  amplitude = 0.068
): {
  y: number;
  rotX: number;
  rotZ: number;
  shadowScale: number;
  shadowOpacity: number;
} {
  const wave = Math.sin(elapsedSeconds * 1.45);
  const y = baseY + wave * amplitude;
  const rotX = Math.cos(elapsedSeconds * 1.1) * 0.045;
  const rotZ = Math.sin(elapsedSeconds * 0.85) * 0.038;
  const normalizedHeight = (wave + 1) * 0.5; // 0 at lowest, 1 at highest
  const shadowScale = 1.05 - normalizedHeight * 0.16;
  const shadowOpacity = 0.52 - normalizedHeight * 0.16;
  return { y, rotX, rotZ, shadowScale, shadowOpacity };
}
