import test from 'node:test';
import assert from 'node:assert/strict';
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
  stepTrackIndex,
  SYNTH_TRACK_DURATION_SEC,
  toggleFavoriteTrackId,
} from './musicPlayerLogic';

test('toggleFavoriteTrackId adds and removes favorite track IDs cleanly', () => {
  assert.deepEqual(toggleFavoriteTrackId([], 'track-1'), ['track-1']);
  assert.deepEqual(toggleFavoriteTrackId(['track-1', 'track-2'], 'track-1'), ['track-2']);
  assert.deepEqual(toggleFavoriteTrackId(['track-1'], '  '), ['track-1']);
});

test('resolveTrackAudioUrl handles empty, relative filenames, /music paths, and https URLs', () => {
  assert.equal(resolveTrackAudioUrl(''), null);
  assert.equal(resolveTrackAudioUrl('   '), null);
  assert.equal(resolveTrackAudioUrl('lagu-1.mp3'), '/music/lagu-1.mp3');
  assert.equal(resolveTrackAudioUrl('./music/lagu-2.mp3'), '/music/lagu-2.mp3');
  assert.equal(resolveTrackAudioUrl('/music/lagu-3.mp3'), '/music/lagu-3.mp3');
  assert.equal(
    resolveTrackAudioUrl('Ariana Grande - bye [Altare Remix].mp3'),
    '/music/Ariana%20Grande%20-%20bye%20%5BAltare%20Remix%5D.mp3'
  );
  assert.equal(
    resolveTrackAudioUrl('https://cdn.example.com/audio/song.mp3'),
    'https://cdn.example.com/audio/song.mp3'
  );
});

test('stepTrackIndex wraps cleanly forward and backward', () => {
  assert.equal(stepTrackIndex(0, 3, 'next'), 1);
  assert.equal(stepTrackIndex(2, 3, 'next'), 0);
  assert.equal(stepTrackIndex(0, 3, 'prev'), 2);
  assert.equal(stepTrackIndex(1, 3, 'prev'), 0);
  assert.equal(stepTrackIndex(0, 0, 'next'), 0);
  assert.equal(stepTrackIndex(0, 1, 'prev'), 0);
});

test('pickNextTrackIndex handles repeat one, album loop wraparound, and shuffle without repeating same track', () => {
  assert.equal(DEFAULT_REPEAT_MODE, 'all');
  assert.equal(
    pickNextTrackIndex(2, 3, { isAutoAdvance: true, repeatMode: 'all' }),
    0
  );
  assert.equal(
    pickNextTrackIndex(1, 3, { isAutoAdvance: true, repeatMode: 'one' }),
    1
  );
  assert.equal(
    pickNextTrackIndex(1, 3, { isAutoAdvance: false, direction: 'next', repeatMode: 'one' }),
    2
  );
  for (let i = 0; i < 3; i += 1) {
    const picked = pickNextTrackIndex(i, 3, { shuffle: true, randomFn: () => 0.4 });
    assert.notEqual(picked, i);
  }
});

test('autoplay gesture unlock, toggle cooldown, synth loop cycle, and repeat label helpers behave accurately', () => {
  assert.equal(DEFAULT_PLAYLIST.length, 7);
  assert.equal(
    resolveTrackAudioUrl(DEFAULT_PLAYLIST[0].file),
    '/music/Ariana%20Grande%20-%20bye%20%5BAltare%20Remix%5D.mp3'
  );
  assert.equal(getRepeatModeLabel('all'), 'Loop Album');
  assert.equal(getRepeatModeLabel('one'), 'Loop 1 Lagu');
  assert.equal(shouldAttachGestureUnlock(true, true), true);
  assert.equal(shouldAttachGestureUnlock(false, true), false);
  assert.equal(shouldAttachGestureUnlock(true, false), false);
  assert.equal(shouldIgnoreToggleAfterUnlock(1200, 1000), true);
  assert.equal(shouldIgnoreToggleAfterUnlock(1500, 1000), false);
  assert.equal(shouldIgnoreToggleAfterUnlock(1200, 0), false);
  assert.equal(isSynthCycleComplete(SYNTH_TRACK_DURATION_SEC - 1), false);
  assert.equal(isSynthCycleComplete(SYNTH_TRACK_DURATION_SEC), true);
  assert.equal(isSynthCycleComplete(0, 0), false);
});

test('clampVolume and formatAudioTime enforce safe bounds', () => {
  assert.equal(clampVolume(-0.4), 0);
  assert.equal(clampVolume(1.8), 1);
  assert.equal(clampVolume(0.456), 0.46);
  assert.equal(clampVolume(Number.NaN), 0.45);
  assert.equal(formatAudioTime(-5), '0:00');
  assert.equal(formatAudioTime(0), '0:00');
  assert.equal(formatAudioTime(65), '1:05');
  assert.equal(formatAudioTime(192.9), '3:12');
});

test('parsePlaylistManifest validates JSON items and falls back cleanly on bad data', () => {
  assert.deepEqual(parsePlaylistManifest(null), DEFAULT_PLAYLIST);
  assert.deepEqual(parsePlaylistManifest([]), DEFAULT_PLAYLIST);
  const parsed = parsePlaylistManifest([
    { id: 'custom-1', title: 'Lagu Pagi', artist: 'DJ Laundry', file: 'pagi.mp3', mood: 'cheerful' },
    { id: 'invalid-no-title', artist: 'Skip Me' },
  ]);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].title, 'Lagu Pagi');
  assert.equal(parsed[0].file, 'pagi.mp3');
  assert.equal(parsed[0].mood, 'cheerful');
});
