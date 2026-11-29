# Hero art

This folder holds the source art for the hero scene. `npm run hero-art` supports both **native high-fidelity WebP mode** (`mode: 'native'`, preserving full resolution, colour richness, and living multi-layer wind/atmospheric animations — see [`ASSET_SPEC.md`](ASSET_SPEC.md)) and the legacy quantized pixel-art mode (`mode: 'quantized'`).

Until art is added here, the hero shows its code-painted scene. Code-painted scenery cannot reach the richness of hand-made or generated illustration, so the scenery itself has to come from an image source, and the code takes care of motion, light and layout.

## 1. Use art you are allowed to publish

The site is public, so every image must be yours to use:

- art **you generated** with an image tool whose terms let you use the output (Midjourney's paid plans, for example, give you ownership of your generations; check the current terms of whichever tool you use);
- art **you made or commissioned**;
- art under an explicit licence that allows this use (CC0, or CC-BY with the credit it asks for).

Pinterest is not a source of free images. Most pins are reposts of an artist's work with no licence attached, and a portfolio is the last place you want someone else's art presented as part of your work.

## 2. What to make

### Minimum: one image

A single PNG of the whole scene, saved as `plate.png`. You get crisp pixel art in the site palette, flickering windows, embers, falling leaves, bats, the clickable moon and the music notes. The scene scrolls as one piece, without depth between layers.

### Recommended: a few layers

| File | Kind | Holds | Background |
| --- | --- | --- | --- |
| `plate.png` | `plate` | sky, moon, clouds, mountains, cathedral, distant ruins | opaque |
| `mid.png` | `layer` | middle-distance ruins, graves, trees | transparent |
| `front.png` | `layer` | crimson grass, rocks, framing trees | transparent |
| `knight.png` | `sprite` | the armoured wanderer, full body | flat `#00FF00` green or transparent |
| `clouds.png` | `clouds` | a band of clouds (optional) | flat `#00FF00` green or transparent |

`plate`, `mid` and `front` should be cut from **one master image at the same canvas size**, so they line up exactly. The knight and the clouds can be generated separately.

### Composition for this layout

```
┌──────────────────────────────────────────────────────────────────────┐
│  calm open night sky        ·        ( moon )  upper right third      │
│  and mist, little detail    ·     ▲▲  cathedral / castle  ▲▲          │
│                             ·    ███ centre-right, horizon ~60% down │
│  ← the hero text sits here  ·                                         │
│    (left ~45%)              ·                     knight on a ledge ▸ │
│▓▓▓ crimson grass, rocks, ruins across the bottom ~20% ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓│
└──────────────────────────────────────────────────────────────────────┘
```

- Wide format: 2:1 or 21:9. Keep the important parts inside the central 16:9 area, because screens of other shapes crop the sides.
- Twisted trees can frame the far left and right edges. On narrow screens they are the first thing cropped.
- Any resolution works. The pipeline resamples to a 480-pixel-wide grid; this keeps a 1080p screen at a clean 4× pixel scale.

### Palette

The pipeline always keeps these colours and builds the rest of a 48-colour palette around them, so art close to them survives best:

| Role | Hex | | Role | Hex |
| --- | --- | --- | --- | --- |
| Near black | `#080B10` | | Moonlight ivory | `#F0DFC3` |
| Deep navy | `#121D29` | | Dark crimson | `#64282D` |
| Midnight blue | `#1C2E40` | | Crimson vegetation | `#A33C3D` |
| Atmospheric blue | `#344F68` | | Weathered steel | `#53616C` |
| Moonlit blue | `#6688A8` | | Warm window light | `#D9AA69` |

## 3. Generating it

These prompts are written for Midjourney; other generators understand them too. Generate several, keep the best, then use Vary (Region) to fix single areas: move the moon, calm the left side, remove a stray figure.

**Master scene** (becomes the plate, the middle layer and the foreground):

```
Pixel art, dark fantasy landscape at night, detailed 16-bit indie game background.
A colossal gothic cathedral with many needle spires, pinnacles, flying buttresses,
a rose window and pointed arches on a hill right of centre in the middle distance,
weathered stone, a few tiny warm amber windows. A huge luminous ivory full moon in
the upper right sky. Layered midnight-blue clouds lit by cold moonlight. Distant
jagged mountain silhouettes, mist in the valley. Twisted black trees with crimson
leaves frame the far left and far right edges. Deep crimson grass, mossy rocks and
broken stone ruins across the foreground. The left third of the image is calm open
dark sky and mist with little detail. Limited palette of near-black, deep navy,
midnight blue, steel blue, ivory, dark crimson and warm amber. Hand-placed pixel
clusters, selective dithering, atmospheric perspective, cinematic composition
--ar 21:9 --style raw
```

**Knight** (separate, so it can breathe and its cloak can move):

```
Pixel art game sprite, full body, a lone dark armoured knight with a horned helmet,
a long tattered flowing cloak and a tall mace-staff, standing still, seen from behind
in three-quarter view facing right, cold moonlight rim light on the armour, deep navy
and steel-blue armour, dark crimson cloak lining, crisp pixel clusters, no ground,
no shadow, isolated on a flat solid pure green #00FF00 background
--ar 2:3 --style raw --sref <link to your master image>
```

**Clouds** (optional):

```
Pixel art band of layered night clouds lit by moonlight, midnight blue and moonlit
blue with ivory edges, wide horizontal strip, isolated on a flat solid pure green
#00FF00 background --ar 4:1 --style raw --sref <link to your master image>
```

`--sref` with your own master keeps every piece in the same style. If a generator will not give a flat green background, any flat colour works: set `key` to that colour.

Images generated in a "pixel art" style are not true pixel art: their pixel size drifts, edges are soft and there are thousands of colours. The pipeline fixes all three.

## 4. Cutting the master into layers

[Photopea](https://www.photopea.com) is free and runs in the browser.

1. Open the master image and duplicate the layer twice. Name the three layers `plate`, `mid` and `front`.
2. On `front`, keep only the foreground (grass, rocks, framing trees): select it with Object Selection or Magic Wand, invert the selection and delete.
3. On `mid`, keep only the middle-distance ruins and trees.
4. On `plate`, remove what `mid` and `front` now carry. Either delete it (the pipeline fills holes with surrounding colour), or for the cleanest parallax use Edit → Fill → Content-Aware.
5. Hide the other layers and export each one with File → Export as → PNG, at the full canvas size.

## 5. Configure and build

List the files in `hero.config.ts`:

```ts
const config: HeroArtConfig = {
  width: 480,
  focus: [0.6, 0.6], // the point kept in view when a screen crops the scene
  layers: [
    { id: 'plate', src: 'plate.png', kind: 'plate' },
    { id: 'clouds', src: 'clouds.png', kind: 'clouds', key: '#00ff00', y: 24, width: 260, period: 200 },
    { id: 'mid', src: 'mid.png', kind: 'layer', depth: 0.5 },
    { id: 'front', src: 'front.png', kind: 'layer', depth: 1, sway: 218 },
    { id: 'knight', src: 'knight.png', kind: 'sprite', key: '#00ff00', width: 30, x: 396, y: 226, bob: 15, sway: 30 },
  ],
  moon: { x: 352, y: 56, r: 27 },
  embers: [{ x: 300, y: 214, w: 24 }],
  leaves: [{ x: 6, y: 40, w: 90 }],
  bats: [{ x: 300, y: 70 }],
  notes: { x: 396, y: 196 },
};
```

Then run:

```bash
npm run hero-art
npm run dev
```

All positions are in scene pixels. Run once with just the layers, open `.preview/scene.png` (a 3× render with a grid every 10 pixels, labelled every 50), read off where the moon, lanterns and canopies are, fill those in and run again. The preview marks every configured position in pink, so you can check them.

| Option | Meaning |
| --- | --- |
| `mode` | `'native'` preserves native resolution & full colour richness (no 480px downscale, quantization or dithering); `'quantized'` (default) snaps onto a coarse palette grid. |
| `width` | Scene width in pixels, or `'native'` to preserve the plate's native dimensions. |
| `format`, `quality` | Output format (`'webp'` default in native mode, `'png'` in quantized mode) and WebP quality (1–100, default 93 with sharp YUV). |
| `focus`, `focusMobile` | The point kept in view when a screen crops the scene, as fractions of width and height. |
| `scrim` | Darkening behind the hero text, 0–1 (default 0.45 native / 0.55 quantized). |
| `mist`, `moonGlow` | Subtle valley mist drift and breathing moonlight halo (no duplicate moon). |
| `colors`, `palette`, `harmonize` | Palette size (48), the colours always kept, and how far the others lean toward them (0.1). |
| `dither` | Ordered dithering inside smooth gradients only, 0–1 (0.5). |
| `resample` | `median` keeps edges crisp (default); `area` is smoother, for painted sources. |
| layer `depth` | Parallax: 0 lags furthest behind the page, 1 scrolls with it. |
| layer `key`, `keyTolerance` | Background colour to remove, and how close a colour must be to count. |
| layer `crop`, `mirror` | Crop the source (`[x, y, w, h]`), flip it. Letterbox bars are trimmed automatically. |
| layer `lights` | Turn warm window and lantern pixels into a flickering overlay (on by default for the plate). |
| sprite `x`, `y`, `width` | The point between the feet, and the width in scene pixels. |
| sprite `bob`, `sway` | Rows above `bob` breathe down one pixel; rows from `sway` down move one pixel in the wind. |
| layer `sway` | Rows above this line lean one pixel back and forth (grass). |
| `period` | Seconds per idle, sway or drift cycle. |

## What gets written

- `public/art/hero/*.png`: indexed PNGs at native size. The browser scales them up by whole numbers only (4× on a 1080p screen, 2× on phones), so every pixel is the same size and a whole scene weighs roughly 40–60 KB.
- `public/og.png`: the share image, cropped from the new scene.
- `src/generated/hero-art.ts`: what the hero reads.
- `.preview/scene.png`: the grid preview (not committed).

Commit those outputs. The source PNGs here are only needed to rebuild the art.

## How the pipeline works

- Trims letterbox bars, crops, flips, and keys out flat backgrounds and their fringe.
- Resamples onto the scene's pixel grid. Median sampling never invents in-between colours, so edges stay crisp.
- Builds one palette for every layer with k-means in OKLab, a colour space that follows how we see lightness and hue. Your art-direction colours are kept exactly, and small bright features (the moon, lit windows) are weighted so they keep colours of their own.
- Dithers only inside smooth gradients and only between neighbouring shades of one ramp, never across edges or detail.
- Removes isolated, low-contrast stray pixels, but keeps intentional highlights such as stars, glints and windows.
- Generates motion from stills: four idle frames (breathing and cloak sway), two-frame grass sway, a seamless mirror-tiled cloud loop, a window-light overlay, and a falling-leaf sprite in the scene's own crimson.
