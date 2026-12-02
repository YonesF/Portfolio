/**
 * Living hero environment runtime.
 *
 * Drives:
 * 1. Shared organic wind field (travelling gusts + multi-octave breeze).
 * 2. Zero-allocation pooled <canvas> particle system (falling crimson leaves
 *    with gust bursts, rising cathedral/bridge embers, moonlit dust motes,
 *    distant circling bats) — zero per-frame DOM creation.
 * 3. Wind-reactive discrete sprite sheets (e.g. knight idle + calm/gust cloak rows).
 * 4. Localized anchored pixel-snapped WebGL foliage renderer (lazy-loaded ONLY
 *    when `kind: 'foliage'` layers are configured).
 * 5. Organic cathedral candlelight modulation + subtle damped desktop pointer parallax.
 *
 * Performance & accessibility guarantees:
 * - Pauses automatically when hero leaves viewport, tab is hidden, or Adventure Mode opens.
 * - Completely skipped under `prefers-reduced-motion: reduce` (keeps clean static fallback).
 * - Scales particle budgets by hardware tier and adapts automatically if frame times spike.
 */
import { art } from '../generated/art.ts';
import { heroArt, type HeroArtLayer } from '../generated/hero-art.ts';
import { sampleWind, smoothNoise1D } from './hero-wind.ts';
import type { FoliageRenderer } from './hero-bend-gl.ts';
import type { LivingSceneRenderer } from './hero-scene-gl.ts';

type PerfTier = 'high' | 'medium' | 'low';

interface LeafParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  srcIdx: number;
  frame: number;
  frameTimer: number;
  swayPhase: number;
  size: number;
  alpha: number;
  active: boolean;
}

interface EmberParticle {
  x: number;
  y: number;
  vy: number;
  age: number;
  life: number;
  srcIdx: number;
  size: number;
  phase: number;
}

interface DustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  alpha: number;
}

interface BatAgent {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  speed: number;
  phase: number;
  flapTimer: number;
  frame: number;
}

interface ControlledSprite {
  layer: HeroArtLayer;
  el: HTMLElement;
  xNorm: number;
  frame: number;
  row: number;
  accum: number;
  baseFps: number;
}

function detectTier(): PerfTier {
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  if (nav.connection?.saveData) return 'low';
  const cores = nav.hardwareConcurrency ?? 4;
  const mem = nav.deviceMemory ?? 4;
  if (cores <= 2 || mem <= 2) return 'low';
  if (cores <= 4 || window.matchMedia('(pointer: coarse)').matches) return 'medium';
  return 'high';
}

function loadSprite(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function initHeroEnvironment(): Promise<void> {
  if (!heroArt || heroArt.mode !== 'native') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const hero = document.querySelector<HTMLElement>('.hero--native');
  const stage = hero?.querySelector<HTMLElement>('.ha-stage');
  const canvas = stage?.querySelector<HTMLCanvasElement>('canvas.ha-particles');
  if (!hero || !stage || !canvas) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const scene = heroArt;
  const W = scene.w;
  const H = scene.h;
  canvas.width = W;
  canvas.height = H;
  ctx.imageSmoothingEnabled = false;

  const basePrefix = (hero.dataset.base ?? '').replace(/\/+$/, '');
  const resolveUrl = (u: string): string => (u.startsWith('http') ? u : `${basePrefix}${u.startsWith('/') ? u : `/${u}`}`);

  // Determine particle scale factor by device capability.
  const tier = detectTier();
  let budgetScale = tier === 'high' ? 1 : tier === 'medium' ? 0.58 : 0.32;

  // Load tiny particle sprites once (leaf + bat).
  const [leafImg, batImg] = await Promise.all([
    scene.leaf ? loadSprite(resolveUrl(scene.leaf.url)) : Promise.resolve(null),
    scene.bats.length ? loadSprite(art.bat.url) : Promise.resolve(null),
  ]);

  // ── Pre-allocated particle pools (zero per-frame allocations) ─────────────
  let rng = 0x51a7c9e3;
  const rand = (): number => {
    rng = (rng + 0x6d2b79f5) >>> 0;
    let t = rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // 1. Sparse, unhurried falling crimson leaves (base emitters + 2 calm gust slots)
  const leafSources = scene.leaves;
  const baseLeafCount = leafSources.reduce((s, e) => s + e.count, 0);
  const burstSlots = scene.particles.gustLeafBurst && leafSources.length ? Math.min(2, Math.max(1, Math.round(baseLeafCount * 0.4))) : 0;
  const leafPool: LeafParticle[] = [];
  const spawnLeaf = (p: LeafParticle, srcIdx: number, prewarm: boolean): void => {
    const src = leafSources[srcIdx];
    p.srcIdx = srcIdx;
    p.x = src.x + rand() * src.w;
    p.y = prewarm ? src.y + rand() * (H - src.y) * 0.85 : src.y - 4 + rand() * 14;
    p.vx = (rand() - 0.35) * 6;
    p.vy = 7.5 + rand() * 6.5;
    p.frame = Math.floor(rand() * 3);
    p.frameTimer = rand() * 0.5;
    p.swayPhase = rand() * Math.PI * 2;
    p.size = rand() < 0.3 ? 1.5 : 1.25;
    p.alpha = 0.56 + rand() * 0.24;
    p.active = true;
  };
  leafSources.forEach((src, sIdx) => {
    for (let i = 0; i < src.count; i++) {
      const p: LeafParticle = { x: 0, y: 0, vx: 0, vy: 0, srcIdx: sIdx, frame: 0, frameTimer: 0, swayPhase: 0, size: 1.25, alpha: 0.7, active: true };
      spawnLeaf(p, sIdx, true);
      leafPool.push(p);
    }
  });
  for (let i = 0; i < burstSlots; i++) {
    leafPool.push({ x: -20, y: -20, vx: 0, vy: 0, srcIdx: i % Math.max(1, leafSources.length), frame: 0, frameTimer: 0, swayPhase: rand() * 6.28, size: 1.25, alpha: 0.7, active: false });
  }

  // 2. Quiet, slow-rising embers near cathedral archway & bridge lanterns
  const emberSources = scene.embers;
  const emberPool: EmberParticle[] = [];
  const spawnEmber = (e: EmberParticle, srcIdx: number, prewarm: boolean): void => {
    const src = emberSources[srcIdx];
    e.srcIdx = srcIdx;
    e.x = src.x + rand() * src.w;
    e.y = src.y + (rand() - 0.5) * 8;
    e.vy = -(5.5 + rand() * 5.5);
    e.life = 6.2 + rand() * 4.5;
    e.age = prewarm ? rand() * e.life : 0;
    if (prewarm) e.y += e.vy * e.age;
    e.size = rand() < 0.28 ? 1.5 : 1;
    e.phase = rand() * Math.PI * 2;
  };
  emberSources.forEach((src, sIdx) => {
    for (let i = 0; i < src.count; i++) {
      const e: EmberParticle = { x: 0, y: 0, vy: 0, age: 0, life: 7, srcIdx: sIdx, size: 1, phase: 0 };
      spawnEmber(e, sIdx, true);
      emberPool.push(e);
    }
  });

  // 3. Faint moonlit night-air dust motes (very slow atmospheric depth)
  const dustPool: DustParticle[] = [];
  for (let i = 0; i < scene.particles.dust; i++) {
    dustPool.push({
      x: rand() * W,
      y: 36 + rand() * (H - 96),
      vx: 1.2 + rand() * 2.2,
      vy: (rand() - 0.5) * 1.4,
      size: 1,
      phase: rand() * Math.PI * 2,
      alpha: 0.1 + rand() * 0.11,
    });
  }

  // 4. Distant, unhurried night bats high around the spires
  const bats: BatAgent[] = scene.bats.map((b, i) => ({
    cx: b.x,
    cy: b.y,
    rx: 32 + i * 14,
    ry: 11 + i * 4,
    speed: 0.11 + i * 0.035,
    phase: i * 2.7 + 0.6,
    flapTimer: i * 0.17,
    frame: i % 3,
  }));

  // ── Wind-reactive discrete sprite sheets (e.g. knight idle + cloak) ───────
  const controlledSprites: ControlledSprite[] = [];
  for (const layer of scene.layers) {
    if (layer.kind !== 'sprite' || layer.frames <= 1) continue;
    if (!layer.windResponse || layer.windResponse === 'none') continue;
    const host = stage.querySelector<HTMLElement>(`[data-hero-layer="${layer.id}"]`);
    const animEl = host?.querySelector<HTMLElement>('.ha-anim');
    if (!host || !animEl) continue;
    host.classList.add('is-wind-sprite');
    controlledSprites.push({
      layer,
      el: animEl,
      xNorm: Math.max(0, Math.min(1, (layer.x + layer.w * 0.5) / W)),
      frame: 0,
      row: 0,
      accum: 0,
      baseFps: layer.frames / Math.max(0.1, layer.period),
    });
  }

  // ── Unified GPU living-artwork renderer (animates original grass, trees, cloak, waterfalls & clouds) ──
  let livingGL: LivingSceneRenderer | null = null;
  const plateHost = stage.querySelector<HTMLElement>('.ha-plate');
  const sceneCanvas = plateHost?.querySelector<HTMLCanvasElement>('canvas.ha-scene-gl');
  if (tier !== 'low' && scene.livingPlate && plateHost && sceneCanvas) {
    void import('./hero-scene-gl.ts')
      .then((m) => m.createLivingSceneRenderer(sceneCanvas, W, H, scene.livingPlate!, scene.wind, resolveUrl))
      .then((r) => {
        if (!r) return;
        livingGL = r;
        livingGL.render(elapsed, 0.016);
        plateHost.classList.add('is-scene-gl');
        hero.dataset.livingGl = 'active';
      })
      .catch(() => {
        // Static untouched plate.webp fallback stays visible cleanly.
      });
  }

  // ── Optional lazy-loaded localized WebGL foliage renderer for external foliage layers ──
  let foliageGL: FoliageRenderer | null = null;
  if (tier !== 'low' && scene.layers.some((l) => l.kind === 'foliage')) {
    void import('./hero-bend-gl.ts')
      .then((m) => m.createFoliageRenderer(stage, W, scene.layers, scene.wind, resolveUrl))
      .then((r) => {
        foliageGL = r;
      })
      .catch(() => {
        // Static HTML foliage fallback remains cleanly visible.
      });
  }

  // ── Subtle damped desktop pointer parallax (only when multiple depths exist) ─
  const hasMultiDepth = scene.layers.some((l) => l.depth > 0.05) || scene.mist;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const maxParallax = hasMultiDepth && finePointer ? scene.pointerParallax : 0;
  let targetPx = 0;
  let targetPy = 0;
  let curPx = 0;
  let curPy = 0;
  if (maxParallax > 0) {
    hero.addEventListener(
      'pointermove',
      (e: PointerEvent) => {
        const rect = hero.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        targetPx = ((e.clientX - rect.left) / rect.width - 0.5) * 2 * maxParallax;
        targetPy = ((e.clientY - rect.top) / rect.height - 0.5) * 2 * (maxParallax * 0.45);
      },
      { passive: true },
    );
    hero.addEventListener(
      'pointerleave',
      () => {
        targetPx = 0;
        targetPy = 0;
      },
      { passive: true },
    );
  }

  // Switch off CSS-only fallback particles now that the live wind-driven canvas is ready.
  hero.classList.add('is-env-live');

  // ── Pause / resume lifecycle & 60 FPS loop with adaptive degradation ──────
  let visible = true;
  // Adventure Mode may already be open (a #adventure link opens it before this module loads).
  let adventureOpen = document.documentElement.classList.contains('is-adventure');
  let rafId = 0;
  let lastTs = 0;
  let elapsed = 0;
  let burstCooldown = 0;
  let slowFrames = 0;

  const canRun = (): boolean => visible && !document.hidden && !adventureOpen;

  const lightsEls = [...stage.querySelectorAll<HTMLElement>('.ha-lights img')];

  const tick = (ts: number): void => {
    rafId = 0;
    if (!canRun()) return;

    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    elapsed += dt;

    // Adaptive performance guard: scale down particles if sustained frame times exceed ~26ms.
    if (dt > 0.026) {
      slowFrames++;
      if (slowFrames > 90 && budgetScale > 0.32) {
        budgetScale = Math.max(0.32, budgetScale * 0.72);
        slowFrames = 0;
      }
    } else if (slowFrames > 0) {
      slowFrames--;
    }

    // 1. Update damped pointer parallax CSS variables (slow, grounded depth).
    if (maxParallax > 0) {
      const ease = 1 - Math.exp(-dt * 2.6);
      curPx += (targetPx - curPx) * ease;
      curPy += (targetPy - curPy) * ease;
      if (Math.abs(curPx) > 0.015 || Math.abs(curPy) > 0.015) {
        stage.style.setProperty('--mx-par', `${curPx.toFixed(2)}px`);
        stage.style.setProperty('--my-par', `${curPy.toFixed(2)}px`);
      }
    }

    // 2. Warm irregular cathedral candlelight halo breathing (complements per-window WebGL flicker).
    if (lightsEls.length) {
      const cSlow = smoothNoise1D(elapsed * 0.62 + 7.2);
      const cWarm = smoothNoise1D(elapsed * 2.15 + 29.4);
      const cDraft = smoothNoise1D(elapsed * 5.2 + 61.8);
      const wCathedral = sampleWind(0.68, elapsed, scene.wind, 0.7, 0.45, 5.1);
      const op = Math.max(0.18, Math.min(0.62, 0.36 + 0.11 * cSlow + 0.09 * cWarm + 0.05 * cDraft + 0.05 * wCathedral.gust)).toFixed(3);
      for (const el of lightsEls) el.style.opacity = op;
    }

    // 3. Unified GPU living artwork (clouds, 5 waterfalls, anchored grass, trees, knight cloak).
    if (livingGL) livingGL.render(elapsed, dt);

    // 3b. Localized anchored WebGL renderer for externally supplied foliage layers.
    if (foliageGL) foliageGL.render(elapsed);

    // 4. Wind-reactive discrete sprite sheets (e.g. knight idle & gust cloak row).
    for (const sp of controlledSprites) {
      const wSample = sampleWind(sp.xNorm, elapsed, scene.wind, 0.9, 0.48, 3.3);
      const rateMult = sp.layer.windResponse === 'rate' ? 0.9 + wSample.gust * 0.35 : 0.94 + wSample.gust * 0.2;
      sp.accum += dt * sp.baseFps * rateMult;
      if (sp.accum >= 1) {
        const step = Math.floor(sp.accum);
        sp.accum -= step;
        const prevFrame = sp.frame;
        const prevRow = sp.row;
        sp.frame = (sp.frame + step) % sp.layer.frames;

        if (sp.layer.windResponse === 'row' && sp.layer.rows >= 2) {
          const thresh = sp.layer.gustThreshold ?? 0.55;
          if (sp.row === 0 && wSample.gust >= thresh) sp.row = 1;
          else if (sp.row === 1 && wSample.gust <= Math.max(0.15, thresh - 0.16)) sp.row = 0;
        }
        if (sp.frame !== prevFrame || sp.row !== prevRow) {
          sp.el.style.backgroundPosition = `calc(${sp.frame} * var(--w) * var(--hp) * -1) calc(${sp.row} * var(--h) * var(--hp) * -1)`;
        }
      }
    }

    // 5. Render sparse, calm pooled particles onto the single scene-resolution canvas.
    ctx.clearRect(0, 0, W, H);

    // 5a. Faint moonlit atmospheric dust motes
    const activeDust = Math.round(dustPool.length * budgetScale);
    for (let i = 0; i < activeDust; i++) {
      const d = dustPool[i];
      const wSample = sampleWind(d.x / W, elapsed, scene.wind, 0.2, 0.5, i * 1.3);
      d.x += (d.vx + wSample.force * 6.5) * dt;
      d.y += (d.vy + Math.sin(elapsed * 0.45 + d.phase) * 1.1) * dt;
      if (d.x > W + 4) d.x = -4;
      if (d.x < -4) d.x = W + 4;
      if (d.y < 16) d.y = H - 64;
      if (d.y > H - 40) d.y = 24;

      const twinkle = 0.62 + 0.38 * Math.sin(elapsed * 0.75 + d.phase);
      ctx.globalAlpha = d.alpha * twinkle;
      ctx.fillStyle = '#cfdcf0';
      ctx.fillRect(Math.round(d.x), Math.round(d.y), d.size, d.size);
    }

    // 5b. Distant quiet bats near the gothic cathedral spires
    if (batImg && bats.length) {
      ctx.globalAlpha = 0.42;
      for (const b of bats) {
        const a = elapsed * b.speed + b.phase;
        const bx = b.cx + Math.cos(a) * b.rx;
        const by = b.cy + Math.sin(a * 1.65) * b.ry * 0.6;
        b.flapTimer += dt;
        if (b.flapTimer >= 0.22) {
          b.flapTimer -= 0.22;
          b.frame = (b.frame + 1) % 3;
        }
        ctx.drawImage(batImg, b.frame * 9, 0, 9, 5, Math.round(bx), Math.round(by), 9, 5);
      }
    }

    // 5c. Sparse, gently drifting crimson leaves + occasional gust leaf release
    if (leafImg && leafPool.length) {
      burstCooldown = Math.max(0, burstCooldown - dt);
      if (burstSlots > 0 && burstCooldown <= 0 && leafSources.length) {
        const canopyWind = sampleWind(0.18, elapsed, scene.wind, 0.3, 0.35, 13.7);
        if (canopyWind.gust > 0.58) {
          for (let i = baseLeafCount; i < leafPool.length; i++) {
            if (!leafPool[i].active) {
              spawnLeaf(leafPool[i], Math.floor(rand() * leafSources.length), false);
              burstCooldown = 4.5 + rand() * 4.5;
              break;
            }
          }
        }
      }

      const maxBaseLeaves = Math.max(1, Math.round(baseLeafCount * budgetScale));
      for (let i = 0; i < leafPool.length; i++) {
        if (i < baseLeafCount && i >= maxBaseLeaves) continue;
        const p = leafPool[i];
        if (!p.active) continue;

        const wSample = sampleWind(Math.max(0, Math.min(1, p.x / W)), elapsed, scene.wind, 0.25, 0.3, i * 2.1);
        const flutterX = Math.sin(elapsed * 1.15 + p.swayPhase) * 6.5 + wSample.drift * 7;
        const windX = wSample.force * 24;
        p.x += (p.vx * 0.25 + windX + flutterX) * dt;
        p.y += (p.vy * (0.96 - wSample.gust * 0.16) + Math.cos(elapsed * 0.95 + p.swayPhase) * 1.8) * dt;

        p.frameTimer += dt * (0.8 + wSample.gust * 0.45);
        if (p.frameTimer >= 0.52) {
          p.frameTimer -= 0.52;
          p.frame = (p.frame + 1) % 3;
        }

        if (p.y > H + 8 || p.x > W + 24 || p.x < -24) {
          if (i >= baseLeafCount) {
            p.active = false;
            continue;
          }
          spawnLeaf(p, p.srcIdx, false);
          continue;
        }

        const fadeIn = Math.min(1, Math.max(0, (p.y - leafSources[p.srcIdx].y) / 36));
        const fadeOut = Math.min(1, Math.max(0, (H - p.y) / 56));
        ctx.globalAlpha = p.alpha * fadeIn * fadeOut;
        const drawSz = Math.round(3 * p.size);
        ctx.drawImage(leafImg, p.frame * 3, 0, 3, 3, Math.round(p.x), Math.round(p.y), drawSz, drawSz);
      }
    }

    // 5d. Quiet slow-rising embers near cathedral archway & bridge lanterns
    const activeEmbers = Math.max(1, Math.round(emberPool.length * budgetScale));
    for (let i = 0; i < Math.min(activeEmbers, emberPool.length); i++) {
      const e = emberPool[i];
      e.age += dt;
      if (e.age >= e.life) {
        spawnEmber(e, e.srcIdx, false);
        continue;
      }
      const wSample = sampleWind(Math.max(0, Math.min(1, e.x / W)), elapsed, scene.wind, 0.3, 0.35, i * 3.1);
      e.x += (wSample.force * 11 + Math.sin(elapsed * 1.2 + e.phase) * 3.2 + wSample.drift * 4) * dt;
      e.y += e.vy * dt;

      const u = e.age / e.life;
      const env = u < 0.2 ? u / 0.2 : u > 0.72 ? (1 - u) / 0.28 : 1;
      const rx = Math.round(e.x);
      const ry = Math.round(e.y);

      ctx.globalAlpha = env * 0.2;
      ctx.fillStyle = '#e89b48';
      ctx.fillRect(rx - 1, ry - 1, e.size + 2, e.size + 2);
      ctx.globalAlpha = env * 0.72;
      ctx.fillStyle = '#ffdfa0';
      ctx.fillRect(rx, ry, e.size, e.size);
    }

    ctx.globalAlpha = 1;
    rafId = requestAnimationFrame(tick);
  };

  const syncLoop = (): void => {
    if (canRun() && !rafId) {
      lastTs = 0;
      rafId = requestAnimationFrame(tick);
    } else if (!canRun() && rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      syncLoop();
    },
    { rootMargin: '80px 0px' },
  ).observe(hero);

  document.addEventListener('visibilitychange', syncLoop);
  document.addEventListener('yf:adventure', (e) => {
    adventureOpen = Boolean((e as CustomEvent<boolean>).detail);
    syncLoop();
  });

  syncLoop();
}
