// Dev helper: renders the scene and sprite sheets enlarged for review.
import { writeFileSync } from 'node:fs';
import { Pixmap } from './lib/pixmap.ts';
import { encodePNG } from './lib/png.ts';
import { paintSky, paintFar, paintMid, paintGround, paintFog, LEDGE } from './art/scenes.ts';
import { heroFrames, npcFrames, bonfireFrames, chestFrames, torchFrames } from './art/sprites.ts';

const out = process.argv[2];
const t0 = Date.now();
const sky = paintSky();
const { far, lights } = paintFar();
const mid = paintMid();
const ground = paintGround();
const fog = paintFog();
const comp = new Pixmap(960, 270);
comp.blit(sky, 0, 0); comp.blit(far, 0, 0); comp.blit(lights, 0, 0); comp.blit(mid, 0, 0); comp.blit(fog, 0, 180); comp.blit(ground, 0, 0);
const hero = heroFrames();
const h = new Pixmap(20, 24); h.blit(hero.idle[0], 0, 0, true);
comp.blit(h, LEDGE.heroX - 10, LEDGE.top - 24);
writeFileSync(`${out}/scene.png`, encodePNG(comp.scale(2)));
writeFileSync(`${out}/scene-core.png`, encodePNG(comp.crop(240, 0, 480, 270).scale(3)));
// Sprites sheet
const sheet = new Pixmap(400, 140);
let x = 0;
for (const [, frames] of Object.entries(hero)) for (const f of frames) { sheet.blit(f, x, 0); x += 22; }
x = 0;
for (const [, frames] of Object.entries(npcFrames())) { sheet.blit(frames[0], x, 28); x += 22; }
x = 0;
for (const f of bonfireFrames()) { sheet.blit(f, x, 56); x += 34; }
x = 0;
for (const f of chestFrames()) { sheet.blit(f, x, 96); x += 18; }
for (const f of torchFrames()) { sheet.blit(f, x, 96); x += 12; }
const bg = new Pixmap(sheet.w, sheet.h); bg.rect(0, 0, sheet.w, sheet.h, 0x2a2d44ff); bg.blit(sheet, 0, 0);
writeFileSync(`${out}/sprites.png`, encodePNG(bg.scale(5)));
console.log('done in', Date.now() - t0, 'ms');
