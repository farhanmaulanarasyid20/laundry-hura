import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  ChevronUp,
  Heart,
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
    if (!raw) return ['track-mentari-pagi'];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return ['track-mentari-pagi'];
  }
}

const MOOD_ATMOSPHERE: Record<
  AmbientMood,
  { glow: string; gradient: string; vinylLabel: string; accentShadow: string }
> = {
  cheerful: {
    glow: 'radial-gradient(125% 90% at 18% 0%, rgba(251, 146, 60, 0.42) 0%, rgba(244, 63, 94, 0.24) 42%, rgba(16, 19, 24, 0.98) 84%)',
    gradient: 'from-amber-300 via-orange-500 to-rose-600',
    vinylLabel: '#fb923c',
    accentShadow: 'rgba(251, 146, 60, 0.35)',
  },
  lofi: {
    glow: 'radial-gradient(125% 90% at 18% 0%, rgba(29, 185, 84, 0.38) 0%, rgba(6, 182, 212, 0.24) 42%, rgba(16, 19, 24, 0.98) 84%)',
    gradient: 'from-emerald-300 via-teal-500 to-cyan-600',
    vinylLabel: '#1DB954',
    accentShadow: 'rgba(29, 185, 84, 0.35)',
  },
  chill: {
    glow: 'radial-gradient(125% 90% at 18% 0%, rgba(99, 102, 241, 0.42) 0%, rgba(56, 189, 248, 0.24) 42%, rgba(16, 19, 24, 0.98) 84%)',
    gradient: 'from-sky-400 via-indigo-500 to-violet-700',
    vinylLabel: '#818cf8',
    accentShadow: 'rgba(99, 102, 241, 0.35)',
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
      className={`relative shrink-0 overflow-hidden bg-gradient-to-br ${palette.gradient} shadow-[0_12px_28px_rgba(0,0,0,0.48)] ${sizeClass}`}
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
            <path
              d="M40 12 V18 M40 66 V72 M10 42 H16 M64 42 H70 M19 21 L23 25 M57 59 L61 63 M61 21 L57 25 M23 59 L19 63"
              stroke="#fffbeb"
              strokeOpacity="0.55"
              strokeWidth="2"
              strokeLinecap="round"
            />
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
            <circle cx="22" cy="22" r="3" fill="#ffffff" fillOpacity="0.85" />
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
            <circle cx="40" cy="36" r="24" fill="none" stroke="#ffffff" strokeOpacity="0.26" strokeWidth="1.5" />
            <circle cx="40" cy="36" r="16" fill="none" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="1.5" />
            <path
              d="M45 22 A12 12 0 1 0 53 42 A9.5 9.5 0 1 1 45 22 Z"
              fill="#ffffff"
              fillOpacity="0.92"
            />
            <circle cx="22" cy="20" r="1.8" fill="#ffffff" fillOpacity="0.8" />
            <circle cx="62" cy="24" r="1.4" fill="#ffffff" fillOpacity="0.75" />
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
      className={`relative shrink-0 rounded-full bg-[#16181d] shadow-[0_8px_22px_rgba(0,0,0,0.65)] ring-1 ring-white/15 ${
        playing ? 'animate-spin-drum' : ''
      } ${sizeClass}`}
      style={{
        backgroundImage:
          'repeating-radial-gradient(circle at center, #14161b 0px, #14161b 2px, #232732 3px, #14161b 4px)',
      }}
    >
      {/* Subtle vinyl sheen */}
      <span
        className="pointer-events-none absolute inset-0 rounded-full opacity-35"
        style={{
          background:
            'conic-gradient(from 35deg, transparent 0deg, rgba(255,255,255,0.45) 28deg, transparent 64deg, transparent 190deg, rgba(255,255,255,0.35) 225deg, transparent 265deg)',
        }}
      />
      {/* Colored center vinyl label */}
      <span
        className="absolute left-1/2 top-1/2 flex h-[40%] w-[40%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 shadow-inner"
        style={{ backgroundColor: palette.vinylLabel }}
      >
        <span className="h-[34%] w-[34%] rounded-full bg-[#121212] ring-1 ring-white/40" />
      </span>
    </div>
  );
}

function EqualizerBars({ playing, bars = 3 }: { playing: boolean; bars?: number }) {
  return (
    <span aria-hidden="true" className="inline-flex h-3.5 items-end gap-[2.5px]">
      {Array.from({ length: bars }, (_, idx) => (
        <motion.span
          key={idx}
          className="w-[2.5px] rounded-full bg-[#1DB954]"
          animate={
            playing
              ? {
                  height:
                    idx % 3 === 1
                      ? ['4px', '14px', '6px']
                      : idx % 3 === 2
                        ? ['12px', '5px', '13px']
                        : ['9px', '3px', '12px'],
                }
              : { height: '4px' }
          }
          transition={
            playing
              ? {
                  duration: 0.46 + (idx % 4) * 0.13,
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
    <div className="group relative flex h-4 w-full items-center">
      <div className="h-1 w-full overflow-hidden rounded-full bg-white/20 transition-all group-hover:h-1.5">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#1DB954] to-emerald-300 transition-colors"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 rounded-full bg-white opacity-0 shadow-md transition-opacity group-hover:opacity-100"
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

export function BackgroundMusicPlayer() {
  const [tracks, setTracks] = useState<MusicTrack[]>(DEFAULT_PLAYLIST);
  const [currentIndex, setCurrentIndex] = useState(0);
  // Start active immediately when the site opens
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

  if (!synthRef.current) {
    synthRef.current = new AmbientSynthEngine();
  }

  useEffect(() => {
    let active = true;
    fetch('/music/playlist.json', { cache: 'no-cache' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json) return;
        setTracks(parsePlaylistManifest(json, DEFAULT_PLAYLIST));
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

  const effectiveVolume = muted ? 0 : volume;
  const shouldUseFileAudio = Boolean(resolvedAudioUrl) && !usingSynthFallback;

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = effectiveVolume;
    }
    synthRef.current?.setVolume(effectiveVolume);
  }, [effectiveVolume]);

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
      setAwaitingAudioUnlock(false);
      return;
    }

    if (shouldUseFileAudio && audioEl && resolvedAudioUrl) {
      synth.stop();
      if (audioEl.getAttribute('src') !== resolvedAudioUrl) {
        audioEl.src = resolvedAudioUrl;
        audioEl.load();
      }
      audioEl.volume = effectiveVolume;
      void audioEl
        .play()
        .then(() => {
          if (!cancelled) setAwaitingAudioUnlock(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          const errName = err instanceof DOMException ? err.name : '';
          if (errName === 'NotAllowedError') {
            setAwaitingAudioUnlock(true);
          } else {
            setUsingSynthFallback(true);
          }
        });
    } else {
      if (audioEl && !audioEl.paused) {
        audioEl.pause();
      }
      void synth.start(currentTrack.mood, effectiveVolume).then((running) => {
        if (!cancelled) {
          setAwaitingAudioUnlock(!running);
        }
      });
    }

    return () => {
      cancelled = true;
    };
  }, [isPlaying, shouldUseFileAudio, resolvedAudioUrl, currentTrack, effectiveVolume]);

  const unlockAudioFromGesture = useCallback(() => {
    if (!isPlaying) return;
    const audioEl = audioRef.current;
    const synth = synthRef.current;

    if (shouldUseFileAudio && audioEl) {
      void audioEl
        .play()
        .then(() => {
          setAwaitingAudioUnlock(false);
        })
        .catch((err: unknown) => {
          const errName = err instanceof DOMException ? err.name : '';
          if (errName !== 'NotAllowedError') {
            setUsingSynthFallback(true);
          }
        });
    } else if (synth) {
      void synth.unlock().then((running) => {
        if (running) {
          setAwaitingAudioUnlock(false);
        }
      });
    }
  }, [isPlaying, shouldUseFileAudio]);

  // Unlock browser autoplay seamlessly on the visitor's first interaction anywhere
  useEffect(() => {
    if (!shouldAttachGestureUnlock(isPlaying, awaitingAudioUnlock)) return;

    const handleFirstGesture = () => {
      unlockAudioFromGesture();
    };

    window.addEventListener('pointerdown', handleFirstGesture, { capture: true, passive: true });
    window.addEventListener('keydown', handleFirstGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', handleFirstGesture, { capture: true, passive: true });

    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture, { capture: true });
      window.removeEventListener('keydown', handleFirstGesture, { capture: true });
      window.removeEventListener('touchstart', handleFirstGesture, { capture: true });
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

  // Built-in instrumental progression timer + automatic end-of-cycle loop advance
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

  const handleTogglePlay = () => {
    if (isPlaying && awaitingAudioUnlock) {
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
  const miniProgressPct =
    progressDuration > 0 ? Math.min(100, Math.max(0, (progressCurrent / progressDuration) * 100)) : 0;

  return (
    <aside
      aria-label="Pemutar Backsound Lagu"
      data-testid="music-player"
      data-playing={isPlaying ? 'true' : 'false'}
      data-audio-unlocked={awaitingAudioUnlock ? 'false' : 'true'}
      data-loop-mode={repeatMode}
      data-track-id={currentTrack?.id ?? ''}
      className="no-print fixed bottom-3 left-3 z-40 sm:bottom-4 sm:left-4"
    >
      <audio
        ref={audioRef}
        preload="auto"
        loop={repeatMode === 'one' || tracks.length === 1}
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

      <AnimatePresence mode="wait" initial={false}>
        {!expanded ? (
          <motion.div
            key="spotify-mini"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative flex h-[52px] items-center gap-1.5 overflow-hidden rounded-2xl border border-white/15 bg-[#101319]/95 p-1.5 pr-2 text-white shadow-[0_18px_46px_rgba(0,0,0,0.48)] backdrop-blur-xl"
          >
            <button
              type="button"
              onClick={() => setExpanded(true)}
              aria-expanded={false}
              aria-label="Buka pemutar musik"
              className="flex min-w-0 items-center gap-2.5 rounded-xl pr-1 text-left transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954]"
            >
              <VinylDisc mood={activeMood} playing={isActivelyAudible} sizeClass="h-9 w-9" />
              <div className="hidden min-w-0 sm:block">
                <p className="max-w-[152px] truncate text-xs font-bold leading-tight text-white">
                  {currentTrack?.title}
                </p>
                <p className="mt-0.5 flex max-w-[152px] items-center gap-1.5 truncate text-[11px] leading-tight text-neutral-300">
                  {isActivelyAudible && <EqualizerBars playing />}
                  <span className="truncate">
                    {awaitingAudioUnlock && isPlaying
                      ? 'Ketuk layar untuk suara'
                      : isPlaying
                        ? `${getRepeatModeLabel(repeatMode)} · Aktif`
                        : currentTrack?.artist}
                  </span>
                </p>
              </div>
              <ChevronUp className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
            </button>

            <button
              type="button"
              onClick={() => handleStepTrack('next')}
              aria-label="Lagu berikutnya"
              className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full text-neutral-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954] sm:flex"
            >
              <SkipForward className="h-3.5 w-3.5 fill-current" />
            </button>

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
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#121212] shadow-sm transition-transform hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954] ${
                isActivelyAudible ? 'ring-2 ring-[#1DB954]/60' : ''
              }`}
            >
              {isActivelyAudible ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="h-4 w-4 translate-x-[1px] fill-current" />
              )}
            </button>

            {/* Razor-thin live playback progress hairline along bottom edge */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-white/10"
            >
              <div
                className="h-full bg-gradient-to-r from-[#1DB954] to-emerald-300 transition-all duration-300"
                style={{ width: `${miniProgressPct}%` }}
              />
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="spotify-expanded"
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            style={{ backgroundImage: atmosphere.glow }}
            className="w-[324px] overflow-hidden rounded-[26px] border border-white/15 bg-[#101319] p-4 text-white shadow-[0_28px_72px_rgba(0,0,0,0.68)] backdrop-blur-2xl sm:w-[372px] sm:p-5"
          >
            {/* Top Studio Header */}
            <div className="flex items-center justify-between gap-2 pb-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#1DB954]">
                  {isActivelyAudible
                    ? 'Sedang Diputar'
                    : awaitingAudioUnlock && isPlaying
                      ? 'Siap Diputar'
                      : 'Dijeda'}
                </p>
                <p className="truncate text-xs font-medium text-neutral-300">
                  Hura Hura Mix · {getRepeatModeLabel(repeatMode)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-expanded={true}
                aria-label="Perkecil pemutar musik"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/30 text-neutral-200 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954]"
              >
                <ChevronDown className="h-4 w-4" />
              </button>
            </div>

            {/* Hero Album Jacket + Emerging Spinning Vinyl Showcase */}
            <div className="flex items-center gap-3.5 py-1.5">
              <div className="relative h-[88px] w-[124px] shrink-0">
                <div className="absolute right-0 top-1/2 z-0 -translate-y-1/2">
                  <VinylDisc
                    mood={activeMood}
                    playing={isActivelyAudible}
                    sizeClass="h-[78px] w-[78px]"
                  />
                </div>
                <div className="relative z-10">
                  <AlbumArtwork
                    mood={activeMood}
                    sizeClass="h-[88px] w-[88px] rounded-2xl"
                    idSuffix="hero"
                  />
                </div>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-1.5">
                  <h3 className="line-clamp-2 text-base font-bold leading-snug tracking-tight text-white">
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
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-transform hover:scale-110 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954] ${
                      isCurrentFavorite ? 'text-[#1DB954]' : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    <Heart className={`h-4 w-4 ${isCurrentFavorite ? 'fill-current' : ''}`} />
                  </button>
                </div>

                <p className="mt-1 truncate text-xs text-neutral-300">
                  {currentTrack?.artist} · {isMp3Active ? 'MP3' : 'Instrumental'}
                </p>

                <div className="mt-2 flex items-center gap-2 text-[11px] font-medium text-neutral-300">
                  <EqualizerBars playing={isActivelyAudible} bars={6} />
                  <span>{getRepeatModeLabel(repeatMode)}</span>
                </div>
              </div>
            </div>

            {/* Subtle unlock trigger only if browser blocks autoplay on arrival */}
            {awaitingAudioUnlock && isPlaying && (
              <button
                type="button"
                onClick={unlockAudioFromGesture}
                className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl border border-[#1DB954]/35 bg-[#1DB954]/15 px-3 py-2 text-xs font-semibold text-emerald-200 transition-colors hover:bg-[#1DB954]/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954]"
              >
                <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#1DB954]" />
                <span>Ketuk di sini untuk aktifkan suara</span>
              </button>
            )}

            {/* Sleek Spotify Scrubber */}
            <div className="mt-3">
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

              <div className="font-mono-num mt-1 flex items-center justify-between text-[11px] text-neutral-400">
                <span>{formatAudioTime(progressCurrent)}</span>
                <span>{formatAudioTime(progressDuration)}</span>
              </div>
            </div>

            {/* Centered 5-Button Spotify Transport */}
            <div className="mt-1.5 flex items-center justify-between gap-2 px-1">
              <button
                type="button"
                onClick={() => setShuffle((s) => !s)}
                aria-pressed={shuffle}
                aria-label="Acak urutan lagu"
                className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954] ${
                  shuffle
                    ? 'bg-white/10 text-[#1DB954]'
                    : 'text-neutral-400 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Shuffle className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => handleStepTrack('prev')}
                aria-label="Lagu sebelumnya"
                className="flex h-10 w-10 items-center justify-center rounded-full text-neutral-200 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954]"
              >
                <SkipBack className="h-5 w-5 fill-current" />
              </button>

              <button
                type="button"
                onClick={handleTogglePlay}
                aria-label={
                  awaitingAudioUnlock && isPlaying
                    ? 'Aktifkan suara lagu'
                    : isPlaying
                      ? 'Jeda lagu'
                      : 'Putar lagu'
                }
                style={{ boxShadow: `0 10px 26px ${atmosphere.accentShadow}` }}
                className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#121212] transition-transform hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954]"
              >
                {isActivelyAudible ? (
                  <Pause className="h-5 w-5 fill-current" />
                ) : (
                  <Play className="h-5 w-5 translate-x-[1.5px] fill-current" />
                )}
              </button>

              <button
                type="button"
                onClick={() => handleStepTrack('next')}
                aria-label="Lagu berikutnya"
                className="flex h-10 w-10 items-center justify-center rounded-full text-neutral-200 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954]"
              >
                <SkipForward className="h-5 w-5 fill-current" />
              </button>

              <button
                type="button"
                onClick={() => setRepeatMode((r) => (r === 'all' ? 'one' : 'all'))}
                aria-pressed={repeatMode === 'one'}
                aria-label={
                  repeatMode === 'one'
                    ? 'Mode Loop 1 Lagu aktif, klik untuk Loop Album'
                    : 'Mode Loop Album aktif, klik untuk Loop 1 Lagu'
                }
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-[#1DB954] transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954]"
              >
                {repeatMode === 'one' ? (
                  <Repeat1 className="h-4 w-4" />
                ) : (
                  <Repeat className="h-4 w-4" />
                )}
              </button>
            </div>

            {/* Volume Row */}
            <div className="mt-2.5 flex items-center gap-2 px-1">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Nyalakan suara musik' : 'Bisukan musik'}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-neutral-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954]"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="h-4 w-4 text-rose-400" />
                ) : (
                  <Volume2 className="h-4 w-4" />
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
              <span className="font-mono-num w-8 text-right text-[11px] text-neutral-400">
                {muted ? 0 : Math.round(volume * 100)}%
              </span>
            </div>

            {/* Clean Queue / Tracklist */}
            <div className="mt-3 space-y-1 border-t border-white/10 pt-2.5">
              {tracks.map((track, idx) => {
                const isSelected = idx === currentIndex;
                const isLiked = favorites.includes(track.id);
                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => handleSelectTrack(idx)}
                    className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-2 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954] ${
                      isSelected
                        ? 'bg-white/12 text-white'
                        : 'text-neutral-300 hover:bg-white/[0.07] hover:text-white'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="font-mono-num flex w-5 shrink-0 items-center justify-center text-[11px] font-semibold text-neutral-400">
                        {isSelected && isActivelyAudible ? (
                          <EqualizerBars playing bars={3} />
                        ) : (
                          String(idx + 1).padStart(2, '0')
                        )}
                      </span>
                      <AlbumArtwork
                        mood={track.mood}
                        sizeClass="h-8 w-8 rounded-lg"
                        idSuffix={`q-${idx}`}
                      />
                      <div className="min-w-0">
                        <p
                          className={`truncate text-xs font-semibold ${
                            isSelected ? 'text-[#1DB954]' : 'text-white'
                          }`}
                        >
                          {track.title}
                        </p>
                        <p className="truncate text-[11px] text-neutral-400">{track.artist}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {isLiked && (
                        <Heart
                          aria-hidden="true"
                          className="h-3 w-3 fill-[#1DB954] text-[#1DB954]"
                        />
                      )}
                      <span className="font-mono-num text-[11px] text-neutral-400">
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
    </aside>
  );
}
