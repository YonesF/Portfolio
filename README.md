# Yones Feili — Portfolio

A professional portfolio disguised as a dark-fantasy pixel-art adventure.

- **Portfolio Mode** (default): a fast, accessible one-page portfolio — hero, character profile, skill tree, quest log (projects), journey map (experience), arsenal (tools) and the bonfire (contact).
- **Adventure Mode** (optional): a small side-scrolling exploration game. Walk through the kingdom of Feilheim; every building, NPC and milestone opens real portfolio content. It is lazy-loaded and never required.

All pixel art is original and generated from code (`scripts/art/`), except the hero scene: a raster illustration (`art-src/hero/hero-plate.jpg`) animated in WebGL. See [`art-src/hero/README.md`](art-src/hero/README.md).

## Quick start

Requires Node.js 22.23.4 or newer (Astro 7's minimum; developed on Node 24). The art scripts run as TypeScript directly through Node's built-in type stripping.

```bash
npm install
npm run dev        # http://localhost:4321/Portfolio/ — regenerates the pixel art first
npm run build      # production build into dist/client
npm run preview    # serve the production build locally
npm run check      # type-check .astro and .ts files
npm test           # Adventure Mode regression tests (Node's built-in test runner)
npm run art        # regenerate pixel art only
npm run hero-art   # turn the source art in art-src/hero into the hero scene
```

## Deployment

Every push to `redesign-dark-fantasy` builds the site and publishes it to GitHub Pages at <https://yonesf.github.io/Portfolio/>, through `.github/workflows/deploy.yml`.

`npm run build` writes a fully static site to **`dist/client/`**, so any static host works (Cloudflare Pages, Netlify, Vercel, S3…): publish that folder. By default the build targets GitHub Pages: `site` is `https://yonesf.github.io` and `base` is `/Portfolio` (see `astro.config.mjs`). For a custom domain, or any host that serves the site from the root (such as the existing host in `dist/server/index.js`), set both when building:

```bash
SITE_URL=https://your-domain.example BASE_PATH=/ npm run build
```

`SITE_URL` is the origin used for the canonical URL, Open Graph image and sitemap. Paths to pages and files go through `withBase()` in `src/lib/url.ts`, which adds the base path; use it for every new asset or link, or it will break under `/Portfolio`.

## Customising the content

Everything personal lives in typed files under `src/content/`. Components and Adventure Mode both read from them, so you never edit markup to change content.

| File | What it holds |
| --- | --- |
| `profile.ts` | Name, title, intro, bio, contact details, socials, CV path, portrait, objectives |
| `skills.ts` | The skill tree: six branches with skill nodes (no levels or percentages) |
| `projects.ts` | The quest log: projects, screenshots, links, contributions, features |
| `journey.ts` | Experience, education, certifications and milestones (sorted by `sort`) |
| `arsenal.ts` | Technologies shown in the inventory, with icon shape and colour |
| `achievements.ts` | Optional achievements shared by both modes |

Optional fields (`profile.personality`, `profile.philosophy`, `project.challenges`) are hidden on the live site until you fill them in. In `npm run dev` they show a dashed purple placeholder so you can find them.

### Add a project

1. Put a screenshot (WebP, ~800px wide) in `public/assets/`, and optionally a short `.mp4` demo.
2. Add an entry to `src/content/projects.ts`. Wrap paths to files in `public/` in `withBase()` (already imported there) so they resolve under `/Portfolio`:

```ts
{
  id: 'my-project',
  title: 'My Project — Short Subtitle',
  summary: 'One line for the card.',
  year: '2027',
  category: 'Web application',
  tier: 'quest',            // 'main' (featured), 'quest' (card) or 'side' (compact)
  image: { src: withBase('/assets/my-project.webp'), alt: 'What the screenshot shows', width: 800, height: 450 },
  video: withBase('/assets/my-project.mp4'), // optional, loaded only when played
  description: 'What it is and why it matters.',
  contributions: ['What you did'],
  features: ['What it does'],
  challenges: ['A hard problem you solved'], // optional
  tech: ['TypeScript', 'PostGIS'],
  skills: ['web-gis', 'queries'],            // ids from skills.ts (type-checked)
  links: { github: 'https://github.com/…', live: 'https://…' }, // or demo: a frontend-only demo
},
```

It appears in the quest log, the case-study dialog, the skill tree's "used in" lists, the arsenal and on the Guild Hall quest board in Adventure Mode.

### Add a technology to the arsenal

Add an item to `src/content/arsenal.ts`. `icon.shape` is one of the item shapes in `scripts/art/items.ts` (tome, scroll, potion, gem, orb, quill, compass, key, gear, crystal, map, amulet, chalice, tablet) and `icon.ramp` a colour ramp. `match` lists tech tags or skill ids used to find the projects it appears in. The icon is generated on the next `npm run dev` or `npm run build`.

## How it is built

```
art-src/hero/         source art + config for the raster hero scene (see its README)
scripts/
  build-art.ts        art pipeline: paints every PNG, writes src/generated/*
  hero-art.ts         raster pipeline: source art → pixel-art hero layers
  hero/               resampling, OKLab palette, dithering, idle/sway frames, segmentation
  lib/                tiny RGBA pixmap, PNG encoder and decoder (no dependencies)
  art/                palette, parallax scenes, sprites, tiles, items, icons
src/
  content/            typed portfolio data (edit these)
  generated/          art URLs, sprite atlas frames, icon sprite, hero scene data (do not edit)
  styles/             tokens.css (palette, type, pixel unit) + global.css
  components/         layout (header, footer, adventure shell) and sections
  layouts/            Base.astro: the page shell, meta tags and fonts
  lib/                url.ts: withBase() adds the base path to root-relative URLs
  scripts/            Portfolio Mode behaviour: nav, sound, music, achievements, sections, living hero (hero-*.ts)
  game/
    index.ts          lazy entry point (loads the art, starts the game)
    game.ts           world simulation, rendering, interaction
    engine/           loop, input, integer-scaled renderer, particles, physics
    world/            handcrafted areas and entity types
    systems/          DOM UI (HUD, dialogue, panels) and panel content
  pages/              index, 404, robots.txt, sitemap.xml
public/               fonts, generated art, project media, favicons, CV
```

- **Astro** renders everything to static HTML at build time. Portfolio Mode ships one small script (~8 KB gzipped), which then loads the hero animation (~10 KB) unless the visitor prefers reduced motion.
- **Adventure Mode** is a separate chunk (~28 KB gzipped, CSS included) downloaded only when a visitor clicks *Enter Adventure Mode* (or hovers the button). It runs physics at a fixed 60 Hz and interpolates rendering, so 120/144 Hz screens stay smooth.
- **Pixel art** is generated by `scripts/build-art.ts` as indexed PNGs (~66 KB for all 23 images, including the game atlas). Sprites are hand-placed ASCII grids; landscapes, the cathedral, trees and clouds are painted procedurally with ordered dithering from one controlled palette. Interface pieces — the heading ornament, wax seals, masonry texture, map ornaments, guild banners and pins — come from `scripts/art/ui-art.ts`. Run `node scripts/preview-art.ts <folder>` to render the scene and sprites enlarged for review.
- **Hero art** is a raster illustration, `art-src/hero/hero-plate.jpg` (1024×576). `npm run hero-art` keeps it at native resolution and full colour, cuts the grass, tree foliage and the knight's cloak out of it, fills in the background behind them and writes WebP layers and masks to `public/art/hero/`. In the browser, `src/scripts/hero-env.ts` adds wind, falling leaves, embers, bats and flickering window light, and `hero-scene-gl.ts` moves the cut-out parts, the waterfalls and the clouds in WebGL. Both pause when the hero is off screen, and the still image stays as the fallback. The scene scales smoothly to cover the screen. Without source art, the code-painted scene is used.
- **Scaling** uses one CSS variable, `--px` (2/3/4 px per art pixel by breakpoint), so all pixel art outside the hero shares a consistent density. The game canvas uses integer device-pixel scaling.
- **Sound** is synthesised with WebAudio (no audio files). On by default; the mute toggle persists.
- **Tavern music** in the hero is an original tune performed live in the browser (see below); its code is a separate ~3 KB chunk loaded the first time music plays.
- **Fonts** are self-hosted Latin subsets: Jersey 10 (display), Pixel Operator (UI) and Alegreya Sans (body).

## Tavern music

The hero has a **Play tavern music** toggle. *The Lantern & the Crow* is an original 6/8 tune in D minor — plucked lute (Karplus–Strong strings), recorder, drone, frame drum and a crackling hearth — synthesised live with WebAudio in `src/scripts/tavern.ts`.

- Browsers block audio until a visitor interacts, so it never autoplays: it starts when the visitor presses the toggle (or the speaker icon in the header).
- It plays at full volume while the hero is on screen and keeps playing softly (about a third of the volume) as you scroll down, rising again when you return. It pauses in Adventure Mode and in hidden tabs.
- The header speaker mutes everything; the hero toggle mutes just the music. Both choices are remembered.
- To change the tune, edit `VERSE`, `CHORUS`, `VOICING` and `BPM` at the top of `src/scripts/tavern.ts`. Each bar is six eighths: `{ chord: 'Dm', melody: [['A4', 2], ['D5', 1], ['C5', 2], ['A4', 1]] }`.

## Adventure Mode

| Action | Keyboard | Touch |
| --- | --- | --- |
| Walk | A / D or ← / → | ◀ ▶ |
| Jump | Space (W / ↑ when nothing is nearby) | Jump |
| Talk, read, open, enter | E, Enter or ↑ | Act |
| Strike | J or X | Strike |
| Dash (also mid-air; attacks pass through you) | L, C or Shift | Dash |
| Map and fast travel | M (again to close) | Map button |
| Controls | H | ? button |
| Close panel / leave | Esc | ✕ |

| Location | Portfolio content |
| --- | --- |
| The Awakening Grounds | Introduction (Old Wanderer), a hidden secret, a chest with the CV |
| The Hall of Memories | About me, deeds (Expo wins, certifications) |
| The Ancient Library | Skill tree — one tome per branch |
| The Guild Hall | Quest board with every project |
| The Blacksmith | Arsenal of technologies |
| The Forgotten Road | Journey — one milestone per entry |
| The Bonfire | Contact |

Areas are defined in `src/game/world/areas.ts`: terrain as height runs plus a list of entities (NPCs, signs, doors, chests…). Content always comes from `src/content/`.

## Accessibility and performance notes

- Semantic landmarks, one `h1`, skip link, visible focus styles, labelled controls and native `<dialog>` for case studies and achievements (Escape closes them).
- `prefers-reduced-motion` disables decorative animation, parallax and the typewriter effect.
- Offscreen sections and hidden tabs pause their CSS animations; the game loop stops when the tab is hidden or a panel is open.
- Every piece of game content is also in Portfolio Mode.

## Known limitations

- Lighthouse scores, LCP/INP and real frame rates have **not** been measured: the review ran in an embedded browser that throttles animation, and Lighthouse isn't installed. Measured so far: production JS and HTML sizes above, CLS of 0 on page load, and every interaction exercised by script.
- Scroll-driven parallax uses CSS `animation-timeline`, which Chromium supports; other browsers show the same scene without parallax.
- The hero is one flattened image, so its cathedral and ruins share a single depth plane and clouds cannot pass behind the spires. `art-src/hero/ASSET_SPEC.md` lists the separate layers that would change that.
- The contact form has no backend: it opens the visitor's email app with the message filled in (`mailto:`).
- The old hand-written site (root `index.html`, `assets/portfolio.*`, `assets/site.*`, 3D models and videos) is no longer used by the build. It is left in place so nothing is deleted by surprise.
