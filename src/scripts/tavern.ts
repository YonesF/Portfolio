/**
 * “The Lantern & the Crow” — an original tavern tune in D minor, 6/8.
 *
 * Performed live with WebAudio, no audio files: a plucked lute
 * (Karplus–Strong strings), a recorder carrying the melody, a drone
 * under everything, a frame drum, and a fireplace crackling in the corner.
 * This module is only downloaded the first time music is switched on.
 */

const BPM = 70; // dotted quarters per minute (6/8)
const EIGHTH = 60 / (BPM * 3);
const LOOKAHEAD = 0.18; // seconds scheduled ahead of the audio clock
const TICK_MS = 30;
const LEVEL = 0.42; // overall music level: gentle background (≈ −29 dBFS RMS)

// ── The score ─────────────────────────────────────────────────────────────

type ChordName = 'Dm' | 'C' | 'Am' | 'Bb' | 'A' | 'F' | 'Gm';
type Note = readonly [pitch: string, eighths: number];
interface Bar {
  chord: ChordName;
  melody: readonly Note[];
  /** Drum fill at the end of a phrase. */
  fill?: boolean;
}

/** Lute arpeggio per chord: one note per eighth, low root first. */
const VOICING: Record<ChordName, readonly string[]> = {
  Dm: ['D3', 'A3', 'D4', 'F4', 'D4', 'A3'],
  C: ['C3', 'G3', 'C4', 'E4', 'C4', 'G3'],
  Am: ['A2', 'E3', 'A3', 'C4', 'A3', 'E3'],
  Bb: ['Bb2', 'F3', 'Bb3', 'D4', 'Bb3', 'F3'],
  A: ['A2', 'E3', 'A3', 'C#4', 'A3', 'E3'],
  F: ['F2', 'C3', 'F3', 'A3', 'F3', 'C3'],
  Gm: ['G2', 'D3', 'G3', 'Bb3', 'G3', 'D3'],
};

const VERSE: readonly Bar[] = [
  { chord: 'Dm', melody: [['A4', 2], ['D5', 1], ['C5', 2], ['A4', 1]] },
  { chord: 'C', melody: [['G4', 2], ['A4', 1], ['G4', 1], ['E4', 1], ['C4', 1]] },
  { chord: 'Dm', melody: [['D4', 2], ['F4', 1], ['A4', 2], ['D5', 1]] },
  { chord: 'Am', melody: [['E5', 3], ['C5', 2], ['A4', 1]] },
  { chord: 'Dm', melody: [['D5', 2], ['C5', 1], ['A4', 2], ['F4', 1]] },
  { chord: 'C', melody: [['G4', 2], ['E4', 1], ['G4', 2], ['C5', 1]] },
  { chord: 'Bb', melody: [['Bb4', 2], ['A4', 1], ['G4', 2], ['F4', 1]] },
  { chord: 'A', melody: [['E4', 2], ['F4', 1], ['E4', 3]], fill: true },
];

/** The verse again, resolving home to D. */
const VERSE_HOME: readonly Bar[] = [...VERSE.slice(0, 7), { chord: 'Dm', melody: [['F4', 2], ['E4', 1], ['D4', 3]], fill: true }];

const CHORUS: readonly Bar[] = [
  { chord: 'F', melody: [['A4', 1], ['C5', 1], ['F5', 1], ['E5', 2], ['C5', 1]] },
  { chord: 'C', melody: [['D5', 1], ['E5', 1], ['D5', 1], ['C5', 2], ['G4', 1]] },
  { chord: 'Dm', melody: [['A4', 1], ['D5', 1], ['F5', 1], ['E5', 2], ['D5', 1]] },
  { chord: 'Am', melody: [['C5', 2], ['A4', 1], ['E5', 3]] },
  { chord: 'Bb', melody: [['D5', 2], ['Bb4', 1], ['F5', 2], ['D5', 1]] },
  { chord: 'F', melody: [['C5', 2], ['A4', 1], ['F4', 2], ['A4', 1]] },
  { chord: 'Gm', melody: [['G4', 1], ['Bb4', 1], ['D5', 1], ['C5', 2], ['Bb4', 1]] },
  { chord: 'A', melody: [['A4', 2], ['G4', 1], ['E4', 3]], fill: true },
];

const INTRO: readonly Bar[] = [
  { chord: 'Dm', melody: [] },
  { chord: 'Dm', melody: [] },
];
const SONG: readonly Bar[] = [...VERSE, ...VERSE_HOME, ...CHORUS, ...VERSE_HOME];

const SEMITONE: Record<string, number> = { C: -9, 'C#': -8, D: -7, Eb: -6, E: -5, F: -4, 'F#': -3, G: -2, 'G#': -1, A: 0, Bb: 1, B: 2 };

export function hz(pitch: string): number {
  const m = /^([A-G](?:#|b)?)(\d)$/.exec(pitch);
  if (!m || !(m[1] in SEMITONE)) throw new Error(`Unknown pitch ${pitch}`);
  return 440 * 2 ** ((SEMITONE[m[1]] + (Number(m[2]) - 4) * 12) / 12);
}

/** One eighth-note slot of the arrangement. */
interface Step {
  lute: number;
  luteVel: number;
  melody?: { freq: number; eighths: number };
  drum?: number;
  tap?: number;
}

function arrange(bars: readonly Bar[], drums: boolean): Step[] {
  const steps: Step[] = [];
  for (const bar of bars) {
    const start = steps.length;
    VOICING[bar.chord].forEach((pitch, i) => {
      steps.push({ lute: hz(pitch), luteVel: i === 0 ? 0.42 : i === 3 ? 0.34 : 0.26 });
    });
    let at = start;
    for (const [pitch, eighths] of bar.melody) {
      steps[at].melody = { freq: hz(pitch), eighths };
      at += eighths;
    }
    if (drums) {
      // 6/8 frame drum: strong on 1, lighter on 4, ghost taps between.
      steps[start].drum = 1;
      steps[start + 2].tap = 0.35;
      steps[start + 3].drum = 0.55;
      steps[start + 5].tap = bar.fill ? 0 : 0.45;
      if (bar.fill) {
        steps[start + 4].tap = 0.5;
        steps[start + 5].drum = 0.7;
      }
    }
  }
  return steps;
}

// ── The band ──────────────────────────────────────────────────────────────

export class TavernBand {
  private ctx: BaseAudioContext;
  private fade: GainNode;
  private mix: GainNode;
  private luteBus: GainNode;
  private fluteBus: GainNode;
  private drumBus: GainNode;
  private noise: AudioBuffer;
  private strings = new Map<number, AudioBuffer>();
  private intro = arrange(INTRO, false);
  private loop = arrange(SONG, true);
  private introLeft = this.intro.length;
  private pos = 0;
  private next = 0;
  private timer = 0;
  private stopTimer = 0;
  private running = false;
  private held: Array<{ stop: (when: number) => void }> = [];

  constructor(ctx: BaseAudioContext, out: AudioNode) {
    this.ctx = ctx;

    // Shared white noise for breath, drum skin and fire.
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const n = this.noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;

    // mix ─┬─────────────────────┐
    //      └─ send → reverb ──────┴→ fade → limiter → out
    this.fade = ctx.createGain();
    this.fade.gain.value = 0;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.knee.value = 8;
    limiter.ratio.value = 4;
    limiter.attack.value = 0.008;
    limiter.release.value = 0.25;
    this.fade.connect(limiter).connect(out);

    this.mix = ctx.createGain();
    this.mix.connect(this.fade);
    const send = ctx.createGain();
    send.gain.value = 0.3;
    const reverb = ctx.createConvolver();
    reverb.buffer = this.room();
    this.mix.connect(send).connect(reverb).connect(this.fade);

    // Lute: warm body resonance, softened top, a little left of centre.
    this.luteBus = ctx.createGain();
    const body = ctx.createBiquadFilter();
    body.type = 'peaking';
    body.frequency.value = 230;
    body.Q.value = 1.1;
    body.gain.value = 4;
    const soften = ctx.createBiquadFilter();
    soften.type = 'highshelf';
    soften.frequency.value = 3800;
    soften.gain.value = -7;
    this.luteBus.connect(body).connect(soften).connect(this.pan(-0.22)).connect(this.mix);

    // Recorder: gentle low-pass, a little right of centre.
    this.fluteBus = ctx.createGain();
    const air = ctx.createBiquadFilter();
    air.type = 'lowpass';
    air.frequency.value = 3600;
    this.fluteBus.connect(air).connect(this.pan(0.18)).connect(this.mix);

    this.drumBus = ctx.createGain();
    this.drumBus.gain.value = 0.85;
    this.drumBus.connect(this.mix);
  }

  get isRunning(): boolean {
    return this.running;
  }

  /**
   * Fades in to `share` of the full level, or — when already playing —
   * glides to it (used to play softer while the hero is off screen).
   */
  play(share = 1): void {
    const now = this.ctx.currentTime;
    window.clearTimeout(this.stopTimer);
    const g = this.fade.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(LEVEL * Math.min(1, Math.max(0, share)), now + (this.running ? 1.2 : 2.2));
    if (this.running) return;
    this.running = true;
    this.next = now + 0.1;
    this.startDrone(now);
    this.startHearth(now);
    if (typeof window !== 'undefined' && !(this.ctx instanceof OfflineAudioContext)) {
      this.timer = window.setInterval(() => this.scheduleUntil(this.ctx.currentTime + LOOKAHEAD), TICK_MS);
    }
    this.scheduleUntil(now + LOOKAHEAD);
  }

  /** Fades out, then stops scheduling until play() is called again. */
  stop(): void {
    if (!this.running) return;
    const now = this.ctx.currentTime;
    const g = this.fade.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0, now + 1.1);
    window.clearTimeout(this.stopTimer);
    this.stopTimer = window.setTimeout(() => this.halt(), 1250);
  }

  private halt(): void {
    window.clearInterval(this.timer);
    const when = this.ctx.currentTime + 0.05;
    this.held.forEach((h) => h.stop(when));
    this.held = [];
    this.running = false;
    // Resume on the next bar line so the phrase stays musical.
    this.pos = Math.ceil(this.pos / 6) * 6;
  }

  /** Schedules every eighth that starts before `until` (audio-clock seconds). */
  scheduleUntil(until: number): void {
    while (this.next < until) {
      const step = this.introLeft > 0 ? this.intro[this.intro.length - this.introLeft--] : this.loop[this.pos++ % this.loop.length];
      this.perform(step, this.next);
      this.next += EIGHTH;
    }
    // The fire pops on its own clock, independent of the beat.
    if (Math.random() < 0.14) this.crackle(this.ctx.currentTime + 0.05 + Math.random() * 0.1);
  }

  private perform(s: Step, t: number): void {
    const human = () => (Math.random() - 0.5) * 0.014;
    this.lute(t + human(), s.lute, s.luteVel * (0.9 + Math.random() * 0.2));
    if (s.melody) this.recorder(t + human() * 0.5, s.melody.freq, s.melody.eighths * EIGHTH, 0.15);
    if (s.drum) this.drum(t, s.drum);
    if (s.tap) this.tap(t, s.tap);
  }

  // ── Instruments ──────────────────────────────────────────────────────
  private pan(value: number): AudioNode {
    // StereoPannerNode is missing in some older WebKit builds; fall back to centre.
    const ctx = this.ctx as BaseAudioContext & { createStereoPanner?: () => StereoPannerNode };
    if (typeof ctx.createStereoPanner !== 'function') return this.ctx.createGain();
    const p = ctx.createStereoPanner();
    p.pan.value = value;
    return p;
  }

  /** Karplus–Strong plucked string, rendered once per delay length and cached. */
  private string(freq: number): { buffer: AudioBuffer; rate: number } {
    const sr = this.ctx.sampleRate;
    const period = Math.max(2, Math.round(sr / freq));
    let buffer = this.strings.get(period);
    if (!buffer) {
      const len = Math.floor(sr * 1.7);
      buffer = this.ctx.createBuffer(1, len, sr);
      const d = buffer.getChannelData(0);
      // A soft thumb pluck: low-passed noise, not a bright pick.
      let lp = 0;
      for (let i = 0; i < period; i++) {
        lp += 0.55 * (Math.random() * 2 - 1 - lp);
        d[i] = lp * 0.9;
      }
      // Loss tuned so every string rings for ~1.5 s, low or high.
      const loss = Math.pow(0.001, 1 / ((sr / period) * 1.5));
      d[period] = loss * 0.5 * d[0];
      for (let i = period + 1; i < len; i++) d[i] = loss * 0.5 * (d[i - period] + d[i - period - 1]);
      for (let i = len - 960; i < len; i++) d[i] *= (len - i) / 960;
      this.strings.set(period, buffer);
    }
    // The averaging filter adds half a sample of delay; correct the pitch exactly.
    return { buffer, rate: (freq * (period + 0.5)) / sr };
  }

  private lute(t: number, freq: number, vel: number): void {
    const { buffer, rate } = this.string(freq);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = vel;
    src.connect(g).connect(this.luteBus);
    src.onended = () => g.disconnect();
    src.start(Math.max(t, this.ctx.currentTime));
  }

  private recorder(t: number, freq: number, dur: number, vel: number): void {
    const ctx = this.ctx;
    t = Math.max(t, ctx.currentTime);
    const end = t + dur;
    const tone = ctx.createOscillator();
    tone.type = 'sine';
    tone.frequency.value = freq;
    const edge = ctx.createOscillator();
    edge.type = 'triangle';
    edge.frequency.value = freq * 2;
    const edgeGain = ctx.createGain();
    edgeGain.gain.value = 0.1;
    // Vibrato blooms after the attack, like a player settling into the note.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.2;
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(freq * 0.0065, t + Math.min(0.4, dur * 0.7));
    lfo.connect(depth);
    depth.connect(tone.frequency);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(vel, t + 0.045);
    env.gain.linearRampToValueAtTime(vel * 0.78, t + 0.2);
    env.gain.setValueAtTime(vel * 0.78, Math.max(t + 0.2, end - 0.06));
    env.gain.linearRampToValueAtTime(0, end + 0.03);
    tone.connect(env);
    edge.connect(edgeGain).connect(env);
    env.connect(this.fluteBus);
    for (const o of [tone, edge, lfo]) {
      o.start(t);
      o.stop(end + 0.05);
    }
    tone.onended = () => env.disconnect();
    // The breathy “chiff” at the start of each note.
    this.burst(t, 0.07, 0.035 * (vel / 0.15), 'bandpass', freq * 1.5, this.fluteBus, 2);
  }

  private drum(t: number, strength: number): void {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(112, t);
    o.frequency.exponentialRampToValueAtTime(52, t + 0.22);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.55 * strength, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    o.connect(g).connect(this.drumBus);
    o.start(t);
    o.stop(t + 0.45);
    o.onended = () => g.disconnect();
    this.burst(t, 0.06, 0.1 * strength, 'lowpass', 1100, this.drumBus);
  }

  private tap(t: number, strength: number): void {
    this.burst(t, 0.045, 0.08 * strength, 'bandpass', 2300, this.drumBus, 1.4);
  }

  private crackle(t: number): void {
    const loud = Math.random();
    this.burst(t, 0.008 + Math.random() * 0.02, 0.02 + loud * 0.05, 'highpass', 1800 + Math.random() * 2400, this.fade);
    if (loud > 0.75) this.burst(t + 0.03 + Math.random() * 0.05, 0.012, 0.03, 'highpass', 2600, this.fade);
  }

  private burst(t: number, dur: number, vol: number, type: BiquadFilterType, freq: number, dest: AudioNode, q = 0.7): void {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(dest);
    src.onended = () => g.disconnect();
    src.start(t, Math.random() * 0.8);
    src.stop(t + dur + 0.02);
  }

  /** A hurdy-gurdy style drone on D and A that breathes slowly. */
  private startDrone(t: number): void {
    const ctx = this.ctx;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    filter.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.045, t + 3);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.11;
    const sweep = ctx.createGain();
    sweep.gain.value = 140;
    lfo.connect(sweep).connect(filter.frequency);
    const voices = (['D2', 'A2', 'D3'] as const).map((p, i) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = hz(p);
      o.detune.value = (i - 1) * 4;
      const og = ctx.createGain();
      og.gain.value = [0.5, 0.34, 0.16][i];
      o.connect(og).connect(filter);
      o.start(t);
      return o;
    });
    filter.connect(g).connect(this.fade);
    lfo.start(t);
    this.held.push({
      stop: (when) => {
        voices.forEach((o) => o.stop(when));
        lfo.stop(when);
        window.setTimeout(() => g.disconnect(), 200);
      },
    });
  }

  /** Low rumble of a hearth fire, under the crackles. */
  private startHearth(t: number): void {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 170;
    const g = ctx.createGain();
    g.gain.value = 0.05;
    src.connect(f).connect(g).connect(this.fade);
    src.start(t);
    this.held.push({
      stop: (when) => {
        src.stop(when);
        window.setTimeout(() => g.disconnect(), 200);
      },
    });
  }

  /** A small stone room: decaying, darkened noise as an impulse response. */
  private room(): AudioBuffer {
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * 2.1);
    const ir = this.ctx.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        lp += 0.32 * (Math.random() * 2 - 1 - lp);
        d[i] = lp * Math.pow(1 - i / len, 3.4);
      }
    }
    return ir;
  }
}
