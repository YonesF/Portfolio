/**
 * Original Corrupted Royal Order Enemies & Final Boss (King Aldric the Radiant)
 * plus Aurelheim Light-Magic VFX sprites.
 *
 * Every enemy is completely original — noble, disciplined royal armor with subtle
 * crimson corruption details (crimson eyes, restrained crimson magic shimmer).
 * King Aldric is an elderly noble human king with a long white beard, white/silver
 * hair, ornate golden crown, ivory royal robes over golden armor, white-and-gold
 * cloak, regal weapon, and UNMISTAKABLE glowing crimson eyes.
 */
import { Pixmap, bayer, withAlpha, type Color } from '../lib/pixmap.ts';
import { A } from './aurelheim-palette.ts';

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

// ── 1. Royal Swordsman (34x30, feet at bottom centre) ─────────────────────

interface SwordPose {
  bob?: number;
  lean?: number;
  legs: [number, number];
  arm: 'rest' | 'guard' | 'windup' | 'strike' | 'follow' | 'hurt' | 'kneel';
}

function royalSwordsman(p: SwordPose): Pixmap {
  const img = new Pixmap(34, 30);
  const bob = p.bob ?? 0;
  const cx = 16 + (p.lean ?? 0);
  const top = 7 + bob;
  const [bl, fl] = p.legs;

  // Flowing royal burgundy cloak behind
  for (let y = top + 6; y < 28; y++) {
    const spread = Math.floor((y - top) * 0.2);
    img.hline(cx - 7 - spread, cx - 2, y, y % 5 === 0 ? A.burg1 : A.burg2);
    img.set(cx - 7 - spread, y, A.gold3);
  }

  // Greaves & boots
  if (p.arm === 'kneel') {
    limb(img, cx - 2, 23, cx - 5, 28, 1.4, A.steel2);
    limb(img, cx + 2, 23, cx + 4, 28, 1.5, A.steel4);
  } else {
    limb(img, cx - 2, top + 14, cx - 2 + bl, 28, 1.4, A.steel2);
    limb(img, cx + 2, top + 14, cx + 2 + fl, 28, 1.5, A.steel4);
    img.rect(cx - 3 + bl, 27, 4, 2, A.steel1);
    img.rect(cx + 1 + fl, 27, 4, 2, A.steel3);
  }

  // Silver steel cuirass with golden sun-trim & burgundy tabard
  img.rect(cx - 4, top + 6, 9, 9, A.steel4);
  img.vline(cx + 4, top + 6, top + 14, A.steel6);
  img.vline(cx - 4, top + 6, top + 14, A.steel2);
  img.rect(cx - 2, top + 14, 5, 5, A.burg2);
  img.hline(cx - 4, cx + 4, top + 13, A.gold3);
  img.set(cx + 1, top + 9, A.gold5);
  img.set(cx + 1, top + 10, A.gold4);
  // Pauldrons
  ellipse(img, cx - 5, top + 7, 2.4, 2, A.steel3);
  ellipse(img, cx + 5, top + 7, 2.4, 2, A.steel5);
  img.set(cx + 5, top + 5, A.gold4);

  // Crested silver knight helm + SUBTLE CRIMSON EYES in visor slit
  img.rect(cx - 3, top - 1, 7, 7, A.steel4);
  img.vline(cx + 3, top, top + 5, A.steel6);
  img.hline(cx - 2, cx + 2, top - 2, A.gold4);
  // Plume crest
  img.rect(cx - 4, top - 3, 4, 2, A.burg3);
  img.set(cx - 5, top - 2, A.burg2);
  // Visor & subtle crimson gleam
  img.hline(cx - 1, cx + 3, top + 2, A.ink);
  img.set(cx + 1, top + 2, A.crim3);
  img.set(cx + 2, top + 2, A.crim4);

  // Polished royal longsword
  const sword = (x0: number, y0: number, x1: number, y1: number, glint = false) => {
    limb(img, x0, y0, x1, y1, 0.7, A.steel5);
    img.line(x0, y0, x1, y1, A.steel6);
    if (glint) {
      img.set(x1, y1, A.sun4);
      img.set(x1 - 1, y1, A.gold5);
      img.set(x1, y1 - 1, A.gold5);
    }
  };

  if (p.arm === 'rest' || p.arm === 'kneel') {
    limb(img, cx + 4, top + 8, cx + 6, top + 13, 1.1, A.steel4);
    img.hline(cx + 5, cx + 8, top + 13, A.gold4);
    sword(cx + 7, top + 14, cx + 12, top + 19);
  } else if (p.arm === 'guard') {
    limb(img, cx + 4, top + 8, cx + 7, top + 10, 1.1, A.steel5);
    img.hline(cx + 6, cx + 9, top + 10, A.gold4);
    sword(cx + 8, top + 10, cx + 9, top - 1);
  } else if (p.arm === 'windup') {
    limb(img, cx + 3, top + 6, cx + 2, top + 1, 1.1, A.steel5);
    img.hline(cx, cx + 4, top + 1, A.gold4);
    sword(cx + 2, top, cx - 4, top - 6, true);
  } else if (p.arm === 'strike') {
    limb(img, cx + 5, top + 8, cx + 9, top + 9, 1.1, A.steel5);
    img.vline(cx + 9, top + 7, top + 11, A.gold4);
    sword(cx + 10, top + 9, cx + 16, top + 10, true);
  } else if (p.arm === 'follow') {
    limb(img, cx + 4, top + 9, cx + 8, top + 13, 1.1, A.steel4);
    img.hline(cx + 7, cx + 10, top + 13, A.gold3);
    sword(cx + 9, top + 14, cx + 13, top + 18);
  } else {
    limb(img, cx + 4, top + 8, cx + 7, top + 5, 1.1, A.steel4);
  }

  img.outline(A.ink);
  return img;
}

export function swordsmanFrames(): Record<string, Pixmap[]> {
  return {
    idle: [royalSwordsman({ legs: [-1, 1], arm: 'rest' }), royalSwordsman({ legs: [-1, 1], arm: 'rest', bob: 1 })],
    walk: [
      royalSwordsman({ legs: [-4, 3], arm: 'rest' }),
      royalSwordsman({ legs: [-1, 1], arm: 'rest', bob: 1 }),
      royalSwordsman({ legs: [3, -4], arm: 'rest' }),
      royalSwordsman({ legs: [0, 0], arm: 'rest', bob: 1 }),
    ],
    guard: [royalSwordsman({ legs: [-2, 2], arm: 'guard', lean: -1 })],
    windup: [royalSwordsman({ legs: [-2, 2], arm: 'windup', lean: -1 })],
    strike: [
      royalSwordsman({ legs: [-4, 4], arm: 'strike', lean: 2 }),
      royalSwordsman({ legs: [-3, 3], arm: 'follow', lean: 1, bob: 1 }),
    ],
    hurt: [royalSwordsman({ legs: [-1, 1], arm: 'hurt', lean: -2 })],
    death: [
      royalSwordsman({ legs: [-1, 1], arm: 'hurt', bob: 2 }),
      royalSwordsman({ legs: [-2, 2], arm: 'kneel', bob: 5 }),
      royalSwordsman({ legs: [-2, 2], arm: 'kneel', bob: 7 }),
    ],
  };
}

// ── 2. Royal Sentinel (38x34 — Heavy Tower Shield Knight) ─────────────────

interface SentPose {
  bob?: number;
  lean?: number;
  legs: [number, number];
  shield: 'front' | 'brace' | 'pull' | 'bash' | 'open' | 'down';
}

function royalSentinel(p: SentPose): Pixmap {
  const img = new Pixmap(38, 34);
  const bob = p.bob ?? 0;
  const cx = 17 + (p.lean ?? 0);
  const top = 7 + bob;
  const [bl, fl] = p.legs;

  // Heavy ivory-and-gold cape
  for (let y = top + 6; y < 31; y++) {
    img.hline(cx - 9, cx - 3, y, y % 4 === 0 ? A.ivory2 : A.ivory3);
    img.set(cx - 9, y, A.gold3);
  }

  // Heavy armored legs
  limb(img, cx - 3, top + 16, cx - 3 + bl, 32, 1.8, A.steel2);
  limb(img, cx + 3, top + 16, cx + 3 + fl, 32, 1.9, A.steel4);
  img.rect(cx - 5 + bl, 31, 5, 2, A.steel1);
  img.rect(cx + 1 + fl, 31, 5, 2, A.steel3);

  // Broad ivory & gold chest plate
  img.rect(cx - 6, top + 6, 12, 11, A.ivory3);
  img.rect(cx - 6, top + 6, 3, 11, A.ivory2);
  img.vline(cx + 5, top + 6, top + 16, A.ivory5);
  img.hline(cx - 6, cx + 5, top + 15, A.gold3);
  img.rect(cx - 3, top + 16, 6, 5, A.burg2);
  // Broad golden pauldrons
  ellipse(img, cx - 6, top + 7, 3.2, 2.4, A.gold3);
  ellipse(img, cx + 6, top + 7, 3.2, 2.4, A.gold4);

  // Heavy flat-top greathelm with crimson visor eyes
  img.rect(cx - 4, top - 1, 8, 8, A.steel4);
  img.hline(cx - 4, cx + 3, top - 1, A.gold4);
  img.vline(cx + 3, top, top + 6, A.steel6);
  img.hline(cx - 1, cx + 3, top + 3, A.ink);
  img.set(cx + 1, top + 3, A.crim3);
  img.set(cx + 2, top + 3, A.crim4);

  // Tower Kite Shield (burgundy & royal gold rim)
  const drawShield = (sx: number, sy: number, h = 17) => {
    img.rect(sx, sy, 7, h, A.burg2);
    img.hline(sx, sx + 6, sy, A.gold4);
    img.vline(sx, sy, sy + h - 1, A.gold3);
    img.vline(sx + 6, sy, sy + h - 1, A.gold5);
    img.hline(sx + 1, sx + 5, sy + h, A.gold2);
    img.rect(sx + 2, sy + 5, 3, 5, A.gold4);
    img.set(sx + 3, sy + 7, A.sun4);
  };

  // Gilded mace in rear hand
  img.line(cx - 2, top + 11, cx - 6, top + 3, A.wood2);
  img.disc(cx - 6, top + 2, 2, A.gold4);

  if (p.shield === 'front') {
    drawShield(cx + 4, top + 7);
  } else if (p.shield === 'brace') {
    drawShield(cx + 5, top + 6, 19);
    // Golden ward shimmer on shield front
    img.vline(cx + 12, top + 7, top + 22, A.sun3);
  } else if (p.shield === 'pull') {
    drawShield(cx + 1, top + 6);
    img.set(cx + 8, top + 8, A.sun4);
    img.set(cx + 9, top + 9, A.gold5);
  } else if (p.shield === 'bash') {
    drawShield(cx + 9, top + 7, 17);
    img.vline(cx + 16, top + 9, top + 21, A.gold5);
  } else if (p.shield === 'open') {
    // Shield swung wide/low during recovery — clearly vulnerable!
    drawShield(cx - 8, top + 12, 13);
  } else {
    drawShield(cx + 2, top + 13, 12);
  }

  img.outline(A.ink);
  return img;
}

export function sentinelFrames(): Record<string, Pixmap[]> {
  return {
    idle: [royalSentinel({ legs: [-1, 1], shield: 'front' }), royalSentinel({ legs: [-1, 1], shield: 'front', bob: 1 })],
    walk: [
      royalSentinel({ legs: [-3, 2], shield: 'front' }),
      royalSentinel({ legs: [0, 0], shield: 'front', bob: 1 }),
      royalSentinel({ legs: [2, -3], shield: 'front' }),
      royalSentinel({ legs: [0, 0], shield: 'front', bob: 1 }),
    ],
    block: [royalSentinel({ legs: [-2, 2], shield: 'brace', bob: 1 })],
    windup: [royalSentinel({ legs: [-2, 1], shield: 'pull', lean: -2 })],
    bash: [
      royalSentinel({ legs: [-4, 4], shield: 'bash', lean: 3 }),
      royalSentinel({ legs: [-3, 3], shield: 'bash', lean: 2, bob: 1 }),
    ],
    recover: [royalSentinel({ legs: [-1, 2], shield: 'open', lean: 1, bob: 1 })],
    hurt: [royalSentinel({ legs: [-1, 1], shield: 'open', lean: -2 })],
    death: [
      royalSentinel({ legs: [-1, 1], shield: 'down', bob: 2 }),
      royalSentinel({ legs: [-2, 2], shield: 'down', bob: 5 }),
      royalSentinel({ legs: [-2, 2], shield: 'down', bob: 7 }),
    ],
  };
}

// ── 3. Dawn Archer (30x30 — Ranged Light-Armored Scout) ───────────────────

interface ArcherPose {
  bob?: number;
  lean?: number;
  legs: [number, number];
  bow: 'rest' | 'draw1' | 'draw2' | 'fire' | 'hurt';
}

function dawnArcher(p: ArcherPose): Pixmap {
  const img = new Pixmap(30, 30);
  const bob = p.bob ?? 0;
  const cx = 14 + (p.lean ?? 0);
  const top = 7 + bob;
  const [bl, fl] = p.legs;

  // Nimble burgundy hood & ranger cloak
  for (let y = top + 5; y < 25; y++) {
    img.hline(cx - 6, cx - 2, y, A.burg2);
  }
  // Quiver on back
  img.rect(cx - 6, top + 5, 3, 9, A.wood2);
  img.set(cx - 5, top + 4, A.gold4);
  img.set(cx - 4, top + 4, A.ivory5);

  // Agile legs & boots
  limb(img, cx - 2, top + 14, cx - 2 + bl, 28, 1.2, A.wood1);
  limb(img, cx + 2, top + 14, cx + 2 + fl, 28, 1.2, A.wood2);
  img.rect(cx - 3 + bl, 27, 4, 2, A.steel1);
  img.rect(cx + 1 + fl, 27, 4, 2, A.steel2);

  // Ivory tunic + light silver breastplate
  img.rect(cx - 3, top + 6, 7, 10, A.ivory3);
  img.rect(cx - 2, top + 6, 6, 6, A.steel4);
  img.hline(cx - 3, cx + 3, top + 12, A.gold3);

  // Hooded head + subtle crimson eye
  img.rect(cx - 3, top - 1, 7, 7, A.burg2);
  img.hline(cx - 2, cx + 3, top - 1, A.burg3);
  img.rect(cx, top + 1, 3, 4, A.ink);
  img.set(cx + 2, top + 2, A.crim4);

  // Gilded recurve bow
  const bowX = p.bow === 'rest' ? cx + 6 : cx + 8;
  const bowY = p.bow === 'rest' ? top + 11 : top + 8;
  if (p.bow !== 'hurt') {
    img.line(bowX - 2, bowY - 6, bowX + 1, bowY, A.gold4);
    img.line(bowX + 1, bowY, bowX - 2, bowY + 6, A.gold4);
    img.vline(bowX - 2, bowY - 5, bowY + 5, A.ivory4);
    if (p.bow === 'draw1' || p.bow === 'draw2') {
      const pull = p.bow === 'draw2' ? 4 : 2;
      img.line(bowX - 2 - pull, bowY, bowX + 4, bowY, A.ivory5);
      img.set(bowX + 4, bowY, A.gold5);
      if (p.bow === 'draw2') {
        // High-visibility telegraph gleam at arrow tip!
        img.disc(bowX + 5, bowY, 1.6, A.gold5);
        img.set(bowX + 5, bowY, A.sun4);
      }
    }
  }

  img.outline(A.ink);
  return img;
}

export function archerFrames(): Record<string, Pixmap[]> {
  return {
    idle: [dawnArcher({ legs: [-1, 1], bow: 'rest' }), dawnArcher({ legs: [-1, 1], bow: 'rest', bob: 1 })],
    walk: [
      dawnArcher({ legs: [-3, 3], bow: 'rest' }),
      dawnArcher({ legs: [0, 0], bow: 'rest', bob: 1 }),
      dawnArcher({ legs: [3, -3], bow: 'rest' }),
      dawnArcher({ legs: [0, 0], bow: 'rest', bob: 1 }),
    ],
    draw: [
      dawnArcher({ legs: [-2, 2], bow: 'draw1', lean: -1 }),
      dawnArcher({ legs: [-2, 2], bow: 'draw2', lean: -1 }),
    ],
    fire: [dawnArcher({ legs: [-2, 2], bow: 'fire', lean: 1 })],
    step: [dawnArcher({ legs: [3, -4], bow: 'rest', lean: -2, bob: -1 })],
    hurt: [dawnArcher({ legs: [-1, 1], bow: 'hurt', lean: -2 })],
    death: [
      dawnArcher({ legs: [-1, 1], bow: 'hurt', bob: 2 }),
      dawnArcher({ legs: [-2, 2], bow: 'hurt', bob: 5 }),
      dawnArcher({ legs: [-2, 2], bow: 'hurt', bob: 7 }),
    ],
  };
}

// ── 4. Gilded Champion (46x38 — Elite Ivory & Gold Royal Knight) ──────────

interface ChampPose {
  bob?: number;
  lean?: number;
  legs: [number, number];
  arm: 'rest' | 'guard' | 'windup' | 'slash1' | 'slash2' | 'recover' | 'hurt' | 'kneel';
}

function gildedChampion(p: ChampPose): Pixmap {
  const img = new Pixmap(46, 38);
  const bob = p.bob ?? 0;
  const cx = 21 + (p.lean ?? 0);
  const top = 8 + bob;
  const [bl, fl] = p.legs;

  // Sweeping royal ivory & burgundy-lined mantle (smooth drape, no horizontal stripes)
  for (let y = top + 7; y < 35; y++) {
    const w = 6 + Math.floor((y - top) * 0.25);
    img.hline(cx - 5 - w, cx - 2, y, A.ivory3);
    img.hline(cx - 5 - w + 1, cx - 5 - w + 3, y, A.burg2);
    img.set(cx - 5 - w, y, A.gold4);
  }

  // Tall ornate greaves
  limb(img, cx - 3, top + 18, cx - 3 + bl, 36, 1.8, A.ivory2);
  limb(img, cx + 3, top + 18, cx + 3 + fl, 36, 1.9, A.ivory4);
  img.rect(cx - 5 + bl, 35, 5, 2, A.gold3);
  img.rect(cx + 1 + fl, 35, 5, 2, A.gold4);

  // Ornate ivory & royal gold filigree armor
  img.rect(cx - 5, top + 7, 11, 12, A.ivory4);
  img.rect(cx - 5, top + 7, 3, 12, A.ivory2);
  img.vline(cx + 5, top + 7, top + 18, A.ivory5);
  img.hline(cx - 5, cx + 5, top + 11, A.gold4);
  img.hline(cx - 5, cx + 5, top + 17, A.gold3);
  img.rect(cx - 2, top + 18, 5, 6, A.burg2);
  img.vline(cx, top + 18, top + 23, A.gold4);
  // Winged golden pauldrons
  ellipse(img, cx - 6, top + 8, 3.2, 2.5, A.gold3);
  ellipse(img, cx + 6, top + 8, 3.2, 2.5, A.gold4);
  img.set(cx - 8, top + 6, A.gold5);
  img.set(cx + 8, top + 6, A.gold6);

  // Regal plumed helm + intense crimson visor eyes
  img.rect(cx - 3, top - 1, 7, 8, A.ivory4);
  img.hline(cx - 3, cx + 3, top - 1, A.gold4);
  // Flowing white-and-gold crest plume
  img.line(cx - 2, top - 2, cx - 8, top - 5, A.ivory5);
  img.line(cx - 2, top - 1, cx - 7, top - 3, A.gold4);
  img.hline(cx - 1, cx + 3, top + 3, A.ink);
  img.set(cx + 1, top + 3, A.crim3);
  img.set(cx + 2, top + 3, A.crim4);

  // Radiant golden greatsword
  const blade = (x0: number, y0: number, x1: number, y1: number, glow = false) => {
    limb(img, x0, y0, x1, y1, 1.1, A.gold3);
    img.line(x0, y0, x1, y1, glow ? A.sun4 : A.gold5);
    if (glow) {
      img.set(x1, y1, A.ivory5);
    }
  };

  if (p.arm === 'rest' || p.arm === 'kneel') {
    limb(img, cx + 5, top + 10, cx + 8, top + 15, 1.2, A.ivory4);
    img.hline(cx + 6, cx + 10, top + 15, A.gold4);
    blade(cx + 8, top + 16, cx + 14, top + 26);
  } else if (p.arm === 'guard') {
    limb(img, cx + 5, top + 10, cx + 9, top + 12, 1.2, A.ivory4);
    blade(cx + 9, top + 12, cx + 10, top - 3, true);
  } else if (p.arm === 'windup') {
    limb(img, cx + 4, top + 7, cx + 2, top + 1, 1.2, A.ivory4);
    blade(cx + 2, top, cx - 8, top - 7, true);
  } else if (p.arm === 'slash1') {
    limb(img, cx + 5, top + 9, cx + 10, top + 10, 1.2, A.ivory5);
    img.vline(cx + 10, top + 8, top + 12, A.gold4);
    blade(cx + 11, top + 10, cx + 22, top + 12, true);
  } else if (p.arm === 'slash2') {
    limb(img, cx + 5, top + 10, cx + 10, top + 8, 1.2, A.ivory5);
    img.vline(cx + 10, top + 6, top + 10, A.gold4);
    blade(cx + 11, top + 8, cx + 22, top + 4, true);
  } else if (p.arm === 'recover') {
    limb(img, cx + 5, top + 12, cx + 9, top + 18, 1.2, A.ivory3);
    blade(cx + 10, top + 19, cx + 16, top + 28);
  } else {
    limb(img, cx + 5, top + 9, cx + 8, top + 6, 1.2, A.ivory4);
  }

  img.outline(A.ink);
  return img;
}

export function championFrames(): Record<string, Pixmap[]> {
  return {
    idle: [gildedChampion({ legs: [-1, 1], arm: 'rest' }), gildedChampion({ legs: [-1, 1], arm: 'rest', bob: 1 })],
    walk: [
      gildedChampion({ legs: [-4, 3], arm: 'rest' }),
      gildedChampion({ legs: [0, 0], arm: 'rest', bob: 1 }),
      gildedChampion({ legs: [3, -4], arm: 'rest' }),
      gildedChampion({ legs: [0, 0], arm: 'rest', bob: 1 }),
    ],
    guard: [gildedChampion({ legs: [-2, 2], arm: 'guard', lean: -1 })],
    windup: [gildedChampion({ legs: [-3, 2], arm: 'windup', lean: -2 })],
    slash1: [gildedChampion({ legs: [-4, 5], arm: 'slash1', lean: 3 })],
    slash2: [gildedChampion({ legs: [-3, 5], arm: 'slash2', lean: 3, bob: -1 })],
    recover: [gildedChampion({ legs: [-2, 3], arm: 'recover', lean: 1, bob: 2 })],
    hurt: [gildedChampion({ legs: [-1, 1], arm: 'hurt', lean: -2 })],
    death: [
      gildedChampion({ legs: [-1, 1], arm: 'hurt', bob: 2 }),
      gildedChampion({ legs: [-2, 2], arm: 'kneel', bob: 5 }),
      gildedChampion({ legs: [-2, 2], arm: 'kneel', bob: 8 }),
    ],
  };
}

// ── 5. FINAL BOSS: KING ALDRIC, THE RADIANT SOVEREIGN (68x56) ─────────────
// Elderly noble human king: long white beard, long white/silver hair, ornate
// golden crown, elegant ivory robes over golden plate armor, majestic white
// and gold cloak, regal golden sword/scepter, and UNMISTAKABLE GLOWING CRIMSON EYES.

interface AldricPose {
  bob?: number;
  lean?: number;
  action: 'idle' | 'walk0' | 'walk1' | 'slashWind' | 'slash' | 'slashFollow' | 'castWind' | 'cast' | 'ward' | 'phase2' | 'finalCast' | 'standOver';
  crimsonGlow?: 1 | 2 | 3; // 1 = Phase I unmistakable crimson eyes; 2 = Phase II intensified; 3 = Final / Overwhelming
}

function kingAldric(p: AldricPose): Pixmap {
  const img = new Pixmap(68, 56);
  const bob = p.bob ?? 0;
  const cx = 32 + (p.lean ?? 0);
  const top = 12 + bob;
  const glow = p.crimsonGlow ?? 1;
  const billowing = p.action === 'phase2' || p.action === 'finalCast' || p.action === 'cast';

  // Majestic white & gold royal cloak billowing gracefully behind him
  for (let y = top + 8; y < 53; y++) {
    const t = (y - top) / 44;
    const billow = billowing ? Math.round(Math.sin(y * 0.22) * 3 + t * 7) : Math.round(t * 4);
    const lx = cx - 10 - billow;
    const rx = cx + 6;
    img.hline(lx, rx, y, A.ivory4);
    img.hline(lx, lx + 3, y, A.ivory3);
    img.set(lx, y, A.gold4);
    img.set(lx + 1, y, A.gold3);
    // Subtle royal burgundy inner lining near hem
    if (y > 42 && y < 52) img.hline(lx + 2, lx + 6, y, A.burg2);
  }

  // Ceremonial ivory robes & golden armor greaves beneath
  const walkOff = p.action === 'walk0' ? 2 : p.action === 'walk1' ? -2 : 0;
  img.rect(cx - 7, top + 24, 15, 19, A.ivory3);
  img.rect(cx - 5, top + 24, 11, 19, A.ivory4);
  img.vline(cx + 7, top + 24, top + 42, A.ivory5);
  // Central royal burgundy & gold ceremonial stole down front of robes
  img.rect(cx - 2, top + 14, 5, 29, A.burg2);
  img.vline(cx - 2, top + 14, top + 42, A.gold4);
  img.vline(cx + 2, top + 14, top + 42, A.gold4);
  img.vline(cx, top + 16, top + 40, A.gold5);
  // Armored golden boots peeking beneath robe hem
  img.rect(cx - 6 - walkOff, 52, 5, 3, A.gold2);
  img.rect(cx + 2 + walkOff, 52, 5, 3, A.gold4);

  // Golden ceremonial breastplate beneath ivory mantle
  img.rect(cx - 7, top + 9, 15, 15, A.gold3);
  img.rect(cx - 6, top + 10, 12, 12, A.gold4);
  img.rect(cx - 7, top + 9, 3, 15, A.gold2);
  // Ivory surcoat lapels framing golden cuirass
  img.rect(cx - 7, top + 9, 4, 15, A.ivory4);
  img.rect(cx + 4, top + 9, 4, 15, A.ivory5);
  img.hline(cx - 7, cx + 7, top + 23, A.gold5);
  // Majestic gilded pauldrons
  ellipse(img, cx - 8, top + 10, 4.2, 3, A.gold3);
  ellipse(img, cx + 8, top + 10, 4.2, 3, A.gold4);
  img.hline(cx + 5, cx + 11, top + 8, A.gold6);

  // Elderly Noble Human Head: Long Silver-White Hair, Noble Face, LONG WHITE BEARD, Ornate Golden Crown
  const hx = cx;
  const hy = top + 2;
  // Long flowing silver-white hair cascading past shoulders
  img.rect(hx - 6, hy - 3, 13, 12, A.ivory4);
  img.rect(hx - 7, hy + 1, 4, 11, A.ivory3);
  img.rect(hx + 4, hy + 1, 4, 11, A.ivory5);
  // Noble face (slight downward gaze when standOver)
  const lookDown = p.action === 'standOver' ? 1 : 0;
  img.rect(hx - 4, hy - 2, 9, 8, A.skin2);
  img.vline(hx + 4, hy - 2, hy + 5, A.skin3);
  img.vline(hx - 4, hy - 2, hy + 5, A.skin1);
  // Furrowed regal brow casting subtle shadow so his crimson eyes pierce unmistakably
  img.hline(hx - 3, hx + 4, hy - 1 + lookDown, A.ivory4);
  img.hline(hx - 2, hx + 3, hy + lookDown, A.skin0);
  // UNMISTAKABLE GLOWING CRIMSON EYES (always readable; blazing intensely in Phase II/III!)
  const eyeCore = glow >= 2 ? A.crim5 : A.crim4;
  const eyeRing = glow >= 2 ? A.crim3 : A.crim2;
  img.put(hx - 1, hy + 1 + lookDown, eyeRing);
  img.put(hx, hy + 1 + lookDown, eyeCore);
  img.put(hx + 2, hy + 1 + lookDown, eyeRing);
  img.put(hx + 3, hy + 1 + lookDown, eyeCore);
  if (glow >= 2) {
    img.set(hx - 2, hy + 1 + lookDown, withAlpha(A.crim3, 190));
    img.set(hx + 4, hy + 1 + lookDown, withAlpha(A.crim3, 190));
  }
  if (glow === 3) {
    img.set(hx, hy + lookDown, A.crim4);
    img.set(hx + 3, hy + lookDown, A.crim4);
  }

  // Long Flowing White Beard reaching gracefully down the chest!
  img.rect(hx - 4, hy + 4, 9, 4, A.ivory5);
  img.rect(hx - 3, hy + 8, 7, 5, A.ivory4);
  img.rect(hx - 2, hy + 13, 5, 4, A.ivory5);
  img.rect(hx - 1, hy + 17, 3, 2, A.ivory4);
  img.vline(hx - 1, hy + 7, hy + 16, A.ivory3);
  img.vline(hx + 2, hy + 6, hy + 14, A.ivory5);

  // Ornate Golden Royal Crown (tall radiant spires + subtle crimson jewel in center)
  img.rect(hx - 5, hy - 6, 11, 4, A.gold3);
  img.hline(hx - 5, hx + 5, hy - 3, A.gold5);
  img.rect(hx - 5, hy - 9, 2, 3, A.gold4);
  img.rect(hx - 1, hy - 11, 3, 5, A.gold5);
  img.set(hx, hy - 12, A.gold6);
  img.rect(hx + 4, hy - 9, 2, 3, A.gold4);
  // Tiny crimson sovereign jewel at crown centre
  img.set(hx, hy - 5, glow >= 2 ? A.crim4 : A.crim2);

  // Regal Golden Sovereign Greatsword / Scepter-Blade
  const sovereignBlade = (x0: number, y0: number, x1: number, y1: number, radiant = false) => {
    limb(img, x0, y0, x1, y1, 1.4, A.gold3);
    img.line(x0, y0, x1, y1, radiant ? A.sun4 : A.gold5);
    if (radiant && glow >= 2) {
      // Subtle crimson vein threading inside his golden light blade in Phase II/III
      img.line(x0 + 1, y0, x1 + 1, y1, A.crim3);
    }
  };

  const hand = (x: number, y: number) => img.disc(x, y, 1.8, A.gold4);

  switch (p.action) {
    case 'idle':
    case 'walk0':
    case 'walk1':
    case 'standOver':
      limb(img, cx + 8, top + 11, cx + 11, top + 19, 1.4, A.ivory4);
      hand(cx + 11, top + 19);
      img.rect(cx + 8, top + 18, 7, 2, A.gold5);
      sovereignBlade(cx + 11, top + 20, cx + 13, 53, false);
      break;
    case 'slashWind':
      limb(img, cx + 6, top + 10, cx + 3, top + 2, 1.4, A.ivory4);
      hand(cx + 3, top + 1);
      img.rect(cx, top, 7, 2, A.gold5);
      sovereignBlade(cx + 2, top - 1, cx - 10, top - 10, true);
      break;
    case 'slash':
      limb(img, cx + 7, top + 10, cx + 14, top + 12, 1.4, A.ivory5);
      hand(cx + 14, top + 12);
      img.rect(cx + 14, top + 9, 2, 7, A.gold5);
      sovereignBlade(cx + 16, top + 12, cx + 33, top + 13, true);
      break;
    case 'slashFollow':
      limb(img, cx + 7, top + 12, cx + 12, top + 20, 1.4, A.ivory4);
      hand(cx + 12, top + 20);
      sovereignBlade(cx + 13, top + 21, cx + 26, 49, false);
      break;
    case 'castWind':
    case 'phase2':
    case 'finalCast':
      // Both arms raised solemnly — golden-ivory (and Phase II/III crimson-veined) light gathering overhead
      limb(img, cx - 7, top + 10, cx - 12, top + 2, 1.4, A.ivory4);
      limb(img, cx + 8, top + 10, cx + 13, top + 2, 1.4, A.ivory5);
      hand(cx + 13, top + 1);
      sovereignBlade(cx + 13, top, cx + 13, 1, true);
      // Light corona behind crown
      if (p.action === 'finalCast' || p.action === 'phase2') {
        for (let a = 0; a < 12; a++) {
          const ang = (a / 12) * Math.PI * 2;
          img.line(cx + Math.cos(ang) * 10, hy - 2 + Math.sin(ang) * 10, cx + Math.cos(ang) * 18, hy - 2 + Math.sin(ang) * 16, a % 3 === 0 ? A.crim3 : A.gold5);
        }
      }
      break;
    case 'cast':
      limb(img, cx + 7, top + 10, cx + 15, top + 9, 1.4, A.ivory5);
      hand(cx + 15, top + 9);
      img.disc(cx + 19, top + 9, 3.2, glow >= 2 ? A.crim3 : A.gold4);
      img.disc(cx + 19, top + 9, 1.8, A.sun4);
      sovereignBlade(cx - 8, top + 18, cx - 12, 52, false);
      break;
    case 'ward':
      limb(img, cx + 6, top + 10, cx + 11, top + 13, 1.4, A.ivory5);
      hand(cx + 11, top + 13);
      sovereignBlade(cx + 11, top + 14, cx + 11, 52, true);
      // Radiant semicircular golden ward arc
      for (let a = -Math.PI * 0.45; a <= Math.PI * 0.45; a += 0.1) {
        const wx = Math.round(cx + Math.cos(a) * 19);
        const wy = Math.round(top + 18 + Math.sin(a) * 20);
        img.set(wx, wy, A.gold5);
        img.set(wx + 1, wy, A.sun4);
      }
      break;
  }

  img.outline(A.ink);
  return img;
}

export function aldricFrames(): Record<string, Pixmap[]> {
  return {
    idle: [kingAldric({ action: 'idle', crimsonGlow: 1 }), kingAldric({ action: 'idle', bob: 1, crimsonGlow: 1 })],
    walk: [kingAldric({ action: 'walk0', crimsonGlow: 1 }), kingAldric({ action: 'walk1', bob: 1, crimsonGlow: 1 })],
    slashWind: [kingAldric({ action: 'slashWind', lean: -2, crimsonGlow: 1 })],
    slash: [kingAldric({ action: 'slash', lean: 3, crimsonGlow: 1 }), kingAldric({ action: 'slashFollow', lean: 1, bob: 1, crimsonGlow: 1 })],
    castWind: [kingAldric({ action: 'castWind', bob: -1, crimsonGlow: 2 })],
    cast: [kingAldric({ action: 'cast', lean: 2, crimsonGlow: 2 })],
    ward: [kingAldric({ action: 'ward', crimsonGlow: 1 })],
    phase2: [kingAldric({ action: 'phase2', bob: -1, crimsonGlow: 3 })],
    finalCast: [kingAldric({ action: 'finalCast', bob: -2, crimsonGlow: 3 })],
    standOver: [kingAldric({ action: 'standOver', crimsonGlow: 3 })],
  };
}

// ── 6. Aurelheim Combat & Boss Light-Magic VFX ────────────────────────────

export function aurelheimFx(): Record<string, Pixmap[]> {
  const out: Record<string, Pixmap[]> = {};

  // High-visibility Dawn Arrow (dark-outlined golden/silver bolt so it pops clearly against bright sky & stone!)
  out['fx.arrow'] = [0, 1].map((f) => {
    const img = new Pixmap(18, 7);
    img.hline(2, 14, 3, A.ink);
    img.hline(3, 13, 2, A.gold5);
    img.hline(3, 13, 3, A.ivory5);
    img.hline(3, 13, 4, A.gold3);
    // Sharp steel arrowhead
    img.set(14, 2, A.steel6);
    img.set(15, 3, A.sun4);
    img.set(14, 4, A.steel5);
    // Burgundy & gold fletching
    img.set(1, 2, A.burg2);
    img.set(2, 1, A.burg3);
    img.set(1, 4, A.burg2);
    img.set(2, 5, A.burg3);
    if (f === 1) img.set(0, 3, A.gold5);
    img.outline(A.ink);
    return img;
  });

  // Sovereign's Blade crescent slash (golden ivory, plus crimson-veined Phase II variant)
  const makeSlash = (crimson: boolean) =>
    [0, 1, 2].map((f) => {
      const img = new Pixmap(38, 36);
      const r0 = [11, 14, 15][f];
      const r1 = [17, 18, 17][f];
      for (let y = 0; y < 36; y++) {
        for (let x = 0; x < 38; x++) {
          const dx = x - 8;
          const dy = (y - 18) * 1.05;
          const d = Math.hypot(dx, dy);
          if (dx < 0 || d < r0 || d > r1) continue;
          const t = (d - r0) / Math.max(1, r1 - r0);
          if (f === 2 && bayer(x, y) < 0.45) continue;
          const c = t > 0.72 ? A.sun4 : t > 0.4 ? (crimson && (y % 3 === 0) ? A.crim3 : A.gold5) : crimson ? A.crim2 : A.gold3;
          img.put(x, y, c);
        }
      }
      return img;
    });
  out['fx.gslash'] = makeSlash(false);
  out['fx.cslash'] = makeSlash(true);

  // Royal Judgment vertical beam segment (24x32 tileable luminous energy column with vertical crimson corruption veins)
  const makeBeam = (crimson: boolean) =>
    [0, 1, 2].map((f) => {
      const img = new Pixmap(24, 32);
      const half = [8, 10, 7][f];
      for (let y = 0; y < 32; y++) {
        for (let x = 12 - half; x < 12 + half; x++) {
          const u = Math.abs(x - 11.5) / half;
          const vein = Math.sin(y * 0.35 + f * 2.1) * 1.4;
          const onVein = crimson && (Math.abs(x - (11.5 - half * 0.55 + vein)) < 1.1 || Math.abs(x - (11.5 + half * 0.55 - vein)) < 1.1);
          let c: Color;
          if (u < 0.32) c = A.sun4;
          else if (onVein) c = A.crim3;
          else if (u < 0.72) c = A.gold5;
          else c = crimson ? A.crim2 : A.gold3;
          if (u > 0.8 && bayer(x, y + f) < 0.48) continue;
          img.put(x, y, c);
        }
      }
      return img;
    });
  out['fx.beam'] = makeBeam(false);
  out['fx.cbeam'] = makeBeam(true);

  // Crown of Radiance magical orb (12x12, high-contrast dark outer ring + radiant core)
  const makeOrb = (crimson: boolean) =>
    [0, 1, 2].map((f) => {
      const img = new Pixmap(12, 12);
      const r = [4.2, 4.8, 4.4][f];
      for (let y = 0; y < 12; y++) {
        for (let x = 0; x < 12; x++) {
          const d = Math.hypot(x - 5.5, y - 5.5);
          if (d > r + 0.8) continue;
          if (d > r) img.put(x, y, crimson ? A.crim0 : A.gold0);
          else if (d > r * 0.6) img.put(x, y, crimson ? A.crim3 : A.gold3);
          else if (d > r * 0.3) img.put(x, y, crimson ? A.gold4 : A.gold5);
          else img.put(x, y, A.sun4);
        }
      }
      return img;
    });
  out['fx.orb'] = makeOrb(false);
  out['fx.corb'] = makeOrb(true);

  // Sacred Dominion floor rune marker (28x10)
  out['fx.rune'] = [0, 1, 2].map((f) => {
    const img = new Pixmap(28, 10);
    const cMain = f === 2 ? A.crim3 : f === 1 ? A.gold5 : A.gold3;
    const cCore = f === 2 ? A.sun4 : A.gold6;
    ellipse(img, 14, 6, 13, 3.5, withAlpha(cMain, 170));
    ellipse(img, 14, 6, 8, 2, cCore);
    img.hline(2, 25, 6, cMain);
    img.vline(14, 2, 9, cCore);
    return img;
  });

  // Warm radial light glows (sunlight, portal golden glow, subtle crimson glow)
  const makeGlow = (r: number, color: Color) => {
    const img = new Pixmap(r * 2, r * 2);
    for (let y = 0; y < r * 2; y++)
      for (let x = 0; x < r * 2; x++) {
        const d = Math.hypot(x + 0.5 - r, y + 0.5 - r) / r;
        if (d >= 1) continue;
        const k = (1 - d) ** 2.2;
        if (bayer(x, y) < k * 1.1) img.put(x, y, withAlpha(color, Math.round(k * 130)));
      }
    return img;
  };
  out['glow.sun'] = [makeGlow(40, A.sun2)];
  out['glow.crimson'] = [makeGlow(22, A.crim3)];

  return out;
}
