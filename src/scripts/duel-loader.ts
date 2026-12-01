/**
 * Fullscreen dark-fantasy pixel-art loading duel:
 * Two detailed heroic-proportion pixel knights (Crimson Warden vs Abyssal Revenant)
 * clash blade-to-blade on a pure #000000 black background, culminating in a
 * mid-air X-clash that detonates a fullscreen pixelated explosion and burns
 * away the dark veil in a Bayer-dithered dissolve to reveal the portfolio.
 */
import { createDuelAudio, type DuelAudio } from './duel-audio.ts';
import { setSound, unlockSound } from './sound.ts';

const DUEL_CLIMAX = 2.38; // Grand mid-air X-clash
const BLAST_START = 2.46; // Explosion detonates after dramatic hit-stop
const TOTAL_DURATION = 4.15; // ~2.46s duel + ~1.69s dramatic explosion & ember reveal

// ── Controlled Dark-Fantasy Palette (high-contrast rim lights for #000000) ─
const COL: Record<string, string> = {
  k: '#050508',
  v: '#0b0b12',
  // Cool polished steel (Crimson Warden)
  s0: '#20222f',
  s1: '#35384a',
  s2: '#52566e',
  s3: '#787d99',
  s4: '#a7acc4',
  s5: '#d6d9e8',
  s6: '#f4f6fc',
  // Antiqued gold trim
  g0: '#544024',
  g1: '#8e6e3c',
  g2: '#c5a46d',
  g3: '#f0d79e',
  // Horn / ivory bone
  h0: '#7f7666',
  h1: '#bdb39d',
  h2: '#eee6d5',
  // Crimson cloth
  r0: '#331115',
  r1: '#5e1c22',
  r2: '#8f2c30',
  r3: '#bf423b',
  r4: '#e36852',
  // Ember / warm clash glow
  e0: '#a84920',
  e1: '#e88b42',
  e2: '#f6b462',
  e3: '#fff5cc',
  // Moonlit obsidian steel (Abyssal Revenant)
  a0: '#161826',
  a1: '#262a42',
  a2: '#3f4568',
  a3: '#626a96',
  a4: '#9098c2',
  a5: '#c7cdf0',
  // Mystic violet & spectral glow
  m0: '#261b3a',
  m1: '#453166',
  m2: '#6e4e9c',
  m3: '#9a77cc',
  m4: '#c8aef0',
  m5: '#f3ebff',
  // Leather
  b0: '#2d1e17',
  b1: '#573b2a',
};

// Packed ABGR (little-endian RGBA) colors for fast ImageData pixel explosion
const packRGBA = (r: number, g: number, b: number, a = 255): number =>
  ((a & 0xff) << 24) | ((b & 0xff) << 16) | ((g & 0xff) << 8) | (r & 0xff);

const PX_BLACK = packRGBA(0, 0, 0, 255);
const PX_ASH = packRGBA(18, 16, 26, 255);
const PX_VIOLET = packRGBA(92, 62, 138, 255);
const PX_CRIMSON = packRGBA(156, 46, 44, 255);
const PX_EMBER = packRGBA(232, 139, 66, 255);
const PX_GOLD = packRGBA(246, 180, 98, 255);
const PX_CORE = packRGBA(255, 245, 204, 255);

// 4x4 Bayer ordered-dither matrix (0..15) for authentic retro pixel fade
const BAYER4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];

type SpriteMap = Record<string, string>;

// ── Heroic Dark-Fantasy Hand-Pixeled Sprite Parts ──────────────────────────

const WARDEN_HEAD = [
  '..kH..........Hk..',
  '..kHhk......khHk..',
  '...kHhk....khHk...',
  '...kiHhk..khHik...',
  '....kk2345432k....',
  '.....k2345653k....',
  '.....k1234543k....',
  '.....k1g3443gk....',
  '.....k12vvvv3k....',
  '.....k12vEEv3k....',
  '.....k12vvvv3k....',
  '.....k1234432k....',
  '......k12332k.....',
  '......k1k22k1k....',
  '.......k1221k.....',
  '.......kkggkk.....',
  '........kkkk......',
];

const WARDEN_TORSO = [
  '...kkkk..........kkkk...',
  '..kgg45k........k54ggk..',
  '.kg34565kkkkkkkk56543gk.',
  '.k12345423444432454321k.',
  '.k12234234565543243221k.',
  '..kk1223456554432221kk..',
  '....kk12345g443221kk....',
  '......k1234g43221k......',
  '......k1234g43221k......',
  '......k1233g33211k......',
  '......k1223g32211k......',
  '.......k122g2211k.......',
  '.......kB1g3g1BBk.......',
  '......kkB1ggg1BBkk......',
  '.....kR3k123421k3Rk.....',
  '.....kR4k123421k4Rk.....',
  '....kR32k123321k23Rk....',
  '....kR21k122211k12Rk....',
  '....kR2k.k1221k.k2Rk....',
  '....kR1k..k11k..k1Rk....',
  '....kkk....kk....kkk....',
  '........................',
];

const ABYSS_HEAD = [
  '....k...kk...k....',
  '...k5k.k45k.k5k...',
  '...k45kk34kk54k...',
  '....k343454343k...',
  '.....k23455432k...',
  '.....k12345432k...',
  '....k323444323k...',
  '.....k12343321k...',
  '.....k12vvvv21k...',
  '.....k12vMMv21k...',
  '.....k12vvvv21k...',
  '.....k12343321k...',
  '......k123321k....',
  '......k1k22k1k....',
  '.......k1221k.....',
  '.......kM33Mk.....',
  '........kkkk......',
  '..................',
];

const ABYSS_TORSO = [
  '.kk..................kk.',
  'k54k...kk......kk...k45k',
  '.k345kk45kkkkkk54kk543k.',
  '..k234542344443245432k..',
  '..k12342345554324321k...',
  '...kk12345M5543221kk....',
  '.....kk123M4M3221kk.....',
  '......k1234M43221k......',
  '......k1234M43221k......',
  '......k1233333211k......',
  '......k1223332211k......',
  '.......k12222211k.......',
  '.......k1M44M211k.......',
  '......kk12343211kk......',
  '.....kM2k123421k2Mk.....',
  '.....kM3k123421k3Mk.....',
  '....kM21k123321k12Mk....',
  '....kM10k122211k01Mk....',
  '....kM1k.k1221k.k1Mk....',
  '....kM0k..k11k..k0Mk....',
  '....kkk....kk....kkk....',
  '........................',
];

const WARDEN_MAP: SpriteMap = {
  k: COL.k,
  v: COL.v,
  '1': COL.s0,
  '2': COL.s1,
  '3': COL.s2,
  '4': COL.s3,
  '5': COL.s4,
  '6': COL.s5,
  g: COL.g2,
  i: COL.h0,
  h: COL.h1,
  H: COL.h2,
  E: COL.e2,
  R: COL.r3,
  B: COL.b1,
};

const ABYSS_MAP: SpriteMap = {
  k: COL.k,
  v: COL.v,
  '0': COL.m0,
  '1': COL.a0,
  '2': COL.a1,
  '3': COL.a2,
  '4': COL.a3,
  '5': COL.a4,
  M: COL.m3,
};

// ── Particle & Physics Types ───────────────────────────────────────────────

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  core: string;
  size: number;
  gravity: number;
  bounce: boolean;
}

interface FirePuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  maxR: number;
  life: number;
  maxLife: number;
  violet: boolean;
}

interface Dust {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

interface Shockwave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  life: number;
  maxLife: number;
  color: string;
  core: string;
}

interface ClashFlash {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  radius: number;
  tint: 'gold' | 'violet' | 'grand';
}

interface SlashArc {
  cx: number;
  cy: number;
  r: number;
  a0: number;
  a1: number;
  life: number;
  maxLife: number;
  palette: [string, string, string];
}

interface CapeNode {
  x: number;
  y: number;
}

interface KnightPose {
  /** Horizontal offset relative to scene center (0 = dead center). */
  dx: number;
  /** Vertical offset from ground line (0 = on ground, negative = airborne). */
  y: number;
  lean: number;
  crouch: number;
  frontStride: number;
  backStride: number;
  swordAngle: number;
  handX: number;
  handY: number;
  offHandX: number;
  offHandY: number;
  recoil: number;
}

// ── Choreographed Keyframes (centered around dx = 0 so it scales cleanly on any viewport!) ──

interface Keyframe {
  t: number;
  left: KnightPose;
  right: KnightPose;
}

const KEYS: Keyframe[] = [
  // 0.00: Entering low dark-fantasy dash from opposite flanks
  {
    t: 0.0,
    left: { dx: -74, y: 0, lean: 4, crouch: 4, frontStride: 10, backStride: -11, swordAngle: 2.35, handX: -5, handY: 4, offHandX: 6, offHandY: 3, recoil: 0 },
    right: { dx: 74, y: 0, lean: 4, crouch: 4, frontStride: 10, backStride: -11, swordAngle: 2.38, handX: -5, handY: 4, offHandX: 6, offHandY: 3, recoil: 0 },
  },
  // 0.34: Closing into dueling distance; Warden raises claymore overhead
  {
    t: 0.34,
    left: { dx: -32, y: 0, lean: 1, crouch: 2, frontStride: 8, backStride: -9, swordAngle: -2.4, handX: -2, handY: -10, offHandX: 4, offHandY: -8, recoil: 0 },
    right: { dx: 32, y: 0, lean: 2, crouch: 3, frontStride: 8, backStride: -9, swordAngle: -1.05, handX: 8, handY: -3, offHandX: 4, offHandY: -1, recoil: 0 },
  },
  // 0.49: Peak wind-up anticipation before Clash #1
  {
    t: 0.49,
    left: { dx: -28, y: -2, lean: -1, crouch: 1, frontStride: 9, backStride: -8, swordAngle: -2.62, handX: -4, handY: -12, offHandX: 2, offHandY: -9, recoil: 0 },
    right: { dx: 28, y: 0, lean: 3, crouch: 5, frontStride: 10, backStride: -10, swordAngle: -1.18, handX: 9, handY: -5, offHandX: 5, offHandY: -2, recoil: 0 },
  },
  // 0.60: CLASH #1 — Heavy overhead cleave meets high steel parry
  {
    t: 0.6,
    left: { dx: -26, y: 0, lean: 5, crouch: 4, frontStride: 11, backStride: -10, swordAngle: -0.45, handX: 11, handY: -1, offHandX: 7, offHandY: 1, recoil: 1 },
    right: { dx: 26, y: 0, lean: -1, crouch: 5, frontStride: 10, backStride: -10, swordAngle: -0.92, handX: 10, handY: -3, offHandX: 6, offHandY: 0, recoil: 1 },
  },
  // 0.78: Skid apart; Abyssal coils for lunging pierce
  {
    t: 0.78,
    left: { dx: -38, y: 0, lean: -1, crouch: 3, frontStride: 8, backStride: -9, swordAngle: -0.75, handX: 7, handY: -1, offHandX: 3, offHandY: 1, recoil: 0 },
    right: { dx: 42, y: 0, lean: 5, crouch: 6, frontStride: 11, backStride: -11, swordAngle: 0.12, handX: -6, handY: 3, offHandX: 6, offHandY: 2, recoil: 0 },
  },
  // 1.04: CLASH #2 — Abyssal low pierce deflected downward by Warden's claymore
  {
    t: 1.04,
    left: { dx: -33, y: 0, lean: 3, crouch: 5, frontStride: 10, backStride: -9, swordAngle: 0.36, handX: 10, handY: -2, offHandX: 6, offHandY: 0, recoil: 1 },
    right: { dx: 32, y: 0, lean: 6, crouch: 5, frontStride: 12, backStride: -11, swordAngle: 0.08, handX: 11, handY: 2, offHandX: 6, offHandY: 3, recoil: 1 },
  },
  // 1.24: Warden dips low to load an explosive rising riposte
  {
    t: 1.24,
    left: { dx: -30, y: 0, lean: 3, crouch: 6, frontStride: 10, backStride: -9, swordAngle: 1.18, handX: 5, handY: 7, offHandX: 1, offHandY: 5, recoil: 0 },
    right: { dx: 30, y: 0, lean: 0, crouch: 3, frontStride: 9, backStride: -9, swordAngle: -0.88, handX: 8, handY: -2, offHandX: 4, offHandY: 0, recoil: 0 },
  },
  // 1.42: CLASH #3 — Rising riposte drives Abyssal back
  {
    t: 1.42,
    left: { dx: -24, y: -2, lean: 4, crouch: 1, frontStride: 10, backStride: -9, swordAngle: -0.86, handX: 10, handY: -5, offHandX: 6, offHandY: -3, recoil: 1 },
    right: { dx: 26, y: 0, lean: -2, crouch: 4, frontStride: 10, backStride: -11, swordAngle: -0.42, handX: 9, handY: -4, offHandX: 5, offHandY: -1, recoil: 1 },
  },
  // 1.60: Quick recoil & double wind-up for flurry
  {
    t: 1.6,
    left: { dx: -30, y: 0, lean: 2, crouch: 3, frontStride: 9, backStride: -9, swordAngle: -2.15, handX: 1, handY: -8, offHandX: -1, offHandY: -5, recoil: 0 },
    right: { dx: 32, y: 0, lean: 2, crouch: 3, frontStride: 9, backStride: -9, swordAngle: -2.15, handX: 1, handY: -8, offHandX: -1, offHandY: -5, recoil: 0 },
  },
  // 1.74: CLASH #4 — High flurry symmetrical blade-lock
  {
    t: 1.74,
    left: { dx: -25, y: 0, lean: 4, crouch: 3, frontStride: 10, backStride: -9, swordAngle: -0.62, handX: 10, handY: -2, offHandX: 7, offHandY: 0, recoil: 1 },
    right: { dx: 25, y: 0, lean: 4, crouch: 3, frontStride: 10, backStride: -9, swordAngle: -0.62, handX: 10, handY: -2, offHandX: 7, offHandY: 0, recoil: 1 },
  },
  // 1.96: CLASH #5 — Low reverse flurry cross-clash
  {
    t: 1.96,
    left: { dx: -26, y: 0, lean: 5, crouch: 5, frontStride: 11, backStride: -10, swordAngle: 0.28, handX: 10, handY: 2, offHandX: 6, offHandY: 3, recoil: 1 },
    right: { dx: 26, y: 0, lean: 5, crouch: 5, frontStride: 11, backStride: -10, swordAngle: 0.28, handX: 10, handY: 2, offHandX: 6, offHandY: 3, recoil: 1 },
  },
  // 2.12: Deep crouch anticipation before dramatic mid-air vault
  {
    t: 2.12,
    left: { dx: -44, y: 0, lean: 5, crouch: 7, frontStride: 10, backStride: -11, swordAngle: 2.52, handX: -5, handY: 4, offHandX: 6, offHandY: 3, recoil: 0 },
    right: { dx: 44, y: 0, lean: 5, crouch: 7, frontStride: 10, backStride: -11, swordAngle: 2.52, handX: -5, handY: 4, offHandX: 6, offHandY: 3, recoil: 0 },
  },
  // 2.26: Airborne vault apex — blades swept overhead for climax!
  {
    t: 2.26,
    left: { dx: -32, y: -15, lean: 4, crouch: 2, frontStride: 9, backStride: -11, swordAngle: -2.48, handX: -3, handY: -10, offHandX: 4, offHandY: -6, recoil: 0 },
    right: { dx: 32, y: -15, lean: 4, crouch: 2, frontStride: 9, backStride: -11, swordAngle: -2.48, handX: -3, handY: -10, offHandX: 4, offHandY: -6, recoil: 0 },
  },
  // 2.38: CLASH #6 — GRAND MID-AIR X-CLASH (triggers the fullscreen pixelated explosion!)
  {
    t: 2.38,
    left: { dx: -27, y: -11, lean: 5, crouch: 2, frontStride: 11, backStride: -10, swordAngle: -0.64, handX: 10, handY: -1, offHandX: 7, offHandY: 1, recoil: 1 },
    right: { dx: 27, y: -11, lean: 5, crouch: 2, frontStride: 11, backStride: -10, swordAngle: -0.64, handX: 10, handY: -1, offHandX: 7, offHandY: 1, recoil: 1 },
  },
  // 2.66: Knights blasted backward in silhouette as the explosion consumes the veil
  {
    t: 2.66,
    left: { dx: -52, y: -4, lean: -3, crouch: 4, frontStride: 10, backStride: -11, swordAngle: -1.1, handX: 6, handY: 0, offHandX: 2, offHandY: 2, recoil: 1 },
    right: { dx: 52, y: -4, lean: -3, crouch: 4, frontStride: 10, backStride: -11, swordAngle: -1.1, handX: 6, handY: 0, offHandX: 2, offHandY: 2, recoil: 1 },
  },
  {
    t: 2.95,
    left: { dx: -64, y: 0, lean: -2, crouch: 5, frontStride: 11, backStride: -10, swordAngle: -0.85, handX: 6, handY: 1, offHandX: 3, offHandY: 2, recoil: 0 },
    right: { dx: 64, y: 0, lean: -2, crouch: 5, frontStride: 11, backStride: -10, swordAngle: -0.85, handX: 6, handY: 1, offHandX: 3, offHandY: 2, recoil: 0 },
  },
];

// Events specified relative to scene center (dx, dyFromGround)
interface DuelEvent {
  t: number;
  kind: 'clash' | 'slashL' | 'slashR' | 'dust' | 'explode';
  dx: number;
  dy: number; // offset from groundY (negative = above ground)
  power?: number;
  tint?: 'gold' | 'violet' | 'grand';
  a0?: number;
  a1?: number;
  r?: number;
}

const EVENTS: DuelEvent[] = [
  { t: 0.12, kind: 'dust', dx: -56, dy: 0 },
  { t: 0.12, kind: 'dust', dx: 56, dy: 0 },
  { t: 0.52, kind: 'slashL', dx: -16, dy: -40, a0: -2.45, a1: -0.35, r: 30, tint: 'gold' },
  { t: 0.6, kind: 'clash', dx: 1, dy: -48, power: 1.0, tint: 'gold' },
  { t: 0.96, kind: 'slashR', dx: 16, dy: -32, a0: -0.45, a1: 0.25, r: 32, tint: 'violet' },
  { t: 1.04, kind: 'clash', dx: -3, dy: -32, power: 0.85, tint: 'violet' },
  { t: 1.34, kind: 'slashL', dx: -15, dy: -36, a0: 1.05, a1: -0.9, r: 30, tint: 'gold' },
  { t: 1.42, kind: 'clash', dx: 1, dy: -52, power: 0.95, tint: 'gold' },
  { t: 1.68, kind: 'slashL', dx: -15, dy: -41, a0: -2.05, a1: -0.5, r: 29, tint: 'gold' },
  { t: 1.68, kind: 'slashR', dx: 15, dy: -41, a0: -2.05, a1: -0.5, r: 29, tint: 'violet' },
  { t: 1.74, kind: 'clash', dx: 0, dy: -52, power: 0.9, tint: 'gold' },
  { t: 1.9, kind: 'slashL', dx: -15, dy: -34, a0: -0.45, a1: 0.42, r: 28, tint: 'gold' },
  { t: 1.9, kind: 'slashR', dx: 15, dy: -34, a0: -0.45, a1: 0.42, r: 28, tint: 'violet' },
  { t: 1.96, kind: 'clash', dx: 0, dy: -30, power: 0.9, tint: 'violet' },
  { t: 2.14, kind: 'dust', dx: -42, dy: 0 },
  { t: 2.14, kind: 'dust', dx: 42, dy: 0 },
  { t: 2.31, kind: 'slashL', dx: -17, dy: -50, a0: -2.35, a1: -0.55, r: 32, tint: 'gold' },
  { t: 2.31, kind: 'slashR', dx: 17, dy: -50, a0: -2.35, a1: -0.55, r: 32, tint: 'violet' },
  { t: 2.38, kind: 'clash', dx: 0, dy: -60, power: 1.65, tint: 'grand' },
  { t: 2.46, kind: 'explode', dx: 0, dy: -56 },
];

// ── Math & Interpolation Helpers ───────────────────────────────────────────

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function lerpPose(a: KnightPose, b: KnightPose, u: number): KnightPose {
  return {
    dx: lerp(a.dx, b.dx, u),
    y: lerp(a.y, b.y, u),
    lean: lerp(a.lean, b.lean, u),
    crouch: lerp(a.crouch, b.crouch, u),
    frontStride: lerp(a.frontStride, b.frontStride, u),
    backStride: lerp(a.backStride, b.backStride, u),
    swordAngle: lerp(a.swordAngle, b.swordAngle, u),
    handX: lerp(a.handX, b.handX, u),
    handY: lerp(a.handY, b.handY, u),
    offHandX: lerp(a.offHandX, b.offHandX, u),
    offHandY: lerp(a.offHandY, b.offHandY, u),
    recoil: lerp(a.recoil, b.recoil, u),
  };
}

function samplePoses(t: number): { left: KnightPose; right: KnightPose } {
  if (t <= KEYS[0].t) return { left: KEYS[0].left, right: KEYS[0].right };
  const last = KEYS[KEYS.length - 1];
  if (t >= last.t) return { left: last.left, right: last.right };
  for (let i = 0; i < KEYS.length - 1; i++) {
    const a = KEYS[i];
    const b = KEYS[i + 1];
    if (t >= a.t && t <= b.t) {
      const raw = (t - a.t) / (b.t - a.t);
      const u = b.left.recoil > 0.5 ? 1 - (1 - raw) * (1 - raw) : smoothstep(raw);
      return { left: lerpPose(a.left, b.left, u), right: lerpPose(a.right, b.right, u) };
    }
  }
  return { left: last.left, right: last.right };
}

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Fast 2D integer value hash (0..1) for jagged organic pixel explosion edge
function hash2(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// ── Crisp Integer Pixel Drawing Primitives ─────────────────────────────────

function px(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, w = 1, h = 1): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

function drawBitmap(
  ctx: CanvasRenderingContext2D,
  rows: string[],
  map: SpriteMap,
  cx: number,
  topY: number,
  flipX: boolean,
): void {
  const h = rows.length;
  const w = rows[0].length;
  const left = Math.round(cx - w / 2);
  const top = Math.round(topY);
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      const c = map[ch];
      if (!c) continue;
      const dx = flipX ? w - 1 - x : x;
      ctx.fillStyle = c;
      ctx.fillRect(left + dx, top + y, 1, 1);
    }
  }
}

function drawThickLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thickness: number,
  color: string,
): void {
  const ix0 = Math.round(x0);
  const iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = ix1 - ix0;
  const dy = iy1 - iy0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
  const half = Math.floor(thickness / 2);
  ctx.fillStyle = color;
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(ix0 + (dx * i) / steps) - half;
    const y = Math.round(iy0 + (dy * i) / steps) - half;
    ctx.fillRect(x, y, thickness, thickness);
  }
}

function drawPixelRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
): void {
  const r = Math.round(radius);
  if (r <= 1) return;
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  let x = r;
  let y = 0;
  let err = 1 - r;
  ctx.fillStyle = color;
  while (x >= y) {
    ctx.fillRect(icx + x, icy + y, 1, 1);
    ctx.fillRect(icx + y, icy + x, 1, 1);
    ctx.fillRect(icx - y, icy + x, 1, 1);
    ctx.fillRect(icx - x, icy + y, 1, 1);
    ctx.fillRect(icx - x, icy - y, 1, 1);
    ctx.fillRect(icx - y, icy - x, 1, 1);
    ctx.fillRect(icx + y, icy - x, 1, 1);
    ctx.fillRect(icx + x, icy - y, 1, 1);
    y++;
    if (err < 0) {
      err += 2 * y + 1;
    } else {
      x--;
      err += 2 * (y - x + 1);
    }
  }
}

function drawPixelDisc(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number, color: string): void {
  const r = Math.round(radius);
  if (r <= 0) return;
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  const r2 = r * r;
  ctx.fillStyle = color;
  for (let dy = -r; dy <= r; dy++) {
    const span = Math.floor(Math.sqrt(r2 - dy * dy));
    ctx.fillRect(icx - span, icy + dy, span * 2 + 1, 1);
  }
}

// ── Articulated Pixel-Art Greatsword ───────────────────────────────────────

function drawGreatsword(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  angle: number,
  isWarden: boolean,
  glowBoost: number,
): void {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const nx = -sin;
  const ny = cos;

  const bladeLen = isWarden ? 33 : 35;
  const hiltBack = 8;

  const pomX = hx - cos * hiltBack;
  const pomY = hy - sin * hiltBack;
  drawThickLine(ctx, pomX, pomY, hx, hy, 3, COL.k);
  drawThickLine(ctx, pomX, pomY, hx, hy, 1, COL.b1);
  px(ctx, pomX - 1, pomY - 1, COL.k, 3, 3);
  px(ctx, pomX, pomY, isWarden ? COL.g2 : COL.m3, 1, 1);

  const guardX = hx + cos * 3;
  const guardY = hy + sin * 3;
  const tipX = guardX + cos * bladeLen;
  const tipY = guardY + sin * bladeLen;

  const darkSteel = isWarden ? COL.s1 : COL.a1;
  const midSteel = isWarden ? COL.s3 : COL.a3;
  const brightEdge = glowBoost > 0.3 ? (isWarden ? COL.e3 : COL.m5) : isWarden ? COL.s6 : COL.a5;
  const glintCol = isWarden ? COL.e2 : COL.m4;

  for (let i = 0; i <= bladeLen; i++) {
    const bx = guardX + cos * i;
    const by = guardY + sin * i;
    const w = i > bladeLen - 5 ? 1 : 2;
    px(ctx, bx - nx * (w + 0.35), by - ny * (w + 0.35), COL.k, 2, 2);
    px(ctx, bx + nx * (w + 0.35), by + ny * (w + 0.35), COL.k, 2, 2);
  }
  px(ctx, tipX + cos, tipY + sin, COL.k, 2, 2);

  for (let i = 1; i <= bladeLen; i++) {
    const bx = guardX + cos * i;
    const by = guardY + sin * i;
    if (i > bladeLen - 5) {
      px(ctx, bx, by, brightEdge, 1, 1);
      continue;
    }
    px(ctx, bx - nx * 1.1, by - ny * 1.1, darkSteel, 1, 1);
    px(ctx, bx, by, i < bladeLen * 0.65 && i % 2 === 0 ? midSteel : darkSteel, 1, 1);
    px(ctx, bx + nx * 1.0, by + ny * 1.0, brightEdge, 1, 1);
    if (i > 4 && i < 16 && i % 4 === 0) {
      px(ctx, bx, by, glintCol, 1, 1);
    }
  }
  px(ctx, tipX, tipY, COL.s6, 1, 1);

  const gHalf = isWarden ? 5.5 : 6.5;
  const g1x = guardX - nx * gHalf;
  const g1y = guardY - ny * gHalf;
  const g2x = guardX + nx * gHalf;
  const g2y = guardY + ny * gHalf;
  drawThickLine(ctx, g1x, g1y, g2x, g2y, 3, COL.k);
  drawThickLine(ctx, g1x, g1y, g2x, g2y, 1, isWarden ? COL.g2 : COL.a4);
  px(ctx, guardX, guardY, isWarden ? COL.g3 : COL.m4, 1, 1);
  px(ctx, g1x + cos * 1.5, g1y + sin * 1.5, isWarden ? COL.g3 : COL.a5, 1, 1);
  px(ctx, g2x + cos * 1.5, g2y + sin * 1.5, isWarden ? COL.g3 : COL.a5, 1, 1);
}

// ── Articulated Armored Legs & Arms ────────────────────────────────────────

function drawArmoredLeg(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  hipY: number,
  footX: number,
  footY: number,
  dir: number,
  isWarden: boolean,
  isBack: boolean,
): void {
  const midX = (hipX + footX) * 0.5 + dir * 3.8;
  const midY = (hipY + footY) * 0.5 - 1.5;

  const dark = isWarden ? (isBack ? COL.s0 : COL.s1) : isBack ? COL.a0 : COL.a1;
  const mid = isWarden ? (isBack ? COL.s1 : COL.s2) : isBack ? COL.a1 : COL.a2;
  const hi = isWarden ? (isBack ? COL.s2 : COL.s4) : isBack ? COL.a2 : COL.a4;

  drawThickLine(ctx, hipX, hipY, midX, midY, 5, COL.k);
  drawThickLine(ctx, midX, midY, footX, footY, 4, COL.k);
  drawThickLine(ctx, hipX, hipY, midX, midY, 3, dark);
  drawThickLine(ctx, midX, midY, footX, footY, 2, mid);
  drawThickLine(ctx, midX + dir * 0.7, midY, footX + dir * 0.7, footY - 1, 1, hi);
  px(ctx, midX - 1, midY - 1, COL.k, 4, 4);
  px(ctx, midX, midY, hi, 2, 2);

  const bx = Math.round(footX - (dir > 0 ? 2 : 5));
  const by = Math.round(footY - 2);
  px(ctx, bx - 1, by - 1, COL.k, 9, 4);
  px(ctx, bx, by, mid, 6, 2);
  px(ctx, dir > 0 ? bx + 3 : bx, by, hi, 3, 1);
}

function drawArmoredArm(
  ctx: CanvasRenderingContext2D,
  shX: number,
  shY: number,
  handX: number,
  handY: number,
  dir: number,
  isWarden: boolean,
  isBack: boolean,
): void {
  const elbowX = (shX + handX) * 0.5 - dir * 2.5;
  const elbowY = (shY + handY) * 0.5 + 2.5;
  const dark = isWarden ? (isBack ? COL.s0 : COL.s1) : isBack ? COL.a0 : COL.a1;
  const hi = isWarden ? (isBack ? COL.s2 : COL.s4) : isBack ? COL.a2 : COL.a4;

  drawThickLine(ctx, shX, shY, elbowX, elbowY, 4, COL.k);
  drawThickLine(ctx, elbowX, elbowY, handX, handY, 4, COL.k);
  drawThickLine(ctx, shX, shY, elbowX, elbowY, 2, dark);
  drawThickLine(ctx, elbowX, elbowY, handX, handY, 2, hi);
  px(ctx, handX - 2, handY - 2, COL.k, 5, 5);
  px(ctx, handX - 1, handY - 1, isWarden ? COL.s4 : COL.a4, 3, 3);
  px(ctx, handX, handY - 1, isWarden ? COL.g2 : COL.a5, 1, 1);
}

// ── Physics-Driven Tattered Dark-Fantasy Cape ──────────────────────────────

function initCape(x: number, y: number, dir: number): CapeNode[] {
  const nodes: CapeNode[] = [];
  for (let i = 0; i < 9; i++) {
    nodes.push({ x: x - dir * i * 3.1, y: y + i * 2.5 });
  }
  return nodes;
}

function updateCape(nodes: CapeNode[], anchorX: number, anchorY: number, groundY: number, dir: number, t: number, dt: number): void {
  nodes[0].x = anchorX;
  nodes[0].y = anchorY;
  const wind = -dir * 42;
  const segLen = 3.4;
  for (let i = 1; i < nodes.length; i++) {
    const prev = nodes[i - 1];
    const cur = nodes[i];
    const flutter = Math.sin(t * 14 - i * 0.9 + (dir > 0 ? 0 : 2.1)) * (13 + i * 3.5);
    cur.x += wind * dt;
    cur.y += (24 + flutter) * dt;
    const dx = cur.x - prev.x;
    const dy = cur.y - prev.y;
    const dist = Math.hypot(dx, dy) || 0.001;
    cur.x = prev.x + (dx / dist) * segLen;
    cur.y = prev.y + (dy / dist) * segLen;
    if (cur.y > groundY - 1) cur.y = groundY - 1;
  }
}

function drawCape(ctx: CanvasRenderingContext2D, nodes: CapeNode[], isWarden: boolean, dir: number): void {
  const cShadow = isWarden ? COL.r0 : COL.m0;
  const cMid = isWarden ? COL.r2 : COL.m1;
  const cBright = isWarden ? COL.r4 : COL.m3;

  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i];
    const b = nodes[i + 1];
    const thick = Math.max(3, 8 - Math.floor(i * 0.5));
    drawThickLine(ctx, a.x, a.y + 1, b.x, b.y + 1, thick + 2, COL.k);
  }
  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i];
    const b = nodes[i + 1];
    const thick = Math.max(2, 7 - Math.floor(i * 0.45));
    drawThickLine(ctx, a.x, a.y + 2, b.x, b.y + 2, thick, cShadow);
  }
  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i];
    const b = nodes[i + 1];
    const thick = Math.max(2, 6 - Math.floor(i * 0.45));
    drawThickLine(ctx, a.x, a.y, b.x, b.y, thick, cMid);
  }
  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i];
    const b = nodes[i + 1];
    drawThickLine(ctx, a.x, a.y - 1, b.x, b.y - 1, 1, cBright);
  }
  const tail = nodes[nodes.length - 1];
  px(ctx, tail.x - dir * 2, tail.y - 1, cBright, 2, 1);
  px(ctx, tail.x - dir * 3, tail.y + 2, cMid, 2, 1);
}

// ── Complete Detailed Dark-Fantasy Knight Renderer ─────────────────────────

function drawKnight(
  ctx: CanvasRenderingContext2D,
  pose: KnightPose,
  centerX: number,
  groundY: number,
  cape: CapeNode[],
  dir: 1 | -1,
  t: number,
  clashLight: number,
): void {
  const isWarden = dir === 1;
  const x = centerX + pose.dx;
  const footBaseY = groundY + pose.y;
  const hipX = x;
  const hipY = footBaseY - 22 + pose.crouch;
  const torsoX = hipX + dir * pose.lean;
  const torsoY = hipY - 15;
  const headX = torsoX + dir * (pose.lean * 0.4);
  const headY = torsoY - 14 + Math.sin(t * 9) * 0.35;

  const air = pose.y < -1;
  const backFootX = hipX + dir * pose.backStride;
  const backFootY = air ? footBaseY + 2 : groundY;
  const frontFootX = hipX + dir * pose.frontStride;
  const frontFootY = air ? footBaseY - 3 : groundY;

  const shBackX = torsoX - dir * 6;
  const shBackY = torsoY + 3;
  const shFrontX = torsoX + dir * 5;
  const shFrontY = torsoY + 3;
  const mainHandX = torsoX + dir * pose.handX;
  const mainHandY = torsoY + 8 + pose.handY;
  const offHandX = torsoX + dir * pose.offHandX;
  const offHandY = torsoY + 9 + pose.offHandY;

  const worldSwordAngle = dir === 1 ? pose.swordAngle : Math.PI - pose.swordAngle;

  const shadowScale = Math.max(0.45, 1 + pose.y / 32);
  const shadowW = Math.round(28 * shadowScale);
  ctx.fillStyle = '#07070c';
  ctx.fillRect(Math.round(x - shadowW / 2), groundY, shadowW, 3);

  drawCape(ctx, cape, isWarden, dir);
  drawArmoredLeg(ctx, hipX - dir * 2, hipY, backFootX, backFootY, dir, isWarden, true);
  drawArmoredArm(ctx, shBackX, shBackY, offHandX, offHandY, dir, isWarden, true);
  drawArmoredLeg(ctx, hipX + dir * 2, hipY, frontFootX, frontFootY, dir, isWarden, false);
  drawBitmap(ctx, isWarden ? WARDEN_TORSO : ABYSS_TORSO, isWarden ? WARDEN_MAP : ABYSS_MAP, torsoX, torsoY, dir === -1);
  drawBitmap(ctx, isWarden ? WARDEN_HEAD : ABYSS_HEAD, isWarden ? WARDEN_MAP : ABYSS_MAP, headX, headY, dir === -1);

  const eyeX = headX + dir * 1;
  const eyeY = headY + 9;
  px(ctx, eyeX, eyeY, isWarden ? COL.e3 : COL.m5, 2, 1);
  if (!isWarden) {
    const wisp = Math.sin(t * 16) * 1.1;
    px(ctx, eyeX + 3, eyeY - 1 + wisp * 0.5, COL.m4, 2, 1);
    px(ctx, eyeX + 5, eyeY - 2 + wisp, COL.m2, 2, 1);
  }

  if (clashLight > 0.22) {
    const rim = clashLight > 0.65 ? COL.e3 : isWarden ? COL.g3 : COL.m4;
    px(ctx, headX + dir * 3, headY + 5, rim, 1, 6);
    px(ctx, torsoX + dir * 8, torsoY + 3, rim, 1, 9);
  }

  drawGreatsword(ctx, mainHandX, mainHandY, worldSwordAngle, isWarden, clashLight);
  drawArmoredArm(ctx, shFrontX, shFrontY, mainHandX, mainHandY, dir, isWarden, false);
}

// ── Solid Pixel-Art Blade Crescent Smear Arcs ──────────────────────────────

function drawSlashArc(ctx: CanvasRenderingContext2D, arc: SlashArc): void {
  const p = arc.life / arc.maxLife;
  if (p <= 0) return;
  const [outer, mid, core] = arc.palette;
  const startU = (1 - p) * 0.52;
  const steps = 96;
  for (let i = 0; i <= steps; i++) {
    const u = startU + ((1 - startU) * i) / steps;
    const norm = (u - startU) / Math.max(0.001, 1 - startU);
    const ang = lerp(arc.a0, arc.a1, u);
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const band = Math.max(1, Math.round(Math.sin(Math.pow(norm, 0.72) * Math.PI) * 6.5 * p));
    for (let d = 0; d <= band; d++) {
      const rr = arc.r - d;
      const x = arc.cx + cos * rr;
      const y = arc.cy + sin * rr;
      const col = d <= 1 ? core : d <= Math.ceil(band * 0.55) ? mid : outer;
      px(ctx, x, y, col, 2, 2);
    }
  }
}

// ── Crisp Clash Star Flash & Ground Ledge ──────────────────────────────────

function drawClashFlash(ctx: CanvasRenderingContext2D, f: ClashFlash): void {
  const p = f.life / f.maxLife;
  if (p <= 0) return;
  const cx = Math.round(f.x);
  const cy = Math.round(f.y);
  const arm = Math.round(f.radius * p);
  const diag = Math.round(arm * 0.58);

  const outer = f.tint === 'violet' ? COL.m3 : COL.e1;
  const mid = f.tint === 'violet' ? COL.m4 : COL.e2;
  const core = f.tint === 'violet' ? COL.m5 : COL.e3;

  px(ctx, cx - arm, cy, outer, arm * 2 + 1, 1);
  px(ctx, cx, cy - arm, outer, 1, arm * 2 + 1);
  const half = Math.max(1, Math.round(arm * 0.5));
  px(ctx, cx - half, cy - 1, mid, half * 2 + 1, 3);
  px(ctx, cx - 1, cy - half, mid, 3, half * 2 + 1);

  drawThickLine(ctx, cx - diag, cy - diag, cx + diag, cy + diag, 1, mid);
  drawThickLine(ctx, cx - diag, cy + diag, cx + diag, cy - diag, 1, mid);

  px(ctx, cx - 2, cy - 2, core, 5, 5);
  px(ctx, cx - 1, cy - 3, core, 3, 7);
  px(ctx, cx - 3, cy - 1, core, 7, 3);
}

function drawGround(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  groundY: number,
  clashGlow: number,
  glowX: number,
  glowTint: 'gold' | 'violet' | 'grand',
): void {
  const halfSpan = 96;
  const x0 = Math.round(centerX - halfSpan);
  const x1 = Math.round(centerX + halfSpan);
  for (let x = x0; x <= x1; x++) {
    const edge = Math.min((x - x0) / 32, (x1 - x) / 32, 1);
    if (edge <= 0) continue;
    if (edge < 0.45 && (x & 1) === 0) continue;
    ctx.fillStyle = edge > 0.65 ? '#20222d' : '#13141c';
    ctx.fillRect(x, groundY, 1, 1);
    if (edge > 0.5 && (x % 7 === 0 || x % 11 === 0)) {
      ctx.fillStyle = '#101118';
      ctx.fillRect(x, groundY + 1, 2, 1);
    }
    if (edge > 0.72 && x % 13 === 0) {
      ctx.fillStyle = '#0c0d14';
      ctx.fillRect(x, groundY + 3, 3, 1);
    }
  }

  if (clashGlow > 0.08) {
    const span = Math.round(44 * clashGlow);
    const col1 = glowTint === 'violet' ? COL.m2 : COL.e0;
    const col2 = glowTint === 'violet' ? COL.m4 : COL.e2;
    for (let dx = -span; dx <= span; dx++) {
      const fall = 1 - Math.abs(dx) / (span + 1);
      if (fall * clashGlow > 0.55) {
        px(ctx, glowX + dx, groundY, col2, 1, 1);
      } else if (fall * clashGlow > 0.2 && (dx & 1) === 0) {
        px(ctx, glowX + dx, groundY, col1, 1, 1);
      }
    }
  }
}

// ── Fullscreen Pixelated Explosion & Bayer-Dithered Burn-Away Veil ─────────
// Renders the pure black veil + a jagged fiery golden/crimson/violet pixel
// shockwave expanding radially from the crossed swords. Behind the shockwave,
// pixels clear cleanly to alpha=0 via 4x4 Bayer dithering, dramatically
// revealing the live portfolio website underneath!

function renderExplosionVeil(
  pixels32: Uint32Array,
  w: number,
  h: number,
  ox: number,
  oy: number,
  blastAge: number, // 0 -> ~1.69s
  maxDist: number,
): void {
  // Phase 1 (0.00 -> 0.20s): blinding incandescent pixel core swells before tearing open
  // Phase 2 (0.18 -> 1.32s): jagged fiery shockwave sweeps outward; behind it, black burns away to transparent!
  const outerP = Math.min(1, blastAge / 1.05);
  const outerEase = 1 - Math.pow(1 - outerP, 2.25);
  const outerR = 10 + outerEase * (maxDist + 38);

  const holeP = Math.max(0, Math.min(1, (blastAge - 0.18) / 1.12));
  const holeEase = holeP * holeP * (3 - 2 * holeP);
  const holeR = holeEase * (maxDist + 48);

  // Fire ring cools gradually as it reaches the corners, leaving a long dramatic ember veil
  const heatFade = Math.max(0, 1 - Math.max(0, blastAge - 0.72) / 0.78);

  let idx = 0;
  for (let y = 0; y < h; y++) {
    const dy = y - oy;
    const bRow = (y & 3) << 2;
    for (let x = 0; x < w; x++, idx++) {
      const dx = x - ox;
      const dist = Math.hypot(dx, dy);

      // Coarse pixelated organic flame jaggedness (4x4 pixel clumps + directional rays)
      const angle = Math.atan2(dy, dx);
      const rays = Math.sin(angle * 7 + 0.6) * 4.5 + Math.cos(angle * 13 - 1.1) * 3.0;
      const clumpNoise = (hash2(x >> 2, y >> 2) - 0.5) * 14 + (hash2(x >> 1, y >> 1) - 0.5) * 5;
      const jaggedDist = dist + rays + clumpNoise;

      const bayer = BAYER4[bRow | (x & 3)] / 16; // 0..0.9375

      // 1. Inside the burned-out center -> transparent (live website shines through!)
      if (jaggedDist < holeR - 14) {
        pixels32[idx] = 0;
        continue;
      }

      // 2. Trailing dithered ember edge right behind the fire ring (transparent <-> fiery edge)
      if (jaggedDist < holeR) {
        const edgeFrac = (jaggedDist - (holeR - 14)) / 14; // 0 (inner transparent) -> 1 (fire edge)
        if (edgeFrac * heatFade <= bayer) {
          pixels32[idx] = 0;
        } else {
          pixels32[idx] = edgeFrac > 0.72 ? PX_EMBER : edgeFrac > 0.38 ? PX_CRIMSON : PX_VIOLET;
        }
        continue;
      }

      // 3. Active blazing pixel shockwave band between holeR and outerR
      if (jaggedDist < outerR) {
        const bandW = Math.max(10, outerR - holeR);
        const u = (jaggedDist - holeR) / bandW; // 0 (trailing) -> 1 (leading blast front)

        // As the blast cools near the outer corners, dither smoothly to transparent!
        if (heatFade < 0.85 && (1 - u * 0.4) * (1 - heatFade) > bayer) {
          pixels32[idx] = 0;
          continue;
        }

        // Layered dark-fantasy pixel explosion bands:
        // hot white-gold core -> ember orange -> blood crimson -> mystic violet / scorched ash rim
        if (u > 0.82 && heatFade > 0.35) {
          pixels32[idx] = bayer < 0.75 ? PX_CORE : PX_GOLD;
        } else if (u > 0.6) {
          pixels32[idx] = bayer < 0.55 ? PX_GOLD : PX_EMBER;
        } else if (u > 0.35) {
          pixels32[idx] = bayer < 0.6 ? PX_EMBER : PX_CRIMSON;
        } else if (u > 0.16) {
          pixels32[idx] = bayer < 0.55 ? PX_CRIMSON : PX_VIOLET;
        } else {
          pixels32[idx] = bayer < 0.5 ? PX_VIOLET : PX_ASH;
        }
        continue;
      }

      // 4. Unreached outer veil -> solid pure #000000 black (with tiny scorched outer edge dither)
      if (jaggedDist < outerR + 6 && heatFade > 0.25) {
        const rim = 1 - (jaggedDist - outerR) / 6;
        pixels32[idx] = rim > bayer ? PX_ASH : PX_BLACK;
      } else {
        pixels32[idx] = PX_BLACK;
      }
    }
  }
}

// ── Main Loader Controller ─────────────────────────────────────────────────

export function initDuelLoader(): void {
  const root = document.getElementById('duel-loader');
  const canvas = root?.querySelector<HTMLCanvasElement>('[data-duel-canvas]');
  const hud = root?.querySelector<HTMLElement>('[data-duel-hud]');
  const bar = root?.querySelector<HTMLElement>('[data-duel-bar]');
  const gate = root?.querySelector<HTMLElement>('[data-duel-gate]');
  const enterBtn = root?.querySelector<HTMLButtonElement>('[data-duel-enter]');
  const gateHint = root?.querySelector<HTMLElement>('[data-duel-gate-hint]');
  const soundBtn = root?.querySelector<HTMLButtonElement>('[data-duel-sound]');
  const soundLabel = root?.querySelector<HTMLElement>('[data-duel-sound-label]');
  if (!root || !canvas) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    root.remove();
    return;
  }

  let freezeAt: number | null = null;
  let forceGate = false;
  if (import.meta.env.DEV) {
    const param = new URLSearchParams(window.location.search).get('duel');
    if (param === 'gate') {
      forceGate = true;
    } else if (param !== null) {
      const parsed = Number.parseFloat(param);
      if (Number.isFinite(parsed) && parsed >= 0) freezeAt = parsed;
    }
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches && freezeAt === null;

  // Choose an integer pixel scale so every pixel stays razor-sharp edge-to-edge
  const vw = Math.max(320, window.innerWidth);
  const vh = Math.max(320, window.innerHeight);
  const pxScale = vw >= 1024 ? 4 : vw >= 640 ? 3 : 2;
  const W = Math.max(216, Math.ceil(vw / pxScale));
  const H = Math.max(128, Math.ceil(vh / pxScale));
  const centerX = Math.round(W / 2);
  const groundY = Math.round(H * 0.5 + 32);

  canvas.width = W;
  canvas.height = H;
  ctx.imageSmoothingEnabled = false;

  // Pre-allocate full-canvas pixel buffer for zero-GC explosion dissolve
  const veilImage = ctx.createImageData(W, H);
  const veil32 = new Uint32Array(veilImage.data.buffer);
  const blastOriginX = centerX;
  const blastOriginY = groundY - 54;
  const maxCornerDist = Math.hypot(Math.max(blastOriginX, W - blastOriginX), Math.max(blastOriginY, H - blastOriginY));

  const rng = makeRng(0x4b4e4947);
  const sparks: Spark[] = [];
  const firePuffs: FirePuff[] = [];
  const dust: Dust[] = [];
  const shockwaves: Shockwave[] = [];
  const flashes: ClashFlash[] = [];
  const slashes: SlashArc[] = [];
  const fired = new Set<number>();

  const ambient = Array.from({ length: 18 }, () => ({
    x: centerX - 105 + rng() * 210,
    y: groundY - 82 + rng() * 76,
    vy: -(4 + rng() * 7),
    vx: (rng() - 0.5) * 6,
    phase: rng() * Math.PI * 2,
    gold: rng() > 0.35,
  }));

  const initial = samplePoses(0);
  const capeL = initCape(centerX + initial.left.dx - 4, groundY - 35, 1);
  const capeR = initCape(centerX + initial.right.dx + 4, groundY - 35, -1);

  let simTime = 0;
  let idleTime = 0;
  let hitStop = 0;
  let shakeMag = 0;
  let clashGlow = 0;
  let clashGlowX = centerX;
  let clashGlowTint: 'gold' | 'violet' | 'grand' = 'gold';
  let exploded = false;
  let unlocked = false;
  let finished = false;
  let rafId = 0;
  let lastDashSfx = -1;
  let lastSlashSfx = -1;
  let phase: 'probing' | 'gated' | 'playing' = 'playing';
  let duelStartedAt = 0;

  // Real steel SFX + explosion audio (disabled in dev freeze-frame & reduced-motion modes)
  let audio: DuelAudio | null = null;

  const paintSoundBtn = () => {
    if (!soundBtn) return;
    if (!audio) {
      soundBtn.classList.add('is-hidden');
      return;
    }
    const allowed = audio.isAllowed();
    const active = audio.isActive();
    soundBtn.classList.toggle('is-muted', !allowed);
    soundBtn.classList.toggle('is-on', allowed);
    soundBtn.classList.toggle('is-blocked', allowed && !active);
    soundBtn.setAttribute('aria-pressed', String(allowed));
    if (soundLabel) {
      soundLabel.textContent = allowed ? 'Sound' : 'Muted';
    }
    if (gateHint) {
      gateHint.textContent = allowed ? 'Click or press any key · Sound on' : 'Click or press any key · Muted';
    }
  };
  const audioBase = root.dataset.audioBase ?? '/audio/';
  audio = freezeAt === null && !reducedMotion ? createDuelAudio(audioBase, paintSoundBtn) : null;
  paintSoundBtn();

  soundBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!audio) return;
    if (phase === 'playing' && audio.isAllowed() && !audio.isActive()) {
      void audio.unlock().then(() => paintSoundBtn());
    } else {
      const enabled = audio.toggleMute();
      setSound(enabled);
    }
    paintSoundBtn();
  });

  const spawnClash = (ev: DuelEvent) => {
    const ex = centerX + ev.dx;
    const ey = groundY + ev.dy;
    const power = ev.power ?? 1;
    const tint = ev.tint ?? 'gold';
    hitStop = power > 1.2 ? 0.1 : 0.055;
    shakeMag = power > 1.2 ? 3.0 : 1.4;
    clashGlow = Math.min(1.25, 0.75 * power);
    clashGlowX = ex;
    clashGlowTint = tint;
    if (power > 1.2) {
      hud?.classList.add('is-hidden');
      soundBtn?.classList.add('is-hidden');
    }
    audio?.playClash(power, tint);

    flashes.push({
      x: ex,
      y: ey,
      life: power > 1.2 ? 0.24 : 0.13,
      maxLife: power > 1.2 ? 0.24 : 0.13,
      radius: power > 1.2 ? 22 : 12,
      tint,
    });

    shockwaves.push({
      x: ex,
      y: ey,
      r: 3,
      maxR: power > 1.2 ? 46 : 20,
      life: power > 1.2 ? 0.34 : 0.19,
      maxLife: power > 1.2 ? 0.34 : 0.19,
      color: tint === 'violet' ? COL.m3 : COL.e1,
      core: tint === 'violet' ? COL.m5 : COL.e3,
    });

    const count = Math.round(24 * power);
    for (let i = 0; i < count; i++) {
      const ang = rng() * Math.PI * 2;
      const speed = (44 + rng() * 125) * (0.75 + power * 0.35);
      const isViolet = tint === 'violet' || (tint === 'grand' && i % 3 === 0);
      sparks.push({
        x: ex + (rng() - 0.5) * 3,
        y: ey + (rng() - 0.5) * 3,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed - 24,
        life: 0.28 + rng() * 0.44,
        maxLife: 0.72,
        color: isViolet ? COL.m3 : COL.e1,
        core: isViolet ? COL.m5 : COL.e3,
        size: rng() > 0.78 ? 2 : 1,
        gravity: 220,
        bounce: true,
      });
    }
  };

  const spawnExplosion = (ex: number, ey: number) => {
    exploded = true;
    shakeMag = 4.2;
    hud?.classList.add('is-hidden');
    soundBtn?.classList.add('is-hidden');
    audio?.playExplosion();

    // Huge layered shockwave rings radiating across the screen
    shockwaves.push(
      { x: ex, y: ey, r: 6, maxR: Math.round(maxCornerDist * 0.92), life: 0.85, maxLife: 0.85, color: COL.e2, core: COL.e3 },
      { x: ex, y: ey, r: 4, maxR: Math.round(maxCornerDist * 0.72), life: 1.0, maxLife: 1.0, color: COL.m3, core: COL.m5 },
    );

    flashes.push({
      x: ex,
      y: ey,
      life: 0.36,
      maxLife: 0.36,
      radius: 44,
      tint: 'grand',
    });

    // Crisp pixel-art fireball puffs riding the outward shockwave ring
    for (let i = 0; i < 36; i++) {
      const ang = (i / 36) * Math.PI * 2 + (rng() - 0.5) * 0.25;
      const speed = 75 + rng() * 160;
      firePuffs.push({
        x: ex + Math.cos(ang) * (6 + rng() * 12),
        y: ey + Math.sin(ang) * (6 + rng() * 12),
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed - 10,
        r: 2.5 + rng() * 2.5,
        maxR: 4.5 + rng() * 4.5,
        life: 0.45 + rng() * 0.6,
        maxLife: 1.05,
        violet: i % 4 === 0,
      });
    }

    // 85 glowing embers & steel sparks showering across the entire viewport as the site unveils!
    for (let i = 0; i < 85; i++) {
      const ang = rng() * Math.PI * 2;
      const speed = 26 + rng() * 200;
      const isViolet = i % 4 === 0;
      const longDrifter = i % 3 === 0;
      sparks.push({
        x: ex + (rng() - 0.5) * 14,
        y: ey + (rng() - 0.5) * 14,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed - (longDrifter ? 18 : 8),
        life: longDrifter ? 1.0 + rng() * 0.65 : 0.45 + rng() * 0.65,
        maxLife: 1.65,
        color: isViolet ? COL.m3 : rng() > 0.4 ? COL.e1 : COL.r4,
        core: isViolet ? COL.m5 : COL.e3,
        size: rng() > 0.7 ? 2 : 1,
        gravity: longDrifter ? 20 : 88,
        bounce: false,
      });
    }
  };

  const spawnDust = (x: number, y: number) => {
    for (let i = 0; i < 6; i++) {
      dust.push({
        x: x + (rng() - 0.5) * 10,
        y: y - 1 - rng() * 3,
        vx: (rng() - 0.5) * 28,
        vy: -(8 + rng() * 18),
        life: 0.22 + rng() * 0.22,
        maxLife: 0.44,
        color: rng() > 0.5 ? COL.s2 : COL.s1,
      });
    }
  };

  const triggerEventsUpTo = (t: number) => {
    for (let i = 0; i < EVENTS.length; i++) {
      if (fired.has(i)) continue;
      const ev = EVENTS[i];
      if (t >= ev.t) {
        fired.add(i);
        const ex = centerX + ev.dx;
        const ey = groundY + ev.dy;
        if (ev.kind === 'clash') {
          spawnClash(ev);
        } else if (ev.kind === 'explode') {
          spawnExplosion(ex, ey);
        } else if (ev.kind === 'dust') {
          spawnDust(ex, ey);
          if (simTime - lastDashSfx > 0.08) {
            lastDashSfx = simTime;
            audio?.playDash();
          }
        } else if (ev.kind === 'slashL' || ev.kind === 'slashR') {
          const isLeft = ev.kind === 'slashL';
          if (simTime - lastSlashSfx > 0.07) {
            lastSlashSfx = simTime;
            audio?.playSlash(ev.tint === 'violet' ? 'violet' : 'gold');
          }
          slashes.push({
            cx: ex,
            cy: ey,
            r: ev.r ?? 30,
            a0: isLeft ? ev.a0 ?? -2.2 : Math.PI - (ev.a0 ?? -2.2),
            a1: isLeft ? ev.a1 ?? -0.4 : Math.PI - (ev.a1 ?? -0.4),
            life: 0.16,
            maxLife: 0.16,
            palette: ev.tint === 'violet' ? [COL.m2, COL.m4, COL.m5] : [COL.r4, COL.e2, COL.e3],
          });
        }
      }
    }
  };

  const getActivePoses = () => {
    const poses = samplePoses(simTime);
    if (phase === 'playing') return poses;
    const breathL = Math.sin(idleTime * 2.4);
    const breathR = Math.sin(idleTime * 2.4 + 1.25);
    return {
      left: {
        ...poses.left,
        crouch: poses.left.crouch + breathL * 0.75,
        swordAngle: poses.left.swordAngle + breathL * 0.032,
      },
      right: {
        ...poses.right,
        crouch: poses.right.crouch + breathR * 0.75,
        swordAngle: poses.right.swordAngle + breathR * 0.032,
      },
    };
  };

  const stepIdle = (dt: number) => {
    idleTime += dt;
    const poses = getActivePoses();
    updateCape(capeL, centerX + poses.left.dx - 3 + poses.left.lean, groundY + poses.left.y - 34 + poses.left.crouch, groundY, 1, idleTime, dt);
    updateCape(capeR, centerX + poses.right.dx + 3 - poses.right.lean, groundY + poses.right.y - 34 + poses.right.crouch, groundY, -1, idleTime, dt);
    for (const a of ambient) {
      a.y += a.vy * dt;
      a.x += (a.vx + Math.sin(idleTime * 2 + a.phase) * 4) * dt;
      if (a.y < groundY - 88) {
        a.y = groundY - 2;
        a.x = centerX - 105 + rng() * 210;
      }
    }
  };

  const stepPhysics = (dt: number) => {
    const poses = samplePoses(simTime);
    updateCape(capeL, centerX + poses.left.dx - 3 + poses.left.lean, groundY + poses.left.y - 34 + poses.left.crouch, groundY, 1, simTime, dt);
    updateCape(capeR, centerX + poses.right.dx + 3 - poses.right.lean, groundY + poses.right.y - 34 + poses.right.crouch, groundY, -1, simTime, dt);

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life -= dt;
      if (s.life <= 0) {
        sparks.splice(i, 1);
        continue;
      }
      s.vy += s.gravity * dt;
      s.vx *= 1 - 1.35 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.bounce && s.y >= groundY) {
        s.y = groundY;
        s.vy = -Math.abs(s.vy) * 0.42;
        s.vx *= 0.65;
      }
    }

    for (let i = firePuffs.length - 1; i >= 0; i--) {
      const p = firePuffs[i];
      p.life -= dt;
      if (p.life <= 0) {
        firePuffs.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 2.6 * dt;
      p.vy *= 1 - 2.2 * dt;
      p.vy -= 14 * dt; // warm buoyant smoke rises gently
      const prog = 1 - p.life / p.maxLife;
      p.r = prog < 0.35 ? lerp(3, p.maxR, prog / 0.35) : lerp(p.maxR, 1, (prog - 0.35) / 0.65);
    }

    for (let i = dust.length - 1; i >= 0; i--) {
      const d = dust[i];
      d.life -= dt;
      if (d.life <= 0) {
        dust.splice(i, 1);
        continue;
      }
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vx *= 1 - 3 * dt;
    }

    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        shockwaves.splice(i, 1);
        continue;
      }
      const p = 1 - sw.life / sw.maxLife;
      sw.r = lerp(3, sw.maxR, 1 - (1 - p) * (1 - p));
    }

    for (let i = flashes.length - 1; i >= 0; i--) {
      flashes[i].life -= dt;
      if (flashes[i].life <= 0) flashes.splice(i, 1);
    }

    for (let i = slashes.length - 1; i >= 0; i--) {
      slashes[i].life -= dt;
      if (slashes[i].life <= 0) slashes.splice(i, 1);
    }

    for (const a of ambient) {
      a.y += a.vy * dt;
      a.x += (a.vx + Math.sin(simTime * 2 + a.phase) * 4) * dt;
      if (a.y < groundY - 88) {
        a.y = groundY - 2;
        a.x = centerX - 105 + rng() * 210;
      }
    }

    shakeMag = Math.max(0, shakeMag - dt * 10.5);
    clashGlow = Math.max(0, clashGlow - dt * 2.8);
  };

  const render = () => {
    const blastAge = exploded ? simTime - BLAST_START : -1;

    // 1. Background layer: pure #000000 before explosion -> Bayer-dithered burning veil during explosion!
    if (!exploded) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, W, H);
    } else if (blastAge < 1.5) {
      renderExplosionVeil(veil32, W, H, blastOriginX, blastOriginY, blastAge, maxCornerDist);
      ctx.putImageData(veilImage, 0, 0);
    } else {
      ctx.clearRect(0, 0, W, H);
    }

    ctx.save();
    if (shakeMag > 0.1 && !reducedMotion) {
      const sx = Math.round((rng() - 0.5) * 2 * shakeMag);
      const sy = Math.round((rng() - 0.5) * 2 * shakeMag);
      ctx.translate(sx, sy);
    }

    // 2. Duel scene (knights, ground, slashes) — stays crisp until consumed by the explosion wave!
    const knightAlpha = !exploded ? 1 : Math.max(0, 1 - blastAge / 0.28);
    if (knightAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha = knightAlpha;
      const animT = phase === 'playing' ? simTime : idleTime;

      for (const a of ambient) {
        const blink = 0.5 + 0.5 * Math.sin(animT * 5 + a.phase);
        if (blink > 0.35) {
          px(ctx, a.x, a.y, a.gold ? (blink > 0.75 ? COL.e1 : COL.e0) : blink > 0.75 ? COL.m3 : COL.m1, 1, 1);
        }
      }

      drawGround(ctx, centerX, groundY, clashGlow, clashGlowX, clashGlowTint);

      for (const d of dust) {
        px(ctx, d.x, d.y, d.color, d.life > 0.2 ? 2 : 1, 1);
      }

      for (const s of slashes) drawSlashArc(ctx, s);

      const poses = getActivePoses();
      drawKnight(ctx, poses.left, centerX, groundY, capeL, 1, animT, clashGlow);
      drawKnight(ctx, poses.right, centerX, groundY, capeR, -1, animT, clashGlow);

      ctx.restore();
    }

    // 3. Expanding pixel fireballs & smoke clouds erupting across the newly revealed website!
    for (const p of firePuffs) {
      const ratio = p.life / p.maxLife;
      if (p.r < 1) continue;
      let fill: string;
      let inner: string | null = null;
      if (ratio > 0.72) {
        fill = p.violet ? COL.m4 : COL.e2;
        inner = p.violet ? COL.m5 : COL.e3;
      } else if (ratio > 0.45) {
        fill = p.violet ? COL.m3 : COL.e1;
        inner = p.violet ? COL.m4 : COL.e2;
      } else if (ratio > 0.22) {
        fill = p.violet ? COL.m1 : COL.r2;
      } else {
        fill = '#181722';
      }
      ctx.globalAlpha = ratio < 0.28 ? ratio / 0.28 : 1;
      drawPixelDisc(ctx, p.x, p.y, p.r, fill);
      if (inner && p.r > 2.5) {
        drawPixelDisc(ctx, p.x - 1, p.y - 1, p.r * 0.55, inner);
      }
    }
    ctx.globalAlpha = 1;

    // 4. Shockwave rings & clash star bursts
    for (const sw of shockwaves) {
      const ratio = sw.life / sw.maxLife;
      ctx.globalAlpha = Math.min(1, ratio * 1.4);
      drawPixelRing(ctx, sw.x, sw.y, sw.r, ratio > 0.5 ? sw.core : sw.color);
      if (ratio > 0.35 && sw.r > 5) {
        drawPixelRing(ctx, sw.x, sw.y, sw.r - 1, sw.color);
      }
    }
    ctx.globalAlpha = 1;

    for (const f of flashes) drawClashFlash(ctx, f);

    // 5. Flying metallic clash sparks & lingering floating embers over the revealed hero
    for (const s of sparks) {
      const ratio = s.life / s.maxLife;
      const hot = ratio > 0.45;
      ctx.globalAlpha = ratio < 0.25 ? ratio / 0.25 : 1;
      const tail1X = s.x - s.vx * 0.015;
      const tail1Y = s.y - s.vy * 0.015;
      const tail2X = s.x - s.vx * 0.03;
      const tail2Y = s.y - s.vy * 0.03;
      px(ctx, tail2X, tail2Y, COL.e0, 1, 1);
      px(ctx, tail1X, tail1Y, s.color, 1, 1);
      px(ctx, s.x, s.y, hot ? s.core : s.color, s.size, s.size);
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    if (bar && !exploded) {
      const pct = Math.min(100, (simTime / BLAST_START) * 100);
      bar.style.width = `${pct.toFixed(1)}%`;
    }
  };

  const unlockPage = () => {
    if (unlocked) return;
    unlocked = true;
    document.documentElement.classList.remove('is-locked');
    root.classList.add('is-revealing');
  };

  const finish = (skipped = false) => {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(rafId);
    unlockPage();
    root.classList.remove('is-probing', 'is-gated');
    gate?.setAttribute('aria-hidden', 'true');
    root.classList.add('is-done');
    audio?.fadeOutAndClose(skipped ? 110 : 280);
    window.removeEventListener('keydown', onKey);
    window.setTimeout(() => root.remove(), 350);
  };

  const enterGate = () => {
    if (finished || phase === 'playing') return;
    phase = 'gated';
    root.classList.remove('is-probing');
    root.classList.add('is-gated');
    gate?.setAttribute('aria-hidden', 'false');
    paintSoundBtn();
    enterBtn?.focus({ preventScroll: true });
  };

  const startDuel = (fromGesture: boolean) => {
    if (finished || phase === 'playing') return;
    phase = 'playing';
    duelStartedAt = performance.now();
    root.classList.remove('is-probing', 'is-gated');
    gate?.setAttribute('aria-hidden', 'true');
    if (fromGesture) {
      unlockSound();
      if (audio && audio.isAllowed()) {
        if (audio.isActive()) {
          audio.playUnsheathe();
        } else {
          void audio.unlock().then((ok) => {
            paintSoundBtn();
            if (ok && !finished) audio.playUnsheathe();
          });
        }
      }
    }
    paintSoundBtn();
  };

  const IGNORED_GATE_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'Tab', 'CapsLock', 'Dead', 'Process']);

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'm' || e.key === 'M') {
      if (audio) {
        const enabled = audio.toggleMute();
        setSound(enabled);
        paintSoundBtn();
      }
      return;
    }
    if (e.key === 'Escape') {
      finish(true);
      return;
    }
    if (phase !== 'playing') {
      if (e.target === soundBtn) return;
      if (e.ctrlKey || e.metaKey || e.altKey || IGNORED_GATE_KEYS.has(e.key) || /^F\d+$/.test(e.key)) return;
      e.preventDefault();
      startDuel(true);
      return;
    }
    if (performance.now() - duelStartedAt < 400) return;
    if (e.key === ' ' || e.key === 'Enter') {
      finish(true);
    }
  };

  if (freezeAt === null) {
    document.documentElement.classList.add('is-locked');
    let lastUnlockMs = 0;

    enterBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      startDuel(true);
    });

    const onPointerDown = (e: PointerEvent) => {
      if (soundBtn && e.target instanceof Node && soundBtn.contains(e.target)) return;
      if (audio && audio.isAllowed() && !audio.isActive()) {
        void audio.unlock().then(() => paintSoundBtn());
        lastUnlockMs = performance.now();
      }
      unlockSound();
    };
    root.addEventListener('pointerdown', onPointerDown, true);
    root.addEventListener('click', () => {
      if (phase !== 'playing') {
        startDuel(true);
        return;
      }
      // Ignore the click belonging to the gesture that just entered or unlocked browser audio
      if (performance.now() - duelStartedAt < 450 || performance.now() - lastUnlockMs < 400) return;
      if (audio && audio.isAllowed() && !audio.isActive()) {
        void audio.unlock().then(() => paintSoundBtn());
        lastUnlockMs = performance.now();
        return;
      }
      finish(true);
    });
    window.addEventListener('keydown', onKey);
  }

  // Decide whether browser autoplay allows launching straight into the duel with sound,
  // or if we should hold the atmospheric standoff gate until a single click/keypress unlocks audio.
  if (freezeAt === null && !reducedMotion) {
    if (forceGate) {
      phase = 'gated';
      root.classList.add('is-gated');
      gate?.setAttribute('aria-hidden', 'false');
    } else if (audio && audio.isAllowed() && !audio.isActive()) {
      phase = 'probing';
      root.classList.add('is-probing');
      void audio.probeAutoplay(110).then((canAutoplay) => {
        if (finished || phase !== 'probing') return;
        if (canAutoplay) {
          startDuel(false);
        } else {
          enterGate();
        }
      });
    } else {
      phase = 'playing';
      duelStartedAt = performance.now();
    }
  }

  // Paint frame 0 solid black BEFORE dropping CSS black fallback -> zero flicker!
  if (phase === 'playing') triggerEventsUpTo(0);
  render();
  root.classList.add('is-canvas-ready');
  if (phase === 'gated') {
    enterBtn?.focus({ preventScroll: true });
  }

  if (freezeAt !== null) {
    const dt = 1 / 60;
    const target = Math.min(TOTAL_DURATION, freezeAt);
    while (simTime < target) {
      simTime = Math.min(target, simTime + dt);
      triggerEventsUpTo(simTime);
      stepPhysics(dt);
    }
    render();
    return;
  }

  if (reducedMotion) {
    const dt = 1 / 60;
    while (simTime < DUEL_CLIMAX) {
      simTime = Math.min(DUEL_CLIMAX, simTime + dt);
      triggerEventsUpTo(simTime);
      stepPhysics(dt);
    }
    render();
    window.setTimeout(() => finish(false), 900);
    return;
  }

  let lastNow = performance.now();
  const loop = (now: number) => {
    if (finished) return;
    const rawDt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;

    if (phase !== 'playing') {
      stepIdle(rawDt);
      render();
      rafId = requestAnimationFrame(loop);
      return;
    }

    if (hitStop > 0) {
      hitStop = Math.max(0, hitStop - rawDt);
      stepPhysics(rawDt * 0.25);
    } else {
      simTime += rawDt;
      triggerEventsUpTo(simTime);
      stepPhysics(rawDt);
    }

    // Unlock interaction as soon as the explosion opens the center of the hero!
    if (exploded && simTime >= BLAST_START + 0.55) {
      unlockPage();
    }

    render();

    if (simTime >= TOTAL_DURATION) {
      finish();
      return;
    }
    rafId = requestAnimationFrame(loop);
  };

  rafId = requestAnimationFrame(loop);
}
