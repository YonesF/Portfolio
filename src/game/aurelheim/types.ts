/** Shared types for Realm II — Aurelheim runtime & lazy-loaded assets. */

export interface AurelheimImages {
  sky: HTMLImageElement;
  far: HTMLImageElement;
  mid: HTMLImageElement;
  palace: HTMLImageElement;
  atlas: HTMLImageElement;
}

export interface AuProjectile {
  kind: 'arrow' | 'orb';
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  maxT: number;
  crimson: boolean;
  damage: number;
  gone: boolean;
}

export interface AuBeam {
  x: number;
  y: number;
  t: number;
  delay: number;
  activeDur: number;
  crimson: boolean;
  fired: boolean;
  done: boolean;
}

export interface AuRuneZone {
  x: number;
  y: number;
  t: number;
  delay: number;
  activeDur: number;
  crimson: boolean;
  fired: boolean;
  done: boolean;
}

export interface AuSlashArc {
  x: number;
  y: number;
  dir: number;
  t: number;
  crimson: boolean;
}

export interface AuBark {
  x: number;
  y: number;
  text: string;
  t: number;
  maxT: number;
}

export interface AuBarricade {
  id: string;
  col: number;
  rows: readonly [number, number];
  hits: number;
  broken: boolean;
  shake: number;
}

export interface AuTimedGate {
  plateCol: number;
  plateRow: number;
  gateCol: number;
  rows: readonly [number, number];
  /** Seconds remaining before gate gently lowers again (0 = closed). */
  openTimer: number;
  /** Visual lift fraction: 0 open, 1 closed. */
  k: number;
  pressed: boolean;
}

export type AurelheimMusicMood = 'peaceful' | 'tension' | 'boss1' | 'boss2' | 'defeat' | 'silent';

export type DefeatStage = 'none' | 'overwhelm' | 'fall' | 'approach' | 'dialogue' | 'fade' | 'echo' | 'done';

export interface DefeatSequence {
  stage: DefeatStage;
  t: number;
  /** Player was skilled enough to hit Phase III threshold vs natural defeat. */
  skilled: boolean;
  /** Dialogue shown once in 'dialogue' stage. */
  spoke: boolean;
  /** Whether player can press a key to skip (subsequent playthroughs). */
  skippable: boolean;
}
