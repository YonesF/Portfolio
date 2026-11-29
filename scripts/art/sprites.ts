/**
 * Hand-placed sprites. Every character is one pixel; '.' is transparent.
 * Frames are composed from parts so walk cycles stay consistent.
 */
import { Pixmap, bayer, rng, valueNoise, fbm, type Color } from '../lib/pixmap.ts';
import { P } from './palette.ts';

// ── The wanderer (player / hero) ──────────────────────────────────────────

const HERO_PAL: Record<string, Color> = {
  o: P.abyss,
  '1': P.steel0,
  '2': P.steel1,
  '3': P.steel2,
  '4': P.steel3,
  '5': P.steel4,
  '6': P.steel5,
  v: P.st0,
  c: P.far1,
  C: P.far3,
  K: P.far4,
  k: P.cloud3,
  h: P.par1,
  H: P.par2,
  r: P.red2,
  R: P.red3,
  q: P.red4,
  G: P.gold3,
  g: P.gold2,
  e: P.fire3,
  y: P.fire5,
  b: P.wood1,
  B: P.wood3,
};

export const HERO_W = 20;
export const HERO_H = 24;

const HEAD = [
  '....................',
  '...oo..........oo...',
  '...ohHo......oHho...',
  '....ohHooooooHho....',
  '......o234455o......',
  '......o234556o......',
  '......o23vvvvo......',
  '......o234455o......',
  '......oo2344oo......',
];

// Scarf tail variants (rows 9..12), flowing behind.
const SCARF = [
  [
    '....ooRRqqqRRo......',
    '...oRrroCCCCCKo.....',
    '...orr.oCCCCCKKo....',
    '....o..ocCCCCCKo....',
  ],
  [
    '...oooRRqqqRRo......',
    '..oRRrroCCCCCKo.....',
    '..orr..oCCCCCKKo....',
    '...o...ocCCCCCKo....',
  ],
  [
    '..ooooRRqqqRRo......',
    '.oRRrrroCCCCCKo.....',
    '.oRr...oCCCCCKKo....',
    '..o....ocCCCCCKo....',
  ],
];

// Cloak body rows 13..18 with the lantern arm.
const BODY = [
  '.......ocCCCCCKoo...',
  '.......ocCCCCCK2Bo..',
  '.......ocCCCCCKKoGo.',
  '......occCCCCCKKoeo.',
  '......occCCCCCKkoyo.',
  '......occCCCCCKKooo.',
];

// Cloak hem variants rows 19..21.
const HEM = [
  [
    '.....occCcCCCCKKo...',
    '.....occCcCCcCCKo...',
    '.....ocCcoCcoCCKo...',
  ],
  [
    '.....occCcCCCCKKo...',
    '....occCcCCcCCKo....',
    '....ocCcoCcoCKo.....',
  ],
  [
    '.....occCcCCCCKKo...',
    '......occCcCCcCCKo..',
    '......ocCcoCcoCCKo..',
  ],
];

// Boots rows 22..23.
const BOOTS: Record<string, string[]> = {
  stand: ['......oo2o.o2oo.....', '......o11o.o11o.....'],
  a: ['.....oo2o...o2oo....', '.....o11o...o11o....'],
  b: ['......oo2oo2oo......', '......o11oo11o......'],
  c: ['.......oo22oo.......', '.......o1111o.......'],
  d: ['....oo2o.....o2oo...', '....o11o.....o11o...'],
  jump: ['......o2o..o2o......', '.......o....o.......'],
};

interface HeroPose {
  bob: number;
  scarf: number;
  hem: number;
  boots: string;
  lantern: number;
}

function composeHero(pose: HeroPose): Pixmap {
  const img = new Pixmap(HERO_W, HERO_H);
  img.ascii(BOOTS[pose.boots], HERO_PAL, 0, 22);
  img.ascii(HEM[pose.hem], HERO_PAL, 0, 19 + pose.bob);
  img.ascii(BODY, HERO_PAL, 0, 13 + pose.bob);
  img.ascii(SCARF[pose.scarf], HERO_PAL, 0, 9 + pose.bob);
  img.ascii(HEAD, HERO_PAL, 0, pose.bob);
  if (pose.lantern) {
    // Nudge the lantern for a little swing.
    const swing = new Pixmap(HERO_W, HERO_H);
    swing.blit(img, 0, 0);
    for (let y = 14; y < 20; y++)
      for (let x = 16; x < 20; x++) {
        img.put(x, y + pose.bob, 0);
      }
    for (let y = 14; y < 20; y++)
      for (let x = 16; x < 20; x++) {
        const c = swing.get(x, y + pose.bob);
        if (c & 255) img.put(x + pose.lantern, y + pose.bob, c);
      }
  }
  return img;
}

export function heroFrames(): Record<string, Pixmap[]> {
  return {
    idle: [
      composeHero({ bob: 0, scarf: 0, hem: 0, boots: 'stand', lantern: 0 }),
      composeHero({ bob: 0, scarf: 1, hem: 0, boots: 'stand', lantern: 0 }),
      composeHero({ bob: 1, scarf: 1, hem: 0, boots: 'stand', lantern: 0 }),
      composeHero({ bob: 1, scarf: 0, hem: 0, boots: 'stand', lantern: 0 }),
    ],
    walk: [
      composeHero({ bob: 0, scarf: 1, hem: 1, boots: 'd', lantern: 0 }),
      composeHero({ bob: 1, scarf: 2, hem: 0, boots: 'a', lantern: -1 }),
      composeHero({ bob: 1, scarf: 2, hem: 2, boots: 'c', lantern: -1 }),
      composeHero({ bob: 0, scarf: 1, hem: 1, boots: 'd', lantern: 0 }),
      composeHero({ bob: 1, scarf: 2, hem: 0, boots: 'b', lantern: 1 }),
      composeHero({ bob: 1, scarf: 2, hem: 2, boots: 'c', lantern: 1 }),
    ],
    jump: [composeHero({ bob: 0, scarf: 2, hem: 2, boots: 'jump', lantern: -1 })],
    fall: [composeHero({ bob: 0, scarf: 0, hem: 1, boots: 'jump', lantern: 1 })],
    sit: [sitHero(0), sitHero(1)],
  };
}

function sitHero(phase: number): Pixmap {
  const img = new Pixmap(HERO_W, HERO_H);
  const SIT = [
    '.....occCCCCCKKKoo..',
    '....occCcCCCCCK22o..',
    '....oooooo1112222o..',
    '.........o11oo11o...',
  ];
  img.ascii(SIT, HERO_PAL, 0, 20);
  img.ascii(BODY.slice(0, 3), HERO_PAL, 0, 17);
  img.ascii(SCARF[phase], HERO_PAL, 0, 13);
  img.ascii(HEAD, HERO_PAL, 0, 4 + (phase ? 0 : 0));
  return img;
}

// ── NPCs ──────────────────────────────────────────────────────────────────

const NPC_PAL: Record<string, Color> = {
  ...HERO_PAL,
  m: P.mys1,
  M: P.mys2,
  n: P.mys3,
  N: P.mys4,
  p: P.par2,
  P: P.par3,
  s: hexSkin(),
  S: P.par2,
  w: P.st7,
  W: P.st9,
  h: P.wood2,
  H: P.wood4,
  a: P.gold1,
  A: P.gold4,
  t: P.st4,
  T: P.st6,
};

function hexSkin(): Color {
  return 0xb08a6eff;
}

/** Old wanderer: grey hood, long staff with a hanging bell. */
const ELDER = [
  [
    '...........H........',
    '.....oooo..H........',
    '....otTTTo.H........',
    '...otTttTToH........',
    '...ottvvsToH........',
    '...otvvsSToH........',
    '...ottvWWTosH.......',
    '....otWWWToH........',
    '...ottTTTTToH.......',
    '..ottTtTTTTsH.......',
    '..ottTtTTTToH.......',
    '..otttTtTTToH.......',
    '..otttTtTTToH.......',
    '..otttTttTToH.......',
    '..otttTttTTToH......',
    '..otttTttTTToH......',
    '..ottttTttTToH......',
    '..otttTtttTToH......',
    '...otttTttTToH......',
    '...ottTtttTToH......',
    '...otttttttToH......',
    '...ooooooooooH......',
    '....o11o.o11o.......',
    '....oooo.oooo.......',
  ],
];

/** Archivist: violet robes, tall hood, a floating candle-lit tome. */
const ARCHIVIST = [
  '......oo............',
  '.....oMNo...........',
  '....oMMNNo..........',
  '....oMmmNo..........',
  '...oMmvvsNo.........',
  '...oMvvsSNo.........',
  '...oMmvsSNo.........',
  '...ooMMNNoo.........',
  '..oMMGGGGNNo........',
  '..oMmMGGNNNo..oo....',
  '..oMmMMNNNNo.oPPo...',
  '..oMmMMNNsso.oPpo...',
  '..oMmMMNNNoooPPPo...',
  '..oMmmMNNNo..oppo...',
  '..oMmmMNNNNo..oo....',
  '..oMmmMMNNNo........',
  '..oMmmMMNNNo........',
  '..oMmmMMNNNNo.......',
  '..oMmmmMNNNNo.......',
  '.oMmmmmMNNNNo.......',
  '.oMmmmmMMNNNNo......',
  '.oooooooooooooo.....',
  '....................',
  '....................',
];

/** Guild master: broad, gold-trimmed pauldrons, beard. */
const GUILDMASTER = [
  '....................',
  '......ooooo.........',
  '.....o34455o........',
  '.....o3vvv5o........',
  '.....o3sSso.........',
  '.....oWWWWWo........',
  '....ooWWWWWoo.......',
  '..ooaAoWWWoAaoo.....',
  '.oaAAGoRRRoGAAao....',
  '.o44GoRRqRRoG44o....',
  '.o44ooRRqRRoo44o....',
  '.os3oRRRqRRRo3so....',
  '..oooRRRqRRRoooo....',
  '....oaGGGGGGao......',
  '....oRRRqRRRRo......',
  '....oRRRqRRRRo......',
  '....orRRqRRRro......',
  '....o2233o2233o.....',
  '....o2233o2233o.....',
  '....o2233o2233o.....',
  '....o2233o2233o.....',
  '...oo1122oo1122o....',
  '...o11111oo11111o...',
  '...oooooooooooooo...',
];

/** Blacksmith: leather apron, bare arms, hammer resting on shoulder. */
const SMITH = [
  '..........oo........',
  '.....ooooo45o.......',
  '....osssssoo5o......',
  '....osvvsSo.o4o.....',
  '....osssSSo..oho....',
  '....obbbbbo...oho...',
  '...oossssoo....oho..',
  '..osSoBBBoSso...o...',
  '..osSoBHBoSso.......',
  '..osSoBHBoSso.......',
  '..ossoBHBosso.......',
  '..osooBHBoso........',
  '..oooBBHBBoo........',
  '....oBBHBBo.........',
  '....oBBHBBo.........',
  '....obBHBbo.........',
  '....o22o22o.........',
  '....o22o22o.........',
  '....o22o22o.........',
  '....o22o22o.........',
  '....o22o22o.........',
  '...oo11o11oo........',
  '...o111o111o........',
  '...ooooooooo........',
];

function npc(rows: string[]): Pixmap[] {
  const a = new Pixmap(HERO_W, HERO_H);
  a.ascii(rows, NPC_PAL);
  // Second idle frame: a 1px breath (shift rows 0..14 down).
  const b = new Pixmap(HERO_W, HERO_H);
  b.ascii(rows.slice(15), NPC_PAL, 0, 15);
  b.ascii(rows.slice(0, 15), NPC_PAL, 0, 1);
  return [a, b];
}

export function npcFrames(): Record<string, Pixmap[]> {
  return {
    elder: npc(ELDER[0]),
    archivist: npc(ARCHIVIST),
    guildmaster: npc(GUILDMASTER),
    smith: npc(SMITH),
  };
}

// ── Bonfire ───────────────────────────────────────────────────────────────

export const FIRE_W = 32;
export const FIRE_H = 36;

/** Procedural flame frames over a ring of stones and charred logs. */
export function bonfireFrames(count = 8): Pixmap[] {
  const noise = valueNoise(5);
  const frames: Pixmap[] = [];
  for (let f = 0; f < count; f++) {
    const img = new Pixmap(FIRE_W, FIRE_H);
    const t = (f / count) * Math.PI * 2;
    // Flames
    for (let y = 0; y < FIRE_H - 6; y++)
      for (let x = 0; x < FIRE_W; x++) {
        const h = y / (FIRE_H - 7); // 0 at the tip, 1 at the base
        const cx = FIRE_W / 2 + Math.sin(y / 4 + t) * (1 - h) * 2.2;
        const width = 10 * Math.pow(Math.max(0, h), 0.55);
        const dx = Math.abs(x - cx) / Math.max(0.01, width);
        const n = fbm(noise, x / 4 + Math.cos(t) * 1.5, y / 4 + f * 0.9 + Math.sin(t) * 2, 3);
        const v = (1 - dx) * 1.1 + (n - 0.5) * 0.9 - (1 - h) * 0.55;
        if (v <= 0.18) continue;
        const c =
          v > 0.95 ? P.fire6 : v > 0.78 ? P.fire5 : v > 0.6 ? P.fire4 : v > 0.42 ? P.fire3 : v > 0.3 ? P.fire2 : P.fire1;
        img.put(x, y, c);
      }
    // Sparks
    const r = rng(100 + f);
    for (let i = 0; i < 3; i++) {
      const sx = Math.round(8 + r() * 16);
      const sy = Math.round(2 + r() * 14);
      if (!(img.get(sx, sy) & 255)) img.put(sx, sy, r() > 0.5 ? P.fire4 : P.fire3);
    }
    // Logs
    const base = FIRE_H - 7;
    img.line(7, base + 3, 24, base - 1, P.wood1);
    img.line(7, base + 4, 24, base, P.wood2);
    img.line(8, base - 1, 25, base + 3, P.wood1);
    img.line(8, base, 25, base + 4, P.wood3);
    img.rect(12, base + 1, 8, 2, P.fire1);
    img.set(15, base + 1, P.fire3);
    img.set(17, base + 2, P.fire2);
    // Stone ring
    for (const [sx, w] of [[3, 5], [8, 5], [14, 5], [19, 5], [24, 5]] as const) {
      img.rect(sx, base + 4, w, 3, P.st4);
      img.hline(sx, sx + w - 1, base + 4, P.st6);
      img.set(sx + w - 1, base + 6, P.st2);
    }
    frames.push(img);
  }
  return frames;
}

// ── Treasure chest ────────────────────────────────────────────────────────

const CHEST_PAL: Record<string, Color> = {
  o: P.abyss,
  w: P.wood2,
  W: P.wood3,
  H: P.wood4,
  d: P.wood1,
  g: P.gold2,
  G: P.gold3,
  A: P.gold4,
  i: P.st0,
  y: P.fire5,
  e: P.fire3,
};

const CHEST_CLOSED = [
  '................',
  '................',
  '................',
  '..oooooooooooo..',
  '.oWHHHHHHHHHHWo.',
  '.oGWWWWGGWWWWGo.',
  '.oGwwwwGAwwwwGo.',
  '.ooooooGGooooooo',
  '.oGWWWWoGoWWWGo.',
  '.oGwwwwwowwwwGo.',
  '.oGwwwwwwwwwwGo.',
  '.oGddddddddddGo.',
  '.oooooooooooooo.',
];
const CHEST_AJAR = [
  '................',
  '................',
  '..oooooooooooo..',
  '.oWHHHHHHHHHHWo.',
  '.oGwwwwGGwwwwGo.',
  '.ooooooGGoooooo.',
  '.oyyyyeyyeyyyyo.',
  '.ooooooGGooooooo',
  '.oGWWWWoGoWWWGo.',
  '.oGwwwwwowwwwGo.',
  '.oGwwwwwwwwwwGo.',
  '.oGddddddddddGo.',
  '.oooooooooooooo.',
];
const CHEST_OPEN = [
  '..oooooooooooo..',
  '.oWHHHHHHHHHHWo.',
  '.oGwwwwGGwwwwGo.',
  '.ooooooooooooo..',
  '.oyAyyyyyyyAyyo.',
  '.oyyeyAyyeyyyyo.',
  '.oeyyyyyyyyyeyo.',
  '.ooooooGGooooooo',
  '.oGWWWWoGoWWWGo.',
  '.oGwwwwwowwwwGo.',
  '.oGwwwwwwwwwwGo.',
  '.oGddddddddddGo.',
  '.oooooooooooooo.',
];

export function chestFrames(): Pixmap[] {
  return [CHEST_CLOSED, CHEST_AJAR, CHEST_OPEN].map((rows) => {
    const img = new Pixmap(16, 13);
    img.ascii(rows, CHEST_PAL);
    return img;
  });
}

// ── Small props ───────────────────────────────────────────────────────────

export function torchFrames(): Pixmap[] {
  const frames: Pixmap[] = [];
  const noise = valueNoise(17);
  for (let f = 0; f < 4; f++) {
    const img = new Pixmap(10, 20);
    // Iron bracket
    img.rect(4, 11, 2, 9, P.st3);
    img.rect(2, 11, 6, 2, P.st4);
    img.set(5, 19, P.st2);
    img.rect(3, 9, 4, 2, P.wood2);
    for (let y = 0; y < 10; y++)
      for (let x = 0; x < 10; x++) {
        const h = (y + 1) / 10;
        const w = 3.2 * Math.pow(h, 0.6);
        const cx = 4.5 + Math.sin(y * 0.8 + f * 1.7) * (1 - h) * 1.2;
        const n = fbm(noise, x / 2.5, y / 2.5 + f * 1.3, 2);
        const v = 1 - Math.abs(x - cx) / Math.max(0.01, w) + (n - 0.5) * 0.7 - (1 - h) * 0.3;
        if (v < 0.15) continue;
        img.put(x, y, v > 0.8 ? P.fire5 : v > 0.55 ? P.fire4 : v > 0.35 ? P.fire3 : P.fire2);
      }
    frames.push(img);
  }
  return frames;
}

/** Interaction prompts: a little keycap bubble with ▲ and E variants. */
export function promptFrames(): Pixmap[] {
  const pal: Record<string, Color> = { o: P.abyss, b: P.st3, B: P.st5, g: P.gold3, G: P.gold4 };
  const up = [
    '.ooooooo.',
    'oBBBBBBBo',
    'oBBBgBBBo',
    'oBBgGgBBo',
    'oBgGGGgBo',
    'oBBBBBBBo',
    'obbbbbbbo',
    '.ooooooo.',
    '....o....',
  ];
  const e = [
    '.ooooooo.',
    'oBBBBBBBo',
    'oBBGGGBBo',
    'oBBGgBBBo',
    'oBBGGBBBo',
    'oBBGgBBBo',
    'oBBGGGBBo',
    'obbbbbbbo',
    '.ooooooo.',
  ];
  return [up, e].map((rows) => {
    const img = new Pixmap(9, 9);
    img.ascii(rows, pal);
    return img;
  });
}

/** Dithered soft-light blob used for lantern/torch glows (additive in-game). */
export function glow(radius: number, color: Color): Pixmap {
  const s = radius * 2;
  const img = new Pixmap(s, s);
  for (let y = 0; y < s; y++)
    for (let x = 0; x < s; x++) {
      const d = Math.hypot(x - radius + 0.5, y - radius + 0.5) / radius;
      if (d >= 1) continue;
      const k = (1 - d) ** 1.6;
      if (bayer(x, y) < k * 1.1) img.put(x, y, (color & 0xffffff00) | Math.round(40 + k * 70));
    }
  return img;
}

// ── Bats circling the spires (hero) ───────────────────────────────────────

export function batFrames(): Pixmap[] {
  const pal: Record<string, Color> = { o: P.abyss, s: P.st2 };
  const frames = [
    ['o.......o', 'oo.....oo', '.osoooso.', '..ooooo..', '....o....'],
    ['.........', '....o....', '..ooooo..', '.oosoaoo.'.replace('a', 's'), 'o.......o'],
    ['.........', 'o.......o', '.ooosooo.', '..ooooo..', '....o....'],
  ];
  return frames.map((rows) => {
    const img = new Pixmap(9, 5);
    img.ascii(rows, pal);
    return img;
  });
}
