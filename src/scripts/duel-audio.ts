/**
 * Real recorded steel sword SFX (CC0 public domain clips in public/audio/)
 * combined with cushioned procedural explosion & ember sound design.
 * Sound is ON by default (unless explicitly muted) and gently mastered so
 * steel rings clearly without ever being loud.
 */
import { store } from './storage.ts';

const MASTER_LEVEL = 0.28; // Soft, comfortable listening level

const CLASH_FILES = ['clash-1.mp3', 'clash-2.mp3', 'clash-3.mp3', 'clash-4.mp3'] as const;
const SLASH_FILES = ['slash-1.mp3', 'slash-2.mp3'] as const;

export interface DuelAudio {
  /** Try unlocking WebAudio (call inside user gestures when browser suspends autoplay). */
  unlock: () => boolean;
  /** True when the WebAudio context is actively running and unmuted. */
  isActive: () => boolean;
  /** True when the user has not explicitly muted sound. */
  isAllowed: () => boolean;
  /** Toggle mute state cleanly (persisted in localStorage). */
  toggleMute: () => boolean;
  playDash: () => void;
  playSlash: (tint: 'gold' | 'violet') => void;
  playClash: (power: number, tint: 'gold' | 'violet' | 'grand') => void;
  playExplosion: () => void;
  /** Smoothly fade out and release the audio context when the loader exits. */
  fadeOutAndClose: (ms?: number) => void;
}

export function createDuelAudio(audioBase: string, onStateChange?: () => void): DuelAudio {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noiseBuf: AudioBuffer | null = null;
  const clashBufs: Array<AudioBuffer | null> = CLASH_FILES.map(() => null);
  const slashBufs: Array<AudioBuffer | null> = SLASH_FILES.map(() => null);

  // On by default — only muted if the visitor explicitly switched sound off
  let muted = store.get('sound') === 'off';
  let closed = false;
  let buffersLoading = false;
  let clashIdx = 0;
  let slashIdx = 0;

  const base = audioBase.endsWith('/') ? audioBase : `${audioBase}/`;

  const loadSample = async (c: AudioContext, file: string): Promise<AudioBuffer | null> => {
    try {
      const res = await fetch(`${base}${file}`);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      if (closed) return null;
      return await c.decodeAudioData(arr);
    } catch {
      return null;
    }
  };

  const preloadSamples = (c: AudioContext) => {
    if (buffersLoading) return;
    buffersLoading = true;
    CLASH_FILES.forEach((f, i) => {
      void loadSample(c, f).then((buf) => {
        clashBufs[i] = buf;
      });
    });
    SLASH_FILES.forEach((f, i) => {
      void loadSample(c, f).then((buf) => {
        slashBufs[i] = buf;
      });
    });
  };

  const ensure = (): boolean => {
    if (closed || muted) return false;
    if (ctx) {
      if (ctx.state === 'suspended') {
        void ctx.resume().then(() => onStateChange?.()).catch(() => {});
      }
      return ctx.state === 'running';
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
      ctx.addEventListener('statechange', () => onStateChange?.());

      // Soft master gain -> gentle dynamics compressor -> speakers (never clips or blasts)
      master = ctx.createGain();
      master.gain.value = MASTER_LEVEL;

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.003;
      comp.release.value = 0.14;

      master.connect(comp);
      comp.connect(ctx.destination);

      // Shared 1.5s noise buffer for subtle footstep gravel & explosion fire roar
      const len = Math.floor(ctx.sampleRate * 1.5);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

      // Start fetching & decoding the 6 real steel MP3s right away (~61 KB total)
      preloadSamples(ctx);

      if (ctx.state === 'suspended') {
        void ctx.resume().then(() => onStateChange?.()).catch(() => {});
      }
      return ctx.state === 'running';
    } catch {
      return false;
    }
  };

  const canPlay = (): boolean => !closed && !muted && ctx !== null && master !== null && ctx.state === 'running';

  const playBuffer = (buf: AudioBuffer | null, vol: number, rate = 1, when = 0): void => {
    if (!buf || !ctx || !master) return;
    const t = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.setValueAtTime(rate, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    src.connect(g).connect(master);
    src.start(t);
  };

  const tone = (
    freq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    when = 0,
    slideTo?: number,
    attack = 0.006,
  ): void => {
    if (!ctx || !master) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  };

  const noise = (
    dur: number,
    vol: number,
    filterType: BiquadFilterType,
    freq: number,
    when = 0,
    freqTo?: number,
    q = 1.0,
    attack = 0.005,
  ): void => {
    if (!ctx || !master || !noiseBuf) return;
    const t = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.Q.value = q;
    f.frequency.setValueAtTime(Math.max(40, freq), t);
    if (freqTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, freqTo), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(master);
    src.start(t, Math.random() * 0.6);
    src.stop(t + dur + 0.03);
  };

  const pickLoaded = (list: Array<AudioBuffer | null>, idx: number): AudioBuffer | null => {
    for (let k = 0; k < list.length; k++) {
      const b = list[(idx + k) % list.length];
      if (b) return b;
    }
    return null;
  };

  // Start immediately when allowed (on by default)
  if (!muted) ensure();

  // If browser autoplay policy suspends WebAudio on initial cold navigation,
  // auto-unlock cleanly on the very first pointer or key gesture anywhere.
  const onAnyGesture = () => {
    if (closed || muted) return;
    if (ensure()) {
      window.removeEventListener('pointerdown', onAnyGesture, true);
      window.removeEventListener('keydown', onAnyGesture, true);
    }
  };
  if (!muted && !canPlay()) {
    window.addEventListener('pointerdown', onAnyGesture, true);
    window.addEventListener('keydown', onAnyGesture, true);
  }

  return {
    unlock: () => {
      if (muted || closed) return false;
      return ensure();
    },

    isActive: () => canPlay(),

    isAllowed: () => !muted,

    toggleMute: () => {
      muted = !muted;
      store.set('sound', muted ? 'off' : 'on');
      if (muted) {
        if (master && ctx) {
          master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.02);
        }
      } else {
        ensure();
        if (master && ctx) {
          master.gain.setTargetAtTime(MASTER_LEVEL, ctx.currentTime, 0.02);
        }
      }
      onStateChange?.();
      return !muted;
    },

    playDash: () => {
      if (!canPlay()) return;
      noise(0.08, 0.12, 'bandpass', 620, 0, 260, 1.4);
    },

    playSlash: (tint) => {
      if (!canPlay()) return;
      const buf = pickLoaded(slashBufs, slashIdx++);
      if (buf) {
        const rate = tint === 'violet' ? 1.07 : 0.94;
        playBuffer(buf, 0.58, rate);
      } else {
        noise(0.12, 0.16, 'bandpass', tint === 'violet' ? 2400 : 1800, 0, 700, 2.2);
      }
    },

    playClash: (power, tint) => {
      if (!canPlay()) return;
      const isGrand = tint === 'grand' || power > 1.25;
      const idx = clashIdx++;
      const primary = pickLoaded(clashBufs, idx);
      const rateShift = [1.0, 1.06, 0.94, 1.09, 0.97, 0.91][idx % 6];

      if (primary) {
        if (isGrand) {
          // Climactic mid-air X-clash: heavy low greatsword impact + bright high steel parry ring!
          const secondary = pickLoaded(clashBufs, idx + 2);
          playBuffer(primary, 0.88, 0.9, 0);
          playBuffer(secondary, 0.65, 1.08, 0.018);
          tone(360, 0.22, 'triangle', 0.08, 0.02, 720, 0.05);
        } else {
          const baseRate = (tint === 'violet' ? 1.04 : 0.97) * rateShift;
          const vol = Math.min(0.82, 0.62 + power * 0.14);
          playBuffer(primary, vol, baseRate);
        }
      }
    },

    playExplosion: () => {
      if (!canPlay()) return;
      // 1. Deep, cushioned cinematic sub-bass detonation
      tone(120, 0.9, 'sine', 0.36, 0, 30, 0.012);
      tone(82, 0.68, 'triangle', 0.14, 0, 24, 0.015);

      // 2. Heavy pitched-down steel resonance shockwave right at blast origin
      const shockBlade = pickLoaded(clashBufs, 0);
      if (shockBlade) playBuffer(shockBlade, 0.35, 0.58, 0);

      // 3. Layered dark-fantasy fire-wave roar sweeping outward
      noise(1.3, 0.28, 'lowpass', 2100, 0, 200, 0.7, 0.014);
      noise(0.95, 0.15, 'bandpass', 950, 0.03, 240, 1.3, 0.02);

      // 4. Soft golden/mystic reveal shimmer as the cathedral emerges through the flames
      tone(392, 1.0, 'sine', 0.035, 0.16, 396, 0.2);
      tone(587.3, 1.1, 'sine', 0.028, 0.22, 592, 0.24);
      tone(784, 1.2, 'triangle', 0.02, 0.28, 788, 0.26);

      // 5. Delicate crackling embers lingering as the smoke clears
      const emberTimes = [0.3, 0.48, 0.66, 0.86, 1.06, 1.26];
      for (const dt of emberTimes) {
        noise(0.028, 0.045, 'bandpass', 3200 + Math.random() * 2400, dt, 1800, 3.5, 0.003);
      }
    },

    fadeOutAndClose: (ms = 220) => {
      if (closed) return;
      closed = true;
      window.removeEventListener('pointerdown', onAnyGesture, true);
      window.removeEventListener('keydown', onAnyGesture, true);
      if (!ctx || !master) return;
      const c = ctx;
      const sec = Math.max(0.05, ms / 1000);
      try {
        master.gain.cancelScheduledValues(c.currentTime);
        master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), c.currentTime);
        master.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + sec);
      } catch {
        // Ignore if context already closed
      }
      window.setTimeout(() => {
        void c.close().catch(() => {});
      }, ms + 60);
      ctx = null;
      master = null;
      noiseBuf = null;
    },
  };
}
