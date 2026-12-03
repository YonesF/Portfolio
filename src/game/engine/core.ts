/**
 * Engine core: fixed-step loop, input, integer-scaled renderer and a pooled
 * particle system. Everything is torn down through one AbortSignal.
 */

// ── Loop ──────────────────────────────────────────────────────────────────
export class Loop {
  private raf = 0;
  private last = 0;
  private acc = 0;
  private running = false;
  readonly step = 1 / 60;
  /** Rolling CPU timings in ms (moving averages) plus the worst frame, for performance checks. */
  readonly perf = { frame: 16.7, update: 0, render: 0, worst: 0 };
  private update: (dt: number) => void;
  private render: (alpha: number) => void;

  constructor(update: (dt: number) => void, render: (alpha: number) => void) {
    this.update = update;
    this.render = render;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.acc = 0;
    const tick = (now: number) => {
      if (!this.running) return;
      // Clamp long frames (tab switches, breakpoints) to avoid a spiral.
      const interval = now - this.last;
      this.acc += Math.min(0.1, interval / 1000);
      this.last = now;
      const t0 = performance.now();
      let steps = 0;
      while (this.acc >= this.step && steps < 5) {
        this.update(this.step);
        this.acc -= this.step;
        steps++;
      }
      const t1 = performance.now();
      // Interpolate between physics steps so 120/144 Hz screens stay smooth.
      this.render(this.acc / this.step);
      const t2 = performance.now();
      const p = this.perf;
      p.frame += (interval - p.frame) * 0.05;
      p.update += (t1 - t0 - p.update) * 0.05;
      p.render += (t2 - t1 - p.render) * 0.05;
      p.worst = Math.max(p.worst, t2 - t0);
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  get isRunning(): boolean {
    return this.running;
  }
}

// ── Input ─────────────────────────────────────────────────────────────────
export type Action = 'left' | 'right' | 'up' | 'down' | 'jump' | 'interact' | 'attack' | 'dash' | 'map' | 'help' | 'back';

const KEYS: Record<string, Action> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  Space: 'jump',
  KeyZ: 'jump',
  KeyK: 'jump',
  KeyE: 'interact',
  Enter: 'interact',
  KeyJ: 'attack',
  KeyX: 'attack',
  KeyL: 'dash',
  KeyC: 'dash',
  ShiftLeft: 'dash',
  ShiftRight: 'dash',
  KeyM: 'map',
  KeyH: 'help',
  Escape: 'back',
};

export class Input {
  private down = new Set<Action>();
  private pressed = new Set<Action>();
  /** Set while a DOM panel owns the keyboard. */
  uiCapture = false;
  onAction: ((a: Action) => void) | null = null;

  constructor(signal: AbortSignal) {
    window.addEventListener(
      'keydown',
      (e) => {
        const a = KEYS[e.code] ?? (e.key === 'Escape' ? 'back' : undefined);
        if (!a) return;
        // The site's loading curtain owns the keyboard until it is gone (Esc skips it).
        if (document.getElementById('duel-loader')) return;
        const target = e.target instanceof Element ? e.target : null;
        const typing = target?.closest('input, textarea, [contenteditable="true"]');
        if (typing && a !== 'back') return;
        if (this.uiCapture) {
          // Panels handle their own keys; we only forward the meta actions.
          if (a === 'back' || a === 'map' || a === 'help' || ((a === 'interact' || a === 'jump') && !target?.closest('button, a'))) {
            e.preventDefault();
            this.onAction?.(a);
          }
          return;
        }
        e.preventDefault();
        if (!e.repeat) this.pressed.add(a);
        this.down.add(a);
        this.onAction?.(a);
      },
      { signal },
    );
    window.addEventListener(
      'keyup',
      (e) => {
        const a = KEYS[e.code];
        if (a) this.down.delete(a);
      },
      { signal },
    );
    window.addEventListener('blur', () => this.clear(), { signal });
  }

  /** Binds an on-screen button to an action (multi-touch safe). */
  bindButton(el: HTMLElement, a: Action, signal: AbortSignal): void {
    const press = (e: PointerEvent) => {
      e.preventDefault();
      el.classList.add('is-down');
      this.down.add(a);
      this.pressed.add(a);
      this.onAction?.(a);
      // Capture keeps the press alive if the thumb drifts off the button; it can throw
      // when the pointer is already gone, which must never cost the press itself.
      try {
        el.setPointerCapture?.(e.pointerId);
      } catch {
        /* the press still counts */
      }
    };
    const release = () => {
      el.classList.remove('is-down');
      this.down.delete(a);
    };
    el.addEventListener('pointerdown', press, { signal });
    el.addEventListener('pointerup', release, { signal });
    el.addEventListener('pointercancel', release, { signal });
    el.addEventListener('lostpointercapture', release, { signal });
    el.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
  }

  isDown(a: Action): boolean {
    return this.down.has(a);
  }
  wasPressed(a: Action): boolean {
    return this.pressed.has(a);
  }
  consume(a: Action): void {
    this.pressed.delete(a);
  }
  endFrame(): void {
    this.pressed.clear();
  }
  clear(): void {
    this.down.clear();
    this.pressed.clear();
  }
}

// ── Renderer ──────────────────────────────────────────────────────────────
export type Frame = readonly [number, number, number, number];

export class Renderer {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  w = 384;
  h = 216;
  scale = 1;
  private atlas: HTMLImageElement;
  private frames: Record<string, Frame>;
  private auxAtlas: HTMLImageElement | null = null;
  private auxFrames: Record<string, Frame> | null = null;
  private auxTints = new Map<string, HTMLCanvasElement>();

  constructor(host: HTMLElement, atlas: HTMLImageElement, frames: Record<string, Frame>) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'g-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    host.append(this.canvas);
    const ctx = this.canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D is not available');
    this.ctx = ctx;
    this.atlas = atlas;
    this.frames = frames;
  }

  /** Attaches a secondary lazy-loaded realm atlas (e.g. Aurelheim). */
  setSecondaryAtlas(atlas: HTMLImageElement | null, frames: Record<string, Frame> | null): void {
    if (this.auxAtlas === atlas && this.auxFrames === frames) return;
    this.auxAtlas = atlas;
    this.auxFrames = frames;
    this.auxTints.clear();
  }

  /**
   * Integer device-pixel scaling so every art pixel is the same size. `maxH` is the
   * world's height: a taller view would only show empty space above the vault.
   */
  resize(cssW: number, cssH: number, portrait: boolean, maxH = Infinity): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const devW = Math.max(1, Math.floor(cssW * dpr));
    const devH = Math.max(1, Math.floor(cssH * dpr));
    const targetH = portrait ? 230 : 216;
    const minW = 184;
    const s = Math.max(1, Math.min(Math.round(devH / targetH), Math.floor(devW / minW)));
    this.scale = s;
    this.w = Math.min(560, Math.floor(devW / s));
    this.h = Math.min(maxH, portrait ? 300 : 270, Math.floor(devH / s));
    this.canvas.width = this.w;
    this.canvas.height = this.h;
    this.canvas.style.width = `${(this.w * s) / dpr}px`;
    this.canvas.style.height = `${(this.h * s) / dpr}px`;
    this.ctx.imageSmoothingEnabled = false;
  }

  has(key: string): boolean {
    return key in this.frames || Boolean(this.auxFrames && key in this.auxFrames);
  }

  size(key: string): Frame {
    return this.frames[key] ?? this.auxFrames?.[key] ?? [0, 0, 0, 0];
  }

  private lookup(key: string): { f: Frame; aux: boolean } | null {
    if (key in this.frames) return { f: this.frames[key], aux: false };
    if (this.auxFrames && key in this.auxFrames) return { f: this.auxFrames[key], aux: true };
    return null;
  }

  /**
   * Draws a frame with its top-left at (x, y), rounded to whole pixels.
   * `tint` paints the frame's silhouette in one flat colour (hit flashes, afterimages).
   */
  draw(key: string, x: number, y: number, flip = false, alpha = 1, tint?: string): void {
    const found = this.lookup(key);
    if (!found) return;
    const { f, aux } = found;
    const ctx = this.ctx;
    const src = tint ? this.tinted(tint, aux) : aux ? this.auxAtlas! : this.atlas;
    const dx = Math.round(x);
    const dy = Math.round(y);
    if (alpha !== 1) ctx.globalAlpha = alpha;
    if (flip) {
      ctx.save();
      ctx.translate(dx + f[2], dy);
      ctx.scale(-1, 1);
      ctx.drawImage(src, f[0], f[1], f[2], f[3], 0, 0, f[2], f[3]);
      ctx.restore();
    } else ctx.drawImage(src, f[0], f[1], f[2], f[3], dx, dy, f[2], f[3]);
    if (alpha !== 1) ctx.globalAlpha = 1;
  }

  /** Draws a frame anchored at its bottom-centre (feet). */
  drawFeet(key: string, x: number, y: number, flip = false, alpha = 1, tint?: string): void {
    const found = this.lookup(key);
    if (!found) return;
    this.draw(key, x - found.f[2] / 2, y - found.f[3], flip, alpha, tint);
  }

  private tints = new Map<string, HTMLCanvasElement>();

  /** The whole atlas recoloured to one colour, built once per colour on first use. */
  private tinted(color: string, aux = false): HTMLCanvasElement {
    const map = aux ? this.auxTints : this.tints;
    const base = aux ? this.auxAtlas! : this.atlas;
    let c = map.get(color);
    if (!c) {
      c = document.createElement('canvas');
      c.width = base.naturalWidth || base.width;
      c.height = base.naturalHeight || base.height;
      const g = c.getContext('2d')!;
      g.drawImage(base, 0, 0);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = color;
      g.fillRect(0, 0, c.width, c.height);
      map.set(color, c);
    }
    return c;
  }

  /** Warms the tint caches up front so the first hit of a fight does not stall. */
  prepareTints(colors: string[], aux = false): void {
    if (aux && !this.auxAtlas) return;
    for (const c of colors) this.tinted(c, aux);
  }

  glow(key: string, cx: number, cy: number, alpha: number): void {
    const found = this.lookup(key);
    if (!found) return;
    const { f, aux } = found;
    const ctx = this.ctx;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.drawImage(aux ? this.auxAtlas! : this.atlas, f[0], f[1], f[2], f[3], Math.round(cx - f[2] / 2), Math.round(cy - f[3] / 2), f[2], f[3]);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}

// ── Particles ─────────────────────────────────────────────────────────────
export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
  /** 0 ember (rises), 1 dust (falls), 2 firefly (wanders, blinks), 3 spark (drags to a stop), 4 debris (heavy, falls) */
  kind: 0 | 1 | 2 | 3 | 4;
}

export class Particles {
  private pool: Particle[] = [];
  private alive = 0;
  readonly cap: number;

  constructor(cap: number) {
    this.cap = cap;
    for (let i = 0; i < cap; i++) this.pool.push({ x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, color: '#fff', size: 1, kind: 0 });
  }

  emit(x: number, y: number, vx: number, vy: number, life: number, color: string, size = 1, kind: Particle['kind'] = 0): void {
    if (this.alive >= this.cap) return;
    const p = this.pool[this.alive++];
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.life = life;
    p.max = life;
    p.color = color;
    p.size = size;
    p.kind = kind;
  }

  update(dt: number, t: number): void {
    for (let i = 0; i < this.alive; i++) {
      const p = this.pool[i];
      p.life -= dt;
      if (p.life <= 0) {
        // Swap-remove keeps the live set packed at the front of the pool.
        this.alive--;
        const last = this.pool[this.alive];
        this.pool[this.alive] = p;
        this.pool[i] = last;
        i--;
        continue;
      }
      if (p.kind === 0) {
        p.vx += Math.sin(t * 3 + p.y * 0.1) * 6 * dt;
      } else if (p.kind === 1) {
        p.vy += 220 * dt;
      } else if (p.kind === 3) {
        const drag = Math.max(0, 1 - 7 * dt);
        p.vx *= drag;
        p.vy *= drag;
      } else if (p.kind === 4) {
        p.vy += 560 * dt;
      } else {
        p.vx += (Math.sin(t * 1.3 + p.x) * 8 - p.vx) * dt;
        p.vy += (Math.cos(t * 1.1 + p.y) * 6 - p.vy) * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  draw(ctx: CanvasRenderingContext2D, camX: number, camY: number, t: number): void {
    for (let i = 0; i < this.alive; i++) {
      const p = this.pool[i];
      const k = p.life / p.max;
      let a = p.kind === 2 ? (Math.sin(t * 4 + p.x * 0.7) * 0.5 + 0.5) * Math.min(1, k * 3) : p.kind === 3 ? k : Math.min(1, k * 2);
      if (a <= 0.02) continue;
      if (p.kind === 0) a *= 0.95;
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x - camX), Math.round(p.y - camY), p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  count(): number {
    return this.alive;
  }
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
    img.src = src;
  });
}
