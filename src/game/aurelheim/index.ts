/**
 * Lazy-loaded Realm II — Aurelheim module entry point.
 * Nothing in this module (nor any Aurelheim PNGs) is loaded during initial
 * portfolio visit; it is preloaded lazily once the player enters Feilheim's
 * crypt (or unlocks the portal) and hydrated on demand when stepping through.
 */
import { loadImage } from '../engine/core.ts';
import { AURELHEIM_ART, AURELHEIM_FRAMES } from '../../generated/aurelheim-atlas.ts';
import { buildAurelheim, AURELHEIM_REGIONS, AURELHEIM_BARRICADES, AURELHEIM_TIMED_GATE } from './world.ts';
import { RoyalSwordsman, RoyalSentinel, DawnArcher, GildedChampion } from './foes.ts';
import { KingAldric, ALDRIC_MAX_HP, ALDRIC_PHASE2_HP, ALDRIC_FINAL_HP } from './aldric.ts';
import { AurelheimAudio } from './audio.ts';
import { drawAurelheimBackdrop, drawAurelheimDynamicTiles, drawAurelheimAmbientLife, drawAurelheimCombatFx } from './render.ts';
import type { AurelheimImages } from './types.ts';

export interface AurelheimBundle {
  images: AurelheimImages;
  frames: typeof AURELHEIM_FRAMES;
  buildAurelheim: typeof buildAurelheim;
  regions: typeof AURELHEIM_REGIONS;
  barricades: typeof AURELHEIM_BARRICADES;
  timedGate: typeof AURELHEIM_TIMED_GATE;
  RoyalSwordsman: typeof RoyalSwordsman;
  RoyalSentinel: typeof RoyalSentinel;
  DawnArcher: typeof DawnArcher;
  GildedChampion: typeof GildedChampion;
  KingAldric: typeof KingAldric;
  ALDRIC_MAX_HP: number;
  ALDRIC_PHASE2_HP: number;
  ALDRIC_FINAL_HP: number;
  createAudio: () => AurelheimAudio;
  drawBackdrop: typeof drawAurelheimBackdrop;
  drawDynamicTiles: typeof drawAurelheimDynamicTiles;
  drawAmbientLife: typeof drawAurelheimAmbientLife;
  drawCombatFx: typeof drawAurelheimCombatFx;
}

let cached: Promise<AurelheimBundle> | null = null;

export function loadAurelheimBundle(): Promise<AurelheimBundle> {
  if (cached) return cached;
  cached = Promise.all([
    loadImage(AURELHEIM_ART.sky.url),
    loadImage(AURELHEIM_ART.far.url),
    loadImage(AURELHEIM_ART.mid.url),
    loadImage(AURELHEIM_ART.palace.url),
    loadImage(AURELHEIM_ART.atlas.url),
  ])
    .then(([sky, far, mid, palace, atlas]) => ({
      images: { sky, far, mid, palace, atlas },
      frames: AURELHEIM_FRAMES,
      buildAurelheim,
      regions: AURELHEIM_REGIONS,
      barricades: AURELHEIM_BARRICADES,
      timedGate: AURELHEIM_TIMED_GATE,
      RoyalSwordsman,
      RoyalSentinel,
      DawnArcher,
      GildedChampion,
      KingAldric,
      ALDRIC_MAX_HP,
      ALDRIC_PHASE2_HP,
      ALDRIC_FINAL_HP,
      createAudio: () => new AurelheimAudio(),
      drawBackdrop: drawAurelheimBackdrop,
      drawDynamicTiles: drawAurelheimDynamicTiles,
      drawAmbientLife: drawAurelheimAmbientLife,
      drawCombatFx: drawAurelheimCombatFx,
    }))
    .catch((err) => {
      cached = null;
      throw err;
    });
  return cached;
}

export type {
  AurelheimImages,
  AuProjectile,
  AuBeam,
  AuRuneZone,
  AuSlashArc,
  AuBark,
  AuBarricade,
  AuTimedGate,
  AurelheimMusicMood,
  DefeatSequence,
} from './types.ts';
export type { KingAldric } from './aldric.ts';
export type { AurelheimAudio } from './audio.ts';
