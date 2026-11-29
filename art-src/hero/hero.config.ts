import type { HeroArtConfig } from '../../scripts/hero/types.ts';

/**
 * Hero scene art configuration.
 *
 * Uses native resolution (`1024×576`) and full 24-bit colour richness with
 * high-quality sharp-YUV WebP compression — no forced 480px downscaling,
 * no 48-colour quantization, and no added dithering or pixel noise.
 *
 * The commented layers below are pre-aligned to the 1024×576 master artwork
 * coordinates (see `art-src/hero/ASSET_SPEC.md`). As you drop in matching
 * transparent environmental assets and sprite sheets — and swap `hero-plate.jpg`
 * for a cleaned static backplate with moving objects removed — uncomment each
 * layer and run `npm run hero-art`.
 */
const config: HeroArtConfig = {
  mode: 'native',
  width: 'native',
  format: 'webp',
  quality: 93,
  focus: [0.58, 0.52],
  focusMobile: [0.88, 1],
  scrim: 0.44,
  mist: true,
  moonGlow: true,
  moonBeam: true,
  animatePlate: true,
  pointerParallax: 2.5,
  wind: {
    base: 0.22,
    gustStrength: 0.44,
    gustInterval: 17,
    direction: 1, // Left-to-right calm breeze matching the knight's cape
    waveSpeed: 0.18,
  },
  particles: {
    dust: 7,
    gustLeafBurst: true,
  },
  layers: [
    { id: 'plate', src: 'hero-plate.jpg', kind: 'plate', lights: true },

    // ── Drop-in transparent living layers (see art-src/hero/ASSET_SPEC.md) ──
    // { id: 'clouds-far', src: 'clouds-far.png', kind: 'clouds', y: 0, depth: 0.1, period: 260, seamless: true, opacity: 0.8 },
    // { id: 'clouds-near', src: 'clouds-near.png', kind: 'clouds', y: 40, depth: 0.16, period: 185, seamless: true, opacity: 0.7 },
    // { id: 'lights', src: 'cathedral-lights.png', kind: 'lights', depth: 0.25 },
    // { id: 'waterfall-upper', src: 'waterfall-upper.png', kind: 'waterfall', x: 518, y: 298, frames: 6, fps: 8, depth: 0.35 },
    // { id: 'waterfall-mid', src: 'waterfall-mid.png', kind: 'waterfall', x: 522, y: 372, frames: 6, fps: 8, depth: 0.38 },
    // { id: 'waterfall-bridge', src: 'waterfall-bridge.png', kind: 'waterfall', x: 706, y: 412, frames: 6, fps: 7, depth: 0.42 },
    // { id: 'fog-valley', src: 'fog-valley.png', kind: 'fog', y: 295, depth: 0.44, period: 165, seamless: true, opacity: 0.34 },
    // { id: 'knight', src: 'knight-sheet.png', kind: 'sprite', x: 934, y: 439, frames: 6, rows: 2, fps: 6, depth: 0.82, windResponse: 'row', gustThreshold: 0.56 },
    // { id: 'grass-front', src: 'grass-front.png', kind: 'foliage', x: 0, y: 424, depth: 0.92, anchor: 'bottom', anchorLock: 0.28, bendPx: 3, windScale: 1.0, windDelay: 0.35, windFreq: 0.38, waveLen: 225, flutter: 0.15, pixelSnap: true },
    // { id: 'tree-left-branches', src: 'tree-left-branches.png', kind: 'foliage', x: 0, y: 0, depth: 0.95, anchor: 'top-left', anchorLock: 0.36, bendPx: 1.5, windScale: 0.7, windDelay: 1.1, windFreq: 0.12, waveLen: 380, flutter: 0.08, pixelSnap: true },
    // { id: 'tree-left-foliage', src: 'tree-left-foliage.png', kind: 'foliage', x: 48, y: 0, depth: 0.97, anchor: 'top-left', anchorLock: 0.2, bendPx: 2.2, windScale: 1.0, windDelay: 0.5, windFreq: 0.18, waveLen: 280, flutter: 0.15, pixelSnap: true },
    // { id: 'tree-right-foliage', src: 'tree-right-foliage.png', kind: 'foliage', x: 856, y: 0, depth: 0.97, anchor: 'top-right', anchorLock: 0.22, bendPx: 2.0, windScale: 0.95, windDelay: 1.65, windFreq: 0.21, waveLen: 240, flutter: 0.14, pixelSnap: true },
  ],
  // Interactive blood-moon hitbox & subtle halo aligned to the moon in hero-plate.jpg.
  moon: { x: 863, y: 99, r: 59 },
  // Sparse, quiet warm motes near the glowing cathedral archway and bridge lanterns.
  embers: [
    { x: 714, y: 362, w: 26, count: 2 },
    { x: 824, y: 382, w: 38, count: 1 },
  ],
  // Sparse occasional crimson leaves carried lazily off the swaying canopies.
  leaves: [
    { x: 70, y: 74, w: 320, count: 2 },
    { x: 938, y: 98, w: 72, count: 1 },
  ],
  // Subtle distant silhouettes high around the gothic cathedral spires.
  bats: [
    { x: 610, y: 95 },
    { x: 760, y: 120 },
  ],
  // Tavern music notes rise gently above the existing knight on the right ledge.
  notes: { x: 934, y: 312 },
};

export default config;
