/**
 * Adventure Mode art: the bestiary (Restless Skeleton, Cursed Crow, the
 * Forgotten Guardian), the Hollow Crypt's stonework and traps, environmental
 * storytelling props, pickups and relics. Characters are drawn as parametric
 * poses and then outlined, so every frame shares one silhouette language.
 */
import { Pixmap, bayer, rng, valueNoise, fbm, withAlpha, type Color } from '../lib/pixmap.ts';
import { P } from './palette.ts';
import { itemIcon, type RampName } from './items.ts';

// ── Drawing helpers ───────────────────────────────────────────────────────

/** A limb: a thick line with round caps. */
function limb(img: Pixmap, x0: number, y0: number, x1: number, y1: number, r: number, c: Color): void {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    img.disc(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r, c);
  }
}

function ellipse(img: Pixmap, cx: number, cy: number, rx: number, ry: number, c: Color): void {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++)
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) img.set(x, y, c);
}

// ── Restless Skeleton (24x28, feet at the bottom centre) ──────────────────

interface SkelPose {
  bob?: number;
  /** Hip-relative knee and foot offsets for the back and front legs. */
  legs: [number, number, number, number, number, number, number, number];
  arm: 'rest' | 'raise' | 'strike' | 'follow' | 'flail';
  skull?: [number, number];
  tilt?: number;
}

function skeleton(p: SkelPose): Pixmap {
  const img = new Pixmap(24, 28);
  const bob = p.bob ?? 0;
  const tilt = p.tilt ?? 0;
  const hipX = 11;
  const hipY = 19 + bob;
  const [bkx, bky, bfx, bfy, fkx, fky, ffx, ffy] = p.legs;
  // Back leg (shadowed), then front leg.
  limb(img, hipX - 1, hipY, hipX - 1 + bkx, hipY + bky, 0.6, P.par1);
  limb(img, hipX - 1 + bkx, hipY + bky, hipX - 1 + bfx, 27 - bfy, 0.6, P.par1);
  img.hline(hipX - 2 + bfx, hipX + bfx, 27 - bfy, P.par1);
  // Tattered loincloth.
  img.rect(hipX - 2, hipY - 1, 5, 3, P.red2);
  img.set(hipX - 1, hipY + 2, P.red2);
  img.set(hipX + 2, hipY + 2, P.red3);
  limb(img, hipX + 1, hipY, hipX + 1 + fkx, hipY + fky, 0.6, P.par2);
  limb(img, hipX + 1 + fkx, hipY + fky, hipX + 1 + ffx, 27 - ffy, 0.6, P.par2);
  img.hline(hipX + ffx, hipX + 2 + ffx, 27 - ffy, P.par3);
  // Pelvis and spine.
  img.rect(hipX - 1, hipY - 1, 4, 2, P.par2);
  const sx = hipX + tilt;
  img.vline(sx, hipY - 8, hipY - 1, P.par1);
  // Ribcage: three ribs, lit from the moon side (right).
  for (let i = 0; i < 3; i++) {
    const y = hipY - 8 + i * 2;
    img.hline(sx - 3 + (i === 2 ? 1 : 0), sx + 3 - (i === 2 ? 1 : 0), y, P.par2);
    img.set(sx + 3 - (i === 2 ? 1 : 0), y, P.par3);
    img.set(sx - 3 + (i === 2 ? 1 : 0), y, P.par1);
  }
  img.hline(sx - 4, sx + 4, hipY - 9, P.par2); // collarbone
  // Ragged red scarf at the neck: the same cloth as the wanderer, rotted.
  img.hline(sx - 2, sx + 2, hipY - 10, P.red3);
  img.set(sx - 3, hipY - 9, P.red2);
  img.set(sx - 4, hipY - 8, P.red2);
  // Back arm.
  limb(img, sx - 4, hipY - 9, sx - 5, hipY - 5, 0.5, P.par1);
  limb(img, sx - 5, hipY - 5, sx - 4, hipY - 2, 0.5, P.par1);
  // Front arm and the rusted blade.
  const shX = sx + 4;
  const shY = hipY - 9;
  const blade = (x0: number, y0: number, x1: number, y1: number) => {
    img.line(x0, y0, x1, y1, P.steel4);
    img.line(x0 + (y1 === y0 ? 0 : 1), y0 + (y1 === y0 ? 1 : 0), x1 + (y1 === y0 ? 0 : 1), y1 + (y1 === y0 ? 1 : 0), P.st4);
    img.set(x1, y1, P.steel6);
  };
  if (p.arm === 'rest') {
    limb(img, shX, shY, shX + 1, shY + 4, 0.5, P.par2);
    limb(img, shX + 1, shY + 4, shX + 3, shY + 6, 0.5, P.par2);
    img.set(shX + 3, shY + 6, P.gold2);
    blade(shX + 4, shY + 7, shX + 8, shY + 11);
  } else if (p.arm === 'raise') {
    limb(img, shX, shY, shX + 1, shY - 3, 0.5, P.par2);
    limb(img, shX + 1, shY - 3, shX + 1, shY - 6, 0.5, P.par3);
    img.set(shX + 1, shY - 7, P.gold2);
    blade(shX + 1, shY - 8, shX - 3, shY - 15);
    // The glint that says it is about to fall.
    img.set(shX - 3, shY - 16, P.par4);
    img.set(shX - 4, shY - 15, P.par4);
    img.set(shX - 2, shY - 15, P.par3);
  } else if (p.arm === 'strike') {
    limb(img, shX, shY, shX + 3, shY + 1, 0.5, P.par2);
    limb(img, shX + 3, shY + 1, shX + 6, shY + 1, 0.5, P.par3);
    img.set(shX + 7, shY + 1, P.gold2);
    blade(shX + 8, shY + 1, shX + 12, shY + 3);
  } else if (p.arm === 'follow') {
    limb(img, shX, shY, shX + 2, shY + 4, 0.5, P.par2);
    limb(img, shX + 2, shY + 4, shX + 4, shY + 7, 0.5, P.par2);
    img.set(shX + 4, shY + 8, P.gold2);
    blade(shX + 5, shY + 9, shX + 8, shY + 12);
  } else {
    limb(img, shX, shY, shX + 2, shY - 3, 0.5, P.par2);
    limb(img, shX + 2, shY - 3, shX + 4, shY - 5, 0.5, P.par2);
  }
  // Skull with ember eyes.
  const [kx, ky] = p.skull ?? [0, 0];
  const cx = sx + 1 + kx;
  const cy = hipY - 14 + ky;
  ellipse(img, cx, cy, 3.4, 3.1, P.par3);
  ellipse(img, cx - 1, cy + 1, 2.4, 2.2, P.par2);
  img.rect(cx - 2, cy + 2, 5, 2, P.par2);
  img.set(cx - 1, cy + 3, P.abyss);
  img.set(cx + 1, cy + 3, P.abyss);
  img.set(cx, cy, P.abyss);
  img.set(cx + 2, cy, P.abyss);
  img.set(cx, cy - 1, P.red5);
  img.set(cx + 2, cy - 1, P.red5);
  img.set(cx + 2, cy - 2, P.par4);
  img.outline(P.abyss);
  return img;
}

const LEGS = {
  stand: [-1, 4, -1, 0, 1, 4, 1, 0],
  walk0: [-3, 4, -4, 0, 2, 4, 3, 0],
  walk1: [-1, 4, -1, 0, 1, 4, 1, 0],
  walk2: [2, 4, 3, 0, -2, 4, -3, 0],
  walk3: [0, 4, 0, 1, 0, 4, 0, 0],
  lunge: [-3, 4, -5, 0, 3, 3, 4, 0],
} as const;

export function skeletonFrames(): Record<string, Pixmap[]> {
  const L = (k: keyof typeof LEGS) => [...LEGS[k]] as SkelPose['legs'];
  const idle = [skeleton({ legs: L('stand'), arm: 'rest' }), skeleton({ legs: L('stand'), arm: 'rest', bob: 1, skull: [0, 0] })];
  const walk = (['walk0', 'walk1', 'walk2', 'walk3'] as const).map((k, i) => skeleton({ legs: L(k), arm: 'rest', bob: i % 2 }));
  const windup = [skeleton({ legs: L('stand'), arm: 'raise', tilt: -1, skull: [-1, 0] })];
  const strike = [skeleton({ legs: L('lunge'), arm: 'strike', tilt: 1, skull: [1, 1] }), skeleton({ legs: L('lunge'), arm: 'follow', tilt: 1, bob: 1 })];
  const hurt = [skeleton({ legs: L('stand'), arm: 'flail', tilt: -1, skull: [-2, -1] })];
  // Death: the skull pops loose, the frame folds, then a pile of bones.
  const d0 = skeleton({ legs: L('stand'), arm: 'flail', tilt: -1, skull: [-1, -4] });
  const d1 = skeleton({ legs: [-3, 2, -5, 0, 3, 2, 5, 0], arm: 'flail', bob: 4, skull: [-3, -2] });
  const pile = new Pixmap(24, 28);
  for (const [x0, y0, x1, y1] of [
    [4, 26, 12, 24], [9, 27, 18, 25], [6, 24, 15, 27], [12, 26, 20, 26], [3, 27, 8, 26],
  ] as const)
    limb(pile, x0, y0, x1, y1, 0.5, (x0 + y1) % 2 ? P.par2 : P.par1);
  ellipse(pile, 15, 23, 3, 2.6, P.par3);
  pile.set(14, 23, P.abyss);
  pile.set(16, 23, P.abyss);
  pile.rect(5, 25, 4, 2, P.red2);
  pile.outline(P.abyss);
  const d2 = pile.crop(0, 0, 24, 28);
  return { idle, walk, windup, strike, hurt, death: [d0, d1, d2] };
}

// ── Cursed Crow (16x12) ───────────────────────────────────────────────────

/** Filled triangle (pixel centres inside the three edges). */
function tri(img: Pixmap, a: readonly [number, number], b: readonly [number, number], c: readonly [number, number], col: Color): void {
  const x0 = Math.floor(Math.min(a[0], b[0], c[0]));
  const x1 = Math.ceil(Math.max(a[0], b[0], c[0]));
  const y0 = Math.floor(Math.min(a[1], b[1], c[1]));
  const y1 = Math.ceil(Math.max(a[1], b[1], c[1]));
  const edge = (p: readonly [number, number], q: readonly [number, number], x: number, y: number) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
  const area = edge(a, b, c[0], c[1]);
  if (area === 0) return;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const w0 = edge(b, c, x, y) / area;
      const w1 = edge(c, a, x, y) / area;
      const w2 = edge(a, b, x, y) / area;
      if (w0 >= -0.02 && w1 >= -0.02 && w2 >= -0.02) img.set(x, y, col);
    }
}

export function crowFrames(): Record<string, Pixmap[]> {
  const body = (img: Pixmap, dive: boolean) => {
    // Tail fan, body, head with a red eye and a pale beak (facing right).
    tri(img, [0, dive ? 5 : 6], [0, dive ? 8 : 9], [5, 7], P.st1);
    img.line(0, dive ? 8 : 9, 4, 8, P.st0);
    ellipse(img, 7.5, 7.5, 4.5, 2.2, P.st2);
    img.hline(5, 10, 9, P.st0);
    img.disc(12, dive ? 7 : 6, 2.2, P.st2);
    const hy = dive ? 7 : 6;
    tri(img, [14, hy - 0.5], [16, hy + 0.5], [14, hy + 1.5], P.st5);
    img.set(15, hy + 1, P.st4);
    img.set(13, hy - 1, P.red5);
    // Purple sheen along the back.
    for (let x = 6; x < 10; x++) if (x % 2 === 0) img.set(x, 6, P.mys2);
  };
  const wing = (img: Pixmap, pose: 0 | 1 | 2) => {
    if (pose === 0) {
      // Far wing peeks above the near one on the upstroke.
      tri(img, [8, 6], [11, 6], [10, 0], P.st0);
      tri(img, [6, 6], [10, 6], [4, 0], P.st1);
      img.line(10, 6, 4, 0, P.st4);
      for (const [x, y] of [[5, 2], [6, 4], [7, 5]]) img.set(x, y, P.mys1);
    } else if (pose === 1) {
      tri(img, [6, 6], [10, 6], [1, 3], P.st1);
      img.line(10, 6, 1, 3, P.st4);
      for (const [x, y] of [[3, 5], [5, 6], [7, 6]]) img.set(x, y, P.mys1);
    } else {
      tri(img, [6, 7], [10, 7], [5, 11], P.st1);
      img.line(10, 7, 5, 11, P.st4);
      img.set(7, 10, P.mys1);
    }
  };
  const fly = (pose: 0 | 1 | 2) => {
    const img = new Pixmap(16, 12);
    body(img, false);
    wing(img, pose);
    img.outline(P.abyss);
    return img;
  };
  const dive = () => {
    const img = new Pixmap(16, 12);
    body(img, true);
    // Wings folded tight for the dive, a streak of sheen along them.
    tri(img, [3, 6], [10, 6], [2, 8], P.st1);
    img.line(10, 6, 3, 6, P.st3);
    img.set(6, 7, P.mys2);
    img.outline(P.abyss);
    return img;
  };
  const perch = (look: number) => {
    const img = new Pixmap(16, 12);
    // Upright on a ledge: tail down, head up, the red eye watching.
    img.line(5, 8, 3, 11, P.st1);
    ellipse(img, 7, 7, 3, 2.8, P.st2);
    img.line(5, 6, 8, 9, P.st3);
    img.disc(9 + look * 0.5, 3.5, 2, P.st2);
    if (look >= 0) {
      tri(img, [11, 3], [13, 4], [11, 4.5], P.st5);
      img.set(10, 3, P.red5);
    } else {
      tri(img, [8, 3], [6, 4], [8, 4.5], P.st5);
      img.set(8, 3, P.red5);
    }
    img.set(6, 10, P.st5);
    img.set(8, 10, P.st5);
    img.set(6, 11, P.st4);
    img.set(8, 11, P.st4);
    img.outline(P.abyss);
    return img;
  };
  return { fly: [fly(0), fly(1), fly(2), fly(1)], dive: [dive()], hurt: [fly(2)], perch: [perch(0), perch(-1)] };
}

// ── The Forgotten Guardian (64x52, body centred) ────────────────────────────────────────

interface GuardPose {
  bob?: number;
  lean?: number;
  sword: 'rest' | 'raise' | 'slam' | 'thrust' | 'drag' | 'none';
  stance?: 'wide' | 'stand' | 'kneel' | 'lunge';
  core?: number; // ember core brightness 0..2
}

function guardian(p: GuardPose): Pixmap {
  const img = new Pixmap(64, 52);
  const bob = p.bob ?? 0;
  const lean = p.lean ?? 0;
  const cx = 30 + lean;
  const top = 14 + bob;
  const stance = p.stance ?? 'stand';
  // Tattered cape behind.
  for (let y = top + 4; y < 48; y++) {
    const w = 6 + Math.floor((y - top) * 0.25);
    for (let x = cx - 9 - Math.floor(w / 3); x < cx - 2; x++) {
      if (y > 43 && bayer(x, y) < 0.5) continue;
      img.set(x, y, x < cx - 7 ? P.red1 : P.red2);
    }
  }
  // Legs.
  const legs = (bx: number, fx: number, kneel = false) => {
    const hipY = top + 22;
    if (kneel) {
      limb(img, cx - 3, hipY, cx - 6, hipY + 7, 2.2, P.st3);
      limb(img, cx - 6, hipY + 7, cx - 8, 50, 2, P.st2);
      limb(img, cx + 3, hipY, cx + 8, hipY + 4, 2.4, P.st4);
      limb(img, cx + 8, hipY + 4, cx + 8, 50, 2.2, P.st3);
      img.rect(cx + 6, 49, 6, 2, P.st4);
      return;
    }
    limb(img, cx - 3, hipY, cx - 3 + bx, hipY + 6, 2.4, P.st3);
    limb(img, cx - 3 + bx, hipY + 6, cx - 4 + bx, 49, 2.2, P.st2);
    img.rect(cx - 7 + bx, 49, 6, 2, P.st3);
    limb(img, cx + 3, hipY, cx + 3 + fx, hipY + 6, 2.4, P.st4);
    limb(img, cx + 3 + fx, hipY + 6, cx + 4 + fx, 49, 2.2, P.st3);
    img.rect(cx + 1 + fx, 49, 7, 2, P.st4);
    img.hline(cx + 1 + fx, cx + 7 + fx, 49, P.st6);
    // Knee guards.
    img.disc(cx - 3 + bx, hipY + 6, 1.6, P.st5);
    img.disc(cx + 3 + fx, hipY + 6, 1.8, P.st6);
  };
  if (stance === 'kneel') legs(0, 0, true);
  else if (stance === 'wide') legs(-3, 3);
  else if (stance === 'lunge') legs(-6, 5);
  else legs(-1, 1);
  // Torso: breastplate with gold trim and the ember core.
  for (let y = top + 6; y < top + 23; y++) {
    const half = 7 - Math.max(0, y - (top + 17)) * 0.6;
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      const lit = x > cx + 2;
      img.set(x, y, lit ? P.st5 : x < cx - 4 ? P.st3 : P.st4);
    }
  }
  img.hline(cx - 6, cx + 6, top + 16, P.gold2);
  img.hline(cx - 5, cx + 5, top + 22, P.gold1);
  const core = p.core ?? 1;
  img.disc(cx + 1, top + 11, 2.2, core > 1 ? P.fire4 : core > 0 ? P.fire3 : P.fire1);
  img.set(cx + 1, top + 11, core > 1 ? P.fire6 : P.fire5);
  // Pauldrons with spikes.
  for (const [sx, c] of [[cx - 7, P.st4], [cx + 7, P.st6]] as const) {
    ellipse(img, sx, top + 7, 4.2, 3.2, c);
    img.set(sx, top + 3, P.st5);
    img.set(sx, top + 2, P.st6);
  }
  img.hline(cx + 4, cx + 10, top + 5, P.st7);
  // Helm: tall, horned, with a glowing visor slit.
  const hx = cx + 1;
  const hy = top - 2;
  img.rect(hx - 4, hy - 6, 9, 9, P.st3);
  img.rect(hx - 3, hy - 8, 7, 3, P.st4);
  img.vline(hx + 3, hy - 7, hy + 2, P.st5);
  img.hline(hx - 2, hx + 4, hy - 2, core > 1 ? P.fire5 : P.fire3);
  img.set(hx + 2, hy - 2, P.fire6);
  limb(img, hx - 4, hy - 5, hx - 8, hy - 11, 0.6, P.par2);
  limb(img, hx + 5, hy - 5, hx + 9, hy - 11, 0.6, P.par3);
  img.set(hx - 9, hy - 12, P.par3);
  img.set(hx + 10, hy - 12, P.par4);
  // The greatsword: a stone-grey blade four pixels wide.
  const blade = (x0: number, y0: number, x1: number, y1: number) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const nx = -(y1 - y0) / len;
    const ny = (x1 - x0) / len;
    limb(img, x0, y0, x1, y1, 1.6, P.st5);
    img.line(x0 + nx, y0 + ny, x1 + nx, y1 + ny, P.steel5);
    img.line(x0, y0, x1, y1, P.st7);
  };
  const hand = (x: number, y: number) => img.disc(x, y, 2, P.st5);
  switch (p.sword) {
    case 'rest':
      blade(cx + 10, top + 14, cx + 13, 49);
      img.rect(cx + 6, top + 12, 9, 2, P.gold2);
      hand(cx + 9, top + 11);
      break;
    case 'raise':
      blade(cx + 2, top - 1, cx - 6, top - 13 - bob);
      img.rect(cx + 1, top, 6, 2, P.gold2);
      hand(cx + 4, top + 1);
      break;
    case 'slam':
      blade(cx + 12, top + 18, cx + 28, 48);
      img.set(cx + 29, 49, P.steel6);
      img.rect(cx + 8, top + 15, 6, 2, P.gold2);
      hand(cx + 10, top + 15);
      break;
    case 'thrust':
      blade(cx + 12, top + 13, cx + 28, top + 13);
      // A tapering point.
      img.vline(cx + 29, top + 12, top + 14, P.st6);
      img.set(cx + 29, top + 12, P.steel5);
      img.vline(cx + 30, top + 12, top + 14, P.steel5);
      img.set(cx + 31, top + 13, P.steel6);
      img.set(cx + 32, top + 13, P.par4);
      img.rect(cx + 8, top + 11, 2, 5, P.gold2);
      hand(cx + 8, top + 13);
      break;
    case 'drag':
      blade(cx - 6, top + 16, cx - 16, 48);
      hand(cx - 5, top + 15);
      break;
    default:
      break;
  }
  img.outline(P.abyss);
  return img;
}

export function guardianFrames(): Record<string, Pixmap[]> {
  const idle = [guardian({ sword: 'rest' }), guardian({ sword: 'rest', bob: 1 })];
  const walk = [guardian({ sword: 'drag', stance: 'wide' }), guardian({ sword: 'drag', stance: 'stand', bob: 1 })];
  const raise = [guardian({ sword: 'raise', stance: 'wide', core: 2, bob: -1 })];
  const slam = [guardian({ sword: 'slam', stance: 'wide', lean: 2, bob: 1, core: 2 })];
  const crouch = [guardian({ sword: 'thrust', stance: 'wide', bob: 3, lean: -2, core: 2 })];
  const charge = [guardian({ sword: 'thrust', stance: 'lunge', lean: 3, bob: 1, core: 2 })];
  const stagger = [guardian({ sword: 'drag', stance: 'kneel', bob: 6, core: 0 })];
  // Defeat: kneel, the core gutters, the armour falls apart into rubble.
  const kneel = guardian({ sword: 'rest', stance: 'kneel', bob: 6, core: 0 });
  const rubble = new Pixmap(64, 52);
  const r = rng(707);
  for (let i = 0; i < 26; i++) {
    const x = 16 + r() * 30;
    const y = 44 + r() * 6;
    ellipse(rubble, x, y, 1.5 + r() * 2.5, 1 + r() * 1.5, [P.st3, P.st4, P.st5, P.st2][i % 4]);
  }
  // The greatsword stays planted in the ground.
  for (let y = 22; y < 50; y++) {
    rubble.set(39, y, P.st6);
    rubble.set(40, y, P.steel5);
    rubble.set(38, y, P.st5);
  }
  rubble.rect(35, 21, 9, 2, P.gold2);
  rubble.rect(38, 17, 3, 4, P.st5);
  ellipse(rubble, 26, 44, 4, 3, P.st4);
  rubble.hline(24, 29, 43, P.fire1);
  rubble.outline(P.abyss);
  return { idle, walk, raise, slam, crouch, charge, stagger, death: [kneel, rubble] };
}

/** Shockwave rolling along the ground from the Guardian's slam (3 frames). */
export function shockFrames(): Pixmap[] {
  return [0, 1, 2].map((f) => {
    const img = new Pixmap(16, 12);
    const h = [7, 11, 6][f];
    for (let x = 0; x < 16; x++) {
      const k = Math.sin((x / 15) * Math.PI);
      const top = 12 - Math.round(h * k);
      for (let y = top; y < 12; y++) {
        const t = (y - top) / Math.max(1, 12 - top);
        if (bayer(x + f, y) < 0.25 + t * 0.2 && y > top + 1) continue;
        img.put(x, y, t < 0.25 ? P.fire5 : t < 0.6 ? P.fire3 : P.fire1);
      }
    }
    return img;
  });
}

// ── The Hollow Crypt: stonework, traps and doors ──────────────────────────

const T = 16;

/**
 * Large irregular masonry, painted as a 32x32 sheet so stones span tile
 * borders, then cut into four 16px tiles picked by (col & 1, row & 1).
 * Tone 0 is the far wall, 1 the floor mass, 2 the walls you collide with.
 */
function wallSheet(seed: number, tone: 0 | 1 | 2): Pixmap {
  const S = 32;
  const img = new Pixmap(S, S);
  const r = rng(seed);
  const pal = [
    { face: P.st1, lit: P.st2, mortar: P.st0, spot: P.st0, moss: P.moss0 },
    { face: P.st2, lit: P.st3, mortar: P.st0, spot: P.st1, moss: P.moss1 },
    { face: P.st3, lit: P.st4, mortar: P.st1, spot: P.st2, moss: P.moss1 },
  ][tone];
  const courses = [[0, 10], [10, 21], [21, 32]] as const;
  const joints = [[0, 13, 22], [6, 18, 27], [2, 11, 24]];
  img.rect(0, 0, S, S, pal.face);
  courses.forEach(([y0, y1], k) => {
    img.hline(0, S - 1, y1 - 1, pal.mortar);
    for (const jx of joints[k]) img.vline(jx, y0, y1 - 1, pal.mortar);
    // A lit top edge on each stone, worn away here and there.
    for (let x = 0; x < S; x++) if (!joints[k].includes(x) && r() > 0.25) img.set(x, y0, pal.lit);
    // Chipped corners where stones meet.
    for (const jx of joints[k]) {
      if (r() > 0.4) img.set((jx + 1) % S, y0, pal.mortar);
      if (r() > 0.5) img.set((jx + S - 1) % S, y1 - 2, pal.mortar);
      if (r() > 0.5) img.set((jx + 1) % S, y1 - 2, pal.spot);
    }
  });
  // Stains, cracks and a little moss: small clusters, wrapped so the sheet tiles.
  for (let i = 0; i < 9; i++) {
    const cx = Math.floor(r() * S);
    const cy = Math.floor(r() * S);
    const c = i < 5 ? pal.spot : pal.moss;
    for (let k = 0; k < 4; k++) {
      const x = (cx + Math.floor(r() * 3)) % S;
      const y = (cy + Math.floor(r() * 2)) % S;
      if (img.get(x, y) === pal.face) img.set(x, y, c);
    }
  }
  if (tone > 0) {
    // One hairline crack per sheet.
    let x = 4 + Math.floor(r() * 20);
    for (let y = 12; y < 19; y++) {
      if (img.get(x, y) === pal.face) img.set(x, y, pal.mortar);
      if (r() > 0.55) x += r() > 0.5 ? 1 : -1;
    }
  }
  return img;
}

function quarters(sheet: Pixmap, prefix: string, out: Record<string, Pixmap>): void {
  for (let i = 0; i < 4; i++) out[`${prefix}-${i}`] = sheet.crop((i & 1) * T, (i >> 1) * T, T, T);
}

/** Flagstone floor: a lit lip over the floor mass. */
function cryptFloor(seed: number, base: Pixmap): Pixmap {
  const img = base.crop(0, 0, T, T);
  const r = rng(seed);
  img.rect(0, 0, T, 5, P.st3);
  img.hline(0, T - 1, 0, P.st6);
  img.hline(0, T - 1, 1, P.st4);
  img.hline(0, T - 1, 5, P.st0);
  for (let x = 0; x < T; x++) if (bayer(x, 6) < 0.5) img.set(x, 6, P.st1);
  const seam = 4 + Math.floor(r() * 8);
  img.vline(seam, 1, 4, P.st1);
  img.set(seam + 1, 1, P.st5);
  for (let x = 0; x < T; x++) if (r() > 0.7) img.set(x, 2 + Math.floor(r() * 2), P.st2);
  if (r() > 0.45) {
    // A bone ground into the floor.
    const bx = 2 + Math.floor(r() * 9);
    img.hline(bx, bx + 3, 0, P.par1);
    img.set(bx + 4, 0, P.par2);
    img.set(bx - 1, 0, P.par2);
  }
  return img;
}

export function cryptTiles(): Record<string, Pixmap> {
  const out: Record<string, Pixmap> = {};
  quarters(wallSheet(810, 0), 'crypt-wall-0', out);
  const mass = wallSheet(811, 1);
  quarters(mass, 'crypt-wall-1', out);
  const fore = wallSheet(812, 2);
  quarters(fore, 'crypt-wall-2', out);
  for (let v = 0; v < 3; v++) out[`crypt-floor-${v}`] = cryptFloor(820 + v, mass.crop((v & 1) * T, 0, T, T));
  // The underside of a ceiling or ledge: a hard shadow and a few drips.
  const under = new Pixmap(T, 6);
  under.hline(0, T - 1, 0, P.st0);
  for (let x = 0; x < T; x++) if (bayer(x, 1) < 0.5) under.set(x, 1, P.st0);
  for (const [x, len] of [[3, 3], [9, 5], [13, 2]] as const) {
    under.vline(x, 1, len, P.st1);
    under.set(x, len, P.st3);
  }
  out['crypt-under'] = under;
  // The suspicious block: the same stone, but a crack that catches the light.
  for (let f = 0; f < 2; f++) {
    const cracked = fore.crop(0, T, T, T);
    cracked.line(4, 1, 7, 6, P.st0);
    cracked.line(7, 6, 6, 10, P.st0);
    cracked.line(6, 10, 9, 15, P.st0);
    cracked.line(7, 6, 11, 7, P.st0);
    cracked.set(8, 5, P.st6);
    cracked.set(7, 11, P.st6);
    cracked.set(10, 14, f ? P.mys4 : P.mys3);
    cracked.set(12, 7, f ? P.mys4 : P.mys2);
    if (f) {
      // Struck: chips knocked loose.
      cracked.line(2, 12, 5, 9, P.st0);
      cracked.put(6, 7, P.abyss);
      cracked.put(7, 8, P.abyss);
    }
    out[`crypt-cracked-${f}`] = cracked;
  }
  // One-way stone ledge.
  const ledge = new Pixmap(T, 8);
  ledge.rect(0, 0, T, 5, P.st3);
  ledge.hline(0, T - 1, 0, P.st6);
  ledge.hline(0, T - 1, 1, P.st4);
  ledge.hline(0, T - 1, 4, P.st1);
  ledge.rect(2, 5, 3, 3, P.st2);
  ledge.rect(11, 5, 3, 3, P.st2);
  ledge.set(3, 7, P.st1);
  ledge.set(12, 7, P.st1);
  out['ledge'] = ledge;
  // Crumbling slab: whole, cracked, breaking apart.
  for (let f = 0; f < 3; f++) {
    const s = new Pixmap(T, 8);
    s.rect(0, 0, T, 6, P.st4);
    s.hline(0, T - 1, 0, P.st6);
    s.hline(0, T - 1, 5, P.st2);
    s.set(4, 1, P.st5);
    s.set(12, 2, P.st3);
    // Even whole, it is visibly rotten: chipped corners, a hairline crack, crumbs
    // hanging beneath, so it never passes for a sound ledge.
    s.put(0, 0, 0);
    s.put(T - 1, 0, 0);
    s.put(0, 5, 0);
    s.put(T - 1, 5, 0);
    s.line(9, 1, 8, 4, P.st2);
    s.set(3, 6, P.st2);
    s.set(13, 6, P.st2);
    if (f >= 1) {
      s.line(5, 0, 7, 5, P.st1);
      s.line(11, 0, 10, 5, P.st1);
      s.set(8, 3, P.st1);
    }
    if (f === 2) {
      for (let x = 0; x < T; x++) if (bayer(x, 3) < 0.4) s.put(x, 5, 0);
      s.put(6, 4, 0);
      s.put(10, 2, 0);
      s.put(7, 3, 0);
      s.rect(3, 6, 2, 2, P.st3);
      s.rect(12, 6, 2, 1, P.st3);
    }
    out[`crumble-${f}`] = s;
  }
  // Spike trap: sheathed, rising, bared.
  for (let f = 0; f < 3; f++) {
    const sp = new Pixmap(T, 12);
    sp.rect(0, 9, T, 3, P.st2);
    sp.hline(0, T - 1, 9, P.st4);
    for (let x = 1; x < T; x += 4) sp.set(x, 10, P.st0);
    const h = [1, 5, 9][f];
    for (let k = 0; k < 4; k++) {
      const x0 = 1 + k * 4;
      for (let y = 0; y < h; y++) {
        const yy = 9 - h + y;
        const w = Math.max(0, Math.floor((y / Math.max(1, h)) * 1.6));
        for (let x = x0 + 1 - w; x <= x0 + 1 + w; x++) sp.set(x, yy, x > x0 + 1 ? P.st4 : P.st6);
      }
      if (h > 1) sp.set(x0 + 1, 9 - h, f === 2 ? P.steel6 : P.st7);
      if (f === 2) sp.set(x0 + 1, 10 - h, P.red4);
    }
    out[`spikes-${f}`] = sp;
  }
  // Portcullis bars (tiles vertically) and its spiked foot.
  const gate = new Pixmap(T, T);
  for (const x of [2, 7, 12]) {
    gate.vline(x, 0, T - 1, P.st5);
    gate.vline(x + 1, 0, T - 1, P.st2);
    gate.set(x, 3, P.st7);
  }
  gate.hline(0, T - 1, 6, P.st4);
  gate.hline(0, T - 1, 7, P.st1);
  out['gate'] = gate;
  const foot = new Pixmap(T, 4);
  for (const x of [2, 7, 12]) {
    foot.set(x, 0, P.st5);
    foot.set(x + 1, 0, P.st2);
    foot.set(x, 1, P.st6);
    foot.set(x + 1, 1, P.st3);
    foot.set(x, 2, P.st7);
  }
  out['gate-foot'] = foot;
  return out;
}

// ── Props ─────────────────────────────────────────────────────────────────

export function adventureProps(): Record<string, Pixmap[]> {
  const out: Record<string, Pixmap[]> = {};
  const noise = valueNoise(901);

  // Headstones: rounded, cracked and leaning.
  out.grave = [0, 1, 2].map((v) => {
    const w = [12, 13, 10][v];
    const h = [16, 14, 12][v];
    const img = new Pixmap(w + 2, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (y < 5 && Math.hypot((x - (w - 1) / 2) / (w / 2), (y - 5) / 5) > 1) continue;
        const lean = v === 2 ? Math.floor((h - y) / 5) : 0;
        img.set(x + lean, y, x === w - 1 ? P.st5 : x === 0 ? P.st2 : fbm(noise, x / 3 + v * 7, y / 3, 2) > 0.62 ? P.st3 : P.st4);
      }
    img.hline(2, w - 3, 5, P.st2);
    img.hline(3, w - 4, 7, P.st2);
    if (v === 1) img.line(4, 0, 6, 8, P.st1);
    img.rect(0, h - 2, w + 2, 2, P.moss1);
    img.set(1, h - 3, P.red3);
    img.set(w - 1, h - 3, P.red2);
    return img;
  });

  // A broken knight statue, sword lost, head long gone.
  {
    const img = new Pixmap(26, 44);
    img.rect(3, 38, 20, 6, P.st3);
    img.hline(3, 22, 38, P.st5);
    img.rect(5, 35, 16, 3, P.st4);
    limb(img, 10, 22, 9, 34, 2.2, P.st4);
    limb(img, 16, 22, 17, 34, 2.2, P.st5);
    for (let y = 9; y < 23; y++) {
      const half = 6 - Math.max(0, y - 18) * 0.5;
      for (let x = Math.round(13 - half); x <= Math.round(13 + half); x++) img.set(x, y, x > 15 ? P.st6 : x < 10 ? P.st3 : P.st4);
    }
    ellipse(img, 7, 10, 3, 2.4, P.st4);
    ellipse(img, 19, 10, 3, 2.4, P.st6);
    limb(img, 19, 11, 22, 18, 1.4, P.st5);
    // Broken neck and arm stumps.
    img.rect(11, 6, 5, 3, P.st4);
    img.hline(11, 15, 6, P.st2);
    img.set(12, 5, P.st4);
    img.set(14, 5, P.st5);
    for (let i = 0; i < 18; i++) {
      const x = Math.floor(noise(i, 3) * 26);
      const y = 10 + Math.floor(noise(3, i) * 30);
      if (img.get(x, y) & 255) img.set(x, y, P.moss1);
    }
    img.outline(P.abyss);
    out.statue = [img];
  }

  // Bones and a skull.
  {
    const img = new Pixmap(18, 7);
    limb(img, 1, 5, 9, 4, 0.5, P.par2);
    limb(img, 6, 6, 14, 5, 0.5, P.par1);
    limb(img, 10, 4, 16, 6, 0.5, P.par2);
    ellipse(img, 4, 4, 2.4, 2, P.par3);
    img.set(3, 4, P.abyss);
    img.set(5, 4, P.abyss);
    img.outline(P.abyss);
    out.bones = [img];
  }

  // Hanging chain, a 6x16 tile drawn top-down in repeats.
  {
    const img = new Pixmap(6, 16);
    for (let k = 0; k < 4; k++) {
      const y = k * 4;
      if (k % 2) {
        img.rect(2, y, 2, 4, P.st5);
        img.set(2, y + 1, P.st2);
      } else {
        img.rect(1, y, 4, 4, P.st4);
        img.rect(2, y + 1, 2, 2, 0);
        img.set(4, y, P.st6);
      }
    }
    out.chain = [img];
  }

  // Glowing mushrooms (breathing light).
  out.mushroom = [0, 1].map((f) => {
    const img = new Pixmap(14, 10);
    for (const [x, h, r] of [[3, 5, 2.2], [8, 8, 3], [12, 4, 1.6]] as const) {
      img.vline(x, 10 - h, 9, P.par1);
      for (let yy = 0; yy <= r; yy++)
        for (let xx = -r; xx <= r; xx++) {
          if (Math.hypot(xx, yy * 1.6) > r) continue;
          img.set(x + Math.round(xx), 10 - h - 1 + Math.round(yy) - Math.round(r / 2), f ? P.mys5 : P.mys4);
        }
      img.set(x, 10 - h - 1 - Math.round(r / 2), P.par4);
    }
    return img;
  });

  // Crimson ferns and thorny brush.
  out.fern = [0, 1].map((v) => {
    const img = new Pixmap(18, 12);
    const r = rng(950 + v);
    for (let i = 0; i < 7; i++) {
      const bx = 3 + Math.floor(r() * 12);
      const len = 5 + Math.floor(r() * 6);
      const dir = r() > 0.5 ? 1 : -1;
      for (let k = 0; k < len; k++) {
        const x = bx + Math.round(dir * k * 0.55);
        const y = 11 - k;
        img.set(x, y, k > len * 0.7 ? P.red5 : k > len * 0.35 ? P.red3 : P.red2);
        if (k % 2 === 0 && k > 1) img.set(x + dir, y + 1, P.red2);
      }
    }
    return img;
  });

  // Rune stone, its sigil pulsing.
  out.runestone = [0, 1].map((f) => {
    const img = new Pixmap(12, 18);
    for (let y = 0; y < 18; y++)
      for (let x = 0; x < 12; x++) {
        if (y < 4 && Math.hypot((x - 5.5) / 6, (y - 4) / 4) > 1) continue;
        img.set(x, y, x > 8 ? P.st5 : x < 2 ? P.st2 : P.st3);
      }
    const glyph = ['.ss.', 's..s', '.ss.', '..s.', '.s..', 's...'];
    glyph.forEach((row, y) => [...row].forEach((ch, x) => ch === 's' && img.set(4 + x, 5 + y, f ? P.mys5 : P.mys3)));
    img.rect(0, 16, 12, 2, P.moss1);
    return img;
  });

  // An old sword left standing in the earth.
  {
    const img = new Pixmap(9, 24);
    img.vline(4, 6, 23, P.st6);
    img.vline(5, 6, 23, P.st4);
    img.vline(3, 7, 23, P.st5);
    img.rect(1, 4, 7, 2, P.gold2);
    img.hline(1, 7, 4, P.gold3);
    img.rect(3, 0, 3, 4, P.wood2);
    img.set(4, 0, P.gold3);
    img.set(4, 8, P.steel6);
    out.swordstone = [img];
  }

  // Burial urn (breakable).
  {
    const img = new Pixmap(10, 13);
    ellipse(img, 4.5, 7, 4.5, 5, P.wood2);
    ellipse(img, 4.5, 6, 3.5, 4, P.wood3);
    img.rect(2, 0, 6, 2, P.wood2);
    img.hline(2, 7, 0, P.wood4);
    img.hline(1, 8, 5, P.gold1);
    img.set(3, 4, P.wood4);
    img.set(3, 5, P.wood4);
    img.outline(P.abyss);
    out.urn = [img];
  }

  // Lore tablet with glowing runes.
  out.tablet = [0, 1].map((f) => {
    const img = new Pixmap(16, 20);
    img.rect(1, 2, 14, 16, P.st3);
    img.rect(0, 0, 16, 3, P.st4);
    img.hline(0, 15, 0, P.st6);
    img.rect(0, 18, 16, 2, P.st2);
    for (let row = 0; row < 4; row++)
      for (let x = 3; x < 13; x++) if (bayer(x * 3, row) < 0.55) img.set(x, 5 + row * 3, f ? P.gold4 : P.gold2);
    img.vline(14, 3, 17, P.st5);
    return img;
  });

  // Sanctuary shrine: a kneeling stone figure holding a brazier (checkpoint).
  out.shrine = [0, 1, 2].map((f) => {
    const img = new Pixmap(28, 36);
    img.rect(2, 31, 24, 5, P.st3);
    img.hline(2, 25, 31, P.st5);
    img.rect(4, 28, 20, 3, P.st4);
    // Kneeling figure (hooded).
    ellipse(img, 10, 13, 4, 4.5, P.st4);
    img.rect(6, 15, 9, 12, P.st4);
    img.vline(14, 15, 26, P.st5);
    img.rect(4, 22, 12, 6, P.st3);
    limb(img, 13, 18, 18, 17, 1.2, P.st5);
    // Brazier bowl and flame (unlit / lit / flickering).
    img.rect(16, 14, 9, 3, P.st5);
    img.hline(16, 24, 14, P.st6);
    img.rect(18, 17, 5, 2, P.st3);
    img.vline(20, 19, 27, P.st4);
    if (f > 0) {
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 7; x++) {
          const k = (y + 1) / 8;
          const d = Math.abs(x - 3 + (f === 2 ? (y < 4 ? 1 : 0) : 0)) / (k * 3.5 + 0.2);
          if (d > 1) continue;
          img.set(17 + x, 6 + y, d < 0.35 ? P.fire5 : d < 0.7 ? P.fire4 : P.fire3);
        }
    } else img.rect(18, 13, 5, 1, P.st2);
    img.outline(P.abyss);
    return img;
  });

  // Mausoleum: the way down into the Hollow Crypt.
  {
    const img = new Pixmap(60, 56);
    for (let y = 14; y < 56; y++)
      for (let x = 4; x < 56; x++) {
        const course = Math.floor((y - 14) / 6);
        const bx = (x + (course % 2) * 5) % 10;
        let c: Color = x > 48 ? P.st5 : x < 10 ? P.st2 : P.st3;
        if ((y - 14) % 6 === 5 || bx === 9) c = P.st1;
        img.set(x, y, c);
      }
    // Pediment and columns.
    for (let y = 0; y < 14; y++) {
      const half = Math.round((y / 14) * 28);
      for (let x = 30 - half; x <= 29 + half; x++) img.set(x, y, y < 2 ? P.st6 : x > 40 ? P.st5 : P.st4);
    }
    img.rect(2, 13, 56, 3, P.st5);
    img.hline(2, 57, 13, P.st7);
    for (const x of [8, 46]) {
      img.rect(x, 16, 6, 40, P.st4);
      img.vline(x + 5, 16, 55, P.st6);
      img.vline(x, 16, 55, P.st2);
    }
    // Dark doorway with steps leading down.
    for (let y = 24; y < 56; y++)
      for (let x = 18; x < 42; x++) {
        if (y < 30 && Math.hypot((x - 29.5) / 12, (y - 30) / 6) > 1) continue;
        img.put(x, y, y > 48 ? (y % 3 === 0 ? P.st2 : P.st0) : P.abyss);
      }
    for (let s = 0; s < 4; s++) img.hline(20 + s * 2, 39 - s * 2, 49 + s * 2, P.st3);
    // A carved skull above the door and two votive candles.
    ellipse(img, 29.5, 18, 3, 2.6, P.par1);
    img.set(28, 18, P.abyss);
    img.set(31, 18, P.abyss);
    for (let y = 0; y < 56; y++) for (let x = 0; x < 60; x++) if (img.get(x, y) & 255 && fbm(noise, x / 4, y / 4, 2) > 0.7 && y > 16) img.set(x, y, P.moss1);
    img.outline(P.abyss);
    out.mausoleum = [img];
  }

  // Pickups: a soul (wavering flame) and an ember flask (heals).
  out.soul = [0, 1, 2, 3].map((f) => {
    const img = new Pixmap(7, 10);
    for (let y = 0; y < 10; y++)
      for (let x = 0; x < 7; x++) {
        const k = y / 9;
        const w = 0.6 + k * 2.6;
        const cx = 3 + Math.sin(f * 1.6 + y * 0.9) * (1 - k) * 1.1;
        const d = Math.abs(x - cx) / w;
        if (d > 1 || (y < 3 && bayer(x + f, y) > 0.7)) continue;
        img.set(x, y, d < 0.4 && y > 4 ? P.par4 : d < 0.7 ? P.mys5 : P.mys4);
      }
    return img;
  });
  out.flask = [0, 1].map((f) => {
    const img = new Pixmap(9, 11);
    img.rect(3, 0, 3, 2, P.wood3);
    img.rect(3, 2, 3, 2, P.st5);
    ellipse(img, 4, 7, 4, 3.6, P.st5);
    ellipse(img, 4, 7.5, 3, 2.6, f ? P.fire4 : P.fire3);
    img.set(3, 6, P.fire6);
    img.set(5, 8, P.fire5);
    img.outline(P.abyss);
    return img;
  });

  // A straw training post with a painted target: safe practice for the blade.
  out.dummy = [0, 1, 2].map((f) => {
    const img = new Pixmap(18, 30);
    const lean = [0, 2, -1][f];
    const at = (y: number) => Math.round(((29 - y) / 26) * lean);
    // Crossed feet and the post.
    img.hline(3, 14, 29, P.wood1);
    img.line(4, 28, 8, 25, P.wood2);
    img.line(13, 28, 9, 25, P.wood2);
    for (let y = 3; y < 29; y++) {
      img.set(8 + at(y), y, P.wood2);
      img.set(9 + at(y), y, P.wood3);
    }
    // Straw body bound with rope.
    const bx = 8.5 + at(14);
    ellipse(img, bx, 14, 4.6, 6.2, P.gold1);
    ellipse(img, bx + 0.6, 13, 3.2, 5, P.gold2);
    for (let y = 9; y < 20; y += 2) img.set(Math.round(bx + 2), y, P.gold3);
    img.hline(Math.round(bx - 4), Math.round(bx + 4), 11, P.wood1);
    img.hline(Math.round(bx - 4), Math.round(bx + 4), 17, P.wood1);
    // Cross arm.
    img.hline(Math.round(bx - 7), Math.round(bx + 7), 9, P.wood3);
    img.hline(Math.round(bx - 7), Math.round(bx + 7), 10, P.wood1);
    // Sack head with a red target.
    const hx = 8.5 + at(4);
    ellipse(img, hx, 4.5, 3.6, 3.4, P.par1);
    ellipse(img, hx + 0.6, 4, 2.4, 2.4, P.par2);
    img.set(Math.round(hx), 4, P.red4);
    img.set(Math.round(hx) - 1, 3, P.red3);
    img.set(Math.round(hx) + 1, 5, P.red3);
    img.set(Math.round(hx) + 1, 3, P.red3);
    img.set(Math.round(hx) - 1, 5, P.red3);
    if (f === 1) {
      // Straw flying loose when struck.
      img.set(Math.round(bx) + 6, 12, P.gold3);
      img.set(Math.round(bx) + 7, 15, P.gold2);
      img.set(Math.round(bx) - 6, 18, P.gold2);
    }
    img.outline(P.abyss);
    return img;
  });

  // The pendulum blade: a crescent axe head (the chain is drawn in-game).
  {
    const img = new Pixmap(26, 16);
    img.rect(12, 0, 2, 5, P.st5);
    img.set(12, 0, P.st7);
    for (let y = 2; y < 16; y++)
      for (let x = 0; x < 26; x++) {
        const d = Math.hypot(x - 12.5, y + 9);
        if (d < 14 || d > 23.5) continue;
        img.set(x, y, d > 22 ? P.steel6 : d > 20 ? P.steel5 : d > 17 ? P.st6 : P.st4);
      }
    img.set(4, 13, P.red4);
    img.set(20, 14, P.red3);
    img.outline(P.abyss);
    out.blade = [img];
  }

  // Ossuary niche: an arched recess holding a skull.
  out.niche = [0, 1].map((v) => {
    const img = new Pixmap(16, 16);
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const inArch = y > 5 ? x >= 2 && x <= 13 : Math.hypot((x - 7.5) / 6, (y - 6) / 6) <= 1;
        if (!inArch) continue;
        img.set(x, y, y > 12 ? P.st1 : P.abyss);
      }
    // Rim stones catch a little light.
    for (let y = 6; y < 16; y++) {
      img.set(1, y, P.st3);
      img.set(14, y, P.st4);
    }
    img.hline(2, 13, 15, P.st4);
    if (v === 0) {
      ellipse(img, 7.5, 11, 3, 2.6, P.par1);
      ellipse(img, 7, 10.5, 2.2, 2, P.par2);
      img.set(6, 11, P.abyss);
      img.set(9, 11, P.abyss);
      img.hline(6, 9, 13, P.par1);
    } else {
      img.line(3, 14, 12, 12, P.par1);
      img.line(4, 12, 11, 14, P.par0);
      ellipse(img, 10, 11, 2, 1.8, P.par1);
      img.set(10, 11, P.abyss);
    }
    return img;
  });

  // Crypt pillar: capital, shaft (tiles vertically) and base.
  {
    const shaft = new Pixmap(16, 16);
    shaft.rect(2, 0, 12, 16, P.st2);
    shaft.vline(2, 0, 15, P.st1);
    shaft.vline(12, 0, 15, P.st3);
    shaft.vline(13, 0, 15, P.st1);
    for (const x of [5, 8, 11]) shaft.vline(x, 0, 15, P.st1);
    for (const x of [6, 9]) shaft.vline(x, 0, 15, P.st3);
    const cap = new Pixmap(20, 10);
    cap.rect(0, 0, 20, 3, P.st4);
    cap.hline(0, 19, 0, P.st5);
    cap.rect(2, 3, 16, 3, P.st3);
    cap.rect(4, 6, 12, 4, P.st2);
    cap.hline(2, 17, 5, P.st1);
    const base = new Pixmap(20, 8);
    base.rect(4, 0, 12, 3, P.st3);
    base.rect(2, 3, 16, 2, P.st4);
    base.rect(0, 5, 20, 3, P.st3);
    base.hline(0, 19, 5, P.st5);
    base.hline(2, 17, 3, P.st5);
    out['pillar-shaft'] = [shaft];
    out['pillar-cap'] = [cap];
    out['pillar-base'] = [base];
  }

  // Cobweb for upper corners.
  {
    const img = new Pixmap(14, 14);
    const web = withAlpha(P.par1, 110);
    const thread = withAlpha(P.par2, 150);
    for (let k = 0; k < 4; k++) img.line(0, 0, [13, 12, 6, 0][k], [0, 7, 12, 13][k], thread);
    for (const r of [4, 8, 12]) {
      let px = r;
      let py = 0;
      for (let a = 1; a <= 6; a++) {
        const t = (a / 6) * (Math.PI / 2);
        const nx = Math.round(Math.cos(t) * r * (0.9 + 0.1 * (a % 2)));
        const ny = Math.round(Math.sin(t) * r * (0.9 + 0.1 * (a % 2)));
        img.line(px, py, nx, ny, web);
        px = nx;
        py = ny;
      }
    }
    out.cobweb = [img];
  }

  // HUD: hearts (full, empty), the soul counter glyph.
  const heart = (fill: Color, rim: Color, lit: Color) => {
    const rows = ['.oo.oo.', 'oxxoxxo', 'oxlxxxo', 'oxxxxxo', '.oxxxo.', '..oxo..', '...o...'];
    const img = new Pixmap(7, 7);
    rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === 'o') img.set(x, y, rim);
      else if (ch === 'x') img.set(x, y, fill);
      else if (ch === 'l') img.set(x, y, lit);
    }));
    return img;
  };
  out['hud-heart'] = [heart(P.red4, P.abyss, P.red5), heart(P.st2, P.abyss, P.st3), heart(P.par4, P.abyss, P.par4)];

  return out;
}

/** Relics, painted with the inventory icon generator so they match the arsenal. */
export const RELICS = [
  { id: 'emberheart', shape: 'gem', ramp: 'ember' },
  { id: 'phantom-sigil', shape: 'amulet', ramp: 'mystic' },
  { id: 'bloodstone', shape: 'crystal', ramp: 'red' },
  { id: 'wanderers-grace', shape: 'compass', ramp: 'gold' },
] as const;

export function relicIcons(): Record<string, Pixmap> {
  return Object.fromEntries(RELICS.map((r) => [r.id, itemIcon(r.shape, r.ramp as RampName)]));
}

