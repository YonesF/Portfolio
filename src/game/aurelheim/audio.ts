/**
 * Original Procedural Medieval Fantasy Score for Realm II — Aurelheim.
 * Synthesized live via WebAudio on the site's shared audioGraph() (respects
 * mute toggle, volume, and tab visibility automatically; ships inside the
 * lazy-loaded Aurelheim chunk with zero initial portfolio cost).
 *
 * Moods:
 *   'peaceful'  Areas I–II:  Warm Lydian plucked harp, soft bowed strings, distant airy choir, light outdoor birdsong.
 *   'tension'   Areas III–IV: Melancholic Dorian strings, sparser harp, brooding low cello pulse as the palace nears.
 *   'boss1'     King Aldric Phase I: Majestic, noble, falsely-divine royal anthem (golden brass/choir/timpani).
 *   'boss2'     King Aldric Phase II/III: Same royal motif tainted with darker minor/tritone harmonies & urgent cadence.
 *   'defeat'    Muffles via low-pass filter and fades softly to silence as sunlight yields to Feilheim's darkness.
 */
import { audioGraph, onSoundChange, soundEnabled } from '../../scripts/sound.ts';
import type { AurelheimMusicMood } from './types.ts';

const SEMITONE: Record<string, number> = {
  C: -9, 'C#': -8, Db: -8, D: -7, Eb: -6, E: -5, F: -4, 'F#': -3, G: -2, Ab: -1, A: 0, Bb: 1, B: 2,
};

function hz(pitch: string): number {
  const m = /^([A-G](?:#|b)?)(\d)$/.exec(pitch);
  if (!m || !(m[1] in SEMITONE)) return 440;
  return 440 * 2 ** ((SEMITONE[m[1]] + (Number(m[2]) - 4) * 12) / 12);
}

interface PhraseBar {
  harp: readonly string[];
  pad: readonly string[];
  melody?: readonly [string, number]; // [pitch, stepIndex]
  drum?: boolean;
}

const PEACEFUL_BARS: readonly PhraseBar[] = [
  { harp: ['F3', 'C4', 'A4', 'C4', 'G4', 'C4'], pad: ['F3', 'A3', 'C4'], melody: ['A4', 0] },
  { harp: ['G3', 'D4', 'B4', 'D4', 'A4', 'D4'], pad: ['G3', 'B3', 'D4'], melody: ['B4', 2] },
  { harp: ['A3', 'E4', 'C5', 'E4', 'B4', 'E4'], pad: ['A3', 'C4', 'E4'], melody: ['C5', 0] },
  { harp: ['C3', 'G3', 'E4', 'G4', 'D4', 'G3'], pad: ['C3', 'G3', 'E4'], melody: ['G4', 3] },
];

const TENSION_BARS: readonly PhraseBar[] = [
  { harp: ['D3', 'A3', 'F4', 'A3', 'E4', 'A3'], pad: ['D3', 'F3', 'A3'], melody: ['F4', 0] },
  { harp: ['Bb2', 'F3', 'D4', 'F3', 'C4', 'F3'], pad: ['Bb2', 'D3', 'F3'], melody: ['E4', 3] },
  { harp: ['G2', 'D3', 'Bb3', 'D4', 'A3', 'D3'], pad: ['G2', 'Bb2', 'D3'], melody: ['D4', 0] },
  { harp: ['A2', 'E3', 'C#4', 'E3', 'A3', 'E3'], pad: ['A2', 'C#3', 'E3'], melody: ['C#4', 4] },
];

const BOSS1_BARS: readonly PhraseBar[] = [
  { harp: ['D3', 'A3', 'D4', 'F#4', 'A4', 'D4'], pad: ['D3', 'F#3', 'A3', 'D4'], melody: ['A4', 0], drum: true },
  { harp: ['A2', 'E3', 'A3', 'C#4', 'E4', 'A3'], pad: ['A2', 'E3', 'A3', 'C#4'], melody: ['E5', 2], drum: true },
  { harp: ['B2', 'F#3', 'B3', 'D4', 'F#4', 'B3'], pad: ['B2', 'D3', 'F#3', 'B3'], melody: ['D5', 0], drum: true },
  { harp: ['G2', 'D3', 'G3', 'B3', 'D4', 'G3'], pad: ['G2', 'B2', 'D3', 'G3'], melody: ['B4', 3], drum: true },
];

const BOSS2_BARS: readonly PhraseBar[] = [
  { harp: ['D3', 'A3', 'D4', 'F4', 'Ab4', 'D4'], pad: ['D3', 'F3', 'Ab3', 'D4'], melody: ['Ab4', 0], drum: true },
  { harp: ['Eb3', 'Bb3', 'Eb4', 'G4', 'Bb4', 'Eb4'], pad: ['Eb3', 'G3', 'Bb3'], melody: ['G4', 2], drum: true },
  { harp: ['C3', 'G3', 'C4', 'Eb4', 'G4', 'C4'], pad: ['C3', 'Eb3', 'G3'], melody: ['F#4', 0], drum: true },
  { harp: ['A2', 'E3', 'Bb3', 'C#4', 'E4', 'A3'], pad: ['A2', 'C#3', 'G3'], melody: ['E4', 2], drum: true },
];

export class AurelheimAudio {
  private mood: AurelheimMusicMood = 'silent';
  private timer = 0;
  private step = 0;
  private bus: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private offSound: (() => void) | null = null;
  private disposed = false;
  private readonly visibility = new AbortController();

  constructor() {
    this.offSound = onSoundChange((on) => {
      if (!on) this.stopLoop();
      else if (this.mood !== 'silent' && this.mood !== 'defeat') this.startLoop();
    });
    // The loop pauses itself in a hidden tab; pick the phrase back up on return.
    document.addEventListener(
      'visibilitychange',
      () => {
        if (!document.hidden && this.mood !== 'silent' && this.mood !== 'defeat' && soundEnabled()) this.startLoop();
      },
      { signal: this.visibility.signal },
    );
  }

  private ensureBus(): { ctx: AudioContext; bus: GainNode; filter: BiquadFilterNode } | null {
    const graph = audioGraph();
    if (!graph) return null;
    if (!this.bus || !this.filter) {
      this.filter = graph.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 4200;
      this.bus = graph.ctx.createGain();
      this.bus.gain.value = 0.0001;
      this.bus.connect(this.filter).connect(graph.output);
    }
    return { ctx: graph.ctx, bus: this.bus, filter: this.filter };
  }

  setMood(next: AurelheimMusicMood): void {
    if (this.disposed || this.mood === next) return;
    this.mood = next;
    if (next === 'silent') {
      this.fadeTo(0.0001, 0.5);
      this.stopLoop();
      return;
    }
    if (next === 'defeat') {
      // Muffle & fade away gracefully as the royal courtyard loses clarity
      const b = this.ensureBus();
      if (b) {
        const now = b.ctx.currentTime;
        b.filter.frequency.cancelScheduledValues(now);
        b.filter.frequency.setValueAtTime(b.filter.frequency.value, now);
        b.filter.frequency.exponentialRampToValueAtTime(240, now + 2.8);
        this.fadeTo(0.0001, 3.2);
      }
      this.stopLoop();
      return;
    }
    const b = this.ensureBus();
    if (b) {
      const now = b.ctx.currentTime;
      b.filter.frequency.cancelScheduledValues(now);
      b.filter.frequency.setValueAtTime(b.filter.frequency.value, now);
      b.filter.frequency.exponentialRampToValueAtTime(next === 'boss2' ? 3600 : 4600, now + 0.9);
      this.fadeTo(next === 'boss1' || next === 'boss2' ? 0.34 : 0.28, 1.2);
    }
    if (soundEnabled()) this.startLoop();
  }

  private fadeTo(vol: number, dur: number): void {
    const b = this.ensureBus();
    if (!b) return;
    const now = b.ctx.currentTime;
    b.bus.gain.cancelScheduledValues(now);
    b.bus.gain.setValueAtTime(Math.max(0.0001, b.bus.gain.value), now);
    b.bus.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol), now + dur);
  }

  private startLoop(): void {
    if (this.timer || this.disposed) return;
    const tick = () => {
      // Stopping itself must clear the handle, or startLoop() would see a stale timer
      // and refuse to restart (music lost for the rest of the realm after one tab switch).
      if (this.disposed || !soundEnabled() || document.hidden || this.mood === 'silent' || this.mood === 'defeat') {
        this.timer = 0;
        return;
      }
      this.playStep();
      const stepMs = this.mood === 'boss2' ? 235 : this.mood === 'boss1' ? 265 : this.mood === 'tension' ? 350 : 320;
      this.timer = window.setTimeout(tick, stepMs);
    };
    tick();
  }

  private stopLoop(): void {
    if (this.timer) {
      window.clearTimeout(this.timer);
      this.timer = 0;
    }
  }

  private playStep(): void {
    const b = this.ensureBus();
    if (!b || b.ctx.state !== 'running') return;
    const bars =
      this.mood === 'boss2'
        ? BOSS2_BARS
        : this.mood === 'boss1'
          ? BOSS1_BARS
          : this.mood === 'tension'
            ? TENSION_BARS
            : PEACEFUL_BARS;

    const barIdx = Math.floor(this.step / 6) % bars.length;
    const beat = this.step % 6;
    const bar = bars[barIdx];
    const now = b.ctx.currentTime + 0.02;

    // Plucked harp arpeggio
    const harpPitch = bar.harp[beat];
    if (harpPitch && !(this.mood === 'tension' && beat === 4)) {
      this.harp(b.ctx, b.bus, now, hz(harpPitch), beat === 0 ? 0.16 : 0.1);
    }

    // Soft bowed strings & distant choir pad on beat 0
    if (beat === 0) {
      const dur = this.mood === 'boss1' || this.mood === 'boss2' ? 1.55 : 1.95;
      bar.pad.forEach((p, i) => {
        this.choirString(b.ctx, b.bus, now, hz(p), dur, (this.mood === 'boss1' || this.mood === 'boss2' ? 0.055 : 0.04) / (1 + i * 0.15), this.mood === 'boss2');
      });
    }

    // Delicate melody voice (flute / regal horn-choir)
    if (bar.melody && bar.melody[1] === beat) {
      this.melodyVoice(b.ctx, b.bus, now, hz(bar.melody[0]), 1.05, this.mood === 'boss1' || this.mood === 'boss2' ? 0.095 : 0.065, this.mood === 'boss1' || this.mood === 'boss2');
    }

    // Stately timpani pulse during King Aldric's duel
    if (bar.drum && (beat === 0 || beat === 3)) {
      this.timpani(b.ctx, b.bus, now, beat === 0 ? 92 : 73, beat === 0 ? 0.22 : 0.13);
    }

    // Gentle distant outdoor birdsong chirp during peaceful Crossing & Gardens
    if (this.mood === 'peaceful' && beat === 5 && Math.random() < 0.28) {
      this.birdChirp(b.ctx, b.bus, now + 0.08);
    }

    this.step++;
  }

  private harp(ctx: AudioContext, dest: AudioNode, t: number, freq: number, vol: number): void {
    const o = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = freq;
    o2.type = 'sine';
    o2.frequency.value = freq * 2;
    const g2 = ctx.createGain();
    g2.gain.value = 0.22;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.05);
    o.connect(g);
    o2.connect(g2).connect(g);
    g.connect(dest);
    o.start(t);
    o2.start(t);
    o.stop(t + 1.1);
    o2.stop(t + 1.1);
    o.onended = () => g.disconnect();
  }

  private choirString(ctx: AudioContext, dest: AudioNode, t: number, freq: number, dur: number, vol: number, dark: boolean): void {
    const o = ctx.createOscillator();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    o.type = dark ? 'sawtooth' : 'triangle';
    o.frequency.value = freq;
    f.type = 'bandpass';
    f.frequency.value = dark ? freq * 1.8 : freq * 2.2;
    f.Q.value = 1.4;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + dur * 0.32);
    g.gain.linearRampToValueAtTime(vol * 0.85, t + dur * 0.72);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.15);
    o.connect(f).connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.2);
    o.onended = () => g.disconnect();
  }

  private melodyVoice(ctx: AudioContext, dest: AudioNode, t: number, freq: number, dur: number, vol: number, regal: boolean): void {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = regal ? 'triangle' : 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.08);
    g.gain.linearRampToValueAtTime(vol * 0.7, t + dur * 0.75);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
    o.onended = () => g.disconnect();
  }

  private timpani(ctx: AudioContext, dest: AudioNode, t: number, freq: number, vol: number): void {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq * 1.18, t);
    o.frequency.exponentialRampToValueAtTime(freq, t + 0.16);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + 0.48);
    o.onended = () => g.disconnect();
  }

  private birdChirp(ctx: AudioContext, dest: AudioNode, t: number): void {
    const base = 1850 + Math.random() * 550;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(base, t);
    o.frequency.exponentialRampToValueAtTime(base * 1.24, t + 0.06);
    o.frequency.exponentialRampToValueAtTime(base * 0.94, t + 0.13);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.02, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + 0.17);
    o.onended = () => g.disconnect();
  }

  dispose(): void {
    this.disposed = true;
    this.stopLoop();
    this.visibility.abort();
    this.offSound?.();
    this.offSound = null;
    if (this.bus) {
      try {
        this.bus.disconnect();
        this.filter?.disconnect();
      } catch {
        /* already disconnected */
      }
      this.bus = null;
      this.filter = null;
    }
  }
}
