/** Adventure Mode: world simulation, rendering and interaction. */
import { Loop, Input, Renderer, Particles, type Action } from './engine/core.ts';
import { moveBody, Cell, PHYS, type Body, type TileMap } from './engine/physics.ts';
import { Feel } from './engine/feel.ts';
import { Lighting } from './engine/light.ts';
import { buildWorld, T } from './world/areas.ts';
import { CRYPT_REGIONS } from './world/crypt.ts';
import type { AreaDef, AreaId, EntityDef, PanelRequest } from './world/types.ts';
import { Crow, Dummy, Guardian, Skeleton, type Foe } from './combat/foes.ts';
import { overlap, type Box, type Light, type World } from './combat/types.ts';
import { GameUI } from './systems/ui.ts';
import { Hud, RELIC_NAMES } from './systems/hud.ts';
import { renderPanel, renderMap, renderHelp, itemDetail } from './systems/panels.ts';
import { sfx, wantAmbient, type Sfx } from '../scripts/sound.ts';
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
  /** Urns: shattered. */
  done: boolean;
  /** Shrines: kindled on this visit. */
  lit: boolean;
}

interface Images {
  atlas: HTMLImageElement;
  sky: HTMLImageElement;
  far: HTMLImageElement;
  lights: HTMLImageElement;
  mid: HTMLImageElement;
  fog: HTMLImageElement;
}

interface Pickup {
  kind: 'soul' | 'flask' | 'relic';
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  id?: string;
  taken: boolean;
}

interface Shock {
  x: number;
  y: number;
  dir: number;
  t: number;
}

interface Crumble {
  c: number;
  r: number;
  /** 0 whole, 1 cracking under you, 2 fallen. */
  state: 0 | 1 | 2;
  t: number;
}

interface Ghost {
  key: string;
  x: number;
  y: number;
  flip: boolean;
  life: number;
}

interface Save {
  chests: string[];
  read: string[];
  relics: string[];
  souls: number;
  guardian: boolean;
  ossuary: boolean;
}

const INTERACTIVE = new Set(['npc', 'sign', 'door', 'chest', 'bonfire', 'milestone', 'lectern', 'board', 'pedestal', 'portrait', 'crow', 'wisp', 'shrine', 'tablet']);
const SKY_TOP = '#0a0b11';
/** Decor whose extra frames are an animation rather than variants. */
const ANIMATED = new Set(['prop.mushroom', 'prop.runestone', 'prop.candles', 'prop.tablet']);

// Blade timings (seconds from the start of a swing).
const ATK_ACTIVE = 0.05;
const ATK_END_ACTIVE = 0.14;
const ATK_CHAIN = 0.2;
const ATK_DONE = 0.27;
const DASH_TIME = 0.16;
const DASH_SPEED = 265;
/** How much of the crypt's darkness lifts along the edges you can stand on. */
const RIM = 0.55;

const RELICS: Record<string, string> = {
  emberheart: 'Your heart burns brighter — one more heart.',
  'phantom-sigil': 'Your dash recovers faster and shields you longer.',
  bloodstone: 'Your blade bites deeper — double damage.',
  'wanderers-grace': 'You move faster on your feet.',
};
const BLESSINGS = [
  { id: 'ward', name: 'Blessing of Embers', text: 'A warding heart shields you on this descent.' },
  { id: 'wind', name: 'Blessing of Wind', text: 'Your dash recovers twice as fast on this descent.' },
  { id: 'souls', name: 'Blessing of Souls', text: 'Fallen foes leave twice the souls on this descent.' },
] as const;

/** Cheap integer hash so tile variants do not repeat in visible stripes. */
function tileHash(c: number, r: number): number {
  let h = Math.imul(c, 374761393) + Math.imul(r, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

const SPARK = ['#f6f1e6', '#e3c891', '#fde3a0'] as const;
const BLOOD = ['#c45a47', '#a6443c', '#873838'] as const;
const STONE = ['#50515f', '#3c3d4c', '#6a6976', '#2e2f3c'] as const;
const CLAY = ['#5d4331', '#7a5a40', '#443024'] as const;
const SOUL = ['#b39cd0', '#8a71a8', '#f6f1e6'] as const;

export interface GameOptions {
  onExit: () => void;
}

export class Game {
  private ui: GameUI;
  private hud: Hud;
  private input: Input;
  private r: Renderer;
  private loop: Loop;
  private fx: Particles;
  private feel: Feel;
  private lighting = new Lighting();
  private areas = buildWorld();
  private area!: AreaDef;
  private map!: TileMap;
  private cells = new Uint8Array(0);
  private ents: Ent[] = [];
  private foes: Foe[] = [];
  private boss: Guardian | null = null;
  private pickups: Pickup[] = [];
  private shocks: Shock[] = [];
  private crumbles: Crumble[] = [];
  /** Dynamic tiles drawn every frame: illusory wall, cracked wall, timed spikes. */
  private dyn: Array<{ c: number; r: number; ch: string }> = [];
  private spikes: Array<{ c: number; r: number; timed: boolean }> = [];
  private gates = new Map<number, { closed: boolean; k: number }>();
  private arena: 'idle' | 'fight' | 'won' = 'idle';
  private cracked = { hits: 0, broken: false, shake: 0 };
  private tileCache: HTMLCanvasElement | null = null;
  private backCache: HTMLCanvasElement | null = null;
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
  private resting = 0;
  private cam = { x: 0, y: 0 };
  /** True while the camera's target is inside the area's bounds (it is following the wanderer). */
  private camFollows = false;
  private time = 0;
  private near: Ent | null = null;
  private fade = { a: 1, dir: -1, then: null as null | (() => void) };
  private illusoryFound = false;
  private save: Save;
  private readBranches = new Set<string>();
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private ac = new AbortController();
  /** Which panel is open, so M and H can close their own panel again. */
  private panelKind: 'map' | 'help' | 'content' | null = null;
  private img: Images;
  private opts: GameOptions;
  private resizeObs: ResizeObserver;
  private vignette: HTMLCanvasElement | null = null;
  private hurtVignette: HTMLCanvasElement | null = null;
  private api: World;

  // ── The wanderer in combat ──
  private hp = 5;
  /** Extra hearts from the Blessing of Embers, lost first. */
  private ward = 0;
  private blessing: (typeof BLESSINGS)[number]['id'] | null = null;
  private inv = 0;
  private hurtT = 0;
  /** Thrown back without harm (the Guardian's roar). */
  private shoveT = 0;
  private hurtFlash = 0;
  private atk: { t: number; dir: number; hit: Set<object>; struck: boolean } | null = null;
  private atkBuffer = 0;
  private dash: { t: number; dir: number } | null = null;
  private dashBuffer = 0;
  private dashCd = 0;
  private dashShield = 0;
  private airDash = true;
  private ghosts: Ghost[] = [];
  private ghostT = 0;
  private dying: { t: number } | null = null;
  private checkpoint: { area: AreaId; spawn: string } = { area: 'kingdom', spawn: 'start' };
  private safe = { x: 0, y: 0 };
  private returning = false;
  private soulSfxT = 0;
  private lights: Light[] = [];
  /** Top edges of everything you can stand on in the crypt: x, y, width (px). */
  private rims: Array<[number, number, number]> = [];
  /** A one-off control tip for the hint bar (keyboard players only; touch buttons are labelled). */
  private tip: { text: string; t: number; done: () => boolean } | null = null;
  /** What the visitor has tried so far this session, so tips stop once they are learned. */
  private tried = { interact: false, strike: false, dash: false, crypt: false };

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
    this.hud = new Hud(this.ui.root);
    this.r = new Renderer(this.ui.viewport, img.atlas, FRAMES);
    this.r.prepareTints(['#f6f1e6', '#8a71a8', '#c45a47']);
    this.feel = new Feel(this.reduced);
    const lowEnd = (navigator.hardwareConcurrency ?? 8) <= 4 || this.reduced;
    this.fx = new Particles(lowEnd ? 140 : 320);
    const saved = store.json<Partial<Save>>('adventure', {});
    this.save = {
      chests: saved.chests ?? [],
      read: saved.read ?? [],
      relics: saved.relics ?? [],
      souls: saved.souls ?? 0,
      guardian: saved.guardian ?? false,
      ossuary: saved.ossuary ?? false,
    };
    this.hp = this.maxHp;
    this.loop = new Loop((dt) => this.update(dt), (alpha) => this.render(alpha));
    this.input.onAction = (a) => this.onAction(a);

    const game = this;
    this.api = {
      get time() {
        return game.time;
      },
      get map() {
        return game.map;
      },
      get player() {
        return game.player;
      },
      reduced: this.reduced,
      get playerActive() {
        return game.playerActive();
      },
      solidAt: (x, y) => this.solidAt(x, y),
      groundAt: (x, y) => this.groundAt(x, y),
      hurtPlayer: (dmg, fromX) => this.hurtPlayer(dmg, fromX),
      shove: (fromX, force) => this.shove(fromX, force),
      burst: (x, y, n, colors, speed, kind, life) => this.burst(x, y, n, colors, speed, kind, life),
      shake: (a) => this.feel.shake(a),
      stop: (s) => this.feel.stop(s),
      sfx: (n) => sfx(n),
      drop: (x, y, souls, chance) => this.drop(x, y, souls, chance),
      shock: (x, y, dir) => this.shocks.push({ x, y, dir, t: 0 }),
    };

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(this.ui.viewport);
    window.addEventListener('keydown', (e) => this.ui.trapFocus(e), { signal });
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) this.loop.stop();
        else if (!this.ui.panelOpen) this.loop.start();
        // The wind falls silent in a background tab and returns with you.
        wantAmbient(!document.hidden);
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
    if (!this.ui.isTouch) {
      const x0 = this.player.x;
      this.tip = { text: '← → or A D — Walk · Space — Jump · E — Talk, read, enter', t: 20, done: () => this.tried.interact || Math.abs(this.player.x - x0) > 160 };
    }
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
    this.tileCache = null;
    this.backCache = null;
    this.ui.root.remove();
  }

  /** Rolling frame timings, for performance checks in development. */
  get perf(): Loop['perf'] {
    return this.loop.perf;
  }

  private exit(): void {
    this.opts.onExit();
  }

  /** A delayed effect that never fires once the game has been closed. */
  private later(fn: () => void, ms: number): void {
    window.setTimeout(() => {
      if (!this.ac.signal.aborted) fn();
    }, ms);
  }

  private get maxHp(): number {
    return 5 + (this.save.relics.includes('emberheart') ? 1 : 0);
  }

  private has(relic: string): boolean {
    return this.save.relics.includes(relic);
  }

  // ── Setup ────────────────────────────────────────────────────────────
  private resize(): void {
    const vp = this.ui.viewport;
    const portrait = vp.clientHeight > vp.clientWidth * 1.15;
    const h = this.ui.isTouch && portrait ? vp.clientHeight * 0.66 : vp.clientHeight;
    // Every area is the same height (15 rows), so that is the tallest view worth drawing.
    this.r.resize(vp.clientWidth, h, portrait, this.areas.kingdom.rows * T);
    this.vignette = null;
    this.hurtVignette = null;
    // Re-frame at once: the loop may be paused under a panel, and a stale camera would misplace the scene.
    if (this.area) {
      this.cam.y = this.camY();
      this.cam.x = this.clampCam(this.cam.x);
      this.prev.cam = this.cam.x;
    }
    this.render();
  }

  /** The camera's height: the ground near the bottom of the view (outdoors a strip of sky above the world's top). */
  private camY(): number {
    return this.area.rows * T - this.r.h - (this.area.outdoor ? 8 : 0);
  }

  private enter(id: AreaId, spawn: string, transition = true, respawn = false): void {
    const go = () => {
      const from = this.area?.id;
      this.area = this.areas[id];
      this.buildArea(spawn);
      if (id === 'crypt' && from !== 'crypt') {
        // A new descent: full health, a fresh blessing waits at the first shrine.
        this.blessing = null;
        this.ward = 0;
        this.hp = this.maxHp;
        this.checkpoint = { area: 'crypt', spawn };
        if (!this.tried.crypt && !this.ui.isTouch) {
          // The first time down, a reminder of the two fighting keys.
          this.tried.crypt = true;
          this.tip = { text: 'J or X — Strike · Shift, L or C — Dash through attacks', t: 16, done: () => this.tried.strike && this.tried.dash };
        }
      } else if (id !== 'crypt') {
        this.blessing = null;
        this.ward = 0;
        this.hp = this.maxHp;
      }
      if (respawn) {
        this.hp = this.maxHp;
        this.ward = this.blessing === 'ward' ? 1 : 0;
        const shrine = this.ents.find((e) => e.kind === 'shrine' && e.id === spawn);
        if (shrine) shrine.lit = true;
      }
      this.dying = null;
      this.inv = 0;
      this.hurtT = 0;
      this.shoveT = 0;
      this.atk = null;
      this.dash = null;
      this.returning = false;
      this.feel.reset();
      const x = this.area.spawns[spawn] ?? this.area.spawns.start ?? this.area.spawns.entry ?? 48;
      const p = this.player;
      p.x = x - p.w / 2;
      p.y = this.groundBelow(x) - p.h;
      p.vx = 0;
      p.vy = 0;
      this.safe = { x: p.x, y: p.y };
      this.sitting = false;
      this.resting = 0;
      this.cam.x = this.clampCam(p.x - this.r.w / 2);
      this.cam.y = this.camY();
      this.prev = { x: p.x, y: p.y, cam: this.cam.x };
      this.look = this.facing * 24;
      this.ceilGrad = null;
      this.ui.setArea(this.area.name);
      this.ui.setMinimap(this.area.outdoor, this.area.landmarks, this.area.cols * T);
      this.hud.hideBoss();
      if (transition && !this.area.outdoor && !respawn) this.ui.showTitle(this.area.name, this.area.subtitle);
    };
    if (!transition) {
      go();
      this.fade = { a: 1, dir: -1, then: null };
      return;
    }
    if (!respawn) sfx('door');
    this.fade = { a: this.fade.a, dir: 1, then: go };
  }

  /** Builds the physics grid, entities, foes, traps and render caches for the current area. */
  private buildArea(spawn: string): void {
    const a = this.area;
    const cols = a.cols;
    this.cells = new Uint8Array(cols * a.rows);
    this.gates.clear();
    this.dyn = [];
    this.spikes = [];
    this.crumbles = [];
    this.cracked = { hits: 0, broken: this.save.ossuary, shake: 0 };
    this.arena = this.save.guardian ? 'won' : 'idle';
    if (a.arena) {
      // The way in stays open until the fight starts; the way out opens when it ends.
      this.gates.set(a.arena.gates[0], { closed: false, k: 0 });
      this.gates.set(a.arena.gates[1], { closed: !this.save.guardian, k: this.save.guardian ? 0 : 1 });
    }
    for (let r = 0; r < a.rows; r++)
      for (let c = 0; c < cols; c++) {
        const ch = a.tiles[r][c];
        let cell: number = Cell.Air;
        if (ch === '#' || ch === 'B' || ch === 'F') cell = Cell.Solid;
        else if (ch === '=') cell = Cell.OneWay;
        else if (ch === 'C') {
          cell = Cell.OneWay;
          this.crumbles.push({ c, r, state: 0, t: 0 });
        } else if (ch === 'X') {
          cell = this.cracked.broken ? Cell.Air : Cell.Solid;
          if (!this.cracked.broken) this.dyn.push({ c, r, ch });
        } else if (ch === 'G') cell = this.gates.get(c)?.closed ? Cell.Solid : Cell.Air;
        else if (ch === '^') this.spikes.push({ c, r, timed: false });
        else if (ch === 't') {
          this.spikes.push({ c, r, timed: true });
          this.dyn.push({ c, r, ch });
        } else if (ch === 'I') this.dyn.push({ c, r, ch });
        this.cells[r * cols + c] = cell;
      }
    this.map = { cols, rows: a.rows, size: T, cell: (c, r) => this.cells[r * cols + c] as Cell };

    // In the crypt's dark, the top edge of every surface you can stand on catches a little light.
    this.rims = [];
    if (a.theme === 'crypt') {
      const open = (ch: string | undefined) => ch === '.' || ch === '^' || ch === 't';
      for (let r = 1; r < a.rows; r++) {
        let start = -1;
        for (let c = 0; c <= cols; c++) {
          const ch = a.tiles[r][c];
          const stand = c < cols && (ch === '#' || ch === 'B' || ch === '=') && open(a.tiles[r - 1][c]);
          if (stand && start < 0) start = c;
          else if (!stand && start >= 0) {
            this.rims.push([start * T, r * T, (c - start) * T]);
            start = -1;
          }
        }
      }
    }

    // Entities; random groups keep only some of their members on each visit.
    const keep = new Set<EntityDef>();
    for (const [group, n] of Object.entries(a.groups ?? {})) {
      const members = a.entities.filter((e) => e.group === group);
      for (let i = members.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [members[i], members[j]] = [members[j], members[i]];
      }
      members.slice(0, n).forEach((e) => keep.add(e));
    }
    const defs = a.entities.filter((e) => !e.group || keep.has(e));
    this.foes = [];
    this.boss = null;
    this.pickups = [];
    this.shocks = [];
    this.ghosts = [];
    this.ents = [];
    for (const d of defs) {
      if (d.kind === 'foe') {
        this.spawnFoe(d);
        continue;
      }
      if (d.kind === 'flask') {
        this.pickups.push({ kind: 'flask', x: d.x, y: d.y, vx: 0, vy: 0, t: 1, taken: false });
        continue;
      }
      const key = this.frameKey(d, 0);
      const f = FRAMES[key] ?? [0, 0, 16, 16];
      this.ents.push({
        ...d,
        w: f[2],
        h: f[3],
        phase: Math.random() * 10,
        opened: Boolean(d.id && this.save.chests.includes(d.id)),
        read: Boolean(d.id && this.save.read.includes(d.id)),
        seen: false,
        openT: 0,
        done: false,
        lit: false,
      });
    }
    if (a.id === 'crypt') {
      // Region title cards as you go deeper (the chamber has the boss's own).
      CRYPT_REGIONS.slice(1).forEach(([col, title, subtitle]) =>
        this.ents.push({ kind: 'trigger', x: col * T, y: 0, title, subtitle, w: 0, h: 0, phase: 0, opened: false, read: false, seen: !subtitle, openT: 0, done: false, lit: false }),
      );
    }
    void spawn;
    this.buildCaches();
  }

  private spawnFoe(d: EntityDef): void {
    switch (d.foe) {
      case 'skeleton':
        this.foes.push(new Skeleton(d.x, d.y));
        break;
      case 'crow': {
        const range = 7 * T;
        this.foes.push(new Crow(d.x, d.y, d.x - range, d.x + range));
        break;
      }
      case 'guardian': {
        const g = new Guardian(d.x, d.y, this.save.guardian);
        g.onDefeat = () => this.winBoss();
        this.boss = g;
        this.foes.push(g);
        break;
      }
      case 'dummy':
        this.foes.push(new Dummy(d.x, d.y));
        break;
    }
  }

  /** Top of the first floor beneath open air (skips ceilings). */
  private groundBelow(x: number): number {
    const col = Math.floor(x / T);
    for (let r = 1; r < this.map.rows; r++)
      if (this.map.cell(col, r) === Cell.Solid && this.map.cell(col, r - 1) !== Cell.Solid) return r * T;
    return this.map.rows * T;
  }

  private solidAt(x: number, y: number): boolean {
    const c = Math.floor(x / T);
    const r = Math.floor(y / T);
    if (c < 0 || c >= this.map.cols) return true;
    if (r < 0) return false;
    if (r >= this.map.rows) return true;
    return this.cells[r * this.map.cols + c] === Cell.Solid;
  }

  private groundAt(x: number, y: number): boolean {
    const c = Math.floor(x / T);
    const r = Math.floor(y / T);
    if (c < 0 || c >= this.map.cols || r >= this.map.rows) return true;
    if (r < 0) return false;
    return this.cells[r * this.map.cols + c] !== Cell.Air;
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
    this.tried.interact = true;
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
          if (e.relic) {
            this.relicFrom(e.x, e.y - 12);
            return;
          }
          const where = this.area.id;
          this.later(() => {
            if (e.panel && this.area.id === where && !this.ui.busy && !this.dying) this.openContent(e.panel);
          }, 420);
        } else if (e.panel) this.openContent(e.panel);
        return;
      case 'bonfire':
        this.sitting = true;
        this.facing = this.player.x + this.player.w / 2 < e.x ? 1 : -1;
        this.hp = this.maxHp;
        sfx('fire');
        unlock('kindled');
        if (e.panel) this.openContent(e.panel, () => (this.sitting = false));
        return;
      case 'shrine':
        this.rest(e);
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

  /** Resting at a shrine: heals, becomes the place you return to, and (once per descent) blesses you. */
  private rest(e: Ent): void {
    const first = !e.lit;
    e.lit = true;
    this.resting = 1.1;
    this.facing = this.player.x + this.player.w / 2 < e.x ? 1 : -1;
    this.hp = this.maxHp;
    if (e.id) this.checkpoint = { area: this.area.id, spawn: e.id };
    sfx('shrine');
    for (let i = 0; i < 16; i++)
      this.fx.emit(e.x + 6 + (Math.random() - 0.5) * 8, e.y - 26, (Math.random() - 0.5) * 30, -30 - Math.random() * 40, 1.2, i % 2 ? '#f6b462' : '#fde3a0', 1, 0);
    if (!this.blessing && e.id === 'shrine1') {
      const b = BLESSINGS[Math.floor(Math.random() * BLESSINGS.length)];
      this.blessing = b.id;
      if (b.id === 'ward') this.ward = 1;
      this.ui.showTitle(b.name, b.text);
      this.later(() => sfx('relic'), 350);
    } else {
      if (this.blessing === 'ward') this.ward = 1;
      if (first) this.ui.showTitle('Shrine kindled', 'Your wounds close. You will return here if you fall.');
    }
  }

  private persist(key: 'chests' | 'read', id: string): void {
    if (!this.save[key].includes(id)) this.save[key].push(id);
    this.writeSave();
  }

  private writeSave(): void {
    store.set('adventure', JSON.stringify(this.save));
  }

  private openContent(req: PanelRequest, onClose?: () => void): void {
    this.loop.stop();
    this.input.uiCapture = true;
    this.input.clear();
    this.ui.openPanel(renderPanel(req), () => this.resume(onClose));
    this.panelKind = 'content';
  }

  private resume(onClose?: () => void): void {
    this.panelKind = null;
    onClose?.();
    this.input.uiCapture = false;
    this.input.clear();
    if (!document.hidden) this.loop.start();
  }

  private openMap(): void {
    // M (or the map button) again folds the map away.
    if (this.panelKind === 'map') {
      this.ui.closePanel();
      return;
    }
    if (this.ui.panelOpen) this.ui.closePanel();
    if (this.ui.busy) this.ui.endDialogue();
    const k = this.areas.kingdom;
    const marks = [
      { label: 'Awakening Grounds', spawn: 'start' },
      { label: 'Blacksmith · Tools', spawn: 'smith' },
      { label: 'Forgotten Road · Experience', spawn: 'road' },
      { label: 'Bonfire · Contact', spawn: 'bonfire' },
      { label: 'Mausoleum · Hollow Crypt (optional)', spawn: 'crypt' },
    ].filter((m) => m.spawn in k.spawns);
    const rooms = [
      { label: 'Hall of Memories · About', area: 'hall' },
      { label: 'Ancient Library · Skills', area: 'library' },
      { label: 'Guild Hall · Projects', area: 'guild' },
    ];
    this.loop.stop();
    this.input.uiCapture = true;
    this.ui.openPanel(renderMap(marks, rooms), () => this.resume());
    this.panelKind = 'map';
  }

  private openHelp(): void {
    if (this.panelKind === 'help') {
      this.ui.closePanel();
      return;
    }
    if (this.ui.panelOpen) this.ui.closePanel();
    this.loop.stop();
    this.input.uiCapture = true;
    this.ui.openPanel(renderHelp(this.ui.isTouch), () => this.resume());
    this.panelKind = 'help';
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
      this.later(() => this.ui.root.querySelector(`[data-quest-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'start' }), 60);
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

  // ── Combat: the player ───────────────────────────────────────────────
  private playerActive(): boolean {
    return !this.dying && this.fade.dir <= 0 && !this.ui.busy && !this.sitting && this.resting <= 0;
  }

  private get vulnerable(): boolean {
    return this.inv <= 0 && this.dashShield <= 0 && this.playerActive() && !this.returning;
  }

  private hurtBox(): Box {
    const p = this.player;
    return { x: p.x + 1, y: p.y + 3, w: p.w - 2, h: p.h - 3 };
  }

  /** The blade's reach: exactly the drawn crescent (fx.slash spans 1-31px from the spine). */
  private bladeBox(dir: number): Box {
    const p = this.player;
    const cx = p.x + p.w / 2;
    return { x: dir > 0 ? cx + 1 : cx - 31, y: p.y - 5, w: 30, h: 27 };
  }

  private hurtPlayer(dmg: number, fromX: number): void {
    if (!this.vulnerable) return;
    const p = this.player;
    if (this.ward > 0) this.ward--;
    else this.hp = Math.max(0, this.hp - dmg);
    this.inv = 1.0;
    this.hurtT = 0.24;
    this.atk = null;
    this.dash = null;
    const dir = Math.sign(p.x + p.w / 2 - fromX) || -this.facing;
    p.vx = dir * 150;
    p.vy = -170;
    this.feel.stop(0.09);
    this.feel.shake(0.42);
    this.hurtFlash = 0.45;
    this.hud.flinch();
    sfx('hurt');
    this.burst(p.x + p.w / 2, p.y + 8, 8, BLOOD, 90, 3, 0.5);
    if (this.hp <= 0) this.die();
  }

  private shove(fromX: number, force: number): void {
    const p = this.player;
    if (!this.playerActive() || this.dash || Math.abs(p.x + p.w / 2 - fromX) > 90) return;
    const dir = Math.sign(p.x + p.w / 2 - fromX) || -this.facing;
    p.vx = dir * force;
    p.vy = Math.min(p.vy, -force * 0.55);
    this.shoveT = 0.3;
    this.atk = null;
  }

  private die(): void {
    if (this.dying) return;
    this.dying = { t: 0 };
    // A swing or dash in flight ends with you: no blade striking from beyond the grave.
    this.atk = null;
    this.dash = null;
    this.dashShield = 0;
    this.player.vx = 0;
    this.feel.slowmo(0.7, 0.35);
    this.hud.hideBoss();
    sfx('die');
    this.ui.showTitle('The ember gutters…', 'and is rekindled where you last rested');
  }

  private startAttack(): void {
    this.atk = { t: 0, dir: this.facing, hit: new Set(), struck: false };
    this.atkBuffer = 0;
    this.tried.strike = true;
    sfx('swing');
  }

  private startDash(dir: number): void {
    const p = this.player;
    this.dash = { t: 0, dir };
    this.facing = dir;
    this.dashBuffer = 0;
    this.tried.dash = true;
    this.atk = null;
    if (!p.grounded) this.airDash = false;
    this.dashShield = DASH_TIME + (this.has('phantom-sigil') ? 0.12 : 0.04);
    this.ghostT = 0;
    sfx('dash');
    if (p.grounded) this.burst(p.x + p.w / 2 - dir * 6, p.y + p.h - 1, 5, STONE, 40, 1, 0.4);
  }

  /** Resolves the blade against everything it can touch, once per swing per target. */
  private resolveBlade(): void {
    const a = this.atk;
    if (!a || a.t < ATK_ACTIVE || a.t >= ATK_END_ACTIVE) return;
    const box = this.bladeBox(a.dir);
    const dmg = this.has('bloodstone') ? 2 : 1;
    const viewL = this.cam.x - 40;
    const viewR = this.cam.x + this.r.w + 40;
    for (const f of this.foes) {
      if (a.hit.has(f) || f.x < viewL || f.x > viewR) continue;
      const hb = f.hurtbox();
      if (!hb || !overlap(box, hb)) continue;
      if (!f.hit(dmg, a.dir, this.api)) continue;
      a.hit.add(f);
      const ix = Math.max(hb.x, Math.min(hb.x + hb.w, box.x + (a.dir > 0 ? 0 : box.w)));
      const iy = Math.max(hb.y, Math.min(hb.y + hb.h, box.y + box.h / 2));
      this.impact(ix, iy, a.dir, f.dead ? 1 : f.isBoss ? 0.6 : f.kind === 'dummy' ? 0.3 : 0.5);
      if (f.kind !== 'dummy') a.struck = true;
    }
    // Urns shatter.
    for (const e of this.ents) {
      if (e.kind !== 'urn' || e.done || a.hit.has(e)) continue;
      if (!overlap(box, { x: e.x - 5, y: e.y - 13, w: 10, h: 13 })) continue;
      a.hit.add(e);
      e.done = true;
      sfx('break');
      this.burst(e.x, e.y - 6, 10, CLAY, 90, 4, 0.8);
      this.drop(e.x, e.y - 8, 1 + Math.floor(Math.random() * 3), 0.18);
      this.feel.stop(0.03);
    }
    // The hollow wall.
    if (!this.cracked.broken && !a.hit.has(this.cracked)) {
      for (const d of this.dyn) {
        if (d.ch !== 'X' || !overlap(box, { x: d.c * T, y: d.r * T, w: T, h: T })) continue;
        a.hit.add(this.cracked);
        this.hitWall();
        break;
      }
    }
  }

  private impact(x: number, y: number, dir: number, weight: number): void {
    this.feel.stop(0.035 + weight * 0.045);
    this.feel.shake(0.08 + weight * 0.16);
    sfx('hit');
    this.burst(x, y, 6 + Math.round(weight * 6), SPARK, 120 + weight * 60, 3, 0.35);
    // A little recoil sells the weight of the blow.
    if (this.player.grounded) this.player.vx -= dir * 30;
  }

  private hitWall(): void {
    const c = this.cracked;
    c.hits++;
    c.shake = 0.2;
    sfx('hit');
    this.feel.stop(0.05);
    this.feel.shake(0.15);
    const wall = this.dyn.find((d) => d.ch === 'X');
    if (wall) this.burst(wall.c * T + 8, wall.r * T + 24, 8, STONE, 90, 4, 0.7);
    if (c.hits < 3) return;
    c.broken = true;
    for (const d of this.dyn) if (d.ch === 'X') {
      this.cells[d.r * this.map.cols + d.c] = Cell.Air;
      this.burst(d.c * T + 8, d.r * T + 8, 12, STONE, 120, 4, 1);
    }
    this.dyn = this.dyn.filter((d) => d.ch !== 'X');
    this.save.ossuary = true;
    this.writeSave();
    sfx('crumble');
    this.feel.shake(0.4);
    unlock('ossuary');
  }

  // ── Loot ─────────────────────────────────────────────────────────────
  private drop(x: number, y: number, souls: number, flaskChance: number): void {
    const n = Math.min(40, this.blessing === 'souls' ? souls * 2 : souls);
    for (let i = 0; i < n; i++)
      this.pickups.push({ kind: 'soul', x, y, vx: (Math.random() - 0.5) * 130, vy: -60 - Math.random() * 100, t: 0, taken: false });
    if (Math.random() < flaskChance) this.pickups.push({ kind: 'flask', x, y, vx: (Math.random() - 0.5) * 40, vy: -120, t: 0, taken: false });
  }

  /** A relic rises from a chest (or the fallen Guardian): one you do not have yet, at random. */
  private relicFrom(x: number, y: number): void {
    const missing = Object.keys(RELICS).filter((id) => !this.has(id));
    if (!missing.length) {
      this.drop(x, y, 12, 0.5);
      return;
    }
    const id = missing[Math.floor(Math.random() * missing.length)];
    this.pickups.push({ kind: 'relic', id, x, y, vx: 0, vy: 0, t: 0, taken: false });
  }

  private grant(id: string): void {
    if (this.has(id)) return;
    this.save.relics.push(id);
    this.writeSave();
    if (id === 'emberheart') this.hp = Math.min(this.maxHp, this.hp + 1);
    sfx('relic');
    this.feel.stop(0.06);
    this.ui.showTitle(RELIC_NAMES[id] ?? id, RELICS[id] ?? '');
    const p = this.player;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      this.fx.emit(p.x + p.w / 2, p.y + 10, Math.cos(a) * 70, Math.sin(a) * 70, 0.8, i % 2 ? '#e3c891' : '#f6f1e6', 1, 3);
    }
    if (Object.keys(RELICS).every((r) => this.has(r))) unlock('relics');
  }

  private updatePickups(dt: number): void {
    const p = this.player;
    const pcx = p.x + p.w / 2;
    const pcy = p.y + p.h / 2;
    const box = this.hurtBox();
    for (const k of this.pickups) {
      if (k.taken) continue;
      k.t += dt;
      if (k.kind === 'relic') {
        // Rises, hangs in the air, then flies to you.
        if (k.t < 0.9) k.y -= dt * 22;
        else {
          k.x += (pcx - k.x) * Math.min(1, dt * 6);
          k.y += (pcy - k.y) * Math.min(1, dt * 6);
        }
        if (k.t > 0.9 && Math.hypot(pcx - k.x, pcy - k.y) < 8) {
          k.taken = true;
          this.grant(k.id!);
        }
        continue;
      }
      const dx = pcx - k.x;
      const dy = pcy - k.y;
      const d = Math.hypot(dx, dy) || 1;
      const pulled = k.kind === 'soul' && k.t > 0.45 && d < 80 && !this.dying;
      if (pulled) {
        const s = 900 * (1 - d / 80) + 220;
        k.vx += (dx / d) * s * dt;
        k.vy += (dy / d) * s * dt;
        k.vx *= Math.max(0, 1 - 4 * dt);
        k.vy *= Math.max(0, 1 - 4 * dt);
      } else k.vy = Math.min(300, k.vy + 620 * dt);
      k.x += k.vx * dt;
      k.y += k.vy * dt;
      if (!pulled && k.vy > 0 && this.groundAt(k.x, k.y)) {
        k.y = Math.floor(k.y / T) * T;
        k.vy = Math.abs(k.vy) < 40 ? 0 : -k.vy * 0.35;
        k.vx *= 0.6;
      }
      if (k.kind === 'soul' && k.t > 0.3 && d < 9) {
        k.taken = true;
        this.save.souls++;
        this.writeSave();
        if (this.time - this.soulSfxT > 0.05) {
          sfx('soul');
          this.soulSfxT = this.time;
        }
        this.burst(k.x, k.y, 2, SOUL, 30, 3, 0.3);
      } else if (k.kind === 'flask' && k.t > 0.3 && this.hp < this.maxHp && overlap(box, { x: k.x - 5, y: k.y - 11, w: 10, h: 11 })) {
        k.taken = true;
        this.hp = Math.min(this.maxHp, this.hp + 2);
        sfx('heal');
        for (let i = 0; i < 14; i++) this.fx.emit(pcx + (Math.random() - 0.5) * 10, p.y + p.h - Math.random() * 20, 0, -20 - Math.random() * 30, 0.9, i % 2 ? '#f6b462' : '#fde3a0', 1, 0);
      }
    }
    if (this.pickups.length > 60) this.pickups = this.pickups.filter((k) => !k.taken);
  }

  // ── Arena ────────────────────────────────────────────────────────────
  private setGate(col: number, closed: boolean): void {
    const g = this.gates.get(col);
    if (!g || g.closed === closed) return;
    g.closed = closed;
    const a = this.area.arena!;
    // Solid the moment it starts to fall; open once it has lifted halfway.
    if (closed) for (let r = a.rows[0]; r <= a.rows[1]; r++) this.cells[r * this.map.cols + col] = Cell.Solid;
    sfx('gate');
    this.feel.shake(0.2);
  }

  private updateArena(dt: number): void {
    const a = this.area.arena;
    if (!a) return;
    for (const [col, g] of this.gates) {
      const was = g.k;
      g.k = g.closed ? Math.min(1, g.k + dt * 3) : Math.max(0, g.k - dt * 1.6);
      if (!g.closed && was >= 0.5 && g.k < 0.5) for (let r = a.rows[0]; r <= a.rows[1]; r++) this.cells[r * this.map.cols + col] = Cell.Air;
      if (g.closed && was < 1 && g.k >= 1) this.burst(col * T + 8, (a.rows[1] + 1) * T - 2, 6, STONE, 50, 1, 0.5);
    }
    const boss = this.boss;
    if (!boss) return;
    const p = this.player;
    if (this.arena === 'idle' && !boss.dead && p.x > a.trigger && this.playerActive()) {
      this.arena = 'fight';
      this.setGate(a.gates[0], true);
      boss.wake();
      this.ui.showTitle('The Forgotten Guardian', 'Last of the Ember Order');
    }
    if (this.arena === 'fight' && !this.dying) this.hud.showBoss('The Forgotten Guardian', boss.hp / boss.maxHp);
  }

  /**
   * The Guardian is a wall of armour: you cannot stroll through it or hide
   * behind it, only dash past (the dash's i-frames carry you through).
   */
  private blockByBoss(): void {
    const boss = this.boss;
    if (!boss || boss.dead || !boss.awake || boss.state === 'charge' || this.dash || !this.playerActive()) return;
    const hb = boss.hurtbox();
    if (!hb) return;
    const p = this.player;
    if (p.x + p.w <= hb.x || p.x >= hb.x + hb.w || p.y + p.h <= hb.y + 6 || p.y >= hb.y + hb.h) return;
    const toLeft = p.x + p.w / 2 < boss.x;
    const x = toLeft ? hb.x - p.w : hb.x + hb.w;
    // Never shove the wanderer into a wall; if the way is shut, let them overlap.
    const probe = toLeft ? x + 1 : x + p.w - 1;
    if (this.solidAt(probe, p.y + 2) || this.solidAt(probe, p.y + p.h - 2)) return;
    p.x = x;
    if (toLeft ? p.vx > 0 : p.vx < 0) p.vx = 0;
  }

  private winBoss(): void {
    const a = this.area.arena;
    this.arena = 'won';
    this.save.guardian = true;
    this.writeSave();
    unlock('guardian');
    this.feel.slowmo(0.9, 0.35);
    this.ui.showTitle('Rest now, Guardian', 'The gate is open');
    if (a) {
      this.setGate(a.gates[0], false);
      this.setGate(a.gates[1], false);
    }
    if (this.boss) this.relicFrom(this.boss.x, this.boss.y - 30);
    this.later(() => this.hud.hideBoss(), 1400);
  }

  // ── Traps ────────────────────────────────────────────────────────────
  /** Timed spikes: 0 sheathed, 1 rising (warning) or retracting, 2 bared. */
  private spikePhase(c: number): 0 | 1 | 2 {
    const t = (this.time + c * 0.04) % 2.4;
    return t < 1.1 ? 0 : t < 1.5 ? 1 : t < 2.3 ? 2 : 1;
  }

  private updateTraps(dt: number): void {
    const p = this.player;
    const box = this.hurtBox();
    const cols = this.map.cols;
    // Crumbling slabs: crack under your weight, fall, return.
    for (const s of this.crumbles) {
      s.t += dt;
      const onIt = p.grounded && Math.abs(p.y + p.h - s.r * T) < 1.5 && p.x + p.w > s.c * T && p.x < s.c * T + T;
      if (s.state === 0 && onIt) {
        s.state = 1;
        s.t = 0;
        sfx('crumble');
        // Both halves of a two-tile slab go together.
        for (const o of this.crumbles) if (o !== s && o.r === s.r && Math.abs(o.c - s.c) === 1 && o.state === 0) {
          o.state = 1;
          o.t = 0;
        }
      } else if (s.state === 1 && s.t > 0.5) {
        s.state = 2;
        s.t = 0;
        this.cells[s.r * cols + s.c] = Cell.Air;
        this.burst(s.c * T + 8, s.r * T + 4, 6, STONE, 50, 4, 0.8);
      } else if (s.state === 2 && s.t > 3) {
        const blocked = p.x + p.w > s.c * T && p.x < s.c * T + T && p.y < s.r * T + 8 && p.y + p.h > s.r * T;
        if (!blocked) {
          s.state = 0;
          s.t = 0;
          this.cells[s.r * cols + s.c] = Cell.OneWay;
        }
      }
    }
    if (this.cracked.shake > 0) this.cracked.shake -= dt;

    if (!this.playerActive() || this.returning) return;
    // Spikes: pits send you back to solid ground; timed spikes bounce you off.
    for (const s of this.spikes) {
      if (s.timed && this.spikePhase(s.c) !== 2) continue;
      if (!overlap(box, { x: s.c * T + 2, y: s.r * T + 8, w: T - 4, h: 8 })) continue;
      if (s.timed) {
        if (this.vulnerable) {
          this.hurtPlayer(1, s.c * T + 8);
          p.vy = -230;
        }
      } else {
        const wasAlive = this.hp > 0;
        if (this.vulnerable || this.inv > 0) {
          if (this.vulnerable) this.hurtPlayer(1, s.c * T + 8);
          if (wasAlive && this.hp > 0) this.pitReturn();
        }
      }
      break;
    }
    // Pendulums.
    for (const e of this.ents) {
      if (e.kind !== 'blade' || Math.abs(e.x - p.x) > 140) continue;
      const [hx, hy] = this.bladeHead(e);
      const nx = Math.max(box.x, Math.min(hx, box.x + box.w));
      const ny = Math.max(box.y, Math.min(hy, box.y + box.h));
      if (Math.hypot(hx - nx, hy - ny) < 9 && this.vulnerable) {
        // Knocked along with the swing.
        const moving = Math.sign(Math.cos((this.time / (e.period ?? 2) + (e.offset ?? 0)) * Math.PI * 2)) || 1;
        this.hurtPlayer(1, hx - moving * 20);
      }
    }
  }

  /** Pendulum blade head (cutting edge centre) and its angle. */
  private bladeHead(e: EntityDef): [number, number, number] {
    const a = (e.amp ?? 0.8) * Math.sin((this.time / (e.period ?? 2) + (e.offset ?? 0)) * Math.PI * 2);
    const len = (e.len ?? 80) + 8;
    return [e.x + Math.sin(a) * len, e.y + Math.cos(a) * len, a];
  }

  private pitReturn(): void {
    this.returning = true;
    this.fade = {
      a: 0,
      dir: 1,
      then: () => {
        const p = this.player;
        p.x = this.safe.x;
        p.y = this.safe.y;
        p.vx = 0;
        p.vy = 0;
        this.prev.x = p.x;
        this.prev.y = p.y;
        this.returning = false;
      },
    };
  }

  // ── Simulation ───────────────────────────────────────────────────────
  private update(dt: number): void {
    const p = this.player;
    this.ui.tick(dt, this.reduced);
    if (this.feel.hitstop > 0) {
      // Frozen frames on impact; inputs keep buffering through them.
      this.feel.hitstop -= dt;
      this.prev.x = p.x;
      this.prev.y = p.y;
      this.prev.cam = this.cam.x;
      return;
    }
    this.prev.x = p.x;
    this.prev.y = p.y;
    this.prev.cam = this.cam.x;
    const sdt = dt * this.feel.timeScale;
    this.time += sdt;
    this.feel.update(dt);
    const inp = this.input;

    // Fade transitions
    if (this.fade.dir !== 0) {
      this.fade.a += this.fade.dir * dt * (this.returning ? 5 : 4);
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

    if (this.dying) {
      this.dying.t += dt;
      if (this.dying.t > 2.3 && this.fade.dir === 0) this.enter(this.checkpoint.area, this.checkpoint.spawn, true, true);
    }
    if (this.resting > 0) this.resting -= sdt;
    this.inv = Math.max(0, this.inv - sdt);
    this.hurtT = Math.max(0, this.hurtT - sdt);
    this.shoveT = Math.max(0, this.shoveT - sdt);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    this.dashCd = Math.max(0, this.dashCd - sdt);
    this.dashShield = Math.max(0, this.dashShield - sdt);
    this.atkBuffer = Math.max(0, this.atkBuffer - sdt);
    this.dashBuffer = Math.max(0, this.dashBuffer - sdt);

    const locked = this.ui.busy || this.fade.dir > 0 || this.sitting || this.resting > 0 || Boolean(this.dying);
    const stunned = this.hurtT > 0 || this.shoveT > 0;
    // Find the nearest interactable before handling input.
    this.near = null;
    if (!locked && !this.atk && !this.dash) {
      let best = 9999;
      const cx = p.x + p.w / 2;
      for (const e of this.ents) {
        if (!INTERACTIVE.has(e.kind) || (e.kind === 'chest' && e.opened && !e.panel)) continue;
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
    let hint = this.near ? `${this.ui.isTouch ? 'Act' : 'E'} — ${this.near.verb ?? 'Interact'}${this.near.name ? ` · ${this.near.name}` : ''}` : null;
    // A first-time control tip fills the hint bar while nothing is in reach.
    if (this.tip) {
      this.tip.t -= dt;
      if (this.tip.t <= 0 || this.tip.done()) this.tip = null;
      else if (!hint && !locked) hint = this.tip.text;
    }
    this.ui.setHint(hint);

    // Player control
    let move = 0;
    if (!locked && !stunned) {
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
      if (inp.wasPressed('attack')) this.atkBuffer = 0.16;
      if (inp.wasPressed('dash')) this.dashBuffer = 0.12;
    }
    if (p.grounded) this.airDash = true;
    const canAct = !locked && !stunned;
    if (canAct && this.dashBuffer > 0 && !this.dash && this.dashCd <= 0 && (p.grounded || this.airDash)) this.startDash(move || this.facing);
    else if (canAct && this.atkBuffer > 0 && !this.dash && (!this.atk || this.atk.t >= ATK_CHAIN)) {
      if (move) this.facing = move;
      this.startAttack();
    }

    const run = PHYS.run * (this.has('wanderers-grace') ? 1.15 : 1);
    if (this.dash) {
      const d = this.dash;
      d.t += sdt;
      p.vx = d.dir * DASH_SPEED;
      p.vy = 0;
      this.ghostT -= sdt;
      if (this.ghostT <= 0) {
        this.ghostT = 0.028;
        this.ghosts.push({ key: `hero.dash.${Math.floor(d.t * 20) % 2}`, x: p.x + p.w / 2, y: p.y + p.h + 1, flip: d.dir < 0, life: 0.22 });
      }
      if (d.t >= DASH_TIME) {
        this.dash = null;
        p.vx = d.dir * run;
        this.dashCd = (this.has('phantom-sigil') ? 0.28 : 0.45) * (this.blessing === 'wind' ? 0.5 : 1);
      }
    } else if (stunned || this.dying) {
      const dmp = PHYS.decel * sdt * 0.35;
      p.vx = Math.abs(p.vx) <= dmp ? 0 : p.vx - Math.sign(p.vx) * dmp;
    } else {
      const control = p.grounded ? 1 : PHYS.airControl;
      // Planting your feet to swing slows you down.
      const cap = this.atk && p.grounded && this.atk.t < ATK_DONE ? run * 0.35 : run;
      if (move !== 0) {
        p.vx += move * PHYS.accel * control * sdt;
        p.vx = Math.max(-cap, Math.min(cap, p.vx));
        if (!this.atk) this.facing = move;
      } else {
        const d = PHYS.decel * sdt * (p.grounded ? 1 : 0.4);
        p.vx = Math.abs(p.vx) <= d ? 0 : p.vx - Math.sign(p.vx) * d;
      }
      if (Math.abs(p.vx) > cap) p.vx = Math.sign(p.vx) * Math.max(cap, Math.abs(p.vx) - PHYS.decel * sdt);
    }

    if (!this.dash) {
      this.coyote = p.grounded ? PHYS.coyote : Math.max(0, this.coyote - sdt);
      this.buffer = Math.max(0, this.buffer - sdt);
      if (this.buffer > 0 && this.coyote > 0 && !locked && !stunned) {
        p.vy = -PHYS.jump;
        this.buffer = 0;
        this.coyote = 0;
        // A jump cancels the tail of a swing.
        if (this.atk && this.atk.t >= ATK_END_ACTIVE) this.atk = null;
        sfx('jump');
      }
      if (p.vy < -PHYS.jumpCut && !inp.isDown('jump') && !inp.isDown('up') && !stunned) p.vy = -PHYS.jumpCut;
      // Heavier fall and a brief float at the apex make jumps land crisply.
      const holding = inp.isDown('jump') || inp.isDown('up');
      const gravity = p.vy > 0 ? PHYS.gravity * 1.35 : Math.abs(p.vy) < 45 && holding ? PHYS.gravity * 0.55 : PHYS.gravity;
      p.vy = Math.min(PHYS.maxFall, p.vy + gravity * sdt);
    }

    const landed = moveBody(p, sdt, this.map);
    if (this.dash && p.vx === 0) {
      // Dashed into a wall.
      this.dash = null;
      this.dashCd = 0.3;
    }
    if (landed) {
      sfx('land');
      for (let i = 0; i < 5; i++) this.fx.emit(p.x + p.w / 2 + (Math.random() - 0.5) * 8, p.y + p.h - 1, (Math.random() - 0.5) * 40, -20 - Math.random() * 20, 0.35, '#50515f', 1, 1);
    }
    // Remember the last solid footing (for pits).
    if (p.grounded && !this.returning && !this.dying) {
      const row = Math.floor((p.y + p.h + 1) / T);
      const l = Math.floor((p.x + 1) / T);
      const rr = Math.floor((p.x + p.w - 1) / T);
      const cols = this.map.cols;
      if (row < this.map.rows && this.cells[row * cols + l] === Cell.Solid && this.cells[row * cols + rr] === Cell.Solid) {
        this.safe.x = p.x;
        this.safe.y = p.y;
      }
    }

    // The blade.
    if (this.atk) {
      this.atk.t += sdt;
      this.resolveBlade();
      if (this.atk && this.atk.t >= ATK_DONE) this.atk = null;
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

    // The world reacts.
    this.updateArena(sdt);
    this.updateTraps(sdt);
    const awakeL = this.cam.x - 200;
    const awakeR = this.cam.x + this.r.w + 200;
    for (const f of this.foes) {
      // Only foes near the screen think; the Guardian always does once awake.
      if ((f.x < awakeL || f.x > awakeR) && !(f.isBoss && this.arena === 'fight')) continue;
      f.update(sdt, this.api);
      const hit = f.attackBox();
      if (hit && overlap(hit, this.hurtBox())) this.hurtPlayer(f.damage, f.x);
    }
    if (this.foes.some((f) => f.gone)) this.foes = this.foes.filter((f) => !f.gone);
    this.blockByBoss();
    for (const s of this.shocks) {
      s.t += sdt;
      s.x += s.dir * 125 * sdt;
      if (this.solidAt(s.x + s.dir * 6, s.y - 4)) s.t = 99;
      if (s.t < 1.6 && overlap({ x: s.x - 6, y: s.y - 10, w: 12, h: 10 }, this.hurtBox())) this.hurtPlayer(1, s.x - s.dir * 10);
      if (Math.random() < sdt * 30) this.fx.emit(s.x, s.y - 2, -s.dir * 20, -20, 0.4, '#f6b462', 1, 0);
    }
    if (this.shocks.length) this.shocks = this.shocks.filter((s) => s.t < 1.6);
    this.updatePickups(sdt);
    for (const g of this.ghosts) g.life -= sdt;
    if (this.ghosts.length) this.ghosts = this.ghosts.filter((g) => g.life > 0);

    // Animation
    const prevFrame = this.anim.frame;
    let name: string;
    if (this.dying) name = 'death';
    else if (stunned) name = 'hurt';
    else if (this.dash) name = 'dash';
    else if (this.atk) name = 'attack';
    else if (this.sitting || this.resting > 0) name = 'sit';
    else name = !p.grounded ? (p.vy < 0 ? 'jump' : 'fall') : Math.abs(p.vx) > 8 ? 'walk' : 'idle';
    if (name !== this.anim.name) this.anim = { name, frame: 0, t: 0 };
    // The walk cycle advances with distance covered (its cadence is tuned to the base run
    // speed), so feet never skate while speeding up, slowing down or under Wanderer's Grace.
    this.anim.t += name === 'walk' ? (sdt * Math.abs(p.vx)) / PHYS.run : sdt;
    if (name === 'attack') this.anim.frame = this.atk!.t < ATK_ACTIVE ? 0 : this.atk!.t < ATK_END_ACTIVE + 0.03 ? 1 : 2;
    else if (name === 'dash') this.anim.frame = Math.floor(this.dash!.t * 20) % 2;
    else if (name === 'death') this.anim.frame = this.dying!.t < 0.3 ? 0 : this.dying!.t < 0.6 ? 1 : 2;
    else if (name === 'hurt') this.anim.frame = 0;
    else {
      const rate = name === 'walk' ? 0.09 : name === 'sit' ? 0.8 : 0.42;
      const count = name === 'walk' ? 6 : name === 'idle' ? 4 : name === 'sit' ? 2 : 1;
      if (this.anim.t > rate) {
        this.anim.t -= rate;
        this.anim.frame = (this.anim.frame + 1) % count;
      }
    }
    if (name === 'walk' && prevFrame !== this.anim.frame && (this.anim.frame === 1 || this.anim.frame === 4)) sfx('step');

    for (const e of this.ents) if (e.opened && e.openT < 1) e.openT += sdt * 5;

    // Camera with a gentle look-ahead that eases when you turn around.
    this.look += (this.facing * 24 - this.look) * Math.min(1, dt * 3);
    const target = p.x + p.w / 2 - this.r.w / 2 + this.look;
    const bounded = this.clampCam(target);
    this.camFollows = bounded === target;
    this.cam.x += (bounded - this.cam.x) * Math.min(1, dt * 7);
    this.cam.y = this.camY();
    if (this.area.outdoor) this.ui.setMinimapPlayer((p.x + p.w / 2) / (this.area.cols * T));

    this.hud.update({
      visible: this.area.theme === 'crypt' || this.save.souls > 0 || this.save.relics.length > 0,
      hearts: this.area.theme === 'crypt',
      hp: this.hp,
      maxHp: this.maxHp,
      ward: this.ward,
      souls: this.save.souls,
      relics: this.save.relics,
    });

    this.emitAmbient(sdt);
    this.fx.update(sdt, this.time);
    inp.endFrame();
  }

  private clampCam(x: number): number {
    let min = 0;
    let max = this.area.cols * T - this.r.w;
    const a = this.area.arena;
    if (a && this.arena === 'fight') {
      // Frame the whole chamber during the fight when it fits.
      const l = a.gates[0] * T - 8;
      const r = (a.gates[1] + 1) * T + 8;
      if (r - l <= this.r.w) min = max = Math.round((l + r) / 2 - this.r.w / 2);
      else {
        min = Math.max(min, l);
        max = Math.min(max, r - this.r.w);
      }
    }
    return max <= min ? (max <= 0 && !a ? Math.round(max / 2) : min) : Math.max(min, Math.min(max, x));
  }

  private burst(x: number, y: number, n: number, colors: readonly string[], speed: number, kind: 1 | 3 | 4 = 3, life = 0.5): void {
    const count = this.reduced ? Math.ceil(n / 2) : n;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.35 + Math.random() * 0.65);
      this.fx.emit(x, y, Math.cos(a) * s, Math.sin(a) * s - (kind === 3 ? 0 : speed * 0.4), life * (0.6 + Math.random() * 0.6), colors[i % colors.length], 1, kind);
    }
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
      else if (e.kind === 'shrine' && e.lit && Math.random() < dt * 6 * rate)
        this.fx.emit(e.x + 6 + (Math.random() - 0.5) * 4, e.y - 26, (Math.random() - 0.5) * 8, -18 - Math.random() * 16, 1.2, '#f6b462', 1, 0);
      else if (e.sprite === 'prop.mushroom' && Math.random() < dt * 0.8 * rate)
        this.fx.emit(e.x + (Math.random() - 0.5) * 10, e.y - 8, (Math.random() - 0.5) * 4, -6, 2.4, '#b39cd0', 1, 2);
    }
    // Dust sifting from the hollow wall gives it away to the patient eye.
    if (!this.cracked.broken && Math.random() < dt * 1.2 * rate)
      for (const d of this.dyn)
        if (d.ch === 'X' && d.r === 5 && Math.abs(d.c * T - this.player.x) < 200) this.fx.emit(d.c * T + 4 + Math.random() * 8, d.r * T + 15, 0, 10, 1.4, '#6a6976', 1, 1);
    if (this.area.outdoor && Math.random() < dt * 1.5 * rate)
      this.fx.emit(this.cam.x + Math.random() * this.r.w, this.cam.y + this.r.h * (0.45 + Math.random() * 0.35), 0, 0, 5 + Math.random() * 4, '#e3c891', 1, 2);
    if (this.area.theme === 'crypt' && Math.random() < dt * 2 * rate)
      this.fx.emit(this.cam.x + Math.random() * this.r.w, this.cam.y + this.r.h * (0.2 + Math.random() * 0.6), 0, 0, 6, '#8f8676', 1, 2);
  }

  // ── Render caches ────────────────────────────────────────────────────
  /** Paints every static tile (and the crypt's back wall) once per area visit. */
  private buildCaches(): void {
    const a = this.area;
    const W = a.cols * T;
    const H = a.rows * T;
    const make = () => {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d')!;
      g.imageSmoothingEnabled = false;
      return { c, g };
    };
    const atlas = this.img.atlas;
    const put = (g: CanvasRenderingContext2D, key: string, x: number, y: number, alpha = 1) => {
      const f = FRAMES[key];
      if (!f) return;
      if (alpha !== 1) g.globalAlpha = alpha;
      g.drawImage(atlas, f[0], f[1], f[2], f[3], Math.round(x), Math.round(y), f[2], f[3]);
      if (alpha !== 1) g.globalAlpha = 1;
    };
    const tiles = a.tiles;
    const at = (c: number, r: number) => tiles[r]?.[c] ?? (r < 0 ? '.' : 'B');
    const solid = (ch: string) => ch === '#' || ch === 'B' || ch === 'F' || ch === 'X' || ch === 'I';

    const fore = make();
    for (let r = 0; r < a.rows; r++)
      for (let c = 0; c < a.cols; c++) {
        const ch = tiles[r][c];
        if (ch === '.' || ch === 'C' || ch === 'X' || ch === 'G' || ch === 't' || ch === 'I') continue;
        const x = c * T;
        const y = r * T;
        const v = tileHash(c, r) % 3;
        const q = (r & 1) * 2 + (c & 1);
        const above = at(c, r - 1);
        const open = !solid(above);
        if (a.theme === 'kingdom') {
          if (ch === '#') {
            const left = at(c - 1, r) === '.';
            const right = at(c + 1, r) === '.';
            let key: string;
            if (open) key = left ? 'tile.ground-top-l' : right ? 'tile.ground-top-r' : `tile.ground-top-${v}`;
            else if (left) key = 'tile.ground-side-l';
            else if (right) key = 'tile.ground-side-r';
            else {
              let depth = 0;
              while (depth < 3 && at(c, r - depth - 1) === '#') depth++;
              key = depth >= 2 ? `tile.ground-deep-${v}` : tileHash(r, c) % 17 === 0 ? 'tile.ground-bone' : `tile.ground-${v}`;
            }
            put(fore.g, key, x, y);
            if (above === '.' && (c * 13 + r) % 4 !== 0) put(fore.g, `tile.tuft-${(c * 5) % 3}`, x, y - 7);
          } else if (ch === 'B') put(fore.g, open ? `tile.crypt-floor-${v}` : `tile.crypt-wall-2-${q}`, x, y);
          else if (ch === '=') put(fore.g, 'tile.plank', x, y);
        } else if (a.theme === 'crypt') {
          if (ch === '#' || ch === 'B') {
            put(fore.g, open ? `tile.crypt-floor-${v}` : ch === 'B' ? `tile.crypt-wall-2-${q}` : `tile.crypt-wall-1-${q}`, x, y);
            // Exposed faces get a hard edge; overhangs a shadow and drips.
            fore.g.fillStyle = '#08090d';
            if (!solid(at(c - 1, r))) fore.g.fillRect(x, y + (open ? 2 : 0), 1, T - (open ? 2 : 0));
            if (!solid(at(c + 1, r))) fore.g.fillRect(x + T - 1, y + (open ? 2 : 0), 1, T - (open ? 2 : 0));
            if (r + 1 < a.rows && !solid(at(c, r + 1))) put(fore.g, 'tile.crypt-under', x, y + T);
          } else if (ch === '=') put(fore.g, 'tile.ledge', x, y);
          else if (ch === '^') put(fore.g, 'tile.spikes-2', x, y + T - 12);
        } else {
          // Under a hall's floor: plain foundation, no buried bones or roots.
          if (ch === '#') put(fore.g, open ? `tile.ground-top-${v}` : `tile.ground-deep-${v}`, x, y);
          else if (ch === 'F') put(fore.g, at(c, r - 1) === 'F' ? `tile.ground-deep-${v}` : 'tile.floor', x, y);
          else if (ch === 'B') put(fore.g, 'tile.block', x, y);
          else if (ch === '=') put(fore.g, 'tile.plank', x, y);
          if (ch === '#' && above === '.' && (c * 13 + r) % 4 !== 0) put(fore.g, `tile.tuft-${(c * 5) % 3}`, x, y - 7);
        }
      }
    this.tileCache = fore.c;

    this.backCache = null;
    if (a.theme !== 'crypt') return;
    // The crypt's far wall: big worn stones, pillars, ossuary niches, cobwebs.
    const back = make();
    const g = back.g;
    const [sky0, sky1] = a.sky ?? [-1, -2];
    // In the cloister the wall has fallen: a ragged top edge per column.
    const brokenTop = (c: number) => (c < sky0 || c > sky1 ? 0 : 3 + ((c * 7) % 5 === 0 ? 2 : (c * 3) % 4 === 0 ? 1 : 0) + Math.round(Math.sin(c * 0.7) * 1.2));
    for (let c = 0; c < a.cols; c++)
      for (let r = brokenTop(c); r < a.rows; r++) put(g, `tile.crypt-wall-0-${(r & 1) * 2 + (c & 1)}`, c * T, r * T);
    for (let c = sky0; c <= sky1; c++) {
      // Broken wall top: a lit lip catching the moon.
      const r = brokenTop(c);
      g.fillStyle = '#2e2f3c';
      g.fillRect(c * T, r * T, T, 1);
      g.fillStyle = '#14151d';
      g.fillRect(c * T, r * T + 1, T, 1);
    }
    // Pillars every 9 columns where the wall stands to the vault.
    const shaft = FRAMES['prop.pillar-shaft.0'];
    for (let c = 4; c < a.cols - 2; c += 9) {
      if (c >= sky0 - 1 && c <= sky1 + 1) continue;
      let r0 = 0;
      while (r0 < a.rows && solid(at(c, r0))) r0++;
      let r1 = r0;
      while (r1 < a.rows && !solid(at(c, r1))) r1++;
      if (r1 - r0 < 4 || !shaft) continue;
      const x = c * T;
      for (let y = r0 * T; y < r1 * T; y += T) put(g, 'prop.pillar-shaft.0', x, y);
      put(g, 'prop.pillar-cap.0', x - 2, r0 * T);
      put(g, 'prop.pillar-base.0', x - 2, r1 * T - 8);
      put(g, 'prop.cobweb.0', x + 14, r0 * T);
    }
    // Ossuary niches in the corridors.
    for (let c = 2; c < a.cols - 2; c++) {
      if (c >= sky0 - 1 && c <= sky1 + 1) continue;
      if ((c * 5) % 7 > 1 || (c + 4) % 9 < 2) continue;
      for (const r of [7, 9]) {
        if (solid(at(c, r)) || solid(at(c, r + 1)) || solid(at(c, r - 1))) continue;
        if (r === 7 && (c * 3) % 5 === 0) continue;
        put(g, `prop.niche.${(c + r) % 2}`, c * T, r * T);
      }
    }
    // Shadow gathers under the vault.
    const shade = g.createLinearGradient(0, 0, 0, 8 * T);
    shade.addColorStop(0, 'rgba(5,6,9,0.7)');
    shade.addColorStop(1, 'rgba(5,6,9,0)');
    g.fillStyle = shade;
    g.fillRect(0, 0, W, 8 * T);
    this.backCache = back.c;
  }

  /** Copies the visible part of a world-sized cache to the screen. */
  private blitCache(cache: HTMLCanvasElement, camX: number, camY: number): void {
    const { ctx, w, h } = this.r;
    const sx = Math.max(0, camX);
    const sy = Math.max(0, camY);
    const sw = Math.min(cache.width, camX + w) - sx;
    const sh = Math.min(cache.height, camY + h) - sy;
    if (sw <= 0 || sh <= 0) return;
    ctx.drawImage(cache, sx, sy, sw, sh, sx - camX, sy - camY, sw, sh);
  }

  // ── Rendering ────────────────────────────────────────────────────────
  private render(alpha = 1): void {
    if (!this.area) return;
    const { ctx, w, h } = this.r;
    const a = Math.min(1, Math.max(0, alpha));
    const p = this.player;
    const px = this.prev.x + (p.x - this.prev.x) * a;
    const py = this.prev.y + (p.y - this.prev.y) * a;
    const [sx, sy] = this.feel.offset(this.time);
    const camF = this.prev.cam + (this.cam.x - this.prev.cam) * a;
    // While following, the camera keeps a whole-pixel offset from the wanderer's rounded
    // position; rounded separately the two drift apart and the sprite shivers a pixel
    // every other frame. Against a bound it simply rounds.
    const camX = (this.camFollows ? Math.round(px) - Math.round(px - camF) : Math.round(camF)) + sx;
    const camY = Math.round(this.cam.y) + sy;
    const t = this.time;
    const crypt = this.area.theme === 'crypt';

    if (this.area.outdoor) this.drawOutdoorBackdrop(camX, camY);
    else if (crypt) this.drawCryptBackdrop(camX, camY);
    else this.drawInteriorBackdrop(camX, camY);

    // Back entities (facades, shelves, windows…)
    for (const e of this.ents) if (e.back) this.drawEnt(e, camX, camY, t);
    if (this.tileCache) this.blitCache(this.tileCache, camX, camY);
    this.drawDynamicTiles(camX, camY);
    for (const e of this.ents) if (!e.back) this.drawEnt(e, camX, camY, t);
    this.drawPickups(camX, camY, t);

    for (const f of this.foes) if (f.x > camX - 60 && f.x < camX + w + 60) f.draw(this.r, camX, camY, t);
    for (const s of this.shocks) this.r.drawFeet(`fx.shock.${Math.floor(s.t * 14) % 3}`, s.x - camX, s.y - camY + 1, s.dir < 0);

    // Player: afterimages, the wanderer (blinking while untouchable), the slash.
    for (const g of this.ghosts) this.r.drawFeet(g.key, g.x - camX, g.y - camY, g.flip, Math.max(0, g.life / 0.22) * 0.55, '#8a71a8');
    const blink = this.inv > 0 && !this.dying && Math.floor(this.inv * 14) % 2 === 0;
    const key = `hero.${this.anim.name}.${this.anim.frame}`;
    const heroX = px + p.w / 2 - camX;
    const heroY = py + p.h - camY + 1;
    this.r.drawFeet(key, heroX, heroY, this.facing < 0, blink ? 0.35 : 1);
    if (this.hurtT > 0.12) this.r.drawFeet(key, heroX, heroY, this.facing < 0, 0.7, '#c45a47');
    if (this.atk && this.atk.t >= ATK_ACTIVE && this.atk.t < 0.21) {
      // The full crescent holds through the impact freeze so the hit reads.
      const at = this.atk.t;
      const f = at >= ATK_END_ACTIVE ? 2 : at >= 0.067 || this.atk.hit.size > 0 ? 1 : 0;
      const sy2 = py + p.h / 2 - 17 - camY;
      if (this.atk.dir > 0) this.r.draw(`fx.slash.${f}`, px + p.w / 2 - 1 - camX, sy2);
      else this.r.draw(`fx.slash.${f}`, px + p.w / 2 - 33 - camX, sy2, true);
    }

    this.fx.draw(ctx, camX, camY, t);

    // Light
    const flick = Math.sin(t * 9) * 0.04 + Math.sin(t * 23) * 0.03;
    if (crypt) this.drawDarkness(camX, camY, px, py, flick);
    this.r.glow('glow.lantern', px + p.w / 2 + this.facing * 7 - camX, py + 16 - camY, 0.55 + flick);
    for (const e of this.ents) {
      if (e.x < camX - 80 || e.x > camX + w + 80) continue;
      if (e.kind === 'bonfire') this.r.glow('glow.fire', e.x - camX, e.y - 14 - camY, 0.85 + flick * 2);
      else if (e.kind === 'torch') this.r.glow('glow.torch', e.x - camX, e.y - 14 - camY, 0.7 + flick);
      else if (e.kind === 'lamp') this.r.glow('glow.torch', e.x - camX, e.y - 40 - camY, 0.6 + flick);
      else if (e.kind === 'wisp' || e.kind === 'lectern') this.r.glow('glow.mystic', e.x - camX, e.y - (e.kind === 'wisp' ? 6 : 20) - camY, 0.55 + Math.sin(t * 2 + e.phase) * 0.12);
      else if (e.kind === 'milestone' && e.read) this.r.glow('glow.mystic', e.x - camX, e.y - 10 - camY, 0.35);
      else if (e.kind === 'facade' && e.sprite === 'facade.forge') this.r.glow('glow.fire', e.x - camX, e.y - 16 - camY, 0.4 + flick);
      else if (e.kind === 'shrine' && e.lit) this.r.glow('glow.fire', e.x + 6 - camX, e.y - 24 - camY, 0.55 + flick * 2);
      else if (e.glow || e.kind === 'tablet') this.r.glow('glow.soul', e.x - camX, e.y - 6 - camY, 0.35 + Math.sin(t * 2 + e.phase) * 0.1);
    }
    for (const k of this.pickups) {
      if (k.taken || k.x < camX - 20 || k.x > camX + w + 20) continue;
      if (k.kind === 'soul') this.r.glow('glow.soul', k.x - camX, k.y - 5 - camY, 0.5);
      else if (k.kind === 'relic') this.r.glow('glow.fire', k.x - camX, k.y - camY, 0.6 + Math.sin(t * 6) * 0.15);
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

    // Vignette, the sting of a wound, and fading to black.
    if (!this.vignette) this.vignette = this.makeVignette(w, h, 'rgba(5,6,9,0)', 'rgba(5,6,9,0.55)');
    ctx.drawImage(this.vignette, 0, 0);
    const low = this.hp === 1 && !this.dying && this.area.theme === 'crypt' ? 0.18 + Math.sin(t * 4) * 0.08 : 0;
    const sting = Math.max(low, this.hurtFlash, this.dying ? Math.min(0.85, this.dying.t * 0.6) : 0);
    if (sting > 0) {
      if (!this.hurtVignette) this.hurtVignette = this.makeVignette(w, h, 'rgba(98,36,39,0)', 'rgba(98,36,39,0.85)');
      ctx.globalAlpha = Math.min(1, sting);
      ctx.drawImage(this.hurtVignette, 0, 0);
      ctx.globalAlpha = 1;
    }

    if (this.fade.a > 0) {
      ctx.globalAlpha = this.fade.a;
      ctx.fillStyle = '#050609';
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }
  }

  /** The crypt's darkness with every light cut out of it. */
  private drawDarkness(camX: number, camY: number, px: number, py: number, flick: number): void {
    const { ctx, w, h } = this.r;
    const L = this.lighting;
    const p = this.player;
    L.begin(w, h, this.area.dark ?? 0.8);
    if (this.area.sky) {
      const x0 = this.area.sky[0] * T - camX;
      const x1 = (this.area.sky[1] + 1) * T - camX;
      if (x1 > 0 && x0 < w) {
        L.shaft(x0 - 24, x1 + 24, 0.25);
        L.shaft(x0, x1, 0.6);
      }
    }
    L.light(px + p.w / 2 + this.facing * 4 - camX, py + 10 - camY, 94 + flick * 30, 1);
    for (const e of this.ents) {
      if (e.x < camX - 90 || e.x > camX + w + 90) continue;
      if (e.kind === 'torch') L.light(e.x - camX, e.y - 14 - camY, 68 + flick * 40, 0.95);
      else if (e.kind === 'shrine') L.light(e.x + 6 - camX, e.y - 24 - camY, e.lit ? 70 : 26, e.lit ? 1 : 0.5);
      else if (e.glow) L.light(e.x - camX, e.y - 6 - camY, e.glow[0], e.glow[1]);
      else if (e.kind === 'tablet' || (e.kind === 'chest' && !e.opened)) L.light(e.x - camX, e.y - 10 - camY, 18, 0.45);
    }
    const lights = this.lights;
    lights.length = 0;
    for (const f of this.foes) if (f.x > camX - 60 && f.x < camX + w + 60) f.lights(lights);
    for (const [x, y, r, s] of lights) L.light(x - camX, y - camY, r, s);
    for (const k of this.pickups) if (!k.taken && k.kind !== 'flask') L.light(k.x - camX, k.y - 5 - camY, k.kind === 'relic' ? 40 : 12, 0.7);
    for (const s of this.shocks) L.light(s.x - camX, s.y - 6 - camY, 22, 0.8);
    if (this.atk && this.atk.t >= ATK_ACTIVE && this.atk.t < ATK_END_ACTIVE)
      L.light(px + p.w / 2 + this.atk.dir * 16 - camX, py + 10 - camY, 40, 0.6);
    if (!this.cracked.broken)
      for (const d of this.dyn) if (d.ch === 'X' && d.r === 4) L.light(d.c * T + 8 - camX, d.r * T + 8 - camY, 14, 0.35);
    // Ledges, slabs and floors keep a faint lit lip, so the way stays readable beyond your lantern.
    for (const [x, y, len] of this.rims) if (x + len > camX && x < camX + w) L.edge(x - camX, y - camY, len, RIM);
    for (const s of this.crumbles)
      if (s.state < 2 && s.c * T + T > camX && s.c * T < camX + w) L.edge(s.c * T + 1 - camX, s.r * T - camY, T - 2, RIM);
    L.end(ctx);
    void h;
  }

  private drawDynamicTiles(camX: number, camY: number): void {
    const w = this.r.w;
    const inView = (c: number) => c * T > camX - T && c * T < camX + w + T;
    for (const d of this.dyn) {
      if (!inView(d.c)) continue;
      const x = d.c * T - camX;
      const y = d.r * T - camY;
      const q = (d.r & 1) * 2 + (d.c & 1);
      if (d.ch === 'I') this.r.draw(this.tileArtAbove(d.c, d.r) ? `tile.crypt-floor-${(d.c * 7 + d.r * 3) % 3}` : `tile.crypt-wall-2-${q}`, x, y, false, this.illusoryFound ? 0.45 : 1);
      else if (d.ch === 'X') {
        const jitter = this.cracked.shake > 0 && !this.reduced ? Math.round(Math.sin(this.time * 80)) : 0;
        this.r.draw(`tile.crypt-cracked-${this.cracked.hits > 0 ? 1 : 0}`, x + jitter, y);
      } else if (d.ch === 't') {
        const phase = this.spikePhase(d.c);
        const rattle = phase === 1 && !this.reduced ? Math.round(Math.sin(this.time * 70)) : 0;
        this.r.draw(`tile.spikes-${phase}`, x + rattle, y + T - 12);
      }
    }
    for (const s of this.crumbles) {
      if (!inView(s.c)) continue;
      const x = s.c * T - camX;
      const y = s.r * T - camY;
      if (s.state === 0) this.r.draw('tile.crumble-0', x, y);
      else if (s.state === 1) this.r.draw(s.t > 0.25 ? 'tile.crumble-2' : 'tile.crumble-1', x + (this.reduced ? 0 : Math.round(Math.sin(this.time * 60 + s.c))), y);
      else if (s.t < 0.5) this.r.draw('tile.crumble-2', x, y + s.t * s.t * 400, false, 1 - s.t * 2);
      else if (s.t > 2.6) this.r.draw('tile.crumble-0', x, y, false, Math.min(1, (s.t - 2.6) / 0.4) * 0.5);
    }
    const a = this.area.arena;
    if (a)
      for (const [col, g] of this.gates) {
        if (!inView(col) || g.k <= 0) continue;
        const x = col * T - camX;
        const top = a.rows[0] * T - camY;
        const height = (a.rows[1] - a.rows[0] + 1) * T;
        const shown = Math.round(height * g.k);
        const ctx = this.r.ctx;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, top, T, shown + 4);
        ctx.clip();
        for (let yy = top + shown - height; yy < top + shown; yy += T) this.r.draw('tile.gate', x, yy);
        this.r.draw('tile.gate-foot', x, top + shown);
        ctx.restore();
      }
  }

  private tileArtAbove(c: number, r: number): boolean {
    const above = this.area.tiles[r - 1]?.[c] ?? '.';
    return above === '.' || above === '=';
  }

  private drawPickups(camX: number, camY: number, t: number): void {
    const w = this.r.w;
    for (const k of this.pickups) {
      if (k.taken || k.x < camX - 20 || k.x > camX + w + 20) continue;
      if (k.kind === 'soul') this.r.drawFeet(`prop.soul.${Math.floor(t * 10 + k.x) % 4}`, k.x - camX, k.y - camY + Math.round(Math.sin(t * 5 + k.x) * 1.5));
      else if (k.kind === 'flask') this.r.drawFeet(`prop.flask.${Math.floor(t * 3) % 2}`, k.x - camX, k.y - camY + 1);
      else if (k.kind === 'relic') {
        const bob = Math.round(Math.sin(t * 4) * 2);
        this.r.draw(`relic.${k.id}`, k.x - 8 - camX, k.y - 8 - camY + bob);
      }
    }
  }

  private groundScreenY(camY: number): number {
    return 12 * T - camY;
  }

  private drawOutdoorBackdrop(camX: number, camY: number): void {
    const { ctx, w, h } = this.r;
    ctx.fillStyle = SKY_TOP;
    ctx.fillRect(0, 0, w, h);
    this.drawSky(camX, camY, true);
  }

  /** Parallax night sky; aligned so the layers' horizon sits on the ground line. */
  private drawSky(camX: number, camY: number, withMid: boolean): void {
    const { ctx, w } = this.r;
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
    if (withMid) layer(this.img.mid, 0.32, 0.9);
  }

  private drawCryptBackdrop(camX: number, camY: number): void {
    const { ctx, w, h } = this.r;
    ctx.fillStyle = '#08090d';
    ctx.fillRect(0, 0, w, h);
    const sky = this.area.sky;
    if (sky) {
      // The moon through the fallen vault.
      const x0 = sky[0] * T - camX;
      const x1 = (sky[1] + 1) * T - camX;
      if (x1 > 0 && x0 < w) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(Math.max(0, x0), 0, Math.min(w, x1) - Math.max(0, x0), h);
        ctx.clip();
        ctx.fillStyle = SKY_TOP;
        ctx.fillRect(0, 0, w, h);
        this.drawSky(camX, camY, false);
        ctx.restore();
      }
    }
    if (this.backCache) this.blitCache(this.backCache, camX, camY);
  }

  private drawInteriorBackdrop(camX: number, camY: number): void {
    const { ctx, w, h } = this.r;
    ctx.fillStyle = '#0d0e14';
    ctx.fillRect(0, 0, w, h);
    const c0 = Math.max(0, Math.floor(camX / T));
    const c1 = Math.min(this.area.cols - 1, Math.ceil((camX + w) / T));
    for (let r = 0; r < 12; r++)
      for (let c = c0; c <= c1; c++) this.r.draw(r < 4 ? 'tile.brick-dark' : 'tile.brick', c * T - camX, r * T - camY);
    // Stone pillars every 8 columns, carved like the crypt's: fluted shaft, capital and base.
    for (let c = c0 - (c0 % 8); c <= c1 + 1; c += 8) {
      const x = c * T - camX;
      for (let r = 2; r < 12; r++) this.r.draw('prop.pillar-shaft.0', x, r * T - camY);
      this.r.draw('prop.pillar-cap.0', x - 2, 2 * T - camY);
      this.r.draw('prop.pillar-base.0', x - 2, 12 * T - 8 - camY);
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
    void h;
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
      case 'shrine':
        this.r.drawFeet(`prop.shrine.${e.lit ? 1 + (Math.floor(t * 8 + e.phase) % 2) : 0}`, x, y + 1);
        return;
      case 'urn':
        if (!e.done) this.r.drawFeet('prop.urn.0', x, y + 1);
        return;
      case 'chain':
        for (let k = 0; k < (e.len ?? 32); k += 16) this.r.draw('prop.chain.0', x - 3, y + k);
        return;
      case 'blade': {
        const [hx, hy, ang] = this.bladeHead(e);
        const ctx = this.r.ctx;
        // The chain: alternating links from the pivot to the head.
        const len = e.len ?? 80;
        for (let k = 0; k < len; k += 3) {
          const cx = Math.round(x + Math.sin(ang) * k);
          const cy = Math.round(y + Math.cos(ang) * k);
          ctx.fillStyle = (k / 3) % 2 ? '#3c3d4c' : '#6a6976';
          ctx.fillRect(cx - 1, cy - 1, 2, 2);
        }
        ctx.save();
        ctx.translate(Math.round(hx - camX), Math.round(hy - camY));
        ctx.rotate(-ang);
        const f = FRAMES['prop.blade.0'];
        if (f) ctx.drawImage(this.img.atlas, f[0], f[1], f[2], f[3], -Math.floor(f[2] / 2), -12, f[2], f[3]);
        ctx.restore();
        return;
      }
      default: {
        let key = this.frameKey(e, 0);
        if (e.sprite && ANIMATED.has(e.sprite)) key = this.frameKey(e, Math.floor(t * 1.5 + e.phase) % 2);
        else if (e.sprite === 'prop.grave' || e.sprite === 'prop.fern') key = this.frameKey(e, Math.floor(e.x / T) % (e.sprite === 'prop.grave' ? 3 : 2));
        if (key) this.r.drawFeet(key, x, y, Boolean(e.flip));
      }
    }
  }

  private makeVignette(w: number, h: number, inner: string, outer: string): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(w / 2, h * 0.55, Math.min(w, h) * 0.35, w / 2, h * 0.55, Math.max(w, h) * 0.75);
    grad.addColorStop(0, inner);
    grad.addColorStop(1, outer);
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    return c;
  }
}

export type { Sfx };
