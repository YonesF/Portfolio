/**
 * Hero art pipeline: turns source images and sprite sheets into the hero scene's
 * optimized runtime assets and metadata.
 *
 *   art-src/hero/hero.config.ts  →  public/art/hero/*.{webp,png}
 *                                   public/og.png (share image)
 *                                   src/generated/hero-art.ts
 *                                   art-src/hero/.preview/scene.png (grid for positions)
 *
 * Supports two modes:
 * - `mode: 'native'`: preserves native resolution and full 24-bit colour richness
 *   (no forced 480px downscaling, no 48-colour quantization, no added dithering or
 *   pixel noise), optimized with high-quality sharp-YUV WebP compression, plus
 *   full support for multi-layer parallax, drifting clouds/fog, flickering window
 *   lights, animated waterfalls, localized anchored wind-bending foliage/grass,
 *   and discrete wind-reactive sprite sheets.
 * - `mode: 'quantized'` (default): snaps art onto a coarse pixel grid with one
 *   shared OKLab palette.
 *
 * Run with `npm run hero-art` (or `npm run hero-art -- --config other.config.ts`).
 * With no layers configured it writes `heroArt = null`, and the hero keeps
 * its code-painted scene. See art-src/hero/README.md.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import type { RGBAImage } from './lib/png-decode.ts';
import { encodePNG } from './lib/png.ts';
import { Pixmap } from './lib/pixmap.ts';
import { drawText } from './art/icons.ts';
import { autoSegmentHeroPlate } from './hero/segment.ts';
import type {
  BendAnchor,
  HeroArtConfig,
  HeroArtMode,
  HeroLayerKind,
  HeroLayerSource,
  SpriteWindResponse,
} from './hero/types.ts';
import {
  buildPalette,
  chromaKey,
  cropImage,
  fillHoles,
  findBars,
  hexToLab,
  idleFrames,
  leafFrames,
  lightsOverlay,
  mapToPalette,
  mirrorImage,
  mirrorIndexed,
  paletteRGBA,
  resampleArea,
  resampleMedian,
  stripOf,
  swayFrames,
  toPixmap,
  type Indexed,
  type LabImage,
} from './hero/raster.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'art', 'hero');
const GEN = join(ROOT, 'src', 'generated', 'hero-art.ts');
const t0 = Date.now();

/** The art direction: cool moonlight, deep shadow, ivory highlights, crimson growth, warm windows. */
const DEFAULT_PALETTE = ['#080B10', '#121D29', '#1C2E40', '#344F68', '#6688A8', '#F0DFC3', '#64282D', '#A33C3D', '#53616C', '#D9AA69'];
const SUPPORTED_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);

const flag = process.argv.indexOf('--config');
const configPath = resolve(flag > 0 ? process.argv[flag + 1] : join(ROOT, 'art-src', 'hero', 'hero.config.ts'));
const config: HeroArtConfig = (await import(pathToFileURL(configPath).href)).default;
const srcDir = dirname(configPath);
const mode: HeroArtMode = config.mode ?? 'quantized';
const format = config.format ?? (mode === 'native' ? 'webp' : 'png');
const quality = Math.min(100, Math.max(1, Math.round(config.quality ?? 93)));

const GENERATED_TYPES = `export type HeroArtLayerKind = 'plate' | 'layer' | 'clouds' | 'fog' | 'lights' | 'waterfall' | 'foliage' | 'sprite';
export type HeroArtMode = 'quantized' | 'native';
export type HeroBendAnchor = 'bottom' | 'top' | 'left' | 'right' | 'top-left' | 'top-right';
export type HeroSpriteWindResponse = 'none' | 'rate' | 'row';

export interface HeroLayerBend {
  anchor: HeroBendAnchor;
  anchorLock: number;
  maskUrl: string | null;
  bendPx: number;
  windScale: number;
  windDelay: number;
  windFreq: number;
  waveLen: number;
  flutter: number;
  pixelSnap: boolean;
}

export interface HeroArtLayer {
  id: string;
  kind: HeroArtLayerKind;
  /** Root-relative URL; pass it through withBase(). */
  url: string;
  /** Position and size of one frame, in scene pixels. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Horizontal frames in the image (clouds/fog: 2 when auto-mirrored, 1 when pre-tiled). */
  frames: number;
  /** Vertical rows in a sprite sheet (e.g. 2 = Row 0 calm idle, Row 1 wind gust). */
  rows: number;
  /** Seconds per frame cycle or drift loop. */
  period: number;
  /** 0 lags furthest behind the page, 1 moves with the foreground. */
  depth: number;
  /** Layer opacity (0–1). */
  opacity: number;
  /** True when a clouds/fog strip already tiles seamlessly without mirroring. */
  seamless?: boolean;
  /** Wind coupling for animated sprite sheets. */
  windResponse?: HeroSpriteWindResponse;
  /** Normalized wind strength (0–1) triggering Row 1 when windResponse === 'row'. */
  gustThreshold?: number;
  /** Localized anchored bending config for foliage/grass/cloak layers. */
  bend?: HeroLayerBend;
}

export interface HeroWind {
  base: number;
  gustStrength: number;
  gustInterval: number;
  direction: 1 | -1;
  waveSpeed: number;
}

export interface HeroParticles {
  dust: number;
  gustLeafBurst: boolean;
}

export type HeroLivingRegionRole = 'cloak' | 'grass' | 'tree-left' | 'tree-right';

export interface HeroLivingRegion {
  id: string;
  role: HeroLivingRegionRole;
  url: string;
  maskUrl: string;
  x: number;
  y: number;
  w: number;
  h: number;
  bendX: number;
  bendY: number;
  windDelay: number;
  windFreq: number;
  waveLen: number;
  flutter: number;
  clothWave: boolean;
}

export interface HeroLivingPlate {
  cleanPlateUrl: string;
  flowMaskUrl: string;
  regions: HeroLivingRegion[];
}

export interface HeroArt {
  mode: HeroArtMode;
  w: number;
  h: number;
  focus: readonly [number, number];
  focusMobile: readonly [number, number];
  scrim: number;
  mist: boolean;
  moonGlow: boolean;
  moonBeam: boolean;
  pointerParallax: number;
  wind: HeroWind;
  particles: HeroParticles;
  livingPlate: HeroLivingPlate | null;
  layers: HeroArtLayer[];
  moon: { x: number; y: number; r: number } | null;
  embers: Array<{ x: number; y: number; w: number; count: number }>;
  leaves: Array<{ x: number; y: number; w: number; count: number }>;
  bats: Array<{ x: number; y: number }>;
  notes: { x: number; y: number } | null;
  leaf: { url: string; w: number; h: number; frames: number } | null;
}
`;
const BANNER = '// Generated by scripts/hero-art.ts — do not edit by hand.\n';

function writeGenerated(data: unknown): void {
  writeFileSync(GEN, `${BANNER}${GENERATED_TYPES}\nexport const heroArt: HeroArt | null = ${JSON.stringify(data, null, 2)};\n`);
}

function clearOutputs(keep: Set<string>): void {
  if (!existsSync(OUT)) return;
  for (const f of readdirSync(OUT)) if (!keep.has(f)) rmSync(join(OUT, f));
  if (!readdirSync(OUT).length) rmSync(OUT, { recursive: true });
}

if (!config.layers?.length) {
  writeGenerated(null);
  clearOutputs(new Set());
  console.log('hero-art: no layers configured, the hero keeps its code-painted scene');
  process.exit(0);
}

// ── Validate ────────────────────────────────────────────────────────────────
const ids = new Set<string>();
for (const l of config.layers) {
  if (!/^[a-z0-9-]+$/.test(l.id)) throw new Error(`Layer id "${l.id}": use lowercase letters, digits and dashes`);
  if (ids.has(l.id)) throw new Error(`Layer id "${l.id}" is used twice`);
  ids.add(l.id);
  const ext = extname(l.src).toLowerCase();
  if (!SUPPORTED_EXTS.has(ext)) throw new Error(`${l.id}: ${l.src} must be PNG, JPEG or WebP`);
  if (mode === 'quantized' && l.kind === 'sprite' && (l.width === undefined || l.x === undefined || l.y === undefined))
    throw new Error(`${l.id}: sprites in quantized mode need width, x and y (the point between the feet)`);
  if (l.frames !== undefined && (!Number.isInteger(l.frames) || l.frames < 1))
    throw new Error(`${l.id}: frames must be a positive integer`);
  if (l.rows !== undefined && (!Number.isInteger(l.rows) || l.rows < 1))
    throw new Error(`${l.id}: rows must be a positive integer`);
  if (l.mask && !SUPPORTED_EXTS.has(extname(l.mask).toLowerCase()))
    throw new Error(`${l.id}: mask ${l.mask} must be PNG, JPEG or WebP`);
}
const plates = config.layers.filter((l) => l.kind === 'plate');
if (plates.length !== 1) throw new Error('Exactly one layer must have kind "plate"');

async function loadImagePath(filePath: string): Promise<RGBAImage> {
  const { data, info } = await sharp(filePath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { w: info.width, h: info.height, data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength) };
}

const loadImage = (l: HeroLayerSource): Promise<RGBAImage> => loadImagePath(resolve(srcDir, l.src));

function opaqueBox(img: RGBAImage): [number, number, number, number] {
  let x0 = img.w;
  let y0 = img.h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++)
      if (img.data[(y * img.w + x) * 4 + 3] > 0) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  if (x1 < 0) throw new Error('Layer is fully transparent after keying: check `key` and `keyTolerance`');
  return [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}

function concatHorizontal(a: RGBAImage, b: RGBAImage): RGBAImage {
  const w = a.w + b.w;
  const h = a.h;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    data.set(a.data.subarray(y * a.w * 4, (y + 1) * a.w * 4), y * w * 4);
    data.set(b.data.subarray(y * b.w * 4, (y + 1) * b.w * 4), (y * w + a.w) * 4);
  }
  return { w, h, data };
}

interface OutLayerBend {
  anchor: BendAnchor;
  anchorLock: number;
  maskUrl: string | null;
  bendPx: number;
  windScale: number;
  windDelay: number;
  windFreq: number;
  waveLen: number;
  flutter: number;
  pixelSnap: boolean;
}

interface OutLayer {
  id: string;
  kind: HeroLayerKind;
  url: string;
  x: number;
  y: number;
  w: number;
  h: number;
  frames: number;
  rows: number;
  period: number;
  depth: number;
  opacity: number;
  seamless?: boolean;
  windResponse?: SpriteWindResponse;
  gustThreshold?: number;
  bend?: OutLayerBend;
}

const DEPTH: Record<HeroLayerKind, number> = {
  plate: 0,
  clouds: 0.12,
  lights: 0.25,
  fog: 0.42,
  waterfall: 0.35,
  layer: 0.6,
  sprite: 0.85,
  foliage: 0.92,
};

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const clampFocus = (f: readonly [number, number] | undefined, d: [number, number]): [number, number] => [
  clamp01(f?.[0] ?? d[0]),
  clamp01(f?.[1] ?? d[1]),
];
const focus = clampFocus(config.focus, [0.58, 0.52]);
const focusMobile = clampFocus(config.focusMobile, focus);
const scrim = clamp01(config.scrim ?? (mode === 'native' ? 0.44 : 0.55));
const wind = {
  base: clamp01(config.wind?.base ?? 0.28),
  gustStrength: clamp01(config.wind?.gustStrength ?? 0.72),
  gustInterval: Math.max(3, config.wind?.gustInterval ?? 11),
  direction: (config.wind?.direction ?? 1) as 1 | -1,
  waveSpeed: Math.max(0.05, config.wind?.waveSpeed ?? 0.34),
};
const particles = {
  dust: Math.max(0, Math.round(config.particles?.dust ?? 18)),
  gustLeafBurst: config.particles?.gustLeafBurst ?? true,
};
const pointerParallax = Math.max(0, config.pointerParallax ?? 6);

const files = new Map<string, Buffer>();
const emitBuffer = (name: string, buf: Buffer): string => {
  files.set(name, buf);
  return `/art/hero/${name}?v=${createHash('sha1').update(buf).digest('hex').slice(0, 8)}`;
};
const emitPixmap = (name: string, img: Pixmap): string => emitBuffer(name, encodePNG(img));

const profileSrc = readFileSync(join(ROOT, 'src', 'content', 'profile.ts'), 'utf8');
const profileField = (key: string, fallback: string): string =>
  profileSrc.match(new RegExp(`\\b${key}:\\s*'([^']+)'`))?.[1] ?? fallback;

const plateSrc = plates[0];
const plateRaw = await loadImage(plateSrc);

if (mode === 'native') {
  // ── High-fidelity native mode: preserve resolution, colour richness & fine pixel detail ──
  const plateCrop = plateSrc.crop ?? ([0, 0, plateRaw.w, plateRaw.h] as const);
  const W = config.width === 'native' || config.width === undefined ? plateCrop[2] : Math.round(config.width);
  const H = config.width === 'native' || config.width === undefined ? plateCrop[3] : Math.round((plateCrop[3] * W) / plateCrop[2]);

  const layers: OutLayer[] = [];
  let plateImg: RGBAImage | null = null;
  const hasExplicitLights = config.layers.some((l) => l.kind === 'lights');
  const hasExplicitFog = config.layers.some((l) => l.kind === 'fog');

  async function encodeNative(img: RGBAImage, hasAlpha: boolean, layerQuality = quality): Promise<Buffer> {
    const pipeline = sharp(Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength), {
      raw: { width: img.w, height: img.h, channels: 4 },
    });
    if (format === 'webp') {
      return pipeline
        .webp({
          quality: layerQuality,
          alphaQuality: hasAlpha ? 100 : undefined,
          effort: 6,
          smartSubsample: true,
        })
        .toBuffer();
    }
    return pipeline.png({ compressionLevel: 9 }).toBuffer();
  }

  /**
   * Extracts only genuine warm golden cathedral windows, doorway glow and bridge
   * lanterns onto a transparent full-resolution overlay (excluding the moon and
   * foreground crimson grass) so subtle candlelight flicker never alters the plate.
   */
  async function extractNativeLights(img: RGBAImage): Promise<Buffer | null> {
    const { w, h, data } = img;
    const core = new Uint8Array(w * h * 4);
    const moon = config.moon;
    const moonExR2 = moon ? (moon.r + 30) ** 2 : 0;
    const maxY = Math.round(h * 0.75);
    const minX = Math.round(w * 0.34);
    const maxX = Math.round(w * 0.88);
    let count = 0;

    for (let y = 0; y < maxY; y++) {
      for (let x = minX; x < maxX; x++) {
        if (moon && (x - moon.x) ** 2 + (y - moon.y) ** 2 <= moonExR2) continue;
        const o = (y * w + x) * 4;
        const r = data[o];
        const g = data[o + 1];
        const b = data[o + 2];
        if (r >= 148 && g >= 96 && r > g && g / r >= 0.56 && r - b >= 38 && g - b >= 14) {
          const strength = Math.min(1, ((r - 135) / 120) * 0.7 + ((r - b - 34) / 120) * 0.3);
          core[o] = Math.min(255, Math.round(r * 1.08));
          core[o + 1] = Math.min(255, Math.round(g * 1.05));
          core[o + 2] = Math.min(255, Math.round(b * 0.9));
          core[o + 3] = Math.round(165 + 90 * strength);
          count++;
        }
      }
    }
    if (count < 8) return null;

    const coreBuf = Buffer.from(core.buffer, core.byteOffset, core.byteLength);
    const haloBuf = await sharp(coreBuf, { raw: { width: w, height: h, channels: 4 } })
      .blur(2.2)
      .ensureAlpha()
      .raw()
      .toBuffer();

    const combined = new Uint8Array(w * h * 4);
    for (let i = 0; i < combined.length; i += 4) {
      const ha = Math.round(haloBuf[i + 3] * 0.65);
      const ca = core[i + 3];
      if (ca > 0) {
        combined[i] = core[i];
        combined[i + 1] = core[i + 1];
        combined[i + 2] = core[i + 2];
        combined[i + 3] = ca;
      } else if (ha > 3) {
        combined[i] = haloBuf[i];
        combined[i + 1] = haloBuf[i + 1];
        combined[i + 2] = haloBuf[i + 2];
        combined[i + 3] = ha;
      }
    }

    const out = sharp(Buffer.from(combined.buffer, combined.byteOffset, combined.byteLength), {
      raw: { width: w, height: h, channels: 4 },
    });
    return format === 'webp'
      ? out.webp({ quality: 90, alphaQuality: 95, effort: 6 }).toBuffer()
      : out.png({ compressionLevel: 9 }).toBuffer();
  }

  for (const l of config.layers) {
    const raw = l === plateSrc ? plateRaw : await loadImage(l);
    const isSheet = (l.frames ?? 1) > 1 || (l.rows ?? 1) > 1;
    const sameCanvas = !isSheet && l !== plateSrc && raw.w === plateRaw.w && raw.h === plateRaw.h;
    const cropBox = l.crop ?? (l === plateSrc || sameCanvas ? plateCrop : ([0, 0, raw.w, raw.h] as const));
    let img =
      cropBox[0] === 0 && cropBox[1] === 0 && cropBox[2] === raw.w && cropBox[3] === raw.h
        ? raw
        : cropImage(raw, cropBox);
    if (l.mirror ?? (sameCanvas ? plateSrc.mirror : false)) img = mirrorImage(img);
    if (l.key) chromaKey(img, l.key, l.keyTolerance ?? 70);
    if (l.kind === 'sprite' && !isSheet && l.placement !== 'top-left') img = cropImage(img, opaqueBox(img));

    const frames = l.frames ?? 1;
    const rows = l.rows ?? 1;
    if (img.w % frames !== 0) {
      throw new Error(`${l.id}: image width ${img.w} is not evenly divisible by frames=${frames}`);
    }
    if (img.h % rows !== 0) {
      throw new Error(`${l.id}: image height ${img.h} is not evenly divisible by rows=${rows}`);
    }

    let frameW = img.w / frames;
    let frameH = img.h / rows;
    const targetFrameW = l.kind === 'plate' || sameCanvas ? W : l.width !== undefined ? Math.round(l.width) : frameW;
    const targetFrameH =
      l.kind === 'plate' || sameCanvas ? H : targetFrameW === frameW ? frameH : Math.max(1, Math.round((frameH * targetFrameW) / frameW));

    if (targetFrameW !== frameW || targetFrameH !== frameH) {
      const resized = await sharp(Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength), {
        raw: { width: img.w, height: img.h, channels: 4 },
      })
        .resize(targetFrameW * frames, targetFrameH * rows, {
          kernel: isSheet || l.kind === 'foliage' ? 'nearest' : 'lanczos3',
        })
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      img = {
        w: resized.info.width,
        h: resized.info.height,
        data: new Uint8Array(resized.data.buffer, resized.data.byteOffset, resized.data.byteLength),
      };
      frameW = targetFrameW;
      frameH = targetFrameH;
    }

    // Seamless looping strips for clouds and fog: auto-mirror unless already seamless.
    let outFrames = frames;
    let seamless: boolean | undefined;
    if (l.kind === 'clouds' || l.kind === 'fog') {
      seamless = Boolean(l.seamless);
      if (!seamless) {
        img = concatHorizontal(img, mirrorImage(img));
        outFrames = 2;
      }
    }

    const x =
      l.kind === 'sprite' && l.placement !== 'top-left'
        ? Math.round((l.x ?? 0) - frameW / 2)
        : Math.round(l.x ?? 0);
    const y =
      l.kind === 'sprite' && l.placement !== 'top-left'
        ? Math.round((l.y ?? 0) - frameH)
        : Math.round(l.y ?? 0);
    const depth = l.depth ?? DEPTH[l.kind];
    const opacity = clamp01(l.opacity ?? (l.kind === 'fog' ? 0.45 : 1));
    const period =
      l.period ??
      (l.fps ? outFrames / l.fps : l.kind === 'clouds' ? 160 : l.kind === 'fog' ? 95 : l.kind === 'waterfall' ? outFrames / 10 : l.kind === 'sprite' ? outFrames / 7 : 7.5);

    const ext = format === 'webp' ? 'webp' : 'png';
    const layerQ = l.kind === 'foliage' || l.kind === 'sprite' || l.kind === 'waterfall' ? Math.max(quality, 94) : quality;
    const encoded = await encodeNative(img, l.kind !== 'plate', layerQ);
    const url = emitBuffer(`${l.id}.${ext}`, encoded);

    let bend: OutLayerBend | undefined;
    if (l.kind === 'foliage') {
      let maskUrl: string | null = null;
      if (l.mask) {
        const maskRaw = await loadImagePath(resolve(srcDir, l.mask));
        const maskBuf = await sharp(
          Buffer.from(maskRaw.data.buffer, maskRaw.data.byteOffset, maskRaw.data.byteLength),
          { raw: { width: maskRaw.w, height: maskRaw.h, channels: 4 } },
        )
          .resize(frameW, frameH, { kernel: 'nearest' })
          .png({ compressionLevel: 9 })
          .toBuffer();
        maskUrl = emitBuffer(`${l.id}-mask.png`, maskBuf);
      }
      bend = {
        anchor: l.anchor ?? 'bottom',
        anchorLock: clamp01(l.anchorLock ?? 0.22),
        maskUrl,
        bendPx: l.bendPx ?? 5,
        windScale: l.windScale ?? 1,
        windDelay: l.windDelay ?? 0,
        windFreq: l.windFreq ?? 1,
        waveLen: Math.max(24, l.waveLen ?? 160),
        flutter: clamp01(l.flutter ?? 0.35),
        pixelSnap: l.pixelSnap ?? true,
      };
    }

    const outLayer: OutLayer = {
      id: l.id,
      kind: l.kind,
      url,
      x,
      y,
      w: frameW,
      h: frameH,
      frames: outFrames,
      rows,
      period: Number(period.toFixed(3)),
      depth,
      opacity,
      ...(seamless !== undefined ? { seamless } : {}),
      ...(l.kind === 'sprite' && l.windResponse ? { windResponse: l.windResponse, gustThreshold: clamp01(l.gustThreshold ?? 0.55) } : {}),
      ...(bend ? { bend } : {}),
    };
    layers.push(outLayer);

    if (l.kind === 'plate') plateImg = img;

    // Auto-extract cathedral window & bridge lights when no custom `lights` layer is provided.
    if (l.lights ?? (l.kind === 'plate' && !hasExplicitLights)) {
      const lightsBuf = await extractNativeLights(img);
      if (lightsBuf) {
        layers.push({
          id: `${l.id}-lights`,
          kind: 'lights',
          url: emitBuffer(`${l.id}-lights.${ext}`, lightsBuf),
          x,
          y,
          w: frameW,
          h: frameH,
          frames: 1,
          rows: 1,
          period: 7.5,
          depth,
          opacity: 1,
        });
      }
    }
  }

  // ── Auto-segment the original artwork for real GPU environmental animation ──
  interface OutLivingRegion {
    id: string;
    role: 'cloak' | 'grass' | 'tree-left' | 'tree-right';
    url: string;
    maskUrl: string;
    x: number;
    y: number;
    w: number;
    h: number;
    bendX: number;
    bendY: number;
    windDelay: number;
    windFreq: number;
    waveLen: number;
    flutter: number;
    clothWave: boolean;
  }
  let livingPlate: { cleanPlateUrl: string; flowMaskUrl: string; regions: OutLivingRegion[] } | null = null;
  if ((config.animatePlate ?? true) && plateImg) {
    const hasCustomKnight = config.layers.some((l) => l.kind === 'sprite' && /knight|cloak/i.test(l.id));
    const hasCustomGrass = config.layers.some((l) => l.kind === 'foliage' && /grass/i.test(l.id));
    const hasCustomTreeL = config.layers.some((l) => l.kind === 'foliage' && /tree.*left/i.test(l.id));
    const hasCustomTreeR = config.layers.some((l) => l.kind === 'foliage' && /tree.*right/i.test(l.id));

    const seg = autoSegmentHeroPlate(plateImg, {
      moon: config.moon ?? null,
      skipCloak: hasCustomKnight,
      skipGrass: hasCustomGrass,
      skipTreeLeft: hasCustomTreeL,
      skipTreeRight: hasCustomTreeR,
    });

    const ext = format === 'webp' ? 'webp' : 'png';
    const encodeLosslessMask = (img: RGBAImage): Promise<Buffer> =>
      sharp(Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength), {
        raw: { width: img.w, height: img.h, channels: 4 },
      })
        .webp({ lossless: true, effort: 6 })
        .toBuffer();

    const cleanPlateUrl = emitBuffer(`plate-clean.${ext}`, await encodeNative(seg.cleanPlate, false, quality));
    const flowMaskUrl = emitBuffer('flow-mask.webp', await encodeLosslessMask(seg.flowMask));
    const regions: OutLivingRegion[] = [];

    const specs: Array<{
      reg: typeof seg.cloak;
      role: OutLivingRegion['role'];
      bendX: number;
      bendY: number;
      windDelay: number;
      windFreq: number;
      waveLen: number;
      flutter: number;
      clothWave: boolean;
    }> = [
      { reg: seg.cloak, role: 'cloak', bendX: 2.8, bendY: 1.8, windDelay: 1.15, windFreq: 0.32, waveLen: 118, flutter: 0.15, clothWave: true },
      { reg: seg.grass, role: 'grass', bendX: 2.8, bendY: 0.4, windDelay: 0.35, windFreq: 0.36, waveLen: 225, flutter: 0.14, clothWave: false },
      { reg: seg.treeLeft, role: 'tree-left', bendX: 2.6, bendY: 1.0, windDelay: 0.85, windFreq: 0.15, waveLen: 360, flutter: 0.12, clothWave: false },
      { reg: seg.treeRight, role: 'tree-right', bendX: 2.1, bendY: 0.85, windDelay: 1.65, windFreq: 0.19, waveLen: 240, flutter: 0.13, clothWave: false },
    ];

    for (const s of specs) {
      if (!s.reg) continue;
      const url = emitBuffer(`${s.reg.id}.${ext}`, await encodeNative(s.reg.rgba, true, Math.max(quality, 94)));
      const maskUrl = emitBuffer(`${s.reg.id}-mask.webp`, await encodeLosslessMask(s.reg.mask));
      regions.push({
        id: s.reg.id,
        role: s.role,
        url,
        maskUrl,
        x: s.reg.x,
        y: s.reg.y,
        w: s.reg.w,
        h: s.reg.h,
        bendX: s.bendX,
        bendY: s.bendY,
        windDelay: s.windDelay,
        windFreq: s.windFreq,
        waveLen: s.waveLen,
        flutter: s.flutter,
        clothWave: s.clothWave,
      });
    }

    livingPlate = { cleanPlateUrl, flowMaskUrl, regions };
  }

  // Tiny crimson leaf sprite matching the artwork's crimson foliage.
  let leaf: { url: string; w: number; h: number; frames: number } | null = null;
  if (config.leaves?.length) {
    const leafMap = new Pixmap(9, 3);
    const leafArt = [
      ['.l.', 'lmm', '.md'],
      ['..l', '.lm', 'md.'],
      ['...', 'lmd', '...'],
    ];
    leafArt.forEach((rows, f) => leafMap.ascii(rows, { l: 0xd94343ff, m: 0xa1262aff, d: 0x5d151aff }, f * 3, 0));
    leaf = { url: emitPixmap('leaf.png', leafMap), w: 3, h: 3, frames: 3 };
  }

  mkdirSync(OUT, { recursive: true });
  clearOutputs(new Set(files.keys()));
  mkdirSync(OUT, { recursive: true });
  let bytes = 0;
  for (const [name, buf] of files) {
    writeFileSync(join(OUT, name), buf);
    bytes += buf.length;
  }

  writeGenerated({
    mode: 'native',
    w: W,
    h: H,
    focus,
    focusMobile,
    scrim,
    mist: config.mist ?? !hasExplicitFog,
    moonGlow: config.moonGlow ?? Boolean(config.moon),
    moonBeam: config.moonBeam ?? Boolean(config.moon),
    pointerParallax,
    wind,
    particles,
    livingPlate,
    layers,
    moon: config.moon ?? null,
    embers: (config.embers ?? []).map((e) => ({ ...e, count: e.count ?? 5 })),
    leaves: (config.leaves ?? []).map((e) => ({ ...e, count: e.count ?? 4 })),
    bats: config.bats ?? [],
    notes: config.notes ?? null,
    leaf,
  });

  // ── Full-colour share image (1200×630) preserving original artwork richness ──
  const ogW = 1200;
  const ogH = 630;
  const basePlate = plateImg!;
  const ogText = new Pixmap(400, 210);
  for (let y = 0; y < 210; y++) {
    for (let x = 0; x < 210; x++) {
      const t = x / 210;
      const alpha = Math.round(215 * (1 - t) * (1 - t * 0.35));
      if (alpha > 0) ogText.put(x, y, (0x080b1000 | alpha) >>> 0);
    }
  }
  drawText(ogText, profileField('name', 'Yones Feili'), 16, 62, 2, 0xf0dfc3ff, 0x080b10ff);
  drawText(ogText, profileField('title', 'Junior Developer'), 16, 88, 1, 0xd9aa69ff, 0x080b10ff);
  drawText(ogText, 'GIS · Data · AI', 16, 102, 1, 0xc8c0b4ff, 0x080b10ff);
  const ogOverlayPng = encodePNG(ogText.scale(3));

  const ogPng = await sharp(Buffer.from(basePlate.data.buffer, basePlate.data.byteOffset, basePlate.data.byteLength), {
    raw: { width: basePlate.w, height: basePlate.h, channels: 4 },
  })
    .resize(ogW, ogH, { fit: 'cover', position: 'centre', kernel: 'lanczos3' })
    .composite([{ input: ogOverlayPng, top: 0, left: 0 }])
    .png({ compressionLevel: 9 })
    .toBuffer();
  writeFileSync(join(ROOT, 'public', 'og.png'), ogPng);

  // ── Coordinate preview (1× native grid) ───────────────────────────────────
  const preview = new Pixmap(W, H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4;
      preview.put(x, y, ((basePlate.data[o] << 24) | (basePlate.data[o + 1] << 16) | (basePlate.data[o + 2] << 8) | 255) >>> 0);
    }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const onX = x % 50 === 0;
      const onY = y % 50 === 0;
      if (onX || onY) preview.set(x, y, (x % 100 === 0 && onX) || (y % 100 === 0 && onY) ? 0x7fd6ff75 : 0xffffff24);
    }
  for (let gx = 0; gx < W; gx += 100) drawText(preview, String(gx), gx + 3, 3, 2, 0x7fd6ffff, 0x000000ff);
  for (let gy = 100; gy < H; gy += 100) drawText(preview, String(gy), 3, gy + 3, 2, 0x7fd6ffff, 0x000000ff);
  const mark = 0xff4fd8ff;
  const cyanMark = 0x5ce1e6ff;
  const box = (x: number, y: number, w: number, h: number, col = mark) => {
    preview.hline(x, x + w, y, col);
    preview.hline(x, x + w, y + h, col);
    preview.vline(x, y, y + h, col);
    preview.vline(x + w, y, y + h, col);
  };
  if (config.moon) {
    const { x, y, r } = config.moon;
    for (let a = 0; a < 360; a += 1) preview.set(x + Math.cos((a * Math.PI) / 180) * r, y + Math.sin((a * Math.PI) / 180) * r, mark);
  }
  for (const e of config.embers ?? []) box(e.x, e.y - 3, e.w, 6);
  for (const e of config.leaves ?? []) box(e.x, e.y - 3, e.w, 6);
  for (const b of config.bats ?? []) box(b.x - 5, b.y - 3, 10, 6);
  if (config.notes) box(config.notes.x - 4, config.notes.y - 4, 8, 8);
  for (const l of layers) if (l.kind === 'sprite' || l.kind === 'waterfall' || l.kind === 'foliage') box(l.x, l.y, l.w, l.h, cyanMark);
  const previewDir = join(srcDir, '.preview');
  mkdirSync(previewDir, { recursive: true });
  writeFileSync(join(previewDir, 'scene.png'), encodePNG(preview));

  console.log(
    `hero-art [native ${format} q${quality}]: ${W}x${H} scene, ${layers.length} layers, ${(bytes / 1024).toFixed(1)} KiB, ${Date.now() - t0} ms\n` +
      layers
        .map(
          (l) =>
            `  ${l.kind.padEnd(9)} ${l.id.padEnd(18)} ${l.w}x${l.h}${l.frames > 1 ? ` ×${l.frames}` : ''}${l.rows > 1 ? ` (${l.rows} rows)` : ''} at ${l.x},${l.y} depth ${l.depth}`,
        )
        .join('\n') +
      `\n  og.png:    ${ogW}x${ogH} (${(ogPng.length / 1024).toFixed(1)} KiB)` +
      `\n  preview:   ${relative(ROOT, join(previewDir, 'scene.png'))}`,
  );
  process.exit(0);
}

// ── Quantized pixel-art mode (original pipeline) ────────────────────────────
const plateCrop = plateSrc.crop ?? findBars(plateRaw);
const W = Math.round(typeof config.width === 'number' ? config.width : 480);
const H = Math.round((plateCrop[3] * W) / plateCrop[2]);

interface Prepared {
  src: HeroLayerSource;
  lab: LabImage;
  x: number;
  y: number;
  depth: number;
}

const prepared: Prepared[] = [];
for (const l of [plateSrc, ...config.layers.filter((x) => x !== plateSrc)]) {
  const raw = l === plateSrc ? plateRaw : await loadImage(l);
  const sameCanvas = l !== plateSrc && raw.w === plateRaw.w && raw.h === plateRaw.h;
  let img = cropImage(raw, l.crop ?? (l === plateSrc || sameCanvas ? plateCrop : [0, 0, raw.w, raw.h]));
  if (l.mirror ?? (sameCanvas ? plateSrc.mirror : false)) img = mirrorImage(img);
  if (l.key) chromaKey(img, l.key, l.keyTolerance ?? 70);
  if (l.kind === 'sprite') img = cropImage(img, opaqueBox(img));

  const w = l.kind === 'plate' || sameCanvas ? W : Math.round(l.width ?? W);
  const h = l.kind === 'plate' || sameCanvas ? H : Math.max(1, Math.round((img.h * w) / img.w));
  const resampleMode = l.resample ?? config.resample ?? 'median';
  const lab = resampleMode === 'area' ? resampleArea(img, w, h) : resampleMedian(img, w, h);
  if (l.kind === 'plate') fillHoles(lab);
  const x = l.kind === 'sprite' ? Math.round(l.x! - w / 2) : Math.round(l.x ?? 0);
  const y = l.kind === 'sprite' ? Math.round(l.y! - h) : Math.round(l.y ?? 0);
  prepared.push({ src: l, lab, x, y, depth: l.depth ?? DEPTH[l.kind] });
}

const pal = buildPalette(
  prepared.map((p) => p.lab),
  {
    colors: config.colors ?? 48,
    anchors: (config.palette ?? DEFAULT_PALETTE).map(hexToLab),
    harmonize: config.harmonize ?? 0.1,
  },
);
const rgba = paletteRGBA(pal);
const mapped = prepared.map((p) => ({
  ...p,
  idx: mapToPalette(p.lab, pal, { dither: config.dither ?? 0.5, cleanup: config.cleanup ?? true }),
}));

const layers: OutLayer[] = [];
const scene = new Pixmap(W, H);
const firstFrames: Array<{ img: Indexed; x: number; y: number }> = [];
for (const m of mapped) {
  const { src, idx, x, y, depth } = m;
  let frames: Indexed[] = [idx];
  let period = src.period ?? 2.4;
  if (src.kind === 'sprite' && (src.bob !== undefined || src.sway !== undefined)) {
    frames = idleFrames(idx, src.bob, src.sway);
    period = src.period ?? 1.8;
  } else if ((src.kind === 'layer' || src.kind === 'plate') && src.sway !== undefined) {
    frames = swayFrames(idx, src.sway);
  } else if (src.kind === 'clouds' || src.kind === 'fog') {
    frames = [idx, mirrorIndexed(idx)];
    period = src.period ?? 180;
  }
  const url = emitPixmap(`${src.id}.png`, toPixmap(stripOf(frames), rgba));
  layers.push({ id: src.id, kind: src.kind, url, x, y, w: idx.w, h: idx.h, frames: frames.length, rows: 1, period, depth, opacity: src.opacity ?? 1 });
  firstFrames.push({ img: idx, x, y });
  if (src.lights ?? src.kind === 'plate') {
    const glow = lightsOverlay(idx, pal);
    if (glow) layers.push({ id: `${src.id}-lights`, kind: 'lights', url: emitPixmap(`${src.id}-lights.png`, glow), x, y, w: idx.w, h: idx.h, frames: 1, rows: 1, period: 7, depth, opacity: 1 });
  }
}
for (const f of firstFrames) scene.blit(toPixmap(f.img, rgba), f.x, f.y);

const leaf = config.leaves?.length ? { url: emitPixmap('leaf.png', leafFrames(pal)), w: 3, h: 3, frames: 3 } : null;

mkdirSync(OUT, { recursive: true });
clearOutputs(new Set(files.keys()));
mkdirSync(OUT, { recursive: true });
let bytes = 0;
for (const [name, buf] of files) {
  writeFileSync(join(OUT, name), buf);
  bytes += buf.length;
}

writeGenerated({
  mode: 'quantized',
  w: W,
  h: H,
  focus,
  focusMobile,
  scrim,
  mist: config.mist ?? false,
  moonGlow: config.moonGlow ?? false,
  moonBeam: false,
  pointerParallax: 0,
  wind,
  particles,
  livingPlate: null,
  layers,
  moon: config.moon ?? null,
  embers: (config.embers ?? []).map((e) => ({ ...e, count: e.count ?? 6 })),
  leaves: (config.leaves ?? []).map((e) => ({ ...e, count: e.count ?? 4 })),
  bats: config.bats ?? [],
  notes: config.notes ?? null,
  leaf,
});

const ogW = [400, 300, 240, 200, 150].find((cw) => cw <= W && Math.round(cw / (1200 / 630)) <= H) ?? 150;
const ogH = Math.round(ogW / (1200 / 630));
const ogX = Math.round((W - ogW) * focus[0]);
const ogY = Math.round((H - ogH) * focus[1]);
const og = scene.crop(ogX, ogY, ogW, ogH);
const shade = Math.round(ogW * 0.47);
for (let y = 0; y < ogH; y++)
  for (let x = 0; x < shade; x++) {
    const t = x / shade;
    if (t < 0.8 || ((x + y) & 1) === 0) og.set(x, y, 0x080b1000 | Math.round(200 * (1 - t * 0.6)));
  }
const unit = Math.max(1, Math.round(ogW / 200));
drawText(og, profileField('name', 'Yones Feili'), 7 * unit, Math.round(ogH * 0.3), 2 * unit, 0xf0dfc3ff, 0x080b10ff);
drawText(og, profileField('title', 'Junior Developer'), 7 * unit, Math.round(ogH * 0.3) + 24 * unit, unit, 0xd9aa69ff, 0x080b10ff);
writeFileSync(join(ROOT, 'public', 'og.png'), encodePNG(og.scale(1200 / ogW)));

const S = 3;
const preview = scene.scale(S);
for (let y = 0; y < preview.h; y++)
  for (let x = 0; x < preview.w; x++) {
    const gx = Math.floor(x / S);
    const gy = Math.floor(y / S);
    const onX = x % S === 0 && gx % 10 === 0;
    const onY = y % S === 0 && gy % 10 === 0;
    if (onX || onY) preview.set(x, y, (gx % 50 === 0 && onX) || (gy % 50 === 0 && onY) ? 0x7fd6ff70 : 0xffffff22);
  }
for (let gx = 0; gx < W; gx += 50) drawText(preview, String(gx), gx * S + 3, 3, 2, 0x7fd6ffff, 0x000000ff);
for (let gy = 50; gy < H; gy += 50) drawText(preview, String(gy), 3, gy * S + 3, 2, 0x7fd6ffff, 0x000000ff);
const mark = 0xff4fd8ff;
const box = (x: number, y: number, w: number, h: number) => {
  preview.hline(x * S, (x + w) * S, y * S, mark);
  preview.hline(x * S, (x + w) * S, (y + h) * S, mark);
  preview.vline(x * S, y * S, (y + h) * S, mark);
  preview.vline((x + w) * S, y * S, (y + h) * S, mark);
};
if (config.moon) {
  const { x, y, r } = config.moon;
  for (let a = 0; a < 360; a += 2) preview.set((x + Math.cos((a * Math.PI) / 180) * r) * S, (y + Math.sin((a * Math.PI) / 180) * r) * S, mark);
}
for (const e of config.embers ?? []) box(e.x, e.y - 1, e.w, 2);
for (const e of config.leaves ?? []) box(e.x, e.y - 1, e.w, 2);
for (const b of config.bats ?? []) box(b.x - 2, b.y - 1, 4, 2);
if (config.notes) box(config.notes.x - 1, config.notes.y - 1, 2, 2);
for (const l of layers) if (l.kind === 'sprite') box(l.x, l.y, l.w, l.h);
const previewDir = join(srcDir, '.preview');
mkdirSync(previewDir, { recursive: true });
writeFileSync(join(previewDir, 'scene.png'), encodePNG(preview));

console.log(
  `hero-art: ${W}x${H} scene, ${layers.length} layers, ${pal.length} colours, ${(bytes / 1024).toFixed(1)} KiB, ${Date.now() - t0} ms\n` +
    layers.map((l) => `  ${l.kind.padEnd(7)} ${l.id.padEnd(16)} ${l.w}x${l.h}${l.frames > 1 ? ` ×${l.frames}` : ''} at ${l.x},${l.y} depth ${l.depth}`).join('\n') +
    `\n  preview: ${relative(ROOT, join(previewDir, 'scene.png'))}`,
);
