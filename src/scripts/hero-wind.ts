/**
 * Calm, organic shared environmental wind field for the living hero scene.
 *
 * Uses smooth quintic-interpolated 1D value noise (never a visibly repeating
 * sine cycle) with a low ambient breeze, occasional soft rolling gusts, and
 * per-element inertia/damping so heavy branches, grass, knight cloak, clouds,
 * and particles each respond with distinct timing and weight.
 */
import type { HeroWind } from '../generated/hero-art.ts';

export interface WindSample {
  /** Signed wind force (-1..1), positive in the prevailing wind direction. */
  force: number;
  /** Soft rolling gust envelope (0..1); stays low most of the time, swells gently on occasion. */
  gust: number;
  /** Slow organic variation (-1..1) for subtle non-periodic tip drift (never twitchy). */
  drift: number;
}

/** Deterministic 1D hash in [0, 1). */
function hash1(i: number): number {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** C2-continuous quintic smoothstep value noise in [0, 1] (zero snaps, never repeats). */
export function smoothNoise1D(x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * f * (f * (f * 6 - 15) + 10);
  const a = hash1(i);
  const b = hash1(i + 1);
  return a + (b - a) * u;
}

/**
 * Samples the shared wind field at normalized horizontal position `xNorm` (0..1)
 * and elapsed time `t` (seconds).
 *
 * - `delaySec`: per-element response lag (e.g. cloak & heavy branches lag behind light foliage).
 * - `inertia`: 0..1 damping/smoothing factor (higher = heavier, slower, less reactive to brief gusts).
 * - `seedOffset`: per-element noise offset so nearby elements never share the exact same rhythm.
 */
export function sampleWind(
  xNorm: number,
  t: number,
  cfg: HeroWind,
  delaySec = 0,
  inertia = 0.25,
  seedOffset = 0,
): WindSample {
  const travelPos = cfg.direction > 0 ? xNorm : 1 - xNorm;
  const lt = t - delaySec - travelPos / cfg.waveSpeed;

  // Low, gently breathing ambient breeze (changes over ~9–17 seconds, zero mechanical loop).
  const nSlow = smoothNoise1D(lt * 0.085 + seedOffset * 1.7 + 3.1);
  const nMed = smoothNoise1D(lt * 0.19 + seedOffset * 2.9 + 17.4);
  const breezeMod = 0.52 + 0.34 * nSlow + 0.18 * nMed;
  const breeze = cfg.base * breezeMod;

  // Irregular, soft gusts: product of two incommensurate noise channels creates long calm
  // stretches punctuated by occasional gentle swells with different peaks and durations.
  const rate = 1 / Math.max(6, cfg.gustInterval);
  const gA = smoothNoise1D(lt * rate * 1.15 + 41.3);
  const gB = smoothNoise1D(lt * rate * 0.57 + 89.7 + seedOffset * 0.25);
  const rawGust = Math.max(0, Math.min(1, gA * gB * 1.35));
  // Smooth ease-in curve so wind stays calm ~75% of the time and rises softly during gusts.
  const shapedGust = rawGust * rawGust * (3 - 2 * rawGust);
  const heavyDamp = 1 - Math.max(0, Math.min(0.75, inertia)) * 0.55;
  const gust = Math.pow(shapedGust, 1.45) * heavyDamp;

  // Gentle signed secondary drift (-1..1) with per-element phase & inertia dampening.
  const driftRate = 0.26 * (1 - inertia * 0.48);
  const d1 = smoothNoise1D(lt * driftRate + seedOffset * 5.3 + 103.2) * 2 - 1;
  const d2 = smoothNoise1D(lt * driftRate * 1.73 + seedOffset * 8.1 + 211.6) * 2 - 1;
  const drift = (0.68 * d1 + 0.32 * d2) * (0.45 + 0.55 * gust);

  const magnitude = Math.max(0, Math.min(1, breeze + cfg.gustStrength * gust));
  return {
    force: cfg.direction * magnitude,
    gust,
    drift,
  };
}
