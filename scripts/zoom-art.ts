// Dev helper: enlarge generated PNG sheets onto a slate background for review.
import { readFileSync, writeFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { Pixmap } from './lib/pixmap.ts';
import { encodePNG } from './lib/png.ts';
function decode(buf: Buffer): Pixmap {
  let o = 8; let w = 0, h = 0, ct = 0, bd = 0; const idat: Buffer[] = []; let plte: Buffer | null = null; let trns: Buffer | null = null;
  while (o < buf.length) { const len = buf.readUInt32BE(o); const type = buf.toString('ascii', o + 4, o + 8); const d = buf.subarray(o + 8, o + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); bd = d[8]; ct = d[9]; } else if (type === 'PLTE') plte = d; else if (type === 'tRNS') trns = d; else if (type === 'IDAT') idat.push(d);
    o += 12 + len; }
  const raw = inflateSync(Buffer.concat(idat)); const img = new Pixmap(w, h);
  if (ct === 3) { const per = 8 / bd; const stride = Math.ceil(w / per);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const b = raw[y * (stride + 1) + 1 + Math.floor(x / per)]; const v = (b >> (8 - bd * ((x % per) + 1))) & ((1 << bd) - 1);
      const a = trns && v < trns.length ? trns[v] : 255; img.put(x, y, ((plte![v * 3] << 24) | (plte![v * 3 + 1] << 16) | (plte![v * 3 + 2] << 8) | a) >>> 0); } }
  else throw new Error('only indexed supported in viewer');
  return img;
}
const [src, out, scale, bg] = process.argv.slice(2);
const img = decode(readFileSync(src));
const c = new Pixmap(img.w, img.h); c.rect(0, 0, img.w, img.h, parseInt(bg ?? '2a2d44ff', 16) >>> 0); c.blit(img, 0, 0);
writeFileSync(out, encodePNG(c.scale(Number(scale ?? 3))));
