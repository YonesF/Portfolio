# Living Hero Environment — Exact Asset Specifications

All coordinates and pixel dimensions below match the native **`1024 × 576`** master artwork (`art-src/hero/hero-plate.jpg`).

## 0. What Animates Directly Now vs. What Needs External Assets

With `animatePlate: true` enabled in `hero.config.ts`, `npm run hero-art` automatically segments movable elements from `hero-plate.jpg`, inpaints clean background pixels behind them, and renders them in a unified WebGL shader (`hero-scene-gl.ts`). Because the master image is a flattened raster, each element has a specific boundary where external layered assets take it further:

| Component | Animated directly from `hero-plate.jpg`? | Baked-raster limit & external asset upgrade |
| --- | --- | --- |
| **Crimson grass** | **Yes** — segmented blades + root-locked vertical mask + dark mist inpaint; rocks stay 100% rigid. | Subtle-to-medium sway (`±6 px`) works cleanly; extreme wind exposing hidden soil behind dense tufts benefits from `grass-front.png` + `grass-front-mask.png`. |
| **Left & right tree foliage/branches** | **Yes** — segmented overhanging branches & crimson leaves with trunk/edge anchored; midnight sky & moon reconstructed behind them. | Works cleanly for `±4–5 px` sway; separate `tree-left-branches.png` + `tree-left-foliage.png` unlock independent branch-vs-leaf depth & wider motion. |
| **Knight's cloak** | **Yes** — trailing crimson-lined cape (`x: 933..1022`) segmented from open sky with clean sky behind it; helmet, torso, staff & boots stay 100% rigid. | Smooth GPU cloth waves work cleanly, **but** full knight breathing, shoulder armor glint, and new hand-drawn cloth fold creases require a **2-row sprite sheet (`knight-sheet.png`)** + clean cliff backplate. |
| **All 5 waterfalls** | **Yes** — discrete 12 FPS dual-phase downward pixel flow + foam shimmer strictly inside all 5 waterfall masks. | Flows continuously with zero rock bleed; custom `6-frame` strips (`waterfall-*.png`) add bespoke plunge splashes and richer foam choreography. |
| **Sky clouds** | **Partial** — open sky clouds drift horizontally with an airtight keep-out cushion protecting every gothic spire & moon. | **Requires separate assets for true pass-behind**: clouds physically *behind* dense cathedral spires are occluded in the flat JPEG. Supply `clouds-far.png`, `clouds-near.png`, and an isolated cathedral/clean-sky backplate for clouds gliding directly behind every needle spire. |
| **Multi-layer parallax** | **Sky/mist/particles only** — architecture & ruins share one flat depth plane. | Separate midground ruins, cathedral, and foreground cliff plates unlock true 2.5D depth parallax. |

> **Core isolation rule (zero duplicate silhouettes):**
> Whenever you provide an external transparent asset (`clouds`, `waterfall`, `knight`, `grass`, `tree-branches`, `tree-foliage`), **cleanly paint out / remove that object from `hero-plate-clean.png`** — the pipeline automatically skips auto-segmenting any component you supply explicitly.

---

## 1. Universal Export Rules

| Requirement | Specification |
| --- | --- |
| **Master grid** | `1024 × 576` px (16:9 native resolution — do not downscale to 480px) |
| **Source file format** | Lossless **PNG-32 (RGBA)** with straight (non-premultiplied) alpha |
| **Transparency hygiene** | Hard or clean 1-px pixel-art edges; **no** white/grey matte halos, **no** drop shadows baked into alpha |
| **Pixel scale** | Identical pixel density to `hero-plate.jpg` across every layer and sprite frame |
| **Color profile** | sRGB (match master artwork midnight-blue `#080B10–#6688A8`, crimson `#5D151A–#D94343`, moonlight ivory `#F0DFC3`, amber `#D9AA69`) |
| **Pipeline output** | `npm run hero-art` compresses all layers to sharp-YUV WebP (`quality: 93–94`, `alphaQuality: 100`) without quantization or added dithering |

---

## 2. Layer-by-Layer Asset Manifest (Back to Front)

### A. Static Backplate (`kind: 'plate'`)
- **File:** `art-src/hero/hero-plate-clean.png` (replaces `hero-plate.jpg` once separated layers are ready)
- **Dimensions:** `1024 × 576` px (opaque RGB/RGBA)
- **Must keep:** Night sky gradient, full moon at `(863, 99, r: 59)`, distant mountains, gothic cathedral stonework, stone bridges, lower-left stone archway & pillars, rocky ledges, static left tree trunk (`x: 0..77`), dark rocky earth under grass.
- **Must remove / inpaint cleanly:**
  - The lone knight & flowing cloak at `x: 905..1020, y: 310..442` (inpaint misty sky + distant cliff behind him).
  - Flexible crimson grass blades above the soil line (`y: 424..545`) where grass overlaps stone/mist.
  - Overhanging left crimson branches & foliage (`x: 48..574, y: 0..208`) and right crimson foliage (`x: 856..1024, y: 0..158`) — inpaint open night sky behind them; leave the solid left trunk (`x: 0..77`).
  - Optional: drifting cloud bands (`y: 0..280`) if supplying separate `clouds-far` / `clouds-near` layers.
  - Optional: waterfall water columns at the 3 waterfall boxes if supplying animated waterfall strips (leave wet dark cliff rock behind them).

---

### B. Independently Drifting Clouds (`kind: 'clouds'`)
Supply **1 or 2** horizontal transparent cloud bands at different parallax depths (`depth: 0.10` and `0.18`).

| Asset | File | Canvas Size | Placement `(x, y)` | Tiling Rule |
| --- | --- | --- | --- | --- |
| Distant sky clouds | `clouds-far.png` | `1024 × 240` px | `(0, 0)` | **Horizontally seamless** (left edge wraps seamlessly into right edge, `seamless: true`). Keep `alpha: 0` near the moon or keep clouds thin so moonlight glows through. |
| Mid moonlit clouds | `clouds-near.png` | `1024 × 220` px | `(0, 40)` | **Horizontally seamless** (`seamless: true`), silver-rimmed moonlit undersides. |

> If a cloud strip is **not** pre-tiled seamlessly, set `seamless: false` in `hero.config.ts` and `npm run hero-art` will automatically build a seamless 2× mirrored loop.

---

### C. Flickering Castle Windows & Lanterns (`kind: 'lights'`)
- **Automatic option (already active):** Leave `lights: true` on `plate` — the pipeline automatically extracts warm golden cathedral doorway, spire window, and bridge lantern pixels (excluding the moon and crimson grass) into `plate-lights.webp`.
- **Custom artist option:** Provide `cathedral-lights.png` (`1024 × 576` px, transparent RGBA) containing **only** warm golden glow pools for cathedral windows, the main arched doorway `(726, 350)`, and bridge torches `(757, 357)`, `(842, 369)`. Rendered with `mix-blend-mode: screen` and non-periodic wind-coupled candlelight flicker.

---

### D. Animated Waterfalls (`kind: 'waterfall'`)
Discrete frame-by-frame horizontal sprite strips (`6 frames` side-by-side, seamless vertical water loop, `8–10 FPS`).

| Asset | File | Single Frame Size | Full Strip Size (`6 frames`) | Placement `(x, y)` |
| --- | --- | --- | --- | --- |
| Upper central waterfall | `waterfall-upper.png` | `24 × 56` px | `144 × 56` px | `(516, 298)` |
| Middle central waterfall | `waterfall-mid.png` | `28 × 44` px | `168 × 44` px | `(520, 372)` |
| Lower bridge waterfall | `waterfall-bridge.png` | `48 × 72` px | `288 × 72` px | `(706, 412)` |

**Animation notes:**
- Frame 6 must loop seamlessly back into Frame 1 (falling moonlit foam streaks + subtle sparkling mist at the plunge pool base).
- Keep the rock wall transparent so only the falling water and splash mist animate.

---

### E. Atmospheric Valley Fog (`kind: 'fog'`)
- **File:** `fog-valley.png` (optional — when omitted, the built-in procedural CSS valley mist renders automatically)
- **Dimensions:** `1024 × 200` px (transparent RGBA, horizontally seamless `seamless: true`)
- **Placement:** `(0, 295)`, `depth: 0.48`, `opacity: 0.46`, `period: 95`
- **Style:** Soft layered midnight-blue/silver mist wisps fading cleanly to `0%` alpha along top and bottom edges so no horizontal seam ever appears.

---

### F. Knight Idle & Wind-Reactive Cloak (`kind: 'sprite'`)
Choose **Option 1 (Recommended — 2-row discrete pixel-art sprite sheet)** for maximum dark-fantasy authenticity, or **Option 2 (Hybrid)** if you prefer animating the cloak separately.

#### Option 1 (Recommended): 2-Row Wind-Reactive Sprite Sheet
- **File:** `knight-sheet.png`
- **Single frame cell:** `128 × 144` px (fits full horned knight + staff + wide billowing cloak with ~8 px breathing margin)
- **Sheet layout:** `6 columns × 2 rows` = **`768 × 288` px** total (transparent RGBA)
  - **Row 0 (`y: 0..143`) — Calm Idle (`6 frames`, ~7 FPS):** Subtle shoulder/chest breathing (1 px vertical settle), faint staff glint, gentle slow cloak ripple.
  - **Row 1 (`y: 144..287`) — Wind Gust (`6 frames`, ~8–9 FPS):** Same anchored boots and torso silhouette, cloak lifted and rippling sharply rightward with dramatic crimson lining folds.
- **Exact anchor rule:** In **every single frame** across both rows, the knight's boots must stay locked at the exact same bottom-center pixel inside the `128 × 144` cell (horizontal center `x = 64` or exact feet anchor matching `(934, 439)` on the cliff ledge). Zero foot sliding!
- **Wind coupling:** `windResponse: 'row', gustThreshold: 0.56` transitions smoothly between Row 0 and Row 1 on frame boundaries whenever a wind gust sweeps across the right ledge.

#### Option 2 (Alternative): Static/Idle Knight + Separate Bendable Cloak
- `knight-body.png`: `64 × 136` px × `4 frames` (`256 × 136` px) — breathing knight without flowing lower cloak.
- `knight-cloak.png`: `96 × 112` px transparent cloak (`kind: 'foliage'`, `anchor: 'left'`, `anchorLock: 0.14`, `bendPx: 7`, `flutter: 0.55`, `pixelSnap: true`) anchored at the knight's shoulder clasp!

---

### G. Wind-Driven Anchored Vegetation (`kind: 'foliage'`)
Rendered by our localized **pixel-snapped WebGL bend shader** (`gl.NEAREST`, discrete whole-pixel displacement, zero background distortion, automatic static `<img>` fallback).

> **Anchoring rule:** Grass roots and tree trunks stay **100% locked** via either `anchor` + `anchorLock` or an optional lossless grayscale bend-weight mask (`*-mask.png`, where `#000000` = rigidly frozen trunk/root/rock and `#FFFFFF` = full flexible sway).

| Asset | File | Dimensions | Placement `(x, y)` | Anchor & Bend Parameters | Optional Mask |
| --- | --- | --- | --- | --- | --- |
| Crimson foreground grass | `grass-front.png` | `1024 × 152` px | `(0, 424)` | `anchor: 'bottom'`, `anchorLock: 0.26`, `bendPx: 6`, `waveLen: 135`, `windDelay: 0.2`, `windFreq: 1.15`, `flutter: 0.38` | `grass-front-mask.png` (`1024 × 152`, black on rocks/soil/roots, white on blade tips) |
| Left overhanging branches | `tree-left-branches.png` | `580 × 220` px | `(0, 0)` | `anchor: 'top-left'`, `anchorLock: 0.34`, `bendPx: 3`, `waveLen: 260`, `windDelay: 0.65`, `windFreq: 0.65`, `flutter: 0.15` | `tree-left-branches-mask.png` (black on trunk/thick boughs, grey→white on outer limbs) |
| Left crimson foliage canopy | `tree-left-foliage.png` | `536 × 216` px | `(48, 0)` | `anchor: 'top-left'`, `anchorLock: 0.16`, `bendPx: 5`, `waveLen: 170`, `windDelay: 0.0`, `windFreq: 1.35`, `flutter: 0.48` | Optional |
| Right crimson foliage canopy | `tree-right-foliage.png` | `168 × 168` px | `(856, 0)` | `anchor: 'top-right'`, `anchorLock: 0.18`, `bendPx: 5`, `waveLen: 150`, `windDelay: 0.9`, `windFreq: 1.25`, `flutter: 0.45` | Optional |

**Why these different delays & frequencies matter:**
- The left canopy reacts first (`windDelay: 0.0`, higher flutter `1.35`), heavy branches lag behind with low frequency (`windDelay: 0.65`, `windFreq: 0.65`, small `bendPx: 3`), crimson grass ripples across the foreground in travelling `135px` waves (`waveLen: 135`), the knight's cloak catches the gust on the right ledge, and the right canopy peaks last (`windDelay: 0.9`) — completely eliminating robotic synchronized motion.

---

### H. Particles (Already Built-In, Optional Custom Sprites)
- **Falling crimson leaves:** Already generated as a crisp 3-frame crimson pixel strip (`public/art/hero/leaf.png`, `9 × 3` px) and driven by the shared wind field with automatic gust-triggered bursts from both tree canopies.
- **Embers, moonlit dust motes & distant bats:** Rendered on a single zero-allocation pooled `<canvas>` (`1024 × 576` px, `imageSmoothingEnabled = false`) that automatically scales counts by device hardware tier and pauses offscreen / in hidden tabs / during Adventure Mode / under `prefers-reduced-motion`.

---

## 3. Drop-In Workflow

1. Save your exported PNGs into `art-src/hero/`.
2. Replace `hero-plate.jpg` in `art-src/hero/hero.config.ts` with `hero-plate-clean.png` and uncomment the layers you added.
3. Run:
   ```bash
   npm run hero-art
   npm run check
   npm run build
   ```
4. Inspect `art-src/hero/.preview/scene.png` (cyan boxes mark every placed sprite, waterfall, and foliage layer; magenta marks moon, emitters, and music notes) and adjust any `(x, y)` coordinates if needed.
