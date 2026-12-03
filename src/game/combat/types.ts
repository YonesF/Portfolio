/** Shared combat types: hit boxes and what actors may ask of the world. */
import type { Body, TileMap } from '../engine/physics.ts';
import type { Sfx } from '../../scripts/sound.ts';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function overlap(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/** A light for the crypt's darkness: x, y, radius, strength. */
export type Light = [number, number, number, number];

/** The slice of the game that enemies and traps can see and touch. */
export interface World {
  readonly time: number;
  readonly map: TileMap;
  readonly player: Body;
  readonly reduced: boolean;
  /** False while the player is dying, resting or in a transition: enemies stand down. */
  readonly playerActive: boolean;
  solidAt(x: number, y: number): boolean;
  /** Something to stand on (solid or one-way) at this pixel. */
  groundAt(x: number, y: number): boolean;
  hurtPlayer(dmg: number, fromX: number): void;
  /** Throws the player back without harming them. */
  shove(fromX: number, force: number): void;
  /** A burst of particles. kind: 1 dust (falls), 3 spark (drags), 4 debris (heavy). */
  burst(x: number, y: number, n: number, colors: readonly string[], speed: number, kind?: 1 | 3 | 4, life?: number): void;
  shake(amount: number): void;
  stop(seconds: number): void;
  sfx(name: Sfx): void;
  /** Loot spilling from a defeated foe or a broken urn. */
  drop(x: number, y: number, souls: number, flaskChance: number): void;
  /** A shockwave rolling along the ground. */
  shock(x: number, y: number, dir: number): void;
  /** Optional Realm II hooks (no-op in Feilheim). */
  spawnProjectile?(p: { kind: 'arrow' | 'orb'; x: number; y: number; vx: number; vy: number; crimson?: boolean; damage?: number }): void;
  spawnBeam?(x: number, y: number, delay: number, crimson?: boolean): void;
  spawnRune?(x: number, y: number, delay: number, crimson?: boolean): void;
  spawnSlash?(x: number, y: number, dir: number, crimson?: boolean): void;
  bark?(x: number, y: number, text: string): void;
}
