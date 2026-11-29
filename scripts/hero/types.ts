/**
 * Configuration for `npm run hero-art` (see art-src/hero/README.md).
 * All positions are in scene pixels: the resolution of the finished hero scene,
 * matching the coordinates shown on `.preview/scene.png`.
 */

export type HeroLayerKind = 'plate' | 'layer' | 'clouds' | 'fog' | 'lights' | 'waterfall' | 'foliage' | 'sprite';

export type HeroArtMode = 'quantized' | 'native';

export type BendAnchor = 'bottom' | 'top' | 'left' | 'right' | 'top-left' | 'top-right';

export type SpriteWindResponse = 'none' | 'rate' | 'row';

export interface HeroWindConfig {
  /** Ambient baseline wind strength (0–1, default 0.28). */
  base?: number;
  /** Additional peak strength added during natural gusts (0–1, default 0.72). */
  gustStrength?: number;
  /** Approximate average seconds between wind gusts (default 11). */
  gustInterval?: number;
  /** Prevailing wind direction: 1 = left-to-right (matches knight's billowing cloak), -1 = right-to-left. */
  direction?: 1 | -1;
  /** How fast a gust wave travels across the scene width, in scene-widths per second (default 0.34). */
  waveSpeed?: number;
}

export interface HeroParticlesConfig {
  /** Subtle moonlit atmospheric dust motes drifting across the night air (default 18). */
  dust?: number;
  /** Spawn extra falling crimson leaves from canopies when gusts peak (default true). */
  gustLeafBurst?: boolean;
}

export interface HeroLayerSource {
  /** Output name, e.g. 'plate', 'clouds-far', 'waterfall-upper', 'grass-front', 'knight'. Letters, digits and dashes. */
  id: string;
  /** PNG, JPEG or WebP file, relative to the config file. */
  src: string;
  /**
   * - `plate`: opaque static backplate (sky/cathedral/static architecture). Exactly one; sets the scene size.
   * - `layer`: static transparent parallax layer (ruins, rocks, trunks, midground).
   * - `clouds`: transparent drifting cloud band (seamless tile or auto-mirrored loop).
   * - `fog`: transparent atmospheric valley fog band (seamless horizontal drift + soft breathe).
   * - `lights`: transparent warm window/lantern glow layer (additive `screen` candlelight flicker).
   * - `waterfall`: discrete horizontal sprite-sheet strip (`frames > 1`) for cascading water.
   * - `foliage`: isolated transparent bendable vegetation or cloak driven by the localized pixel-snapped wind shader.
   * - `sprite`: discrete animated sprite sheet (e.g. knight idle + cloak, banners, torches).
   */
  kind: HeroLayerKind;
  /** Source crop [x, y, w, h] in source pixels. Quantized plates trim letterbox bars automatically. */
  crop?: readonly [number, number, number, number];
  /** Flip horizontally. */
  mirror?: boolean;
  /** Flat background colour to remove, e.g. '#00ff00' for art generated on green. */
  key?: string;
  /** How far a colour may be from `key` and still be removed (RGB distance, default 70). */
  keyTolerance?: number;
  /**
   * Placement in scene pixels.
   * - `plate`, `layer`, `clouds`, `fog`, `lights`, `waterfall`, `foliage`: top-left corner (default 0, 0).
   * - `sprite`: point between the feet by default (`placement: 'center-bottom'`), or top-left with `placement: 'top-left'`.
   */
  x?: number;
  y?: number;
  /** Explicit placement anchor for `sprite` layers (default `'center-bottom'`). */
  placement?: 'top-left' | 'center-bottom';
  /** Target width of ONE frame in scene pixels. In native mode, defaults to the source frame's native width. */
  width?: number;
  /** Parallax depth: 0 lags furthest behind (distant sky/moon), 1 moves with the foreground. */
  depth?: number;
  /** Layer opacity (0–1, default 1; fog defaults to 0.45). */
  opacity?: number;
  /** Auto-extract warm window/lantern pixels into a flickering lights overlay (default true for `plate`). */
  lights?: boolean;

  // ── Discrete sprite-sheet & loop options (`sprite`, `waterfall`, `clouds`, `fog`) ──
  /** Number of horizontal animation frames in a pre-rendered sprite strip (default 1). */
  frames?: number;
  /** Number of vertical rows in a sprite sheet (e.g. 2 = Row 0 calm idle, Row 1 wind gust). */
  rows?: number;
  /** Playback rate in frames per second for sprite sheets / waterfalls (alternative to `period`). */
  fps?: number;
  /** Seconds per frame cycle (sprites/waterfalls) or full drift loop (clouds/fog). */
  period?: number;
  /** Set true if a `clouds` or `fog` asset already tiles seamlessly left-to-right (skips auto-mirroring). */
  seamless?: boolean;
  /** How a `sprite` reacts to the shared wind system (`'none'`, `'rate'`, or `'row'` for 2-row calm/gust sheets). */
  windResponse?: SpriteWindResponse;
  /** Wind strength (0–1) above which a 2-row sprite transitions to Row 1 (default 0.55). */
  gustThreshold?: number;

  // ── Anchored organic bending options (`foliage`) ──
  /** Which edge of a `foliage` layer stays rigidly anchored (grass: `'bottom'`, overhanging tree: `'left'`/`'top-left'`/`'top-right'`). */
  anchor?: BendAnchor;
  /** Fraction (0–1) from the anchored edge that stays 100% locked (roots/trunk dead-zone, default 0.22). */
  anchorLock?: number;
  /** Optional grayscale bend-weight mask PNG (black = 0% locked trunk/root, white = 100% full bend). */
  mask?: string;
  /** Maximum horizontal wind displacement at tips in native scene pixels (default 5). */
  bendPx?: number;
  /** Per-layer amplitude multiplier on the shared wind (default 1). */
  windScale?: number;
  /** Phase lag in seconds relative to the shared wind wave (prevents synchronized robotic motion). */
  windDelay?: number;
  /** Secondary oscillation frequency multiplier (default 1). */
  windFreq?: number;
  /** Spatial ripple wavelength in scene pixels (e.g. 130 for crimson grass, 240 for tree canopy). */
  waveLen?: number;
  /** High-frequency tip flutter strength during gusts (0–1, default 0.35). */
  flutter?: number;
  /** Snap GPU displacement to whole native pixels with NEAREST filtering (default true for crisp pixel art). */
  pixelSnap?: boolean;

  // ── Legacy quantized pixel-art generator options ──
  /** Quantized sprites: rows above this line breathe down one pixel. */
  bob?: number;
  /** Quantized sprites/layers: rows across this line sway one pixel. */
  sway?: number;
  /** Overrides scene-wide resampling in quantized mode. */
  resample?: 'median' | 'area';
}

export interface HeroArtConfig {
  /**
   * Processing mode:
   * - `'native'`: keeps original resolution and full colour richness (no 480px downscale,
   *   no 48-colour quantization, no added dithering or pixel noise), optimized with WebP.
   * - `'quantized'` (default): resamples onto a coarse pixel grid with one shared palette.
   */
  mode?: HeroArtMode;
  /** Scene width in pixels, or `'native'` to preserve the source plate's native resolution. */
  width?: number | 'native';
  /** Output format for full-colour layers (`'webp'` default in native mode, `'png'` in quantized mode). */
  format?: 'png' | 'webp';
  /** WebP compression quality (1–100, default 93 with sharp YUV). */
  quality?: number;
  /** Size of the shared palette in quantized mode (default 48). */
  colors?: number;
  /** Art-direction colours, always kept in the palette in quantized mode. */
  palette?: string[];
  /** How far adaptive colours lean toward the palette in quantized mode, 0–1 (default 0.1). */
  harmonize?: number;
  /** Ordered dithering inside smooth gradients in quantized mode, 0–1 (default 0.5). */
  dither?: number;
  /** Remove isolated low-contrast pixels in quantized mode (default true). */
  cleanup?: boolean;
  /** 'median' keeps edges crisp for pixel-styled sources; 'area' suits painted ones (default 'median'). */
  resample?: 'median' | 'area';
  /** The point kept in view when a screen crops the scene, as fractions of width and height. */
  focus?: readonly [number, number];
  /** Same for portrait phones. */
  focusMobile?: readonly [number, number];
  /** Strength of the dark gradient behind the hero text, 0–1 (default 0.45 native / 0.55 quantized). */
  scrim?: number;
  /** Subtle procedural valley mist when no custom `fog` layer is supplied. */
  mist?: boolean;
  /** Subtle breathing moonlight halo around the configured moon position. */
  moonGlow?: boolean;
  /** Subtle diagonal moonbeam shimmer across the cathedral spires. */
  moonBeam?: boolean;
  /**
   * Automatically segment movable components (crimson grass, tree branches/foliage,
   * knight's cloak, waterfalls, open sky clouds) directly from a single-plate native
   * artwork and reconstruct clean background pixels behind them so the actual artwork
   * moves without duplicate silhouettes (default true in native mode).
   */
  animatePlate?: boolean;
  /** Shared environmental wind simulation parameters. */
  wind?: HeroWindConfig;
  /** Pooled canvas particle system parameters. */
  particles?: HeroParticlesConfig;
  /** Subtle desktop pointer parallax range in CSS pixels (0 disables, default 6). */
  pointerParallax?: number;
  layers: HeroLayerSource[];
  /** The clickable moon (three quick clicks turn it red; does not paint a duplicate moon). */
  moon?: { x: number; y: number; r: number };
  /** Embers rising from a strip `w` pixels wide starting at x, y (lanterns, fires). */
  embers?: Array<{ x: number; y: number; w: number; count?: number }>;
  /** Leaves falling from a strip of canopy. */
  leaves?: Array<{ x: number; y: number; w: number; count?: number }>;
  /** Bats circling, e.g. around the spires. */
  bats?: Array<{ x: number; y: number }>;
  /** Where the music notes rise from while the tavern music plays. */
  notes?: { x: number; y: number };
}
