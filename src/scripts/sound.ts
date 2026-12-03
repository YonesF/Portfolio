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
  | 'chest'
  // Adventure Mode combat
  | 'swing'
  | 'hit'
  | 'hurt'
  | 'dash'
  | 'die'
  | 'soul'
  | 'heal'
  | 'shrine'
  | 'crumble'
  | 'spikes'
  | 'rattle'
  | 'bones'
  | 'caw'
  | 'thud'
  | 'slam'
  | 'roar'
  | 'relic'
  | 'gate'
  | 'break'
  | 'blade'
  // Realm II — Aurelheim
  | 'portal'
  | 'portalEnter'
  | 'metal'
  | 'clang'
  | 'bow'
  | 'arrow'
  | 'chime'
  | 'lightCast'
  | 'aldricPhase'
  | 'plate';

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
    // ── Adventure Mode combat ──
    case 'swing':
      // A blade cutting air: a fast high-to-low swish.
      noise(0.12, 0.09, 'bandpass', 3200, 0, 900);
      break;
    case 'hit':
      noise(0.09, 0.16, 'lowpass', 1600, 0, 300);
      tone(150, 0.1, 'square', 0.05, 0, 70);
      noise(0.03, 0.08, 'highpass', 3000, 0.01);
      break;
    case 'hurt':
      tone(220, 0.22, 'sawtooth', 0.06, 0, 90);
      noise(0.16, 0.12, 'lowpass', 900, 0, 200);
      break;
    case 'dash':
      noise(0.18, 0.08, 'bandpass', 1200, 0, 4000);
      break;
    case 'die':
      [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.05, i * 0.16));
      noise(0.8, 0.06, 'lowpass', 600, 0.1, 120);
      break;
    case 'soul':
      tone(880 + Math.random() * 220, 0.09, 'sine', 0.035, 0, 1320);
      break;
    case 'heal':
      [523, 659, 784].forEach((f) => tone(f, 0.5, 'sine', 0.035));
      tone(1046, 0.4, 'triangle', 0.02, 0.12);
      break;
    case 'shrine':
      noise(0.5, 0.12, 'lowpass', 1600, 0, 400);
      [262, 330, 392, 523].forEach((f, i) => tone(f, 0.7, 'sine', 0.035, 0.1 + i * 0.12));
      break;
    case 'crumble':
      noise(0.45, 0.13, 'lowpass', 500, 0, 90);
      for (let i = 0; i < 4; i++) noise(0.04, 0.06, 'bandpass', 900, 0.05 + Math.random() * 0.3);
      break;
    case 'spikes':
      noise(0.07, 0.1, 'highpass', 2400);
      tone(620, 0.08, 'square', 0.02, 0, 300);
      break;
    case 'rattle':
      for (let i = 0; i < 6; i++) noise(0.025, 0.07, 'bandpass', 1800 + Math.random() * 1200, i * 0.045);
      break;
    case 'bones':
      for (let i = 0; i < 9; i++) noise(0.03, 0.08, 'bandpass', 1200 + Math.random() * 1600, i * 0.035);
      noise(0.2, 0.08, 'lowpass', 500, 0.05);
      break;
    case 'caw':
      tone(760, 0.12, 'sawtooth', 0.03, 0, 420);
      tone(700, 0.14, 'sawtooth', 0.025, 0.15, 380);
      break;
    case 'thud':
      tone(70, 0.18, 'sine', 0.12, 0, 40);
      noise(0.1, 0.06, 'lowpass', 300);
      break;
    case 'slam':
      tone(90, 0.5, 'sine', 0.2, 0, 32);
      noise(0.5, 0.2, 'lowpass', 700, 0, 60);
      break;
    case 'roar':
      tone(82, 0.7, 'sawtooth', 0.045, 0, 61);
      tone(123, 0.6, 'sawtooth', 0.025, 0.05, 92);
      noise(0.6, 0.05, 'bandpass', 400, 0, 200);
      break;
    case 'relic':
      [659, 784, 988, 1318, 1568].forEach((f, i) => tone(f, 0.35, 'triangle', 0.045, i * 0.08));
      [1318, 1568].forEach((f, i) => tone(f, 0.6, 'sine', 0.03, 0.45 + i * 0.1));
      break;
    case 'gate':
      noise(0.9, 0.12, 'bandpass', 300, 0, 120);
      for (let i = 0; i < 8; i++) noise(0.03, 0.05, 'highpass', 2000, i * 0.1);
      break;
    case 'break':
      noise(0.2, 0.14, 'highpass', 1400, 0, 600);
      for (let i = 0; i < 5; i++) noise(0.03, 0.07, 'bandpass', 2200 + Math.random() * 1500, 0.02 + i * 0.03);
      break;
    case 'blade':
      noise(0.3, 0.05, 'bandpass', 1500, 0, 500);
      break;
    // ── Realm II — Aurelheim ──
    case 'portal':
      // Ancient golden rune awakening chord
      [293.66, 440, 587.33, 739.99, 880].forEach((f, i) => tone(f, 0.9, 'sine', 0.032, i * 0.11));
      [587.33, 880].forEach((f, i) => tone(f, 0.75, 'triangle', 0.022, 0.35 + i * 0.14));
      break;
    case 'portalEnter':
      // Luminous sunlit ascension shimmer
      [392, 493.88, 587.33, 783.99, 987.77, 1174.66].forEach((f, i) => tone(f, 0.65, 'sine', 0.03, i * 0.07));
      noise(0.7, 0.04, 'bandpass', 1600, 0.05, 3400);
      break;
    case 'metal':
      // Polished steel sword draw / royal glint
      tone(1480, 0.09, 'triangle', 0.03, 0, 2120);
      noise(0.06, 0.05, 'highpass', 3200);
      break;
    case 'clang':
      // Heavy shield / armor parry clang
      tone(520, 0.16, 'square', 0.04, 0, 390);
      tone(1180, 0.12, 'triangle', 0.045, 0, 880);
      noise(0.08, 0.1, 'bandpass', 2400, 0, 1200);
      break;
    case 'bow':
      // Bowstring taut draw
      tone(190, 0.22, 'triangle', 0.025, 0, 310);
      noise(0.14, 0.035, 'bandpass', 900, 0, 1600);
      break;
    case 'arrow':
      // Crisp arrow loose
      noise(0.11, 0.08, 'highpass', 2600, 0, 1100);
      tone(680, 0.07, 'sine', 0.025, 0, 340);
      break;
    case 'chime':
      // Regal golden magic telegraph chime
      [783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, 0.42, 'sine', 0.028, i * 0.05));
      break;
    case 'lightCast':
      // Golden radiant beam / orb release
      tone(587.33, 0.32, 'triangle', 0.05, 0, 293.66);
      tone(1174.66, 0.26, 'sine', 0.035, 0.03, 783.99);
      noise(0.24, 0.07, 'bandpass', 2200, 0, 900);
      break;
    case 'aldricPhase':
      // Majestic golden chord darkened by a low crimson fifth/tritone swell
      tone(110, 1.1, 'sawtooth', 0.04, 0, 98);
      [220, 311.13, 440, 622.25].forEach((f, i) => tone(f, 0.95, 'triangle', 0.032, i * 0.08));
      noise(0.7, 0.07, 'lowpass', 900, 0.05, 220);
      break;
    case 'plate':
      // Carved marble floor pressure plate click + warm chime
      tone(220, 0.12, 'triangle', 0.06, 0, 150);
      tone(659.25, 0.28, 'sine', 0.035, 0.05);
      break;
  }
}

/** Wind under everything, with crackles: only while Adventure Mode is open. */
export function wantAmbient(on: boolean): void {
  ambientWanted = on;
  if (on && soundEnabled()) startAmbient();
  // Wanted while muted: stay wanted, so unmuting brings the wind back.
  else stopAmbient(!on);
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
