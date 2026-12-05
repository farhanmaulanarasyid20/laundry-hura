export type AmbientMood = 'cheerful' | 'lofi' | 'chill';
export type RepeatMode = 'all' | 'one';

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  durationLabel: string;
  mood: AmbientMood;
  /** Filename inside public/music/ (e.g. "lagu-1.mp3") or full https:// URL; empty uses built-in instrumental */
  file: string;
}

export const DEFAULT_PLAYLIST: MusicTrack[] = [
  {
    id: 'track-bye-altare',
    title: 'Bye (Altare Remix)',
    artist: 'Ariana Grande',
    durationLabel: 'MP3',
    mood: 'cheerful',
    file: 'Ariana Grande - bye [Altare Remix].mp3',
  },
  {
    id: 'track-into-you',
    title: 'Into You',
    artist: 'Hura Hura Mix',
    durationLabel: 'MP3',
    mood: 'lofi',
    file: 'Into You.mp3',
  },
  {
    id: 'track-laut-kidul',
    title: 'Laut Kidul',
    artist: 'Hura Hura Mix',
    durationLabel: 'MP3',
    mood: 'chill',
    file: 'Laut Kidul.mp3',
  },
  {
    id: 'track-menari-nari',
    title: 'Menari-nari',
    artist: 'Hura Hura Mix',
    durationLabel: 'MP3',
    mood: 'cheerful',
    file: 'Menari-nari.mp3',
  },
  {
    id: 'track-multo',
    title: 'Multo',
    artist: 'Hura Hura Mix',
    durationLabel: 'MP3',
    mood: 'lofi',
    file: 'Multo.mp3',
  },
  {
    id: 'track-negoro-angin',
    title: 'Negoro Angin',
    artist: 'Hura Hura Mix',
    durationLabel: 'MP3',
    mood: 'chill',
    file: 'Negoro Angin.mp3',
  },
  {
    id: 'track-say-no',
    title: 'Say No (Thailand Edit)',
    artist: 'Hura Hura Mix',
    durationLabel: 'MP3',
    mood: 'cheerful',
    file: 'Say No (Thailand Edit).mp3',
  },
];

export function resolveTrackAudioUrl(file: string | undefined | null): string | null {
  const trimmed = (file ?? '').trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) {
    return trimmed
      .split('/')
      .map((seg, idx) => (idx === 0 ? '' : encodeURIComponent(decodeSafe(seg))))
      .join('/');
  }
  const cleaned = trimmed.replace(/^\.?\//, '').replace(/^music\//, '');
  if (!cleaned) return null;
  const encoded = cleaned
    .split('/')
    .map((seg) => encodeURIComponent(decodeSafe(seg)))
    .join('/');
  return `/music/${encoded}`;
}

function decodeSafe(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function stepTrackIndex(
  currentIndex: number,
  totalTracks: number,
  direction: 'next' | 'prev'
): number {
  if (!Number.isFinite(totalTracks) || totalTracks <= 0) return 0;
  const safeCurrent =
    Number.isFinite(currentIndex) && currentIndex >= 0
      ? Math.floor(currentIndex) % totalTracks
      : 0;
  if (direction === 'next') {
    return (safeCurrent + 1) % totalTracks;
  }
  return (safeCurrent - 1 + totalTracks) % totalTracks;
}

export function pickNextTrackIndex(
  currentIndex: number,
  totalTracks: number,
  options: {
    direction?: 'next' | 'prev';
    shuffle?: boolean;
    repeatMode?: RepeatMode;
    isAutoAdvance?: boolean;
    randomFn?: () => number;
  } = {}
): number {
  if (!Number.isFinite(totalTracks) || totalTracks <= 0) return 0;
  const safeCurrent =
    Number.isFinite(currentIndex) && currentIndex >= 0
      ? Math.floor(currentIndex) % totalTracks
      : 0;

  const {
    direction = 'next',
    shuffle = false,
    repeatMode = 'all',
    isAutoAdvance = false,
    randomFn = Math.random,
  } = options;

  if (isAutoAdvance && repeatMode === 'one') {
    return safeCurrent;
  }

  if (shuffle && totalTracks > 1) {
    const raw = Math.floor(Math.max(0, Math.min(0.999999, randomFn())) * (totalTracks - 1));
    return raw >= safeCurrent ? raw + 1 : raw;
  }

  return stepTrackIndex(safeCurrent, totalTracks, direction);
}

export function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return 0.45;
  return Math.min(1, Math.max(0, Math.round(value * 100) / 100));
}

export function toggleFavoriteTrackId(favorites: string[], trackId: string): string[] {
  const cleanId = trackId.trim();
  if (!cleanId) return favorites;
  return favorites.includes(cleanId)
    ? favorites.filter((id) => id !== cleanId)
    : [...favorites, cleanId];
}

export function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function isAmbientMood(val: unknown): val is AmbientMood {
  return val === 'cheerful' || val === 'lofi' || val === 'chill';
}

export const SYNTH_TRACK_DURATION_SEC = 48;
export const DEFAULT_REPEAT_MODE: RepeatMode = 'all';

export function getRepeatModeLabel(repeatMode: RepeatMode): string {
  return repeatMode === 'one' ? 'Loop 1 Lagu' : 'Loop Album';
}

export function shouldAttachGestureUnlock(
  isPlaying: boolean,
  awaitingAudioUnlock: boolean
): boolean {
  return Boolean(isPlaying && awaitingAudioUnlock);
}

export function shouldIgnoreToggleAfterUnlock(
  nowMs: number,
  lastUnlockedAtMs: number,
  cooldownMs: number = 450
): boolean {
  if (!Number.isFinite(nowMs) || !Number.isFinite(lastUnlockedAtMs) || lastUnlockedAtMs <= 0) {
    return false;
  }
  const elapsed = nowMs - lastUnlockedAtMs;
  return elapsed >= 0 && elapsed < cooldownMs;
}

export function isSynthCycleComplete(
  elapsedSec: number,
  durationSec: number = SYNTH_TRACK_DURATION_SEC
): boolean {
  if (!Number.isFinite(elapsedSec) || !Number.isFinite(durationSec) || durationSec <= 0) {
    return false;
  }
  return elapsedSec >= durationSec;
}

export function parsePlaylistManifest(
  raw: unknown,
  fallback: MusicTrack[] = DEFAULT_PLAYLIST
): MusicTrack[] {
  if (!Array.isArray(raw) || raw.length === 0) return fallback;

  const parsed: MusicTrack[] = [];
  raw.forEach((item, index) => {
    if (!item || typeof item !== 'object') return;
    const record = item as Record<string, unknown>;
    const title = typeof record.title === 'string' ? record.title.trim() : '';
    if (!title) return;
    const id =
      typeof record.id === 'string' && record.id.trim()
        ? record.id.trim()
        : `track-${index + 1}`;
    const artist =
      typeof record.artist === 'string' && record.artist.trim()
        ? record.artist.trim()
        : 'Koleksi Backsound';
    const durationLabel =
      typeof record.durationLabel === 'string' && record.durationLabel.trim()
        ? record.durationLabel.trim()
        : 'Loop';
    const mood: AmbientMood = isAmbientMood(record.mood) ? record.mood : 'chill';
    const file = typeof record.file === 'string' ? record.file.trim() : '';

    parsed.push({
      id,
      title,
      artist,
      durationLabel,
      mood,
      file,
    });
  });

  return parsed.length > 0 ? parsed : fallback;
}
