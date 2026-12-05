import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  ChevronUp,
  Heart,
  ListMusic,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AmbientSynthEngine } from '../utils/ambientSynth';
import {
  clampVolume,
  DEFAULT_PLAYLIST,
  DEFAULT_REPEAT_MODE,
  formatAudioTime,
  getRepeatModeLabel,
  isSynthCycleComplete,
  parsePlaylistManifest,
  pickNextTrackIndex,
  resolveTrackAudioUrl,
  shouldAttachGestureUnlock,
  shouldIgnoreToggleAfterUnlock,
  SYNTH_TRACK_DURATION_SEC,
  toggleFavoriteTrackId,
  type AmbientMood,
  type MusicTrack,
  type RepeatMode,
} from '../utils/musicPlayerLogic';

const VOLUME_STORAGE_KEY = 'hura_hura_music_volume';
const FAVORITES_STORAGE_KEY = 'hura_hura_music_favorites';

function readInitialVolume(): number {
  try {
    const raw = window.localStorage.getItem(VOLUME_STORAGE_KEY);
    if (raw === null) return 0.45;
    return clampVolume(Number(raw));
  } catch {
    return 0.45;
  }
}

function readInitialFavorites(): string[] {
  try {
    const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return ['track-bye-altare', 'track-mentari-pagi'];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return ['track-bye-altare', 'track-mentari-pagi'];
  }
}

const MOOD_ATMOSPHERE: Record<
  AmbientMood,
  {
    glow: string;
    gradient: string;
    vinylLabel: string;
    accentShadow: string;
  }
> = {
  cheerful: {
    glow: 'radial-gradient(125% 90% at 18% 0%, rgba(251, 146, 60, 0.38) 0%, rgba(244, 63, 94, 0.22) 42%, rgba(14, 18, 25, 0.98) 84%)',
    gradient: 'from-amber-300 via-orange-500 to-rose-600',
    vinylLabel: '#fb923c',
    accentShadow: 'rgba(251, 146, 60, 0.28)',
  },
  lofi: {
    glow: 'radial-gradient(125% 90% at 18% 0%, rgba(29, 185, 84, 0.36) 0%, rgba(6, 182, 212, 0.22) 42%, rgba(14, 18, 25, 0.98) 84%)',
    gradient: 'from-emerald-300 via-teal-500 to-cyan-600',
    vinylLabel: '#1DB954',
    accentShadow: 'rgba(29, 185, 84, 0.28)',
  },
  chill: {
    glow: 'radial-gradient(125% 90% at 18% 0%, rgba(99, 102, 241, 0.4) 0%, rgba(56, 189, 248, 0.22) 42%, rgba(14, 18, 25, 0.98) 84%)',
    gradient: 'from-sky-400 via-indigo-500 to-violet-700',
    vinylLabel: '#818cf8',
    accentShadow: 'rgba(99, 102, 241, 0.28)',
  },
};

function AlbumArtwork({
  mood,
  sizeClass,
  idSuffix = 'main',
}: {
  mood: AmbientMood;
  sizeClass: string;
  idSuffix?: string;
}) {
  const palette = MOOD_ATMOSPHERE[mood] ?? MOOD_ATMOSPHERE.cheerful;
  const gradId = `gloss-${mood}-${idSuffix}`;

  return (
    <div
      aria-hidden="true"
      className={`relative shrink-0 overflow-hidden bg-gradient-to-br ${palette.gradient} shadow-[0_8px_20px_rgba(0,0,0,0.42)] ${sizeClass}`}
    >
      <svg viewBox="0 0 80 80" className="h-full w-full">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.34" />
            <stop offset="52%" stopColor="#ffffff" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.28" />
          </linearGradient>
        </defs>
        <rect width="80" height="80" fill={`url(#${gradId})`} />

        {mood === 'cheerful' && (
          <g>
            <circle cx="40" cy="42" r="24" fill="#fff7ed" fillOpacity="0.18" />
            <circle cx="40" cy="42" r="16" fill="#fffbeb" fillOpacity="0.92" />
            <path
              d="M12 58 Q28 48 42 54 T70 50 L80 80 L0 80 Z"
              fill="#9f1239"
              fillOpacity="0.35"
            />
            <circle cx="40" cy="42" r="6" fill="#f43f5e" fillOpacity="0.88" />
          </g>
        )}

        {mood === 'lofi' && (
          <g>
            <circle
              cx="27"
              cy="28"
              r="14"
              fill="#ecfeff"
              fillOpacity="0.26"
              stroke="#ffffff"
              strokeOpacity="0.65"
              strokeWidth="1.5"
            />
            <circle
              cx="51"
              cy="46"
              r="17"
              fill="#ecfeff"
              fillOpacity="0.2"
              stroke="#ffffff"
              strokeOpacity="0.6"
              strokeWidth="1.5"
            />
            <circle cx="54" cy="21" r="6.5" fill="#ffffff" fillOpacity="0.72" />
            <path
              d="M8 62 Q24 52 41 60 T72 56"
              fill="none"
              stroke="#ffffff"
              strokeOpacity="0.55"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </g>
        )}

        {mood === 'chill' && (
          <g>
            <circle
              cx="40"
              cy="36"
              r="24"
              fill="none"
              stroke="#ffffff"
              strokeOpacity="0.26"
              strokeWidth="1.5"
            />
            <circle
              cx="40"
              cy="36"
              r="16"
              fill="none"
              stroke="#ffffff"
              strokeOpacity="0.45"
              strokeWidth="1.5"
            />
            <path
              d="M45 22 A12 12 0 1 0 53 42 A9.5 9.5 0 1 1 45 22 Z"
              fill="#ffffff"
              fillOpacity="0.92"
            />
            <path
              d="M0 64 L16 54 L28 60 L44 50 L62 60 L80 53 L80 80 L0 80 Z"
              fill="#1e1b4b"
              fillOpacity="0.42"
            />
          </g>
        )}
      </svg>
    </div>
  );
}

function VinylDisc({
  mood,
  playing,
  sizeClass,
}: {
  mood: AmbientMood;
  playing: boolean;
  sizeClass: string;
}) {
  const palette = MOOD_ATMOSPHERE[mood] ?? MOOD_ATMOSPHERE.cheerful;

  return (
    <div
      aria-hidden="true"
      className={`relative shrink-0 rounded-full bg-[#14161b] shadow-[0_6px_16px_rgba(0,0,0,0.6)] ring-1 ring-white/15 ${
        playing ? 'animate-spin-drum' : ''
      } ${sizeClass}`}
      style={{
        backgroundImage:
          'repeating-radial-gradient(circle at center, #14161b 0px, #14161b 2px, #242934 3px, #14161b 4px)',
      }}
    >
      <span
        className="pointer-events-none absolute inset-0 rounded-full opacity-35"
        style={{
          background:
            'conic-gradient(from 35deg, transparent 0deg, rgba(255,255,255,0.45) 28deg, transparent 64deg, transparent 190deg, rgba(255,255,255,0.35) 225deg, transparent 265deg)',
        }}
      />
      <span
        className="absolute left-1/2 top-1/2 flex h-[40%] w-[40%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 shadow-inner"
        style={{ backgroundColor: palette.vinylLabel }}
      >
        <span className="h-[34%] w-[34%] rounded-full bg-[#121212] ring-1 ring-white/40" />
      </span>
    </div>
  );
}

function RingProgressVinyl({
  mood,
  playing,
  progressPct,
  compact = false,
}: {
  mood: AmbientMood;
  playing: boolean;
  progressPct: number;
  compact?: boolean;
}) {
  const radius = compact ? 12 : 16;
  const viewBoxSize = compact ? 28 : 36;
  const center = viewBoxSize / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - Math.min(1, Math.max(0, progressPct / 100)));

  return (
    <div
      aria-hidden="true"
      className={`relative flex shrink-0 items-center justify-center ${
        compact ? 'h-7 w-7' : 'h-9 w-9'
      }`}
    >
      <svg
        className="absolute inset-0 h-full w-full -rotate-90"
        viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
      >
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          className={compact ? 'stroke-slate-300/80 dark:stroke-white/16' : 'stroke-white/16'}
          strokeWidth="2"
        />
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="#1DB954"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset] duration-300"
        />
      </svg>
      <VinylDisc mood={mood} playing={playing} sizeClass={compact ? 'h-5 w-5' : 'h-7 w-7'} />
    </div>
  );
}

function EqualizerBars({ playing, bars = 3 }: { playing: boolean; bars?: number }) {
  return (
    <span aria-hidden="true" className="inline-flex h-3 items-end gap-[2px]">
      {Array.from({ length: bars }, (_, idx) => (
        <motion.span
          key={idx}
          className="w-[2px] rounded-full bg-[#1DB954]"
          animate={
            playing
              ? {
                  height:
                    idx % 3 === 1
                      ? ['3px', '12px', '5px']
                      : idx % 3 === 2
                        ? ['10px', '4px', '11px']
                        : ['8px', '3px', '10px'],
                }
              : { height: '3px' }
          }
          transition={
            playing
              ? {
                  duration: 0.45 + (idx % 4) * 0.12,
                  repeat: Infinity,
                  repeatType: 'reverse',
                  ease: 'easeInOut',
                }
              : { duration: 0.15 }
          }
        />
      ))}
    </span>
  );
}

function SpotifyTrackSlider({
  value,
  max,
  ariaLabel,
  onChange,
  disabled = false,
}: {
  value: number;
  max: number;
  ariaLabel: string;
  onChange?: (val: number) => void;
  disabled?: boolean;
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className="group relative flex h-3.5 w-full items-center">
      <div className="h-1 w-full overflow-hidden rounded-full bg-white/20 transition-all group-hover:h-1.5">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#1DB954] to-emerald-300 transition-colors"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-white opacity-0 shadow-md transition-opacity group-hover:opacity-100"
        style={{ left: `${pct}%` }}
      />
      {!disabled && onChange && (
        <input
          type="range"
          min={0}
          max={max}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label={ariaLabel}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      )}
    </div>
  );
}

export function BackgroundMusicPlayer({
  portalTarget,
  inlineShowTitle = true,
}: {
  portalTarget?: HTMLElement | null;
  inlineShowTitle?: boolean;
} = {}) {
  const [tracks, setTracks] = useState<MusicTrack[]>(DEFAULT_PLAYLIST);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [awaitingAudioUnlock, setAwaitingAudioUnlock] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>(DEFAULT_REPEAT_MODE);
  const [favorites, setFavorites] = useState<string[]>(() => readInitialFavorites());
  const [volume, setVolume] = useState<number>(() => readInitialVolume());
  const [muted, setMuted] = useState(false);
  const [usingSynthFallback, setUsingSynthFallback] = useState(false);
  const [trackProgress, setTrackProgress] = useState({ current: 0, duration: 0 });
  const [synthElapsedSec, setSynthElapsedSec] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const synthRef = useRef<AmbientSynthEngine | null>(null);
  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const awaitingUnlockRef = useRef(false);
  const justUnlockedAtRef = useRef(0);
  const effectiveVolume = muted ? 0 : volume;
  const effectiveVolumeRef = useRef(effectiveVolume);
  const mutedRef = useRef(muted);
  effectiveVolumeRef.current = effectiveVolume;
  mutedRef.current = muted;

  if (!synthRef.current) {
    synthRef.current = new AmbientSynthEngine();
  }

  useEffect(() => {
    let active = true;
    fetch('/music/playlist.json', { cache: 'no-cache' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json) return;
        const nextTracks = parsePlaylistManifest(json, DEFAULT_PLAYLIST);
        setTracks((prev) =>
          JSON.stringify(prev) === JSON.stringify(nextTracks) ? prev : nextTracks
        );
      })
      .catch(() => {
        // Keep DEFAULT_PLAYLIST
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(VOLUME_STORAGE_KEY, String(volume));
    } catch {
      // Ignore
    }
  }, [volume]);

  useEffect(() => {
    try {
      window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
    } catch {
      // Ignore
    }
  }, [favorites]);

  useEffect(() => {
    const synth = synthRef.current;
    return () => {
      synth?.dispose();
    };
  }, []);

  const currentTrack = tracks[currentIndex] ?? tracks[0];
  const resolvedAudioUrl = useMemo(
    () => (currentTrack ? resolveTrackAudioUrl(currentTrack.file) : null),
    [currentTrack]
  );

  useEffect(() => {
    setUsingSynthFallback(false);
    setTrackProgress({ current: 0, duration: 0 });
    setSynthElapsedSec(0);
  }, [currentIndex, resolvedAudioUrl]);

  const shouldUseFileAudio = Boolean(resolvedAudioUrl) && !usingSynthFallback;

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = effectiveVolume;
      audioRef.current.muted = muted || awaitingUnlockRef.current;
    }
    synthRef.current?.setVolume(effectiveVolume);
  }, [effectiveVolume, muted]);

  useEffect(() => {
    const audioEl = audioRef.current;
    const synth = synthRef.current;
    if (!currentTrack || !synth) return;

    let cancelled = false;

    if (!isPlaying) {
      if (audioEl && !audioEl.paused) {
        audioEl.pause();
      }
      synth.stop();
      awaitingUnlockRef.current = false;
      setAwaitingAudioUnlock(false);
      return;
    }

    if (shouldUseFileAudio && audioEl && resolvedAudioUrl) {
      synth.stop();
      if (audioEl.getAttribute('src') !== resolvedAudioUrl) {
        audioEl.src = resolvedAudioUrl;
        audioEl.load();
      }
      audioEl.muted = mutedRef.current;
      audioEl.volume = effectiveVolumeRef.current;
      void audioEl
        .play()
        .then(() => {
          if (cancelled) return;
          awaitingUnlockRef.current = false;
          setAwaitingAudioUnlock(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          const errName = err instanceof DOMException ? err.name : '';
          if (errName === 'AbortError') return;
          if (errName === 'NotAllowedError') {
            awaitingUnlockRef.current = true;
            setAwaitingAudioUnlock(true);
            // Stream silently right away so unmuting on first tap is instantaneous
            audioEl.muted = true;
            void audioEl.play().catch(() => {
              // Wait for first user gesture
            });
          } else {
            setUsingSynthFallback(true);
          }
        });
    } else {
      if (audioEl && !audioEl.paused) {
        audioEl.pause();
      }
      void synth.start(currentTrack.mood, effectiveVolumeRef.current).then((running) => {
        if (!cancelled) {
          awaitingUnlockRef.current = !running;
          setAwaitingAudioUnlock(!running);
        }
      });
    }

    return () => {
      cancelled = true;
    };
  }, [isPlaying, shouldUseFileAudio, resolvedAudioUrl, currentTrack]);

  const unlockAudioFromGesture = useCallback(() => {
    if (!isPlaying) return;
    const audioEl = audioRef.current;
    const synth = synthRef.current;

    if (shouldUseFileAudio && audioEl) {
      audioEl.muted = mutedRef.current;
      audioEl.volume = effectiveVolumeRef.current;
      awaitingUnlockRef.current = false;
      justUnlockedAtRef.current = Date.now();

      void audioEl
        .play()
        .then(() => {
          setAwaitingAudioUnlock(false);
        })
        .catch((err: unknown) => {
          const errName = err instanceof DOMException ? err.name : '';
          if (errName === 'NotAllowedError') {
            awaitingUnlockRef.current = true;
            audioEl.muted = true;
            setAwaitingAudioUnlock(true);
          } else {
            setUsingSynthFallback(true);
          }
        });
    } else if (synth) {
      void synth.unlock().then((running) => {
        if (running) {
          awaitingUnlockRef.current = false;
          justUnlockedAtRef.current = Date.now();
          setAwaitingAudioUnlock(false);
        }
      });
    }
  }, [isPlaying, shouldUseFileAudio]);

  useEffect(() => {
    if (!shouldAttachGestureUnlock(isPlaying, awaitingAudioUnlock)) return;

    const handleFirstGesture = () => {
      unlockAudioFromGesture();
    };

    window.addEventListener('click', handleFirstGesture, { capture: true, passive: true });
    window.addEventListener('touchend', handleFirstGesture, { capture: true, passive: true });
    window.addEventListener('mouseup', handleFirstGesture, { capture: true, passive: true });
    window.addEventListener('keydown', handleFirstGesture, { capture: true, passive: true });

    return () => {
      window.removeEventListener('click', handleFirstGesture, { capture: true });
      window.removeEventListener('touchend', handleFirstGesture, { capture: true });
      window.removeEventListener('mouseup', handleFirstGesture, { capture: true });
      window.removeEventListener('keydown', handleFirstGesture, { capture: true });
    };
  }, [isPlaying, awaitingAudioUnlock, unlockAudioFromGesture]);

  const handleTrackEnded = useCallback(() => {
    const nextIdx = pickNextTrackIndex(currentIndex, tracks.length, {
      direction: 'next',
      shuffle,
      repeatMode,
      isAutoAdvance: true,
    });
    if (nextIdx === currentIndex) {
      if (shouldUseFileAudio && audioRef.current) {
        audioRef.current.currentTime = 0;
        void audioRef.current.play().catch(() => {
          setUsingSynthFallback(true);
        });
      } else {
        setSynthElapsedSec(0);
      }
    } else {
      setCurrentIndex(nextIdx);
      setSynthElapsedSec(0);
    }
  }, [currentIndex, tracks.length, shuffle, repeatMode, shouldUseFileAudio]);

  useEffect(() => {
    if (!isPlaying || shouldUseFileAudio) return;
    const timer = window.setInterval(() => {
      setSynthElapsedSec((prev) => {
        const next = prev + 0.5;
        if (isSynthCycleComplete(next, SYNTH_TRACK_DURATION_SEC)) {
          return SYNTH_TRACK_DURATION_SEC;
        }
        return next;
      });
    }, 500);
    return () => window.clearInterval(timer);
  }, [isPlaying, shouldUseFileAudio]);

  useEffect(() => {
    if (!isPlaying || shouldUseFileAudio) return;
    if (isSynthCycleComplete(synthElapsedSec, SYNTH_TRACK_DURATION_SEC)) {
      handleTrackEnded();
    }
  }, [isPlaying, shouldUseFileAudio, synthElapsedSec, handleTrackEnded]);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (target && playerContainerRef.current && !playerContainerRef.current.contains(target)) {
        setExpanded(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [expanded]);

  const handleTogglePlay = () => {
    if (
      isPlaying &&
      (awaitingAudioUnlock ||
        awaitingUnlockRef.current ||
        shouldIgnoreToggleAfterUnlock(Date.now(), justUnlockedAtRef.current))
    ) {
      unlockAudioFromGesture();
      return;
    }
    setIsPlaying((prev) => !prev);
  };

  const handleStepTrack = (direction: 'next' | 'prev') => {
    setCurrentIndex((prev) =>
      pickNextTrackIndex(prev, tracks.length, {
        direction,
        shuffle,
        repeatMode,
        isAutoAdvance: false,
      })
    );
    setSynthElapsedSec(0);
    setIsPlaying(true);
  };

  const handleSelectTrack = (index: number) => {
    if (index === currentIndex && shouldUseFileAudio && audioRef.current) {
      audioRef.current.currentTime = 0;
    }
    setCurrentIndex(index);
    setSynthElapsedSec(0);
    setIsPlaying(true);
  };

  const isMp3Active = shouldUseFileAudio;
  const activeMood = currentTrack?.mood ?? 'cheerful';
  const atmosphere = MOOD_ATMOSPHERE[activeMood] ?? MOOD_ATMOSPHERE.cheerful;
  const isCurrentFavorite = currentTrack ? favorites.includes(currentTrack.id) : false;
  const isActivelyAudible = isPlaying && !awaitingAudioUnlock;

  const progressCurrent = isMp3Active ? trackProgress.current : synthElapsedSec;
  const progressDuration =
    isMp3Active && trackProgress.duration > 0 ? trackProgress.duration : SYNTH_TRACK_DURATION_SEC;
  const progressPct =
    progressDuration > 0 ? Math.min(100, Math.max(0, (progressCurrent / progressDuration) * 100)) : 0;

  const isInlineHeader = Boolean(portalTarget);

  const playerControlsAndPopover = (
    <div
      ref={playerContainerRef}
      className={
        isInlineHeader
          ? 'relative flex items-center'
          : 'fixed bottom-3 right-3 z-40 flex flex-col items-end gap-2 sm:bottom-4 sm:right-4'
      }
    >
      {/* Compact Jewel Spotify Popover */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            key="compact-spotify-popover"
            initial={{ opacity: 0, y: isInlineHeader ? -8 : 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: isInlineHeader ? -6 : 8, scale: 0.96 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            style={{ backgroundImage: atmosphere.glow }}
            className={`flex max-h-[min(430px,calc(100vh-88px))] w-[min(308px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0e1219]/96 p-3.5 text-white shadow-[0_22px_54px_rgba(0,0,0,0.58)] backdrop-blur-2xl ${
              isInlineHeader
                ? 'fixed right-3 top-[64px] z-50 sm:absolute sm:top-full sm:right-0 sm:mt-2.5'
                : 'mb-1'
            }`}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 pb-2.5">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#1DB954]">
                  {isActivelyAudible
                    ? 'Sedang Diputar'
                    : awaitingAudioUnlock && isPlaying
                      ? 'Ketuk untuk suara'
                      : 'Dijeda'}
                </p>
                <p className="truncate text-[11px] text-neutral-300">
                  Hura Hura Mix · {tracks.length} lagu · {getRepeatModeLabel(repeatMode)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Perkecil pemutar musik"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-neutral-200 transition-colors hover:bg-white/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954]"
              >
                {isInlineHeader ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            {/* Compact Vinyl + Track Row */}
            <div className="flex items-center gap-3">
              <div className="relative h-[58px] w-[80px] shrink-0">
                <div className="absolute right-0 top-1/2 z-0 -translate-y-1/2">
                  <VinylDisc
                    mood={activeMood}
                    playing={isActivelyAudible}
                    sizeClass="h-[52px] w-[52px]"
                  />
                </div>
                <div className="relative z-10">
                  <AlbumArtwork
                    mood={activeMood}
                    sizeClass="h-[58px] w-[58px] rounded-xl"
                    idSuffix="popover"
                  />
                </div>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-1">
                  <h3 className="truncate text-sm font-bold leading-snug text-white">
                    {currentTrack?.title}
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      currentTrack &&
                      setFavorites((prev) => toggleFavoriteTrackId(prev, currentTrack.id))
                    }
                    aria-pressed={isCurrentFavorite}
                    aria-label={
                      isCurrentFavorite ? 'Hapus dari favorit' : 'Simpan ke lagu favorit'
                    }
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-transform hover:scale-110 active:scale-95 ${
                      isCurrentFavorite ? 'text-[#1DB954]' : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    <Heart className={`h-3.5 w-3.5 ${isCurrentFavorite ? 'fill-current' : ''}`} />
                  </button>
                </div>
                <p className="truncate text-[11px] text-neutral-300">
                  {currentTrack?.artist} · {isMp3Active ? 'MP3' : 'Instrumental'}
                </p>
                <div className="mt-1 flex items-center gap-1.5 text-[10px] text-neutral-400">
                  <EqualizerBars playing={isActivelyAudible} bars={4} />
                  <span>{getRepeatModeLabel(repeatMode)}</span>
                </div>
              </div>
            </div>

            {awaitingAudioUnlock && isPlaying && (
              <button
                type="button"
                onClick={unlockAudioFromGesture}
                className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#1DB954]/35 bg-[#1DB954]/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200 transition-colors hover:bg-[#1DB954]/25"
              >
                <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#1DB954]" />
                <span>Ketuk di sini untuk aktifkan suara</span>
              </button>
            )}

            {/* Compact Scrubber */}
            <div className="mt-2.5">
              <SpotifyTrackSlider
                value={Math.floor(progressCurrent)}
                max={Math.max(1, Math.floor(progressDuration))}
                ariaLabel="Posisi lagu"
                disabled={!isMp3Active || trackProgress.duration <= 0}
                onChange={(sec) => {
                  if (isMp3Active && audioRef.current && Number.isFinite(sec)) {
                    audioRef.current.currentTime = sec;
                    setTrackProgress((p) => ({ ...p, current: sec }));
                  }
                }}
              />
              <div className="font-mono-num mt-0.5 flex items-center justify-between text-[10px] text-neutral-400">
                <span>{formatAudioTime(progressCurrent)}</span>
                <span>{formatAudioTime(progressDuration)}</span>
              </div>
            </div>

            {/* Compact 5-Button Transport */}
            <div className="mt-1 flex items-center justify-between gap-1">
              <button
                type="button"
                onClick={() => setShuffle((s) => !s)}
                aria-pressed={shuffle}
                aria-label="Acak urutan lagu"
                className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                  shuffle
                    ? 'bg-white/10 text-[#1DB954]'
                    : 'text-neutral-400 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Shuffle className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => handleStepTrack('prev')}
                aria-label="Lagu sebelumnya"
                className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-200 transition-colors hover:bg-white/10 hover:text-white"
              >
                <SkipBack className="h-4 w-4 fill-current" />
              </button>

              <button
                type="button"
                onClick={handleTogglePlay}
                aria-label={isActivelyAudible ? 'Jeda lagu' : 'Putar lagu'}
                style={{ boxShadow: `0 6px 18px ${atmosphere.accentShadow}` }}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#0e1219] transition-transform hover:scale-105 active:scale-95"
              >
                {isActivelyAudible ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="h-4 w-4 translate-x-[1px] fill-current" />
                )}
              </button>

              <button
                type="button"
                onClick={() => handleStepTrack('next')}
                aria-label="Lagu berikutnya"
                className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-200 transition-colors hover:bg-white/10 hover:text-white"
              >
                <SkipForward className="h-4 w-4 fill-current" />
              </button>

              <button
                type="button"
                onClick={() => setRepeatMode((r) => (r === 'all' ? 'one' : 'all'))}
                aria-pressed={repeatMode === 'one'}
                aria-label={getRepeatModeLabel(repeatMode)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-[#1DB954] transition-colors hover:bg-white/15"
              >
                {repeatMode === 'one' ? (
                  <Repeat1 className="h-3.5 w-3.5" />
                ) : (
                  <Repeat className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            {/* Volume */}
            <div className="mt-1.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Nyalakan suara musik' : 'Bisukan musik'}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-neutral-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="h-3.5 w-3.5 text-rose-400" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" />
                )}
              </button>
              <SpotifyTrackSlider
                value={muted ? 0 : Math.round(volume * 100)}
                max={100}
                ariaLabel="Volume musik latar"
                onChange={(val) => {
                  const next = clampVolume(val / 100);
                  setVolume(next);
                  if (muted && next > 0) setMuted(false);
                }}
              />
              <span className="font-mono-num w-7 text-right text-[10px] text-neutral-400">
                {muted ? 0 : Math.round(volume * 100)}%
              </span>
            </div>

            {/* Tight Scrollable Tracklist */}
            <div className="mt-2 flex-1 space-y-0.5 overflow-y-auto border-t border-white/10 pt-2 pr-0.5">
              {tracks.map((track, idx) => {
                const isSelected = idx === currentIndex;
                const isLiked = favorites.includes(track.id);
                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => handleSelectTrack(idx)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-1.5 py-1.5 text-left transition-colors ${
                      isSelected
                        ? 'bg-white/12 text-white'
                        : 'text-neutral-300 hover:bg-white/[0.07] hover:text-white'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="font-mono-num flex w-4 shrink-0 items-center justify-center text-[10px] font-semibold text-neutral-400">
                        {isSelected && isActivelyAudible ? (
                          <EqualizerBars playing bars={3} />
                        ) : (
                          String(idx + 1).padStart(2, '0')
                        )}
                      </span>
                      <AlbumArtwork
                        mood={track.mood}
                        sizeClass="h-6 w-6 rounded-md"
                        idSuffix={`q-${idx}`}
                      />
                      <div className="min-w-0">
                        <p
                          className={`truncate text-[11px] font-semibold leading-tight ${
                            isSelected ? 'text-[#1DB954]' : 'text-white'
                          }`}
                        >
                          {track.title}
                        </p>
                        <p className="truncate text-[10px] leading-tight text-neutral-400">
                          {track.artist}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {isLiked && (
                        <Heart
                          aria-hidden="true"
                          className="h-2.5 w-2.5 fill-[#1DB954] text-[#1DB954]"
                        />
                      )}
                      <span className="font-mono-num text-[10px] text-neutral-400">
                        {track.durationLabel}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Theme-Adaptive Frosted Glass Navbar Capsule / Micro Corner Capsule */}
      <motion.div
        layout
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className={`flex items-center rounded-full border backdrop-blur-xl transition-colors ${
          isInlineHeader
            ? 'h-9 gap-1 border-slate-200/90 bg-white/85 p-1 pr-1.5 text-slate-800 shadow-[0_4px_14px_rgba(15,23,42,0.06)] hover:border-sky-300/80 dark:border-white/15 dark:bg-slate-900/85 dark:text-white dark:shadow-[0_6px_18px_rgba(0,0,0,0.28)]'
            : 'h-11 gap-1 border-white/15 bg-[#0e1219]/92 p-1 pr-1.5 text-white shadow-[0_12px_32px_rgba(0,0,0,0.28)]'
        }`}
      >
        <button
          type="button"
          onClick={() => setExpanded((o) => !o)}
          aria-expanded={expanded}
          aria-label={
            expanded ? 'Tutup panel daftar lagu' : `Buka daftar lagu (${tracks.length})`
          }
          className={`flex min-w-0 items-center gap-2 rounded-full pr-0.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954] ${
            isInlineHeader
              ? 'hover:bg-slate-100/80 dark:hover:bg-white/10'
              : 'hover:bg-white/10'
          }`}
        >
          <RingProgressVinyl
            mood={activeMood}
            playing={isActivelyAudible || (isPlaying && awaitingAudioUnlock)}
            progressPct={progressPct}
            compact={isInlineHeader}
          />
          {(!isInlineHeader || inlineShowTitle) && (
            <div className={`min-w-0 ${isInlineHeader ? 'hidden lg:block pr-1' : 'hidden sm:block'}`}>
              <p
                className={`max-w-[98px] truncate text-[11px] font-bold leading-tight ${
                  isInlineHeader ? 'text-slate-800 dark:text-white' : 'text-white'
                }`}
              >
                {currentTrack?.title}
              </p>
              <p
                className={`flex max-w-[98px] items-center gap-1 truncate text-[9.5px] leading-tight ${
                  awaitingAudioUnlock && isPlaying
                    ? isInlineHeader
                      ? 'font-semibold text-emerald-600 dark:text-[#1DB954]'
                      : 'font-semibold text-[#1DB954]'
                    : isInlineHeader
                      ? 'text-slate-500 dark:text-slate-300'
                      : 'text-neutral-300'
                }`}
              >
                {isActivelyAudible && <EqualizerBars playing bars={3} />}
                <span className="truncate">
                  {awaitingAudioUnlock && isPlaying
                    ? 'Ketuk suara'
                    : getRepeatModeLabel(repeatMode)}
                </span>
              </p>
            </div>
          )}
        </button>

        {(!isInlineHeader || inlineShowTitle) && (
          <button
            type="button"
            onClick={() => handleStepTrack('next')}
            aria-label="Putar lagu berikutnya (cepat)"
            className={`shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954] ${
              isInlineHeader
                ? 'hidden h-6 w-6 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-neutral-300 dark:hover:bg-white/10 dark:hover:text-white xl:flex'
                : 'hidden h-7 w-7 text-neutral-300 hover:bg-white/10 hover:text-white sm:flex'
            }`}
          >
            <SkipForward className="h-3 w-3 fill-current" />
          </button>
        )}

        <button
          type="button"
          onClick={handleTogglePlay}
          aria-label={
            awaitingAudioUnlock && isPlaying
              ? 'Aktifkan suara musik latar'
              : isPlaying
                ? 'Jeda musik latar'
                : 'Putar musik latar'
          }
          className={`flex shrink-0 items-center justify-center rounded-full shadow-sm transition-transform hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954] ${
            isInlineHeader ? 'h-7 w-7' : 'h-8 w-8'
          } ${
            awaitingAudioUnlock && isPlaying
              ? 'animate-pulse bg-[#1DB954] text-white ring-2 ring-[#1DB954]/30'
              : isInlineHeader
                ? 'bg-slate-900 text-white dark:bg-white dark:text-[#0e1219]'
                : 'bg-white text-[#0e1219]'
          }`}
        >
          {awaitingAudioUnlock && isPlaying ? (
            <Volume2 className={isInlineHeader ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
          ) : isActivelyAudible ? (
            <Pause className={isInlineHeader ? 'h-3 w-3 fill-current' : 'h-3.5 w-3.5 fill-current'} />
          ) : (
            <Play
              className={`${
                isInlineHeader ? 'h-3 w-3' : 'h-3.5 w-3.5'
              } translate-x-[0.5px] fill-current`}
            />
          )}
        </button>

        <button
          type="button"
          onClick={() => setExpanded((o) => !o)}
          aria-label={expanded ? 'Tutup playlist' : 'Pilih lagu playlist'}
          className={`flex shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954] ${
            isInlineHeader ? 'h-6 w-6' : 'h-7 w-7'
          } ${
            expanded
              ? 'bg-[#1DB954] text-white dark:text-[#0e1219]'
              : isInlineHeader
                ? 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-neutral-300 dark:hover:bg-white/10 dark:hover:text-white'
                : 'text-neutral-300 hover:bg-white/10 hover:text-white'
          }`}
        >
          <ListMusic className={isInlineHeader ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
        </button>
      </motion.div>
    </div>
  );

  return (
    <aside
      aria-label="Pemutar Backsound Lagu"
      data-testid="music-player"
      data-playing={isPlaying ? 'true' : 'false'}
      data-audio-unlocked={awaitingAudioUnlock ? 'false' : 'true'}
      data-loop-mode={repeatMode}
      data-track-id={currentTrack?.id ?? ''}
      className="no-print"
    >
      <audio
        ref={audioRef}
        preload="auto"
        playsInline
        loop={repeatMode === 'one' || tracks.length === 1}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          setTrackProgress({
            current: el.currentTime || 0,
            duration: Number.isFinite(el.duration) ? el.duration : 0,
          });
        }}
        onCanPlay={(e) => {
          const el = e.currentTarget;
          if (!isPlaying || !shouldUseFileAudio || !el.paused) return;
          el.muted = mutedRef.current || awaitingUnlockRef.current;
          el.volume = effectiveVolumeRef.current;
          void el.play().catch((err: unknown) => {
            const errName = err instanceof DOMException ? err.name : '';
            if (errName === 'NotAllowedError') {
              awaitingUnlockRef.current = true;
              setAwaitingAudioUnlock(true);
              el.muted = true;
              void el.play().catch(() => {});
            }
          });
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          setTrackProgress({
            current: el.currentTime || 0,
            duration: Number.isFinite(el.duration) ? el.duration : 0,
          });
        }}
        onEnded={handleTrackEnded}
        onError={() => {
          setUsingSynthFallback(true);
        }}
      />

      {portalTarget ? createPortal(playerControlsAndPopover, portalTarget) : playerControlsAndPopover}
    </aside>
  );
}
