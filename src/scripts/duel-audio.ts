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
  /** Try unlocking WebAudio (call synchronously inside user gestures). */
  unlock: () => Promise<boolean>;
  /** Resolve true if WebAudio is actively running (or resumes within timeoutMs), false if autoplay-blocked. */
  probeAutoplay: (timeoutMs?: number) => Promise<boolean>;
  /** True when the WebAudio context is actively running and unmuted. */
  isActive: () => boolean;
  /** True when the user has not explicitly muted sound. */
  isAllowed: () => boolean;
  /** Toggle mute state cleanly (persisted in localStorage). */
  toggleMute: () => boolean;
  /** Subtle metallic blade-draw cue played when entering the duel from the standoff gate. */
  playUnsheathe: () => void;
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
  const rawClash: Array<ArrayBuffer | null> = CLASH_FILES.map(() => null);
  const rawSlash: Array<ArrayBuffer | null> = SLASH_FILES.map(() => null);

  // On by default — only muted if the visitor explicitly switched sound off
  let muted = store.get('sound') === 'off';
  let closed = false;
  let fetchingStarted = false;
  let clashIdx = 0;
  let slashIdx = 0;

  const base = audioBase.endsWith('/') ? audioBase : `${audioBase}/`;

  const decodeInto = async (
    c: AudioContext,
    raw: ArrayBuffer,
    target: Array<AudioBuffer | null>,
    index: number,
  ): Promise<void> => {
    if (closed || target[index]) return;
    try {
      // Slice a copy because decodeAudioData detaches the passed ArrayBuffer
      const decoded = await c.decodeAudioData(raw.slice(0));
      if (!closed) target[index] = decoded;
    } catch {
      // Some Safari builds refuse decodeAudioData while suspended; retry after unlock
    }
  };

  const retryPendingDecodes = () => {
    if (!ctx || closed) return;
    const c = ctx;
    rawClash.forEach((raw, i) => {
      if (raw && !clashBufs[i]) void decodeInto(c, raw, clashBufs, i);
    });
    rawSlash.forEach((raw, i) => {
      if (raw && !slashBufs[i]) void decodeInto(c, raw, slashBufs, i);
    });
  };

  const preloadSamples = () => {
    if (fetchingStarted) {
      retryPendingDecodes();
      return;
    }
    fetchingStarted = true;
    const fetchOne = async (
      file: string,
      rawStore: Array<ArrayBuffer | null>,
      bufStore: Array<AudioBuffer | null>,
      idx: number,
    ) => {
      try {
        const res = await fetch(`${base}${file}`);
        if (!res.ok || closed) return;
        const arr = await res.arrayBuffer();
        if (closed) return;
        rawStore[idx] = arr;
        if (ctx) void decodeInto(ctx, arr, bufStore, idx);
      } catch {
        // Ignore network errors — procedural fallback still handles playback
      }
    };
    CLASH_FILES.forEach((f, i) => void fetchOne(f, rawClash, clashBufs, i));
    SLASH_FILES.forEach((f, i) => void fetchOne(f, rawSlash, slashBufs, i));
  };

  const ensureContext = (): AudioContext | null => {
    if (closed || muted) return null;
    if (ctx) {
      preloadSamples();
      return ctx;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      ctx.addEventListener('statechange', () => {
        if (ctx?.state === 'running') retryPendingDecodes();
        onStateChange?.();
      });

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
      preloadSamples();
      return ctx;
    } catch {
      return null;
    }
  };

  const unlockNow = async (): Promise<boolean> => {
    const c = ensureContext();
    if (!c) return false;
    if (c.state === 'suspended') {
      try {
        await c.resume();
      } catch {
        // Autoplay still blocked until a user gesture occurs
      }
    }
    if (c.state === 'running') {
      retryPendingDecodes();
      onStateChange?.();
      return true;
    }
    return false;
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

  // Start context + preload the 6 MP3 files immediately when allowed (on by default)
  if (!muted) ensureContext();

  // If browser autoplay policy suspends WebAudio on initial cold navigation,
  // auto-unlock cleanly on the very first pointer, touch, click, or key gesture anywhere.
  const removeGestureListeners = () => {
    window.removeEventListener('pointerdown', onAnyGesture, true);
    window.removeEventListener('touchstart', onAnyGesture, true);
    window.removeEventListener('click', onAnyGesture, true);
    window.removeEventListener('keydown', onAnyGesture, true);
  };
  const onAnyGesture = () => {
    if (closed || muted) return;
    void unlockNow().then((ok) => {
      if (ok) removeGestureListeners();
    });
  };
  if (!muted && !canPlay()) {
    window.addEventListener('pointerdown', onAnyGesture, true);
    window.addEventListener('touchstart', onAnyGesture, true);
    window.addEventListener('click', onAnyGesture, true);
    window.addEventListener('keydown', onAnyGesture, true);
  }

  return {
    unlock: () => {
      if (muted || closed) return Promise.resolve(false);
      return unlockNow();
    },

    probeAutoplay: (timeoutMs = 110) => {
      if (closed || muted) return Promise.resolve(true);
      const c = ensureContext();
      if (!c) return Promise.resolve(true);
      if (c.state === 'running') return Promise.resolve(true);

      return new Promise<boolean>((resolve) => {
        let settled = false;
        const done = (ok: boolean) => {
          if (settled) return;
          settled = true;
          c.removeEventListener('statechange', onState);
          window.clearTimeout(timer);
          if (ok) {
            retryPendingDecodes();
            removeGestureListeners();
            onStateChange?.();
          }
          resolve(ok);
        };
        const onState = () => {
          if (c.state === 'running') done(true);
        };
        c.addEventListener('statechange', onState);
        const timer = window.setTimeout(() => done(c.state === 'running'), timeoutMs);
        void c.resume().then(() => {
          if (c.state === 'running') done(true);
        }).catch(() => done(false));
      });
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
        void unlockNow();
        if (master && ctx) {
          master.gain.setTargetAtTime(MASTER_LEVEL, ctx.currentTime, 0.02);
        }
      }
      onStateChange?.();
      return !muted;
    },

    playUnsheathe: () => {
      if (!canPlay()) return;
      const buf = pickLoaded(slashBufs, 1);
      if (buf) {
        playBuffer(buf, 0.34, 1.24, 0);
      } else {
        noise(0.14, 0.14, 'bandpass', 3200, 0, 5200, 3.2, 0.008);
      }
      tone(1980, 0.14, 'sine', 0.032, 0.01, 2640, 0.008);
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
      } else {
        // Fallback metallic spark if MP3 is still streaming on a very slow connection
        noise(0.16, 0.24, 'bandpass', isGrand ? 3600 : 2900, 0, 1800, 4.0, 0.002);
        tone(isGrand ? 2480 : 2120, 0.26, 'sine', 0.07, 0.002, isGrand ? 2360 : 2040, 0.002);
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
      removeGestureListeners();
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
