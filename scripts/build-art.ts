/**
 * Art pipeline: paints every pixel-art asset from code and writes
 *   public/art/*.png         parallax layers, sprite strips, frames, atlas
 *   public/favicon*, og.png  identity
 *   src/generated/*.ts       frame maps and hashed URLs for the site + game
 *
 * Run with `npm run art` (also runs before `dev` and `build`).
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { Pixmap } from './lib/pixmap.ts';
import { encodePNG } from './lib/png.ts';
import { P } from './art/palette.ts';
import { paintSky, paintFar, paintMid, paintGround, paintFog, SCENE_W, SCENE_H, LEDGE, MOON } from './art/scenes.ts';
import { heroFrames, heroCombatFrames, slashFrames, npcFrames, bonfireFrames, chestFrames, torchFrames, promptFrames, batFrames, glow, HERO_W, HERO_H, FIRE_W, FIRE_H } from './art/sprites.ts';
import { ornament, seals, stoneTexture, pin, mapDecor, guildBanner } from './art/ui-art.ts';
import { tiles, facades, props } from './art/world.ts';
import { skeletonFrames, crowFrames, guardianFrames, shockFrames, cryptTiles, adventureProps, relicIcons } from './art/adventure.ts';
import { A } from './art/aurelheim-palette.ts';
import { paintAurelheimSky, paintAurelheimFar, paintAurelheimMid, paintAurelheimPalace } from './art/aurelheim-scenes.ts';
import { portalFrames, aurelheimTiles, aurelheimProps } from './art/aurelheim-world.ts';
import { swordsmanFrames, sentinelFrames, archerFrames, championFrames, aldricFrames, aurelheimFx } from './art/aurelheim-actors.ts';
import { itemIcon, type RampName } from './art/items.ts';
import { landmark, LANDMARK_NAMES, UI_ICONS, maskToPath, frameImage, faviconImage, drawText } from './art/icons.ts';
import { arsenal } from '../src/content/arsenal.ts';
import { skillTree } from '../src/content/skills.ts';
import { heroArt } from '../src/generated/hero-art.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ART = join(ROOT, 'public', 'art');
const GEN = join(ROOT, 'src', 'generated');
mkdirSync(ART, { recursive: true });
mkdirSync(GEN, { recursive: true });

const t0 = Date.now();
const urls: Record<string, { url: string; w: number; h: number }> = {};
let bytes = 0;

const rawBase = process.env.BASE_PATH ?? '/Portfolio';
const basePrefix = rawBase === '/' ? '' : rawBase.replace(/\/+$/, '');

function save(name: string, img: Pixmap, dir = ART, publicPrefix = '/art/'): string {
  const png = encodePNG(img);
  writeFileSync(join(dir, name), png);
  bytes += png.length;
  const hash = createHash('sha1').update(png).digest('hex').slice(0, 8);
  const url = `${basePrefix}${publicPrefix}${name}?v=${hash}`;
  urls[name.replace(/\.png$/, '')] = { url, w: img.w, h: img.h };
  return url;
}

function strip(frames: Pixmap[]): Pixmap {
  const w = frames[0].w;
  const h = frames[0].h;
  const img = new Pixmap(w * frames.length, h);
  frames.forEach((f, i) => img.blit(f, i * w, 0));
  return img;
}

// ── Parallax scene ────────────────────────────────────────────────────────
const sky = paintSky();
const { far, lights } = paintFar();
const mid = paintMid();
const ground = paintGround();
const fog = paintFog();
save('sky.png', sky);
save('far.png', far);
save('far-lights.png', lights);
save('mid.png', mid);
save('ground.png', ground);
save('fog.png', fog);

// ── Sprite strips for CSS animation ───────────────────────────────────────
const hero = heroFrames();
save('hero-idle.png', strip(hero.idle));
save('hero-sit.png', strip(hero.sit));
const fire = bonfireFrames(8);
save('bonfire.png', strip(fire));
const torches = torchFrames();
const chests = chestFrames();
save('chest.png', strip(chests));
const worldProps = props();
save('bat.png', strip(batFrames()));

// ── Interface art ──────────────────────────────────────────────────────────
save('ornament.png', ornament());
save('seals.png', strip(seals()));
save('stone.png', stoneTexture());
save('pin.png', pin());
save('banner.png', strip(guildBanner()));
const decor = mapDecor();
const decorSheet = new Pixmap(decor.reduce((w, d) => w + d.w + 1, 0), Math.max(...decor.map((d) => d.h)));
const decorFrames: Record<string, [number, number, number]> = {};
let decorX = 0;
['mountains', 'forest', 'waves', 'compass'].forEach((name, i) => {
  decorSheet.blit(decor[i], decorX, 0);
  decorFrames[name] = [decorX, decor[i].w, decor[i].h];
  decorX += decor[i].w + 1;
});
save('map-decor.png', decorSheet);

// ── Inventory items + skill-branch icons ──────────────────────────────────
const iconList: Array<{ key: string; img: Pixmap }> = [
  ...arsenal.map((it) => ({ key: `item:${it.id}`, img: itemIcon(it.icon.shape, it.icon.ramp as RampName) })),
  ...skillTree.map((b) => ({ key: `branch:${b.id}`, img: itemIcon(b.icon.shape, b.icon.ramp as RampName) })),
];
save('items.png', strip(iconList.map((i) => i.img)));
const iconIndex = Object.fromEntries(iconList.map((i, n) => [i.key, n]));

// Journey landmarks
save('landmarks.png', strip(LANDMARK_NAMES.map((n) => landmark(n))));
const landmarkIndex = Object.fromEntries(LANDMARK_NAMES.map((n, i) => [n, i]));

// 9-slice frames
save('frame-stone.png', frameImage('stone'));
save('frame-gold.png', frameImage('gold'));
save('frame-ember.png', frameImage('ember'));

// ── Game atlas (shelf-packed) ─────────────────────────────────────────────
const sprites: Array<{ name: string; img: Pixmap }> = [];
const add = (name: string, img: Pixmap) => sprites.push({ name, img });
for (const [anim, frames] of Object.entries(hero)) frames.forEach((f, i) => add(`hero.${anim}.${i}`, f));
for (const [who, frames] of Object.entries(npcFrames())) frames.forEach((f, i) => add(`npc.${who}.${i}`, f));
fire.forEach((f, i) => add(`fire.${i}`, f));
chests.forEach((f, i) => add(`chest.${i}`, f));
torches.forEach((f, i) => add(`torch.${i}`, f));
promptFrames().forEach((f, i) => add(`prompt.${i}`, f));
for (const [name, img] of Object.entries(tiles())) add(`tile.${name}`, img);
const facadeSet = facades();
for (const [name, f] of Object.entries(facadeSet)) add(`facade.${name}`, f.img);
for (const [name, frames] of Object.entries(worldProps)) frames.forEach((f, i) => add(`prop.${name}.${i}`, f));
add('glow.lantern', glow(36, P.fire4));
add('glow.torch', glow(24, P.fire3));
add('glow.fire', glow(52, P.fire3));
add('glow.mystic', glow(22, P.mys4));

// Adventure Mode combat: the wanderer's blade, the bestiary, the crypt.
for (const [anim, frames] of Object.entries(heroCombatFrames())) frames.forEach((f, i) => add(`hero.${anim}.${i}`, f));
slashFrames().forEach((f, i) => add(`fx.slash.${i}`, f));
shockFrames().forEach((f, i) => add(`fx.shock.${i}`, f));
const bestiary = { skel: skeletonFrames(), crow: crowFrames(), guard: guardianFrames() };
for (const [who, anims] of Object.entries(bestiary))
  for (const [anim, frames] of Object.entries(anims)) frames.forEach((f, i) => add(`${who}.${anim}.${i}`, f));
for (const [name, img] of Object.entries(cryptTiles())) add(`tile.${name}`, img);
for (const [name, frames] of Object.entries(adventureProps())) frames.forEach((f, i) => add(`prop.${name}.${i}`, f));
for (const [id, img] of Object.entries(relicIcons())) add(`relic.${id}`, img);
add('glow.soul', glow(12, P.mys4));
add('glow.ember', glow(18, P.fire4));
// Ancient golden memory portal in Feilheim's crypt (kept compact so Feilheim pays minimal weight).
portalFrames().forEach((f, i) => add(`prop.portal.${i}`, f));
add('glow.portal', glow(44, A.sun2));

const ATLAS_W = 512;
sprites.sort((a, b) => b.img.h - a.img.h || b.img.w - a.img.w);
const frames: Record<string, [number, number, number, number]> = {};
let cx = 0;
let cy = 0;
let rowH = 0;
for (const s of sprites) {
  if (cx + s.img.w > ATLAS_W) {
    cx = 0;
    cy += rowH + 1;
    rowH = 0;
  }
  frames[s.name] = [cx, cy, s.img.w, s.img.h];
  cx += s.img.w + 1;
  rowH = Math.max(rowH, s.img.h);
}
const atlas = new Pixmap(ATLAS_W, cy + rowH);
for (const s of sprites) atlas.blit(s.img, frames[s.name][0], frames[s.name][1]);
save('atlas.png', atlas);

// ── Realm II — Aurelheim (strictly separate lazy-loaded assets!) ──────────
function saveSeparate(name: string, img: Pixmap): { url: string; w: number; h: number } {
  const png = encodePNG(img);
  writeFileSync(join(ART, name), png);
  bytes += png.length;
  const hash = createHash('sha1').update(png).digest('hex').slice(0, 8);
  return { url: `${basePrefix}/art/${name}?v=${hash}`, w: img.w, h: img.h };
}

const auSky = saveSeparate('aurelheim-sky.png', paintAurelheimSky());
const auFar = saveSeparate('aurelheim-far.png', paintAurelheimFar());
const auMid = saveSeparate('aurelheim-mid.png', paintAurelheimMid());
const auPalace = saveSeparate('aurelheim-palace.png', paintAurelheimPalace());

const auSprites: Array<{ name: string; img: Pixmap }> = [];
const addAu = (name: string, img: Pixmap) => auSprites.push({ name, img });
// Include hero & slash/hud sprites in Aurelheim's atlas? No — Renderer supports composite atlas lookup!
// Keep Aurelheim's atlas 100% original Realm II art (tiles, architecture, flora, enemies, King Aldric, VFX).
for (const [name, img] of Object.entries(aurelheimTiles())) addAu(name, img);
for (const [name, frs] of Object.entries(aurelheimProps())) frs.forEach((f, i) => addAu(`${name}.${i}`, f));
const auActors = {
  rsword: swordsmanFrames(),
  rsent: sentinelFrames(),
  rarch: archerFrames(),
  rchamp: championFrames(),
  aldric: aldricFrames(),
};
for (const [who, anims] of Object.entries(auActors))
  for (const [anim, frs] of Object.entries(anims)) frs.forEach((f, i) => addAu(`${who}.${anim}.${i}`, f));
for (const [name, frs] of Object.entries(aurelheimFx())) frs.forEach((f, i) => addAu(`${name}.${i}`, f));

const AU_ATLAS_W = 512;
auSprites.sort((a, b) => b.img.h - a.img.h || b.img.w - a.img.w);
const auFrames: Record<string, [number, number, number, number]> = {};
let acx = 0;
let acy = 0;
let aRowH = 0;
for (const s of auSprites) {
  if (acx + s.img.w > AU_ATLAS_W) {
    acx = 0;
    acy += aRowH + 1;
    aRowH = 0;
  }
  auFrames[s.name] = [acx, acy, s.img.w, s.img.h];
  acx += s.img.w + 1;
  aRowH = Math.max(aRowH, s.img.h);
}
const auAtlas = new Pixmap(AU_ATLAS_W, acy + aRowH);
for (const s of auSprites) auAtlas.blit(s.img, auFrames[s.name][0], auFrames[s.name][1]);
const auAtlasMeta = saveSeparate('aurelheim-atlas.png', auAtlas);

// ── Identity: favicons, navbar brand avatar + share image ─────────────────
function saveRawFile(name: string, buf: Buffer, w: number, h: number, dir = join(ROOT, 'public'), publicPrefix = '/'): string {
  writeFileSync(join(dir, name), buf);
  bytes += buf.length;
  const hash = createHash('sha1').update(buf).digest('hex').slice(0, 8);
  const url = `${basePrefix}${publicPrefix}${name}?v=${hash}`;
  urls[name.replace(/\.(png|webp|ico)$/i, '')] = { url, w, h };
  return url;
}

function buildIco(entries: Array<{ size: number; png: Buffer }>): Buffer {
  const header = Buffer.alloc(6 + entries.length * 16);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // ICO type
  header.writeUInt16LE(entries.length, 4);
  let offset = header.length;
  entries.forEach((e, i) => {
    const o = 6 + i * 16;
    header[o] = e.size >= 256 ? 0 : e.size;
    header[o + 1] = e.size >= 256 ? 0 : e.size;
    header[o + 2] = 0;
    header[o + 3] = 0;
    header.writeUInt16LE(1, o + 4);
    header.writeUInt16LE(32, o + 6);
    header.writeUInt32LE(e.png.length, o + 8);
    header.writeUInt32LE(offset, o + 12);
    offset += e.png.length;
  });
  return Buffer.concat([header, ...entries.map((e) => e.png)]);
}

const avatarSrc = join(ROOT, 'art-src', 'avatar.png');
if (existsSync(avatarSrc)) {
  const pubDir = join(ROOT, 'public');
  const staleSvg = join(pubDir, 'favicon.svg');
  if (existsSync(staleSvg)) rmSync(staleSvg);

  const renderTransparent = (size: number) =>
    sharp(avatarSrc)
      .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 }, kernel: 'lanczos3' })
      .png({ compressionLevel: 9 })
      .toBuffer();

  const renderPadded = async (size: number, innerFrac = 0.88) => {
    const inner = Math.round(size * innerFrac);
    const padX = Math.floor((size - inner) / 2);
    const padY = size - inner; // anchor shoulders cleanly to bottom edge
    const fg = await sharp(avatarSrc)
      .resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 }, kernel: 'lanczos3' })
      .png()
      .toBuffer();
    return sharp({
      create: { width: size, height: size, channels: 4, background: { r: 14, g: 18, b: 27, alpha: 1 } },
    })
      .composite([{ input: fg, left: padX, top: padY }])
      .png({ compressionLevel: 9 })
      .toBuffer();
  };

  const [fav16, fav32, fav64, brand128, apple180, icon192, icon512] = await Promise.all([
    renderTransparent(16),
    renderTransparent(32),
    renderTransparent(64),
    renderTransparent(128),
    renderPadded(180, 0.9),
    renderPadded(192, 0.9),
    renderPadded(512, 0.9),
  ]);

  saveRawFile('favicon-32.png', fav32, 32, 32, pubDir, '/');
  saveRawFile('favicon-64.png', fav64, 64, 64, pubDir, '/');
  saveRawFile('avatar-brand.png', brand128, 128, 128, pubDir, '/');
  saveRawFile('apple-touch-icon.png', apple180, 180, 180, pubDir, '/');
  saveRawFile('icon-192.png', icon192, 192, 192, pubDir, '/');
  saveRawFile('icon-512.png', icon512, 512, 512, pubDir, '/');
  writeFileSync(join(pubDir, 'favicon.ico'), buildIco([{ size: 16, png: fav16 }, { size: 32, png: fav32 }]));
} else {
  const fav = faviconImage();
  const svgRects: string[] = [];
  for (let y = 0; y < 16; y++) {
    let x = 0;
    while (x < 16) {
      const c = fav.get(x, y);
      if (!(c & 255)) {
        x++;
        continue;
      }
      let end = x;
      while (end < 16 && fav.get(end, y) === c) end++;
      const hex = `#${(c >>> 8).toString(16).padStart(6, '0')}`;
      svgRects.push(`<rect x="${x}" y="${y}" width="${end - x}" height="1" fill="${hex}"/>`);
      x = end;
    }
  }
  writeFileSync(
    join(ROOT, 'public', 'favicon.svg'),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">${svgRects.join('')}</svg>\n`,
  );
  const pad = (img: Pixmap, size: number) => {
    const out = new Pixmap(size, size);
    out.rect(0, 0, size, size, P.abyss);
    out.blit(img, Math.floor((size - img.w) / 2), Math.floor((size - img.h) / 2));
    return out;
  };
  save('favicon-32.png', fav.scale(2), join(ROOT, 'public'), '/');
  save('favicon-64.png', fav.scale(4), join(ROOT, 'public'), '/');
  save('avatar-brand.png', fav.scale(8), join(ROOT, 'public'), '/');
  save('apple-touch-icon.png', pad(fav.scale(11), 180), join(ROOT, 'public'), '/');
  save('icon-192.png', pad(fav.scale(12), 192), join(ROOT, 'public'), '/');
  save('icon-512.png', pad(fav.scale(32), 512), join(ROOT, 'public'), '/');
}

// Share image: crop of the kingdom, 3x, with the name in a bitmap font.
const scene = new Pixmap(SCENE_W, SCENE_H);
scene.blit(sky, 0, 0);
scene.blit(far, 0, 0);
scene.blit(lights, 0, 0);
scene.blit(mid, 0, 0);
scene.blit(fog, 0, 180);
scene.blit(ground, 0, 0);
const flipped = new Pixmap(HERO_W, HERO_H);
flipped.blit(hero.idle[0], 0, 0, true);
scene.blit(flipped, LEDGE.heroX - 10, LEDGE.top - HERO_H);
const og = scene.crop(380, 40, 400, 210);
for (let y = 0; y < 210; y++) for (let x = 0; x < 190; x++) if (((x + y) & 1) === 0 || x < 150) og.set(x, y, 0x08090d88);
drawText(og, 'Yones Feili', 14, 62, 2, P.par3, P.abyss);
drawText(og, 'Junior Developer', 14, 86, 1, P.gold3, P.abyss);
drawText(og, 'GIS · Data · AI', 14, 98, 1, P.gold3, P.abyss);
// With raster hero art, `npm run hero-art` writes the share image from that scene instead.
if (!heroArt) writeFileSync(join(ROOT, 'public', 'og.png'), encodePNG(og.scale(3)));
void MOON;

// ── Generated TypeScript ──────────────────────────────────────────────────
const banner = '// Generated by scripts/build-art.ts — do not edit by hand.\n';
writeFileSync(
  join(GEN, 'art.ts'),
  `${banner}export const art = ${JSON.stringify(urls, null, 2)} as const;\n\n` +
    `export const scene = ${JSON.stringify({ w: SCENE_W, h: SCENE_H, ledge: LEDGE, moon: MOON })} as const;\n\n` +
    `export const spriteSize = ${JSON.stringify({ hero: [HERO_W, HERO_H], fire: [FIRE_W, FIRE_H], chest: [16, 13], bat: [9, 5], item: [16, 16], landmark: [24, 16], seal: [26, 26], banner: [14, 40] })} as const;\n\n` +
    `export const mapDecor = ${JSON.stringify(decorFrames)} as const;\n\n` +
    `export const iconIndex: Record<string, number> = ${JSON.stringify(iconIndex)};\n\n` +
    `export const landmarkIndex: Record<string, number> = ${JSON.stringify(landmarkIndex)};\n`,
);
const symbols = Object.entries(UI_ICONS)
  .map(([name, rows]) => `<symbol id="px-${name}" viewBox="0 0 16 16"><path d="${maskToPath(rows)}"/></symbol>`)
  .join('');
writeFileSync(
  join(GEN, 'ui-icons.ts'),
  `${banner}export const uiIconSprite = ${JSON.stringify(symbols)};\n\nexport type UiIcon = ${Object.keys(UI_ICONS)
    .map((k) => JSON.stringify(k))
    .join(' | ')};\n`,
);
writeFileSync(
  join(GEN, 'atlas.ts'),
  `${banner}export const ATLAS_URL = ${JSON.stringify(urls['atlas'].url)};\n\n` +
    `export const FRAMES: Record<string, readonly [number, number, number, number]> = ${JSON.stringify(frames)};\n\n` +
    `export const FACADE_DOOR_X: Record<string, number> = ${JSON.stringify(
      Object.fromEntries(Object.entries(facadeSet).map(([k, f]) => [k, f.doorX])),
    )};\n`,
);
writeFileSync(
  join(GEN, 'aurelheim-atlas.ts'),
  `${banner}export const AURELHEIM_ART = ${JSON.stringify(
    { sky: auSky, far: auFar, mid: auMid, palace: auPalace, atlas: auAtlasMeta },
    null,
    2,
  )} as const;\n\n` +
    `export const AURELHEIM_FRAMES: Record<string, readonly [number, number, number, number]> = ${JSON.stringify(auFrames)};\n`,
);

console.log(`art: ${Object.keys(urls).length} images, ${(bytes / 1024).toFixed(1)} KiB, atlas ${ATLAS_W}x${atlas.h}, aurelheim ${AU_ATLAS_W}x${auAtlas.h}, ${Date.now() - t0} ms`);
