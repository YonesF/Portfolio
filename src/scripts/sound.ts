/**
 * Procedural sound. No audio files: every effect is synthesised with
 * WebAudio on first use. On by default; muting persists in localStorage
 * and is shared with Adventure Mode.
 */
import { store } from './storage.ts';

export type Sfx =
  | 'blip'
  | 'select'
  | 'open'
  | 'close'
  | 'achievement'
  | 'fire'
  | 'step'
  | 'jump'
  | 'land'
  | 'door'
  | 'talk'
  | 'chest';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let ambient: { stop: () => void } | null = null;
let ambientWanted = false;
const listeners = new Set<(on: boolean) => void>();

export function soundEnabled(): boolean {
  return store.get('sound') !== 'off';
}

function ensure(): AudioContext | null {
  if (ctx) return ctx;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.6;
  master.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

/** The shared audio graph for music (created on first use). */
export function audioGraph(): { ctx: AudioContext; output: AudioNode } | null {
  const c = ensure();
  return c && master ? { ctx: c, output: master } : null;
}

export function setSound(on: boolean): void {
  store.set('sound', on ? 'on' : 'off');
  if (on) {
    ensure();
    void ctx?.resume();
    if (ambientWanted) startAmbient();
  } else {
    stopAmbient(false);
    void ctx?.suspend();
  }
  listeners.forEach((fn) => fn(on));
}

/** Unlock the shared site AudioContext inside a user gesture when sound is enabled. */
export function unlockSound(): void {
  if (!soundEnabled()) return;
  const c = ensure();
  if (c && c.state === 'suspended') {
    void c.resume().catch(() => {});
  }
}

export function onSoundChange(fn: (on: boolean) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, when = 0, slideTo?: number): void {
  if (!ctx || !master) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(dur: number, vol: number, filter: BiquadFilterType, freq: number, when = 0, freqTo?: number): void {
  if (!ctx || !master || !noiseBuf) return;
  const t = ctx.currentTime + when;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.playbackRate.value = 0.5 + Math.random();
  const f = ctx.createBiquadFilter();
  f.type = filter;
  f.frequency.setValueAtTime(freq, t);
  if (freqTo) f.frequency.exponentialRampToValueAtTime(freqTo, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
}

export function sfx(name: Sfx): void {
  if (!soundEnabled() || !ensure()) return;
  if (ctx?.state === 'suspended') void ctx.resume();
  switch (name) {
    case 'blip':
      tone(660, 0.06, 'square', 0.04, 0, 880);
      break;
    case 'select':
      tone(520, 0.08, 'triangle', 0.08);
      tone(780, 0.06, 'triangle', 0.05, 0.04);
      break;
    case 'open':
      [392, 523, 659].forEach((f, i) => tone(f, 0.12, 'triangle', 0.07, i * 0.06));
      break;
    case 'close':
      [523, 392].forEach((f, i) => tone(f, 0.1, 'triangle', 0.06, i * 0.05));
      break;
    case 'achievement':
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.28, 'square', 0.035, i * 0.09));
      [523, 659, 784, 1046].forEach((f, i) => tone(f * 2, 0.2, 'triangle', 0.03, i * 0.09 + 0.02));
      break;
    case 'fire':
      noise(0.6, 0.18, 'lowpass', 1400, 0, 300);
      for (let i = 0; i < 6; i++) noise(0.03, 0.12, 'highpass', 2500, 0.05 + Math.random() * 0.5);
      break;
    case 'step':
      noise(0.05, 0.05, 'lowpass', 700);
      break;
    case 'jump':
      tone(280, 0.14, 'square', 0.03, 0, 560);
      break;
    case 'land':
      noise(0.08, 0.08, 'lowpass', 420);
      break;
    case 'door':
      noise(0.4, 0.12, 'bandpass', 380, 0, 140);
      tone(110, 0.3, 'sawtooth', 0.015, 0.05, 90);
      break;
    case 'talk':
      tone(200 + Math.random() * 140, 0.035, 'square', 0.02);
      break;
    case 'chest':
      noise(0.25, 0.1, 'bandpass', 600, 0, 200);
      [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.18, 'triangle', 0.05, 0.18 + i * 0.07));
      break;
  }
}

/** Wind under everything, with crackles: only while Adventure Mode is open. */
export function wantAmbient(on: boolean): void {
  ambientWanted = on;
  if (on && soundEnabled()) startAmbient();
  else stopAmbient(true);
}

function startAmbient(): void {
  if (ambient || !ensure() || !ctx || !master || !noiseBuf) return;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 380;
  const g = ctx.createGain();
  g.gain.value = 0.0001;
  g.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 2);
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.frequency.value = 0.08;
  lfoGain.gain.value = 160;
  lfo.connect(lfoGain).connect(f.frequency);
  src.connect(f).connect(g).connect(master);
  src.start();
  lfo.start();
  const c = ctx;
  ambient = {
    stop: () => {
      g.gain.cancelScheduledValues(c.currentTime);
      g.gain.setValueAtTime(g.gain.value, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.4);
      src.stop(c.currentTime + 0.45);
      lfo.stop(c.currentTime + 0.45);
    },
  };
}

function stopAmbient(clearWanted: boolean): void {
  ambient?.stop();
  ambient = null;
  if (clearWanted) ambientWanted = false;
}

/** Wires every [data-sound-toggle] button on the page. */
export function initSoundToggles(root: ParentNode = document): void {
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-sound-toggle]')];
  const paint = (on: boolean) =>
    buttons.forEach((b) => {
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', `Sound: ${on ? 'on' : 'off'}`);
      b.title = `Sound: ${on ? 'on' : 'off'}`;
    });
  paint(soundEnabled());
  onSoundChange(paint);
  buttons.forEach((b) =>
    b.addEventListener('click', () => {
      const on = !soundEnabled();
      setSound(on);
      if (on) sfx('select');
    }),
  );
}
