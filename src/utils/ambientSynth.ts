import type { AmbientMood } from './musicPlayerLogic';

interface MoodProgression {
  stepMs: number;
  chords: number[][];
  melody: (number | null)[];
  bass: number[];
}

const PROGRESSIONS: Record<AmbientMood, MoodProgression> = {
  // Bright major-7th / add9 progression for upbeat clean-morning laundry feel
  cheerful: {
    stepMs: 420,
    chords: [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0], // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 349.23], // G6/7
    ],
    melody: [523.25, null, 659.25, 587.33, 523.25, null, 783.99, 659.25, 440.0, null, 523.25, 587.33, 659.25, null, 587.33, 493.88],
    bass: [130.81, 110.0, 87.31, 98.0],
  },
  // Warm lo-fi mellow 7th chords
  lofi: {
    stepMs: 520,
    chords: [
      [293.66, 349.23, 440.0, 523.25], // Dm7
      [196.0, 246.94, 293.66, 349.23], // G7
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0], // Am7
    ],
    melody: [659.25, null, 587.33, 523.25, null, 493.88, 523.25, null, 587.33, 659.25, null, 523.25, 440.0, null, 392.0, null],
    bass: [146.83, 98.0, 130.81, 110.0],
  },
  // Gentle acoustic Rhodes afternoon vibe
  chill: {
    stepMs: 470,
    chords: [
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 329.63], // G6
      [164.81, 196.0, 246.94, 293.66], // Em7
      [220.0, 261.63, 329.63, 392.0], // Am7
    ],
    melody: [523.25, 587.33, null, 659.25, 587.33, null, 493.88, 523.25, 440.0, null, 523.25, 493.88, 392.0, null, 440.0, null],
    bass: [87.31, 98.0, 82.41, 110.0],
  },
};

export class AmbientSynthEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private timerId: number | null = null;
  private step = 0;
  private volume = 0.45;
  private mood: AmbientMood = 'cheerful';
  private playing = false;

  private async ensureContext(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 1850;
      this.filter.Q.value = 0.6;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume * 0.28;

      this.filter.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Browser blocked unmuted AudioContext until user gesture
      });
      await new Promise<void>((resolve) => {
        window.setTimeout(resolve, 30);
      });
    }
    return this.ctx.state === 'running';
  }

  public async unlock(): Promise<boolean> {
    if (!this.ctx) {
      return this.ensureContext();
    }
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        return false;
      }
    }
    const running = this.ctx.state === 'running';
    if (running && this.playing) {
      this.triggerStep();
    }
    return running;
  }

  private playTone(
    freq: number,
    durationSec: number,
    gainPeak: number,
    wave: OscillatorType,
    startDelay = 0
  ) {
    if (!this.ctx || !this.filter || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + startDelay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();

    osc.type = wave;
    osc.frequency.setValueAtTime(freq, now);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainPeak, now + 0.035);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(env);
    env.connect(this.filter);

    osc.start(now);
    osc.stop(now + durationSec + 0.03);
  }

  private triggerStep() {
    if (!this.playing || !this.ctx || this.ctx.state !== 'running') return;
    const prog = PROGRESSIONS[this.mood] ?? PROGRESSIONS.cheerful;
    const stepIdx = this.step % 16;
    const barIdx = Math.floor(stepIdx / 4);

    if (stepIdx % 4 === 0) {
      const chord = prog.chords[barIdx];
      const bassNote = prog.bass[barIdx];
      this.playTone(bassNote, (prog.stepMs * 3.6) / 1000, 0.24, 'sine');
      chord.forEach((freq, idx) => {
        this.playTone(freq, (prog.stepMs * 3.7) / 1000, 0.085, 'triangle', idx * 0.02);
      });
    }

    const melodyFreq = prog.melody[stepIdx];
    if (melodyFreq) {
      this.playTone(melodyFreq, (prog.stepMs * 1.45) / 1000, 0.13, 'sine');
    }

    this.step = (this.step + 1) % 16;
  }

  public async start(mood: AmbientMood, volume: number): Promise<boolean> {
    this.mood = mood;
    this.setVolume(volume);

    this.stopTimerOnly();
    this.playing = true;
    this.step = 0;

    const isRunning = await this.ensureContext();
    const prog = PROGRESSIONS[this.mood] ?? PROGRESSIONS.cheerful;
    if (isRunning) {
      this.triggerStep();
    }
    this.timerId = window.setInterval(() => {
      this.triggerStep();
    }, prog.stepMs);

    return isRunning;
  }

  public setMood(mood: AmbientMood) {
    this.mood = mood;
    if (this.playing) {
      void this.start(mood, this.volume);
    }
  }

  public setVolume(volume: number) {
    this.volume = Math.min(1, Math.max(0, volume));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.volume * 0.28, this.ctx.currentTime, 0.04);
    }
  }

  private stopTimerOnly() {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  public stop() {
    this.playing = false;
    this.stopTimerOnly();
  }

  public dispose() {
    this.stop();
    if (this.ctx) {
      void this.ctx.close().catch(() => {
        // Ignore close failure
      });
      this.ctx = null;
      this.filter = null;
      this.masterGain = null;
    }
  }
}
