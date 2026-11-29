/**
 * Interface art for Portfolio Mode: the heading ornament, wax seals,
 * the stone texture behind sections, quest-board pins, journey-map
 * decorations and the Guild Hall banner.
 */
import { Pixmap, bayer, rng, valueNoise, fbm, type Color } from '../lib/pixmap.ts';
import { P } from './palette.ts';

/** Gold filigree divider with a red gem: 72x7. */
export function ornament(): Pixmap {
  const img = new Pixmap(72, 7);
  // Tapering rule
  for (let x = 0; x < 72; x++) {
    const d = Math.abs(x - 35.5) / 36;
    if (d < 0.96) img.put(x, 3, d < 0.7 ? P.gold3 : P.gold2);
    if (d < 0.7 && d > 0.12) img.put(x, 4, P.gold1);
  }
  // Small diamonds on the rule
  for (const cx of [14, 57]) {
    img.put(cx, 2, P.gold3);
    img.put(cx - 1, 3, P.gold4);
    img.put(cx + 1, 3, P.gold4);
    img.put(cx, 4, P.gold2);
  }
  // End curls
  for (const [x, dir] of [[3, 1], [68, -1]] as const) {
    img.put(x, 2, P.gold2);
    img.put(x + dir, 1, P.gold2);
    img.put(x + dir * 2, 1, P.gold2);
  }
  // Central gem in a gold setting
  const gem = ['...o...', '..oGo..', '.oGrGo.', 'oGrRrGo', '.oGrGo.', '..oGo..', '...o...'];
  img.ascii(gem, { o: P.gold1, G: P.gold3, r: P.red3, R: P.red5 }, 32, 0);
  return img;
}

function waxSeal(rimC: Color, baseC: Color, hiC: Color, shadowC: Color, emblem: string[], emblemPal: Record<string, Color>, seed: number): Pixmap {
  const s = 24;
  const img = new Pixmap(s, s);
  const n = valueNoise(seed);
  const c = 11.5;
  for (let y = 0; y < s; y++)
    for (let x = 0; x < s; x++) {
      const a = Math.atan2(y - c, x - c);
      const wobble = (fbm(n, Math.cos(a) * 2 + 5, Math.sin(a) * 2 + 5, 2) - 0.5) * 3.2;
      const d = Math.hypot(x - c, y - c);
      if (d > 10.5 + wobble) continue;
      let col = baseC;
      if (d > 9.3 + wobble) col = rimC;
      else if (Math.abs(d - 7.4) < 0.7) col = shadowC; // stamped ring
      else if ((x - c) * 0.7 + (y - c) * 0.7 < -6 && bayer(x, y) < 0.6) col = hiC; // glossy top-left
      img.put(x, y, col);
    }
  img.ascii(emblem, emblemPal, 12 - Math.floor(emblem[0].length / 2), 12 - Math.floor(emblem.length / 2));
  img.outline(P.abyss);
  return img;
}

/** Wax seals for project badges: [winner, live], 26x26 each with outline. */
export function seals(): Pixmap[] {
  const star = ['...g...', '..gAg..', 'ggAAAgg', '.gAAAg.', '.gAgAg.', 'gA...Ag', '.......'];
  const flame = ['...y...', '..yy...', '..yey..', '.yeey..', '.yeeey.', '.yeeey.', '..yyy..'];
  const winner = waxSeal(P.red2, P.red3, P.red4, P.red1, star, { g: P.gold2, A: P.gold4 }, 3);
  const live = waxSeal(P.fire1, P.fire2, P.fire3, P.fire0, flame, { y: P.fire5, e: P.fire4 }, 5);
  return [winner, live].map((seal) => {
    const out = new Pixmap(26, 26);
    out.blit(seal, 1, 1);
    out.outline(P.abyss);
    return out;
  });
}

/** Tileable masonry, drawn as faint light/dark marks over the section colour. */
export function stoneTexture(): Pixmap {
  const s = 64;
  const img = new Pixmap(s, s);
  const r = rng(808);
  const n = valueNoise(811);
  for (let y = 0; y < s; y++)
    for (let x = 0; x < s; x++) {
      const row = Math.floor(y / 8);
      const off = row % 2 ? 8 : 0;
      const bx = (x + off) % 16;
      const by = y % 8;
      if (by === 7 || bx === 15) {
        img.put(x, y, 0x0000004a); // mortar
        continue;
      }
      if (by === 0) img.put(x, y, 0xffffff09); // worn top edge
      const grain = fbm(n, x / 5, y / 5, 2);
      if (grain > 0.68 && bayer(x, y) < 0.5) img.put(x, y, 0x00000026);
      else if (grain < 0.3 && bayer(x, y) < 0.25) img.put(x, y, 0xffffff07);
    }
  for (let i = 0; i < 18; i++) img.put(Math.floor(r() * s), Math.floor(r() * s), 0x00000040);
  return img;
}

/** An iron-headed pin with a red cap, for side-quest notices: 7x8. */
export function pin(): Pixmap {
  const img = new Pixmap(7, 8);
  img.ascii(['.ooooo.', 'oRRRrRo', 'oRrrrro', '.ooooo.', '...o...', '...s...', '...s...', '...o...'], {
    o: P.abyss,
    R: P.red5,
    r: P.red3,
    s: P.st6,
  });
  return img;
}

/** Journey-map ornaments: [mountains, forest, waves, compass]. */
export function mapDecor(): Pixmap[] {
  const ink = P.gold1;
  const inkLit = P.gold2;
  // Mountains
  const m = new Pixmap(44, 16);
  for (const [cx, h, w] of [[9, 12, 9], [22, 15, 11], [35, 10, 8]] as const)
    for (let y = 0; y < h; y++) {
      const half = Math.round((y / h) * w);
      m.put(cx - half, 15 - h + y, ink);
      m.put(cx + half, 15 - h + y, ink);
      if (y > 2 && y % 3 === 0) for (let x = cx + 1; x < cx + half; x += 2) m.put(x, 15 - h + y, inkLit);
    }
  // Forest of little pines
  const f = new Pixmap(30, 12);
  for (const [cx, base] of [[3, 11], [9, 10], [15, 11], [21, 9], [27, 11]] as const) {
    for (let y = 0; y < 8; y++) {
      const half = Math.floor(y / 2.4);
      for (let x = cx - half; x <= cx + half; x++) f.put(x, base - 9 + y, x === cx + half ? inkLit : ink);
    }
    f.put(cx, base, ink);
  }
  // Waves
  const w = new Pixmap(26, 6);
  for (const [ox, oy] of [[0, 1], [13, 4]] as const)
    ['..oo...', '.o..o..', 'o....oo'].forEach((row, y) => {
      for (let x = 0; x < row.length; x++) if (row[x] === 'o') w.put(ox + x + (y === 2 ? 0 : 0), oy + y - 1, ink);
    });
  for (const [ox, oy] of [[6, 1], [19, 4]] as const)
    ['..oo...', '.o..o..', 'o....oo'].forEach((row, y) => {
      for (let x = 0; x < row.length; x++) if (row[x] === 'o') w.put(ox + x, oy + y - 1, ink);
    });
  // Compass rose
  const c = new Pixmap(25, 25);
  c.ascii(
    [
      '............g............',
      '...........gAg...........',
      '...........gAg...........',
      '..........ggAgg..........',
      '..........g.A.g..........',
      '.........g..A..g.........',
      '......gg.g..A..g.gg......',
      '.....g..gg.gAg.gg..g.....',
      '.....g...g.gAg.g...g.....',
      '......g...ggAgg...g......',
      '.......g...gAg...g.......',
      '..ggg...ggggAggggg...ggg.',
      'gAAAAAAAAAAAoAAAAAAAAAAAg',
      '..ggg...ggggAggggg...ggg.',
      '.......g...gAg...g.......',
      '......g...ggAgg...g......',
      '.....g...g.gAg.g...g.....',
      '.....g..gg.gAg.gg..g.....',
      '......gg.g..A..g.gg......',
      '.........g..A..g.........',
      '..........g.A.g..........',
      '..........ggAgg..........',
      '...........gAg...........',
      '...........gAg...........',
      '............g............',
    ],
    { g: ink, A: inkLit, o: P.red4 },
  );
  return [m, f, w, c];
}

/** A Guild Hall banner with a gold crest, two frames of a gentle ripple: 14x40. */
export function guildBanner(): Pixmap[] {
  return [0, 1].map((frame) => {
    const img = new Pixmap(14, 40);
    img.rect(0, 0, 14, 2, P.gold2);
    img.hline(0, 13, 0, P.gold3);
    for (let y = 2; y < 38; y++) {
      const ripple = frame && y > 12 && y < 30 ? Math.round(Math.sin((y - 12) / 3) * 0.6) : 0;
      for (let x = 1; x < 13; x++) {
        const edge = x === 1 ? P.red4 : x === 12 ? P.red2 : P.red3;
        img.put(x + ripple, y, edge);
      }
    }
    // Crest: a crossed sword over a shield
    img.ascii(
      ['..GGGG..', '.GrrrrG.', '.GrAArG.', '.GrAArG.', '..GrrG..', '...GG...'],
      { G: P.gold3, r: P.red2, A: P.gold4 },
      3,
      10,
    );
    img.vline(6, 18, 24, P.st7);
    img.hline(4, 9, 19, P.gold2);
    // Tattered hem
    for (const [x, d] of [[1, 3], [2, 1], [4, 2], [6, 4], [7, 1], [9, 3], [11, 2], [12, 4]] as const)
      for (let y = 38 - d; y < 40; y++) img.put(x, y, 0);
    img.outline(P.abyss);
    return img;
  });
}
