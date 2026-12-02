/**
 * Tiles and props for Adventure Mode. Mostly procedural (bricks, planks,
 * shelves) with ASCII for the small iconic pieces.
 */
import { Pixmap, bayer, rng, type Color } from '../lib/pixmap.ts';
import { P } from './palette.ts';

export const TILE = 16;

function bricks(img: Pixmap, x0: number, y0: number, w: number, h: number, face: Color, mortar: Color, lit: Color, seed: number): void {
  const r = rng(seed);
  for (let y = y0; y < y0 + h; y++)
    for (let x = x0; x < x0 + w; x++) {
      const row = Math.floor((y - y0) / 5);
      const off = row % 2 ? 4 : 0;
      const bx = (x - x0 + off) % 8;
      const by = (y - y0) % 5;
      let c = face;
      if (by === 4 || bx === 7) c = mortar;
      else if (by === 0) c = lit;
      img.set(x, y, c);
    }
  for (let i = 0; i < (w * h) / 40; i++) img.set(x0 + Math.floor(r() * w), y0 + Math.floor(r() * h), mortar);
}

/**
 * Earth: a lit crust dithered into dark soil, with roots, embedded stones and
 * the odd bone. Features stay off the tile borders so neighbours always meet.
 */
function soil(v: number, layer: 'top' | 'mid' | 'deep'): Pixmap {
  const r = rng(300 + v * 7 + (layer === 'top' ? 0 : layer === 'mid' ? 100 : 200));
  const img = new Pixmap(TILE, TILE);
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      let c: Color = layer === 'deep' ? P.st0 : P.st1;
      if (layer === 'top') {
        if (y < 3) c = P.st3;
        else if (y < 7) c = bayer(x, y) < (7 - y) / 5 ? P.st2 : P.st1;
      } else if (layer === 'mid' && y > 9) c = bayer(x, y) < (y - 9) / 9 ? P.st0 : P.st1;
      img.set(x, y, c);
    }
  if (layer === 'top') {
    img.hline(0, 15, 0, P.st5);
    for (let x = 0; x < 16; x++) {
      if (r() > 0.6) img.set(x, 1, P.st4);
      if (r() > 0.7) img.set(x, 2, P.st2);
      // Red moss creeping over the lip.
      if (r() > 0.55) img.set(x, 0, r() > 0.5 ? P.red2 : P.red3);
    }
    // Roots reaching down into the soil.
    for (let i = 0; i < 2; i++) {
      let x = 2 + Math.floor(r() * 12);
      const len = 6 + Math.floor(r() * 5);
      for (let y = 3; y < len; y++) {
        img.set(x, y, y < 5 ? P.wood2 : P.wood1);
        if (r() > 0.6) x = Math.max(1, Math.min(14, x + (r() > 0.5 ? 1 : -1)));
      }
    }
  }
  // Embedded stones: lit top, body, shadow underneath.
  const count = layer === 'top' ? 2 : layer === 'mid' ? 3 : 2;
  for (let i = 0; i < count; i++) {
    const w = 2 + Math.floor(r() * 3);
    const x0 = 1 + Math.floor(r() * (13 - w));
    const y0 = (layer === 'top' ? 8 : 1) + Math.floor(r() * (layer === 'top' ? 5 : 11));
    const lit = layer === 'deep' ? P.st2 : P.st4;
    const body = layer === 'deep' ? P.st1 : P.st3;
    img.hline(x0 + 1, x0 + w - 1, y0, lit);
    img.hline(x0, x0 + w, y0 + 1, body);
    img.hline(x0 + 1, x0 + w - 1, y0 + 2, P.st0);
  }
  return img;
}

/** A bone, long buried: a rare soil tile scattered by the level renderer. */
function buriedBone(): Pixmap {
  const img = soil(2, 'mid');
  img.hline(4, 9, 9, P.st4);
  img.set(3, 8, P.par1);
  img.set(3, 10, P.st4);
  img.set(10, 8, P.par1);
  img.set(10, 10, P.st4);
  return img;
}

/** A tile with its left or right face exposed: a shadowed face and a rounded lip. */
function exposed(src: Pixmap, side: 'l' | 'r', top: boolean): Pixmap {
  const img = src.crop(0, 0, TILE, TILE);
  const x = side === 'l' ? 0 : TILE - 1;
  const inX = side === 'l' ? 1 : TILE - 2;
  for (let y = 0; y < TILE; y++) {
    img.put(x, y, P.st0);
    if (y > 3 && bayer(inX, y) < 0.35) img.set(inX, y, P.st2);
  }
  if (top) {
    img.put(x, 0, 0);
    img.put(x, 1, 0);
    img.put(inX, 0, 0);
    img.set(inX, 1, P.st5);
    // Red moss spilling down over the edge.
    for (let y = 2; y < 7; y++) if (bayer(x, y) < 0.7 - y * 0.08) img.set(x, y, y < 4 ? P.red3 : P.red2);
  }
  return img;
}

export function tiles(): Record<string, Pixmap> {
  const out: Record<string, Pixmap> = {};
  for (let v = 0; v < 3; v++) {
    out[`ground-top-${v}`] = soil(v, 'top');
    out[`ground-${v}`] = soil(v, 'mid');
    out[`ground-deep-${v}`] = soil(v, 'deep');
  }
  out['ground-bone'] = buriedBone();
  out['ground-top-l'] = exposed(out['ground-top-0'], 'l', true);
  out['ground-top-r'] = exposed(out['ground-top-1'], 'r', true);
  out['ground-side-l'] = exposed(out['ground-0'], 'l', false);
  out['ground-side-r'] = exposed(out['ground-1'], 'r', false);

  const wall = new Pixmap(TILE, TILE);
  bricks(wall, 0, 0, 16, 16, P.st2, P.st1, P.st3, 7);
  out['brick'] = wall;
  const wallDark = new Pixmap(TILE, TILE);
  bricks(wallDark, 0, 0, 16, 16, P.st1, P.st0, P.st2, 9);
  out['brick-dark'] = wallDark;

  const block = new Pixmap(TILE, TILE);
  block.rect(0, 0, 16, 16, P.st3);
  block.hline(0, 15, 0, P.st5);
  block.vline(0, 0, 15, P.st4);
  block.hline(0, 15, 15, P.st1);
  block.vline(15, 0, 15, P.st1);
  block.set(5, 6, P.st2);
  block.set(10, 10, P.st2);
  block.set(11, 10, P.st4);
  out['block'] = block;

  const floor = new Pixmap(TILE, TILE);
  floor.rect(0, 0, 16, 16, P.wood1);
  floor.rect(0, 0, 16, 4, P.wood3);
  floor.hline(0, 15, 0, P.wood4);
  floor.vline(7, 0, 3, P.wood1);
  floor.rect(0, 4, 16, 12, P.st1);
  for (let x = 0; x < 16; x += 4) floor.set(x + 1, 8 + (x % 3), P.st2);
  out['floor'] = floor;

  const plank = new Pixmap(TILE, 6);
  plank.rect(0, 0, 16, 4, P.wood3);
  plank.hline(0, 15, 0, P.wood4);
  plank.hline(0, 15, 3, P.wood1);
  plank.set(3, 1, P.st5);
  plank.set(12, 1, P.st5);
  plank.rect(6, 4, 4, 2, P.wood1);
  out['plank'] = plank;

  for (let v = 0; v < 3; v++) {
    const r = rng(400 + v);
    const tuft = new Pixmap(TILE, 8);
    for (let x = 0; x < 16; x++) {
      if (r() > 0.7) continue;
      const h = 1 + Math.floor(r() * 7);
      for (let k = 0; k < h; k++) {
        const t = k / h;
        tuft.set(x + (k > h * 0.6 && r() > 0.5 ? 1 : 0), 7 - k, t > 0.8 ? P.red5 : t > 0.45 ? P.red3 : P.red2);
      }
    }
    out[`tuft-${v}`] = tuft;
  }
  return out;
}

// ── Building facades ──────────────────────────────────────────────────────

export interface Facade {
  img: Pixmap;
  /** Door centre x and bottom y in local pixels. */
  doorX: number;
}

interface FacadeSpec {
  w: number;
  h: number;
  roof: 'gable' | 'spire' | 'flat';
  roofColor: Color;
  roofLit: Color;
  windowLight: Color;
  accent: Color;
  banner?: Color;
  sign: (img: Pixmap, cx: number, cy: number) => void;
  seed: number;
  timber?: boolean;
}

function archHole(img: Pixmap, cx: number, bottom: number, w: number, h: number, c: Color, rim?: Color): void {
  const r = w / 2;
  for (let y = bottom - h; y < bottom; y++)
    for (let x = Math.floor(cx - r); x < Math.ceil(cx + r); x++) {
      const top = bottom - h + r;
      if (y < top && Math.hypot((x + 0.5 - cx) / r, (y + 0.5 - top) / r) > 1) continue;
      img.put(x, y, c);
    }
  if (rim) {
    for (let y = bottom - h - 1; y < bottom; y++)
      for (let x = Math.floor(cx - r) - 1; x <= Math.ceil(cx + r); x++) {
        if (img.get(x, y) === c) continue;
        const n = img.get(x - 1, y) === c || img.get(x + 1, y) === c || img.get(x, y + 1) === c;
        if (n) img.put(x, y, rim);
      }
  }
}

function facade(spec: FacadeSpec): Facade {
  const { w, h } = spec;
  const img = new Pixmap(w, h);
  const roofH = spec.roof === 'flat' ? 6 : spec.roof === 'spire' ? 46 : 30;
  const wallTop = roofH;
  // Walls
  bricks(img, 2, wallTop, w - 4, h - wallTop, P.st3, P.st2, P.st4, spec.seed);
  if (spec.timber) {
    img.rect(2, wallTop, w - 4, h - wallTop, P.par1);
    for (let y = wallTop; y < h; y++) for (let x = 2; x < w - 2; x++) if (bayer(x, y) < 0.18) img.set(x, y, P.par0);
    for (let x = 2; x < w - 2; x += 14) img.rect(x, wallTop, 3, h - wallTop, P.wood1);
    img.rect(2, wallTop, w - 4, 3, P.wood1);
    img.rect(2, wallTop + Math.floor((h - wallTop) / 2), w - 4, 3, P.wood1);
    for (let x = 2; x < w - 16; x += 28) {
      img.line(x + 3, wallTop + 3, x + 16, wallTop + Math.floor((h - wallTop) / 2), P.wood1);
      img.line(x + 4, wallTop + 3, x + 17, wallTop + Math.floor((h - wallTop) / 2), P.wood1);
    }
  }
  // Plinth
  img.rect(0, h - 6, w, 6, P.st2);
  img.hline(0, w - 1, h - 6, P.st5);
  // Corner quoins
  for (let y = wallTop; y < h - 6; y += 6) {
    img.rect(0, y, 5, 4, P.st4);
    img.rect(w - 5, y, 5, 4, P.st4);
    img.hline(0, 4, y, P.st6);
    img.hline(w - 5, w - 1, y, P.st6);
  }
  // Roof
  if (spec.roof === 'gable') {
    for (let y = 0; y < roofH; y++) {
      const half = Math.round(((y + 1) / roofH) * (w / 2 + 4));
      for (let x = Math.round(w / 2 - half); x < Math.round(w / 2 + half); x++) {
        const shingle = (y % 4 === 3) || ((x + (Math.floor(y / 4) % 2) * 3) % 6 === 0);
        img.set(x, y, shingle ? P.st0 : x > w / 2 ? spec.roofLit : spec.roofColor);
      }
    }
    img.hline(0, w - 1, roofH - 1, P.st0);
  } else if (spec.roof === 'spire') {
    for (let y = 0; y < roofH; y++) {
      const half = Math.round(((y + 1) / roofH) ** 1.4 * (w / 2 + 2));
      for (let x = Math.round(w / 2 - half); x < Math.round(w / 2 + half); x++) {
        const shingle = (y % 3 === 2) || ((x + (Math.floor(y / 3) % 2) * 2) % 4 === 0);
        img.set(x, y, shingle ? P.st0 : x > w / 2 ? spec.roofLit : spec.roofColor);
      }
    }
    img.rect(Math.floor(w / 2) - 1, 0, 2, 4, P.gold3);
  } else {
    img.rect(0, 0, w, roofH, P.st2);
    for (let x = 0; x < w; x += 6) img.rect(x, 0, 4, 3, P.st4);
  }
  // Windows
  const doorX = Math.floor(w / 2);
  const winY = wallTop + 12;
  for (const wx of [Math.floor(w * 0.2), Math.floor(w * 0.8)]) {
    archHole(img, wx, winY + 16, 8, 16, P.st0, P.st5);
    for (let y = winY + 4; y < winY + 16; y++)
      for (let x = wx - 3; x < wx + 3; x++) if (x !== wx && y !== winY + 9) img.put(x, y, bayer(x, y) < 0.7 ? spec.windowLight : P.fire2);
  }
  // Banners
  if (spec.banner) {
    for (const bx of [Math.floor(w * 0.34) - 3, Math.floor(w * 0.66) - 2]) {
      img.rect(bx, wallTop + 4, 6, 20, spec.banner);
      img.vline(bx + 5, wallTop + 4, wallTop + 23, P.red2);
      img.set(bx + 2, wallTop + 10, spec.accent);
      img.set(bx + 3, wallTop + 10, spec.accent);
      img.set(bx + 2, wallTop + 11, spec.accent);
      img.put(bx + 2, wallTop + 23, 0);
      img.put(bx + 3, wallTop + 23, 0);
      img.put(bx + 3, wallTop + 22, 0);
      img.hline(bx - 1, bx + 6, wallTop + 3, P.gold2);
    }
  }
  // Door
  archHole(img, doorX, h - 6, 18, 30, P.wood1, P.st6);
  for (let y = h - 34; y < h - 6; y++)
    for (let x = doorX - 8; x < doorX + 8; x++)
      if (img.get(x, y) === P.wood1 && (x - doorX + 8) % 4 !== 3) img.put(x, y, P.wood2);
  img.set(doorX + 4, h - 18, P.gold3);
  img.hline(doorX - 8, doorX + 7, h - 26, P.st2);
  img.hline(doorX - 8, doorX + 7, h - 14, P.st2);
  // Hanging sign
  const sy = h - 50;
  img.hline(doorX - 10, doorX + 10, sy - 3, P.st1);
  img.vline(doorX - 7, sy - 3, sy, P.st1);
  img.vline(doorX + 7, sy - 3, sy, P.st1);
  img.rect(doorX - 9, sy, 19, 11, P.wood2);
  img.hline(doorX - 9, doorX + 9, sy, P.wood4);
  img.rect(doorX - 9, sy + 10, 19, 1, P.wood0);
  spec.sign(img, doorX, sy + 5);
  return { img, doorX };
}

const ICON_PAL: Record<string, Color> = {
  o: P.abyss,
  g: P.gold2,
  G: P.gold3,
  A: P.gold4,
  p: P.par2,
  P: P.par3,
  r: P.red3,
  R: P.red4,
  s: P.st6,
  S: P.st9,
  m: P.mys3,
  M: P.mys4,
  e: P.fire3,
  y: P.fire5,
  w: P.wood3,
  d: P.wood1,
};

function stamp(rows: string[]) {
  return (img: Pixmap, cx: number, cy: number) =>
    img.ascii(rows, ICON_PAL, cx - Math.floor(rows[0].length / 2), cy - Math.floor(rows.length / 2));
}

const SIGN_BOOK = stamp(['.mmmm.', 'mPPPPm', 'mPpPPm', 'mPPPPm', 'mmmmmm']);
const SIGN_CREST = stamp(['.GGGGG.', 'GrrrrrG', 'GrRRRrG', '.GrrrG.', '..GGG..']);
const SIGN_SWORD = stamp(['....SS', '...SS.', 'G.SS..', '.GS...', 'dG....']);
const SIGN_HAMMER = stamp(['ssss..', 'sSSs..', '..w...', '..w...', '..w...']);

export function facades(): Record<string, Facade> {
  return {
    hall: facade({ w: 104, h: 118, roof: 'gable', roofColor: P.mys1, roofLit: P.mys2, windowLight: P.fire3, accent: P.gold3, banner: P.mys2, sign: SIGN_CREST, seed: 1 }),
    library: facade({ w: 92, h: 132, roof: 'spire', roofColor: P.st2, roofLit: P.st4, windowLight: P.mys4, accent: P.gold3, banner: P.mys2, sign: SIGN_BOOK, seed: 2 }),
    guild: facade({ w: 112, h: 112, roof: 'gable', roofColor: P.red1, roofLit: P.red2, windowLight: P.fire4, accent: P.gold3, banner: P.red3, sign: SIGN_SWORD, seed: 3, timber: true }),
    forge: facade({ w: 84, h: 86, roof: 'flat', roofColor: P.st2, roofLit: P.st3, windowLight: P.fire3, accent: P.gold3, sign: SIGN_HAMMER, seed: 4 }),
  };
}

// ── Props ─────────────────────────────────────────────────────────────────

const PROP_PAL: Record<string, Color> = {
  ...ICON_PAL,
  '0': P.st0,
  '1': P.st1,
  '2': P.st2,
  '3': P.st3,
  '4': P.st4,
  '5': P.st5,
  '6': P.st6,
  '7': P.st7,
  W: P.wood4,
  D: P.wood2,
  c: P.cloud3,
  C: P.cloud4,
  k: P.cloud2,
};

const SIGNPOST = [
  '..oooooooooooo......',
  '.oWWWWWWWWWWWWoo....',
  '.owdwwdwwwdwwwwwo...',
  '.owwwwwwwdwwwwwwwo..',
  '.oddddddddddddddo...',
  '..ooooooooooooooo...',
  '.......owwo.........',
  '.......owdo.........',
  '.......owwo.........',
  '.......owwo.........',
  '.......owdo.........',
  '.......owwo.........',
  '.......owwo.........',
  '.......owdo.........',
  '.......owwo.........',
  '......ooddoo........',
];

const MILESTONE = [
  '...oooooo...',
  '..o455554o..',
  '.o45444443o.',
  '.o44344443o.',
  '.o44444443o.',
  '.o44344443o.',
  '.o44444343o.',
  '.o43444443o.',
  '.o44444443o.',
  '.o44443443o.',
  '.o34444443o.',
  'oo33333332oo',
  'o2222222221o',
  'oooooooooooo',
];

const RUNE = ['.y.', 'yyy', '.y.', 'y.y', '.y.'];

const ANVIL = [
  '..oooooooooooooo..',
  '.o66666666666665o.',
  'oo45555555555554oo',
  'o3444444444444443o',
  '.oo3333333333333o.',
  '...oo23333332oo...',
  '.....o233332o.....',
  '.....o222222o.....',
  '....o22222222o....',
  '...o1111111111o...',
  '...oooooooooooo...',
];

const LECTERN = [
  '..oooooooooooo..',
  '.oPPPPPmPPPPPPo.',
  '.oPpPPPmPPpPPPo.',
  '.oPPPPPmPPPPPPo.',
  '..oooooooooooo..',
  '...oWWWWWWWWo...',
  '....oDDDDDDo....',
  '.....oDWWDo.....',
  '.....oDWWDo.....',
  '.....oDWWDo.....',
  '.....oDWWDo.....',
  '.....oDWWDo.....',
  '....ooDWWDoo....',
  '...oDDDDDDDDo...',
  '...oooooooooo...',
];

const PEDESTAL = [
  '..oooooooooo..',
  '.o5555555555o.',
  '.oo44444444oo.',
  '...o344443o...',
  '...o344443o...',
  '...o344443o...',
  '...o344443o...',
  '...o344443o...',
  '..oo344443oo..',
  '.o4444444444o.',
  '.o2222222222o.',
  '.oooooooooooo.',
];

const TROPHY = [
  '.oooooooo.',
  'oAGGGGGGgo',
  'oGoAGGGogo',
  'oGooAGgogo',
  '.oooGGooo.',
  '...oGgo...',
  '...oGgo...',
  '..oGGGgo..',
  '.oggggggo.',
  '.oooooooo.',
];
const MEDAL = [
  '..oo..oo..',
  '..orooro..',
  '...orro...',
  '...oRro...',
  '..oooooo..',
  '.oAGGGGgo.',
  '.oGAGGggo.',
  '.oGGGGggo.',
  '.ogGGggg..',
  '..oooooo..',
];
const SCROLL = [
  '..........',
  '.oooooooo.',
  'oPPPPPPPpo',
  'opoooooopo',
  '.oPPPPPpo.',
  '.oPppppPo.',
  '.oPPPPPpo.',
  'opoooooopo',
  'oPPPPPPPpo',
  '.oooooooo.',
];

const CROW = [
  [
    '...ooo....',
    '..oo2oo...',
    '.oeooooo..',
    '..o12221o.',
    '...o1111oo',
    '....o..o..',
  ],
  [
    '...ooo....',
    '..oo2oo...',
    '.oeooooo..',
    '..o1222oo.',
    '...o111o.o',
    '....o..o..',
  ],
];

export function props(): Record<string, Pixmap[]> {
  const one = (rows: string[], pal: Record<string, Color> = PROP_PAL) => {
    const img = new Pixmap(rows[0].length, rows.length);
    img.ascii(rows, pal);
    return img;
  };
  const out: Record<string, Pixmap[]> = {};

  out.signpost = [one(SIGNPOST)];
  out.milestone = [0, 1].map((lit) => {
    const img = one(MILESTONE);
    img.ascii(RUNE.map((r) => (lit ? r : r.replace(/y/g, 'g'))), PROP_PAL, 4, 4);
    return img;
  });
  out.anvil = [one(ANVIL)];
  out.lectern = [0, 1].map((f) => {
    const img = one(LECTERN);
    if (f) {
      img.set(4, 0, P.mys5);
      img.set(11, 0, P.mys5);
      img.set(7, 0, P.mys4);
    }
    return img;
  });
  out.pedestal = [one(PEDESTAL)];
  out.trophy = [one(TROPHY)];
  out.medal = [one(MEDAL)];
  out.scroll = [one(SCROLL)];
  out.crow = CROW.map((rows) => one(rows));

  // Gothic window with moonlight.
  const win = new Pixmap(18, 32);
  archHole(win, 9, 31, 16, 30, P.st4);
  archHole(win, 9, 29, 12, 26, P.sky3);
  for (let y = 4; y < 29; y++)
    for (let x = 3; x < 15; x++) {
      if (win.get(x, y) !== P.sky3) continue;
      const t = (y - 4) / 25;
      win.put(x, y, bayer(x, y) < t ? P.cloud2 : bayer(x + 1, y) < 0.3 ? P.cloud3 : P.sky4);
    }
  win.vline(9, 6, 28, P.st3);
  win.hline(3, 14, 18, P.st3);
  win.rect(1, 29, 16, 3, P.st5);
  win.hline(1, 16, 29, P.st6);
  out.window = [win];

  // Banner
  const banner = new Pixmap(12, 32);
  banner.rect(0, 0, 12, 2, P.gold2);
  banner.hline(0, 11, 0, P.gold3);
  banner.rect(1, 2, 10, 28, P.red3);
  banner.vline(10, 2, 29, P.red2);
  banner.vline(1, 2, 29, P.red4);
  banner.ascii(['.GG.', 'GAAG', '.GG.', '.G..', 'GGG.'], PROP_PAL, 4, 9);
  for (const [x, y] of [[1, 29], [2, 29], [5, 29], [6, 29], [6, 28], [9, 29], [10, 29], [10, 28], [3, 28]] as const) banner.put(x, y, 0);
  out.banner = [banner];

  // Bookshelf
  const shelf = new Pixmap(34, 46);
  const r = rng(77);
  shelf.rect(0, 0, 34, 46, P.wood1);
  shelf.rect(0, 0, 34, 2, P.wood3);
  shelf.hline(0, 33, 0, P.wood4);
  const spine = [P.red3, P.mys3, P.st5, P.gold2, P.moss2, P.red2, P.mys2, P.par1, P.wood3];
  for (let row = 0; row < 4; row++) {
    const y0 = 3 + row * 11;
    shelf.rect(2, y0, 30, 9, P.wood0);
    let x = 2;
    while (x < 31) {
      const bw = 2 + Math.floor(r() * 2);
      const bh = 5 + Math.floor(r() * 4);
      if (r() < 0.12) {
        x += bw;
        continue;
      }
      const c = spine[Math.floor(r() * spine.length)];
      shelf.rect(x, y0 + 9 - bh, Math.min(bw, 32 - x), bh, c);
      shelf.set(x, y0 + 9 - bh + 1, P.gold3);
      x += bw;
    }
    shelf.rect(0, y0 + 9, 34, 2, P.wood3);
    shelf.hline(0, 33, y0 + 9, P.wood4);
  }
  shelf.vline(0, 0, 45, P.wood2);
  shelf.vline(33, 0, 45, P.wood0);
  out.bookshelf = [shelf];

  // Quest board
  const board = new Pixmap(40, 34);
  board.rect(2, 0, 3, 34, P.wood2);
  board.rect(35, 0, 3, 34, P.wood2);
  board.rect(0, 2, 40, 22, P.wood3);
  board.rect(2, 4, 36, 18, P.wood1);
  board.hline(0, 39, 2, P.wood4);
  const notes: Array<[number, number, number, number, Color]> = [
    [4, 6, 8, 10, P.par3], [14, 5, 9, 8, P.par2], [25, 6, 10, 12, P.par3], [6, 15, 7, 6, P.par2], [15, 14, 8, 7, P.par3],
  ];
  for (const [x, y, w, h, c] of notes) {
    board.rect(x, y, w, h, c);
    for (let yy = y + 2; yy < y + h - 1; yy += 2) board.hline(x + 1, x + w - 2, yy, P.par1);
    board.set(x + Math.floor(w / 2), y, P.red3);
  }
  board.rect(28, 13, 3, 3, P.red3);
  board.set(29, 14, P.red5);
  board.rect(0, 24, 40, 2, P.wood2);
  out.questboard = [board];

  // Portrait of the wanderer
  const portrait = new Pixmap(24, 30);
  portrait.rect(0, 0, 24, 30, P.gold2);
  portrait.rect(1, 1, 22, 28, P.gold3);
  portrait.rect(3, 3, 18, 24, P.gold1);
  portrait.rect(4, 4, 16, 22, P.mys1);
  for (let y = 4; y < 26; y++) for (let x = 4; x < 20; x++) if (bayer(x, y) < (y - 4) / 40) portrait.set(x, y, P.mys2);
  portrait.ascii(
    [
      '.o........o.',
      '.oHo....oHo.',
      '..oHooooHo..',
      '..o234455o..',
      '..o234556o..',
      '..o23vvvvo..',
      '..o234455o..',
      '..oo2344oo..',
      '.ooRRqqqRRo.',
      'oCCCCCCCCCKo',
      'oCCCCCCCCCKo',
    ],
    { ...PROP_PAL, H: P.par2, '2': P.steel1, '3': P.steel2, '4': P.steel3, '5': P.steel4, '6': P.steel5, v: P.st0, R: P.red3, q: P.red4, C: P.far3, K: P.far4 },
    6,
    13,
  );
  for (let x = 0; x < 24; x += 3) {
    portrait.set(x, 0, P.gold4);
    portrait.set(x, 29, P.gold1);
  }
  out.portrait = [portrait];

  // Forge: brick oven with a breathing glow.
  out.forge = [0, 1, 2].map((f) => {
    const img = new Pixmap(34, 34);
    bricks(img, 2, 8, 30, 26, P.st2, P.st1, P.st3, 21);
    img.rect(12, 0, 10, 10, P.st2);
    img.rect(11, 0, 12, 2, P.st4);
    archHole(img, 17, 30, 16, 14, P.fire1, P.st5);
    const glowC = [P.fire2, P.fire3, P.fire4][f];
    archHole(img, 17, 30, 12, 10, glowC);
    archHole(img, 17, 30, 6, 5, f === 2 ? P.fire5 : P.fire4);
    img.rect(0, 30, 34, 4, P.st3);
    img.hline(0, 33, 30, P.st5);
    return img;
  });

  // Weapon rack
  const rack = new Pixmap(28, 30);
  rack.rect(0, 26, 28, 4, P.wood2);
  rack.rect(1, 2, 2, 26, P.wood2);
  rack.rect(25, 2, 2, 26, P.wood2);
  rack.rect(0, 4, 28, 2, P.wood3);
  rack.rect(0, 18, 28, 2, P.wood3);
  for (const x of [6, 12, 18]) {
    rack.vline(x, 0, 24, P.st6);
    rack.vline(x + 1, 0, 24, P.st4);
    rack.hline(x - 2, x + 3, 19, P.gold2);
    rack.rect(x, 20, 2, 4, P.wood1);
  }
  rack.rect(21, 4, 4, 6, P.st5);
  rack.vline(22, 4, 25, P.wood3);
  out.rack = [rack];

  // Lamppost (the flame comes from the torch frames).
  const post = new Pixmap(10, 44);
  post.rect(4, 12, 2, 32, P.st2);
  post.vline(5, 12, 43, P.st4);
  post.rect(2, 40, 6, 4, P.st3);
  post.rect(1, 9, 8, 3, P.st3);
  post.hline(1, 8, 9, P.st5);
  out.lamppost = [post];

  // Floating memory wisp
  out.wisp = [0, 1, 2].map((f) => {
    const img = new Pixmap(11, 11);
    const rad = [3.6, 4.2, 3.9][f];
    for (let y = 0; y < 11; y++)
      for (let x = 0; x < 11; x++) {
        const d = Math.hypot(x - 5, y - 5);
        if (d < rad * 0.45) img.put(x, y, P.par4);
        else if (d < rad * 0.8) img.put(x, y, P.mys5);
        else if (d < rad && bayer(x + f, y) < 0.6) img.put(x, y, P.mys4);
      }
    return img;
  });

  // Candle cluster
  out.candles = [0, 1].map((f) => {
    const img = new Pixmap(12, 12);
    for (const [x, h] of [[2, 6], [5, 8], [8, 5]] as const) {
      img.rect(x, 12 - h, 2, h, P.par3);
      img.vline(x + 1, 12 - h, 11, P.par2);
      img.set(x + (f ? 1 : 0), 12 - h - 1, P.fire4);
      img.set(x + (f ? 1 : 0), 12 - h - 2, f ? P.fire5 : P.fire3);
    }
    return img;
  });

  // Barrel and crate
  const barrel = new Pixmap(14, 16);
  barrel.rect(1, 1, 12, 15, P.wood2);
  barrel.rect(0, 3, 14, 11, P.wood2);
  for (const x of [3, 7, 10]) barrel.vline(x, 1, 15, P.wood1);
  barrel.hline(0, 13, 4, P.st4);
  barrel.hline(0, 13, 12, P.st4);
  barrel.hline(1, 12, 1, P.wood4);
  out.barrel = [barrel];

  // Graveyard pieces and foliage for the outdoor road.
  const tomb = new Pixmap(12, 15);
  for (let y = 0; y < 15; y++)
    for (let x = 0; x < 12; x++) {
      if (y < 6 && Math.hypot((x - 5.5) / 6, (y - 6) / 6) > 1) continue;
      tomb.put(x, y, x === 11 ? P.st5 : x === 0 ? P.st2 : P.st4);
    }
  tomb.hline(3, 8, 6, P.st2);
  tomb.vline(5, 4, 9, P.st2);
  tomb.rect(0, 13, 12, 2, P.st2);
  for (const [x, y] of [[2, 12], [3, 12], [9, 12], [4, 11]] as const) tomb.put(x, y, P.moss2);
  out.tomb = [tomb];

  const crossP = new Pixmap(11, 18);
  crossP.rect(4, 0, 3, 18, P.st4);
  crossP.rect(0, 4, 11, 3, P.st4);
  crossP.vline(6, 0, 17, P.st5);
  crossP.hline(0, 10, 4, P.st5);
  crossP.vline(4, 0, 17, P.st2);
  out.cross = [crossP];

  const tree = new Pixmap(44, 64);
  const treeR = rng(91);
  const branch = (sx: number, sy: number, a: number, len: number, w: number, depth: number) => {
    const ex = sx + Math.cos(a) * len;
    const ey = sy - Math.sin(a) * len;
    for (let k = 0; k < w; k++) tree.line(sx + k - w / 2, sy, ex + k - w / 2, ey, k === w - 1 ? P.st3 : P.st1);
    if (depth > 0) {
      branch(ex, ey, a + 0.5 + treeR() * 0.3, len * 0.7, Math.max(1, w - 1), depth - 1);
      branch(ex, ey, a - 0.5 - treeR() * 0.3, len * 0.7, Math.max(1, w - 1), depth - 1);
    }
  };
  tree.rect(19, 30, 5, 34, P.st1);
  tree.vline(23, 30, 63, P.st3);
  tree.rect(16, 60, 11, 4, P.st1);
  branch(21, 32, Math.PI / 2, 14, 4, 3);
  out.deadtree = [tree];

  const rock = new Pixmap(18, 9);
  for (let y = 0; y < 9; y++)
    for (let x = 0; x < 18; x++)
      if (Math.hypot((x - 8.5) / 9, (y - 9) / 9) <= 1) rock.put(x, y, y < 2 ? P.st5 : x > 12 ? P.st2 : P.st3);
  out.rock = [rock];

  const bush = new Pixmap(20, 10);
  const bushR = rng(93);
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(bushR() * 20);
    const h = 2 + Math.floor(bushR() * 8);
    for (let k = 0; k < h; k++) bush.put(x, 9 - k, k > h * 0.7 ? P.red4 : k > h * 0.3 ? P.red3 : P.red2);
  }
  out.bush = [bush];

  // Interior door: arched planks in a stone frame.
  const door = new Pixmap(26, 38);
  bricks(door, 0, 0, 26, 38, P.st3, P.st2, P.st4, 55);
  archHole(door, 13, 38, 18, 32, P.wood1, P.st6);
  for (let y = 6; y < 38; y++)
    for (let x = 4; x < 22; x++) if (door.get(x, y) === P.wood1 && (x - 4) % 4 !== 3) door.put(x, y, P.wood2);
  door.set(18, 24, P.gold3);
  door.hline(4, 21, 16, P.st2);
  door.hline(4, 21, 30, P.st2);
  out.door = [door];

  // Iron gate arch for the town entrance
  const gate = new Pixmap(88, 104);
  gate.rect(0, 10, 18, 94, P.st3);
  gate.rect(70, 10, 18, 94, P.st3);
  gate.rect(0, 0, 88, 26, P.st3);
  bricks(gate, 0, 0, 88, 104, P.st3, P.st2, P.st4, 33);
  archHole(gate, 44, 104, 52, 86, 0, P.st6);
  for (let x = 20; x < 68; x += 6) gate.vline(x, 18, 36, P.st1);
  gate.hline(20, 67, 36, P.st1);
  gate.hline(20, 67, 26, P.st1);
  for (let x = 2; x < 88; x += 8) gate.rect(x, 0, 5, 4, P.st5);
  for (let x = 0; x < 88; x += 8) gate.put(x + 6, 0, 0);
  out.gate = [gate];

  return out;
}
