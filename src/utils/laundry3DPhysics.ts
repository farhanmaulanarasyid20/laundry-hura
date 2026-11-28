export type WasherCycleMode = 'normal' | 'express' | 'spin' | 'pause';

export interface CycleProfile {
  id: WasherCycleMode;
  label: string;
  targetAngularSpeed: number;
  agitationAmp: number;
  bubbleRiseSpeed: number;
  ledTime: string;
  ledRpm: string;
  accentHex: string;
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
  },
};

export const CYCLE_ORDER: WasherCycleMode[] = ['normal', 'express', 'spin', 'pause'];

export function getNextCycleMode(current: WasherCycleMode): WasherCycleMode {
  const idx = CYCLE_ORDER.indexOf(current);
  return CYCLE_ORDER[(idx + 1) % CYCLE_ORDER.length];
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
  // Simulate gravity drop near top of drum when speed is moderate
  const gravityDrop = agitationAmp * Math.sin(angle * 2 + elapsedSeconds * 1.6);
  const x = Math.cos(angle) * radius;
  const y = Math.sin(angle) * radius - Math.max(0, Math.sin(angle)) * agitationAmp * 0.45 + gravityDrop * 0.2;
  const z = ((index - (total - 1) / 2) * 0.085) + Math.sin(elapsedSeconds * 1.4 + phase) * 0.02;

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
    return { y: minY + ((nextY - maxY) % Math.max(0.01, maxY - minY)), wrapped: true };
  }
  return { y: nextY, wrapped: false };
}
