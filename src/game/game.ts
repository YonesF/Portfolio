/** Adventure Mode: world simulation, rendering and interaction. */
import { Loop, Input, Renderer, Particles, type Action } from './engine/core.ts';
import { moveBody, Cell, PHYS, type Body, type TileMap } from './engine/physics.ts';
import { buildWorld, T } from './world/areas.ts';
import type { AreaDef, AreaId, EntityDef, PanelRequest } from './world/types.ts';
import { GameUI } from './systems/ui.ts';
import { renderPanel, renderMap, renderHelp, itemDetail } from './systems/panels.ts';
import { sfx, wantAmbient } from '../scripts/sound.ts';
import { unlock } from '../scripts/achievements.ts';
import { store } from '../scripts/storage.ts';
import { FRAMES } from '../generated/atlas.ts';

interface Ent extends EntityDef {
  w: number;
  h: number;
  phase: number;
  opened: boolean;
  read: boolean;
  seen: boolean;
  openT: number;
}

interface Images {
  atlas: HTMLImageElement;
  sky: HTMLImageElement;
  far: HTMLImageElement;
  lights: HTMLImageElement;
  mid: HTMLImageElement;
  fog: HTMLImageElement;
}

const INTERACTIVE = new Set(['npc', 'sign', 'door', 'chest', 'bonfire', 'milestone', 'lectern', 'board', 'pedestal', 'portrait', 'crow', 'wisp']);
const SKY_TOP = '#0a0b11';

export interface GameOptions {
  onExit: () => void;
}

export class Game {
  private ui: GameUI;
  private input: Input;
  private r: Renderer;
  private loop: Loop;
  private fx: Particles;
  private world = buildWorld();
  private area!: AreaDef;
  private map!: TileMap;
  private ents: Ent[] = [];
  private player: Body = { x: 0, y: 0, w: 10, h: 22, vx: 0, vy: 0, grounded: false };
  private facing = 1;
  /** State at the previous physics step, for render interpolation. */
  private prev = { x: 0, y: 0, cam: 0 };
  private look = 24;
  private ceilGrad: CanvasGradient | null = null;
  private ceilGradY = Number.NaN;
  private anim = { name: 'idle', frame: 0, t: 0 };
  private coyote = 0;
  private buffer = 0;
  private sitting = false;
  private cam = { x: 0, y: 0 };
  private time = 0;
  private near: Ent | null = null;
  private fade = { a: 1, dir: -1, then: null as null | (() => void) };
  private illusoryFound = false;
  private save: { chests: string[]; read: string[] };
  private readBranches = new Set<string>();
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private ac = new AbortController();
  private img: Images;
  private opts: GameOptions;
  private resizeObs: ResizeObserver;
  private vignette: HTMLCanvasElement | null = null;

  constructor(stage: HTMLElement, img: Images, opts: GameOptions) {
    this.img = img;
    this.opts = opts;
    const signal = this.ac.signal;
    this.input = new Input(signal);
    this.ui = new GameUI(stage, this.input, signal, {
      exit: () => this.exit(),
      map: () => this.openMap(),
      help: () => this.openHelp(),
    });
    this.r = new Renderer(this.ui.viewport, img.atlas, FRAMES);
    const lowEnd = (navigator.hardwareConcurrency ?? 8) <= 4 || this.reduced;
    this.fx = new Particles(lowEnd ? 90 : 220);
    this.save = store.json('adventure', { chests: [] as string[], read: [] as string[] });
    this.loop = new Loop((dt) => this.update(dt), (alpha) => this.render(alpha));
    this.input.onAction = (a) => this.onAction(a);

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(this.ui.viewport);
    window.addEventListener('keydown', (e) => this.ui.trapFocus(e), { signal });
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) this.loop.stop();
        else if (!this.ui.panelOpen) this.loop.start();
        this.input.clear();
      },
      { signal },
    );
    this.ui.root.addEventListener('click', (e) => this.onPanelClick(e), { signal });
  }

  start(): void {
    this.resize();
    this.enter('kingdom', 'start', false);
    this.ui.showTitle('The Awakening Grounds', 'Home');
    this.loop.start();
    wantAmbient(true);
  }

  destroy(): void {
    this.loop.stop();
    this.ac.abort();
    this.resizeObs.disconnect();
    wantAmbient(false);
    this.r.canvas.width = 0;
    this.r.canvas.height = 0;
    this.ui.root.remove();
  }

  private exit(): void {
    this.opts.onExit();
  }

  // ── Setup ────────────────────────────────────────────────────────────
  private resize(): void {
    const vp = this.ui.viewport;
    const portrait = vp.clientHeight > vp.clientWidth * 1.15;
    const h = this.ui.isTouch && portrait ? vp.clientHeight * 0.66 : vp.clientHeight;
    this.r.resize(vp.clientWidth, h, portrait);
    this.vignette = null;
    this.render();
  }

  private enter(id: AreaId, spawn: string, transition = true): void {
    const go = () => {
      this.area = this.world[id];
      const tiles = this.area.tiles;
      this.map = {
        cols: this.area.cols,
        rows: this.area.rows,
        size: T,
        cell: (c, r) => {
          const ch = tiles[r]?.[c];
          return ch === '#' || ch === 'B' || ch === 'F' ? Cell.Solid : ch === '=' ? Cell.OneWay : Cell.Air;
        },
      };
      this.ents = this.area.entities.map((d) => {
        const key = this.frameKey(d, 0);
        const f = FRAMES[key] ?? [0, 0, 16, 16];
        return {
          ...d,
          w: f[2],
          h: f[3],
          phase: Math.random() * 10,
          opened: Boolean(d.id && this.save.chests.includes(d.id)),
          read: Boolean(d.id && this.save.read.includes(d.id)),
          seen: false,
          openT: 0,
        };
      });
      const x = this.area.spawns[spawn] ?? this.area.spawns.start ?? this.area.spawns.entry ?? 48;
      this.player.x = x - this.player.w / 2;
      this.player.y = this.groundBelow(x) - this.player.h;
      this.player.vx = 0;
      this.player.vy = 0;
      this.sitting = false;
      this.cam.x = this.clampCam(this.player.x - this.r.w / 2);
      this.prev = { x: this.player.x, y: this.player.y, cam: this.cam.x };
      this.look = this.facing * 24;
      this.ceilGrad = null;
      this.ui.setArea(this.area.name);
      this.ui.setMinimap(this.area.outdoor, this.area.landmarks, this.area.cols * T);
      if (transition && !this.area.outdoor) this.ui.showTitle(this.area.name, this.area.subtitle);
    };
    if (!transition) {
      go();
      this.fade = { a: 1, dir: -1, then: null };
      return;
    }
    sfx('door');
    this.fade = { a: 0, dir: 1, then: go };
  }

  /** Top of the first floor beneath open air (skips ceilings). */
  private groundBelow(x: number): number {
    const col = Math.floor(x / T);
    for (let r = 1; r < this.map.rows; r++)
      if (this.map.cell(col, r) === Cell.Solid && this.map.cell(col, r - 1) !== Cell.Solid) return r * T;
    return this.map.rows * T;
  }

  private frameKey(e: EntityDef, frame: number): string {
    switch (e.kind) {
      case 'bonfire':
        return `fire.${frame % 8}`;
      case 'torch':
        return `torch.${frame % 4}`;
      case 'lamp':
        return 'prop.lamppost.0';
      case 'chest':
        return `chest.${frame}`;
      case 'facade':
        return e.sprite!;
      default: {
        if (!e.sprite) return '';
        const k = `${e.sprite}.${frame}`;
        return k in FRAMES ? k : `${e.sprite}.0`;
      }
    }
  }

  // ── Input & interaction ──────────────────────────────────────────────
  private onAction(a: Action): void {
    if (this.ui.panelOpen) {
      if (a === 'back') this.ui.closePanel();
      else if (a === 'map') this.openMap();
      else if (a === 'help') this.openHelp();
      return;
    }
    if (this.ui.busy) {
      if (a === 'back') this.ui.endDialogue();
      else if (a === 'interact' || a === 'jump' || a === 'up') this.ui.advance();
      this.input.consume(a);
      return;
    }
    if (a === 'back') this.exit();
    else if (a === 'map') this.openMap();
    else if (a === 'help') this.openHelp();
  }

  private interact(e: Ent): void {
    this.player.vx = 0;
    switch (e.kind) {
      case 'door':
        if (e.to) this.enter(e.to.area, e.to.spawn);
        return;
      case 'chest':
        if (!e.opened) {
          e.opened = true;
          e.openT = 0;
          if (e.id) this.persist('chests', e.id);
          sfx('chest');
          unlock('treasure');
          for (let i = 0; i < 18; i++)
            this.fx.emit(e.x + (Math.random() - 0.5) * 10, e.y - 10, (Math.random() - 0.5) * 50, -40 - Math.random() * 60, 0.9, i % 2 ? '#f6b462' : '#e3c891', 1, 0);
          const where = this.area.id;
          window.setTimeout(() => {
            if (e.panel && this.area.id === where && !this.ui.busy) this.openContent(e.panel);
          }, 420);
        } else if (e.panel) this.openContent(e.panel);
        return;
      case 'bonfire':
        this.sitting = true;
        this.facing = this.player.x + this.player.w / 2 < e.x ? 1 : -1;
        sfx('fire');
        unlock('kindled');
        if (e.panel) this.openContent(e.panel, () => (this.sitting = false));
        return;
      case 'milestone':
        if (!e.read && e.id) {
          e.read = true;
          this.persist('read', e.id);
        }
        sfx('select');
        if (e.panel) this.openContent(e.panel);
        return;
      case 'lectern':
        if (e.id) {
          this.readBranches.add(e.id);
          if (this.readBranches.size >= 3) unlock('scholar');
        }
        if (e.panel) this.openContent(e.panel);
        return;
      case 'board':
        unlock('questgiver');
        if (e.panel) this.openContent(e.panel);
        return;
      default:
        if (e.kind === 'npc') this.facing = this.player.x < e.x ? 1 : -1;
        if (e.lines?.length) {
          sfx('blip');
          this.ui.say(e.name ?? '', e.lines, () => {
            if (e.panel) {
              if (e.panel.kind === 'arsenal') unlock('quartermaster');
              this.openContent(e.panel);
            }
          });
        } else if (e.panel) this.openContent(e.panel);
    }
  }

  private persist(key: 'chests' | 'read', id: string): void {
    if (!this.save[key].includes(id)) this.save[key].push(id);
    store.set('adventure', JSON.stringify(this.save));
  }

  private openContent(req: PanelRequest, onClose?: () => void): void {
    this.loop.stop();
    this.input.uiCapture = true;
    this.input.clear();
    this.ui.openPanel(renderPanel(req), () => this.resume(onClose));
  }

  private resume(onClose?: () => void): void {
    onClose?.();
    this.input.uiCapture = false;
    this.input.clear();
    if (!document.hidden) this.loop.start();
  }

  private openMap(): void {
    if (this.ui.panelOpen) this.ui.closePanel();
    if (this.ui.busy) this.ui.endDialogue();
    const k = this.world.kingdom;
    const marks = [
      { label: 'Awakening Grounds', spawn: 'start' },
      { label: 'Blacksmith · Tools', spawn: 'smith' },
      { label: 'Forgotten Road · Experience', spawn: 'road' },
      { label: 'Bonfire · Contact', spawn: 'bonfire' },
    ].filter((m) => m.spawn in k.spawns);
    const rooms = [
      { label: 'Hall of Memories · About', area: 'hall' },
      { label: 'Ancient Library · Skills', area: 'library' },
      { label: 'Guild Hall · Projects', area: 'guild' },
    ];
    this.loop.stop();
    this.input.uiCapture = true;
    this.ui.openPanel(renderMap(marks, rooms), () => this.resume());
  }

  private openHelp(): void {
    if (this.ui.panelOpen) this.ui.closePanel();
    this.loop.stop();
    this.input.uiCapture = true;
    this.ui.openPanel(renderHelp(this.ui.isTouch), () => this.resume());
  }

  private onPanelClick(e: MouseEvent): void {
    const t = e.target as HTMLElement;
    const travel = t.closest<HTMLElement>('[data-travel]');
    if (travel?.dataset.travel) {
      const [area, spawn] = travel.dataset.travel.split(':') as [AreaId, string];
      this.ui.closePanel();
      this.enter(area, spawn);
      return;
    }
    if (t.closest('[data-exit]')) {
      this.exit();
      return;
    }
    const quest = t.closest<HTMLElement>('[data-quest]');
    if (quest?.dataset.quest) {
      const id = quest.dataset.quest;
      this.ui.closePanel();
      this.openContent({ kind: 'quests', focus: id });
      window.setTimeout(() => this.ui.root.querySelector(`[data-quest-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'start' }), 60);
      return;
    }
    const item = t.closest<HTMLElement>('.g-slot');
    if (item?.dataset.item) {
      item.closest('.g-slots')?.querySelectorAll('.g-slot').forEach((s) => s.setAttribute('aria-pressed', String(s === item)));
      const inspect = this.ui.root.querySelector<HTMLElement>('[data-inspect]');
      if (inspect) inspect.innerHTML = itemDetail(item.dataset.item);
      sfx('select');
      return;
    }
    const portfolio = t.closest<HTMLElement>('[data-portfolio]');
    if (portfolio?.dataset.portfolio) {
      const hash = portfolio.dataset.portfolio;
      this.exit();
      requestAnimationFrame(() => document.querySelector(hash)?.scrollIntoView({ behavior: this.reduced ? 'auto' : 'smooth' }));
    }
  }

  // ── Simulation ───────────────────────────────────────────────────────
  private update(dt: number): void {
    this.prev.x = this.player.x;
    this.prev.y = this.player.y;
    this.prev.cam = this.cam.x;
    this.time += dt;
    const p = this.player;
    const inp = this.input;
    this.ui.tick(dt, this.reduced);

    // Fade transitions
    if (this.fade.dir !== 0) {
      this.fade.a += this.fade.dir * dt * 4;
      if (this.fade.dir > 0 && this.fade.a >= 1) {
        this.fade.a = 1;
        this.fade.then?.();
        this.fade.then = null;
        this.fade.dir = -1;
      } else if (this.fade.dir < 0 && this.fade.a <= 0) {
        this.fade.a = 0;
        this.fade.dir = 0;
      }
    }

    const locked = this.ui.busy || this.fade.dir > 0 || this.sitting;
    // Find the nearest interactable before handling input.
    this.near = null;
    if (!locked) {
      let best = 9999;
      const cx = p.x + p.w / 2;
      for (const e of this.ents) {
        if (!INTERACTIVE.has(e.kind)) continue;
        const dx = Math.abs(cx - e.x);
        const reach = Math.max(14, Math.min(e.w / 2, 28)) + 8;
        if (dx > reach) continue;
        const feet = p.y + p.h;
        const below = e.kind === 'portrait' ? 64 : 24;
        if (feet < e.y - e.h - 30 || feet > e.y + below) continue;
        if (dx < best) {
          best = dx;
          this.near = e;
        }
      }
    }
    this.ui.setHint(this.near ? `${this.ui.isTouch ? 'Act' : 'E'} — ${this.near.verb ?? 'Interact'}${this.near.name && this.near.kind !== 'door' ? ` · ${this.near.name}` : ''}` : null);

    // Player control
    let move = 0;
    if (!locked) {
      if (inp.isDown('left')) move -= 1;
      if (inp.isDown('right')) move += 1;
      const wantsInteract = inp.wasPressed('interact') || (inp.wasPressed('up') && this.near);
      if (wantsInteract && this.near) {
        inp.consume('interact');
        inp.consume('up');
        this.interact(this.near);
        move = 0;
      }
      if (inp.wasPressed('jump') || (inp.wasPressed('up') && !this.near)) this.buffer = PHYS.buffer;
    }
    const control = p.grounded ? 1 : PHYS.airControl;
    if (move !== 0) {
      p.vx += move * PHYS.accel * control * dt;
      p.vx = Math.max(-PHYS.run, Math.min(PHYS.run, p.vx));
      this.facing = move;
    } else {
      const d = PHYS.decel * dt * (p.grounded ? 1 : 0.4);
      p.vx = Math.abs(p.vx) <= d ? 0 : p.vx - Math.sign(p.vx) * d;
    }

    this.coyote = p.grounded ? PHYS.coyote : Math.max(0, this.coyote - dt);
    this.buffer = Math.max(0, this.buffer - dt);
    if (this.buffer > 0 && this.coyote > 0) {
      p.vy = -PHYS.jump;
      this.buffer = 0;
      this.coyote = 0;
      sfx('jump');
    }
    if (p.vy < -PHYS.jumpCut && !inp.isDown('jump') && !inp.isDown('up')) p.vy = -PHYS.jumpCut;
    // Heavier fall and a brief float at the apex make jumps land crisply.
    const holding = inp.isDown('jump') || inp.isDown('up');
    const gravity = p.vy > 0 ? PHYS.gravity * 1.35 : Math.abs(p.vy) < 45 && holding ? PHYS.gravity * 0.55 : PHYS.gravity;
    p.vy = Math.min(PHYS.maxFall, p.vy + gravity * dt);

    const landed = moveBody(p, dt, this.map);
    if (landed) {
      sfx('land');
      for (let i = 0; i < 5; i++) this.fx.emit(p.x + p.w / 2 + (Math.random() - 0.5) * 8, p.y + p.h - 1, (Math.random() - 0.5) * 40, -20 - Math.random() * 20, 0.35, '#50515f', 1, 1);
    }

    // Illusory wall
    if (!this.illusoryFound && this.area.id === 'kingdom') {
      const col = Math.floor((p.x + p.w / 2) / T);
      const row = Math.floor((p.y + p.h / 2) / T);
      if (this.area.tiles[row]?.[col] === 'I') {
        this.illusoryFound = true;
        unlock('illusory');
        sfx('door');
      }
    }

    // Title-card triggers, and the region name in the HUD.
    let region = this.area.name;
    for (const e of this.ents) {
      if (e.kind !== 'trigger') continue;
      if (p.x + p.w / 2 >= e.x) region = e.title ?? region;
      if (!e.seen && Math.abs(p.x + p.w / 2 - e.x) < 20) {
        e.seen = true;
        this.ui.showTitle(e.title ?? '', e.subtitle ?? '');
      }
    }
    this.ui.setArea(region);

    // Animation
    const prevFrame = this.anim.frame;
    const name = this.sitting ? 'sit' : !p.grounded ? (p.vy < 0 ? 'jump' : 'fall') : Math.abs(p.vx) > 8 ? 'walk' : 'idle';
    if (name !== this.anim.name) this.anim = { name, frame: 0, t: 0 };
    this.anim.t += dt;
    const rate = name === 'walk' ? 0.09 : name === 'sit' ? 0.8 : 0.42;
    const count = name === 'walk' ? 6 : name === 'idle' ? 4 : name === 'sit' ? 2 : 1;
    if (this.anim.t > rate) {
      this.anim.t = 0;
      this.anim.frame = (this.anim.frame + 1) % count;
    }
    if (name === 'walk' && prevFrame !== this.anim.frame && (this.anim.frame === 1 || this.anim.frame === 4)) sfx('step');

    for (const e of this.ents) if (e.opened && e.openT < 1) e.openT += dt * 5;

    // Camera with a gentle look-ahead.
    // Look-ahead eases when you turn around instead of snapping.
    this.look += (this.facing * 24 - this.look) * Math.min(1, dt * 3);
    const target = p.x + p.w / 2 - this.r.w / 2 + this.look;
    this.cam.x += (this.clampCam(target) - this.cam.x) * Math.min(1, dt * 7);
    const worldH = this.area.rows * T;
    this.cam.y = worldH - this.r.h - (this.area.outdoor ? 8 : 0);
    if (this.area.outdoor) this.ui.setMinimapPlayer((p.x + p.w / 2) / (this.area.cols * T));

    this.emitAmbient(dt);
    this.fx.update(dt, this.time);
    inp.endFrame();
  }

  private clampCam(x: number): number {
    const max = this.area.cols * T - this.r.w;
    return max <= 0 ? max / 2 : Math.max(0, Math.min(max, x));
  }

  private emitAmbient(dt: number): void {
    const rate = this.reduced ? 0.3 : 1;
    const view0 = this.cam.x - 40;
    const view1 = this.cam.x + this.r.w + 40;
    for (const e of this.ents) {
      if (e.x < view0 || e.x > view1) continue;
      if (e.kind === 'bonfire' && Math.random() < dt * 14 * rate)
        this.fx.emit(e.x + (Math.random() - 0.5) * 12, e.y - 14, (Math.random() - 0.5) * 12, -26 - Math.random() * 30, 1.6 + Math.random(), Math.random() > 0.4 ? '#f6b462' : '#e88b42', 1, 0);
      else if ((e.kind === 'torch' || e.kind === 'lamp') && Math.random() < dt * 1.6 * rate)
        this.fx.emit(e.x + (Math.random() - 0.5) * 3, e.y - (e.kind === 'lamp' ? 44 : 16), (Math.random() - 0.5) * 6, -14 - Math.random() * 10, 1, '#f6b462', 1, 0);
      else if (e.kind === 'npc' && e.sprite === 'npc.smith' && Math.random() < dt * 3 * rate)
        this.fx.emit(e.x + 14, e.y - 6, (Math.random() - 0.3) * 50, -40 - Math.random() * 40, 0.5, '#fde3a0', 1, 1);
      else if (e.kind === 'wisp' && Math.random() < dt * 4 * rate)
        this.fx.emit(e.x + (Math.random() - 0.5) * 8, e.y - 6, (Math.random() - 0.5) * 8, -10, 1, '#b39cd0', 1, 0);
    }
    if (this.area.outdoor && Math.random() < dt * 1.5 * rate)
      this.fx.emit(this.cam.x + Math.random() * this.r.w, this.cam.y + this.r.h * (0.45 + Math.random() * 0.35), 0, 0, 5 + Math.random() * 4, '#e3c891', 1, 2);
  }

  // ── Rendering ────────────────────────────────────────────────────────
  private render(alpha = 1): void {
    if (!this.area) return;
    const { ctx, w, h } = this.r;
    const a = Math.min(1, Math.max(0, alpha));
    const p = this.player;
    const px = this.prev.x + (p.x - this.prev.x) * a;
    const py = this.prev.y + (p.y - this.prev.y) * a;
    const camX = Math.round(this.prev.cam + (this.cam.x - this.prev.cam) * a);
    const camY = Math.round(this.cam.y);
    const t = this.time;

    if (this.area.outdoor) this.drawOutdoorBackdrop(camX, camY);
    else this.drawInteriorBackdrop(camX, camY);

    // Back entities (facades, shelves, windows…)
    for (const e of this.ents) if (e.back) this.drawEnt(e, camX, camY, t);
    this.drawTiles(camX, camY);
    for (const e of this.ents) if (!e.back) this.drawEnt(e, camX, camY, t);

    // Player
    const key = `hero.${this.anim.name}.${this.anim.frame}`;
    this.r.drawFeet(key, px + p.w / 2 - camX, py + p.h - camY + 1, this.facing < 0);

    this.fx.draw(ctx, camX, camY, t);

    // Light
    const flick = Math.sin(t * 9) * 0.04 + Math.sin(t * 23) * 0.03;
    this.r.glow('glow.lantern', px + p.w / 2 + this.facing * 7 - camX, py + 16 - camY, 0.55 + flick);
    for (const e of this.ents) {
      if (e.x < camX - 80 || e.x > camX + w + 80) continue;
      if (e.kind === 'bonfire') this.r.glow('glow.fire', e.x - camX, e.y - 14 - camY, 0.85 + flick * 2);
      else if (e.kind === 'torch') this.r.glow('glow.torch', e.x - camX, e.y - 14 - camY, 0.7 + flick);
      else if (e.kind === 'lamp') this.r.glow('glow.torch', e.x - camX, e.y - 40 - camY, 0.6 + flick);
      else if (e.kind === 'wisp' || e.kind === 'lectern') this.r.glow('glow.mystic', e.x - camX, e.y - (e.kind === 'wisp' ? 6 : 20) - camY, 0.55 + Math.sin(t * 2 + e.phase) * 0.12);
      else if (e.kind === 'milestone' && e.read) this.r.glow('glow.mystic', e.x - camX, e.y - 10 - camY, 0.35);
      else if (e.kind === 'facade' && e.sprite === 'facade.forge') this.r.glow('glow.fire', e.x - camX, e.y - 16 - camY, 0.4 + flick);
    }

    // Fog drifting along the ground outdoors
    if (this.area.outdoor) {
      const fog = this.img.fog;
      const fy = this.groundScreenY(camY) - 64;
      const off = ((camX * 1.2 + t * 6) % fog.width + fog.width) % fog.width;
      ctx.globalAlpha = 0.6;
      for (let x = -off; x < w; x += fog.width) ctx.drawImage(fog, Math.round(x), fy);
      ctx.globalAlpha = 1;
    }

    // Prompt over the nearest interactable
    if (this.near && !this.ui.busy) {
      const bob = Math.round(Math.sin(t * 5) * 1.5);
      const top = this.near.kind === 'door' ? this.near.y - 42 : this.near.y - this.near.h - 6;
      this.r.draw(this.ui.isTouch ? 'prompt.0' : 'prompt.1', this.near.x - 4 - camX, top - 9 + bob - camY);
    }

    // Vignette
    if (!this.vignette) this.vignette = this.makeVignette(w, h);
    ctx.drawImage(this.vignette, 0, 0);

    if (this.fade.a > 0) {
      ctx.globalAlpha = this.fade.a;
      ctx.fillStyle = '#050609';
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }
  }

  private groundScreenY(camY: number): number {
    return 12 * T - camY;
  }

  private drawOutdoorBackdrop(camX: number, camY: number): void {
    const { ctx, w, h } = this.r;
    ctx.fillStyle = SKY_TOP;
    ctx.fillRect(0, 0, w, h);
    // Align the layers' horizon with the ground line.
    const top = this.groundScreenY(camY) - 228;
    const layer = (img: HTMLImageElement, factor: number, alpha = 1) => {
      const off = ((camX * factor) % img.width + img.width) % img.width;
      if (alpha !== 1) ctx.globalAlpha = alpha;
      for (let x = -off; x < w; x += img.width) ctx.drawImage(img, Math.round(x), top);
      ctx.globalAlpha = 1;
    };
    layer(this.img.sky, 0.04);
    layer(this.img.far, 0.12);
    const flicker = 0.85 + (Math.sin(this.time * 2.1) > 0.97 ? -0.3 : 0) + Math.sin(this.time * 7) * 0.05;
    layer(this.img.lights, 0.12, flicker);
    layer(this.img.mid, 0.32, 0.9);
  }

  private drawInteriorBackdrop(camX: number, camY: number): void {
    const { ctx, w, h } = this.r;
    ctx.fillStyle = '#0d0e14';
    ctx.fillRect(0, 0, w, h);
    const c0 = Math.max(0, Math.floor(camX / T));
    const c1 = Math.min(this.area.cols - 1, Math.ceil((camX + w) / T));
    for (let r = 0; r < 12; r++)
      for (let c = c0; c <= c1; c++) this.r.draw(r < 4 ? 'tile.brick-dark' : 'tile.brick', c * T - camX, r * T - camY);
    // Stone pillars every 8 columns: shaft, lit edge, capital and base.
    for (let c = c0 - (c0 % 8); c <= c1 + 1; c += 8) {
      const x = c * T - camX + 3;
      const y0 = 2 * T - camY;
      const y1 = 12 * T - camY;
      ctx.fillStyle = '#14151d';
      ctx.fillRect(x, y0, 10, y1 - y0);
      ctx.fillStyle = '#2e2f3c';
      ctx.fillRect(x + 8, y0, 1, y1 - y0);
      ctx.fillStyle = '#0d0e14';
      ctx.fillRect(x + 1, y0, 1, y1 - y0);
      ctx.fillStyle = '#24252f';
      ctx.fillRect(x - 2, y0 + 8, 14, 3);
      ctx.fillRect(x - 2, y1 - 4, 14, 4);
      ctx.fillStyle = '#3c3d4c';
      ctx.fillRect(x - 2, y0 + 8, 14, 1);
      ctx.fillRect(x - 2, y1 - 4, 14, 1);
    }
    // Moonlight falling through the windows onto the floor.
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(70, 78, 110, 0.11)';
    for (const e of this.ents) {
      if (e.sprite !== 'prop.window' || e.x < camX - 120 || e.x > camX + w + 60) continue;
      const wx = e.x - camX;
      const wy = e.y - camY - 26;
      const floor = 12 * T - camY;
      ctx.beginPath();
      ctx.moveTo(wx - 5, wy);
      ctx.lineTo(wx + 5, wy);
      ctx.lineTo(wx + 30, floor);
      ctx.lineTo(wx + 6, floor);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    // Darken towards the ceiling (gradient cached per view height).
    if (!this.ceilGrad || this.ceilGradY !== camY) {
      this.ceilGrad = ctx.createLinearGradient(0, 2 * T - camY, 0, 9 * T - camY);
      this.ceilGrad.addColorStop(0, 'rgba(5,6,9,0.75)');
      this.ceilGrad.addColorStop(1, 'rgba(5,6,9,0)');
      this.ceilGradY = camY;
    }
    ctx.fillStyle = this.ceilGrad;
    ctx.fillRect(0, 0, w, 9 * T - camY);
  }

  private drawTiles(camX: number, camY: number): void {
    const { w, h } = this.r;
    const tiles = this.area.tiles;
    const c0 = Math.max(0, Math.floor(camX / T));
    const c1 = Math.min(this.area.cols - 1, Math.ceil((camX + w) / T));
    const r0 = Math.max(0, Math.floor(camY / T));
    const r1 = Math.min(this.area.rows - 1, Math.ceil((camY + h) / T));
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        const ch = tiles[r][c];
        if (ch === '.') continue;
        const x = c * T - camX;
        const y = r * T - camY;
        const v = (c * 7 + r * 3) % 3;
        if (ch === '#') this.r.draw(tiles[r - 1]?.[c] === '.' || tiles[r - 1]?.[c] === '=' ? `tile.ground-top-${v}` : `tile.ground-${v}`, x, y);
        else if (ch === 'F') this.r.draw(tiles[r - 1]?.[c] === 'F' ? `tile.ground-${v}` : 'tile.floor', x, y);
        else if (ch === 'B') this.r.draw('tile.block', x, y);
        else if (ch === '=') this.r.draw('tile.plank', x, y);
        else if (ch === 'I') this.r.draw('tile.block', x, y, false, this.illusoryFound ? 0.45 : 1);
        if (ch === '#' && (tiles[r - 1]?.[c] === '.') && (c * 13 + r) % 4 !== 0) this.r.draw(`tile.tuft-${(c * 5) % 3}`, x, y - 7);
      }
  }

  private drawEnt(e: Ent, camX: number, camY: number, t: number): void {
    if (e.kind === 'trigger') return;
    const margin = 120;
    if (e.x < camX - margin || e.x > camX + this.r.w + margin) return;
    const x = e.x - camX;
    const y = e.y - camY;
    switch (e.kind) {
      case 'bonfire':
        this.r.drawFeet(`fire.${Math.floor(t * 9 + e.phase) % 8}`, x, y + 1);
        return;
      case 'torch':
        this.r.drawFeet(`torch.${Math.floor(t * 9 + e.phase) % 4}`, x, y);
        return;
      case 'lamp':
        this.r.drawFeet('prop.lamppost.0', x, y);
        this.r.drawFeet(`torch.${Math.floor(t * 9 + e.phase) % 4}`, x, y - 30);
        return;
      case 'chest': {
        const f = e.opened ? (e.openT < 0.5 ? 1 : 2) : 0;
        this.r.drawFeet(`chest.${f}`, x, y);
        return;
      }
      case 'npc':
      case 'crow': {
        const frame = Math.floor(t * 1.6 + e.phase) % 2;
        const faceLeft = e.kind === 'npc' ? this.player.x + this.player.w / 2 < e.x : Boolean(e.flip);
        this.r.drawFeet(`${e.sprite}.${frame}`, x, y, e.kind === 'npc' ? faceLeft : false);
        return;
      }
      case 'wisp': {
        const frame = Math.floor(t * 6 + e.phase) % 3;
        this.r.drawFeet(`${e.sprite}.${frame}`, x, y + Math.sin(t * 2 + e.phase) * 3);
        return;
      }
      case 'lectern':
        this.r.drawFeet(`prop.lectern.${Math.floor(t * 2 + e.phase) % 2}`, x, y);
        return;
      case 'milestone':
        this.r.drawFeet(`prop.milestone.${e.read ? 1 : 0}`, x, y);
        return;
      case 'pedestal':
        this.r.drawFeet('prop.pedestal.0', x, y);
        this.r.drawFeet(`${e.sprite}.0`, x, y - 12 + Math.round(Math.sin(t * 2 + e.phase)));
        return;
      case 'door':
        if (e.sprite) this.r.drawFeet(`${e.sprite}.0`, x, y);
        return;
      default: {
        const key = this.frameKey(e, 0);
        if (key) this.r.drawFeet(key, x, y, Boolean(e.flip));
      }
    }
  }

  private makeVignette(w: number, h: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(w / 2, h * 0.55, Math.min(w, h) * 0.35, w / 2, h * 0.55, Math.max(w, h) * 0.75);
    grad.addColorStop(0, 'rgba(5,6,9,0)');
    grad.addColorStop(1, 'rgba(5,6,9,0.55)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    return c;
  }
}
